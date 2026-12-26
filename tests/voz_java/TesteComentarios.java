import io.github.hcostamcsys.legendadupla.voz.ComentariosConta;
import io.github.hcostamcsys.legendadupla.voz.ComentariosOrdem;
import io.github.hcostamcsys.legendadupla.voz.ComentariosTexto;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.HashMap;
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

    public static void main(String[] a) throws Exception {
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
        igual("resposta", "{\"id\":\"abcdefghijk\",\"pagina\":\"\",\"estado\":\"ok\",\"total\":1234,\"comentarios\":[{\"id\":\"\",\"paiId\":\"\",\"autor\":\"@ana\",\"texto\":\"Olá\\n\\\"mundo\\\"\",\"curtidas\":12,\"curtidasTexto\":\"\",\"data\":\"\",\"em\":0,\"respostas\":3,\"respostasPagina\":\"ficha\",\"fixado\":true,\"coracao\":false,\"verificado\":false,\"dono\":false,\"minhaCurtida\":\"\",\"acoes\":false,\"podeResponder\":false}],\"proxima\":\"prox\",\"detalhe\":\"\"}", r);
        igual("desativados", "{\"id\":\"x\",\"pagina\":\"\",\"estado\":\"desativados\",\"total\":-1,\"comentarios\":[],\"proxima\":\"\",\"detalhe\":\"\"}",
                ComentariosTexto.resposta("x", "", "desativados", -1, null, "", ""));

        // P21: extra no fim, lote e andamento
        igual("resposta com ordem", "{\"id\":\"x\",\"pagina\":\"\",\"estado\":\"ok\",\"total\":5,\"comentarios\":[],\"proxima\":\"\",\"detalhe\":\"\",\"ordem\":\"recentes\"}",
                ComentariosTexto.resposta("x", "", "ok", 5, null, "", "", ",\"ordem\":\"recentes\""));
        ComentariosTexto.Item resp = new ComentariosTexto.Item();
        resp.id = "r1";
        resp.paiId = "c1";
        // P44: a leitura para a busca vai por partes, com a ficha de onde continuar
        igual("parte", "{\"id\":\"x\",\"parte\":true,\"total\":6746,\"comentarios\":[" + resp.json() + "," + resp.json() + "],\"proxima\":\"F2\"}",
                ComentariosTexto.parteTodos("x", 6746, java.util.Arrays.asList(resp, resp), "F2"));
        igual("parte vazia", "{\"id\":\"x\",\"parte\":true,\"total\":-1,\"comentarios\":[],\"proxima\":\"\"}",
                ComentariosTexto.parteTodos("x", -1, null, ""));
        igual("fim da leitura", "{\"id\":\"x\",\"estado\":\"recusado\",\"total\":6746,\"falhas\":1,\"proxima\":\"F9\",\"detalhe\":\"HTTP \\\"403\\\"\"}",
                ComentariosTexto.fimTodos("x", "recusado", 6746, 1, "F9", "HTTP \"403\""));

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

        // P25: conta do YouTube (cabeçalho, fichas das ações, comentário criado). Pasta dos exemplos = 1º argumento.
        String pasta = a.length > 0 ? a[0] : "tests/voz_java";
        String cookie = "PREF=hl=pt; SAPISID=ABC123/xyz; __Secure-1PAPISID=P1VAL; __Secure-3PAPISID=P3VAL; LOGIN_INFO=x";
        igual("valor do cookie", "ABC123/xyz", ComentariosConta.valorCookie(cookie, "SAPISID"));
        igual("cookie ausente", "", ComentariosConta.valorCookie(cookie, "NADA"));
        igual("tem conta", true, ComentariosConta.temConta(cookie));
        igual("sem conta (sem SAPISID)", false, ComentariosConta.temConta("PREF=hl=pt; LOGIN_INFO=x"));
        igual("sem conta (null)", false, ComentariosConta.temConta(null));
        igual("SAPISID pelo 3PAPISID", "P3VAL", ComentariosConta.sapisid("__Secure-3PAPISID=P3VAL"));
        // sha1("1700000000 ABC123/xyz https://www.youtube.com") etc., conferidos com o hashlib do Python
        igual("autorização", "SAPISIDHASH 1700000000_fb852177dffdee4f485473cafb9b7e91e2cdcc1a"
                        + " SAPISID1PHASH 1700000000_d45d841e1105ff8e09f53faf572f83ce8b5d5ca7"
                        + " SAPISID3PHASH 1700000000_6b1553dde6b722f7a58d03c10a86a8e315401029",
                ComentariosConta.autorizacao(cookie, 1700000000L, ComentariosConta.ORIGEM));
        Map<String, String> cabs = ComentariosConta.cabecalhos(cookie, 1700000000L);
        igual("cabeçalhos", "[Authorization, Cookie, X-Origin, Origin, X-Goog-AuthUser]", cabs.keySet());
        igual("cookie no cabeçalho", cookie, cabs.get("Cookie"));
        igual("sem conta, sem cabeçalhos", 0, ComentariosConta.cabecalhos("PREF=x", 1L).size());

        // Resposta "next" real do YouTube sem conta (dQw4w9WgXcQ, 21/12/2026, cortada em 1 comentário).
        Object sem = Json.ler(ler(pasta + "/comentarios_next_sem_conta.json"));
        Map<String, ComentariosConta.Fichas> fs = new HashMap<>();
        igual("sem conta: comentários vistos", 1, ComentariosConta.lerFichas(sem, fs));
        ComentariosConta.Fichas f0 = fs.get("UgwPwTibxdgqCHZxktd4AaABAg");
        igual("sem conta: sem ficha de curtir", false, f0.podeCurtir());
        igual("sem conta: sem ficha de resposta", "", f0.responder);
        igual("sem conta: curtida vazia", "", f0.minhaCurtida);
        igual("sem conta: não reconhecida", false, ComentariosConta.reconhecida(sem));
        igual("sem conta: sem ficha de comentário novo", "", ComentariosConta.fichaComentarioNovo(sem));

        // Com conta: o mesmo comentário no formato que o site recebe logado (performCommentActionEndpoint em cada
        // comando, createReplyParams no replyCommand, createCommentParams no simplebox), mais uma resposta "não curti"
        // e um comentário no formato antigo (commentRenderer). Montado a partir do formato público; conferir no celular.
        Object com = Json.ler(ler(pasta + "/comentarios_next_com_conta.json"));
        fs.clear();
        igual("com conta: comentários vistos", 3, ComentariosConta.lerFichas(com, fs));
        ComentariosConta.Fichas f1 = fs.get("UgwPwTibxdgqCHZxktd4AaABAg");
        igual("com conta: curtir", "ACAO_CURTIR", f1.ficha("curtir"));
        igual("com conta: tirar curtida", "ACAO_TIRAR_CURTIDA", f1.ficha("tirarCurtida"));
        igual("com conta: não curtir", "ACAO_NAO_CURTIR", f1.ficha("naoCurtir"));
        igual("com conta: tirar não curti", "ACAO_TIRAR_NAO_CURTIR", f1.ficha("tirarNaoCurtir"));
        igual("com conta: tipo desconhecido", "", f1.ficha("outro"));
        igual("com conta: responder", "FICHA_RESPOSTA", f1.responder);
        igual("com conta: já curti", "curti", f1.minhaCurtida);
        igual("com conta: pode curtir", true, f1.podeCurtir());
        ComentariosConta.Fichas f2 = fs.get("RESPOSTA_1.abc");
        igual("resposta: não curti", "naoCurti", f2.minhaCurtida);
        igual("resposta: curtir", "R_CURTIR", f2.curtir);
        igual("resposta: sem ficha de resposta", "", f2.responder);
        ComentariosConta.Fichas f3 = fs.get("ANTIGO_1");
        igual("antigo: curtir", "ANT_CURTIR", f3.curtir);
        igual("antigo: tirar curtida", "ANT_TIRAR", f3.tirarCurtida);
        igual("antigo: tirar não curti", "ANT_TIRAR_NAO", f3.tirarNaoCurtir);
        igual("antigo: responder", "ANT_RESPONDER", f3.responder);
        igual("antigo: não curti", "naoCurti", f3.minhaCurtida);
        igual("com conta: reconhecida", true, ComentariosConta.reconhecida(com));
        igual("com conta: ficha de comentário novo", "FICHA_COMENTARIO_NOVO", ComentariosConta.fichaComentarioNovo(com));
        igual("reconhecida sem dizer", null, ComentariosConta.reconhecida(Json.ler("{}")));

        // Guarda por vídeo
        ComentariosConta.guardar("video000001", fs, "FICHA_COMENTARIO_NOVO");
        igual("guardada", "ACAO_CURTIR", ComentariosConta.fichasDe("video000001", "UgwPwTibxdgqCHZxktd4AaABAg").curtir);
        igual("outro vídeo não vê", null, ComentariosConta.fichasDe("video000002", "UgwPwTibxdgqCHZxktd4AaABAg"));
        ComentariosConta.mudouCurtida("video000001", "UgwPwTibxdgqCHZxktd4AaABAg", "");
        igual("curtida mudou", "", ComentariosConta.fichasDe("video000001", "UgwPwTibxdgqCHZxktd4AaABAg").minhaCurtida);
        ComentariosConta.guardar("video000001", new HashMap<>(), "");
        igual("ficha nova mantida", "FICHA_COMENTARIO_NOVO", ComentariosConta.fichaNovoDe("video000001"));
        ComentariosConta.guardar("video000002", null, "");
        igual("vídeo novo apaga", null, ComentariosConta.fichasDe("video000001", "UgwPwTibxdgqCHZxktd4AaABAg"));
        igual("vídeo novo sem ficha nova", "", ComentariosConta.fichaNovoDe("video000002"));
        igual("curtida depois", "curti|naoCurti||", ComentariosConta.curtidaDepois("curtir") + "|" + ComentariosConta.curtidaDepois("naoCurtir")
                + "|" + ComentariosConta.curtidaDepois("tirarCurtida") + "|" + ComentariosConta.curtidaDepois("tirarNaoCurtir"));

        // Resultado das ações
        igual("status perform", "STATUS_SUCCEEDED", ComentariosConta.status(Json.ler("{\"actionResults\":[{\"status\":\"STATUS_SUCCEEDED\",\"feedback\":\"FEEDBACK_LIKE\"}]}")));
        igual("status create", "STATUS_FAILED", ComentariosConta.status(Json.ler("{\"actionResult\":{\"status\":\"STATUS_FAILED\"}}")));
        igual("sem status", "", ComentariosConta.status(Json.ler("{\"responseContext\":{}}")));
        igual("erro do YouTube", "401: Request had invalid authentication credentials.",
                ComentariosConta.erroYoutube(Json.ler("{\"error\":{\"code\":401,\"message\":\"Request had invalid authentication credentials.\",\"status\":\"UNAUTHENTICATED\"}}")));
        igual("sem erro", "", ComentariosConta.erroYoutube(Json.ler("{}")));

        // Comentário criado (formato novo, montado do formato público) e antigo
        Object criado = Json.ler(ler(pasta + "/comentario_criado.json"));
        ComentariosTexto.Item novo = ComentariosConta.lerCriado(criado);
        igual("criado: id", "NOVO_1.xyz", novo.id);
        igual("criado: texto", "Minha resposta", novo.texto);
        igual("criado: autor", "@heric", novo.autor);
        igual("criado: status", "STATUS_SUCCEEDED", ComentariosConta.status(criado));
        fs.clear();
        ComentariosConta.lerFichas(criado, fs);
        igual("criado: fichas", "N_CURTIR", fs.get("NOVO_1.xyz").curtir);
        ComentariosTexto.Item velho = ComentariosConta.lerCriado(Json.ler("{\"actions\":[{\"createCommentAction\":{\"contents\":{\"commentThreadRenderer\":{\"comment\":{\"commentRenderer\":{\"commentId\":\"V1\",\"authorText\":{\"simpleText\":\"@eu\"},\"contentText\":{\"runs\":[{\"text\":\"Olá \"},{\"text\":\"mundo\"}]},\"publishedTimeText\":{\"runs\":[{\"text\":\"agora\"}]}}}}}}}]}"));
        igual("criado antigo", "V1|@eu|Olá mundo|agora", velho.id + "|" + velho.autor + "|" + velho.texto + "|" + velho.data);
        igual("nada criado", null, ComentariosConta.lerCriado(Json.ler("{\"actions\":[]}")));

        // Conta pelo menu
        String[] menu = ComentariosConta.contaDoMenu(Json.ler("{\"actions\":[{\"openPopupAction\":{\"popup\":{\"multiPageMenuRenderer\":{\"header\":{\"activeAccountHeaderRenderer\":{\"accountName\":{\"simpleText\":\"Heric\"},\"channelHandle\":{\"simpleText\":\"@heric\"},\"accountPhoto\":{\"thumbnails\":[{\"url\":\"p48\"},{\"url\":\"p88\"}]}}}}}}}]}"));
        igual("menu da conta", "Heric|@heric|p88", String.join("|", menu));
        igual("menu vazio", "||", String.join("|", ComentariosConta.contaDoMenu(Json.ler("{}"))));

        // Respostas à página
        igual("resposta da ação", "{\"acao\":\"comentarioCurtir\",\"video\":\"v\",\"comentario\":\"c\",\"tipo\":\"curtir\",\"estado\":\"semConta\",\"minhaCurtida\":\"\",\"comentarioNovo\":null,\"detalhe\":\"\",\"bruto\":\"\"}",
                ComentariosConta.respostaAcao("comentarioCurtir", "v", "c", "curtir", "semConta", "", null, "", ""));
        igual("resposta da conta", "{\"logado\":false,\"estado\":\"semConta\",\"nome\":\"\",\"arroba\":\"\",\"foto\":\"\",\"detalhe\":\"\"}",
                ComentariosConta.respostaConta(false, "semConta", "", "", "", ""));
        ComentariosTexto.Item comConta = new ComentariosTexto.Item();
        comConta.minhaCurtida = "curti";
        comConta.acoes = true;
        igual("item com conta", true, comConta.json().endsWith(",\"minhaCurtida\":\"curti\",\"acoes\":true,\"podeResponder\":false}"));

        if (falhas > 0) {
            System.out.println(falhas + " falha(s)");
            System.exit(1);
        }
        System.out.println("Comentários: tudo certo");
    }

    static String ler(String caminho) throws Exception {
        return new String(Files.readAllBytes(Paths.get(caminho)), StandardCharsets.UTF_8);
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
