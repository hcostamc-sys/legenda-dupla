import io.github.hcostamcsys.legendadupla.voz.CanalTexto;
import io.github.hcostamcsys.legendadupla.voz.ComentariosConta;

import java.util.List;
import java.util.Map;

/**
 * P30: partes puras do canal do vídeo (dados, inscrição, endereço da página, respostas à página).
 * Exemplos: respostas "next" reais do YouTube sem conta (22/12/2026), só com as partes lidas:
 * canal_next_um.json (arj7oStGLkU), canal_next_varios.json (a-iReT6fwVI, dois canais) e canal_next_musica.json (0ujGBLX7U2Y).
 * canal_next_curtida.json (P34, 23/12/2026): os botões de curtir do vídeo arj7oStGLkU.
 * O estado "inscrito" com a conta é o mesmo exemplo com o valor trocado: conferir no celular.
 */
public class TesteCanal {
    static final String TED = "UCAuUUnT6oDeKwE6v1NGQxug";
    static final String KSI = "UCGmnsW623G1r-Chmo5RB4Yw";
    static final String OFICIAL = "UC1mupr-2YbkxQVmcO3ve6SA";

    static void igual(String nome, Object esperado, Object obtido) {
        TesteComentarios.igual(nome, esperado, obtido);
    }

    static Object json(String s) {
        return TesteComentarios.Json.ler(s);
    }

    public static void main(String[] a) throws Exception {
        String pasta = a.length > 0 ? a[0] : "tests/voz_java";
        String textoUm = TesteComentarios.ler(pasta + "/canal_next_um.json");
        String textoVarios = TesteComentarios.ler(pasta + "/canal_next_varios.json");
        String textoMusica = TesteComentarios.ler(pasta + "/canal_next_musica.json");

        // Um canal
        Object um = json(textoUm);
        CanalTexto.Dados d = CanalTexto.ler(um);
        igual("um: nome", "TED", d.nome);
        igual("um: id", TED, d.id);
        igual("um: foto de 176", true, d.foto.startsWith("https://yt3.ggpht.com/") && d.foto.contains("=s176-"));
        igual("um: endereço", "https://www.youtube.com/channel/" + TED, d.url());
        igual("um: inscritos", 28100000L, d.inscritos);
        igual("um: não inscrito", false, d.inscrito);
        igual("um: ficha de inscrever", "EgIIAxgAIgthcmo3b1N0R0xrVQ%3D%3D", d.fichaInscrever);
        igual("um: ficha de cancelar", "CgIIAxILYXJqN29TdEdMa1UYAA%3D%3D", d.fichaCancelar);
        igual("um: visitante", false, ComentariosConta.reconhecida(um));

        // Com a conta inscrita: formato novo (estado nas atualizações) e antigo (estado só no botão)
        Object inscrito = json(textoUm.replace("\"subscribed\": false", "\"subscribed\": true"));
        igual("inscrito: sim", true, CanalTexto.ler(inscrito).inscrito);
        Object antigo = json(textoUm.replace("\"subscribed\": false", "\"subscribed\": true").replace("subscriptionStateEntity", "outraCoisa"));
        igual("formato antigo: pelo botão", true, CanalTexto.ler(antigo).inscrito);
        Object semEstado = json(textoUm.replace("subscriptionStateEntity", "outraCoisa").replace("\"subscribed\"", "\"nada\""));
        igual("sem estado: não se sabe", null, CanalTexto.ler(semEstado).inscrito);

        // Vários canais: vale o 1º (o dono do vídeo)
        CanalTexto.Dados v = CanalTexto.ler(json(textoVarios));
        igual("vários: nome", "KSI", v.nome);
        igual("vários: id", KSI, v.id);
        igual("vários: foto pedida em 176", true, v.foto.startsWith("https://yt3.ggpht.com/") && v.foto.contains("=s176-"));
        igual("vários: inscritos", 19400000L, v.inscritos);
        igual("vários: não inscrito", false, v.inscrito);
        igual("vários: ficha de inscrever", true, v.fichaInscrever.startsWith("EgIIAxgAShhVQ0dtbnNX"));
        igual("vários: ficha de cancelar", true, v.fichaCancelar.startsWith("CgIIAxgAIhhVQ0dtbnNX"));
        // Só o outro canal inscrito (a chave dele e a dos dois juntos não valem para o dono)
        Object muts = json(textoVarios);
        trocarEstados(muts, KSI);
        igual("vários: inscrito só no outro", false, CanalTexto.ler(muts).inscrito);

        // Música: o id do botão (canal oficial) vale mais que o endereço da página (canal automático)
        CanalTexto.Dados m = CanalTexto.ler(json(textoMusica));
        igual("música: nome", "Anirudh Ravichander", m.nome);
        igual("música: id do botão", OFICIAL, m.id);
        igual("música: endereço", "https://www.youtube.com/channel/" + OFICIAL, m.url());
        igual("música: não inscrito", false, m.inscrito);

        // Sem o canal
        igual("vídeo indisponível", null, CanalTexto.ler(json("{\"contents\":{\"twoColumnWatchNextResults\":{\"results\":{\"results\":{\"contents\":[{\"itemSectionRenderer\":{\"contents\":[{\"backgroundPromoRenderer\":{}}]}}]}}}}}")));
        igual("resposta vazia", null, CanalTexto.ler(json("{}")));
        CanalTexto.Dados minimo = CanalTexto.ler(json("{\"contents\":[{\"videoSecondaryInfoRenderer\":{\"owner\":{\"videoOwnerRenderer\":{\"title\":{\"runs\":[{\"text\":\"X\"}]},"
                + "\"navigationEndpoint\":{\"browseEndpoint\":{\"browseId\":\"" + TED + "\"}}}}}}]}"));
        igual("só nome e id", "X||-1|null|EgIIAhgA|CgIIAhgA", minimo.nome + "|" + minimo.foto + "|" + minimo.inscritos + "|" + minimo.inscrito
                + "|" + minimo.fichaInscrever + "|" + minimo.fichaCancelar);

        // Número de inscritos e fotos
        igual("inscritos: 1.23K", 1230L, inscritos("1.23K subscribers"));
        igual("inscritos: 1", 1L, inscritos("1 subscriber"));
        igual("inscritos: 987", 987L, inscritos("987 subscribers"));
        igual("inscritos: 1,234", 1234L, inscritos("1,234 subscribers"));
        igual("inscritos: nenhum", 0L, inscritos("No subscribers"));
        igual("inscritos: escondido", -1L, inscritos(""));

        // Resposta do inscrever: confirmação
        String chave = "EhhVQ0F1VVVuVDZvRGVLd0U2djFOR1F4dWcgMygB";
        String estado = "{\"frameworkUpdates\":{\"entityBatchUpdate\":{\"mutations\":[{\"entityKey\":\"" + chave
                + "\",\"payload\":{\"subscriptionStateEntity\":{\"key\":\"" + chave + "\",\"subscribed\":true}}}]}}}";
        igual("confirmado: formato novo", true, CanalTexto.confirmado(json(estado), TED));
        igual("confirmado: outro canal não vale", null, CanalTexto.confirmado(json(estado), KSI));
        igual("confirmado: formato antigo", false, CanalTexto.confirmado(json("{\"actions\":[{\"updateSubscribeButtonAction\":{\"subscribed\":false,\"channelId\":\"" + TED + "\"}}]}"), TED));
        // Sem reconhecer a conta: 200 com a janela "Sign in" (conferido com um pedido real sem conta)
        Object janela = json("{\"responseContext\":{\"mainAppWebResponseContext\":{\"loggedOut\":true}},\"actions\":[{\"openPopupAction\":{\"popup\":{\"modalWithTitleAndButtonRenderer\":{\"title\":{\"runs\":[{\"text\":\"Want to subscribe to this channel?\"}]}}}}}]}");
        igual("sem conta: não confirma", null, CanalTexto.confirmado(janela, TED));
        igual("sem conta: visitante", false, ComentariosConta.reconhecida(janela));

        // Endereço da página do canal
        igual("página: id", "https://m.youtube.com/channel/" + TED, CanalTexto.paginaCelular("https://www.youtube.com/channel/" + TED));
        igual("página: @", "https://m.youtube.com/@TED", CanalTexto.paginaCelular("https://youtube.com/@TED/videos?x=1"));
        igual("página: @ com acento", "https://m.youtube.com/@canção", CanalTexto.paginaCelular("https://m.youtube.com/@canção"));
        String[] ruins = {"http://www.youtube.com/@TED", "https://evilyoutube.com/@TED", "https://www.youtube.com.x.com/@TED", "https://x.com/https://www.youtube.com/@TED",
                "https://www.youtube.com/watch?v=arj7oStGLkU", "https://www.youtube.com/channel/abc", "https://www.youtube.com@x.com/@TED", "javascript:alert(1)", "", null};
        for (String r : ruins) igual("página recusada: " + r, "", CanalTexto.paginaCelular(r));

        // Respostas à página
        igual("resposta: canal", "{\"video\":\"arj7oStGLkU\",\"estado\":\"ok\",\"nome\":\"TED\",\"foto\":\"" + d.foto + "\",\"url\":\"https://www.youtube.com/channel/" + TED
                + "\",\"id\":\"" + TED + "\",\"inscritos\":28100000,\"inscrito\":null,\"curtida\":null,\"conta\":\"nao\",\"detalhe\":\"\"}", CanalTexto.respostaCanal("arj7oStGLkU", "ok", d, null, null, "nao", ""));
        igual("resposta: canal com erro", "{\"video\":\"v\",\"estado\":\"semInternet\",\"nome\":\"\",\"foto\":\"\",\"url\":\"\",\"id\":\"\",\"inscritos\":-1,\"inscrito\":null,\"curtida\":\"\",\"conta\":\"\",\"detalhe\":\"x\"}",
                CanalTexto.respostaCanal("v", "semInternet", null, null, "", "", "x"));
        igual("resposta: inscrição", "{\"canal\":\"" + TED + "\",\"estado\":\"ok\",\"pedido\":true,\"inscrito\":true,\"detalhe\":\"\"}",
                CanalTexto.respostaInscricao(TED, "ok", true, true, ""));

        // P34: curtida do vídeo
        String textoCurtida = TesteComentarios.ler(pasta + "/canal_next_curtida.json");
        String video = "arj7oStGLkU";
        Object c = json(textoCurtida);
        igual("curtida: nenhuma", "", CanalTexto.curtida(c, video));
        igual("curtida: outro vídeo não vale", null, CanalTexto.curtida(c, "dQw4w9WgXcQ"));
        igual("curtida: curti", "curti", CanalTexto.curtida(json(textoCurtida.replace("\"INDIFFERENT\"", "\"LIKE\"")), video));
        igual("curtida: não curti", "naoCurti", CanalTexto.curtida(json(textoCurtida.replace("\"INDIFFERENT\"", "\"DISLIKE\"")), video));
        igual("curtida: só no botão", "", CanalTexto.curtida(json(textoCurtida.replace("frameworkUpdates", "outraCoisa")), video));
        igual("curtida: não veio", null, CanalTexto.curtida(json(textoCurtida.replace("likeStatusEntity", "outraCoisa")), video));
        igual("curtida: valor desconhecido", null, CanalTexto.curtida(json(textoCurtida.replace("\"INDIFFERENT\"", "\"X\"")), video));
        igual("curtida: resposta vazia", null, CanalTexto.curtida(json("{}"), video));
        String[] fichas = {"curtir:IAAy", "naoCurtir:EAAi", "tirarCurtida:GAAq", "tirarNaoCurtir:GAAq"};
        for (String f : fichas) {
            String tipo = f.substring(0, f.indexOf(':'));
            String ficha = CanalTexto.fichaCurtida(c, video, tipo);
            igual("ficha de " + tipo, true, ficha.startsWith("Cg0KC2FyajdvU3RHTGtV" + f.substring(f.indexOf(':') + 1)));
        }
        igual("ficha: outro vídeo", "", CanalTexto.fichaCurtida(c, "dQw4w9WgXcQ", "curtir"));
        igual("ficha: resposta sem o botão", "", CanalTexto.fichaCurtida(um, video, "curtir"));
        igual("pedidos", "like/like|like/dislike|like/removelike|like/removelike|", CanalTexto.pedidoCurtida("curtir") + "|" + CanalTexto.pedidoCurtida("naoCurtir")
                + "|" + CanalTexto.pedidoCurtida("tirarCurtida") + "|" + CanalTexto.pedidoCurtida("tirarNaoCurtir") + "|" + CanalTexto.pedidoCurtida("x"));
        igual("resposta: curtida", "{\"video\":\"v\",\"estado\":\"ok\",\"tipo\":\"curtir\",\"curtida\":\"curti\",\"detalhe\":\"\"}",
                CanalTexto.respostaCurtida("v", "ok", "curtir", "curti", ""));
        igual("resposta: curtida que não se sabe", "{\"video\":\"v\",\"estado\":\"erro\",\"tipo\":\"curtir\",\"curtida\":null,\"detalhe\":\"x\"}",
                CanalTexto.respostaCurtida("v", "erro", "curtir", null, "x"));

        if (TesteComentarios.falhas > 0) {
            System.out.println(TesteComentarios.falhas + " falha(s)");
            System.exit(1);
        }
        System.out.println("Canal: tudo certo");
    }

    static long inscritos(String texto) {
        return CanalTexto.ler(json("{\"contents\":[{\"videoSecondaryInfoRenderer\":{\"owner\":{\"videoOwnerRenderer\":{\"title\":{\"simpleText\":\"X\"},"
                + "\"subscriberCountText\":{\"simpleText\":\"" + texto + "\"},"
                + "\"navigationEndpoint\":{\"browseEndpoint\":{\"browseId\":\"" + TED + "\"}}}}}}]}")).inscritos;
    }

    /** Põe subscribed = true em todos os estados, menos no do canal dado (o 1º da lista). */
    @SuppressWarnings("unchecked")
    static void trocarEstados(Object resposta, String menos) {
        Map<String, Object> r = (Map<String, Object>) resposta;
        Map<String, Object> lote = (Map<String, Object>) ((Map<String, Object>) r.get("frameworkUpdates")).get("entityBatchUpdate");
        boolean primeiro = true;
        int trocados = 0;
        for (Object o : (List<Object>) lote.get("mutations")) {
            Map<String, Object> estado = (Map<String, Object>) ((Map<String, Object>) ((Map<String, Object>) o).get("payload")).get("subscriptionStateEntity");
            if (estado == null) continue;
            if (!primeiro) {
                estado.put("subscribed", Boolean.TRUE);
                trocados++;
            }
            primeiro = false;
        }
        igual("exemplo de " + menos + ": outros estados trocados", 2, trocados);
    }
}
