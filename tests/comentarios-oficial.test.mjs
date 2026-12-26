// P48: via oficial do YouTube — erros do Google, teste da chave e medição, com fetch falso (sem rede).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lerErroYoutube, pedirYoutube, testarChaveYoutube, medirLeituraOficial, compararBusca, palavrasParaMedir, textoMedida,
} from '../js/comentarios-oficial.js';

const erro = (motivo, novo = '') => ({ error: { message: 'x', errors: [{ reason: motivo }], details: novo ? [{ reason: novo }] : [] } });
const resposta = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status });

async function comFetch(falso, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = falso;
  try { return await fn(); } finally { globalThis.fetch = original; }
}

test('erros da API do YouTube viram o motivo certo', () => {
  const m = (...a) => lerErroYoutube(...a).motivo;
  // Resposta de verdade a uma chave falsa (26/12/2026): 400, badRequest + API_KEY_INVALID.
  assert.equal(m(400, erro('badRequest', 'API_KEY_INVALID')), 'chave');
  assert.equal(m(403, erro('accessNotConfigured', 'SERVICE_DISABLED')), 'desligada');
  assert.equal(m(403, erro('forbidden', 'API_KEY_SERVICE_BLOCKED')), 'limite');
  assert.match(lerErroYoutube(403, erro('forbidden', 'API_KEY_HTTP_REFERRER_BLOCKED')).texto, /Restrições do aplicativo/);
  assert.equal(m(403, erro('forbidden', 'API_KEY_ANDROID_APP_BLOCKED')), 'limite');
  assert.equal(m(403, erro('quotaExceeded')), 'cota');
  assert.equal(m(403, erro('rateLimitExceeded')), 'ritmo');
  assert.equal(m(429, null), 'ritmo');
  assert.equal(m(403, erro('commentsDisabled')), 'desativados');
  assert.equal(m(404, erro('videoNotFound')), 'indisponivel');
  assert.equal(m(403, erro('forbidden')), 'chave');
  assert.equal(m(400, erro('invalidPageToken')), 'pedido');
  assert.equal(m(503, null), 'servidor');
  assert.equal(m(0, null), 'rede');
  assert.doesNotMatch(lerErroYoutube('falhou', null).texto, /internet/);
});

test('a chave vai no cabeçalho, nunca no endereço', async () => {
  let visto;
  await comFetch(async (url, op) => { visto = { url, op }; return resposta({ items: [] }); },
    () => pedirYoutube(' CHAVE 1\n', 'comments', { part: 'id' }));
  assert.equal(visto.op.headers['x-goog-api-key'], 'CHAVE1');
  assert.doesNotMatch(visto.url, /CHAVE/);
  assert.equal(visto.op.referrerPolicy, 'no-referrer');
});

test('teste da chave: aceita, recusada, cota, falha passageira', async () => {
  const testar = (...respostas) => {
    let n = 0;
    return comFetch(async () => { const r = respostas[Math.min(n++, respostas.length - 1)]; if (r instanceof Error) throw r; return r(); },
      async () => ({ ...(await testarChaveYoutube('k', undefined, { espera: 1 })), n }));
  };
  assert.deepEqual(await testar(() => resposta({ items: [] })), { ok: true, texto: 'Chave funcionando.', n: 1 });
  assert.equal((await testar(() => resposta(erro('commentsDisabled'), 403))).ok, true);
  const cota = await testar(() => resposta(erro('quotaExceeded'), 403));
  assert.ok(cota.ok && cota.cota);
  const ruim = await testar(() => resposta(erro('badRequest', 'API_KEY_INVALID'), 400));
  assert.deepEqual([ruim.ok, ruim.motivo, ruim.n], [false, 'chave', 1]);
  const volta = await testar(new TypeError('Failed to fetch'), () => resposta({ items: [] }));
  assert.deepEqual([volta.ok, volta.n], [true, 2]);
  assert.equal((await testarChaveYoutube('  ')).motivo, 'vazia');
});

// Vídeo falso: 250 conversas; a conversa 0 tem 7 respostas (a API manda 5), a 1 tem 2 (vêm todas).
const comentario = (id, texto) => ({ id, snippet: { textOriginal: texto } });
const conversas = Array.from({ length: 250 }, (_, i) => {
  const respostas = Array.from({ length: i === 0 ? 7 : i === 1 ? 2 : 0 }, (_, k) => comentario(`c${i}.r${k}`, k === 6 ? 'o Hunter apareceu' : 'resposta'));
  return { id: `c${i}`, respostas, texto: i % 50 === 0 && i ? 'Hunter é bom' : `comentário tanque ${i}` };
});

function apiFalsa(pedidos, { pararEm = Infinity } = {}) {
  return async (url) => {
    const u = new URL(url);
    const p = Object.fromEntries(u.searchParams);
    const recurso = u.pathname.split('/').pop();
    pedidos.push({ recurso, ...p });
    if (pedidos.length > pararEm) return resposta(erro('quotaExceeded'), 403);
    if (recurso === 'videos') return resposta({ items: [{ statistics: { commentCount: '259' } }] });
    if (recurso === 'comments') return resposta({ items: conversas.find((c) => c.id === p.parentId).respostas });
    // searchTerms falso: só olha o comentário principal
    const lista = p.searchTerms ? conversas.filter((c) => c.texto.toLowerCase().includes(p.searchTerms)) : conversas;
    const de = Number(p.pageToken || 0);
    return resposta({
      nextPageToken: de + 100 < lista.length ? String(de + 100) : undefined,
      items: lista.slice(de, de + 100).map((c) => ({
        id: c.id,
        snippet: { topLevelComment: comentario(c.id, c.texto), totalReplyCount: c.respostas.length },
        ...(c.respostas.length ? { replies: { comments: c.respostas.slice(0, 5) } } : {}),
      })),
    });
  };
}

test('medição: lê tudo, busca as respostas que faltam, conta os pedidos e compara', async () => {
  const pedidos = [];
  const guardada = [{ id: 'c0' }, { id: 'c0.r6' }, { id: 'sumiu' }];
  const m = await comFetch(apiFalsa(pedidos), () => medirLeituraOficial('k', { guardada }));
  assert.equal(m.lidos, 259);
  assert.equal(m.total, 259);
  assert.deepEqual([m.pedidos.video, m.pedidos.conversas, m.pedidos.respostas], [1, 3, 1]);
  assert.deepEqual([m.faltamRespostas, m.repetidos, m.parou], [0, 0, '']);
  assert.deepEqual(m.app, { lidos: 3, iguais: 2 });
  const hunter = m.buscas[0];
  assert.deepEqual([hunter.palavra, hunter.youtube, hunter.nossas, hunter.soResposta, hunter.faltaram, hunter.faltaramSoResposta, hunter.aMais],
    ['hunter', 4, 5, 1, 1, 1, 0]);
  assert.equal(pedidos.length, Object.values(m.pedidos).reduce((a, b) => a + b, 0));
  const texto = textoMedida(m);
  assert.match(texto, /259 lidos de 259/);
  assert.match(texto, /Iguais aos do app: 2 de 3/);
  assert.match(texto, /Busca “hunter”: YouTube 4, leitura 5 \(1 só em resposta\)/);
});

test('medição parada pela cota: diz o motivo, mostra o que mediu e não compara a busca', async () => {
  const m = await comFetch(apiFalsa([], { pararEm: 2 }), () => medirLeituraOficial('k', {}));
  assert.equal(m.lidos, 102); // 1ª página: 100 conversas e as 2 respostas da 2ª (as da 1ª estão incompletas: viriam depois)
  assert.equal(m.buscas.length, 0);
  assert.match(textoMedida(m), /Parou antes do fim: cota/);
});

test('comparação e palavras da medição', () => {
  const lista = [{ id: 'a', texto: 'Tanque' }, { id: 'a.1', paiId: 'a', texto: 'tanque' }, { id: 'b', texto: 'nada' }];
  const r = compararBusca(lista, 'tanque', new Set(['b']));
  assert.deepEqual([r.nossas, r.soResposta, r.faltaram, r.aMais], [1, 0, 1, 1]);
  assert.deepEqual(palavrasParaMedir([]), ['hunter']);
});
