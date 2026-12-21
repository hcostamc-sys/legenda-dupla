package io.github.hcostamcsys.legendadupla.voz;

/**
 * P17: partes puras dos comentários do vídeo (sem rede e sem NewPipe), para poder testar sem o Android:
 * texto do comentário (o YouTube manda HTML) em texto simples e montagem do JSON entregue à página.
 */
public final class ComentariosTexto {

    private ComentariosTexto() {
    }

    /** HTML do comentário em texto simples: quebras de linha mantidas, marcas tiradas, entidades decodificadas. */
    public static String textoDoHtml(String html) {
        if (html == null || html.isEmpty()) return "";
        String s = html.replaceAll("(?i)<br\\s*/?>", "\n").replaceAll("<[^>]*>", "");
        StringBuilder r = new StringBuilder(s.length());
        int i = 0;
        while (i < s.length()) {
            char c = s.charAt(i);
            if (c == '&') {
                int fim = s.indexOf(';', i);
                if (fim > i + 1 && fim - i <= 10) {
                    String ent = s.substring(i + 1, fim);
                    int cp = entidade(ent);
                    if (cp >= 0) {
                        r.appendCodePoint(cp);
                        i = fim + 1;
                        continue;
                    }
                }
            }
            r.append(c);
            i++;
        }
        return r.toString().replace(' ', ' ').replace("﻿", "").trim();
    }

    private static int entidade(String e) {
        switch (e) {
            case "amp": return '&';
            case "lt": return '<';
            case "gt": return '>';
            case "quot": return '"';
            case "apos": return '\'';
            case "nbsp": return ' ';
            default: break;
        }
        try {
            if (e.startsWith("#x") || e.startsWith("#X")) return Integer.parseInt(e.substring(2), 16);
            if (e.startsWith("#")) return Integer.parseInt(e.substring(1));
        } catch (NumberFormatException ex) {
            return -1;
        }
        return -1;
    }

    /** Texto entre aspas, escapado para JSON. */
    public static String aspas(String s) {
        if (s == null) s = "";
        StringBuilder r = new StringBuilder(s.length() + 2).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': r.append("\\\""); break;
                case '\\': r.append("\\\\"); break;
                case '\n': r.append("\\n"); break;
                case '\r': r.append("\\r"); break;
                case '\t': r.append("\\t"); break;
                default:
                    if (c < 0x20 || c == ' ' || c == ' ') r.append(String.format("\\u%04x", (int) c));
                    else r.append(c);
            }
        }
        return r.append('"').toString();
    }

    /** Um comentário já lido, no formato entregue à página. */
    public static final class Item {
        /** P21: id do comentário no YouTube ("" se não veio). */
        public String id = "";
        /** P21: id do comentário principal, se este é uma resposta ("" se é principal). */
        public String paiId = "";
        public String autor = "";
        public String texto = "";
        /** Curtidas exatas (-1: não informado). */
        public int curtidas = -1;
        /** Curtidas como o YouTube escreve (ex.: "1.2K"). */
        public String curtidasTexto = "";
        /** Data como o YouTube escreve (em inglês, ex.: "2 years ago"). */
        public String data = "";
        /** Data aproximada em milissegundos desde 1970 (0: não informada). A página escreve no idioma dela. */
        public long em = 0;
        /** Número de respostas (-1: não informado). */
        public int respostas = -1;
        /** Ficha para pedir as respostas como uma página ("" se não houver). */
        public String respostasPagina = "";
        public boolean fixado;
        public boolean coracao;
        public boolean verificado;
        /** Comentário do dono do canal. */
        public boolean dono;
        /** P25: curtida da conta neste comentário: "curti", "naoCurti" ou "" (sem conta ou sem curtida). */
        public String minhaCurtida = "";
        /** P25: o app tem as fichas para curtir / tirar a curtida deste comentário com a conta. */
        public boolean acoes;
        /** P25: o app tem a ficha para responder a este comentário com a conta. */
        public boolean podeResponder;

        public String json() {
            return "{\"id\":" + aspas(id) + ",\"paiId\":" + aspas(paiId) + ",\"autor\":" + aspas(autor) + ",\"texto\":" + aspas(texto)
                    + ",\"curtidas\":" + curtidas + ",\"curtidasTexto\":" + aspas(curtidasTexto)
                    + ",\"data\":" + aspas(data) + ",\"em\":" + em
                    + ",\"respostas\":" + respostas + ",\"respostasPagina\":" + aspas(respostasPagina)
                    + ",\"fixado\":" + fixado + ",\"coracao\":" + coracao
                    + ",\"verificado\":" + verificado + ",\"dono\":" + dono
                    + ",\"minhaCurtida\":" + aspas(minhaCurtida) + ",\"acoes\":" + acoes + ",\"podeResponder\":" + podeResponder + "}";
        }
    }

    /**
     * Resposta à página (window.ldComentarios).
     * estado: "ok", "desativados", "aoVivo" (vídeo com chat ao vivo), "indisponivel" (vídeo privado ou removido),
     * "semInternet" ou "erro". total: número de comentários (-1: não informado; só na primeira página).
     */
    public static String resposta(String id, String pagina, String estado, int total,
                                  java.util.List<Item> itens, String proxima, String detalhe) {
        return resposta(id, pagina, estado, total, itens, proxima, detalhe, "");
    }

    /**
     * P21: o mesmo, com campos a mais no fim (extra = trecho JSON começando por vírgula, ex.: ,"ordem":"recentes").
     * Campos do P21: ordem ("principais" ou "recentes") e ordemIndisponivel (true: o YouTube não mandou o menu de
     * ordem; a lista veio em "Principais").
     */
    public static String resposta(String id, String pagina, String estado, int total,
                                  java.util.List<Item> itens, String proxima, String detalhe, String extra) {
        StringBuilder r = new StringBuilder(256 + (itens == null ? 0 : itens.size() * 200));
        r.append("{\"id\":").append(aspas(id))
                .append(",\"pagina\":").append(aspas(pagina))
                .append(",\"estado\":").append(aspas(estado))
                .append(",\"total\":").append(total)
                .append(",\"comentarios\":[");
        if (itens != null) {
            for (int i = 0; i < itens.size(); i++) {
                if (i > 0) r.append(',');
                r.append(itens.get(i).json());
            }
        }
        r.append("],\"proxima\":").append(aspas(proxima))
                .append(",\"detalhe\":").append(aspas(detalhe));
        if (extra != null) r.append(extra);
        return r.append('}').toString();
    }

    /**
     * P21: resposta final da leitura em lote (window.ldComentariosTodos): principais e respostas na ordem da tela
     * (cada principal seguido das suas respostas, com paiId). estado como em resposta; total = número do vídeo
     * (-1: não veio); completo = leu tudo (false: parou no limite ou numa falha no meio, com o que já tinha).
     */
    public static String respostaTodos(String id, String estado, int total, int limite, boolean completo,
                                       java.util.List<Item> itens, String detalhe) {
        StringBuilder r = new StringBuilder(256 + (itens == null ? 0 : itens.size() * 220));
        r.append("{\"id\":").append(aspas(id))
                .append(",\"estado\":").append(aspas(estado))
                .append(",\"total\":").append(total)
                .append(",\"limite\":").append(limite)
                .append(",\"completo\":").append(completo)
                .append(",\"comentarios\":[");
        if (itens != null) {
            for (int i = 0; i < itens.size(); i++) {
                if (i > 0) r.append(',');
                r.append(itens.get(i).json());
            }
        }
        r.append("],\"detalhe\":").append(aspas(detalhe)).append('}');
        return r.toString();
    }

    /** P21: andamento da leitura em lote: quantos comentários (com respostas) já foram lidos. */
    public static String progressoTodos(String id, int lidos) {
        return "{\"id\":" + aspas(id) + ",\"progresso\":" + lidos + "}";
    }
}
