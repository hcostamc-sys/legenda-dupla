import io.github.hcostamcsys.legendadupla.voz.ComentariosTexto;

import java.util.ArrayList;
import java.util.List;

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
        igual("resposta", "{\"id\":\"abcdefghijk\",\"pagina\":\"\",\"estado\":\"ok\",\"total\":1234,\"comentarios\":[{\"autor\":\"@ana\",\"texto\":\"Olá\\n\\\"mundo\\\"\",\"curtidas\":12,\"curtidasTexto\":\"\",\"data\":\"\",\"em\":0,\"respostas\":3,\"respostasPagina\":\"ficha\",\"fixado\":true,\"coracao\":false,\"verificado\":false,\"dono\":false}],\"proxima\":\"prox\",\"detalhe\":\"\"}", r);
        igual("desativados", "{\"id\":\"x\",\"pagina\":\"\",\"estado\":\"desativados\",\"total\":-1,\"comentarios\":[],\"proxima\":\"\",\"detalhe\":\"\"}",
                ComentariosTexto.resposta("x", "", "desativados", -1, null, "", ""));
        if (falhas > 0) {
            System.out.println(falhas + " falha(s)");
            System.exit(1);
        }
        System.out.println("Comentários: tudo certo");
    }
}
