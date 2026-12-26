// P48: via oficial do YouTube — erros do Google, teste da chave e leitura (P49), com fetch falso (sem rede).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lerErroYoutube, pedirYoutube, testarChaveYoutube, lerPelaChave, itemDaApi, FICHA_CHAVE, voltaDaCota,
} from '../js/comentarios-oficial.js';

const erro = (motivo, novo = '') => ({ error: { message: 'x', errors: [{ reason: motivo }], details: novo ? [{ reason: novo }] : [] } });
test('P52: a cota recomeça na meia-noite do Pacífico, também nos dias em que o relógio de lá muda', () => {
  const volta = (t) => new Date(voltaDaCota(Date.parse(t))).toISOString();
  assert.equal(volta('2026-12-26T18:00:00Z'), '2026-12-27T08:00:00.000Z'); // inverno: 5:00 em Brasília
  assert.equal(volta('2026-12-27T07:59:59.500Z'), '2026-12-27T08:00:00.000Z');
  assert.equal(volta('2026-12-27T08:00:00Z'), '2026-12-28T08:00:00.000Z');
  assert.equal(volta('2026-07-10T12:00:00Z'), '2026-07-11T07:00:00.000Z'); // verão
  assert.equal(volta('2026-03-08T09:00:00Z'), '2026-03-09T07:00:00.000Z'); // o dia que tem 23 h
  assert.equal(volta('2026-11-01T08:00:00Z'), '2026-11-02T08:00:00.000Z'); // o dia que tem 25 h
});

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

// Vídeo falso: 250 conversas; a c0 tem 7 respostas (a conversa traz 5; o contador diz 8), a c1 tem 2 (vêm todas).
const comentario = (id, texto, dia = 1) => ({
  id, snippet: { textOriginal: texto, authorDisplayName: '@ana', likeCount: 3, publishedAt: `2026-01-0${dia}T00:00:00Z`, authorChannelId: { value: 'A' }, channelId: 'DONO' },
});
const conversas = Array.from({ length: 250 }, (_, i) => ({
  id: `c${i}`, texto: `comentário ${i}`, quantas: i === 0 ? 8 : i === 1 ? 2 : 0,
  // da mais nova à mais antiga, com uma repetida na c0
  respostas: Array.from({ length: i === 0 ? 7 : i === 1 ? 2 : 0 }, (_x, k) => comentario(`c${i}.r${k}`, 'resposta', 9 - k)),
}));

function apiFalsa(pedidos, falha = () => null) {
  return async (url) => {
    const u = new URL(url);
    const p = Object.fromEntries(u.searchParams);
    const recurso = u.pathname.split('/').pop();
    pedidos.push({ recurso, ...p });
    const f = falha?.({ recurso, ...p }, pedidos.length);
    if (f) return f;
    if (recurso === 'videos') return resposta({ items: [{ statistics: { commentCount: '259' } }] });
    if (recurso === 'comments') {
      const r = conversas.find((c) => c.id === p.parentId).respostas;
      return resposta({ items: [...r, r[0]] });
    }
    const de = Number(p.pageToken || 0);
    return resposta({
      nextPageToken: de + 100 < conversas.length ? String(de + 100) : undefined,
      items: conversas.slice(de, de + 100).map((c) => ({
        id: c.id, snippet: { topLevelComment: comentario(c.id, c.texto), totalReplyCount: c.quantas },
        ...(c.respostas.length ? { replies: { comments: c.respostas.slice(0, 5) } } : {}),
      })),
    });
  };
}
const ler = async (falha, op = {}) => {
  const pedidos = [];
  const partes = [];
  const fim = await comFetch(apiFalsa(pedidos, falha), () => lerPelaChave('k', 'v', { espera: 1, aoChegar: (p) => partes.push(p), ...op }));
  return { pedidos, partes, fim, lista: partes.flatMap((p) => p.comentarios) };
};

test('leitura pela chave: tudo, sem repetir, respostas em ordem depois da conversa', async () => {
  const { pedidos, partes, fim, lista } = await ler();
  assert.deepEqual(fim, { estado: 'ok', falhas: 0 });
  assert.equal(lista.length, 259);
  assert.equal(new Set(lista.map((c) => c.id)).size, 259);
  assert.deepEqual(pedidos.map((p) => p.recurso), ['videos', 'commentThreads', 'comments', 'commentThreads', 'commentThreads']);
  assert.deepEqual(partes.map((p) => p.proxima), [`${FICHA_CHAVE}100`, `${FICHA_CHAVE}200`, '']);
  assert.equal(partes[0].total, 259);
  assert.deepEqual(lista.slice(0, 9).map((c) => c.id), ['c0', 'c0.r6', 'c0.r5', 'c0.r4', 'c0.r3', 'c0.r2', 'c0.r1', 'c0.r0', 'c1']);
  assert.deepEqual([lista[0].respostas, lista[0].respostasNoLote, lista[1].paiId], [7, true, 'c0']);
  assert.deepEqual([lista[20].respostas, lista[20].respostasNoLote], [0, false]);
});

test('leitura pela chave: para na cota com a ficha da página que faltou, e continua dela', async () => {
  const cota = () => resposta(erro('quotaExceeded'), 403);
  const a = await ler((p) => (p.pageToken === '200' ? cota() : null));
  assert.deepEqual([a.fim.motivo, a.fim.proxima, a.lista.length], ['cota', `${FICHA_CHAVE}200`, 209]);
  const b = await ler(undefined, { pagina: a.fim.proxima });
  assert.deepEqual([b.lista.length, b.pedidos.length, b.fim.estado], [50, 1, 'ok']);
  // Cota no meio das respostas: a página não sai pela metade
  const c = await ler((p) => (p.recurso === 'comments' ? cota() : null));
  assert.deepEqual([c.lista.length, c.fim.motivo, c.fim.proxima], [0, 'cota', '']);
  // A ficha do app não vai à API
  const d = await ler(undefined, { pagina: 'FICHA-DO-APP' });
  assert.equal(d.pedidos[1].pageToken, undefined);
});

test('leitura pela chave: respostas de uma conversa que falham contam; passageira repete; desativados', async () => {
  const a = await ler((p) => (p.recurso === 'comments' ? resposta(erro('commentNotFound'), 404) : null));
  assert.deepEqual([a.fim, a.lista.length, a.lista[0].respostas], [{ estado: 'ok', falhas: 1 }, 257, 8]);
  const b = await ler((_p, n) => (n === 2 ? resposta(null, 503) : null));
  assert.deepEqual([b.fim.estado, b.lista.length, b.pedidos.length], ['ok', 259, 6]);
  const c = await ler((p) => (p.recurso === 'commentThreads' ? resposta(erro('commentsDisabled'), 403) : null));
  assert.equal(c.fim.estado, 'desativados');
});

test('leitura pela chave cancelada: lança e não entrega mais nada', async () => {
  const ctl = new AbortController();
  const partes = [];
  await assert.rejects(comFetch(apiFalsa([]), () => lerPelaChave('k', 'v', { sinal: ctl.signal, aoChegar: (p) => { partes.push(p); ctl.abort(); } })), { name: 'AbortError' });
  assert.equal(partes.length, 1);
});

test('item da API no formato do app', () => {
  const c = itemDaApi({ ...comentario('x', 'oi'), snippet: { ...comentario('x', 'oi').snippet, channelId: 'A' } }, 'pai');
  assert.deepEqual([c.id, c.paiId, c.autor, c.texto, c.curtidas, c.em, c.dono], ['x', 'pai', '@ana', 'oi', 3, Date.UTC(2026, 0, 1), true]);
  assert.equal(itemDaApi(null).em, 0);
});
