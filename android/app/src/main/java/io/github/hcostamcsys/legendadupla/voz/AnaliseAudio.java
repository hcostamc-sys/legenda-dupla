package io.github.hcostamcsys.legendadupla.voz;

import java.util.Arrays;

/**
 * P09: nota da qualidade do áudio (0 a 10; 10 = voz limpa), a partir de um trecho curto, sem o modelo grande.
 * Passa o trecho pela mesma limpeza do tratamento (eco com o WPE, depois ruído com o DeepFilterNet3, que vem
 * no APK) e mede, em quadros de 20 ms, quanto cada etapa tirou:
 *   - fundo sob a voz: nos quadros com fala, a voz que o DeepFilterNet3 deixou × o que ele tirou (música,
 *     barulho, outras vozes ao fundo);
 *   - eco: nos quadros com som, o que o WPE deixou × o que ele tirou (cauda de reverberação);
 *   - ruído de fundo: energia dos quadros com fala × energia dos 10% de quadros mais baixos do original
 *     (o "chão" de ruído que fica nas pausas).
 * Cada medida em dB vira uma nota de 0 a 10 por uma reta entre dois limites (LIMITES); a nota final é a média
 * ponderada, limitada a no máximo 3 pontos acima da pior das três (um defeito grave puxa a nota para baixo).
 * Os limites foram calibrados com sinais de teste (fala sintetizada limpa, com música, com eco e com ruído);
 * a calibração com vídeos de verdade é feita pelo Heric no celular.
 * Java puro (sem Android).
 */
public final class AnaliseAudio {

    /** Duração do trecho analisado, em segundos. */
    public static final int TRECHO_SEG = 20;

    /**
     * Onde começa o trecho (segundos): a 20% do vídeo (passa da vinheta de abertura; quase sempre há fala),
     * no máximo 45 s, e sem passar do fim.
     */
    public static double inicioTrecho(double duracaoSeg) {
        if (duracaoSeg <= 0) return 0;
        double ini = Math.min(0.2 * duracaoSeg, 45);
        return Math.max(0, Math.min(ini, duracaoSeg - TRECHO_SEG));
    }

    /** Quadro de medida: 20 ms a 48 kHz. */
    static final int QUADRO = 960;
    /** Começo do trecho ignorado nas medidas (a limpeza ainda está se ajustando): 1 s. */
    static final int IGNORAR = 48000;
    /** Fala: quadro da voz limpa a menos de 20 dB do nível alto da fala (percentil 95). */
    static final double FALA_DB = 20;
    /** Som: quadro do original a menos de 40 dB do nível alto. */
    static final double SOM_DB = 40;

    /** dB que dão nota 0 e nota 10, na ordem fundo, eco, ruído. */
    static final double[][] LIMITES = {{2, 22}, {8, 25}, {5, 35}};
    static final double[] PESOS = {0.45, 0.25, 0.30};

    public static final class Resultado {
        /** Notas de 0 a 10 (uma casa decimal). */
        public double nota, fundo, eco, ruido;
        /** Medidas em dB (para calibrar). */
        public double dbFundo, dbEco, dbRuido;
        /** Fração dos quadros com fala (0 a 1). */
        public double fala;
        /** Segundos de áudio medidos. */
        public double segundos;

        @Override
        public String toString() {
            return String.format(java.util.Locale.ROOT,
                    "nota %.1f (fundo %.1f = %.1f dB, eco %.1f = %.1f dB, ruído %.1f = %.1f dB, fala %.0f%%, %.1f s)",
                    nota, fundo, dbFundo, eco, dbEco, ruido, dbRuido, 100 * fala, segundos);
        }
    }

    private AnaliseAudio() {
    }

    /**
     * Analisa n amostras estéreo (esq, dir, de −1 a 1) na taxa dada. modelo: DeepFilterNet3 (obrigatório).
     * Devolve null se o trecho for curto demais (menos de 3 s) ou silencioso.
     */
    public static Resultado analisar(float[] esq, float[] dir, int n, int taxa, ModeloLimpeza modelo, int threads)
            throws Exception {
        if (modelo == null) throw new IllegalArgumentException("modelo");
        float[][] x = para48k(esq, dir, n, taxa);
        int m = x[0].length;
        if (m < 3 * LimpadorVoz.TAXA) return null;
        float[] xm = new float[m], wm = new float[m], ym = new float[m];
        for (int i = 0; i < m; i++) xm[i] = 0.5f * (x[0][i] + x[1][i]);
        int[] pw = {0}, py = {0};
        LimpadorVoz ruido = new LimpadorVoz(modelo, LimpezaVoz.BLOCO_REDE, LimpezaVoz.AQUECIMENTO, (e, d, q) -> {
            int k = Math.min(q, m - py[0]);
            for (int i = 0; i < k; i++) ym[py[0] + i] = 0.5f * (e[i] + d[i]);
            py[0] += k;
        });
        try (Dereverberador eco = new Dereverberador(LimpezaVoz.BLOCO_ECO, threads, (e, d, q) -> {
            int k = Math.min(q, m - pw[0]);
            for (int i = 0; i < k; i++) wm[pw[0] + i] = 0.5f * (e[i] + d[i]);
            pw[0] += k;
            ruido.adicionar(e, d, 0, q);
        })) {
            for (int i = 0; i < m; i += LimpadorVoz.TAXA) eco.adicionar(x[0], x[1], i, Math.min(LimpadorVoz.TAXA, m - i));
            eco.terminar();
            ruido.terminar();
        }
        return medir(xm, wm, ym, m);
    }

    /** As medidas a partir do original (x), depois do eco (w) e depois do ruído (y), mono a 48 kHz. */
    public static Resultado medir(float[] x, float[] w, float[] y, int m) {
        int q = (m - IGNORAR) / QUADRO;
        if (q < 100) return null; // menos de 2 s medidos
        double[] ex = new double[q], ew = new double[q], ey = new double[q], ee = new double[q], er = new double[q];
        for (int k = 0; k < q; k++) {
            int a = IGNORAR + k * QUADRO;
            double sx = 0, sw = 0, sy = 0, se = 0, sr = 0;
            for (int i = a; i < a + QUADRO; i++) {
                sx += x[i] * (double) x[i];
                sw += w[i] * (double) w[i];
                sy += y[i] * (double) y[i];
                double de = x[i] - (double) w[i], dr = w[i] - (double) y[i];
                se += de * de;
                sr += dr * dr;
            }
            ex[k] = sx;
            ew[k] = sw;
            ey[k] = sy;
            ee[k] = se;
            er[k] = sr;
        }
        double refY = percentil(ey, 0.95), refX = percentil(ex, 0.95);
        if (refX < 1e-7 * QUADRO) return null; // silêncio (abaixo de −70 dBFS)
        double limFala = refY * Math.pow(10, -FALA_DB / 10), limSom = refX * Math.pow(10, -SOM_DB / 10);
        double fy = 0, fr = 0, fx = 0, sw = 0, se = 0;
        int nFala = 0;
        for (int k = 0; k < q; k++) {
            if (refY > 0 && ey[k] >= limFala) {
                fy += ey[k];
                fr += er[k];
                fx += ex[k];
                nFala++;
            }
            if (ex[k] >= limSom) {
                sw += ew[k];
                se += ee[k];
            }
        }
        Resultado r = new Resultado();
        r.segundos = m / (double) LimpadorVoz.TAXA;
        r.fala = nFala / (double) q;
        // Sem fala que a limpeza reconheça: tudo foi tirado (fundo péssimo)
        r.dbFundo = nFala == 0 ? -20 : db(fy, fr);
        r.dbEco = db(sw, se);
        double[] ord = ex.clone();
        Arrays.sort(ord);
        int n10 = Math.max(1, q / 10);
        double chao = 0;
        for (int k = 0; k < n10; k++) chao += ord[k];
        chao /= n10;
        double nivel = nFala == 0 ? refX : fx / nFala;
        r.dbRuido = db(nivel, chao);
        r.fundo = escala(r.dbFundo, LIMITES[0]);
        r.eco = escala(r.dbEco, LIMITES[1]);
        r.ruido = escala(r.dbRuido, LIMITES[2]);
        double media = PESOS[0] * r.fundo + PESOS[1] * r.eco + PESOS[2] * r.ruido;
        double pior = Math.min(r.fundo, Math.min(r.eco, r.ruido));
        r.nota = umaCasa(Math.min(media, pior + 3));
        r.fundo = umaCasa(r.fundo);
        r.eco = umaCasa(r.eco);
        r.ruido = umaCasa(r.ruido);
        return r;
    }

    /** 10·log10(a/b), limitado a ±80 dB (b zero = 80). */
    static double db(double a, double b) {
        if (b <= 1e-20) return 80;
        if (a <= 1e-20) return -80;
        return Math.max(-80, Math.min(80, 10 * Math.log10(a / b)));
    }

    static double escala(double v, double[] lim) {
        return Math.max(0, Math.min(10, 10 * (v - lim[0]) / (lim[1] - lim[0])));
    }

    private static double umaCasa(double v) {
        return Math.round(v * 10) / 10.0;
    }

    static double percentil(double[] v, double p) {
        double[] o = v.clone();
        Arrays.sort(o);
        return o[(int) Math.min(o.length - 1, Math.max(0, Math.round(p * (o.length - 1))))];
    }

    private static float[][] para48k(float[] e, float[] d, int n, int taxa) {
        if (taxa == LimpadorVoz.TAXA) return new float[][]{Arrays.copyOf(e, n), Arrays.copyOf(d, n)};
        Reamostrador re = new Reamostrador(taxa, LimpadorVoz.TAXA), rd = new Reamostrador(taxa, LimpadorVoz.TAXA);
        int cap = (int) Math.ceil(n * (double) LimpadorVoz.TAXA / taxa) + 8192;
        float[] oe = new float[cap], od = new float[cap];
        int a = re.processar(e, 0, n, oe);
        int b = rd.processar(d, 0, n, od);
        float[] te = new float[8192], td = new float[8192];
        int a2 = re.terminar(te), b2 = rd.terminar(td);
        int k = Math.min(Math.min(a2, b2), cap - Math.max(a, b));
        System.arraycopy(te, 0, oe, a, Math.max(0, k));
        System.arraycopy(td, 0, od, b, Math.max(0, k));
        int tot = Math.min((int) Math.round(n * (double) LimpadorVoz.TAXA / taxa), Math.min(a, b) + Math.max(0, k));
        return new float[][]{Arrays.copyOf(oe, tot), Arrays.copyOf(od, tot)};
    }
}
