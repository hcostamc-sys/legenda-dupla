import io.github.hcostamcsys.legendadupla.voz.AnaliseAudio;
import io.github.hcostamcsys.legendadupla.voz.LimpezaVoz;
import io.github.hcostamcsys.legendadupla.voz.MixadorVoz;
import io.github.hcostamcsys.legendadupla.voz.ModeloDfn3;
import io.github.hcostamcsys.legendadupla.voz.ModeloLimpeza;
import io.github.hcostamcsys.legendadupla.voz.ModeloOnnx;
import io.github.hcostamcsys.legendadupla.voz.SeparadorVoz;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Locale;

/**
 * Bancada do áudio (P14): roda as classes do app como estão, sem Android.
 *   nota PASTA_DFN3 SAIDA.csv ARQ.wav...           → nota do app (AnaliseAudio.analisar, mesmo trecho que o app)
 *   tratar ARQ.onnx PASTA_DFN3 MARGEM SAIDA ARQ.wav... → separação + limpeza + mixagem como o app (vozLimpeza 100):
 *                                                    SAIDA/mix/ARQ.wav, SAIDA/limpa/ARQ.wav e SAIDA/fundo/ARQ.wav
 *   misturar MARGEM SAIDA ARQ.wav...                 → (P15) só a mixagem de novo, a partir de SAIDA/limpa e SAIDA/fundo
 *                                                    (para medir outro MixadorVoz sem separar de novo)
 * WAV: PCM 16 bits, 44,1 kHz, estéreo.
 */
public class Bancada {

    static final int TAXA = 44100;

    public static void main(String[] a) throws Exception {
        if (a.length >= 4 && a[0].equals("nota")) {
            nota(a[1], a[2], Arrays.copyOfRange(a, 3, a.length));
        } else if (a.length >= 4 && a[0].equals("misturar")) {
            misturar(Float.parseFloat(a[1]), a[2], Arrays.copyOfRange(a, 3, a.length));
        } else if (a.length >= 6 && a[0].equals("tratar")) {
            tratar(a[1], a[2], Float.parseFloat(a[3]), a[4], Arrays.copyOfRange(a, 5, a.length));
        } else {
            System.out.println("uso: nota DFN3 SAIDA.csv ARQ... | tratar ONNX DFN3 MARGEM SAIDA ARQ...");
            System.exit(2);
        }
    }

    static ModeloLimpeza dfn3(String pasta, int threads) throws Exception {
        return new ModeloDfn3(Files.readAllBytes(new File(pasta, "enc.onnx").toPath()),
                Files.readAllBytes(new File(pasta, "erb_dec.onnx").toPath()),
                Files.readAllBytes(new File(pasta, "df_dec.onnx").toPath()), threads);
    }

    /** Mesmo trecho que o app analisa: TRECHO_SEG segundos a partir de AnaliseAudio.inicioTrecho. */
    static void nota(String pasta, String csv, String[] arquivos) throws Exception {
        try (ModeloLimpeza m = dfn3(pasta, 2); PrintWriter w = new PrintWriter(csv, "UTF-8")) {
            w.println("arquivo,nota,fundo,eco,ruido,dbFundo,dbEco,dbRuido,fala,semFala,segundos");
            for (String arq : arquivos) {
                float[][] x = lerWav(new File(arq));
                int n = x[0].length;
                int ini = (int) (AnaliseAudio.inicioTrecho(n / (double) TAXA) * TAXA);
                int q = Math.min(n - ini, AnaliseAudio.TRECHO_MAX_SEG * TAXA);
                float[] e = Arrays.copyOfRange(x[0], ini, ini + q), d = Arrays.copyOfRange(x[1], ini, ini + q);
                long t0 = System.nanoTime();
                AnaliseAudio.Resultado r = AnaliseAudio.analisar(e, d, q, TAXA, m, 2);
                String nome = new File(arq).getName();
                System.out.printf("%-34s %s [%.1f s]%n", nome, r, (System.nanoTime() - t0) / 1e9);
                if (r == null) {
                    w.println(nome + ",,,,,,,,,,");
                } else {
                    w.println(String.format(Locale.ROOT, "%s,%.1f,%.1f,%.1f,%.1f,%.2f,%.2f,%.2f,%.3f,%b,%.1f", nome, r.nota,
                            r.fundo, r.eco, r.ruido, r.dbFundo, r.dbEco, r.dbRuido, r.fala, r.semFala, r.segundos));
                }
                w.flush();
            }
        }
    }

    /** Como ServicoVoz.separar + renderizar (e ci.ProvaVoz.modelo), com a voz limpa inteira (limpeza 100). */
    static void tratar(String onnx, String pastaDfn3, float margem, String saida, String[] arquivos) throws Exception {
        new File(saida, "mix").mkdirs();
        new File(saida, "limpa").mkdirs();
        new File(saida, "fundo").mkdirs();
        try (ModeloOnnx m = new ModeloOnnx(onnx, 4); ModeloLimpeza rede = dfn3(pastaDfn3, 4)) {
            for (String arq : arquivos) {
                long t0 = System.nanoTime();
                float[][] x = lerWav(new File(arq));
                int len = x[0].length;
                float[][] fundo = new float[2][len], limpa = new float[2][len];
                int[] pos = {0}, posL = {0};
                MixadorVoz.Medidor medidor = new MixadorVoz.Medidor(TAXA);
                ArrayDeque<float[]> filaE = new ArrayDeque<>(), filaD = new ArrayDeque<>();
                LimpezaVoz limp = new LimpezaVoz(rede, true, TAXA, 4, (cE, cD, q) -> {
                    float[] fe = new float[q], fd = new float[q];
                    tirar(filaE, fe);
                    tirar(filaD, fd);
                    medidor.medir(cE, cD, fe, fd, q);
                    System.arraycopy(cE, 0, limpa[0], posL[0], q);
                    System.arraycopy(cD, 0, limpa[1], posL[0], q);
                    posL[0] += q;
                });
                SeparadorVoz s = new SeparadorVoz(m, (vE, vD, fE, fD, q) -> {
                    System.arraycopy(fE, 0, fundo[0], pos[0], q);
                    System.arraycopy(fD, 0, fundo[1], pos[0], q);
                    filaE.add(Arrays.copyOf(fE, q));
                    filaD.add(Arrays.copyOf(fD, q));
                    limp.adicionar(vE, vD, 0, q);
                    pos[0] += q;
                });
                for (int i = 0; i < len; i += TAXA) s.adicionar(x[0], x[1], i, Math.min(TAXA, len - i));
                s.terminar();
                limp.terminar();
                limp.close();
                if (pos[0] != len || posL[0] != len) throw new IllegalStateException("tamanho de saída");
                String nome = new File(arq).getName();
                escreverWav(new File(new File(saida, "mix"), nome), mixar(limpa, fundo, medidor.terminar(), margem));
                escreverWav(new File(new File(saida, "limpa"), nome), limpa);
                escreverWav(new File(new File(saida, "fundo"), nome), fundo);
                System.out.printf("%-34s tratado em %.1f s (%.1f s de áudio)%n", nome, (System.nanoTime() - t0) / 1e9, len / (double) TAXA);
            }
        }
    }

    static float[][] mixar(float[][] limpa, float[][] fundo, MixadorVoz.Niveis nv, float margem) {
        int len = limpa[0].length;
        float[] g = MixadorVoz.ganhos(nv, margem, TAXA);
        float[][] mix = new float[2][len];
        new MixadorVoz.Aplicador(g).misturar(limpa[0], limpa[1], fundo[0], fundo[1], mix[0], mix[1], len);
        return mix;
    }

    /** Só a mixagem, com as faixas gravadas pelo "tratar" (a medição em fluxo dá o mesmo que no app). */
    static void misturar(float margem, String saida, String[] arquivos) throws Exception {
        new File(saida, "mix").mkdirs();
        for (String arq : arquivos) {
            String nome = new File(arq).getName();
            float[][] limpa = lerWav(new File(new File(saida, "limpa"), nome));
            float[][] fundo = lerWav(new File(new File(saida, "fundo"), nome));
            int len = Math.min(limpa[0].length, fundo[0].length);
            MixadorVoz.Medidor medidor = new MixadorVoz.Medidor(TAXA);
            for (int i = 0; i < len; i += 4096) {
                int q = Math.min(4096, len - i);
                medidor.medir(Arrays.copyOfRange(limpa[0], i, i + q), Arrays.copyOfRange(limpa[1], i, i + q),
                        Arrays.copyOfRange(fundo[0], i, i + q), Arrays.copyOfRange(fundo[1], i, i + q), q);
            }
            escreverWav(new File(new File(saida, "mix"), nome), mixar(limpa, fundo, medidor.terminar(), margem));
        }
    }

    static void tirar(ArrayDeque<float[]> fila, float[] destino) {
        int q = 0;
        while (q < destino.length && !fila.isEmpty()) {
            float[] p = fila.poll();
            int k = Math.min(destino.length - q, p.length);
            System.arraycopy(p, 0, destino, q, k);
            q += k;
            if (k < p.length) fila.addFirst(Arrays.copyOfRange(p, k, p.length));
        }
    }

    static float[][] lerWav(File f) throws IOException {
        byte[] tudo = Files.readAllBytes(f.toPath());
        ByteBuffer bb = ByteBuffer.wrap(tudo).order(ByteOrder.LITTLE_ENDIAN);
        int p = 12, canais = 0, taxa = 0, bits = 0, ini = -1, tam = 0;
        while (p + 8 <= tudo.length) {
            String id = new String(tudo, p, 4, "US-ASCII");
            int t = bb.getInt(p + 4);
            if (id.equals("fmt ")) {
                canais = bb.getShort(p + 10);
                taxa = bb.getInt(p + 12);
                bits = bb.getShort(p + 22);
            } else if (id.equals("data")) {
                ini = p + 8;
                tam = t;
                break;
            }
            p += 8 + t + (t & 1);
        }
        if (ini < 0 || canais != 2 || taxa != TAXA || bits != 16) throw new IOException("WAV precisa ser 16 bits, 44,1 kHz, estéreo: " + f);
        int n = tam / 4;
        float[][] x = new float[2][n];
        for (int i = 0; i < n; i++) {
            x[0][i] = bb.getShort(ini + 4 * i) / 32768f;
            x[1][i] = bb.getShort(ini + 4 * i + 2) / 32768f;
        }
        return x;
    }

    static void escreverWav(File f, float[][] x) throws IOException {
        int n = x[0].length;
        ByteBuffer bb = ByteBuffer.allocate(44 + 4 * n).order(ByteOrder.LITTLE_ENDIAN);
        bb.put("RIFF".getBytes("US-ASCII")).putInt(36 + 4 * n).put("WAVE".getBytes("US-ASCII"));
        bb.put("fmt ".getBytes("US-ASCII")).putInt(16).putShort((short) 1).putShort((short) 2)
                .putInt(TAXA).putInt(TAXA * 4).putShort((short) 4).putShort((short) 16);
        bb.put("data".getBytes("US-ASCII")).putInt(4 * n);
        for (int i = 0; i < n; i++) {
            bb.putShort((short) Math.max(-32768, Math.min(32767, Math.round(x[0][i] * 32767))));
            bb.putShort((short) Math.max(-32768, Math.min(32767, Math.round(x[1][i] * 32767))));
        }
        try (OutputStream o = new FileOutputStream(f)) {
            o.write(bb.array());
        }
    }
}
