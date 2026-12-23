package io.github.hcostamcsys.legendadupla.voz;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * P30: canal do vídeo aberto e inscrição com a conta do YouTube do botão Entrar. Usa os pedidos com a conta que o P25
 * criou (Comentarios.postar: cabeçalhos da conta, 1 nova tentativa em falha passageira). Um pedido "next" por vídeo traz
 * tudo; não usa o gancho BaixadorHttp.CONTA, então nada mais neste app passa a levar a conta.
 * Java puro (sem Android). Devolve o JSON de CanalTexto; nunca lança exceção.
 */
public final class Canal {

    /** Vídeos guardados (abrir de novo o mesmo vídeo não pede outra vez). */
    private static final int GUARDADOS_MAX = 30;
    /** A inscrição pode mudar fora do app: depois disto, pede de novo. */
    private static final long VALIDADE_MS = 10 * 60 * 1000L;

    private static final class Guardado {
        CanalTexto.Dados dados;
        Boolean inscrito;
        String conta = "nao";
        String detalhe = "";
        /** SAPISID da conta do pedido ("" sem conta): entrou, saiu ou trocou de conta = pede de novo. */
        String dono = "";
        long em;
    }

    private static final Map<String, Guardado> guardados = new LinkedHashMap<String, Guardado>() {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Guardado> e) {
            return size() > GUARDADOS_MAX;
        }
    };

    private Canal() {
    }

    /**
     * Dados do canal do vídeo. cookie = o do youtube.com com a conta, ou null (sem conta: inscrito null).
     * novo = não usar o guardado (a pessoa pode ter mudado a inscrição na página do canal).
     * Os dados do canal nunca dependem da conta: recusa ou resposta estranha com ela = o mesmo pedido sem ela.
     */
    public static String buscar(String video, boolean novo, String cookie) {
        String id = video == null ? "" : video.trim();
        if (!id.matches("[A-Za-z0-9_-]{11}")) return CanalTexto.respostaCanal(id, "erro", null, null, "", "id inválido");
        boolean comConta = ComentariosConta.temConta(cookie);
        String dono = ComentariosConta.sapisid(cookie);
        synchronized (guardados) {
            Guardado g = guardados.get(id);
            if (!novo && g != null && g.dono.equals(dono) && System.currentTimeMillis() - g.em < VALIDADE_MS) {
                return CanalTexto.respostaCanal(id, "ok", g.dados, g.inscrito, g.conta, g.detalhe);
            }
        }
        String recusa = "";
        try {
            Guardado g = null;
            if (comConta) {
                try {
                    Comentarios.Resultado r = pedir(id, cookie);
                    g = ler(r);
                    if (g == null) recusa = motivo(r);
                } catch (Exception e) {
                    if ("semInternet".equals(Comentarios.estadoDaFalha(e))) throw e;
                    recusa = Comentarios.detalheErro(e);
                }
            }
            if (g == null) {
                Comentarios.Resultado r = pedir(id, null);
                g = ler(r);
                if (g == null) return CanalTexto.respostaCanal(id, "erro", null, null, comConta ? "recusada" : "nao", motivo(r));
                g.inscrito = null;
                g.conta = comConta ? "recusada" : "nao";
                g.detalhe = comConta ? "com a conta: " + recusa : "";
            }
            g.dono = dono;
            g.em = System.currentTimeMillis();
            // Conta recusada ou não reconhecida: não guarda, para a próxima vez tentar de novo com ela.
            if ("sim".equals(g.conta) || "nao".equals(g.conta)) {
                synchronized (guardados) {
                    guardados.remove(id); // volta ao fim da fila
                    guardados.put(id, g);
                }
            }
            return CanalTexto.respostaCanal(id, "ok", g.dados, g.inscrito, g.conta, g.detalhe);
        } catch (Throwable e) {
            return CanalTexto.respostaCanal(id, estadoDaFalha(e), null, null, "", Comentarios.detalheErro(e));
        }
    }

    private static Comentarios.Resultado pedir(String video, String cookie) throws Exception {
        return Comentarios.postar("next", Comentarios.corpoBase().value("videoId", video), cookie, true);
    }

    /** null = a resposta não trouxe o canal. */
    private static Guardado ler(Comentarios.Resultado r) {
        if (r.codigo != 200 || r.json == null) return null;
        CanalTexto.Dados d = CanalTexto.ler(r.json);
        if (d == null) return null;
        Guardado g = new Guardado();
        g.dados = d;
        Boolean rec = ComentariosConta.reconhecida(r.json);
        if (Boolean.TRUE.equals(rec)) {
            g.conta = "sim";
            g.inscrito = d.inscrito;
            if (d.inscrito == null) g.detalhe = "o YouTube não disse se a conta está inscrita";
        } else {
            // Visitante para o YouTube (sessão vencida): o "não inscrito" que vem não vale.
            g.conta = rec == null ? "naoConferida" : "naoReconhecida";
            g.detalhe = "o YouTube não reconheceu a conta (sessão vencida?)";
        }
        return g;
    }

    private static String motivo(Comentarios.Resultado r) {
        if (r.codigo != 200 || r.json == null) return Comentarios.avaliar(r)[1];
        return "o YouTube não mandou o canal (vídeo indisponível ou formato novo)";
    }

    private static String estadoDaFalha(Throwable e) {
        return "semInternet".equals(Comentarios.estadoDaFalha(e)) ? "semInternet" : "erro";
    }

    /**
     * Inscreve a conta no canal (ou cancela). estado: ok (o YouTube confirmou), semConta (ninguém entrou: nem chama o
     * YouTube), recusado (o YouTube não aceitou ou não reconheceu a conta), semInternet ou erro.
     * Repetir não faz mal (inscrever duas vezes = inscrito), por isso falha passageira tem nova tentativa.
     */
    public static String inscrever(String canal, boolean inscrever, String cookie) {
        String id = canal == null ? "" : canal.trim();
        if (!CanalTexto.idValido(id)) return CanalTexto.respostaInscricao(id, "erro", inscrever, null, "id de canal inválido");
        if (!ComentariosConta.temConta(cookie)) return CanalTexto.respostaInscricao(id, "semConta", inscrever, null, "");
        String dono = ComentariosConta.sapisid(cookie);
        String ficha = inscrever ? CanalTexto.FICHA_INSCREVER : CanalTexto.FICHA_CANCELAR;
        String video = "";
        Boolean antes = null;
        synchronized (guardados) {
            for (Map.Entry<String, Guardado> e : guardados.entrySet()) {
                Guardado g = e.getValue();
                if (!g.dono.equals(dono) || !g.dados.id.equals(id)) continue;
                video = e.getKey();
                antes = g.inscrito;
                ficha = inscrever ? g.dados.fichaInscrever : g.dados.fichaCancelar;
            }
        }
        try {
            Comentarios.Resultado r = Comentarios.postar(inscrever ? "subscription/subscribe" : "subscription/unsubscribe",
                    Comentarios.corpoBase().array("channelIds").value(id).end().value("params", ficha), cookie, true);
            String[] av = Comentarios.avaliar(r);
            if (!"ok".equals(av[0])) return CanalTexto.respostaInscricao(id, av[0], inscrever, antes, av[1]);
            // Sem reconhecer a conta, o YouTube responde 200 e não inscreve (só abre a janela "Sign in" do site).
            if (Boolean.FALSE.equals(ComentariosConta.reconhecida(r.json))) {
                return CanalTexto.respostaInscricao(id, "recusado", inscrever, antes, "o YouTube não reconheceu a conta (sessão vencida?)");
            }
            Boolean ficou = CanalTexto.confirmado(r.json, id);
            if (ficou == null && !video.isEmpty()) ficou = conferir(video, id, cookie);
            if (ficou == null) {
                // Aceito, mas sem confirmação nem na resposta nem no vídeo: não afirma que deu certo.
                return CanalTexto.respostaInscricao(id, "erro", inscrever, null, "o YouTube aceitou o pedido, mas não confirmou como ficou a inscrição");
            }
            mudou(id, dono, ficou);
            if (ficou != inscrever) {
                return CanalTexto.respostaInscricao(id, "recusado", inscrever, ficou, "o YouTube respondeu, mas a inscrição não mudou");
            }
            return CanalTexto.respostaInscricao(id, "ok", inscrever, ficou, "");
        } catch (Throwable e) {
            return CanalTexto.respostaInscricao(id, Comentarios.estadoDaFalha(e), inscrever, antes, Comentarios.detalheErro(e));
        }
    }

    /** Lê de novo o vídeo com a conta para saber como ficou a inscrição; null se não deu. */
    private static Boolean conferir(String video, String canal, String cookie) {
        try {
            Guardado g = ler(pedir(video, cookie));
            return g != null && g.dados.id.equals(canal) ? g.inscrito : null;
        } catch (Throwable e) {
            return null;
        }
    }

    /** A inscrição mudou: os vídeos guardados deste canal acompanham. */
    private static void mudou(String canal, String dono, boolean inscrito) {
        synchronized (guardados) {
            for (Guardado g : guardados.values()) {
                if (g.dono.equals(dono) && g.dados.id.equals(canal)) g.inscrito = inscrito;
            }
        }
    }
}
