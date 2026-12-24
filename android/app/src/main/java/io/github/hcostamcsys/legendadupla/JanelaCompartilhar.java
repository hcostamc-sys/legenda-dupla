package io.github.hcostamcsys.legendadupla;

import android.animation.ValueAnimator;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.os.Build;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.animation.PathInterpolator;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.RequiresApi;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * P40: janela de compartilhar igual à do app oficial do YouTube (medidas tiradas do print do Heric, 24/12/2026):
 * cartão a 8 dp das bordas, fileira de apps com ícones redondos de 56 dp a cada 84 dp, linha fina, "Copiar link" e
 * "Quick Share" (só se o celular tiver). "Mais", no fim da fileira, abre a janela do Android, que tem também as
 * pessoas. A fileira de contatos do app oficial são conversas de dentro do YouTube: não há como ter aqui.
 * Fecha com toque fora, voltar e arrastar para baixo.
 */
final class JanelaCompartilhar extends Dialog {

    /** O que a janela pede ao app. */
    interface Acoes {
        void copiar();

        /** A janela de compartilhar do Android (botão "Mais", ou se esta não puder abrir). */
        void peloAndroid();
    }

    /** Ordem da fileira: estes primeiro, como no app oficial; os outros depois, em ordem alfabética. */
    private static final List<String> PRIMEIROS = Arrays.asList(
            "com.whatsapp", "com.whatsapp.w4b", "com.google.android.gm", "org.telegram.messenger", "com.instagram.android",
            "com.google.android.apps.messaging", "com.samsung.android.messaging", "com.facebook.orca",
            "com.facebook.katana", "com.twitter.android", "com.discord", "com.google.android.keep");

    private static final int COR_CARTAO = 0xFF212121;
    private static final int COR_CIRCULO = 0xFF3A3A3A;
    private static final int COR_TEXTO = 0xFFF1F1F1;
    private static final int COR_NOME = 0xFFAAAAAA;
    private static final int COR_LINHA = 0xFF4A4A4A;
    private static final int COR_TOQUE = 0x33FFFFFF;
    private static final float ESCURO = 0.55f;

    private static boolean abrindo; // dois toques seguidos não abrem duas janelas

    private static final class App {
        ComponentName nome;
        String rotulo;
        Bitmap icone;
        int ordem;
    }

    private final Activity tela;
    private final Intent enviar;
    private final Acoes acoes;
    private FrameLayout raiz;
    private Cartao cartao;
    private boolean fechando;

    /** Junta os apps fora da linha da tela (ícones demoram) e abre. Qualquer erro cai na janela do Android. */
    static void abrir(Activity tela, Intent enviar, Acoes acoes) {
        if (abrindo) return;
        abrindo = true;
        final int lado = Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 56,
                tela.getResources().getDisplayMetrics()));
        new Thread(() -> {
            List<App> apps = new ArrayList<>();
            App[] quickShare = new App[1];
            boolean leu = false;
            try {
                listar(tela, enviar, lado, apps, quickShare);
                leu = true;
            } catch (Exception e) {
                // a janela do Android resolve
            }
            final boolean ok = leu && !apps.isEmpty();
            tela.runOnUiThread(() -> {
                abrindo = false;
                if (tela.isFinishing() || tela.isDestroyed()) return;
                if (ok) {
                    try {
                        new JanelaCompartilhar(tela, enviar, acoes, apps, quickShare[0]).show();
                        return;
                    } catch (Exception e) {
                        // a janela do Android resolve
                    }
                }
                acoes.peloAndroid();
            });
        }, "compartilhar").start();
    }

    private static void listar(Activity tela, Intent enviar, int lado, List<App> apps, App[] quickShare) {
        PackageManager pm = tela.getPackageManager();
        for (ResolveInfo r : pm.queryIntentActivities(enviar, 0)) {
            ActivityInfo a = r.activityInfo;
            if (a == null || !a.exported || tela.getPackageName().equals(a.packageName)) continue;
            App app = new App();
            app.nome = new ComponentName(a.packageName, a.name);
            CharSequence rotulo = r.loadLabel(pm);
            app.rotulo = rotulo == null ? a.packageName : rotulo.toString().trim();
            if (ehQuickShare(a, app.rotulo)) {
                if (quickShare[0] == null) quickShare[0] = app;
                continue;
            }
            if (a.name.toLowerCase(Locale.ROOT).contains("clipboard")) continue; // "Copiar" do Google Drive: já há o Copiar link
            int i = PRIMEIROS.indexOf(a.packageName);
            app.ordem = i < 0 ? PRIMEIROS.size() : i;
            app.icone = iconeRedondo(r.loadIcon(pm), lado);
            apps.add(app);
        }
        apps.sort((x, y) -> x.ordem != y.ordem ? Integer.compare(x.ordem, y.ordem) : x.rotulo.compareToIgnoreCase(y.rotulo));
    }

    /** Samsung e Google têm cada um o seu Quick Share. */
    private static boolean ehQuickShare(ActivityInfo a, String rotulo) {
        return "com.samsung.android.app.sharelive".equals(a.packageName)
                || ("com.google.android.gms".equals(a.packageName) && a.name.contains("nearby"))
                || "Quick Share".equalsIgnoreCase(rotulo);
    }

    /** Ícone do app preenchendo o círculo, como no app oficial. */
    private static Bitmap iconeRedondo(Drawable d, int lado) {
        Bitmap b = Bitmap.createBitmap(lado, lado, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        if (d instanceof AdaptiveIconDrawable) {
            // as camadas têm 108 dp e só os 72 do meio aparecem: sobra 1/4 do lado visível em cada borda
            int sobra = Math.round(lado / 4f);
            AdaptiveIconDrawable a = (AdaptiveIconDrawable) d;
            for (Drawable camada : new Drawable[]{a.getBackground(), a.getForeground()}) {
                if (camada == null) continue;
                camada.setBounds(-sobra, -sobra, lado + sobra, lado + sobra);
                camada.draw(c);
            }
        } else if (d != null) {
            // ícone antigo, sem camadas (pode ter fundo transparente): menor, num círculo branco
            int borda = Math.round(lado * 0.17f);
            c.drawColor(Color.WHITE);
            d.setBounds(borda, borda, lado - borda, lado - borda);
            d.draw(c);
        }
        return b;
    }

    private JanelaCompartilhar(Activity tela, Intent enviar, Acoes acoes, List<App> apps, App quickShare) {
        super(tela, android.R.style.Theme_Translucent_NoTitleBar);
        this.tela = tela;
        this.enviar = enviar;
        this.acoes = acoes;
        montar(apps, quickShare);
    }

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, tela.getResources().getDisplayMetrics()));
    }

    // ------------------------------------------------------------------ desenho

    private void montar(List<App> apps, App quickShare) {
        raiz = new FrameLayout(tela);
        raiz.setBackgroundColor(Color.BLACK);
        raiz.getBackground().setAlpha(0);
        raiz.setOnClickListener(v -> fechar(null));

        cartao = new Cartao();
        cartao.setOrientation(LinearLayout.VERTICAL);
        cartao.setClickable(true); // o toque no cartão não fecha
        GradientDrawable fundo = new GradientDrawable();
        fundo.setColor(COR_CARTAO);
        fundo.setCornerRadius(dp(12));
        cartao.setBackground(fundo);
        cartao.setClipToOutline(true);

        View pega = new View(tela);
        GradientDrawable corPega = new GradientDrawable();
        corPega.setColor(0xFF717171);
        corPega.setCornerRadius(dp(2));
        pega.setBackground(corPega);
        LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(dp(40), dp(4));
        pp.gravity = Gravity.CENTER_HORIZONTAL;
        pp.topMargin = dp(8);
        cartao.addView(pega, pp);

        LinearLayout fileira = new LinearLayout(tela);
        fileira.setPadding(0, 0, dp(4), 0);
        for (App a : apps) {
            ImageView icone = new ImageView(tela);
            icone.setImageBitmap(a.icone);
            fileira.addView(itemDaFileira(icone, a.rotulo, () -> abrirApp(a)));
        }
        ImageView mais = new ImageView(tela);
        mais.setImageResource(R.drawable.ic_mais);
        mais.setScaleType(ImageView.ScaleType.CENTER);
        mais.setBackgroundColor(COR_CIRCULO);
        fileira.addView(itemDaFileira(mais, tela.getString(R.string.compartilhar_mais), acoes::peloAndroid));
        HorizontalScrollView rolagem = new HorizontalScrollView(tela);
        rolagem.setHorizontalScrollBarEnabled(false);
        rolagem.setOverScrollMode(View.OVER_SCROLL_NEVER);
        rolagem.addView(fileira);
        LinearLayout.LayoutParams pr = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        pr.topMargin = dp(20);
        cartao.addView(rolagem, pr);

        View linha = new View(tela);
        linha.setBackgroundColor(COR_LINHA);
        LinearLayout.LayoutParams pl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1)));
        pl.topMargin = dp(20);
        pl.bottomMargin = dp(8);
        cartao.addView(linha, pl);

        cartao.addView(linhaDeAcao(R.drawable.ic_copiar, tela.getString(R.string.compartilhar_copiar), acoes::copiar));
        if (quickShare != null) {
            cartao.addView(linhaDeAcao(R.drawable.ic_quick_share, "Quick Share", () -> abrirApp(quickShare)));
        }
        cartao.setPadding(0, 0, 0, dp(4));

        int largura = Math.min(tela.getResources().getDisplayMetrics().widthPixels - dp(16), dp(480));
        FrameLayout.LayoutParams pc = new FrameLayout.LayoutParams(largura, ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        pc.bottomMargin = dp(8);
        raiz.addView(cartao, pc);
        setContentView(raiz, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        Window w = getWindow();
        if (w == null) return;
        w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        w.setWindowAnimations(0); // a subida é feita aqui
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 30) {
            // o cartão desce até a barra de gestos, como no app oficial, mas nunca fica sob os 3 botões
            w.setDecorFitsSystemWindows(false);
            raiz.setOnApplyWindowInsetsListener((v, i) -> {
                folgaDosBotoes(i);
                return i;
            });
            // já no lugar antes de subir: a barra é a mesma da tela do app
            folgaDosBotoes(tela.getWindow().getDecorView().getRootWindowInsets());
        }
    }

    /** Sobe o cartão acima dos 3 botões de navegação. A barra de gestos é bem mais baixa (até uns 24 dp): não conta. */
    @RequiresApi(30)
    private void folgaDosBotoes(WindowInsets i) {
        if (i == null) return;
        int barra = i.getInsets(WindowInsets.Type.navigationBars()).bottom;
        int baixo = dp(8) + (barra >= dp(36) ? barra : 0);
        FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) cartao.getLayoutParams();
        if (p.bottomMargin == baixo) return;
        p.bottomMargin = baixo;
        cartao.setLayoutParams(p);
    }

    private View itemDaFileira(ImageView icone, String nome, Runnable acao) {
        LinearLayout item = new LinearLayout(tela);
        item.setOrientation(LinearLayout.VERTICAL);
        item.setGravity(Gravity.CENTER_HORIZONTAL);
        icone.setClipToOutline(true);
        icone.setOutlineProvider(new ViewOutlineProvider() {
            @Override
            public void getOutline(View v, Outline o) {
                o.setOval(0, 0, v.getWidth(), v.getHeight());
            }
        });
        icone.setForeground(new RippleDrawable(ColorStateList.valueOf(COR_TOQUE), null, new ColorDrawable(Color.WHITE)));
        item.addView(icone, new LinearLayout.LayoutParams(dp(56), dp(56)));
        TextView t = new TextView(tela);
        t.setText(nome);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        t.setTextColor(COR_NOME);
        t.setGravity(Gravity.CENTER_HORIZONTAL);
        t.setLines(2); // a altura não muda se todos os nomes couberem numa linha
        t.setEllipsize(TextUtils.TruncateAt.END);
        t.setPadding(dp(4), dp(8), dp(4), 0);
        item.addView(t, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        item.setContentDescription(nome);
        item.setOnClickListener(v -> fechar(acao));
        item.setLayoutParams(new LinearLayout.LayoutParams(dp(84), ViewGroup.LayoutParams.WRAP_CONTENT));
        return item;
    }

    private View linhaDeAcao(int icone, String nome, Runnable acao) {
        LinearLayout item = new LinearLayout(tela);
        item.setGravity(Gravity.CENTER_VERTICAL);
        item.setPadding(dp(12), 0, dp(12), 0);
        ImageView i = new ImageView(tela);
        i.setImageResource(icone);
        i.setScaleType(ImageView.ScaleType.CENTER);
        GradientDrawable circulo = new GradientDrawable();
        circulo.setShape(GradientDrawable.OVAL);
        circulo.setColor(COR_CIRCULO);
        i.setBackground(circulo);
        item.addView(i, new LinearLayout.LayoutParams(dp(48), dp(48)));
        TextView t = new TextView(tela);
        t.setText(nome);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        t.setTextColor(COR_TEXTO);
        t.setPadding(dp(12), 0, 0, 0);
        item.addView(t);
        item.setBackground(new RippleDrawable(ColorStateList.valueOf(COR_TOQUE), null, new ColorDrawable(Color.WHITE)));
        item.setOnClickListener(v -> fechar(acao));
        item.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(64)));
        return item;
    }

    private void abrirApp(App a) {
        try {
            tela.startActivity(new Intent(enviar).setComponent(a.nome));
        } catch (Exception e) {
            acoes.peloAndroid(); // app desinstalado agora há pouco, por exemplo
        }
    }

    // ------------------------------------------------------------------ abrir, arrastar e fechar

    @Override
    public void show() {
        super.show();
        cartao.setVisibility(View.INVISIBLE);
        cartao.post(() -> {
            cartao.setTranslationY(fora());
            cartao.setVisibility(View.VISIBLE);
            mover(0, 250, null);
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        fechar(null);
    }

    /** Quanto o cartão desce para sumir. */
    private float fora() {
        return cartao.getHeight() + ((FrameLayout.LayoutParams) cartao.getLayoutParams()).bottomMargin;
    }

    /** Leva o cartão até y; o escuro de trás acompanha. */
    private void mover(float y, int ms, Runnable depois) {
        final float limite = Math.max(1, fora());
        ValueAnimator a = ValueAnimator.ofFloat(cartao.getTranslationY(), y);
        a.setDuration(ms);
        a.setInterpolator(new PathInterpolator(0.05f, 0, 0, 1));
        a.addUpdateListener(v -> por((float) v.getAnimatedValue(), limite));
        a.start();
        if (depois != null) raiz.postDelayed(depois, ms);
    }

    private void por(float y, float limite) {
        cartao.setTranslationY(y);
        raiz.getBackground().setAlpha(Math.round(255 * ESCURO * Math.max(0, 1 - y / limite)));
    }

    private void fechar(Runnable depois) {
        if (fechando) return;
        fechando = true;
        // o app escolhido abre na hora; a janela só desce por trás
        if (depois != null) depois.run();
        mover(fora(), 200, () -> {
            if (!tela.isDestroyed() && isShowing()) dismiss();
        });
    }

    /** O cartão: arrastar para baixo fecha (o arrastar para os lados fica com a fileira de apps). */
    private final class Cartao extends LinearLayout {
        private final int folga = ViewConfiguration.get(tela).getScaledTouchSlop();
        private float x0;
        private float y0;
        private VelocityTracker ritmo;

        Cartao() {
            super(tela);
        }

        @Override
        public boolean onInterceptTouchEvent(MotionEvent ev) {
            if (ev.getActionMasked() == MotionEvent.ACTION_DOWN) {
                x0 = ev.getRawX();
                y0 = ev.getRawY();
                return false;
            }
            float dy = ev.getRawY() - y0;
            return ev.getActionMasked() == MotionEvent.ACTION_MOVE && dy > folga && dy > Math.abs(ev.getRawX() - x0);
        }

        @Override
        @SuppressLint("ClickableViewAccessibility")
        public boolean onTouchEvent(MotionEvent ev) {
            if (fechando) return true;
            if (ritmo == null) ritmo = VelocityTracker.obtain();
            MotionEvent naTela = MotionEvent.obtain(ev); // o cartão anda junto com o dedo: medir pela tela
            naTela.setLocation(ev.getRawX(), ev.getRawY());
            ritmo.addMovement(naTela);
            naTela.recycle();
            float dy = Math.max(0, ev.getRawY() - y0);
            int acao = ev.getActionMasked();
            if (acao == MotionEvent.ACTION_MOVE) {
                por(dy, Math.max(1, fora()));
            } else if (acao == MotionEvent.ACTION_UP || acao == MotionEvent.ACTION_CANCEL) {
                ritmo.computeCurrentVelocity(1000);
                boolean solta = acao == MotionEvent.ACTION_UP && (dy > getHeight() / 3f || (dy > folga && ritmo.getYVelocity() > dp(600)));
                ritmo.recycle();
                ritmo = null;
                if (solta) fechar(null);
                else mover(0, 200, null);
            }
            return true;
        }
    }
}
