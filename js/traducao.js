// traducao.js — tradução automática quando só existe a legenda do idioma estudado.
// Cada fala (ou frase montada) é traduzida sozinha e a tradução fica presa a ela:
// por isso a tradução nunca sai de sincronia com a legenda original.
//
// Serviço: o mesmo tradutor que o Google usa no Chrome (endpoint público, sem chave).
// Não é documentado oficialmente; se o Google mudar, a tradução automática para de
// funcionar e o app mostra o aviso para tentar de novo (as legendas continuam funcionando).

import { palavrasBusca } from './comentarios.js';

const URL_TRADUTOR = 'https://translate.googleapis.com/translate_a/t?client=gtx';
export const MAX_CARACTERES_LOTE = 3500;
export const MAX_ITENS_LOTE = 80;

export const NOMES_IDIOMA = { pt: 'português', en: 'inglês', es: 'espanhol', fr: 'francês' };

/** Divide a lista de textos em lotes que cabem num pedido. Mantém a ordem. */
export function dividirEmLotes(textos, maxCar = MAX_CARACTERES_LOTE, maxItens = MAX_ITENS_LOTE) {
  const lotes = [];
  let atual = [];
  let tam = 0;
  for (const t of textos) {
    if (atual.length && (tam + t.length > maxCar || atual.length >= maxItens)) {
      lotes.push(atual);
      atual = [];
      tam = 0;
    }
    atual.push(t);
    tam += t.length;
  }
  if (atual.length) lotes.push(atual);
  return lotes;
}

/**
 * Textos ainda sem tradução, sem repetir, começando pela fala `inicio`
 * (o trecho que a pessoa vai ver primeiro) e depois o começo do vídeo.
 */
export function textosPendentes(unidades, mapa, inicio = 0) {
  const i0 = Math.min(Math.max(0, inicio | 0), unidades.length);
  const ordem = [...unidades.slice(i0), ...unidades.slice(0, i0)];
  const vistos = new Set();
  const saida = [];
  for (const u of ordem) {
    if (u.marca || !u.texto || vistos.has(u.texto)) continue;
    vistos.add(u.texto);
    if (!Object.hasOwn(mapa, u.texto)) saida.push(u.texto);
  }
  return saida;
}

/** Coloca em cada unidade a tradução que já está no mapa. */
export function aplicarMapa(unidades, mapa) {
  for (const u of unidades) {
    u.trad = !u.marca && Object.hasOwn(mapa, u.texto) ? mapa[u.texto] : '';
  }
  return unidades;
}

/** Lê a resposta do tradutor: uma tradução por texto enviado, na mesma ordem. */
export function lerResposta(dados, quantos) {
  let lista = dados;
  if (typeof lista === 'string') lista = [lista];
  if (!Array.isArray(lista)) return Array(quantos).fill('');
  // Com um texto só e idioma de origem automático, vem ["tradução", "en"].
  if (quantos === 1 && lista.length === 2 && typeof lista[0] === 'string' && typeof lista[1] === 'string' && /^[a-z]{2,3}(-[A-Za-z]+)?$/.test(lista[1])) {
    lista = [lista[0]];
  }
  const saida = [];
  for (let i = 0; i < quantos; i++) {
    let v = lista[i];
    if (Array.isArray(v)) v = v[0];
    saida.push(typeof v === 'string' ? v.trim() : '');
  }
  return saida;
}

/** Traduz um lote. Lança erro se o serviço falhar. */
export async function traduzirLote(textos, de, para, sinal) {
  const corpo = new URLSearchParams();
  for (const t of textos) corpo.append('q', t);
  const url = `${URL_TRADUTOR}&sl=${encodeURIComponent(de || 'auto')}&tl=${encodeURIComponent(para)}`;
  const r = await fetch(url, { method: 'POST', body: corpo, signal: sinal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error(`Tradutor respondeu ${r.status}`);
  return lerResposta(await r.json(), textos.length);
}

/**
 * Idioma de um texto, descoberto pelo tradutor (código do Google, como 'en'), ou '' se não souber.
 * Usado quando o vídeo tem legendas automáticas em mais de um idioma e o player não disse qual é o áudio.
 */
export async function detectarIdiomaTexto(texto, sinal) {
  const t = String(texto || '').trim().slice(0, 300);
  if (!t) return '';
  const corpo = new URLSearchParams();
  corpo.append('q', t);
  const r = await fetch(`${URL_TRADUTOR}&sl=auto&tl=en`, { method: 'POST', body: corpo, signal: sinal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) return '';
  const d = await r.json();
  // Um texto só, origem automática: ["tradução", "idioma"] (ou [["tradução", "idioma"]]).
  const par = Array.isArray(d) && Array.isArray(d[0]) ? d[0] : d;
  return Array.isArray(par) && typeof par[1] === 'string' && /^[a-z]{2,3}(-[A-Za-z]+)?$/.test(par[1]) ? par[1] : '';
}

/**
 * Junta a resposta do translate_a/single (dj=1): tradução principal e sentidos por classe de palavra.
 * P11: sem limite de classes nem de termos. Dentro de cada classe, os termos vão do mais comum ao menos
 * comum pela nota (score) que o Google manda em entry[]; sem nota, fica a ordem em que o Google mandou.
 */
export function lerSignificado(d) {
  const principal = (d?.sentences || []).map((s) => s?.trans || '').join('').trim();
  const sentidos = [];
  for (const e of Array.isArray(d?.dict) ? d.dict : []) {
    const termos = (Array.isArray(e?.terms) ? e.terms : []).filter((x) => typeof x === 'string' && x.trim());
    if (!termos.length) continue;
    const nota = new Map();
    for (const en of Array.isArray(e?.entry) ? e.entry : []) {
      if (typeof en?.word === 'string' && typeof en?.score === 'number') nota.set(en.word, en.score);
    }
    const ordenados = termos
      .map((tm, i) => ({ tm, i, n: nota.has(tm) ? nota.get(tm) : -1 }))
      .sort((a, b) => (nota.size ? b.n - a.n : 0) || a.i - b.i)
      .map((x) => x.tm);
    sentidos.push({ classe: typeof e.pos === 'string' ? e.pos : '', termos: [...new Set(ordenados)] });
  }
  return { principal, sentidos, origem: typeof d?.src === 'string' ? d.src : '' };
}

const cacheSignificado = new Map();
/**
 * Significado de uma palavra: { principal, sentidos: [{ classe, termos }] }.
 * Primeiro o dicionário do tradutor (vários sentidos); se falhar, só a tradução simples.
 */
export async function significadoPalavra(palavra, de, para, ui, sinal) {
  const chave = `${de}|${para}|${ui}|${palavra.toLowerCase()}`;
  if (cacheSignificado.has(chave)) return cacheSignificado.get(chave);
  let r = null;
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&dt=bd&dj=1` +
      `&sl=${encodeURIComponent(de || 'auto')}&tl=${encodeURIComponent(para)}&hl=${encodeURIComponent(ui || para)}` +
      `&q=${encodeURIComponent(palavra)}`;
    const resp = await fetch(url, { signal: sinal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (resp.ok) r = lerSignificado(await resp.json());
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
  }
  if (!r || !r.principal) {
    const [t] = await traduzirLote([palavra], de, para, sinal);
    r = { principal: t || '', sentidos: [], origem: '' };
  }
  if (r.principal) cacheSignificado.set(chave, r);
  return r;
}

const esperarMs = (ms, sinal) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  sinal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('cancelado', 'AbortError')); }, { once: true });
});

/**
 * Traduz todos os textos, lote por lote, na ordem recebida.
 * aoLote(textosDoLote, traducoes) é chamado a cada lote pronto.
 * Lança erro se algum lote falhar depois de 3 tentativas (os lotes anteriores já foram entregues).
 */
export async function traduzirTodos(textos, { de = 'auto', para = 'pt', sinal, aoLote } = {}) {
  for (const lote of dividirEmLotes(textos)) {
    let ultimoErro = null;
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      if (sinal?.aborted) throw new DOMException('cancelado', 'AbortError');
      try {
        const traducoes = await traduzirLote(lote, de, para, sinal);
        aoLote?.(lote, traducoes);
        ultimoErro = null;
        break;
      } catch (e) {
        if (e?.name === 'AbortError') throw e;
        ultimoErro = e;
        if (tentativa < 2) await esperarMs(1500 * (tentativa + 1), sinal);
      }
    }
    if (ultimoErro) throw ultimoErro;
  }
}

// ============================================================ Tradutor com IA (Gemini) — P06
// Cada pessoa usa a própria chave grátis do Google AI Studio (guardada só no celular).
// A chave vai no cabeçalho x-goog-api-key, nunca no endereço. Documentação consultada em 29/11/2026:
// ai.google.dev/gemini-api/docs/api-key, /text-generation, /api-errors e /pricing.
// Modelo: o Flash-Lite estável com "Free of charge" na cota grátis da página de preços (29/11/2026).
export const MODELO_GEMINI = 'gemini-3.1-flash-lite';
const URL_GEMINI = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const TEMPO_GEMINI_MS = 20000;

/** O celular diz que está sem internet (navigator.onLine === false)? */
function celularSemRede() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Tira espaços e quebras de linha que vêm junto ao copiar a chave. */
export function limparChave(texto) {
  return String(texto || '').replace(/\s+/g, '');
}

/**
 * Lê uma resposta de erro do Gemini e devolve { motivo, texto } em português simples.
 * motivo: 'chave' (errada, vencida ou bloqueada), 'cota', 'rede', 'demora', 'servidor' ou 'pedido'.
 * status 0 = o pedido nem chegou ao Google e o celular está sem internet; 'falhou' = não chegou, mas o
 * celular diz que tem internet; 'demora' = passou de TEMPO_GEMINI_MS sem resposta.
 */
export function lerErroGemini(status, corpo) {
  const msg = String(corpo?.error?.message || corpo?.message || '');
  if (!status) return { motivo: 'rede', texto: 'Sem internet agora. Conecte e tente de novo.' };
  if (status === 'demora') return { motivo: 'demora', texto: 'O Google demorou demais para responder. Tente de novo.' };
  if (status === 'falhou') {
    // O pedido não chegou ao Google, mas o celular diz que há internet: não dá para culpar a internet.
    return { motivo: 'rede', texto: 'Não consegui falar com o Google agora. Tente de novo em alguns segundos.' };
  }
  if (status === 401 || (status === 400 && (/api.?key/i.test(msg) || !msg))) {
    return { motivo: 'chave', texto: 'Chave errada: o Google não reconheceu esta chave. Copie de novo, inteira, e cole aqui.' };
  }
  if (status === 403) {
    return { motivo: 'chave', texto: 'Chave errada ou bloqueada pelo Google. Crie uma chave nova (veja “Como conseguir a chave”).' };
  }
  if (status === 429) {
    return { motivo: 'cota', texto: 'A cota grátis de hoje acabou. Volta a funcionar amanhã de madrugada.' };
  }
  if (status >= 500) return { motivo: 'servidor', texto: 'O serviço do Google está com problema agora. Tente de novo mais tarde.' };
  return { motivo: 'pedido', texto: `O Google recusou o pedido (erro ${status}). Tente de novo mais tarde.` };
}

/** Texto gerado numa resposta do /interactions: steps[].content[].text (tipo "text"), juntos na ordem. */
export function textoDaInteracao(d) {
  const partes = [];
  for (const passo of Array.isArray(d?.steps) ? d.steps : []) {
    if (passo?.type && passo.type !== 'model_output') continue;
    for (const c of Array.isArray(passo?.content) ? passo.content : []) {
      if ((!c?.type || c.type === 'text') && typeof c?.text === 'string') partes.push(c.text);
    }
  }
  return partes.join('').trim();
}

/**
 * Um pedido ao Gemini. Devolve { ok: true, texto, dados } ou { ok: false, motivo, texto }.
 * extras: campos a mais do corpo (por exemplo system_instruction, generation_config), usados no P11.
 * tempo: ms até desistir (padrão TEMPO_GEMINI_MS; a busca nos comentários usa mais, P32).
 * Nunca registra a chave em log.
 */
export async function pedirGemini(chave, entrada, { extras = {}, sinal, tempo = TEMPO_GEMINI_MS } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), tempo);
  const aoCancelar = () => ctl.abort();
  sinal?.addEventListener('abort', aoCancelar, { once: true });
  try {
    const resp = await fetch(URL_GEMINI, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': limparChave(chave) },
      body: JSON.stringify({ model: MODELO_GEMINI, input: entrada, ...extras }),
      signal: ctl.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    let dados = null;
    try { dados = await resp.json(); } catch { /* corpo vazio ou não JSON */ }
    if (!resp.ok) return { ok: false, ...lerErroGemini(resp.status, dados) };
    return { ok: true, texto: textoDaInteracao(dados), dados };
  } catch (e) {
    if (sinal?.aborted) throw new DOMException('cancelado', 'AbortError');
    // Antes (v0.27) toda falha virava "sem internet", até o tempo esgotado e a falha passageira com internet boa.
    const tipo = ctl.signal.aborted ? 'demora' : celularSemRede() ? 0 : 'falhou';
    return { ok: false, ...lerErroGemini(tipo, null), detalhe: String(e?.name || e || '') };
  } finally {
    clearTimeout(timer);
    sinal?.removeEventListener('abort', aoCancelar);
  }
}

/**
 * Teste da chave: um pedido mínimo. { ok: true } se o Google aceitou a chave.
 * Cota acabada (429) também prova que a chave existe: volta ok com aviso.
 */
export async function testarChaveGemini(chave, sinal, { espera = 1500 } = {}) {
  if (!limparChave(chave)) return { ok: false, motivo: 'vazia', texto: 'Cole a chave antes de salvar.' };
  let r = await pedirGemini(chave, 'Responda só: ok', { sinal });
  // Falha passageira (pedido que não chegou, demora, Google sobrecarregado): tenta mais uma vez sozinho,
  // porque no teste do Heric (v0.27) a 1ª tentativa falhou e a 2ª, logo depois, funcionou.
  if (!r.ok && ['rede', 'demora', 'servidor'].includes(r.motivo) && !celularSemRede()) {
    await new Promise((ok) => setTimeout(ok, espera));
    if (sinal?.aborted) throw new DOMException('cancelado', 'AbortError');
    r = await pedirGemini(chave, 'Responda só: ok', { sinal });
  }
  if (r.ok) return { ok: true, texto: 'Chave funcionando.' };
  if (r.motivo === 'cota') return { ok: true, cota: true, texto: 'Chave funcionando, mas a cota grátis de hoje acabou. Volta a funcionar amanhã de madrugada.' };
  return r;
}

// ============================================================ Sentidos da palavra com IA — P11
// O Gemini recebe o texto tocado (1 ou mais palavras), a fala inteira e os idiomas, e devolve
// em JSON todos os sentidos, do mais comum ao menos comum, cada um com 1 exemplo e a tradução dele,
// mais o número do sentido usado nesta fala.

const ESQUEMA_SENTIDOS = {
  type: 'object',
  properties: {
    sentidos: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          traducao: { type: 'string' },
          classe: { type: 'string' },
          exemplo: { type: 'string' },
          exemplo_traducao: { type: 'string' },
        },
        required: ['traducao', 'exemplo', 'exemplo_traducao'],
      },
    },
    nesta_fala: { type: 'integer' },
  },
  required: ['sentidos', 'nesta_fala'],
};

const INSTRUCAO_SENTIDOS = [
  'You are a bilingual dictionary for language learners.',
  'Given an EXPRESSION taken from a SENTENCE of a video subtitle, list ALL the common meanings of the expression,',
  'ordered from the most common (in everyday use of the source language) to the least common.',
  'If the expression has 2 or more words and works as a unit (phrasal verb, idiom, collocation), give the meanings of the whole unit.',
  'For each meaning give: "traducao" = short translation into the TARGET language (1 to 4 words, alternatives separated by commas);',
  '"classe" = part of speech written in the TARGET language (may be empty);',
  '"exemplo" = one short, natural example sentence in the SOURCE language using the expression with that meaning;',
  '"exemplo_traducao" = translation of that example into the TARGET language.',
  '"nesta_fala" = 1-based number of the meaning used in the given SENTENCE (0 if none fits).',
  'Do not reorder the list to put the sentence meaning first. At most 12 meanings.',
  'Answer ONLY with JSON in this format: {"sentidos":[{"traducao":"","classe":"","exemplo":"","exemplo_traducao":""}],"nesta_fala":1}',
].join(' ');

/** Texto do pedido ao Gemini (idiomas em código, ex.: en, pt; 'auto' = descobrir pela frase). */
export function montarPedidoSentidos(texto, frase, de, para) {
  const origem = !de || de === 'auto' ? 'detect it from the sentence' : de;
  return `SOURCE language: ${origem}\nTARGET language: ${para}\nEXPRESSION: ${texto}\nSENTENCE: ${frase || texto}`;
}

/** Tira cercas ```json e texto em volta, e devolve o objeto JSON da resposta (ou null). */
function jsonDaResposta(texto) {
  const s = String(texto || '').replace(/```(?:json)?/gi, '');
  const i = s.indexOf('{');
  const f = s.lastIndexOf('}');
  if (i < 0 || f <= i) return null;
  try { return JSON.parse(s.slice(i, f + 1)); } catch { return null; }
}

/**
 * Lê a resposta da IA. Devolve { sentidos: [{ traducao, classe, exemplo, exemploTrad }], atual }
 * (atual = índice de 0 do sentido desta fala, ou -1), ou null se a resposta não serve.
 */
export function lerSentidosIA(texto) {
  const d = jsonDaResposta(texto);
  if (!d || !Array.isArray(d.sentidos)) return null;
  const limpo = (v) => (typeof v === 'string' ? v.trim() : '');
  const sentidos = [];
  for (const x of d.sentidos) {
    const traducao = limpo(x?.traducao);
    if (!traducao) continue;
    sentidos.push({ traducao, classe: limpo(x?.classe), exemplo: limpo(x?.exemplo), exemploTrad: limpo(x?.exemplo_traducao) });
  }
  if (!sentidos.length) return null;
  const n = Number(d.nesta_fala);
  // O número se refere à lista que a IA mandou; se algum item foi descartado, o destaque pode errar: então não destaca.
  const atual = Number.isInteger(n) && n >= 1 && n <= sentidos.length && sentidos.length === d.sentidos.length ? n - 1 : -1;
  return { sentidos, atual };
}

// Se o Google recusar o formato estruturado (response_format) ou o nível de raciocínio, o app passa a pedir
// só com a instrução (o leitor acima aceita JSON solto); vale até fechar o app.
let pedidoSimples = false;
const cacheSentidos = new Map();

/**
 * Sentidos de um texto com a IA. Devolve { ok: true, sentidos, atual } ou { ok: false, motivo, texto }
 * (motivos de lerErroGemini, ou 'resposta' quando a IA respondeu algo que não dá para ler).
 * Guarda em memória por (texto, fala, idiomas): tocar de novo não gasta cota.
 */
export async function sentidosIA(chave, texto, frase, de, para, sinal) {
  const id = `${de}|${para}|${texto.toLowerCase()}|${frase}`;
  if (cacheSentidos.has(id)) return cacheSentidos.get(id);
  const entrada = montarPedidoSentidos(texto, frase, de, para);
  const base = { system_instruction: INSTRUCAO_SENTIDOS, store: false };
  const completo = {
    ...base,
    response_format: { type: 'text', mime_type: 'application/json', schema: ESQUEMA_SENTIDOS },
    generation_config: { thinking_level: 'minimal' },
  };
  let r = await pedirGemini(chave, entrada, { extras: pedidoSimples ? base : completo, sinal });
  if (!r.ok && r.motivo === 'pedido' && !pedidoSimples) {
    pedidoSimples = true;
    r = await pedirGemini(chave, entrada, { extras: base, sinal });
  }
  if (!r.ok) return r;
  const lido = lerSentidosIA(r.texto);
  if (!lido) return { ok: false, motivo: 'resposta', texto: 'A IA respondeu de um jeito que o app não entendeu. Tente de novo.' };
  const saida = { ok: true, ...lido };
  cacheSentidos.set(id, saida);
  return saida;
}

// ============================================================ Busca nos comentários com IA — P23 (P32: com trecho)
// Cada pedido leva a busca e um lote de comentários numerados ([0], [1], [2]…; o número é a posição no lote, não o id
// do YouTube: mais curto e sem risco de a IA inventar um id parecido). P32: o número vai entre colchetes porque muitos
// comentários começam com o minuto do vídeo ("2:31 …"), que se confundia com o número no formato antigo "0: texto".
// Para cada achado a IA devolve o número, um trecho copiado do comentário, o tipo (igual ou relacionado) e uma nota de
// 1 a 3. O app só aceita o achado se o trecho estiver naquele comentário; se estiver num vizinho perto (número
// trocado), corrige o número; se não estiver em nenhum, descarta (no teste do P26 vinham comentários sem relação).

const ESQUEMA_BUSCA = {
  type: 'object',
  properties: {
    achados: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          n: { type: 'integer' },
          trecho: { type: 'string' },
          tipo: { type: 'string' }, // "igual" ou "relacionado" (sem enum: o esquema fica como o dos sentidos, já aceito)
          nota: { type: 'integer' },
        },
        required: ['n', 'trecho', 'tipo', 'nota'],
      },
    },
  },
  required: ['achados'],
};

const INSTRUCAO_BUSCA = [
  'You search the comments of a YouTube video for a user.',
  'You receive a QUERY and a list of COMMENTS, one per line as "[number] text". The query and the comments can be in any language.',
  'Put in "achados" only the comments that really match the query:',
  '"tipo":"igual" = the comment contains the query (any form or spelling of its words), or says the same thing in other words or in another language;',
  '"tipo":"relacionado" = the comment is clearly about the same specific subject as the query (the same person, thing, event or idea), even without its words.',
  'Being about the video in general, or about a broader theme, is NOT enough.',
  'For each comment give: "n" = its number, exactly as written between the brackets at the start of its line;',
  '"trecho" = 2 to 8 consecutive words copied exactly, letter by letter, from that same comment, from the part that matches the query;',
  '"nota" = 3 if it is clearly about the query, 2 if it is probably about it, 1 if you are not sure.',
  'Most comments are not about the query: an empty list is a normal answer. When in doubt, leave the comment out.',
  'Each comment at most once; at most 40 comments, the best first.',
  'Answer ONLY with JSON in this format: {"achados":[{"n":5,"trecho":"words copied from comment 5","tipo":"igual","nota":3}]}',
].join(' ');

/** Tempo máximo de um pedido da busca: a resposta é maior que a dos sentidos (um trecho por achado). */
const TEMPO_BUSCA_MS = 40000;

/** Texto do pedido: a busca e o lote numerado (lote = [{ i, t }] de lotesBusca). */
export function montarPedidoBusca(busca, lote) {
  const linhas = (lote || []).map((c, n) => `[${n}] ${String(c?.t ?? '').replace(/\s+/g, ' ')}`);
  return `QUERY: ${String(busca ?? '').trim()}\nCOMMENTS:\n${linhas.join('\n')}`;
}

// ---------------------------------------------------------------- P46: palavras parentes da busca
// Um pedido curto antes dos lotes: com estas palavras o app acha sozinho os comentários mais prováveis e os manda
// primeiro à IA. Só mudam a ordem da fila; quem decide o resultado segue sendo buscarComentariosIA.
export const TERMOS_MAX = 30;

const ESQUEMA_TERMOS = {
  type: 'object',
  properties: { termos: { type: 'array', items: { type: 'string' } } },
  required: ['termos'],
};

const INSTRUCAO_TERMOS = [
  'A user is searching the comments of a YouTube video. You receive the QUERY and the VIDEO TITLE (context only).',
  'List the words that people would write in a comment about the QUERY: its other forms and spellings, synonyms, the specific names it may refer to in this video, and its translations to the most common comment languages (always include English, Portuguese and Spanish).',
  'Each item is one word, or an expression of at most 3 words. The most specific and most likely first; at most 30 items.',
  'Leave out generic words and words that are only about the video, not about the QUERY.',
  'Answer ONLY with JSON in this format: {"termos":["word","another word"]}',
].join(' ');

/** Lê a resposta das palavras parentes: textos com 2 letras ou mais, sem repetir, até TERMOS_MAX. */
export function lerTermosIA(texto) {
  const d = jsonDaResposta(texto);
  const r = new Map();
  for (const x of Array.isArray(d?.termos) ? d.termos : []) {
    const p = typeof x === 'string' ? palavrasBusca(x).join(' ') : '';
    if ((p.length >= 3 || (p.length === 2 && /[^a-z0-9]/.test(p))) && p.length <= 60 && !r.has(p)) r.set(p, true);
  }
  return [...r.keys()].slice(0, TERMOS_MAX);
}

/** Palavras parentes da busca. Qualquer falha = lista vazia: a fila segue na ordem de chegada. */
export async function termosParecidosIA(chave, busca, titulo, sinal) {
  const base = { system_instruction: INSTRUCAO_TERMOS, store: false };
  const extras = pedidoSimples ? base : {
    ...base,
    response_format: { type: 'text', mime_type: 'application/json', schema: ESQUEMA_TERMOS },
    generation_config: { thinking_level: 'low' },
  };
  const entrada = `QUERY: ${String(busca ?? '').trim()}\nVIDEO TITLE: ${String(titulo ?? '').replace(/\s+/g, ' ').trim()}`;
  const r = await pedirGemini(chave, entrada, { extras, sinal });
  return r.ok ? lerTermosIA(r.texto) : [];
}

// ---------------------------------------------------------------- P32: conferência do trecho
const VIZINHOS_BUSCA = 3; // número trocado: o trecho ainda vale num comentário até 3 linhas acima ou abaixo
const TRECHO_MIN = 8; // letras mínimas do trecho (ou o comentário inteiro, se for menor): "the" acharia qualquer um
// Escritas sem espaço entre as palavras (chinês, japonês, tailandês…): o trecho vale dentro da "palavra" e cada
// letra pesa como uma palavra curta.
const SEM_ESPACO = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const SEM_ESPACO_G = new RegExp(SEM_ESPACO.source, 'gu');

/** Texto para conferir: só letras e números, sem acentos e em minúsculas, palavras separadas por 1 espaço. */
function textoConferencia(t) {
  return palavrasBusca(t).join(' ');
}

const pesoTrecho = (s) => s.replace(/ /g, '').length + 2 * (s.match(SEM_ESPACO_G)?.length || 0);

/**
 * O trecho está neste comentário? Sem acentos, maiúsculas e pontuação; palavras inteiras (menos nas escritas sem
 * espaço); pedaços separados por "..." ou "…" valem em ordem. Trecho curto demais não vale.
 */
export function trechoNoComentario(trecho, comentario) {
  const c = textoConferencia(comentario);
  if (!c) return false;
  const pedacos = String(trecho ?? '').split(/\.{2,}|…/).map(textoConferencia).filter(Boolean);
  if (!pedacos.length) return false;
  const peso = pedacos.reduce((s, p) => s + pesoTrecho(p), 0);
  if (peso < Math.min(TRECHO_MIN, pesoTrecho(c))) return false;
  const alvo = ` ${c} `;
  let k = 0;
  for (const p of pedacos) {
    let achou = alvo.indexOf(` ${p} `, k);
    if (achou >= 0) achou += 1;
    else if (SEM_ESPACO.test(p)) achou = alvo.indexOf(p, k);
    if (achou < 0) return false;
    k = achou + p.length;
  }
  return true;
}

/** Onde está o trecho: no comentário n ou no vizinho mais perto (até VIZINHOS_BUSCA); -1 se em nenhum. */
function acharTrecho(trecho, lote, n) {
  if (trechoNoComentario(trecho, lote[n]?.t)) return n;
  for (let d = 1; d <= VIZINHOS_BUSCA; d++) {
    // n−d primeiro: a troca mais comum é contar a partir de 1 (devolve o número de baixo)
    for (const m of [n - d, n + d]) if (m >= 0 && m < lote.length && trechoNoComentario(trecho, lote[m].t)) return m;
  }
  return -1;
}

const inteiro = (x) => {
  const v = typeof x === 'string' && /^\s*-?\d+\s*$/.test(x) ? Number(x) : x;
  return Number.isInteger(v) ? v : NaN;
};

/**
 * Lê a resposta da IA e confere cada achado (P32). lote = [{ i, t }], o mesmo mandado no pedido.
 * Devolve null se a resposta não serve, ou { achados: [{ n, nivel }], itens }:
 * - achados = números no lote, conferidos, sem repetir, na ordem do lote; nivel 1 = igual, 2 = relacionado com
 *   nota 3, 3 = relacionado com nota 2 (a busca simples usa 0 e 1; ordenarAchados põe o nível menor primeiro);
 * - itens = cada achado da IA e o que o app fez com ele, para o diagnóstico: { n, tipo, nota, trecho, final,
 *   conferencia }; conferencia: 'certo' (trecho no comentário n), 'vizinho' (estava em final, perto de n),
 *   'repetido', 'trecho' (sem trecho ou trecho em nenhum deles), 'numero' (fora do lote), 'nota' (nota 1).
 * Resposta antiga, só com números em iguais/relacionados: tudo descartado ('trecho'), porque não dá para conferir.
 */
export function lerBuscaIA(texto, lote) {
  const d = jsonDaResposta(texto);
  if (!d) return null;
  const lista = Array.isArray(lote) ? lote : [];
  let brutos;
  if (Array.isArray(d.achados)) {
    brutos = d.achados;
  } else if (Array.isArray(d.iguais) || Array.isArray(d.relacionados)) {
    const antigos = (v, tipo) => (Array.isArray(v) ? v : []).map((n) => ({ n, tipo, trecho: '' }));
    brutos = [...antigos(d.iguais, 'igual'), ...antigos(d.relacionados, 'relacionado')];
  } else {
    return null;
  }
  const itens = [];
  const nivelDe = new Map();
  for (const x of brutos) {
    if (!x || typeof x !== 'object') continue;
    const n = inteiro(x.n);
    const tipo = /^\s*(igual|same|equal|exact)/i.test(String(x.tipo ?? '')) ? 'igual' : 'relacionado';
    const nota = Number.isFinite(inteiro(x.nota)) ? Math.max(1, Math.min(3, inteiro(x.nota))) : 2; // sem nota = "provável"
    const trecho = typeof x.trecho === 'string' ? x.trecho.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    const item = { n, tipo, nota, trecho, final: -1, conferencia: '' };
    itens.push(item);
    if (!Number.isInteger(n) || n < 0 || n >= lista.length) { item.conferencia = 'numero'; continue; }
    if (nota < 2) { item.conferencia = 'nota'; continue; }
    const final = acharTrecho(trecho, lista, n);
    if (final < 0) { item.conferencia = 'trecho'; continue; }
    item.final = final;
    const nivel = tipo === 'igual' ? 1 : nota >= 3 ? 2 : 3;
    if (nivelDe.has(final)) {
      item.conferencia = 'repetido';
      nivelDe.set(final, Math.min(nivelDe.get(final), nivel));
      continue;
    }
    item.conferencia = final === n ? 'certo' : 'vizinho';
    nivelDe.set(final, nivel);
  }
  const achados = [...nivelDe].sort((a, b) => a[0] - b[0]).map(([n, nivel]) => ({ n, nivel }));
  return { achados, itens };
}

/**
 * Procura a busca num lote de comentários com a IA. Devolve { ok: true, achados: [{ i, nivel }], itens, ms } com as
 * posições na lista inteira (os `i` do lote; itens ganham `apontado` = posição que a IA disse e `usado` = posição
 * aceita, ou -1), ou { ok: false, motivo, texto, ms } (motivos de lerErroGemini, ou 'resposta').
 * Falha de rede, demora ou Google sobrecarregado: tenta mais 1 vez sozinho (lição 4).
 */
export async function buscarComentariosIA(chave, busca, lote, sinal, { espera = 1500 } = {}) {
  const t0 = Date.now();
  const entrada = montarPedidoBusca(busca, lote);
  const base = { system_instruction: INSTRUCAO_BUSCA, store: false };
  const completo = {
    ...base,
    response_format: { type: 'text', mime_type: 'application/json', schema: ESQUEMA_BUSCA },
    generation_config: { thinking_level: 'low' },
  };
  const pedir = async () => {
    let r = await pedirGemini(chave, entrada, { extras: pedidoSimples ? base : completo, sinal, tempo: TEMPO_BUSCA_MS });
    if (!r.ok && r.motivo === 'pedido' && !pedidoSimples) {
      pedidoSimples = true; // o Google recusou o formato estruturado: o leitor aceita JSON solto
      r = await pedirGemini(chave, entrada, { extras: base, sinal, tempo: TEMPO_BUSCA_MS });
    }
    return r;
  };
  let r = await pedir();
  if (!r.ok && ['rede', 'demora', 'servidor'].includes(r.motivo) && !celularSemRede()) {
    await new Promise((ok) => setTimeout(ok, espera));
    if (sinal?.aborted) throw new DOMException('cancelado', 'AbortError');
    r = await pedir();
  }
  const ms = Date.now() - t0;
  if (!r.ok) return { ...r, ms };
  const lido = lerBuscaIA(r.texto, lote);
  if (!lido) return { ok: false, motivo: 'resposta', texto: 'A IA respondeu de um jeito que o app não entendeu.', ms };
  const pos = (n) => (Number.isInteger(n) && n >= 0 && n < lote.length ? lote[n].i : -1);
  return {
    ok: true,
    achados: lido.achados.map(({ n, nivel }) => ({ i: lote[n].i, nivel })),
    itens: lido.itens.map((x) => ({ ...x, apontado: pos(x.n), usado: pos(x.final) })),
    ms,
  };
}
