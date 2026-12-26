package io.github.hcostamcsys.legendadupla.voz;

import org.schabi.newpipe.extractor.downloader.Downloader;
import org.schabi.newpipe.extractor.downloader.Request;
import org.schabi.newpipe.extractor.downloader.Response;
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;

/**
 * Ponte entre o NewPipe Extractor e a internet (HttpURLConnection, sem bibliotecas a mais).
 * Mesmo comportamento do DownloaderImpl do app NewPipe (v0.29.3): agente de usuário do Firefox,
 * cabeçalhos do pedido por cima dos padrões e HTTP 429 vira ReCaptchaException.
 * Java puro (sem Android).
 */
public final class BaixadorHttp extends Downloader {

    public static final String AGENTE =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:153.0) Gecko/20100101 Firefox/153.0";

    /**
     * P25: pedidos dos comentários com a conta do YouTube. Só a thread que põe um gancho (Comentarios, na fila dos
     * comentários) manda a conta; o download do áudio nunca põe e segue sem cookies.
     */
    public interface Conta {
        /** Cabeçalhos a mais para este endereço (por cima dos do pedido); null = pedido sem a conta. */
        Map<String, String> cabecalhos(String url);

        /** Resposta de um pedido feito com a conta. true = o YouTube recusou a conta: repetir o pedido sem ela. */
        boolean recebeu(String url, int codigo, String corpo);
    }

    /** P25: gancho da thread atual (null = sem conta, o normal). */
    public static final ThreadLocal<Conta> CONTA = new ThreadLocal<>();

    /**
     * P44: código HTTP da última resposta nesta thread (null = o pedido nem teve resposta). O NewPipe troca a recusa
     * do YouTube (403 com a página "Sorry…") por um erro de leitura genérico; por aqui dá para saber que foi recusa.
     */
    static final ThreadLocal<Integer> ULTIMO_CODIGO = new ThreadLocal<>();

    @Override
    public Response execute(Request pedido) throws IOException, ReCaptchaException {
        Conta conta = CONTA.get();
        Map<String, String> extra = conta == null ? null : conta.cabecalhos(pedido.url());
        if (extra != null && !extra.isEmpty()) {
            Response r = executar(pedido, extra);
            if (!conta.recebeu(pedido.url(), r.responseCode(), r.responseBody())) return r;
        }
        return executar(pedido, null);
    }

    private Response executar(Request pedido, Map<String, String> extra) throws IOException, ReCaptchaException {
        String metodo = pedido.httpMethod();
        String url = pedido.url();
        byte[] corpo = pedido.dataToSend();
        ULTIMO_CODIGO.remove();
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            c.setRequestMethod(metodo);
            c.setRequestProperty("User-Agent", AGENTE);
            c.setRequestProperty("Accept-Encoding", "gzip");
            Map<String, List<String>> cab = pedido.headers();
            if (cab != null) {
                for (Map.Entry<String, List<String>> e : cab.entrySet()) {
                    if (e.getKey() == null || e.getValue() == null) continue;
                    boolean primeiro = true;
                    for (String v : e.getValue()) {
                        if (primeiro) c.setRequestProperty(e.getKey(), v);
                        else c.addRequestProperty(e.getKey(), v);
                        primeiro = false;
                    }
                }
            }
            if (extra != null) {
                for (Map.Entry<String, String> e : extra.entrySet()) c.setRequestProperty(e.getKey(), e.getValue());
            }
            if (corpo != null) {
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(corpo.length);
                try (OutputStream o = c.getOutputStream()) {
                    o.write(corpo);
                }
            }
            int codigo = c.getResponseCode();
            ULTIMO_CODIGO.set(codigo);
            if (codigo == 429) throw new ReCaptchaException("reCaptcha Challenge requested", url);
            String texto = "";
            InputStream in = null;
            try {
                in = codigo >= 400 ? c.getErrorStream() : c.getInputStream();
            } catch (IOException e) {
                in = c.getErrorStream();
            }
            if (in != null && !"HEAD".equalsIgnoreCase(metodo)) {
                if ("gzip".equalsIgnoreCase(c.getContentEncoding())) in = new GZIPInputStream(in);
                try (InputStream i = in) {
                    ByteArrayOutputStream b = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384];
                    int lidos;
                    while ((lidos = i.read(buf)) > 0) b.write(buf, 0, lidos);
                    texto = new String(b.toByteArray(), StandardCharsets.UTF_8);
                }
            } else if (in != null) {
                in.close();
            }
            Map<String, List<String>> resp = new HashMap<>();
            for (Map.Entry<String, List<String>> e : c.getHeaderFields().entrySet()) {
                if (e.getKey() != null) resp.put(e.getKey(), e.getValue());
            }
            String msg = c.getResponseMessage();
            return new Response(codigo, msg == null ? "" : msg, resp, texto, c.getURL().toString());
        } finally {
            c.disconnect();
        }
    }
}
