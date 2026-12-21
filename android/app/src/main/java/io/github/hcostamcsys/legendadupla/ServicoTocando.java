package io.github.hcostamcsys.legendadupla;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/**
 * P28 — tocar em segundo plano (parte A). Serviço em primeiro plano do tipo "mediaPlayback" enquanto há um vídeo
 * aberto tocando no Legenda Dupla: segura o processo do app (e o da WebView) vivo fora da tela e com a tela
 * apagada, com a CPU e o Wi‑Fi acordados só enquanto toca. Mostra a notificação de mídia (título, tocar/pausar;
 * tocar na notificação abre o app). O som continua saindo do player da página: este serviço só manda os comandos
 * da notificação à página (ouvinte → window.ldMidia).
 *
 * Começa quando a página avisa "tocando" com o app na tela (o Android 12+ não deixa começar um serviço em primeiro
 * plano com o app já fora da tela). Pausado, espera PAUSADO_MAX_MS e some. A parte B (P29) completa os controles.
 */
public class ServicoTocando extends Service {

    public static final String ACAO_ESTADO = "io.github.hcostamcsys.legendadupla.TOCANDO_ESTADO";
    public static final String ACAO_TOCAR = "io.github.hcostamcsys.legendadupla.TOCANDO_TOCAR";
    public static final String ACAO_PAUSAR = "io.github.hcostamcsys.legendadupla.TOCANDO_PAUSAR";
    public static final String ACAO_PARAR = "io.github.hcostamcsys.legendadupla.TOCANDO_PARAR";
    private static final String EXTRA_TOCANDO = "tocando";
    private static final String EXTRA_TITULO = "titulo";
    private static final String CANAL = "tocando";
    private static final int NOTIF = 41;
    /** Pausado por este tempo: o serviço para e a notificação some. */
    private static final long PAUSADO_MAX_MS = 10 * 60 * 1000;

    /** Comandos para a página ("tocar" ou "pausar"). */
    public interface Ouvinte { void aoComando(String comando); }
    public static volatile Ouvinte ouvinte;
    /** Linhas do diagnóstico do segundo plano (para a página mostrar; tirar quando o P29 não precisar). */
    public static volatile Ouvinte ouvinteDiag;
    /** O serviço parou (pausado por 10 min, notificação apagada, vídeo fechado): a WebView pode se esconder. */
    public static volatile Runnable aoEncerrar;
    /** O serviço está em primeiro plano agora. */
    private static volatile boolean rodando = false;

    private MediaSession sessao;
    private PowerManager.WakeLock travaCpu;
    private WifiManager.WifiLock travaWifi;
    private final Handler mao = new Handler(Looper.getMainLooper());
    private final Runnable pararPausado = () -> {
        diag("pausado há 10 min: o serviço parou");
        encerrar(-1);
    };
    private boolean tocando = false;
    private String titulo = "";

    // ------------------------------------------------------------------ chamadas da Activity

    /** A página avisou o estado do vídeo: "tocando", "pausado" ou "fechado". */
    public static void estado(Context c, String estado, String titulo) {
        if ("fechado".equals(estado)) {
            parar(c);
            return;
        }
        boolean toca = "tocando".equals(estado);
        if (!toca && !rodando) return; // pausado sem o serviço: nada a mostrar
        Intent i = new Intent(c, ServicoTocando.class).setAction(ACAO_ESTADO)
                .putExtra(EXTRA_TOCANDO, toca)
                .putExtra(EXTRA_TITULO, titulo == null ? "" : titulo);
        try {
            if (rodando) c.startService(i); // já em primeiro plano: o app conta como "na frente" para o Android
            else c.startForegroundService(i);
        } catch (Exception e) {
            diag("o Android não deixou começar o serviço: " + e.getClass().getSimpleName() + ": " + e.getMessage());
        }
    }

    public static void parar(Context c) {
        if (!rodando) return;
        try {
            c.startService(new Intent(c, ServicoTocando.class).setAction(ACAO_PARAR));
        } catch (Exception e) {
            try { c.stopService(new Intent(c, ServicoTocando.class)); } catch (Exception ignorar) { /* nada */ }
        }
    }

    private static void diag(String texto) {
        Ouvinte o = ouvinteDiag;
        if (o != null) o.aoComando("serviço: " + texto);
    }

    // ------------------------------------------------------------------ ciclo do serviço

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String acao = intent == null ? null : intent.getAction();
        if (ACAO_PARAR.equals(acao)) {
            diag("parou (vídeo fechado ou notificação apagada)");
            encerrar(startId);
            return START_NOT_STICKY;
        }
        if (ACAO_TOCAR.equals(acao) || ACAO_PAUSAR.equals(acao)) {
            mandar(ACAO_TOCAR.equals(acao) ? "tocar" : "pausar");
            if (!rodando) stopSelf(startId); // notificação velha: o serviço já tinha parado
            return START_NOT_STICKY;
        }
        if (ACAO_ESTADO.equals(acao)) {
            tocando = intent.getBooleanExtra(EXTRA_TOCANDO, false);
            String t = intent.getStringExtra(EXTRA_TITULO);
            if (t != null && !t.isEmpty()) titulo = t;
        }
        if (!rodando) entrarPrimeiroPlano();
        else atualizarNotificacao();
        aplicarEstado();
        return START_NOT_STICKY;
    }

    private void entrarPrimeiroPlano() {
        criarCanal();
        criarSessao();
        Notification n = notificacao();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTIF, n);
            rodando = true;
            diag("em primeiro plano (notificação de mídia)");
        } catch (Exception e) {
            diag("startForeground falhou: " + e.getClass().getSimpleName() + ": " + e.getMessage());
            stopSelf();
        }
    }

    /** Travas e espera de 10 min conforme tocando/pausado. */
    private void aplicarEstado() {
        mao.removeCallbacks(pararPausado);
        if (tocando) {
            segurarTravas();
        } else {
            soltarTravas();
            mao.postDelayed(pararPausado, PAUSADO_MAX_MS);
        }
        if (sessao != null) {
            sessao.setPlaybackState(new PlaybackState.Builder()
                    .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE)
                    .setState(tocando ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                            PlaybackState.PLAYBACK_POSITION_UNKNOWN, tocando ? 1f : 0f)
                    .build());
            sessao.setMetadata(new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, titulo)
                    .putString(MediaMetadata.METADATA_KEY_ARTIST, getString(R.string.app_name))
                    .build());
        }
    }

    private void encerrar(int startId) {
        mao.removeCallbacks(pararPausado);
        soltarTravas();
        if (sessao != null) {
            try { sessao.setActive(false); sessao.release(); } catch (Exception e) { /* nada */ }
            sessao = null;
        }
        rodando = false;
        Runnable fim = aoEncerrar;
        if (fim != null) fim.run();
        try { stopForeground(STOP_FOREGROUND_REMOVE); } catch (Exception e) { /* nada */ }
        if (startId < 0) stopSelf();
        else stopSelf(startId); // um "tocando" que chegou depois (outro vídeo) não é cancelado
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        diag("app fechado pela lista de apps recentes");
        encerrar(-1);
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        mao.removeCallbacks(pararPausado);
        soltarTravas();
        if (sessao != null) {
            try { sessao.release(); } catch (Exception e) { /* nada */ }
            sessao = null;
        }
        rodando = false;
        super.onDestroy();
    }

    // ------------------------------------------------------------------ travas (CPU e Wi‑Fi)

    @SuppressWarnings("deprecation")
    private void segurarTravas() {
        try {
            if (travaCpu == null) {
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                if (pm != null) {
                    travaCpu = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LegendaDupla:tocando");
                    travaCpu.setReferenceCounted(false);
                }
            }
            if (travaCpu != null && !travaCpu.isHeld()) travaCpu.acquire(4 * 60 * 60 * 1000L); // no máximo 4 h seguidas
        } catch (Exception e) {
            diag("trava da CPU falhou: " + e.getMessage());
        }
        try {
            if (travaWifi == null) {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
                if (wm != null) {
                    travaWifi = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "LegendaDupla:tocando");
                    travaWifi.setReferenceCounted(false);
                }
            }
            if (travaWifi != null && !travaWifi.isHeld()) travaWifi.acquire();
        } catch (Exception e) {
            diag("trava do Wi‑Fi falhou: " + e.getMessage());
        }
    }

    private void soltarTravas() {
        try { if (travaCpu != null && travaCpu.isHeld()) travaCpu.release(); } catch (Exception e) { /* nada */ }
        try { if (travaWifi != null && travaWifi.isHeld()) travaWifi.release(); } catch (Exception e) { /* nada */ }
    }

    // ------------------------------------------------------------------ sessão de mídia e notificação

    private void criarSessao() {
        if (sessao != null) return;
        try {
            sessao = new MediaSession(this, "LegendaDupla");
            sessao.setCallback(new MediaSession.Callback() {
                @Override
                public void onPlay() { mandar("tocar"); }

                @Override
                public void onPause() { mandar("pausar"); }
            });
            sessao.setSessionActivity(abrirApp());
            sessao.setActive(true);
        } catch (Exception e) {
            diag("sessão de mídia falhou: " + e.getMessage());
            sessao = null;
        }
    }

    private void mandar(String comando) {
        diag("comando da notificação: " + comando);
        Ouvinte o = ouvinte;
        if (o != null) o.aoComando(comando);
    }

    private void criarCanal() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel canal = new NotificationChannel(CANAL, getString(R.string.canal_tocando),
                NotificationManager.IMPORTANCE_LOW);
        canal.setShowBadge(false);
        nm.createNotificationChannel(canal);
    }

    private PendingIntent abrirApp() {
        Intent i = new Intent(this, MainActivity.class)
                .setAction(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LAUNCHER)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(this, 41, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private PendingIntent comando(String acao, int codigo) {
        return PendingIntent.getService(this, codigo, new Intent(this, ServicoTocando.class).setAction(acao),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification notificacao() {
        Notification.Action acao = tocando
                ? new Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_media_pause),
                        getString(R.string.tocando_pausar), comando(ACAO_PAUSAR, 42)).build()
                : new Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_media_play),
                        getString(R.string.tocando_tocar), comando(ACAO_TOCAR, 43)).build();
        Notification.MediaStyle estilo = new Notification.MediaStyle().setShowActionsInCompactView(0);
        if (sessao != null) estilo.setMediaSession(sessao.getSessionToken());
        Notification.Builder b = new Notification.Builder(this, CANAL)
                .setSmallIcon(tocando ? android.R.drawable.ic_media_play : android.R.drawable.ic_media_pause)
                .setContentTitle(titulo.isEmpty() ? getString(R.string.app_name) : titulo)
                .setContentText(getString(R.string.app_name))
                .setContentIntent(abrirApp())
                .setDeleteIntent(comando(ACAO_PARAR, 44)) // apagou a notificação pausada: o serviço para
                .setOngoing(tocando)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setStyle(estilo)
                .addAction(acao);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    private void atualizarNotificacao() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;
        try { nm.notify(NOTIF, notificacao()); } catch (Exception e) { /* nada */ }
    }
}
