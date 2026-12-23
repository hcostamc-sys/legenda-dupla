package io.github.hcostamcsys.legendadupla.voz;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * P30: partes puras (sem rede, sem Android e sem NewPipe) do canal do vídeo aberto. Lê a resposta "next" do YouTube
 * (JSON já lido como Map/List, como em ComentariosOrdem), conferida com pedidos reais em 22/12/2026:
 * - um canal: videoSecondaryInfoRenderer.owner.videoOwnerRenderer {title, thumbnail, navigationEndpoint, subscriberCountText};
 * - vários canais (colaboração): o mesmo bloco sem title/thumbnail, com a lista "Collaborators" dentro de
 *   navigationEndpoint.showDialogCommand; o 1º da lista é o dono do vídeo (confere com o oembed);
 * - inscrição: frameworkUpdates → subscriptionStateEntity {key, subscribed}, com o id do canal dentro da key (é o que o
 *   site usa); reserva: subscribeButtonRenderer.subscribed (formato antigo);
 * - música: o endereço da página pode ser o do canal automático ("- Tema") e o botão de inscrição, o do canal oficial.
 *   Vale o id do botão, para a foto levar ao mesmo canal em que a pessoa se inscreve.
 * P34, curtida do vídeo na mesma resposta (conferida em 23/12/2026): segmentedLikeDislikeButtonViewModel com os
 * likeEndpoint {status, target.videoId, likeParams | dislikeParams | removeLikeParams} e, nele e em frameworkUpdates,
 * likeStatusEntity {key, likeStatus: LIKE | DISLIKE | INDIFFERENT}, com o id do vídeo dentro da key.
 */
public final class CanalTexto {

    /**
     * Menor lado (px) da foto pedida: o círculo da página tem 32 dp, até 112 px nas telas mais densas (o YouTube
     * oferece 48, 88 e 176).
     */
    static final int FOTO_MIN = 112;
    /** Fichas gerais de inscrever e cancelar (página do canal), se a resposta do vídeo não trouxe as dele. */
    static final String FICHA_INSCREVER = "EgIIAhgA";
    static final String FICHA_CANCELAR = "CgIIAhgA";

    private static final Pattern ID = Pattern.compile("UC[A-Za-z0-9_-]{22}");
    private static final Pattern PAGINA = Pattern.compile(
            "https://(?:www\\.|m\\.)?youtube\\.com(/channel/UC[A-Za-z0-9_-]{22}|/@[^/?#\\\\\\s]{1,300})(?:[/?#]\\S*)?");
    private static final Pattern INSCRITOS = Pattern.compile("([0-9][0-9.,]*)\\s*([KMB])?\\s+subscriber", Pattern.CASE_INSENSITIVE);
    private static final Pattern TAMANHO_FOTO = Pattern.compile("=s(\\d+)-");

    private CanalTexto() {
    }

    /** O canal do vídeo. */
    public static final class Dados {
        public String id = "";
        public String nome = "";
        public String foto = "";
        /** -1 = o canal esconde ou não veio. */
        public long inscritos = -1;
        /** Estado que veio na resposta (sem a conta é sempre false); null = não veio. */
        public Boolean inscrito;
        public String fichaInscrever = FICHA_INSCREVER;
        public String fichaCancelar = FICHA_CANCELAR;

        public String url() {
            return id.isEmpty() ? "" : "https://www.youtube.com/channel/" + id;
        }
    }

    public static boolean idValido(String id) {
        return id != null && ID.matcher(id).matches();
    }

    /** O canal do vídeo na resposta "next"; null se não veio (vídeo indisponível ou formato que o app não conhece). */
    public static Dados ler(Object next) {
        Object secao = ComentariosOrdem.achar(ComentariosOrdem.caminho(next, "contents"), "videoSecondaryInfoRenderer");
        Object dono = ComentariosOrdem.caminho(secao, "owner", "videoOwnerRenderer");
        if (dono == null) return null;
        Dados d = new Dados();
        Object nav = ComentariosOrdem.caminho(dono, "navigationEndpoint");
        Object fotos;
        String inscritos;
        Object lista = ComentariosOrdem.achar(nav, "listItems");
        if (lista instanceof List && !((List<?>) lista).isEmpty()) {
            Object item = ComentariosOrdem.caminho(((List<?>) lista).get(0), "listItemViewModel");
            Object titulo = ComentariosOrdem.caminho(item, "title");
            d.nome = texto(ComentariosOrdem.caminho(titulo, "content"));
            d.id = texto(ComentariosOrdem.caminho(ComentariosOrdem.achar(titulo, "browseEndpoint"), "browseId"));
            if (d.id.isEmpty()) {
                d.id = texto(ComentariosOrdem.caminho(
                        ComentariosOrdem.achar(ComentariosOrdem.caminho(item, "leadingAccessory"), "browseEndpoint"), "browseId"));
            }
            fotos = ComentariosOrdem.achar(ComentariosOrdem.caminho(item, "leadingAccessory"), "sources");
            inscritos = texto(ComentariosOrdem.caminho(item, "subtitle", "content"));
        } else {
            d.nome = ComentariosOrdem.textoDe(ComentariosOrdem.caminho(dono, "title"));
            d.id = texto(ComentariosOrdem.caminho(nav, "browseEndpoint", "browseId"));
            fotos = ComentariosOrdem.caminho(dono, "thumbnail", "thumbnails");
            inscritos = ComentariosOrdem.textoDe(ComentariosOrdem.caminho(dono, "subscriberCountText"));
        }
        Object botao = ComentariosOrdem.caminho(secao, "subscribeButton", "subscribeButtonRenderer");
        String doBotao = texto(ComentariosOrdem.caminho(botao, "channelId"));
        if (idValido(doBotao)) d.id = doBotao;
        d.nome = d.nome.trim();
        if (!idValido(d.id) || d.nome.isEmpty()) return null;
        d.foto = foto(fotos);
        d.inscritos = inscritos(inscritos);
        d.inscrito = inscrito(next, d.id);
        if (d.inscrito == null && d.id.equals(doBotao)) {
            Object v = ComentariosOrdem.caminho(botao, "subscribed");
            if (v instanceof Boolean) d.inscrito = (Boolean) v;
        }
        String f = ficha(secao, "subscribeEndpoint", d.id, 0);
        if (!f.isEmpty()) d.fichaInscrever = f;
        f = ficha(secao, "unsubscribeEndpoint", d.id, 0);
        if (!f.isEmpty()) d.fichaCancelar = f;
        return d;
    }

    /**
     * A conta está inscrita neste canal, pelas atualizações da resposta ("next", "subscribe" ou "unsubscribe");
     * null se a resposta não diz. A key de cada estado guarda o id do canal; a de "todos os canais do vídeo"
     * (colaboração) tem vários ids juntos e não conta.
     */
    public static Boolean inscrito(Object resposta, String id) {
        for (Map<?, ?> p : ComentariosConta.mutacoes(resposta).values()) {
            Object e = p.get("subscriptionStateEntity");
            Object v = ComentariosOrdem.caminho(e, "subscribed");
            if (v instanceof Boolean && id.equals(canalDaChave(texto(ComentariosOrdem.caminho(e, "key"))))) return (Boolean) v;
        }
        return null;
    }

    /**
     * Estado confirmado pela resposta do inscrever/cancelar: as atualizações ou, no formato antigo, a ação
     * updateSubscribeButtonAction {channelId, subscribed}. null = a resposta não confirma.
     */
    public static Boolean confirmado(Object resposta, String id) {
        Boolean r = inscrito(resposta, id);
        if (r != null) return r;
        Object a = ComentariosOrdem.achar(ComentariosOrdem.caminho(resposta, "actions"), "updateSubscribeButtonAction");
        Object v = ComentariosOrdem.caminho(a, "subscribed");
        String canal = texto(ComentariosOrdem.caminho(a, "channelId"));
        return v instanceof Boolean && (canal.isEmpty() || canal.equals(id)) ? (Boolean) v : null;
    }

    /** Id do canal dentro da key de um estado do YouTube; "" se não é de um canal só. */
    static String canalDaChave(String chave) {
        String id = idDaChave(chave, 24);
        return idValido(id) ? id : "";
    }

    /** Id de `tamanho` letras no começo da key (protobuf em base64: 0x12, tamanho, id); "" se não é assim. */
    private static String idDaChave(String chave, int tamanho) {
        try {
            byte[] b = Base64.getDecoder().decode(chave.replace("%3D", "=").replace('-', '+').replace('_', '/'));
            if (b.length < tamanho + 2 || b[0] != 0x12 || b[1] != tamanho) return "";
            return new String(b, 2, tamanho, StandardCharsets.ISO_8859_1);
        } catch (IllegalArgumentException e) {
            return "";
        }
    }

    // ------------------------------------------------------------------ P34: curtida do vídeo

    /**
     * Curtida da conta neste vídeo, em qualquer resposta do YouTube ("next" ou a do próprio pedido de curtir):
     * "curti", "naoCurti" ou "" (nenhuma das duas); null se a resposta não diz.
     */
    public static String curtida(Object resposta, String video) {
        for (Map<?, ?> p : ComentariosConta.mutacoes(resposta).values()) {
            String r = estadoDaCurtida(p.get("likeStatusEntity"), video);
            if (r != null) return r;
        }
        Object botao = ComentariosOrdem.achar(ComentariosOrdem.caminho(resposta, "contents"), "segmentedLikeDislikeButtonViewModel");
        return estadoDaCurtida(ComentariosOrdem.achar(botao, "likeStatusEntity"), video);
    }

    private static String estadoDaCurtida(Object entidade, String video) {
        if (!video.equals(idDaChave(texto(ComentariosOrdem.caminho(entidade, "key")), 11))) return null;
        Object v = ComentariosOrdem.caminho(entidade, "likeStatus");
        return "LIKE".equals(v) ? "curti" : "DISLIKE".equals(v) ? "naoCurti" : "INDIFFERENT".equals(v) ? "" : null;
    }

    /** Pedido do youtubei/v1 para cada tipo (os mesmos nomes dos comentários); "" = tipo que não existe. */
    public static String pedidoCurtida(String tipo) {
        if ("curtir".equals(tipo)) return "like/like";
        if ("naoCurtir".equals(tipo)) return "like/dislike";
        if ("tirarCurtida".equals(tipo) || "tirarNaoCurtir".equals(tipo)) return "like/removelike";
        return "";
    }

    /** params que o site mandaria junto do pedido deste tipo; "" se a resposta não trouxe (o pedido vale sem ele). */
    public static String fichaCurtida(Object next, String video, String tipo) {
        String campo = "curtir".equals(tipo) ? "likeParams" : "naoCurtir".equals(tipo) ? "dislikeParams" : "removeLikeParams";
        return fichaCurtida(ComentariosOrdem.achar(ComentariosOrdem.caminho(next, "contents"), "segmentedLikeDislikeButtonViewModel"),
                video, campo, 0);
    }

    private static String fichaCurtida(Object o, String video, String campo, int fundo) {
        if (fundo > 80) return "";
        if (o instanceof Map) {
            Object cmd = ((Map<?, ?>) o).get("likeEndpoint");
            if (video.equals(ComentariosOrdem.caminho(cmd, "target", "videoId"))) {
                String p = texto(ComentariosOrdem.caminho(cmd, campo));
                if (!p.isEmpty()) return p;
            }
            for (Object v : ((Map<?, ?>) o).values()) {
                String r = fichaCurtida(v, video, campo, fundo + 1);
                if (!r.isEmpty()) return r;
            }
        } else if (o instanceof List) {
            for (Object v : (List<?>) o) {
                String r = fichaCurtida(v, video, campo, fundo + 1);
                if (!r.isEmpty()) return r;
            }
        }
        return "";
    }

    /** params do 1º comando `chave` (subscribeEndpoint / unsubscribeEndpoint) que é deste canal; "" se não há. */
    private static String ficha(Object o, String chave, String id, int fundo) {
        if (fundo > 80) return "";
        if (o instanceof Map) {
            Object cmd = ((Map<?, ?>) o).get(chave);
            Object canais = ComentariosOrdem.caminho(cmd, "channelIds");
            if (canais instanceof List && ((List<?>) canais).size() == 1 && id.equals(((List<?>) canais).get(0))) {
                String p = texto(ComentariosOrdem.caminho(cmd, "params"));
                if (!p.isEmpty()) return p;
            }
            for (Object v : ((Map<?, ?>) o).values()) {
                String r = ficha(v, chave, id, fundo + 1);
                if (!r.isEmpty()) return r;
            }
        } else if (o instanceof List) {
            for (Object v : (List<?>) o) {
                String r = ficha(v, chave, id, fundo + 1);
                if (!r.isEmpty()) return r;
            }
        }
        return "";
    }

    /**
     * A menor foto com pelo menos FOTO_MIN; se nenhuma chega lá (na colaboração só vem a de 88), a maior, pedida em
     * 176 px (o endereço do YouTube diz o tamanho: "=s88-").
     */
    static String foto(Object fotos) {
        if (!(fotos instanceof List)) return "";
        String melhor = "";
        int lado = 0;
        for (Object f : (List<?>) fotos) {
            String url = texto(ComentariosOrdem.caminho(f, "url"));
            if (url.startsWith("//")) url = "https:" + url;
            if (!url.startsWith("https://")) continue;
            Object w = ComentariosOrdem.caminho(f, "width");
            int l = w instanceof Number ? ((Number) w).intValue() : 0;
            Matcher m = TAMANHO_FOTO.matcher(url);
            if (l <= 0 && m.find() && m.group(1).length() < 6) l = Integer.parseInt(m.group(1));
            boolean troca = melhor.isEmpty() || (lado < FOTO_MIN ? l > lado : l >= FOTO_MIN && l < lado);
            if (troca) {
                melhor = url;
                lado = l;
            }
        }
        return lado >= FOTO_MIN ? melhor : TAMANHO_FOTO.matcher(melhor).replaceFirst("=s176-");
    }

    /** "28.1M subscribers" → 28100000 (os pedidos vão em inglês); "No subscribers" → 0; -1 se não veio. */
    static long inscritos(String t) {
        if (t == null) return -1;
        Matcher m = INSCRITOS.matcher(t);
        if (!m.find()) return t.toLowerCase(Locale.ROOT).startsWith("no subscribers") ? 0 : -1;
        try {
            double n = Double.parseDouble(m.group(1).replace(",", ""));
            String s = m.group(2) == null ? "" : m.group(2).toUpperCase(Locale.ROOT);
            return Math.round(n * ("K".equals(s) ? 1e3 : "M".equals(s) ? 1e6 : "B".equals(s) ? 1e9 : 1));
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    /**
     * Endereço da página de um canal no YouTube do celular (m.youtube.com); "" se não é a página de um canal
     * (só https, youtube.com, /channel/UC… ou /@nome; o resto do endereço sai).
     */
    public static String paginaCelular(String url) {
        Matcher m = PAGINA.matcher(url == null ? "" : url.trim());
        return m.matches() ? "https://m.youtube.com" + m.group(1) : "";
    }

    private static String texto(Object o) {
        return o instanceof String ? (String) o : "";
    }

    // ------------------------------------------------------------------ respostas à página

    /** Resposta de {acao:'canal'} (window.ldCanal). d null = sem os dados; inscrito e curtida null = não se sabe (sem conta). */
    public static String respostaCanal(String video, String estado, Dados d, Boolean inscrito, String curtida, String conta, String detalhe) {
        Dados x = d == null ? new Dados() : d;
        return "{\"video\":" + ComentariosTexto.aspas(video) + ",\"estado\":" + ComentariosTexto.aspas(estado)
                + ",\"nome\":" + ComentariosTexto.aspas(x.nome) + ",\"foto\":" + ComentariosTexto.aspas(x.foto)
                + ",\"url\":" + ComentariosTexto.aspas(x.url()) + ",\"id\":" + ComentariosTexto.aspas(x.id)
                + ",\"inscritos\":" + x.inscritos + ",\"inscrito\":" + inscrito
                + ",\"curtida\":" + (curtida == null ? "null" : ComentariosTexto.aspas(curtida))
                + ",\"conta\":" + ComentariosTexto.aspas(conta) + ",\"detalhe\":" + ComentariosTexto.aspas(detalhe) + "}";
    }

    /** Resposta de {acao:'inscrever'} (window.ldInscricao). pedido = o que a página pediu; inscrito = como ficou (null = não se sabe). */
    public static String respostaInscricao(String canal, String estado, boolean pedido, Boolean inscrito, String detalhe) {
        return "{\"canal\":" + ComentariosTexto.aspas(canal) + ",\"estado\":" + ComentariosTexto.aspas(estado)
                + ",\"pedido\":" + pedido + ",\"inscrito\":" + inscrito
                + ",\"detalhe\":" + ComentariosTexto.aspas(detalhe) + "}";
    }

    /** P34: resposta de {acao:'curtirVideo'} (window.ldCurtidaVideo). curtida = como ficou (null = não se sabe). */
    public static String respostaCurtida(String video, String estado, String tipo, String curtida, String detalhe) {
        return "{\"video\":" + ComentariosTexto.aspas(video) + ",\"estado\":" + ComentariosTexto.aspas(estado)
                + ",\"tipo\":" + ComentariosTexto.aspas(tipo)
                + ",\"curtida\":" + (curtida == null ? "null" : ComentariosTexto.aspas(curtida))
                + ",\"detalhe\":" + ComentariosTexto.aspas(detalhe) + "}";
    }
}
