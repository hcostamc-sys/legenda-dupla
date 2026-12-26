// comentarios-oficial.js — comentários pela via oficial do Google (YouTube Data API v3), com a chave grátis de cada
// pessoa (P48). A chave fica só no celular e vai no cabeçalho x-goog-api-key, nunca no endereço nem em log.
// Documentação consultada em 26/12/2026: developers.google.com/youtube/v3/docs/commentThreads/list, /comments/list,
// /errors e /determine_quota_cost. Cota grátis: 10.000 unidades por dia; cada pedido daqui custa 1.
// P49: a leitura para a pesquisa nos comentários passa por aqui (lerComChave em app.js); P52: e só por aqui.
import { limparChave } from './traducao.js';

const URL_YOUTUBE = 'https://youtube.googleapis.com/youtube/v3/';
const TEMPO_MS = 20000;
const VIDEO_TESTE = '4GMTBVa3p3c'; // vídeo público usado no teste da chave

const semRede = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Motivos que o Google escreve no erro: error.errors[].reason (antigo) e error.details[].reason (novo). */
function motivosDoErro(corpo) {
  const e = corpo?.error;
  return [...(Array.isArray(e?.errors) ? e.errors : []), ...(Array.isArray(e?.details) ? e.details : [])]
    .map((x) => x?.reason).filter((x) => typeof x === 'string');
}

/**
 * Erro da API → { motivo, texto }. motivo: 'chave' (não existe), 'desligada' (falta ativar a API no projeto),
 * 'limite' (chave presa a outra API ou a um site/app), 'cota' (acabou a do dia), 'ritmo' (rápido demais),
 * 'desativados', 'indisponivel' (vídeo), 'rede', 'demora', 'servidor' ou 'pedido'.
 * status: o número HTTP; 0 = celular sem internet; 'falhou' = não chegou ao Google, com internet; 'demora'.
 */
export function lerErroYoutube(status, corpo) {
  if (!status) return { motivo: 'rede', texto: 'Sem internet agora. Conecte e tente de novo.' };
  if (status === 'demora') return { motivo: 'demora', texto: 'O Google demorou demais para responder. Tente de novo.' };
  if (status === 'falhou') return { motivo: 'rede', texto: 'Não consegui falar com o Google agora. Tente de novo em alguns segundos.' };
  const motivos = motivosDoErro(corpo);
  const tem = (...nomes) => nomes.some((n) => motivos.includes(n));
  const msg = String(corpo?.error?.message || '');
  if (tem('API_KEY_INVALID', 'keyInvalid', 'keyExpired') || status === 401 || /api key (not valid|expired)/i.test(msg)) {
    return { motivo: 'chave', texto: 'Chave errada: o Google não reconheceu esta chave. Copie de novo, inteira, e cole aqui.' };
  }
  if (tem('SERVICE_DISABLED', 'accessNotConfigured')) {
    return { motivo: 'desligada', texto: 'A chave existe, mas falta ativar a “YouTube Data API v3” no projeto dela (passo 3 de “Como conseguir a chave”). Se acabou de ativar, espere uns 5 minutos e tente de novo.' };
  }
  if (tem('API_KEY_SERVICE_BLOCKED')) {
    return { motivo: 'limite', texto: 'Esta chave não vale para o YouTube. Nas “Restrições de API” dela, marque “YouTube Data API v3” (passo 5). A chave do Tradutor com IA não serve aqui.' };
  }
  if (motivos.some((m) => /^API_KEY_.*_BLOCKED$/.test(m)) || tem('ipRefererBlocked')) {
    return { motivo: 'limite', texto: 'A chave está presa a um site, aparelho ou aplicativo. Em “Restrições do aplicativo” dela, escolha “Nenhum”.' };
  }
  if (tem('quotaExceeded', 'dailyLimitExceeded')) {
    return { motivo: 'cota', texto: 'A cota grátis de hoje acabou. Volta a funcionar amanhã de madrugada.' };
  }
  if (tem('rateLimitExceeded', 'userRateLimitExceeded', 'RATE_LIMIT_EXCEEDED') || status === 429) {
    return { motivo: 'ritmo', texto: 'Pedidos demais em pouco tempo. Espere um minuto e tente de novo.' };
  }
  if (tem('commentsDisabled')) return { motivo: 'desativados', texto: 'Os comentários deste vídeo estão desativados.' };
  if (status === 404) return { motivo: 'indisponivel', texto: 'Vídeo ou comentário não encontrado.' };
  if (status >= 500) return { motivo: 'servidor', texto: 'O serviço do Google está com problema agora. Tente de novo mais tarde.' };
  if (status === 403) return { motivo: 'chave', texto: `O Google recusou esta chave${motivos.length ? ` (${motivos[motivos.length - 1]})` : ''}. Crie uma chave nova (veja “Como conseguir a chave”).` };
  return { motivo: 'pedido', texto: `O Google recusou o pedido (erro ${status}). Tente de novo mais tarde.` };
}

/**
 * Um pedido (1 unidade da cota). recurso: 'commentThreads', 'comments' ou 'videos'; params: os da documentação.
 * Devolve { ok: true, dados } ou { ok: false, motivo, texto }. Cancelado por `sinal`: lança AbortError.
 */
export async function pedirYoutube(chave, recurso, params, { sinal, tempo = TEMPO_MS } = {}) {
  if (sinal?.aborted) throw new DOMException('cancelado', 'AbortError');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), tempo);
  const aoCancelar = () => ctl.abort();
  sinal?.addEventListener('abort', aoCancelar, { once: true });
  try {
    const resp = await fetch(`${URL_YOUTUBE}${recurso}?${new URLSearchParams(params)}`, {
      headers: { 'x-goog-api-key': limparChave(chave) },
      signal: ctl.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    let dados = null;
    try { dados = await resp.json(); } catch (e) { if (ctl.signal.aborted) throw e; }
    if (!resp.ok) return { ok: false, ...lerErroYoutube(resp.status, dados) };
    if (!dados) return { ok: false, ...lerErroYoutube(500, null) };
    return { ok: true, dados };
  } catch {
    if (sinal?.aborted) throw new DOMException('cancelado', 'AbortError');
    return { ok: false, ...lerErroYoutube(ctl.signal.aborted ? 'demora' : semRede() ? 0 : 'falhou', null) };
  } finally {
    clearTimeout(timer);
    sinal?.removeEventListener('abort', aoCancelar);
  }
}

/** P52: quando a cota do dia recomeça (ms): a próxima meia-noite do Pacífico, a do Google. */
export function voltaDaCota(agora = Date.now()) {
  const relogio = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const doDia = (ms) => {
    const p = Object.fromEntries(relogio.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
    return ((p.hour * 60 + p.minute) * 60 + p.second) * 1000;
  };
  const volta = Math.floor(agora / 1000) * 1000 - doDia(agora) + 86400000;
  const sobra = doDia(volta); // no dia em que o relógio de lá muda, a conta erra 1 h
  return volta + (sobra > 43200000 ? 86400000 - sobra : -sobra);
}

const PASSAGEIRO = ['rede', 'demora', 'servidor'];

const esperar = (ms, sinal) => new Promise((ok, falha) => {
  const fim = () => { clearTimeout(t); falha(new DOMException('cancelado', 'AbortError')); };
  const t = setTimeout(() => { sinal?.removeEventListener('abort', fim); ok(); }, ms);
  sinal?.addEventListener('abort', fim, { once: true });
});

/** Como pedirYoutube, com mais uma tentativa na falha passageira (lição 4). */
async function pedirComCalma(chave, recurso, params, { sinal, espera = 1500 } = {}) {
  const r = await pedirYoutube(chave, recurso, params, { sinal });
  if (r.ok || !PASSAGEIRO.includes(r.motivo) || semRede()) return r;
  await esperar(espera, sinal);
  return pedirYoutube(chave, recurso, params, { sinal });
}

/**
 * Teste da chave: lê 1 comentário de verdade (1 unidade). Cota acabada, vídeo fora do ar ou comentários desativados
 * também provam que a chave vale. Mesmo formato de testarChaveGemini.
 */
export async function testarChaveYoutube(chave, sinal, { espera = 1500 } = {}) {
  if (!limparChave(chave)) return { ok: false, motivo: 'vazia', texto: 'Cole a chave antes de salvar.' };
  const r = await pedirComCalma(chave, 'commentThreads', { part: 'id', videoId: VIDEO_TESTE, maxResults: 1 }, { sinal, espera });
  if (r.ok || ['desativados', 'indisponivel', 'ritmo'].includes(r.motivo)) return { ok: true, texto: 'Chave funcionando.' };
  if (r.motivo === 'cota') return { ok: true, cota: true, texto: 'Chave funcionando, mas a cota grátis de hoje acabou. Volta a funcionar amanhã de madrugada.' };
  return r;
}

// ============================================================ leitura do vídeo inteiro (P49)
// Medido no celular do Heric em 26/12/2026 (vídeo de 6.781 comentários): vieram todos, com 128 pedidos em 39 s, um de
// cada vez, e com os mesmos ids da leitura do app.

/** Começo das fichas daqui: as da leitura do app (P44) são outras, e uma não serve no lugar da outra. */
export const FICHA_CHAVE = 'yt:';
const RESPOSTAS_JUNTAS = 4; // conversas com as respostas pedidas ao mesmo tempo
const PARAM_TODOS = ['cota', 'chave', 'desligada', 'limite', 'ritmo', 'rede', 'demora', 'servidor']; // vale para todos os pedidos

/** Comentário da API no formato do app (ComentariosTexto.Item). A API não diz fixado, coração nem verificado. */
export function itemDaApi(c, paiId = '') {
  const s = c?.snippet || {};
  const canal = s.authorChannelId?.value;
  return {
    id: c?.id || '', paiId, autor: s.authorDisplayName || '', texto: String(s.textOriginal ?? s.textDisplay ?? ''),
    curtidas: Number(s.likeCount) || 0, em: Date.parse(s.publishedAt) || 0, respostas: 0, respostasPagina: '',
    dono: !!canal && canal === s.channelId,
  };
}

/** Todas as respostas de uma conversa. { ok, lista } ou a falha do pedido. */
async function respostasDaConversa(chave, id, op) {
  const lista = [];
  let pageToken = '';
  do {
    const r = await pedirComCalma(chave, 'comments',
      { part: 'snippet', parentId: id, maxResults: 100, textFormat: 'plainText', ...(pageToken && { pageToken }) }, op);
    if (!r.ok) return r;
    lista.push(...(r.dados.items || []));
    pageToken = r.dados.nextPageToken || '';
  } while (pageToken);
  return { ok: true, lista };
}

const ESTADO_DO_MOTIVO = { desativados: 'desativados', indisponivel: 'indisponivel' };

/**
 * Lê os comentários do vídeo, do mais novo ao mais antigo, cada conversa seguida das respostas (da mais antiga à mais
 * nova). aoChegar({ comentarios, proxima, total }) a cada página; pagina = ficha de onde continuar.
 * Devolve { estado: 'ok', falhas } ou { estado, motivo, texto, falhas, proxima }: a página interrompida não sai, e a
 * ficha dela volta em proxima. falhas = conversas cujas respostas não vieram. Cancelado por `sinal`: AbortError.
 */
export async function lerPelaChave(chave, video, { pagina = '', sinal, aoChegar = () => {}, espera = 1500 } = {}) {
  const op = { sinal, espera };
  let ficha = pagina.startsWith(FICHA_CHAVE) ? pagina.slice(FICHA_CHAVE.length) : '';
  let falhas = 0;
  let total = -1;
  const parar = (r) => ({
    estado: ESTADO_DO_MOTIVO[r.motivo] || (semRede() ? 'semInternet' : 'erro'),
    motivo: r.motivo, texto: r.texto, falhas, proxima: ficha && FICHA_CHAVE + ficha,
  });
  if (!ficha) { // o número do vídeo; sem ele, a leitura segue e vale o da janela
    const r = await pedirComCalma(chave, 'videos', { part: 'statistics', id: video }, op);
    if (r.ok) total = Number(r.dados.items?.[0]?.statistics?.commentCount ?? -1);
    else if (PARAM_TODOS.includes(r.motivo)) return parar(r);
  }
  do {
    const r = await pedirComCalma(chave, 'commentThreads', {
      part: 'snippet,replies', videoId: video, order: 'time', maxResults: 100, textFormat: 'plainText', ...(ficha && { pageToken: ficha }),
    }, op);
    if (!r.ok) return parar(r);
    const conversas = (r.dados.items || []).map((t) => ({
      id: t.id, principal: itemDaApi(t.snippet?.topLevelComment), quantas: Number(t.snippet?.totalReplyCount) || 0, respostas: t.replies?.comments || [],
    }));
    // A conversa traz só as primeiras respostas: as que têm mais são pedidas à parte.
    const fila = conversas.filter((c) => c.respostas.length < c.quantas);
    let parou = null;
    const trabalhar = async () => {
      while (fila.length && !parou) {
        const c = fila.shift();
        const x = await respostasDaConversa(chave, c.id, op);
        if (x.ok) c.respostas = x.lista;
        else if (PARAM_TODOS.includes(x.motivo)) parou = x;
        else { falhas++; c.faltou = true; }
      }
    };
    await Promise.all(Array.from({ length: RESPOSTAS_JUNTAS }, trabalhar));
    if (parou) return parar(parou);
    const comentarios = [];
    for (const c of conversas) {
      const ids = new Set();
      const respostas = c.respostas.map((x) => itemDaApi(x, c.id)).filter((x) => x.id && !ids.has(x.id) && ids.add(x.id));
      respostas.sort((a, b) => a.em - b.em);
      // O contador do YouTube passa do que ele entrega (medição): na tela, vale o que veio.
      Object.assign(c.principal, { respostas: c.faltou ? c.quantas : respostas.length, respostasNoLote: respostas.length > 0 });
      comentarios.push(c.principal, ...respostas);
    }
    const seguinte = r.dados.nextPageToken || '';
    if (seguinte && seguinte === ficha) return { ...parar({ motivo: 'pedido', texto: 'O YouTube repetiu a mesma página.' }), proxima: '' };
    ficha = seguinte;
    aoChegar({ comentarios, proxima: ficha && FICHA_CHAVE + ficha, total });
  } while (ficha);
  return { estado: 'ok', falhas };
}
