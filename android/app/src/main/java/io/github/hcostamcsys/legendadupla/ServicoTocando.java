package io.github.hcostamcsys.legendadupla;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.ViewConfiguration;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * P28 — tocar em segundo plano. Serviço em primeiro plano do tipo "mediaPlayback" enquanto há um vídeo
 * aberto tocando no Legenda Dupla: segura o processo do app (e o da WebView) vivo fora da tela e com a tela
 * apagada, com a CPU e o Wi‑Fi acordados só enquanto toca. O som continua saindo do player da página: este serviço
 * só mostra o estado que a página avisa e manda os comandos a ela (ouvinte → window.ldMidia).
 *
 * P29 — controles completos na notificação, na tela de bloqueio e no fone: capa, título, canal, barra que dá para
 * arrastar, −10 s, tocar/pausar e +10 s. No Android 13+ os botões vêm do estado da sessão de mídia (ações próprias);
 * antes, das ações da notificação. Fone: 1 toque toca/pausa, 2 toques +10 s, 3 toques −10 s; as teclas próxima e
 * anterior dos fones Bluetooth também andam 10 s. Fone tirado ou Bluetooth desligado: pausa.
 *
 * Foco de áudio (ligação, outro app tocando): quem pede é a própria WebView, que pausa e retoma o som sozinha. Este
 * serviço NÃO pode pedir o foco: o pedido dele tiraria o da WebView e pausaria o vídeo.
 *
 * Começa quando a página avisa "tocando" com o app na tela (o Android 12+ não deixa começar um serviço em primeiro
 * plano com o app já fora da tela). Pausado, espera PAUSADO_MAX_MS e some.
 */
public class ServicoTocando extends Service {

    public static final String ACAO_ESTADO = "io.github.hcostamcsys.legendadupla.TOCANDO_ESTADO";
    public static final String ACAO_TOCAR = "io.github.hcostamcsys.legendadupla.TOCANDO_TOCAR";
    public static final String ACAO_PAUSAR = "io.github.hcostamcsys.legendadupla.TOCANDO_PAUSAR";
    public static final String ACAO_PARAR = "io.github.hcostamcsys.legendadupla.TOCANDO_PARAR";
    public static final String ACAO_VOLTAR = "io.github.hcostamcsys.legendadupla.TOCANDO_VOLTAR";
    public static final String ACAO_AVANCAR = "io.github.hcostamcsys.legendadupla.TOCANDO_AVANCAR";
    private static final String EXTRA_TOCANDO = "tocando";
    private static final String EXTRA_TITULO = "titulo";
    private static final String EXTRA_CANAL = "canal";
    private static final String EXTRA_ID = "id";
    private static final String EXTRA_POS = "pos";
    private static final String EXTRA_DUR = "dur";
    private static final String EXTRA_VEL = "vel";
    private static final String CANAL = "tocando";
    private static final int NOTIF = 41;
    /** Pausado por este tempo: o serviço para e a notificação some. */
    private static final long PAUSADO_MAX_MS = 10 * 60 * 1000;
    /** Quanto andam os botões da notificação e do fone (s). */
    private static final int PULO_SEG = 10;
    /** Tentativas de baixar a capa de um vídeo (sem internet, tenta de novo no próximo aviso da página). */
    private static final int CAPA_TENTATIVAS = 3;

    /** O que a página avisou sobre o vídeo (posição e duração em segundos; velocidade 0 = parado, carregando). */
    public static final class Video {
        public String titulo = "", canal = "", id = "";
        public double pos = -1, dur = 0, vel = 1;
    }

    /** Comandos para a página: "tocar", "pausar", "ir:SEGUNDOS" ou "pular:-10" / "pular:10". */
    public interface Ouvinte { void aoComando(String comando); }
    public static volatile Ouvinte ouvinte;
    /** O serviço parou (pausado por 10 min, notificação apagada, vídeo fechado): a WebView pode se esconder. */
    public static volatile Runnable aoEncerrar;
    /** O serviço está em primeiro plano agora. */
    private static volatile boolean rodando = false;

    private MediaSession sessao;
    private PowerManager.WakeLock travaCpu;
    private WifiManager.WifiLock travaWifi;
    private final Handler mao = new Handler(Looper.getMainLooper());
    private final Runnable pararPausado = () -> encerrar(-1);
    private boolean tocando = false;
    private Video video = new Video();
    /** Capa do vídeo capaId (null: ainda não veio). */
    private Bitmap capa;
    private String capaId = "";
    private boolean capaBaixando = false;
    private int capaFalhas = 0;
    /** O que a notificação e os metadados mostram agora (só refaz quando muda; a posição anda sem mexer neles). */
    private String notificado = "", metadados = "";
    /** Toques seguidos no botão do fone, esperando para saber se vem mais um. */
    private int toquesFone = 0;
    private final Runnable resolverToques = this::resolverToquesFone;
    private boolean ouvindoFone = false;
    /** Fone com fio tirado ou Bluetooth desligado: o som iria para o alto-falante. */
    private final BroadcastReceiver foneTirado = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (tocando && AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) mandar("pausar");
        }
    };

    // ------------------------------------------------------------------ chamadas da Activity

    /** A página avisou o estado do vídeo: "tocando", "pausado" ou "fechado". */
    public static void estado(Context c, String estado, Video v) {
        if ("fechado".equals(estado)) {
            parar(c);
            return;
        }
        boolean toca = "tocando".equals(estado);
        if (!toca && !rodando) return; // pausado sem o serviço: nada a mostrar
        Intent i = new Intent(c, ServicoTocando.class).setAction(ACAO_ESTADO)
                .putExtra(EXTRA_TOCANDO, toca)
                .putExtra(EXTRA_TITULO, v.titulo)
                .putExtra(EXTRA_CANAL, v.canal)
                .putExtra(EXTRA_ID, v.id)
                .putExtra(EXTRA_POS, v.pos)
                .putExtra(EXTRA_DUR, v.dur)
                .putExtra(EXTRA_VEL, v.vel);
        try {
            if (rodando) c.startService(i); // já em primeiro plano: o app conta como "na frente" para o Android
            else c.startForegroundService(i);
        } catch (Exception e) {
            // o Android não deixou começar (app fora da tela): o vídeo segue sem a notificação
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

    // ------------------------------------------------------------------ ciclo do serviço

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String acao = intent == null ? null : intent.getAction();
        if (ACAO_PARAR.equals(acao)) {
            encerrar(startId);
            return START_NOT_STICKY;
        }
        if (acao != null && !ACAO_ESTADO.equals(acao)) { // botão da notificação
            executar(acao);
            if (!rodando) stopSelf(startId); // notificação velha: o serviço já tinha parado
            return START_NOT_STICKY;
        }
        if (acao != null) receber(intent);
        if (!rodando) entrarPrimeiroPlano();
        aplicarEstado();
        return START_NOT_STICKY;
    }

    /** Guarda o que a página avisou. Vídeo novo: a capa do anterior sai na hora. */
    private void receber(Intent i) {
        Video v = new Video();
        v.titulo = texto(i, EXTRA_TITULO);
        v.canal = texto(i, EXTRA_CANAL);
        v.id = texto(i, EXTRA_ID);
        v.pos = i.getDoubleExtra(EXTRA_POS, -1);
        v.dur = i.getDoubleExtra(EXTRA_DUR, 0);
        v.vel = i.getDoubleExtra(EXTRA_VEL, 1);
        if (v.titulo.isEmpty() && v.id.equals(video.id)) v.titulo = video.titulo;
        tocando = i.getBooleanExtra(EXTRA_TOCANDO, false);
        video = v;
        if (!v.id.equals(capaId)) {
            capaId = v.id;
            capa = null;
            capaBaixando = false;
            capaFalhas = 0;
        }
        baixarCapa();
    }

    private static String texto(Intent i, String extra) {
        String t = i.getStringExtra(extra);
        return t == null ? "" : t;
    }

    /** Botões da notificação (Android 12 e antes) e ações próprias da sessão (Android 13+): os mesmos nomes. */
    private void executar(String acao) {
        if (ACAO_TOCAR.equals(acao)) mandar("tocar");
        else if (ACAO_PAUSAR.equals(acao)) mandar("pausar");
        else if (ACAO_VOLTAR.equals(acao)) mandar("pular:-" + PULO_SEG);
        else if (ACAO_AVANCAR.equals(acao)) mandar("pular:" + PULO_SEG);
    }

    private void entrarPrimeiroPlano() {
        criarCanal();
        criarSessao();
        atualizarMetadados(); // antes da notificação: ela já nasce com o título e a barra
        atualizarPosicao();
        Notification n = notificacao();
        notificado = resumo();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTIF, n);
            rodando = true;
        } catch (Exception e) {
            stopSelf();
        }
    }

    /** Travas, fone e espera de 10 min conforme tocando/pausado; sessão e notificação com o que a página avisou. */
    private void aplicarEstado() {
        if (!rodando) return; // não entrou em primeiro plano: já está parando
        mao.removeCallbacks(pararPausado);
        ouvirFone(tocando);
        if (tocando) {
            segurarTravas();
        } else {
            soltarTravas();
            mao.postDelayed(pararPausado, PAUSADO_MAX_MS);
        }
        atualizarMetadados();
        atualizarPosicao();
        atualizarNotificacao();
    }

    private void encerrar(int startId) {
        limpar();
        rodando = false;
        Runnable fim = aoEncerrar;
        if (fim != null) fim.run();
        try { stopForeground(STOP_FOREGROUND_REMOVE); } catch (Exception e) { /* nada */ }
        if (startId < 0) stopSelf();
        else stopSelf(startId); // um "tocando" que chegou depois (outro vídeo) não é cancelado
    }

    /** Solta tudo o que o serviço segura (travas, fone, sessão de mídia). */
    private void limpar() {
        mao.removeCallbacks(pararPausado);
        mao.removeCallbacks(resolverToques);
        toquesFone = 0;
        ouvirFone(false);
        soltarTravas();
        if (sessao != null) {
            try { sessao.setActive(false); sessao.release(); } catch (Exception e) { /* nada */ }
            sessao = null;
        }
        notificado = "";
        metadados = "";
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        encerrar(-1);
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        limpar();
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
            // sem a trava, o Android pode atrasar o som com a tela apagada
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
            // sem a trava, o Wi‑Fi pode ficar mais lento com a tela apagada
        }
    }

    private void soltarTravas() {
        try { if (travaCpu != null && travaCpu.isHeld()) travaCpu.release(); } catch (Exception e) { /* nada */ }
        try { if (travaWifi != null && travaWifi.isHeld()) travaWifi.release(); } catch (Exception e) { /* nada */ }
    }

    // ------------------------------------------------------------------ sessão de mídia

    private void criarSessao() {
        if (sessao != null) return;
        try {
            sessao = new MediaSession(this, "LegendaDupla");
            sessao.setCallback(new MediaSession.Callback() {
                @Override
                public void onPlay() { mandar("tocar"); }

                @Override
                public void onPause() { mandar("pausar"); }

                @Override
                public void onStop() { mandar("pausar"); }

                @Override
                public void onSeekTo(long ms) { mandar("ir:" + ms / 1000.0); }

                @Override
                public void onFastForward() { executar(ACAO_AVANCAR); }

                @Override
                public void onRewind() { executar(ACAO_VOLTAR); }

                @Override
                public void onCustomAction(String acao, Bundle extras) { executar(acao); }

                @Override
                public boolean onMediaButtonEvent(Intent i) { return teclaDeMidia(i) || super.onMediaButtonEvent(i); }
            });
            sessao.setSessionActivity(abrirApp());
            sessao.setActive(true);
        } catch (Exception e) {
            sessao = null;
        }
    }

    private void mandar(String comando) {
        Ouvinte o = ouvinte;
        if (o != null) o.aoComando(comando);
    }

    /** Título, canal, capa e duração (a barra só aparece com a duração). Só refaz quando algo muda. */
    private void atualizarMetadados() {
        if (sessao == null) return;
        String agora = resumoVideo() + "|" + Math.round(video.dur);
        if (agora.equals(metadados)) return;
        metadados = agora;
        MediaMetadata.Builder m = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, tituloMostrado())
                .putString(MediaMetadata.METADATA_KEY_ARTIST, canalMostrado());
        if (video.dur > 0) m.putLong(MediaMetadata.METADATA_KEY_DURATION, Math.round(video.dur * 1000));
        if (capa != null) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, capa);
        sessao.setMetadata(m.build());
    }

    /** Estado, posição e velocidade: o Android anda a barra sozinho a partir daqui. */
    private void atualizarPosicao() {
        if (sessao == null) return;
        long acoes = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_STOP | PlaybackState.ACTION_FAST_FORWARD | PlaybackState.ACTION_REWIND;
        if (video.dur > 0) acoes |= PlaybackState.ACTION_SEEK_TO;
        long pos = video.pos >= 0 ? Math.round(video.pos * 1000) : PlaybackState.PLAYBACK_POSITION_UNKNOWN;
        sessao.setPlaybackState(new PlaybackState.Builder()
                .setActions(acoes)
                // Android 13+: ficam dos dois lados do tocar/pausar, nesta ordem
                .addCustomAction(ACAO_VOLTAR, getString(R.string.tocando_voltar), R.drawable.ic_voltar_10)
                .addCustomAction(ACAO_AVANCAR, getString(R.string.tocando_avancar), R.drawable.ic_avancar_10)
                .setState(tocando ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        pos, tocando ? (float) video.vel : 0f, SystemClock.elapsedRealtime())
                .build());
    }

    // ------------------------------------------------------------------ fone

    private void ouvirFone(boolean sim) {
        if (sim == ouvindoFone) return;
        try {
            if (sim) registerReceiver(foneTirado, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
            else unregisterReceiver(foneTirado);
            ouvindoFone = sim;
        } catch (Exception e) {
            // nada
        }
    }

    /** Teclas de mídia do fone (com fio e Bluetooth). Devolve true se a tecla é uma das nossas. */
    @SuppressWarnings("deprecation")
    private boolean teclaDeMidia(Intent i) {
        KeyEvent k = i == null ? null : (KeyEvent) i.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
        if (k == null) return false;
        boolean apertou = k.getAction() == KeyEvent.ACTION_DOWN && k.getRepeatCount() == 0;
        switch (k.getKeyCode()) {
            case KeyEvent.KEYCODE_HEADSETHOOK:
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                if (apertou) contarToque();
                return true;
            case KeyEvent.KEYCODE_MEDIA_NEXT:
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
                if (apertou) executar(ACAO_AVANCAR);
                return true;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
            case KeyEvent.KEYCODE_MEDIA_REWIND:
                if (apertou) executar(ACAO_VOLTAR);
                return true;
            default:
                return false; // tocar, pausar e parar: o Android chama onPlay, onPause e onStop
        }
    }

    /** Botão único do fone: espera um instante para saber se vem mais um toque; no terceiro, age na hora. */
    private void contarToque() {
        mao.removeCallbacks(resolverToques);
        toquesFone++;
        if (toquesFone >= 3) resolverToquesFone();
        else mao.postDelayed(resolverToques, ViewConfiguration.getDoubleTapTimeout());
    }

    private void resolverToquesFone() {
        int n = toquesFone;
        toquesFone = 0;
        if (n == 1) mandar(tocando ? "pausar" : "tocar");
        else if (n == 2) executar(ACAO_AVANCAR);
        else if (n >= 3) executar(ACAO_VOLTAR);
    }

    // ------------------------------------------------------------------ capa (miniatura do vídeo)

    /** Baixa a miniatura do vídeo atual, fora da linha principal. Sem ela, a notificação fica só com os textos. */
    private void baixarCapa() {
        final String id = capaId;
        if (capa != null || capaBaixando || capaFalhas >= CAPA_TENTATIVAS || !id.matches("[A-Za-z0-9_-]{11}")) return;
        capaBaixando = true;
        new Thread(() -> {
            // hq720: 1280 × 720, sem tarjas; vídeos antigos não têm, e a mqdefault (320 × 180) existe sempre.
            Bitmap b = lerImagem("https://i.ytimg.com/vi/" + id + "/hq720.jpg");
            if (b == null) b = lerImagem("https://i.ytimg.com/vi/" + id + "/mqdefault.jpg");
            final Bitmap pronta = b;
            mao.post(() -> {
                if (!id.equals(capaId)) return; // já é outro vídeo
                capaBaixando = false;
                if (pronta == null) { capaFalhas++; return; }
                capa = pronta;
                if (!rodando) return;
                atualizarMetadados();
                atualizarNotificacao();
            });
        }, "capa").start();
    }

    private static Bitmap lerImagem(String url) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(10000);
            c.setReadTimeout(10000);
            if (c.getResponseCode() != 200) return null;
            ByteArrayOutputStream dados = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] b = new byte[16384];
                for (int n; (n = in.read(b)) > 0; ) dados.write(b, 0, n);
            }
            byte[] bytes = dados.toByteArray();
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
            o.inSampleSize = o.outWidth > 800 ? 2 : 1; // 640 × 360 basta para a notificação e a tela de bloqueio
            o.inJustDecodeBounds = false;
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    // ------------------------------------------------------------------ notificação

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

    private Notification.Action botao(int icone, int rotulo, String acao, int codigo) {
        return new Notification.Action.Builder(Icon.createWithResource(this, icone), getString(rotulo),
                comando(acao, codigo)).build();
    }

    private String tituloMostrado() {
        return video.titulo.isEmpty() ? getString(R.string.app_name) : video.titulo;
    }

    private String canalMostrado() {
        return video.canal.isEmpty() ? getString(R.string.app_name) : video.canal;
    }

    private String resumoVideo() {
        return video.id + "|" + video.titulo + "|" + video.canal + "|" + (capa != null);
    }

    private String resumo() {
        return tocando + "|" + resumoVideo();
    }

    private Notification notificacao() {
        Notification.MediaStyle estilo = new Notification.MediaStyle().setShowActionsInCompactView(0, 1, 2);
        if (sessao != null) estilo.setMediaSession(sessao.getSessionToken());
        Notification.Builder b = new Notification.Builder(this, CANAL)
                .setSmallIcon(tocando ? R.drawable.ic_tocar : R.drawable.ic_pausar)
                .setContentTitle(tituloMostrado())
                .setContentText(canalMostrado())
                .setContentIntent(abrirApp())
                .setDeleteIntent(comando(ACAO_PARAR, 44)) // apagou a notificação pausada: o serviço para
                .setOngoing(tocando)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setStyle(estilo)
                .addAction(botao(R.drawable.ic_voltar_10, R.string.tocando_voltar, ACAO_VOLTAR, 45))
                .addAction(tocando
                        ? botao(R.drawable.ic_pausar, R.string.tocando_pausar, ACAO_PAUSAR, 42)
                        : botao(R.drawable.ic_tocar, R.string.tocando_tocar, ACAO_TOCAR, 43))
                .addAction(botao(R.drawable.ic_avancar_10, R.string.tocando_avancar, ACAO_AVANCAR, 46));
        if (capa != null) b.setLargeIcon(capa);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    /** Refaz a notificação só quando muda o que ela mostra (a barra anda pela sessão, sem refazer). */
    private void atualizarNotificacao() {
        String agora = resumo();
        if (agora.equals(notificado)) return;
        notificado = agora;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;
        try { nm.notify(NOTIF, notificacao()); } catch (Exception e) { /* nada */ }
    }
}
