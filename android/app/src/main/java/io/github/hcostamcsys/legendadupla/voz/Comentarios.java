package io.github.hcostamcsys.legendadupla.voz;

import org.schabi.newpipe.extractor.ListExtractor.InfoItemsPage;
import org.schabi.newpipe.extractor.Page;
import org.schabi.newpipe.extractor.ServiceList;
import org.schabi.newpipe.extractor.comments.CommentsInfo;
import org.schabi.newpipe.extractor.comments.CommentsInfoItem;
import org.schabi.newpipe.extractor.exceptions.ContentNotAvailableException;
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException;
import org.schabi.newpipe.extractor.localization.DateWrapper;
import org.schabi.newpipe.extractor.stream.Description;

import java.net.ConnectException;
import java.net.NoRouteToHostException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.List;

/**
 * P17: comentários de um vídeo do YouTube pelo NewPipe Extractor v0.27.1 (o mesmo do áudio; mesma
 * inicialização de ObterAudio.iniciar, sem mudar país nem idioma).
 * Primeira página: CommentsInfo.getInfo (traz o número total pelo cabeçalho dos comentários e ~20 comentários).
 * Próximas páginas e respostas de um comentário: getPage com a ficha ("continuation") que veio antes.
 * Java puro (sem Android). Devolve o JSON de ComentariosTexto.resposta; nunca lança exceção.
 */
public final class Comentarios {

    private Comentarios() {
    }

    /**
     * @param videoId id do vídeo (11 caracteres)
     * @param pagina "" para a primeira página; senão a ficha "proxima" (ou "respostasPagina") de uma resposta anterior
     */
    public static String buscar(String videoId, String pagina) {
        String id = videoId == null ? "" : videoId.trim();
        String pg = pagina == null ? "" : pagina.trim();
        if (!id.matches("[A-Za-z0-9_-]{11}")) {
            return ComentariosTexto.resposta(id, pg, "erro", -1, null, "", "id inválido");
        }
        String url = "https://www.youtube.com/watch?v=" + id;
        try {
            if (!pg.isEmpty()) {
                InfoItemsPage<CommentsInfoItem> p =
                        CommentsInfo.getMoreItems(ServiceList.YouTube, url, new Page(url, pg));
                return ComentariosTexto.resposta(id, pg, "ok", -1, itens(p.getItems()), ficha(p.getNextPage()), "");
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
            return ComentariosTexto.resposta(id, pg, "ok", total, lista, proxima, "");
        } catch (Throwable e) {
            return erro(id, pg, e);
        }
    }

    private static String erro(String id, String pg, Throwable e) {
        String estado = "erro";
        if (semInternet(e)) estado = "semInternet";
        else if (e instanceof ContentNotAvailableException) estado = "indisponivel";
        String detalhe = e.getClass().getSimpleName() + (e instanceof ReCaptchaException ? " (YouTube pediu verificação)" : "")
                + (e.getMessage() == null ? "" : ": " + e.getMessage());
        if (detalhe.length() > 300) detalhe = detalhe.substring(0, 300);
        return ComentariosTexto.resposta(id, pg, estado, -1, null, "", detalhe);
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
