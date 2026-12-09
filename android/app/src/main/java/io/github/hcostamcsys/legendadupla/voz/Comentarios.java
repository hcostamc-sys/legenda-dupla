package io.github.hcostamcsys.legendadupla.voz;

import com.grack.nanojson.JsonObject;
import com.grack.nanojson.JsonWriter;

import org.schabi.newpipe.extractor.ListExtractor.InfoItemsPage;
import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.Page;
import org.schabi.newpipe.extractor.ServiceList;
import org.schabi.newpipe.extractor.comments.CommentsInfo;
import org.schabi.newpipe.extractor.comments.CommentsInfoItem;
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
import java.util.List;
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
 * P21: ordem "Mais recentes" na primeira página (buscar com ordem "recentes") e leitura em lote (buscarTodos).
 */
public final class Comentarios {

    /** P21: limite padrão da leitura em lote (comentários principais + respostas). */
    public static final int LIMITE_TODOS = 1000;
    /** P21: teto do limite pedido pela página. */
    private static final int LIMITE_MAX = 5000;
    /** P21: respostas buscadas ao mesmo tempo na leitura em lote (cada busca é um pedido ao YouTube). */
    private static final int RESPOSTAS_JUNTAS = 4;
    /** P21: campos da resposta quando "Mais recentes" foi pedida e o YouTube não mandou o menu de ordem. */
    private static final String INDISPONIVEL = ",\"ordem\":\"principais\",\"ordemIndisponivel\":true";
    /** P21: cada leitura em lote nova (ou cancelar) muda o número; a leitura antiga vê e para. */
    private static final AtomicInteger geracaoTodos = new AtomicInteger();

    private Comentarios() {
    }

    /** Andamento da leitura em lote. */
    public interface Progresso {
        void lidos(int n);
    }

    /**
     * @param videoId id do vídeo (11 caracteres)
     * @param pagina "" para a primeira página; senão a ficha "proxima" (ou "respostasPagina") de uma resposta anterior
     */
    public static String buscar(String videoId, String pagina) {
        return buscar(videoId, pagina, "principais");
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
     * P21: leitura em lote para a busca da página: páginas de "Principais" e as respostas de cada comentário,
     * até o limite (contando respostas). Cada principal vem seguido das suas respostas (paiId = id do principal).
     * geracao = novaLeituraTodos() da hora do pedido; uma leitura nova cancela esta: devolve null (nada a entregar). Falha no meio com algo já lido
     * = estado "ok" com completo = false e o motivo em detalhe.
     */
    public static String buscarTodos(String videoId, int limitePedido, int geracao, Progresso progresso) {
        final int minha = geracao;
        if (geracaoTodos.get() != minha) return null;
        String id = videoId == null ? "" : videoId.trim();
        int limite = limitePedido <= 0 ? LIMITE_TODOS : Math.min(limitePedido, LIMITE_MAX);
        if (!id.matches("[A-Za-z0-9_-]{11}")) {
            return ComentariosTexto.respostaTodos(id, "erro", -1, limite, false, null, "id inválido");
        }
        String url = "https://www.youtube.com/watch?v=" + id;
        List<ComentariosTexto.Item> todos = new ArrayList<>();
        int total = -1;
        ExecutorService juntas = Executors.newFixedThreadPool(RESPOSTAS_JUNTAS);
        try {
            CommentsInfo info = CommentsInfo.getInfo(ServiceList.YouTube, url);
            if (info == null) return ComentariosTexto.respostaTodos(id, "erro", -1, limite, false, null, "sem leitor de comentários");
            if (info.isCommentsDisabled()) return ComentariosTexto.respostaTodos(id, "desativados", -1, limite, false, null, "");
            if (info.isLiveChat()) return ComentariosTexto.respostaTodos(id, "aoVivo", -1, limite, false, null, "");
            List<CommentsInfoItem> pagina = info.getRelatedItems();
            Page proxima = info.getNextPage();
            if ((pagina == null || pagina.isEmpty()) && ficha(proxima).isEmpty() && !info.getErrors().isEmpty()) {
                return erroTodos(id, limite, info.getErrors().get(0));
            }
            total = info.getCommentsCount();
            if (total <= 0) total = -1;
            while (true) {
                if (geracaoTodos.get() != minha) return null;
                List<ComentariosTexto.Item> principais = itens(pagina);
                // Respostas dos comentários desta página, várias ao mesmo tempo, na ordem da tela.
                List<Future<List<ComentariosTexto.Item>>> respostas = new ArrayList<>();
                for (ComentariosTexto.Item p : principais) {
                    if (p.respostasPagina.isEmpty() || p.respostas == 0) {
                        respostas.add(null);
                        continue;
                    }
                    final String fichaResp = p.respostasPagina;
                    final String pai = p.id;
                    respostas.add(juntas.submit(() -> todasRespostas(url, fichaResp, pai, minha)));
                }
                for (int i = 0; i < principais.size(); i++) {
                    if (todos.size() >= limite) break;
                    todos.add(principais.get(i));
                    Future<List<ComentariosTexto.Item>> f = respostas.get(i);
                    if (f == null) continue;
                    List<ComentariosTexto.Item> lidas;
                    try {
                        lidas = f.get();
                    } catch (ExecutionException e) {
                        continue; // respostas de um comentário falharam: segue sem elas
                    }
                    for (ComentariosTexto.Item r : lidas) {
                        if (todos.size() >= limite) break;
                        todos.add(r);
                    }
                }
                for (Future<List<ComentariosTexto.Item>> f : respostas) if (f != null) f.cancel(true);
                if (geracaoTodos.get() != minha) return null;
                if (progresso != null) progresso.lidos(todos.size());
                if (todos.size() >= limite || ficha(proxima).isEmpty()) {
                    boolean completo = ficha(proxima).isEmpty() && todos.size() < limite;
                    return ComentariosTexto.respostaTodos(id, "ok", total, limite, completo, todos, "");
                }
                InfoItemsPage<CommentsInfoItem> p = CommentsInfo.getMoreItems(ServiceList.YouTube, url, proxima);
                pagina = p.getItems();
                proxima = p.getNextPage();
            }
        } catch (Throwable e) {
            if (geracaoTodos.get() != minha) return null;
            if (todos.isEmpty()) return erroTodos(id, limite, e);
            return ComentariosTexto.respostaTodos(id, "ok", total, limite, false, todos, detalheErro(e));
        } finally {
            juntas.shutdownNow();
        }
    }

    /** Todas as páginas de respostas de um comentário (as respostas não têm respostas no YouTube). */
    private static List<ComentariosTexto.Item> todasRespostas(String url, String fichaResp, String pai, int minha)
            throws Exception {
        List<ComentariosTexto.Item> r = new ArrayList<>();
        Page pg = new Page(url, fichaResp);
        while (pg != null && !ficha(pg).isEmpty() && geracaoTodos.get() == minha) {
            InfoItemsPage<CommentsInfoItem> p = CommentsInfo.getMoreItems(ServiceList.YouTube, url, pg);
            for (ComentariosTexto.Item it : itens(p.getItems())) {
                it.paiId = pai;
                r.add(it);
            }
            pg = p.getNextPage();
        }
        return r;
    }

    private static String erroTodos(String id, int limite, Throwable e) {
        return ComentariosTexto.respostaTodos(id, estadoErro(e), -1, limite, false, null, detalheErro(e));
    }

    private static String erro(String id, String pg, Throwable e) {
        return ComentariosTexto.resposta(id, pg, estadoErro(e), -1, null, "", detalheErro(e));
    }

    private static String estadoErro(Throwable e) {
        if (semInternet(e)) return "semInternet";
        if (e instanceof ContentNotAvailableException) return "indisponivel";
        return "erro";
    }

    private static String detalheErro(Throwable e) {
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
        return r;
    }
}
