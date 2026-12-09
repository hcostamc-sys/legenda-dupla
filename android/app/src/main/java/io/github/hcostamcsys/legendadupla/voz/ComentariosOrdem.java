package io.github.hcostamcsys.legendadupla.voz;

import java.util.List;
import java.util.Map;

/**
 * P21: leitura pura (sem rede e sem NewPipe) das respostas "next" do YouTube para a ordem dos comentários.
 * O NewPipe 0.27.1 só lê a ordem "Principais". O YouTube manda, no cabeçalho dos comentários
 * (commentsHeaderRenderer), o menu de ordem (sortFilterSubMenuRenderer) com uma ficha ("continuation")
 * para cada ordem: a 1ª é "Principais" e a 2ª é "Mais recentes".
 * Recebe o JSON já lido como Map/List (o JsonObject do nanojson é um LinkedHashMap e o JsonArray um ArrayList),
 * para poder ser testado sem o Android.
 */
public final class ComentariosOrdem {

    private ComentariosOrdem() {
    }

    /**
     * Ficha da seção de comentários na resposta "next" pedida com o videoId (o mesmo caminho do NewPipe).
     * "" se o vídeo não tem a seção (comentários desativados, ao vivo ou o YouTube mudou).
     */
    public static String fichaInicial(Object next) {
        Object lista = caminho(next, "contents", "twoColumnWatchNextResults", "results", "results", "contents");
        if (!(lista instanceof List)) return "";
        for (Object o : (List<?>) lista) {
            Object secao = caminho(o, "itemSectionRenderer");
            if (!"comments-section".equals(caminho(secao, "targetId"))) continue;
            Object conteudo = caminho(secao, "contents");
            if (!(conteudo instanceof List) || ((List<?>) conteudo).isEmpty()) return "";
            Object t = caminho(((List<?>) conteudo).get(0), "continuationItemRenderer", "continuationEndpoint",
                    "continuationCommand", "token");
            return t instanceof String ? (String) t : "";
        }
        return "";
    }

    /** Ficha da ordem "Mais recentes" (2º item do menu de ordem do cabeçalho). "" se o menu não veio. */
    public static String fichaRecentes(Object resposta) {
        Object cab = achar(resposta, "commentsHeaderRenderer");
        Object menu = achar(cab != null ? cab : resposta, "sortFilterSubMenuRenderer");
        Object itens = caminho(menu, "subMenuItems");
        if (!(itens instanceof List) || ((List<?>) itens).size() < 2) return "";
        Object cmd = achar(((List<?>) itens).get(1), "continuationCommand");
        Object t = caminho(cmd, "token");
        return t instanceof String ? (String) t : "";
    }

    /** Número de comentários escrito no cabeçalho ("1,234 Comments" → 1234). -1 se não veio. */
    public static int total(Object resposta) {
        Object cont = caminho(achar(resposta, "commentsHeaderRenderer"), "countText");
        String texto = textoDe(cont);
        String digitos = texto.replaceAll("[^0-9]", "");
        if (digitos.isEmpty() || digitos.length() > 9) return -1;
        return Integer.parseInt(digitos);
    }

    /** Texto de um objeto de texto do YouTube ({simpleText} ou {runs:[{text}]}). */
    static String textoDe(Object o) {
        Object s = caminho(o, "simpleText");
        if (s instanceof String) return (String) s;
        Object runs = caminho(o, "runs");
        if (!(runs instanceof List)) return "";
        StringBuilder r = new StringBuilder();
        for (Object run : (List<?>) runs) {
            Object t = caminho(run, "text");
            if (t instanceof String) r.append((String) t);
        }
        return r.toString();
    }

    /** Segue as chaves dentro de mapas; null se alguma faltar. */
    static Object caminho(Object o, String... chaves) {
        Object atual = o;
        for (String c : chaves) {
            if (!(atual instanceof Map)) return null;
            atual = ((Map<?, ?>) atual).get(c);
        }
        return atual;
    }

    /** Primeiro valor da chave em qualquer profundidade (busca em profundidade, na ordem do JSON). */
    static Object achar(Object o, String chave) {
        if (o instanceof Map) {
            Map<?, ?> m = (Map<?, ?>) o;
            if (m.containsKey(chave)) return m.get(chave);
            for (Object v : m.values()) {
                Object r = achar(v, chave);
                if (r != null) return r;
            }
        } else if (o instanceof List) {
            for (Object v : (List<?>) o) {
                Object r = achar(v, chave);
                if (r != null) return r;
            }
        }
        return null;
    }
}
