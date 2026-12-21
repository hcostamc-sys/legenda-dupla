package io.github.hcostamcsys.legendadupla.voz;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * P25: partes puras (sem rede, sem Android e sem NewPipe) das ações dos comentários com a conta do YouTube em que o
 * Heric entrou pelo botão "Entrar" do app (cookies do youtube.com no CookieManager).
 * - Cabeçalhos da conta: Authorization SAPISIDHASH (o mesmo cálculo do site e do yt-dlp), Cookie, X-Origin, X-Goog-AuthUser.
 * - Leitura das respostas do YouTube (JSON já lido como Map/List, como em ComentariosOrdem):
 *   formato novo (commentViewModel + frameworkUpdates.entityBatchUpdate.mutations, conferido em 21/12/2026):
 *   toolbarSurfaceKey → engagementToolbarSurfaceEntityPayload {likeCommand, unlikeCommand, dislikeCommand,
 *   undislikeCommand, replyCommand}; toolbarStateKey → engagementToolbarStateEntityPayload {likeState}.
 *   Com a conta, cada comando leva performCommentActionEndpoint.action e o replyCommand leva createReplyParams; sem a
 *   conta vem prepareAccountCommand (janela "Sign in") e os comandos vazios.
 *   Formato antigo (commentRenderer.actionButtons) também é lido, caso o YouTube o mande.
 * - Guarda das fichas do vídeo aberto: a página só manda o id do comentário; as fichas ficam no app.
 */
public final class ComentariosConta {

    public static final String ORIGEM = "https://www.youtube.com";

    private ComentariosConta() {
    }

    /** Fichas das ações de um comentário ("" = o YouTube não mandou). */
    public static final class Fichas {
        public String curtir = "";
        public String tirarCurtida = "";
        public String naoCurtir = "";
        public String tirarNaoCurtir = "";
        /** createReplyParams. */
        public String responder = "";
        /** "curti", "naoCurti" ou "" (estado da conta neste comentário). */
        public String minhaCurtida = "";

        public boolean podeCurtir() {
            return !curtir.isEmpty() && !tirarCurtida.isEmpty();
        }

        /** Ficha do tipo de ação da página ("curtir", "tirarCurtida", "naoCurtir", "tirarNaoCurtir"); "" se não há. */
        public String ficha(String tipo) {
            if ("curtir".equals(tipo)) return curtir;
            if ("tirarCurtida".equals(tipo)) return tirarCurtida;
            if ("naoCurtir".equals(tipo)) return naoCurtir;
            if ("tirarNaoCurtir".equals(tipo)) return tirarNaoCurtir;
            return "";
        }
    }

    /** Estado da curtida depois de uma ação feita com sucesso. */
    public static String curtidaDepois(String tipo) {
        if ("curtir".equals(tipo)) return "curti";
        if ("naoCurtir".equals(tipo)) return "naoCurti";
        return "";
    }

    // ------------------------------------------------------------------ cookie e cabeçalhos

    /** Valor do cookie `nome` no texto "a=1; b=2" do CookieManager ("" se não há). */
    public static String valorCookie(String cookie, String nome) {
        if (cookie == null || nome == null) return "";
        for (String parte : cookie.split(";")) {
            String p = parte.trim();
            int ig = p.indexOf('=');
            if (ig > 0 && p.substring(0, ig).equals(nome)) return p.substring(ig + 1).trim();
        }
        return "";
    }

    /** SAPISID da conta: o próprio ou, na falta, o __Secure-3PAPISID (mesmo valor; o yt-dlp faz assim). */
    public static String sapisid(String cookie) {
        String s = valorCookie(cookie, "SAPISID");
        if (s.isEmpty()) s = valorCookie(cookie, "__Secure-3PAPISID");
        return s;
    }

    /** Há conta para os pedidos: o cookie tem o SAPISID (sem ele o YouTube não aceita nenhuma ação). */
    public static boolean temConta(String cookie) {
        return !sapisid(cookie).isEmpty();
    }

    /**
     * Cabeçalho Authorization do site do YouTube: "SAPISIDHASH t_h" com h = sha1(t + " " + SAPISID + " " + origem), mais
     * SAPISID1PHASH e SAPISID3PHASH com os cookies __Secure-1PAPISID e __Secure-3PAPISID quando existem. "" sem conta.
     */
    public static String autorizacao(String cookie, long segundos, String origem) {
        String sid = sapisid(cookie);
        if (sid.isEmpty()) return "";
        StringBuilder r = new StringBuilder(parteAutorizacao("SAPISIDHASH", sid, segundos, origem));
        String p1 = valorCookie(cookie, "__Secure-1PAPISID");
        if (!p1.isEmpty()) r.append(' ').append(parteAutorizacao("SAPISID1PHASH", p1, segundos, origem));
        String p3 = valorCookie(cookie, "__Secure-3PAPISID");
        if (!p3.isEmpty()) r.append(' ').append(parteAutorizacao("SAPISID3PHASH", p3, segundos, origem));
        return r.toString();
    }

    private static String parteAutorizacao(String esquema, String sid, long segundos, String origem) {
        return esquema + " " + segundos + "_" + sha1Hex(segundos + " " + sid + " " + origem);
    }

    static String sha1Hex(String texto) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-1").digest(texto.getBytes(StandardCharsets.UTF_8));
            StringBuilder r = new StringBuilder(h.length * 2);
            for (byte b : h) r.append(String.format("%02x", b & 0xff));
            return r.toString();
        } catch (Exception e) {
            return "";
        }
    }

    /**
     * Cabeçalhos que põem a conta num pedido ao youtubei/v1 (por cima dos do NewPipe: o Cookie da conta troca o de
     * consentimento). Vazio sem conta.
     */
    public static Map<String, String> cabecalhos(String cookie, long segundos) {
        Map<String, String> r = new LinkedHashMap<>();
        String aut = autorizacao(cookie, segundos, ORIGEM);
        if (aut.isEmpty()) return r;
        r.put("Authorization", aut);
        r.put("Cookie", cookie);
        r.put("X-Origin", ORIGEM);
        r.put("Origin", ORIGEM);
        r.put("X-Goog-AuthUser", "0");
        return r;
    }

    // ------------------------------------------------------------------ leitura das respostas do YouTube

    /**
     * O YouTube reconheceu a conta? Boolean.TRUE = sim (loggedOut false), Boolean.FALSE = tratou como visitante
     * (loggedOut true), null = a resposta não diz.
     */
    public static Boolean reconhecida(Object resposta) {
        Object v = ComentariosOrdem.caminho(resposta, "responseContext", "mainAppWebResponseContext", "loggedOut");
        if (v instanceof Boolean) return !((Boolean) v);
        return null;
    }

    /** Ficha para escrever um comentário novo (createCommentParams do cabeçalho); "" se não veio (sem conta). */
    public static String fichaComentarioNovo(Object resposta) {
        Object v = ComentariosOrdem.achar(resposta, "createCommentParams");
        return v instanceof String ? (String) v : "";
    }

    /** "curti" / "naoCurti" / "" a partir do likeState do YouTube. */
    public static String estadoCurtida(Object likeState) {
        if ("TOOLBAR_LIKE_STATE_LIKED".equals(likeState)) return "curti";
        if ("TOOLBAR_LIKE_STATE_DISLIKED".equals(likeState)) return "naoCurti";
        return "";
    }

    /**
     * Lê as fichas de todos os comentários da resposta para dentro de `destino` (id do comentário → fichas).
     * Devolve quantos comentários foram vistos (com ou sem fichas).
     */
    public static int lerFichas(Object resposta, Map<String, Fichas> destino) {
        Map<String, Map<?, ?>> porChave = mutacoes(resposta);
        List<Map<?, ?>> modelos = new ArrayList<>();
        juntarModelos(resposta, modelos, 0);
        int vistos = 0;
        for (Map<?, ?> m : modelos) {
            Object id = m.get("commentId");
            if (!(id instanceof String) || ((String) id).isEmpty()) continue;
            Fichas f = m.containsKey("actionButtons") ? fichasAntigas(m) : fichasNovas(m, porChave);
            destino.put((String) id, f);
            vistos++;
        }
        return vistos;
    }

    /** Payloads das mutações por entityKey (cada valor = o objeto dentro de "payload"). */
    static Map<String, Map<?, ?>> mutacoes(Object resposta) {
        Map<String, Map<?, ?>> r = new HashMap<>();
        Object lista = ComentariosOrdem.caminho(resposta, "frameworkUpdates", "entityBatchUpdate", "mutations");
        if (!(lista instanceof List)) return r;
        for (Object o : (List<?>) lista) {
            Object chave = ComentariosOrdem.caminho(o, "entityKey");
            Object payload = ComentariosOrdem.caminho(o, "payload");
            if (chave instanceof String && payload instanceof Map) r.put((String) chave, (Map<?, ?>) payload);
        }
        return r;
    }

    /**
     * Comentários da resposta: commentViewModel (tem commentId e toolbarSurfaceKey) e commentRenderer antigo (tem
     * commentId e actionButtons). Fora das mutações (lá o commentEntityPayload também tem commentId).
     */
    private static void juntarModelos(Object o, List<Map<?, ?>> saida, int fundo) {
        if (fundo > 80) return;
        if (o instanceof Map) {
            Map<?, ?> m = (Map<?, ?>) o;
            if (m.get("commentId") instanceof String && (m.containsKey("toolbarSurfaceKey") || m.containsKey("actionButtons"))) {
                saida.add(m);
                return;
            }
            for (Map.Entry<?, ?> e : m.entrySet()) {
                if ("frameworkUpdates".equals(e.getKey())) continue;
                juntarModelos(e.getValue(), saida, fundo + 1);
            }
        } else if (o instanceof List) {
            for (Object v : (List<?>) o) juntarModelos(v, saida, fundo + 1);
        }
    }

    private static Fichas fichasNovas(Map<?, ?> modelo, Map<String, Map<?, ?>> porChave) {
        Fichas f = new Fichas();
        Object sup = payload(porChave, modelo.get("toolbarSurfaceKey"), "engagementToolbarSurfaceEntityPayload");
        if (sup != null) {
            f.curtir = acaoDe(ComentariosOrdem.caminho(sup, "likeCommand"));
            f.tirarCurtida = acaoDe(ComentariosOrdem.caminho(sup, "unlikeCommand"));
            f.naoCurtir = acaoDe(ComentariosOrdem.caminho(sup, "dislikeCommand"));
            f.tirarNaoCurtir = acaoDe(ComentariosOrdem.caminho(sup, "undislikeCommand"));
            f.responder = texto(ComentariosOrdem.achar(ComentariosOrdem.caminho(sup, "replyCommand"), "createReplyParams"));
        }
        Object est = payload(porChave, modelo.get("toolbarStateKey"), "engagementToolbarStateEntityPayload");
        f.minhaCurtida = estadoCurtida(ComentariosOrdem.caminho(est, "likeState"));
        return f;
    }

    /** Formato antigo: botões toggleButtonRenderer (padrão = fazer, ligado = desfazer) e isToggled. */
    private static Fichas fichasAntigas(Map<?, ?> modelo) {
        Fichas f = new Fichas();
        Object botoes = modelo.get("actionButtons");
        Object curtir = ComentariosOrdem.achar(ComentariosOrdem.achar(botoes, "likeButton"), "toggleButtonRenderer");
        Object naoCurtir = ComentariosOrdem.achar(ComentariosOrdem.achar(botoes, "dislikeButton"), "toggleButtonRenderer");
        f.curtir = acaoDe(ComentariosOrdem.caminho(curtir, "defaultServiceEndpoint"));
        f.tirarCurtida = acaoDe(ComentariosOrdem.caminho(curtir, "toggledServiceEndpoint"));
        f.naoCurtir = acaoDe(ComentariosOrdem.caminho(naoCurtir, "defaultServiceEndpoint"));
        f.tirarNaoCurtir = acaoDe(ComentariosOrdem.caminho(naoCurtir, "toggledServiceEndpoint"));
        f.responder = texto(ComentariosOrdem.achar(ComentariosOrdem.achar(botoes, "replyButton"), "createReplyParams"));
        if (Boolean.TRUE.equals(ComentariosOrdem.caminho(curtir, "isToggled"))) f.minhaCurtida = "curti";
        else if (Boolean.TRUE.equals(ComentariosOrdem.caminho(naoCurtir, "isToggled"))) f.minhaCurtida = "naoCurti";
        return f;
    }

    private static Object payload(Map<String, Map<?, ?>> porChave, Object chave, String tipo) {
        if (!(chave instanceof String)) return null;
        Map<?, ?> p = porChave.get(chave);
        return p == null ? null : p.get(tipo);
    }

    /** performCommentActionEndpoint.action em qualquer profundidade do comando ("" se não há). */
    static String acaoDe(Object comando) {
        return texto(ComentariosOrdem.caminho(ComentariosOrdem.achar(comando, "performCommentActionEndpoint"), "action"));
    }

    private static String texto(Object o) {
        return o instanceof String ? (String) o : "";
    }

    /**
     * Resultado de uma ação no YouTube: o status de actionResults[0] (perform_comment_action) ou de actionResult
     * (create_comment / create_comment_reply), ex.: "STATUS_SUCCEEDED". "" se a resposta não diz.
     */
    public static String status(Object resposta) {
        Object lista = ComentariosOrdem.achar(resposta, "actionResults");
        if (lista instanceof List && !((List<?>) lista).isEmpty()) {
            return texto(ComentariosOrdem.caminho(((List<?>) lista).get(0), "status"));
        }
        return texto(ComentariosOrdem.caminho(ComentariosOrdem.achar(resposta, "actionResult"), "status"));
    }

    /** A resposta é um erro do YouTube ({"error":{"code":..,"message":..}}): devolve "código: mensagem"; senão "". */
    public static String erroYoutube(Object resposta) {
        Object e = ComentariosOrdem.caminho(resposta, "error");
        if (!(e instanceof Map)) return "";
        Object cod = ComentariosOrdem.caminho(e, "code");
        Object msg = ComentariosOrdem.caminho(e, "message");
        String c = cod instanceof Number ? String.valueOf(((Number) cod).intValue()) : String.valueOf(cod);
        return c + ": " + (msg == null ? "" : msg);
    }

    /**
     * Comentário (ou resposta) criado, lido da resposta do create_comment / create_comment_reply: commentEntityPayload
     * nas mutações (formato novo) ou commentRenderer (antigo). null se não achou.
     */
    public static ComentariosTexto.Item lerCriado(Object resposta) {
        Object ent = ComentariosOrdem.achar(ComentariosOrdem.caminho(resposta, "frameworkUpdates"), "commentEntityPayload");
        if (ent instanceof Map) {
            Object prop = ComentariosOrdem.caminho(ent, "properties");
            Object autor = ComentariosOrdem.caminho(ent, "author");
            ComentariosTexto.Item it = new ComentariosTexto.Item();
            it.id = texto(ComentariosOrdem.caminho(prop, "commentId"));
            if (it.id.isEmpty()) return null;
            it.texto = texto(ComentariosOrdem.caminho(prop, "content", "content"));
            it.data = texto(ComentariosOrdem.caminho(prop, "publishedTime"));
            it.autor = texto(ComentariosOrdem.caminho(autor, "displayName"));
            it.verificado = Boolean.TRUE.equals(ComentariosOrdem.caminho(autor, "isVerified"));
            it.dono = Boolean.TRUE.equals(ComentariosOrdem.caminho(autor, "isCreator"));
            it.curtidas = 0;
            it.respostas = 0;
            return it;
        }
        Object cr = ComentariosOrdem.achar(resposta, "commentRenderer");
        if (cr instanceof Map) {
            ComentariosTexto.Item it = new ComentariosTexto.Item();
            it.id = texto(ComentariosOrdem.caminho(cr, "commentId"));
            if (it.id.isEmpty()) return null;
            it.texto = ComentariosOrdem.textoDe(ComentariosOrdem.caminho(cr, "contentText"));
            it.autor = ComentariosOrdem.textoDe(ComentariosOrdem.caminho(cr, "authorText"));
            it.data = ComentariosOrdem.textoDe(ComentariosOrdem.caminho(cr, "publishedTimeText"));
            it.dono = Boolean.TRUE.equals(ComentariosOrdem.caminho(cr, "authorIsChannelOwner"));
            it.curtidas = 0;
            it.respostas = 0;
            return it;
        }
        return null;
    }

    /** Nome, @ do canal e foto da conta, lidos do account/account_menu ({"", "", ""} se não veio). */
    public static String[] contaDoMenu(Object resposta) {
        Object cab = ComentariosOrdem.achar(resposta, "activeAccountHeaderRenderer");
        String nome = ComentariosOrdem.textoDe(ComentariosOrdem.caminho(cab, "accountName"));
        String arroba = ComentariosOrdem.textoDe(ComentariosOrdem.caminho(cab, "channelHandle"));
        String foto = "";
        Object fotos = ComentariosOrdem.caminho(cab, "accountPhoto", "thumbnails");
        if (fotos instanceof List && !((List<?>) fotos).isEmpty()) {
            foto = texto(ComentariosOrdem.caminho(((List<?>) fotos).get(((List<?>) fotos).size() - 1), "url"));
        }
        return new String[]{nome, arroba, foto};
    }

    // ------------------------------------------------------------------ guarda das fichas do vídeo aberto

    private static final Object TRAVA = new Object();
    private static String videoGuardado = "";
    private static final Map<String, Fichas> guardadas = new HashMap<>();
    private static String fichaNovoGuardada = "";

    /** Guarda as fichas lidas de um vídeo; outro vídeo apaga as do anterior. fichaNovo "" = mantém a que havia. */
    public static void guardar(String video, Map<String, Fichas> fichas, String fichaNovo) {
        synchronized (TRAVA) {
            if (!video.equals(videoGuardado)) {
                videoGuardado = video;
                guardadas.clear();
                fichaNovoGuardada = "";
            }
            if (fichas != null) guardadas.putAll(fichas);
            if (fichaNovo != null && !fichaNovo.isEmpty()) fichaNovoGuardada = fichaNovo;
        }
    }

    /** Fichas guardadas de um comentário do vídeo (null se não há). */
    public static Fichas fichasDe(String video, String comentario) {
        synchronized (TRAVA) {
            if (!video.equals(videoGuardado)) return null;
            return guardadas.get(comentario);
        }
    }

    public static String fichaNovoDe(String video) {
        synchronized (TRAVA) {
            return video.equals(videoGuardado) ? fichaNovoGuardada : "";
        }
    }

    /** A conta mudou a curtida de um comentário (o estado guardado acompanha). */
    public static void mudouCurtida(String video, String comentario, String minhaCurtida) {
        synchronized (TRAVA) {
            if (!video.equals(videoGuardado)) return;
            Fichas f = guardadas.get(comentario);
            if (f != null) f.minhaCurtida = minhaCurtida;
        }
    }

    /** Esquece tudo (a conta saiu ou mudou). */
    public static void esquecer() {
        synchronized (TRAVA) {
            videoGuardado = "";
            guardadas.clear();
            fichaNovoGuardada = "";
        }
    }

    // ------------------------------------------------------------------ respostas à página

    /**
     * Resposta de uma ação (window.ldComentarioAcao). estado: ok, semConta, semFicha (o app não tem a ficha deste
     * comentário: lista lida sem a conta ou o YouTube não mandou), recusado, semInternet ou erro. novo = JSON do
     * comentário criado (ou null). bruto = começo da resposta do YouTube (diagnóstico do P25).
     */
    public static String respostaAcao(String acao, String video, String comentario, String tipo, String estado,
                                      String minhaCurtida, String novo, String detalhe, String bruto) {
        String b = bruto == null ? "" : bruto;
        if (b.length() > 1500) b = b.substring(0, 1500) + "…";
        return "{\"acao\":" + ComentariosTexto.aspas(acao) + ",\"video\":" + ComentariosTexto.aspas(video)
                + ",\"comentario\":" + ComentariosTexto.aspas(comentario) + ",\"tipo\":" + ComentariosTexto.aspas(tipo)
                + ",\"estado\":" + ComentariosTexto.aspas(estado) + ",\"minhaCurtida\":" + ComentariosTexto.aspas(minhaCurtida)
                + ",\"comentarioNovo\":" + (novo == null ? "null" : novo)
                + ",\"detalhe\":" + ComentariosTexto.aspas(detalhe) + ",\"bruto\":" + ComentariosTexto.aspas(b) + "}";
    }

    /** Resposta de {acao:'comentariosConta'} (window.ldComentariosConta). */
    public static String respostaConta(boolean logado, String estado, String nome, String arroba, String foto, String detalhe) {
        return "{\"logado\":" + logado + ",\"estado\":" + ComentariosTexto.aspas(estado)
                + ",\"nome\":" + ComentariosTexto.aspas(nome) + ",\"arroba\":" + ComentariosTexto.aspas(arroba)
                + ",\"foto\":" + ComentariosTexto.aspas(foto) + ",\"detalhe\":" + ComentariosTexto.aspas(detalhe) + "}";
    }
}
