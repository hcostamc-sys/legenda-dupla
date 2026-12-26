package io.github.hcostamcsys.legendadupla.voz;

import com.grack.nanojson.JsonBuilder;
import com.grack.nanojson.JsonObject;
import com.grack.nanojson.JsonParser;
import com.grack.nanojson.JsonWriter;

import org.schabi.newpipe.extractor.ListExtractor.InfoItemsPage;
import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.Page;
import org.schabi.newpipe.extractor.ServiceList;
import org.schabi.newpipe.extractor.comments.CommentsInfo;
import org.schabi.newpipe.extractor.comments.CommentsInfoItem;
import org.schabi.newpipe.extractor.downloader.Response;
import org.schabi.newpipe.extractor.exceptions.ContentNotAvailableException;
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException;
import org.schabi.newpipe.extractor.localization.ContentCountry;
import org.schabi.newpipe.extractor.localization.DateWrapper;
import org.schabi.newpipe.extractor.localization.Localization;
import org.schabi.newpipe.extractor.services.youtube.YoutubeParsingHelper;
import org.schabi.newpipe.extractor.stream.Description;

import java.net.ConnectException;
import java.net.NoRouteToHostException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * P17: comentários de um vídeo do YouTube pelo NewPipe Extractor v0.27.1 (o mesmo do áudio; mesma
 * inicialização de ObterAudio.iniciar, sem mudar país nem idioma).
 * Primeira página: CommentsInfo.getInfo (traz o número total pelo cabeçalho dos comentários e ~20 comentários).
 * Próximas páginas e respostas de um comentário: getPage com a ficha ("continuation") que veio antes.
 * Java puro (sem Android). Devolve o JSON de ComentariosTexto.resposta; nunca lança exceção.
 * P21: ordem "Mais recentes" na primeira página (buscar com ordem "recentes") e leitura em lote.
 * P44: a leitura em lote (lerTodos) vai por "Mais recentes" até a lista acabar, entregue página a página.
 */
public final class Comentarios {

    /**
     * P44: tempo mínimo entre dois pedidos da leitura em lote. Sem ritmo, o YouTube recusa (403) perto de 1000 pedidos
     * num minuto e segue recusando por vários minutos, também para o resto do app.
     */
    private static final long RITMO_MS = 250;
    /** P44: tentativas de cada pedido do lote (falha de rede ou 5xx); recusa do YouTube nunca se repete. */
    private static final int TENTATIVAS_TODOS = 3;
    /** P21: respostas buscadas ao mesmo tempo na leitura em lote (cada busca é um pedido ao YouTube). */
    private static final int RESPOSTAS_JUNTAS = 4;
    /** P21: campos da resposta quando "Mais recentes" foi pedida e o YouTube não mandou o menu de ordem. */
    private static final String INDISPONIVEL = ",\"ordem\":\"principais\",\"ordemIndisponivel\":true";
    /** P21: cada leitura em lote nova (ou cancelar) muda o número; a leitura antiga vê e para. */
    private static final AtomicInteger geracaoTodos = new AtomicInteger();
    /** P44: hora (nanoTime) em que o próximo pedido do lote pode sair. */
    private static long proximaVez = System.nanoTime();

    private Comentarios() {
    }

    /** P44: recebe cada mensagem da leitura em lote (parteTodos e, por último, fimTodos). */
    public interface Entrega {
        void mandar(String json);
    }

    /** P44: o YouTube recusou por excesso de pedidos (403/429): parar e continuar mais tarde. */
    private static final class Recusado extends Exception {
        Recusado(Throwable causa) {
            super("o YouTube pediu uma pausa: " + detalheErro(causa), causa);
        }
    }

    private interface Pedido<T> {
        T fazer() throws Exception;
    }

    /**
     * @param videoId id do vídeo (11 caracteres)
     * @param pagina "" para a primeira página; senão a ficha "proxima" (ou "respostasPagina") de uma resposta anterior
     */
    public static String buscar(String videoId, String pagina) {
        return buscar(videoId, pagina, "principais");
    }

    /**
     * P25: o mesmo, com a conta do YouTube (cookie do youtube.com; null ou sem SAPISID = sem conta, como antes).
     * Com conta, os pedidos "next" vão com ela (gancho do BaixadorHttp nesta thread), cada comentário ganha
     * minhaCurtida/acoes/podeResponder e as fichas ficam guardadas no app (ComentariosConta). Campos a mais na
     * resposta: conta ("nao" sem conta; "sim" o YouTube reconheceu; "naoReconhecida" tratou como visitante;
     * "recusada" respondeu 401/403; "falhou" a lista com a conta falhou e veio sem ela; "naoConferida" nenhuma resposta
     * disse), contaDetalhe, podeComentar.
     * A lista nunca depende da conta: recusa ou falha com ela = o mesmo pedido de novo sem ela.
     */
    public static String buscar(String videoId, String pagina, String ordem, String cookie) {
        String id = videoId == null ? "" : videoId.trim();
        if (!ComentariosConta.temConta(cookie)) {
            return comCampos(buscar(id, pagina, ordem), ",\"conta\":\"nao\",\"contaDetalhe\":\"\",\"podeComentar\":false");
        }
        ContaDaBusca conta = new ContaDaBusca(cookie);
        String r;
        BaixadorHttp.CONTA.set(conta);
        try {
            r = buscar(id, pagina, ordem);
        } finally {
            BaixadorHttp.CONTA.remove();
        }
        conta.lerNovos();
        String estado = estadoDe(r);
        String situacao = conta.situacao();
        String detalhe = conta.recusa;
        if (!"ok".equals(estado) && !"semInternet".equals(estado) && !"desativados".equals(estado)
                && !"aoVivo".equals(estado) && !"indisponivel".equals(estado)) {
            // Falhou com a conta (o YouTube pode mandar algo que o leitor não conhece): de novo, sem ela.
            String sem = buscar(id, pagina, ordem);
            if ("ok".equals(estadoDe(sem))) {
                situacao = "falhou";
                detalhe = "com a conta: " + estado + " " + detalheDe(r);
                r = sem;
            }
        }
        if (id.matches("[A-Za-z0-9_-]{11}")) ComentariosConta.guardar(id, conta.fichas, conta.fichaNovo);
        boolean podeComentar = !ComentariosConta.fichaNovoDe(id).isEmpty();
        return comCampos(r, ",\"conta\":" + ComentariosTexto.aspas(situacao) + ",\"contaDetalhe\":"
                + ComentariosTexto.aspas(detalhe) + ",\"podeComentar\":" + podeComentar);
    }

    /** P25: põe campos no fim do objeto JSON (extra começa por vírgula). */
    private static String comCampos(String json, String extra) {
        int fim = json.lastIndexOf('}');
        return fim < 0 ? json : json.substring(0, fim) + extra + json.substring(fim);
    }

    private static String estadoDe(String json) {
        try {
            return JsonParser.object().from(json).getString("estado", "erro");
        } catch (Exception e) {
            return "erro";
        }
    }

    private static String detalheDe(String json) {
        try {
            return JsonParser.object().from(json).getString("detalhe", "");
        } catch (Exception e) {
            return "";
        }
    }

    /**
     * P25: conta de uma busca de comentários (gancho do BaixadorHttp na thread dos comentários). Guarda os corpos
     * das respostas que vieram com a conta para ler as fichas; 401/403 = recusada (os pedidos seguintes vão sem ela).
     */
    private static final class ContaDaBusca implements BaixadorHttp.Conta {
        final String cookie;
        final List<String> corpos = new ArrayList<>();
        int lidos = 0;
        final Map<String, ComentariosConta.Fichas> fichas = new HashMap<>();
        String fichaNovo = "";
        boolean recusada;
        String recusa = "";
        /** null = nenhuma resposta disse; true/false = o YouTube reconheceu / não reconheceu a conta. */
        Boolean reconhecida;

        ContaDaBusca(String cookie) {
            this.cookie = cookie;
        }

        @Override
        public Map<String, String> cabecalhos(String url) {
            if (recusada || url == null || !url.startsWith(YoutubeParsingHelper.YOUTUBEI_V1_URL)) return null;
            return ComentariosConta.cabecalhos(cookie, System.currentTimeMillis() / 1000L);
        }

        @Override
        public boolean recebeu(String url, int codigo, String corpo) {
            if (codigo == 401 || codigo == 403) {
                recusada = true;
                recusa = "HTTP " + codigo + ": " + trecho(corpo, 300);
                return true;
            }
            if (codigo == 200 && corpo != null) corpos.add(corpo);
            return false;
        }

        /** Lê as fichas das respostas que chegaram desde a última leitura. */
        void lerNovos() {
            while (lidos < corpos.size()) {
                String corpo = corpos.get(lidos);
                corpos.set(lidos, null); // libera a memória (cada resposta tem ~300 KB)
                lidos++;
                try {
                    JsonObject j = JsonParser.object().from(corpo);
                    Boolean rec = ComentariosConta.reconhecida(j);
                    if (rec != null && reconhecida == null) reconhecida = rec;
                    if (rec != null && !rec) reconhecida = false;
                    ComentariosConta.lerFichas(j, fichas);
                    String novo = ComentariosConta.fichaComentarioNovo(j);
                    if (!novo.isEmpty()) fichaNovo = novo;
                } catch (Exception e) {
                    // resposta que não é JSON (o NewPipe já tratou o erro): sem fichas
                }
            }
        }

        String situacao() {
            if (recusada) return "recusada";
            if (Boolean.TRUE.equals(reconhecida)) return "sim";
            if (Boolean.FALSE.equals(reconhecida)) return "naoReconhecida";
            return "naoConferida"; // nenhuma resposta disse (falha de rede, por exemplo)
        }
    }

    private static String trecho(String s, int max) {
        if (s == null) return "";
        String t = s.replaceAll("\\s+", " ").trim();
        return t.length() > max ? t.substring(0, max) + "…" : t;
    }

    /**
     * P21: ordem "recentes" vale só para a primeira página (pagina vazia): as fichas seguintes já continuam na
     * ordem em que começaram. Qualquer outro valor (ou ausente, APK antigo da página) = "principais".
     */
    public static String buscar(String videoId, String pagina, String ordem) {
        String id = videoId == null ? "" : videoId.trim();
        String pg = pagina == null ? "" : pagina.trim();
        if (!id.matches("[A-Za-z0-9_-]{11}")) {
            return ComentariosTexto.resposta(id, pg, "erro", -1, null, "", "id inválido");
        }
        String url = "https://www.youtube.com/watch?v=" + id;
        try {
            if (pg.isEmpty() && "recentes".equals(ordem)) return primeiraRecentes(id, url);
            return principal(id, pg, url, "");
        } catch (Throwable e) {
            return erro(id, pg, e);
        }
    }

    /** Caminho do P17 (CommentsInfo). extraSeOk = campos a mais só quando a resposta é "ok". */
    private static String principal(String id, String pg, String url, String extraSeOk) {
        try {
            if (!pg.isEmpty()) {
                InfoItemsPage<CommentsInfoItem> p =
                        CommentsInfo.getMoreItems(ServiceList.YouTube, url, new Page(url, pg));
                return ComentariosTexto.resposta(id, pg, "ok", -1, itens(p.getItems()), ficha(p.getNextPage()), "", extraSeOk);
            }
            CommentsInfo info = CommentsInfo.getInfo(ServiceList.YouTube, url);
            if (info == null) return ComentariosTexto.resposta(id, pg, "erro", -1, null, "", "sem leitor de comentários");
            if (info.isCommentsDisabled()) return ComentariosTexto.resposta(id, pg, "desativados", -1, null, "", "");
            if (info.isLiveChat()) return ComentariosTexto.resposta(id, pg, "aoVivo", -1, null, "", "");
            List<ComentariosTexto.Item> lista = itens(info.getRelatedItems());
            String proxima = ficha(info.getNextPage());
            if (lista.isEmpty() && proxima.isEmpty() && !info.getErrors().isEmpty()) {
                // A primeira página falhou por dentro (o NewPipe guarda o erro em vez de lançar).
                return erro(id, pg, info.getErrors().get(0));
            }
            int total = info.getCommentsCount();
            // getCommentsCount fica 0 quando o número não veio (erro guardado em info.getErrors()).
            if (total <= 0 && !lista.isEmpty()) total = -1;
            return ComentariosTexto.resposta(id, pg, "ok", total, lista, proxima, "", extraSeOk);
        } catch (Throwable e) {
            return erro(id, pg, e);
        }
    }

    /**
     * P21: primeira página em "Mais recentes". Os mesmos dois pedidos "next" que o NewPipe faz (videoId → ficha
     * da seção; ficha → cabeçalho com o número e o menu de ordem) e o terceiro pela ficha de "Mais recentes",
     * lido pelo próprio NewPipe (getMoreItems, como as páginas seguintes).
     * Sem a seção: o caminho normal diz se os comentários estão desativados ou é ao vivo.
     * Sem o menu de ordem: devolve "Principais" com ordemIndisponivel = true.
     */
    private static String primeiraRecentes(String id, String url) throws Exception {
        JsonObject next = pedirNext("videoId", id);
        String inicial = ComentariosOrdem.fichaInicial(next);
        if (inicial.isEmpty()) return principal(id, "", url, INDISPONIVEL);
        JsonObject cabecalho = pedirNext("continuation", inicial);
        int total = ComentariosOrdem.total(cabecalho);
        String recentes = ComentariosOrdem.fichaRecentes(cabecalho);
        String ficha = recentes.isEmpty() ? inicial : recentes;
        InfoItemsPage<CommentsInfoItem> p = CommentsInfo.getMoreItems(ServiceList.YouTube, url, new Page(url, ficha));
        String extra = recentes.isEmpty() ? INDISPONIVEL : ",\"ordem\":\"recentes\"";
        return ComentariosTexto.resposta(id, "", "ok", total, itens(p.getItems()), ficha(p.getNextPage()), "", extra);
    }

    /** Pedido "next" do YouTube (cliente web), igual ao do NewPipe, com o idioma e o país do NewPipe.init. */
    private static JsonObject pedirNext(String chave, String valor) throws Exception {
        Localization loc = NewPipe.getPreferredLocalization();
        ContentCountry cc = NewPipe.getPreferredContentCountry();
        byte[] corpo = JsonWriter.string(YoutubeParsingHelper.prepareDesktopJsonBuilder(loc, cc)
                .value(chave, valor).done()).getBytes(StandardCharsets.UTF_8);
        return YoutubeParsingHelper.getJsonPostResponse("next", corpo, loc);
    }

    /**
     * P21: marca uma leitura em lote nova e devolve o número dela; a leitura em andamento (ou ainda na fila) para
     * sem responder. Chamar sozinha = só cancelar (a página fechou a busca).
     */
    public static int novaLeituraTodos() {
        return geracaoTodos.incrementAndGet();
    }

    /**
     * P44: leitura para a busca da página: todos os comentários, com as respostas, sem limite. Vai por "Mais recentes":
     * em "Principais" o YouTube encerra a lista cedo (2.102 de 6.746 no vídeo medido) sem dizer que faltou.
     * Cada página sai em entrega (parteTodos) com as respostas dela; no fim, fimTodos. Página interrompida no meio não
     * sai: a ficha dela vai em fimTodos, e um pedido com pagina = essa ficha continua sem buraco nem repetição.
     * geracao = novaLeituraTodos() da hora do pedido: uma leitura nova cancela esta, que para sem mandar o fim.
     */
    public static void lerTodos(String videoId, String pagina, int geracao, Entrega entrega) {
        final int minha = geracao;
        if (geracaoTodos.get() != minha) return;
        String id = videoId == null ? "" : videoId.trim();
        String ficha = pagina == null ? "" : pagina.trim();
        if (!id.matches("[A-Za-z0-9_-]{11}")) {
            entrega.mandar(ComentariosTexto.fimTodos(id, "erro", -1, 0, "", "id inválido"));
            return;
        }
        final String url = "https://www.youtube.com/watch?v=" + id;
        int total = -1;
        int falhas = 0;
        ExecutorService juntas = Executors.newFixedThreadPool(RESPOSTAS_JUNTAS);
        try {
            if (ficha.isEmpty()) {
                String inicial = ComentariosOrdem.fichaInicial(noRitmo(minha, () -> pedirNext("videoId", id)));
                if (inicial.isEmpty()) { // sem a seção: o caminho normal diz se é desativado, ao vivo ou erro
                    String estado = estadoDe(principal(id, "", url, ""));
                    entrega.mandar(ComentariosTexto.fimTodos(id, "ok".equals(estado) ? "erro" : estado, -1, 0, "", "sem a seção de comentários"));
                    return;
                }
                JsonObject cabecalho = noRitmo(minha, () -> pedirNext("continuation", inicial));
                total = ComentariosOrdem.total(cabecalho);
                String recentes = ComentariosOrdem.fichaRecentes(cabecalho);
                ficha = recentes.isEmpty() ? inicial : recentes;
            }
            while (!ficha.isEmpty()) {
                final String atual = ficha;
                InfoItemsPage<CommentsInfoItem> p = noRitmo(minha,
                        () -> CommentsInfo.getMoreItems(ServiceList.YouTube, url, new Page(url, atual)));
                List<ComentariosTexto.Item> principais = itens(p.getItems());
                // Respostas dos comentários desta página, várias ao mesmo tempo, na ordem da tela.
                List<Future<List<ComentariosTexto.Item>>> respostas = new ArrayList<>();
                for (ComentariosTexto.Item c : principais) {
                    final String fichaResp = c.respostasPagina;
                    final String pai = c.id;
                    respostas.add(fichaResp.isEmpty() || c.respostas == 0 ? null
                            : juntas.submit(() -> todasRespostas(url, fichaResp, pai, minha)));
                }
                List<ComentariosTexto.Item> parte = new ArrayList<>();
                for (int i = 0; i < principais.size(); i++) {
                    parte.add(principais.get(i));
                    if (respostas.get(i) == null) continue;
                    try {
                        parte.addAll(respostas.get(i).get());
                    } catch (ExecutionException e) {
                        // Recusa ou queda da internet param a leitura (a página inteira é lida de novo ao continuar);
                        // falha só destas respostas: segue sem elas, e a página conta.
                        Throwable causa = e.getCause() == null ? e : e.getCause();
                        if (causa instanceof Recusado || causa instanceof InterruptedException || semInternet(causa)) throw causa;
                        falhas++;
                    }
                }
                if (geracaoTodos.get() != minha) return;
                String seguinte = ficha(p.getNextPage());
                if (seguinte.equals(atual)) throw new IllegalStateException("o YouTube repetiu a mesma página");
                ficha = seguinte;
                entrega.mandar(ComentariosTexto.parteTodos(id, total, parte, ficha));
            }
            entrega.mandar(ComentariosTexto.fimTodos(id, "ok", total, falhas, "", ""));
        } catch (Throwable e) {
            if (geracaoTodos.get() != minha) return;
            entrega.mandar(ComentariosTexto.fimTodos(id, e instanceof Recusado ? "recusado" : estadoErro(e), total, falhas,
                    ficha, detalheErro(e)));
        } finally {
            juntas.shutdownNow();
        }
    }

    /** Todas as páginas de respostas de um comentário (as respostas não têm respostas no YouTube). */
    private static List<ComentariosTexto.Item> todasRespostas(String url, String fichaResp, String pai, int minha)
            throws Exception {
        List<ComentariosTexto.Item> r = new ArrayList<>();
        String ficha = fichaResp;
        while (!ficha.isEmpty()) {
            final String atual = ficha;
            InfoItemsPage<CommentsInfoItem> p = noRitmo(minha,
                    () -> CommentsInfo.getMoreItems(ServiceList.YouTube, url, new Page(url, atual)));
            for (ComentariosTexto.Item it : itens(p.getItems())) {
                it.paiId = pai;
                r.add(it);
            }
            ficha = ficha(p.getNextPage());
            if (ficha.equals(atual)) break;
        }
        return r;
    }

    /**
     * P44: faz um pedido do lote na vez dele (RITMO_MS entre um e outro, somando todas as threads). Falha passageira =
     * tenta de novo; recusa do YouTube = Recusado na hora, porque insistir só prolonga a recusa. Leitura cancelada =
     * InterruptedException.
     */
    private static <T> T noRitmo(int minha, Pedido<T> pedido) throws Exception {
        for (int tentativa = 1; ; tentativa++) {
            esperarVez();
            if (geracaoTodos.get() != minha) throw new InterruptedException("leitura cancelada");
            BaixadorHttp.ULTIMO_CODIGO.remove();
            try {
                return pedido.fazer();
            } catch (Exception e) {
                Integer codigo = BaixadorHttp.ULTIMO_CODIGO.get();
                if (e instanceof ReCaptchaException || (codigo != null && (codigo == 403 || codigo == 429))) throw new Recusado(e);
                if (tentativa >= TENTATIVAS_TODOS || e instanceof InterruptedException
                        || e instanceof ContentNotAvailableException) throw e;
                Thread.sleep(1500L * tentativa);
            }
        }
    }

    private static void esperarVez() throws InterruptedException {
        long espera;
        synchronized (geracaoTodos) {
            long agora = System.nanoTime();
            long vez = proximaVez - agora > 0 ? proximaVez : agora;
            proximaVez = vez + RITMO_MS * 1_000_000L;
            espera = vez - agora;
        }
        if (espera > 0) Thread.sleep(espera / 1_000_000L, (int) (espera % 1_000_000L));
    }

    private static String erro(String id, String pg, Throwable e) {
        return ComentariosTexto.resposta(id, pg, estadoErro(e), -1, null, "", detalheErro(e));
    }

    private static String estadoErro(Throwable e) {
        if (semInternet(e)) return "semInternet";
        if (e instanceof ContentNotAvailableException) return "indisponivel";
        return "erro";
    }

    static String detalheErro(Throwable e) {
        String detalhe = e.getClass().getSimpleName() + (e instanceof ReCaptchaException ? " (YouTube pediu verificação)" : "")
                + (e.getMessage() == null ? "" : ": " + e.getMessage());
        return detalhe.length() > 300 ? detalhe.substring(0, 300) : detalhe;
    }

    private static boolean semInternet(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof UnknownHostException || t instanceof ConnectException
                    || t instanceof NoRouteToHostException || t instanceof SocketTimeoutException) return true;
            if (t.getCause() == t) break;
        }
        return false;
    }

    private static String ficha(Page p) {
        if (p == null || p.getId() == null) return "";
        return p.getId();
    }

    private static List<ComentariosTexto.Item> itens(List<CommentsInfoItem> origem) {
        List<ComentariosTexto.Item> r = new ArrayList<>();
        if (origem == null) return r;
        for (CommentsInfoItem c : origem) {
            if (c == null) continue;
            ComentariosTexto.Item it = new ComentariosTexto.Item();
            it.id = c.getCommentId() == null ? "" : c.getCommentId();
            it.autor = c.getUploaderName() == null ? "" : c.getUploaderName();
            Description d = c.getCommentText();
            it.texto = d == null ? "" : ComentariosTexto.textoDoHtml(d.content());
            it.curtidas = c.getLikeCount();
            it.curtidasTexto = c.getTextualLikeCount() == null ? "" : c.getTextualLikeCount();
            it.data = c.getTextualUploadDate() == null ? "" : c.getTextualUploadDate();
            DateWrapper w = c.getUploadDate();
            if (w != null) {
                try {
                    it.em = w.getInstant().toEpochMilli();
                } catch (Exception e) {
                    it.em = 0;
                }
            }
            it.respostas = c.getReplyCount();
            it.respostasPagina = ficha(c.getReplies());
            it.fixado = c.isPinned();
            it.coracao = c.isHeartedByUploader();
            it.verificado = c.isUploaderVerified();
            it.dono = c.isChannelOwner();
            r.add(it);
        }
        // P25: com a conta (só na thread de uma busca com ela), as fichas lidas das mesmas respostas.
        BaixadorHttp.Conta g = BaixadorHttp.CONTA.get();
        if (g instanceof ContaDaBusca) {
            ContaDaBusca conta = (ContaDaBusca) g;
            conta.lerNovos();
            for (ComentariosTexto.Item it : r) {
                ComentariosConta.Fichas f = conta.fichas.get(it.id);
                if (f == null) continue;
                it.minhaCurtida = f.minhaCurtida;
                it.acoes = f.podeCurtir();
                it.podeResponder = !f.responder.isEmpty();
            }
        }
        return r;
    }

    // ------------------------------------------------------------------ P25: ações com a conta

    /** Resultado de um pedido de ação: código HTTP, corpo e o JSON lido (null se não é JSON). */
    static final class Resultado {
        int codigo;
        String corpo = "";
        JsonObject json;
    }

    /**
     * Pedido POST ao youtubei/v1 com a conta (cliente web do NewPipe, os cabeçalhos do NewPipe por cima dos quais vão
     * os da conta). repetirSe5xx: falha passageira ou 5xx = mais 1 tentativa (lição 4); as ações que publicam só
     * repetem quando a conexão nem abriu, para não publicar duas vezes. cookie null = o mesmo pedido sem a conta (P30:
     * Canal usa este caminho).
     */
    static Resultado postar(String endpoint, JsonBuilder<JsonObject> corpo, String cookie, boolean repetirSe5xx)
            throws Exception {
        byte[] bytes = JsonWriter.string(corpo.done()).getBytes(StandardCharsets.UTF_8);
        for (int tentativa = 0; ; tentativa++) {
            try {
                Map<String, List<String>> cab = new HashMap<>(YoutubeParsingHelper.getYouTubeHeaders());
                for (Map.Entry<String, String> e : ComentariosConta.cabecalhos(cookie, System.currentTimeMillis() / 1000L).entrySet()) {
                    cab.put(e.getKey(), Collections.singletonList(e.getValue()));
                }
                Response resp = NewPipe.getDownloader().postWithContentTypeJson(
                        YoutubeParsingHelper.YOUTUBEI_V1_URL + endpoint + "?" + YoutubeParsingHelper.DISABLE_PRETTY_PRINT_PARAMETER,
                        cab, bytes, NewPipe.getPreferredLocalization());
                Resultado r = new Resultado();
                r.codigo = resp.responseCode();
                r.corpo = resp.responseBody() == null ? "" : resp.responseBody();
                if (r.codigo >= 500 && repetirSe5xx && tentativa == 0) continue;
                try {
                    r.json = JsonParser.object().from(r.corpo);
                } catch (Exception e) {
                    r.json = null;
                }
                return r;
            } catch (Exception e) {
                boolean naoSaiu = e instanceof UnknownHostException || e instanceof ConnectException
                        || e instanceof NoRouteToHostException;
                if (tentativa == 0 && (repetirSe5xx ? !(e instanceof ReCaptchaException) : naoSaiu)) continue;
                throw e;
            }
        }
    }

    static JsonBuilder<JsonObject> corpoBase() throws Exception {
        return YoutubeParsingHelper.prepareDesktopJsonBuilder(NewPipe.getPreferredLocalization(),
                NewPipe.getPreferredContentCountry());
    }

    /** Estado de uma resposta do YouTube a uma ação: ok, recusado ou erro (com o detalhe). */
    static String[] avaliar(Resultado r) {
        if (r.codigo == 401 || r.codigo == 403) {
            return new String[]{"recusado", "HTTP " + r.codigo + ": " + (r.json != null ? ComentariosConta.erroYoutube(r.json) : trecho(r.corpo, 200))};
        }
        if (r.codigo == 429) return new String[]{"recusado", "HTTP 429 (o YouTube pediu verificação)"};
        if (r.codigo != 200 || r.json == null) {
            return new String[]{"erro", "HTTP " + r.codigo + (r.json != null ? ": " + ComentariosConta.erroYoutube(r.json) : "")};
        }
        String erro = ComentariosConta.erroYoutube(r.json);
        if (!erro.isEmpty()) return new String[]{"recusado", erro};
        String status = ComentariosConta.status(r.json);
        if (status.isEmpty() || "STATUS_SUCCEEDED".equals(status)) {
            return new String[]{"ok", status.isEmpty() ? "a resposta não trouxe status" : status};
        }
        return new String[]{"recusado", status};
    }

    static String estadoDaFalha(Throwable e) {
        if (e instanceof ReCaptchaException) return "recusado";
        return semInternet(e) ? "semInternet" : "erro";
    }

    /**
     * P25: curtir / tirar a curtida / não curtir / tirar o "não curti" de um comentário com a conta.
     * tipo: "curtir", "tirarCurtida", "naoCurtir" ou "tirarNaoCurtir". Sem conta: semConta, sem chamar o YouTube.
     */
    public static String curtir(String video, String comentario, String tipo, String cookie) {
        final String acao = "comentarioCurtir";
        String v = video == null ? "" : video;
        String c = comentario == null ? "" : comentario;
        if (!ComentariosConta.temConta(cookie)) {
            return ComentariosConta.respostaAcao(acao, v, c, tipo, "semConta", "", null, "", "");
        }
        ComentariosConta.Fichas f = ComentariosConta.fichasDe(v, c);
        String ficha = f == null ? "" : f.ficha(tipo);
        if (ficha.isEmpty()) {
            return ComentariosConta.respostaAcao(acao, v, c, tipo, "semFicha", f == null ? "" : f.minhaCurtida, null,
                    f == null ? "comentário sem fichas (lido sem a conta?)" : "o YouTube não mandou a ficha de " + tipo, "");
        }
        try {
            Resultado r = postar("comment/perform_comment_action", corpoBase().array("actions").value(ficha).end(), cookie, true);
            String[] av = avaliar(r);
            String minha = f.minhaCurtida;
            if ("ok".equals(av[0])) {
                minha = ComentariosConta.curtidaDepois(tipo);
                ComentariosConta.mudouCurtida(v, c, minha);
            }
            return ComentariosConta.respostaAcao(acao, v, c, tipo, av[0], minha, null, av[1], r.corpo);
        } catch (Throwable e) {
            return ComentariosConta.respostaAcao(acao, v, c, tipo, estadoDaFalha(e), f.minhaCurtida, null, detalheErro(e), "");
        }
    }

    /** P25: responder a um comentário com a conta. comentarioNovo = a resposta criada (formato dos comentários, paiId = c). */
    public static String responder(String video, String comentario, String texto, String cookie) {
        final String acao = "comentarioResponder";
        String v = video == null ? "" : video;
        String c = comentario == null ? "" : comentario;
        String t = texto == null ? "" : texto.trim();
        if (!ComentariosConta.temConta(cookie)) return ComentariosConta.respostaAcao(acao, v, c, "", "semConta", "", null, "", "");
        if (t.isEmpty()) return ComentariosConta.respostaAcao(acao, v, c, "", "erro", "", null, "texto vazio", "");
        ComentariosConta.Fichas f = ComentariosConta.fichasDe(v, c);
        if (f == null || f.responder.isEmpty()) {
            return ComentariosConta.respostaAcao(acao, v, c, "", "semFicha", "", null,
                    f == null ? "comentário sem fichas (lido sem a conta?)" : "o YouTube não mandou a ficha de resposta", "");
        }
        try {
            Resultado r = postar("comment/create_comment_reply",
                    corpoBase().value("createReplyParams", f.responder).value("commentText", t), cookie, false);
            return criado(acao, v, c, t, r, c);
        } catch (Throwable e) {
            return ComentariosConta.respostaAcao(acao, v, c, "", estadoDaFalha(e), "", null, detalheErro(e)
                    + (e instanceof SocketTimeoutException ? " (pode ter sido publicado: confira antes de tentar de novo)" : ""), "");
        }
    }

    /** P25: comentário novo no vídeo com a conta (ficha do cabeçalho da primeira página lida com a conta). */
    public static String comentar(String video, String texto, String cookie) {
        final String acao = "comentarioNovo";
        String v = video == null ? "" : video;
        String t = texto == null ? "" : texto.trim();
        if (!ComentariosConta.temConta(cookie)) return ComentariosConta.respostaAcao(acao, v, "", "", "semConta", "", null, "", "");
        if (t.isEmpty()) return ComentariosConta.respostaAcao(acao, v, "", "", "erro", "", null, "texto vazio", "");
        String ficha = ComentariosConta.fichaNovoDe(v);
        if (ficha.isEmpty()) {
            return ComentariosConta.respostaAcao(acao, v, "", "", "semFicha", "", null,
                    "sem a ficha de comentário novo (primeira página lida sem a conta?)", "");
        }
        try {
            Resultado r = postar("comment/create_comment",
                    corpoBase().value("createCommentParams", ficha).value("commentText", t), cookie, false);
            return criado(acao, v, "", t, r, "");
        } catch (Throwable e) {
            return ComentariosConta.respostaAcao(acao, v, "", "", estadoDaFalha(e), "", null, detalheErro(e)
                    + (e instanceof SocketTimeoutException ? " (pode ter sido publicado: confira antes de tentar de novo)" : ""), "");
        }
    }

    /** Resposta de comentário / resposta criados: lê o item criado e guarda as fichas dele (curtir o próprio). */
    private static String criado(String acao, String v, String c, String texto, Resultado r, String pai) {
        String[] av = avaliar(r);
        String novo = null;
        if ("ok".equals(av[0])) {
            ComentariosTexto.Item it = ComentariosConta.lerCriado(r.json);
            if (it == null) {
                // Publicado, mas o formato da resposta é outro: devolve o texto, sem id (a página mostra igual).
                it = new ComentariosTexto.Item();
                it.texto = texto;
                it.curtidas = 0;
                it.respostas = 0;
                av[1] = av[1] + "; comentário criado não lido da resposta";
            }
            it.paiId = pai;
            it.em = System.currentTimeMillis();
            Map<String, ComentariosConta.Fichas> fichas = new HashMap<>();
            ComentariosConta.lerFichas(r.json, fichas);
            ComentariosConta.Fichas f = fichas.get(it.id);
            if (f != null) {
                it.acoes = f.podeCurtir();
                it.podeResponder = !f.responder.isEmpty();
            }
            ComentariosConta.guardar(v, fichas, "");
            novo = it.json();
        }
        return ComentariosConta.respostaAcao(acao, v, c, "", av[0], "", novo, av[1], r.corpo);
    }

    /** P25: a conta (logado, nome, @ e foto do canal) pelo account/account_menu. Sem conta: logado false, sem pedido. */
    public static String conta(String cookie) {
        if (!ComentariosConta.temConta(cookie)) return ComentariosConta.respostaConta(false, "semConta", "", "", "", "");
        try {
            Resultado r = postar("account/account_menu", corpoBase(), cookie, true);
            String[] av = avaliar(r);
            if (!"ok".equals(av[0])) return ComentariosConta.respostaConta(true, av[0], "", "", "", av[1]);
            String[] dados = ComentariosConta.contaDoMenu(r.json);
            Boolean rec = ComentariosConta.reconhecida(r.json);
            if (Boolean.FALSE.equals(rec) || dados[0].isEmpty()) {
                return ComentariosConta.respostaConta(true, "naoReconhecida", "", "", "", trecho(r.corpo, 300));
            }
            return ComentariosConta.respostaConta(true, "ok", dados[0], dados[1], dados[2], "");
        } catch (Throwable e) {
            return ComentariosConta.respostaConta(true, estadoDaFalha(e), "", "", "", detalheErro(e));
        }
    }
}
