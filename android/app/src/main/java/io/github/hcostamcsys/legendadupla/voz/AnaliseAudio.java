package io.github.hcostamcsys.legendadupla.voz;

import java.util.Arrays;

/**
 * P09: nota da qualidade do áudio (0 a 10; 10 = voz limpa), a partir de um trecho curto, sem o modelo grande.
 * Passa o trecho pela mesma limpeza do tratamento (eco com o WPE, depois ruído com o DeepFilterNet3, que vem
 * no APK) e mede, em quadros de 20 ms, quanto cada etapa tirou — só nos quadros com fala:
 *   - fundo sob a voz: a voz que o DeepFilterNet3 deixou × o que ele tirou (música, barulho, outras vozes, eco);
 *   - eco: o que o WPE deixou × o que ele tirou (cauda de reverberação);
 *   - ruído de fundo: nível da fala × o "chão" do que o DeepFilterNet3 tirou (os 10% de quadros de fala com
 *     menos coisa tirada = o chiado/zumbido constante sob a voz).
 * Cada medida em dB vira uma nota de 0 a 10 por uma reta entre dois limites (LIMITES); a nota final é a média
 * ponderada, limitada a no máximo TETO pontos acima da pior entre fundo e eco.
 *
 * Revisão de 29/11/2026 (falha 4 do teste da v0.27: documentário com narração excelente levou 3/10).
 * Causas achadas rodando esta mesma classe com fala gravada de verdade (LibriSpeech) e música de orquestra:
 *   1) trecho sem narração (abertura só com música ou som da natureza) dava nota ~0: a "fala" era achada só
 *      pelo nível da saída do DeepFilterNet3, e numa música ele deixa passar −35 a −55 dB, que ainda viravam
 *      "fala". Agora quadro de fala = saída a menos de 20 dB do topo E o DeepFilterNet3 deixou a maior parte do
 *      quadro (no máximo PROPRIA_DB tirados). Se o trecho tem pouca fala, a análise segue pelos 20 s seguintes
 *      (até TRECHO_MAX_SEG); sem fala suficiente, não dá nota (semFala) em vez de uma nota errada;
 *   2) o "ruído" e o "eco" eram medidos também nas pausas: a trilha e o som ambiente entre as falas (normais
 *      num documentário) viravam ruído. Agora tudo é medido só enquanto há fala;
 *   3) uma medida ruim travava a nota em 3 (pior + 3). Agora TETO = 4.
 * Régua 3 (29/11/2026, 2º teste: o mesmo tipo de documentário levou 5/10 com a régua 2; o Heric diz que a trilha
 * e o som da floresta não atrapalham a narração). A régua 2 era severa demais com fundo bem abaixo da voz.
 * Limites e pesos ajustados (mínimos quadrados) para notas-alvo de "a voz se entende bem?", com fala gravada
 * (audiolivro de 16 kHz e voz em banda cheia de 48 kHz): limpa 10; trilha 15 dB abaixo 9,5, 10 dB 9, 5 dB 7,
 * mesmo nível 4; documentário (trilha que abaixa sob a fala + floresta 17 a 22 dB abaixo) 9 a 9,5; ruído rosa
 * 25 dB abaixo 9,5, 15 dB 8,5, 5 dB 5; entrevista em sala (direto 10 dB acima da reverberação) 9, 5 dB 7,5,
 * 0 dB 5,5; voz distante em sala grande 2 a 3. Erro médio 0,5 ponto (notas em notas-dev/pacotes/P09).
 * Régua 4 (P15, 08/12/2026): a bancada do P14 (tests/bancada_audio, notas-dev/bancada-audio.md) mostrou que a régua 3
 * ordena certo, mas era branda com eco forte em voz de banda cheia (5,8) e com bateria e baixo no nível da voz (5,6).
 * Quem separa o eco forte do áudio bom é a medida do fundo (o DeepFilterNet3 tira a cauda do eco junto com o resto);
 * a do eco (WPE) quase não muda entre eco leve e forte, e pesar mais nela troca a ordem das séries de eco. Por isso o
 * fundo ficou mais íngreme (4 dB = 0, 16 dB = 10) e pesa 0,7, e o teto caiu para 3. A nota agora é um aviso de áudio
 * ruim: trilha 15 dB ou mais abaixo da voz e documentário 9,7 a 10; trilha 10 dB abaixo 7 a 8; 5 dB 3,7 a 4,5;
 * eco forte 1,5 a 3,2. Passa nos 5 critérios da bancada nos dois conjuntos (folga mínima 0,8 ponto no principal e
 * 1,6 no de fora da amostra). Ressalva: os números foram escolhidos olhando os dois conjuntos, e nenhum é áudio do YouTube.
 * Java puro (sem Android).
 */
public final class AnaliseAudio {

    /** Duração de cada pedaço analisado, em segundos. */
    public static final int TRECHO_SEG = 20;
    /** Até onde a análise pode ir, a partir do início do trecho, quando falta fala (3 pedaços). */
    public static final int TRECHO_MAX_SEG = 60;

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
    /** Começo de cada pedaço ignorado nas medidas (a limpeza ainda está se ajustando): 1 s. */
    static final int IGNORAR = 48000;
    /** Fala: quadro da voz limpa a menos de 20 dB do nível alto da fala (percentil 95)... */
    static final double FALA_DB = 20;
    /** ...e de que o DeepFilterNet3 tirou no máximo 20 dB (música sem voz: ele tira 35 a 55 dB). */
    static final double PROPRIA_DB = 20;
    /** Fala mínima para dar nota (quadros de 20 ms): 4 s. */
    static final int FALA_MIN = 200;
    /** Fala que basta (não analisa o pedaço seguinte): 8 s. */
    static final int FALA_BASTA = 400;

    /** dB que dão nota 0 e nota 10, na ordem fundo, eco, ruído. */
    static final double[][] LIMITES = {{4, 16}, {2, 22}, {8, 32}};
    static final double[] PESOS = {0.7, 0.15, 0.15};
    /**
     * A nota fica no máximo TETO pontos acima da pior medida entre fundo e eco (um defeito grave puxa a nota para
     * baixo). O ruído fica fora do teto: som ambiente constante sob a voz (floresta, vento) já pesa no fundo.
     */
    static final double TETO = 3;

    public static final class Resultado {
        /** Notas de 0 a 10 (uma casa decimal). nota = −1 quando semFala. */
        public double nota, fundo, eco, ruido;
        /** Medidas em dB (para calibrar). */
        public double dbFundo, dbEco, dbRuido;
        /** Fração dos quadros com fala (0 a 1). */
        public double fala;
        /** Segundos de áudio analisados (somando os pedaços). */
        public double segundos;
        /** Pouca fala no trecho (menos de FALA_MIN quadros): sem nota. */
        public boolean semFala;

        @Override
        public String toString() {
            if (semFala) {
                return String.format(java.util.Locale.ROOT, "sem fala suficiente (fala %.0f%%, %.1f s)", 100 * fala, segundos);
            }
            return String.format(java.util.Locale.ROOT,
                    "nota %.1f (fundo %.1f = %.1f dB, eco %.1f = %.1f dB, ruído %.1f = %.1f dB, fala %.0f%%, %.1f s)",
                    nota, fundo, dbFundo, eco, dbEco, ruido, dbRuido, 100 * fala, segundos);
        }
    }

    /** Energias por quadro de 20 ms: original (x), depois do eco (w), depois do ruído (y), tirado em cada etapa. */
    static final class Quadros {
        double[] ex, ew, ey, ee, er;
        int q;
        double segundos;

        Quadros(int q) {
            this.q = q;
            ex = new double[q];
            ew = new double[q];
            ey = new double[q];
            ee = new double[q];
            er = new double[q];
        }

        static Quadros juntar(Quadros a, Quadros b) {
            if (a == null) return b;
            if (b == null) return a;
            Quadros c = new Quadros(a.q + b.q);
            for (double[][] p : new double[][][]{{a.ex, b.ex, c.ex}, {a.ew, b.ew, c.ew}, {a.ey, b.ey, c.ey},
                    {a.ee, b.ee, c.ee}, {a.er, b.er, c.er}}) {
                System.arraycopy(p[0], 0, p[2], 0, a.q);
                System.arraycopy(p[1], 0, p[2], a.q, b.q);
            }
            c.segundos = a.segundos + b.segundos;
            return c;
        }
    }

    private AnaliseAudio() {
    }

    /**
     * Analisa n amostras estéreo (esq, dir, de −1 a 1) na taxa dada, em pedaços de TRECHO_SEG segundos: para no
     * primeiro pedaço em que a fala somada já basta (FALA_BASTA). modelo: DeepFilterNet3 (obrigatório).
     * Devolve null se o trecho for curto demais (menos de 3 s) ou silencioso; semFala se quase não há fala.
     */
    public static Resultado analisar(float[] esq, float[] dir, int n, int taxa, ModeloLimpeza modelo, int threads)
            throws Exception {
        if (modelo == null) throw new IllegalArgumentException("modelo");
        int pedaco = TRECHO_SEG * taxa;
        Quadros total = null;
        for (int ini = 0; ini < n; ini += pedaco) {
            int k = Math.min(pedaco, n - ini);
            if (ini > 0 && k < 5 * taxa) break; // sobra curta demais para mudar o resultado
            float[] e = Arrays.copyOfRange(esq, ini, ini + k), d = Arrays.copyOfRange(dir, ini, ini + k);
            total = Quadros.juntar(total, limparEMedir(e, d, k, taxa, modelo, threads));
            if (total != null && quadrosDeFala(total) >= FALA_BASTA) break;
        }
        return total == null ? null : medir(total);
    }

    /** Um pedaço pela limpeza (eco, depois ruído) e as energias por quadro. null se curto demais. */
    private static Quadros limparEMedir(float[] esq, float[] dir, int n, int taxa, ModeloLimpeza modelo, int threads)
            throws Exception {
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
        return quadros(xm, wm, ym, m);
    }

    /** Energias por quadro a partir do original (x), depois do eco (w) e depois do ruído (y), mono a 48 kHz. */
    static Quadros quadros(float[] x, float[] w, float[] y, int m) {
        int q = (m - IGNORAR) / QUADRO;
        if (q < 100) return null; // menos de 2 s medidos
        Quadros r = new Quadros(q);
        r.segundos = m / (double) LimpadorVoz.TAXA;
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
            r.ex[k] = sx;
            r.ew[k] = sw;
            r.ey[k] = sy;
            r.ee[k] = se;
            r.er[k] = sr;
        }
        return r;
    }

    /** Quadros com fala (ver FALA_DB e PROPRIA_DB). */
    static boolean[] fala(Quadros f) {
        double limFala = percentil(f.ey, 0.95) * Math.pow(10, -FALA_DB / 10), propria = Math.pow(10, -PROPRIA_DB / 10);
        boolean[] r = new boolean[f.q];
        for (int k = 0; k < f.q; k++) r[k] = f.ey[k] > 0 && f.ey[k] >= limFala && f.ey[k] >= f.ex[k] * propria;
        return r;
    }

    static int quadrosDeFala(Quadros f) {
        int n = 0;
        for (boolean b : fala(f)) if (b) n++;
        return n;
    }

    /** As medidas a partir do original (x), depois do eco (w) e depois do ruído (y), mono a 48 kHz. */
    public static Resultado medir(float[] x, float[] w, float[] y, int m) {
        Quadros f = quadros(x, w, y, m);
        return f == null ? null : medir(f);
    }

    static Resultado medir(Quadros f) {
        int q = f.q;
        if (percentil(f.ex, 0.95) < 1e-7 * QUADRO) return null; // silêncio (abaixo de −70 dBFS)
        boolean[] fala = fala(f);
        double fx = 0, fy = 0, fr = 0, sw = 0, se = 0;
        int nFala = 0;
        for (int k = 0; k < q; k++) {
            if (!fala[k]) continue;
            fx += f.ex[k];
            fy += f.ey[k];
            fr += f.er[k];
            sw += f.ew[k];
            se += f.ee[k];
            nFala++;
        }
        Resultado r = new Resultado();
        r.segundos = umaCasa(f.segundos);
        r.fala = nFala / (double) q;
        if (nFala < FALA_MIN) {
            r.semFala = true;
            r.nota = -1;
            return r;
        }
        r.dbFundo = db(fy, fr);
        r.dbEco = db(sw, se);
        // Chão do que o DeepFilterNet3 tirou enquanto há fala: os 10% de quadros de fala com menos coisa tirada
        double[] tirado = new double[nFala];
        for (int k = 0, j = 0; k < q; k++) if (fala[k]) tirado[j++] = f.er[k];
        Arrays.sort(tirado);
        int n10 = Math.max(1, nFala / 10);
        double chao = 0;
        for (int k = 0; k < n10; k++) chao += tirado[k];
        r.dbRuido = db(fx / nFala, chao / n10);
        r.fundo = escala(r.dbFundo, LIMITES[0]);
        r.eco = escala(r.dbEco, LIMITES[1]);
        r.ruido = escala(r.dbRuido, LIMITES[2]);
        double media = PESOS[0] * r.fundo + PESOS[1] * r.eco + PESOS[2] * r.ruido;
        double pior = Math.min(r.fundo, r.eco);
        r.nota = umaCasa(Math.min(media, pior + TETO));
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
