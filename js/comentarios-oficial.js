// comentarios-oficial.js — comentários pela via oficial do Google (YouTube Data API v3), com a chave grátis de cada
// pessoa (P48). A chave fica só no celular e vai no cabeçalho x-goog-api-key, nunca no endereço nem em log.
// Documentação consultada em 26/12/2026: developers.google.com/youtube/v3/docs/commentThreads/list, /comments/list,
// /errors e /determine_quota_cost. Cota grátis: 10.000 unidades por dia; cada pedido daqui custa 1.
// Parte 1: teste da chave e medição. A leitura da janela de comentários ainda não passa por aqui.
import { limparChave } from './traducao.js';
import { buscarSimples, palavrasBusca } from './comentarios.js';

const URL_YOUTUBE = 'https://youtube.googleapis.com/youtube/v3/';
const TEMPO_MS = 20000;
export const VIDEO_MEDIDA = '4GMTBVa3p3c'; // o vídeo do pedido do Heric (6.762 comentários)
const MEDIDA_MAX_PEDIDOS = 1500; // teto da medição: 15% da cota do dia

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
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), tempo);
  const aoCancelar = () => ctl.abort();
  if (sinal?.aborted) ctl.abort();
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
  const r = await pedirComCalma(chave, 'commentThreads', { part: 'id', videoId: VIDEO_MEDIDA, maxResults: 1 }, { sinal, espera });
  if (r.ok || ['desativados', 'indisponivel', 'ritmo'].includes(r.motivo)) return { ok: true, texto: 'Chave funcionando.' };
  if (r.motivo === 'cota') return { ok: true, cota: true, texto: 'Chave funcionando, mas a cota grátis de hoje acabou. Volta a funcionar amanhã de madrugada.' };
  return r;
}

// ============================================================ medição (provisória: sai na parte 2 do P48)
// Responde, com números do celular do Heric, o que a documentação não diz: quantos pedidos gasta a leitura inteira,
// se vem tudo, se os ids são os mesmos do app e se searchTerms acha tudo o que a busca simples acha.

const paraItem = (c, paiId = '') => ({ id: c?.id || '', paiId, texto: String(c?.snippet?.textOriginal ?? c?.snippet?.textDisplay ?? '') });

/** Palavras para testar searchTerms: a do pedido (hunter), uma comum e uma rara, tiradas dos próprios comentários. */
export function palavrasParaMedir(lista) {
  const vezes = new Map();
  for (const c of lista) {
    for (const p of new Set(palavrasBusca(c.texto))) if (/^[a-z]{5,12}$/.test(p)) vezes.set(p, (vezes.get(p) || 0) + 1);
  }
  const perto = (alvo) => [...vezes].filter(([p]) => p !== 'hunter')
    .sort((a, b) => Math.abs(a[1] - alvo) - Math.abs(b[1] - alvo) || (a[0] < b[0] ? -1 : 1))[0]?.[0];
  return [...new Set(['hunter', perto(60), perto(6)].filter(Boolean))];
}

/**
 * Compara o que searchTerms trouxe (ids das conversas) com a busca simples na leitura inteira.
 * nossas = conversas com a palavra; soResposta = as que só a têm numa resposta; faltaram = o YouTube não trouxe;
 * aMais = o YouTube trouxe e a busca simples não acha.
 */
export function compararBusca(lista, palavra, idsYoutube) {
  const principal = new Set();
  const todas = new Set();
  for (const { i } of buscarSimples(lista, palavra)) {
    const c = lista[i];
    todas.add(c.paiId || c.id);
    if (!c.paiId) principal.add(c.id);
  }
  const soResposta = [...todas].filter((id) => !principal.has(id));
  return {
    palavra, youtube: idsYoutube.size, nossas: todas.size, soResposta: soResposta.length,
    faltaram: [...todas].filter((id) => !idsYoutube.has(id)).length,
    faltaramSoResposta: soResposta.filter((id) => !idsYoutube.has(id)).length,
    aMais: [...idsYoutube].filter((id) => !todas.has(id)).length,
  };
}

/**
 * Lê o vídeo inteiro pela API, um pedido de cada vez, e devolve os números. guardada: lista da leitura do app
 * (P47) ou null. aoAndar(lidos, pedidos) a cada resposta. Parou no meio: parou = texto do motivo, com o que já mediu.
 */
export async function medirLeituraOficial(chave, { video = VIDEO_MEDIDA, guardada = null, sinal, aoAndar = () => {}, espera = 1500 } = {}) {
  const m = {
    video, total: -1, lidos: 0, conversas: 0, pedidos: { video: 0, conversas: 0, respostas: 0, busca: 0 },
    msLeitura: 0, repetidos: 0, faltamRespostas: 0, app: null, buscas: [], parou: '',
  };
  const lista = [];
  const ids = new Set();
  const por = (c, paiId) => {
    const item = paraItem(c, paiId);
    if (ids.has(item.id)) { m.repetidos++; return; }
    ids.add(item.id);
    lista.push(item);
  };
  const pedir = async (tipo, recurso, params) => {
    const p = m.pedidos;
    if (p.video + p.conversas + p.respostas + p.busca >= MEDIDA_MAX_PEDIDOS) { m.parou = `teto de ${MEDIDA_MAX_PEDIDOS} pedidos`; return null; }
    p[tipo]++;
    const r = await pedirComCalma(chave, recurso, params, { sinal, espera });
    if (!r.ok) { m.parou = `${r.motivo}: ${r.texto}`; return null; }
    aoAndar(lista.length, p.video + p.conversas + p.respostas + p.busca);
    return r.dados;
  };
  /** Todas as páginas de uma lista. false = parou antes do fim. */
  const paginas = async (tipo, recurso, params, cada) => {
    let pageToken = '';
    do {
      const d = await pedir(tipo, recurso, pageToken ? { ...params, pageToken } : params);
      if (!d) return false;
      for (const item of d.items || []) cada(item);
      pageToken = d.nextPageToken || '';
    } while (pageToken);
    return true;
  };

  const v = await pedir('video', 'videos', { part: 'statistics', id: video });
  if (!v) return m;
  m.total = Number(v.items?.[0]?.statistics?.commentCount ?? -1);
  const inicio = Date.now();
  const incompletas = [];
  let inteira = await paginas('conversas', 'commentThreads',
    { part: 'snippet,replies', videoId: video, order: 'time', maxResults: 100, textFormat: 'plainText' }, (t) => {
      m.conversas++;
      por(t?.snippet?.topLevelComment, '');
      const vieram = t?.replies?.comments || [];
      const quantas = Number(t?.snippet?.totalReplyCount) || 0;
      if (vieram.length >= quantas) for (const c of vieram) por(c, t.id);
      else incompletas.push({ id: t.id, quantas });
    });
  for (const { id, quantas } of incompletas) {
    if (!inteira) break;
    const antes = lista.length;
    inteira = await paginas('respostas', 'comments', { part: 'snippet', parentId: id, maxResults: 100, textFormat: 'plainText' }, (c) => por(c, id));
    m.faltamRespostas += Math.max(0, quantas - (lista.length - antes));
  }
  m.msLeitura = Date.now() - inicio;
  m.lidos = lista.length;
  if (guardada?.length) {
    const doApp = guardada.map((c) => c?.id).filter(Boolean);
    m.app = { lidos: doApp.length, iguais: doApp.filter((id) => ids.has(id)).length };
  }
  if (!inteira) return m; // sem a lista inteira, comparar a busca não prova nada
  for (const palavra of palavrasParaMedir(lista)) {
    const achadas = new Set();
    const antes = m.pedidos.busca;
    if (!await paginas('busca', 'commentThreads', { part: 'id', videoId: video, order: 'time', maxResults: 100, searchTerms: palavra }, (t) => achadas.add(t.id))) break;
    m.buscas.push({ ...compararBusca(lista, palavra, achadas), pedidos: m.pedidos.busca - antes });
  }
  return m;
}

/** O resultado em texto, para a tela e para copiar. Sem a chave e sem o texto dos comentários. */
export function textoMedida(m) {
  const n = (x) => Number(x).toLocaleString('pt-BR');
  const p = m.pedidos;
  const l = [
    `Medição P48 · vídeo ${m.video}`,
    `Comentários: ${n(m.lidos)} lidos de ${m.total >= 0 ? n(m.total) : '?'} (${n(m.conversas)} conversas)`,
    `Pedidos: ${n(p.video + p.conversas + p.respostas + p.busca)} (conversas ${n(p.conversas)}, respostas ${n(p.respostas)}, busca ${n(p.busca)})`,
    `Tempo da leitura: ${n(Math.round(m.msLeitura / 1000))} s`,
    `Respostas que não vieram: ${n(m.faltamRespostas)} · repetidos: ${n(m.repetidos)}`,
    m.app ? `Iguais aos do app: ${n(m.app.iguais)} de ${n(m.app.lidos)}` : 'Iguais aos do app: sem leitura guardada para comparar',
  ];
  for (const b of m.buscas) {
    l.push(`Busca “${b.palavra}”: YouTube ${n(b.youtube)}, leitura ${n(b.nossas)} (${n(b.soResposta)} só em resposta); faltaram ${n(b.faltaram)} (${n(b.faltaramSoResposta)} só em resposta), a mais ${n(b.aMais)}; ${n(b.pedidos)} ${b.pedidos === 1 ? 'pedido' : 'pedidos'}`);
  }
  if (m.parou) l.push(`Parou antes do fim: ${m.parou}`);
  return l.join('\n');
}
