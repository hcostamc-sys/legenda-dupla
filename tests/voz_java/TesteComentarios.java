import io.github.hcostamcsys.legendadupla.voz.ComentariosOrdem;
import io.github.hcostamcsys.legendadupla.voz.ComentariosTexto;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** P17: partes puras dos comentários (texto do HTML e JSON entregue à página). */
public class TesteComentarios {
    static int falhas = 0;

    static void igual(String nome, Object esperado, Object obtido) {
        if (!String.valueOf(esperado).equals(String.valueOf(obtido))) {
            falhas++;
            System.out.println("FALHOU " + nome + ": esperado [" + esperado + "], veio [" + obtido + "]");
        } else {
            System.out.println("ok " + nome);
        }
    }

    public static void main(String[] a) {
        igual("quebra de linha", "linha 1\nlinha 2", ComentariosTexto.textoDoHtml("linha 1<br>linha 2"));
        igual("marcas", "negrito e link", ComentariosTexto.textoDoHtml("<b>negrito</b> e <a href=\"https://x.y/?a=1&amp;b=2\">link</a>"));
        igual("entidades", "a & b < c > d \"e\" 'f' ação", ComentariosTexto.textoDoHtml("a &amp; b &lt; c &gt; d &quot;e&quot; &#39;f&#39; a&#xE7;&#227;o"));
        igual("emoji por número", "ok 😀", ComentariosTexto.textoDoHtml("ok &#128512;"));
        igual("& solto", "R&D e 5 & 6", ComentariosTexto.textoDoHtml("R&D e 5 & 6"));
        igual("vazio", "", ComentariosTexto.textoDoHtml(null));
        igual("aspas JSON", "\"a\\\"b\\\\c\\nd\\u0001\"", ComentariosTexto.aspas("a\"b\\c\nd\u0001"));

        ComentariosTexto.Item it = new ComentariosTexto.Item();
        it.autor = "@ana";
        it.texto = "Olá\n\"mundo\"";
        it.curtidas = 12;
        it.respostas = 3;
        it.respostasPagina = "ficha";
        it.fixado = true;
        List<ComentariosTexto.Item> l = new ArrayList<>();
        l.add(it);
        String r = ComentariosTexto.resposta("abcdefghijk", "", "ok", 1234, l, "prox", "");
        igual("resposta", "{\"id\":\"abcdefghijk\",\"pagina\":\"\",\"estado\":\"ok\",\"total\":1234,\"comentarios\":[{\"id\":\"\",\"paiId\":\"\",\"autor\":\"@ana\",\"texto\":\"Olá\\n\\\"mundo\\\"\",\"curtidas\":12,\"curtidasTexto\":\"\",\"data\":\"\",\"em\":0,\"respostas\":3,\"respostasPagina\":\"ficha\",\"fixado\":true,\"coracao\":false,\"verificado\":false,\"dono\":false}],\"proxima\":\"prox\",\"detalhe\":\"\"}", r);
        igual("desativados", "{\"id\":\"x\",\"pagina\":\"\",\"estado\":\"desativados\",\"total\":-1,\"comentarios\":[],\"proxima\":\"\",\"detalhe\":\"\"}",
                ComentariosTexto.resposta("x", "", "desativados", -1, null, "", ""));

        // P21: extra no fim, lote e andamento
        igual("resposta com ordem", "{\"id\":\"x\",\"pagina\":\"\",\"estado\":\"ok\",\"total\":5,\"comentarios\":[],\"proxima\":\"\",\"detalhe\":\"\",\"ordem\":\"recentes\"}",
                ComentariosTexto.resposta("x", "", "ok", 5, null, "", "", ",\"ordem\":\"recentes\""));
        ComentariosTexto.Item resp = new ComentariosTexto.Item();
        resp.id = "r1";
        resp.paiId = "c1";
        List<ComentariosTexto.Item> lote = new ArrayList<>();
        lote.add(resp);
        igual("lote", "{\"id\":\"x\",\"estado\":\"ok\",\"total\":-1,\"limite\":1000,\"completo\":true,\"comentarios\":[{\"id\":\"r1\",\"paiId\":\"c1\",\"autor\":\"\",\"texto\":\"\",\"curtidas\":-1,\"curtidasTexto\":\"\",\"data\":\"\",\"em\":0,\"respostas\":-1,\"respostasPagina\":\"\",\"fixado\":false,\"coracao\":false,\"verificado\":false,\"dono\":false}],\"detalhe\":\"\"}",
                ComentariosTexto.respostaTodos("x", "ok", -1, 1000, true, lote, ""));
        igual("andamento", "{\"id\":\"x\",\"progresso\":40}", ComentariosTexto.progressoTodos("x", 40));

        // P21: menu de ordem (formato das respostas "next" do YouTube, resumido)
        Object next = Json.ler("{\"contents\":{\"twoColumnWatchNextResults\":{\"results\":{\"results\":{\"contents\":["
                + "{\"videoPrimaryInfoRenderer\":{}},"
                + "{\"itemSectionRenderer\":{\"targetId\":\"comments-section\",\"contents\":[{\"continuationItemRenderer\":"
                + "{\"continuationEndpoint\":{\"continuationCommand\":{\"token\":\"FICHA_SECAO\"}}}}]}}]}}}}}");
        igual("ficha da seção", "FICHA_SECAO", ComentariosOrdem.fichaInicial(next));
        igual("sem seção", "", ComentariosOrdem.fichaInicial(Json.ler("{\"contents\":{}}")));
        Object cab = Json.ler("{\"onResponseReceivedEndpoints\":["
                + "{\"reloadContinuationItemsCommand\":{\"slot\":\"RELOAD_CONTINUATION_SLOT_HEADER\",\"continuationItems\":[{\"commentsHeaderRenderer\":{"
                + "\"countText\":{\"runs\":[{\"text\":\"1,234\"},{\"text\":\" Comments\"}]},"
                + "\"sortMenu\":{\"sortFilterSubMenuRenderer\":{\"subMenuItems\":["
                + "{\"title\":\"Top comments\",\"selected\":true,\"serviceEndpoint\":{\"continuationCommand\":{\"token\":\"FICHA_PRINCIPAIS\"}}},"
                + "{\"title\":\"Newest first\",\"selected\":false,\"serviceEndpoint\":{\"clickTrackingParams\":\"x\",\"continuationCommand\":{\"token\":\"FICHA_RECENTES\",\"request\":\"CONTINUATION_REQUEST_TYPE_WATCH_NEXT\"}}}"
                + "]}}}}]}},"
                + "{\"reloadContinuationItemsCommand\":{\"slot\":\"RELOAD_CONTINUATION_SLOT_BODY\",\"continuationItems\":[]}}]}");
        igual("ficha de Mais recentes", "FICHA_RECENTES", ComentariosOrdem.fichaRecentes(cab));
        igual("total do cabeçalho", 1234, ComentariosOrdem.total(cab));
        igual("total simpleText", 7, ComentariosOrdem.total(Json.ler("{\"commentsHeaderRenderer\":{\"countText\":{\"simpleText\":\"7 Comments\"}}}")));
        igual("sem menu", "", ComentariosOrdem.fichaRecentes(Json.ler("{\"commentsHeaderRenderer\":{\"countText\":{\"simpleText\":\"3\"}}}")));
        igual("menu com 1 item", "", ComentariosOrdem.fichaRecentes(Json.ler("{\"sortFilterSubMenuRenderer\":{\"subMenuItems\":[{\"serviceEndpoint\":{\"continuationCommand\":{\"token\":\"A\"}}}]}}")));
        igual("sem total", -1, ComentariosOrdem.total(Json.ler("{}")));

        if (falhas > 0) {
            System.out.println(falhas + " falha(s)");
            System.exit(1);
        }
        System.out.println("Comentários: tudo certo");
    }

    /** Leitor de JSON mínimo, só para os exemplos do teste (objeto = LinkedHashMap, lista = ArrayList). */
    static final class Json {
        private final String s;
        private int i;

        private Json(String s) {
            this.s = s;
        }

        static Object ler(String s) {
            return new Json(s).valor();
        }

        private void espacos() {
            while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++;
        }

        private Object valor() {
            espacos();
            char c = s.charAt(i);
            if (c == '{') {
                Map<String, Object> m = new LinkedHashMap<>();
                i++;
                espacos();
                if (s.charAt(i) == '}') { i++; return m; }
                while (true) {
                    espacos();
                    String k = (String) valor();
                    espacos();
                    i++; // :
                    m.put(k, valor());
                    espacos();
                    if (s.charAt(i++) == '}') return m;
                }
            }
            if (c == '[') {
                List<Object> l = new ArrayList<>();
                i++;
                espacos();
                if (s.charAt(i) == ']') { i++; return l; }
                while (true) {
                    l.add(valor());
                    espacos();
                    if (s.charAt(i++) == ']') return l;
                }
            }
            if (c == '"') {
                StringBuilder r = new StringBuilder();
                i++;
                while (s.charAt(i) != '"') {
                    if (s.charAt(i) == '\\') i++;
                    r.append(s.charAt(i++));
                }
                i++;
                return r.toString();
            }
            if (s.startsWith("true", i)) { i += 4; return Boolean.TRUE; }
            if (s.startsWith("false", i)) { i += 5; return Boolean.FALSE; }
            if (s.startsWith("null", i)) { i += 4; return null; }
            int ini = i;
            while (i < s.length() && "+-0123456789.eE".indexOf(s.charAt(i)) >= 0) i++;
            return Double.parseDouble(s.substring(ini, i));
        }
    }
}
