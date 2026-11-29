// P11: leitor da resposta da IA (sentidos com exemplo) e lerSignificado do Google sem limites (sem rede).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerSentidosIA, lerSignificado, montarPedidoSentidos, sentidosIA } from '../js/traducao.js';

const JSON_OK = JSON.stringify({
  sentidos: [
    { traducao: 'correr', classe: 'verbo', exemplo: 'I run every morning.', exemplo_traducao: 'Eu corro toda manhã.' },
    { traducao: 'administrar, dirigir', classe: 'verbo', exemplo: 'She runs a small shop.', exemplo_traducao: 'Ela administra uma lojinha.' },
    { traducao: 'corrida', classe: 'substantivo', exemplo: 'Let\'s go for a run.', exemplo_traducao: 'Vamos dar uma corrida.' },
  ],
  nesta_fala: 2,
});

test('resposta válida: sentidos na ordem recebida e o desta fala', () => {
  const r = lerSentidosIA(JSON_OK);
  assert.equal(r.sentidos.length, 3);
  assert.equal(r.sentidos[0].traducao, 'correr');
  assert.equal(r.sentidos[1].exemplo, 'She runs a small shop.');
  assert.equal(r.sentidos[1].exemploTrad, 'Ela administra uma lojinha.');
  assert.equal(r.atual, 1);
});

test('resposta com cerca ```json e texto em volta', () => {
  const r = lerSentidosIA('Aqui está:\n```json\n' + JSON_OK + '\n```');
  assert.equal(r.sentidos.length, 3);
});

test('JSON quebrado, lista vazia ou sem tradução = null', () => {
  assert.equal(lerSentidosIA('{"sentidos": [ {"traducao": "x"'), null);
  assert.equal(lerSentidosIA('{"sentidos": [], "nesta_fala": 0}'), null);
  assert.equal(lerSentidosIA('{"sentidos": [{"traducao": "  "}]}'), null);
  assert.equal(lerSentidosIA(''), null);
  assert.equal(lerSentidosIA(null), null);
});

test('nesta_fala fora da lista, 0 ou com item descartado = sem destaque', () => {
  const d = JSON.parse(JSON_OK);
  assert.equal(lerSentidosIA(JSON.stringify({ ...d, nesta_fala: 0 })).atual, -1);
  assert.equal(lerSentidosIA(JSON.stringify({ ...d, nesta_fala: 9 })).atual, -1);
  assert.equal(lerSentidosIA(JSON.stringify({ ...d, nesta_fala: '2' })).atual, 1);
  const comVazio = { sentidos: [{ traducao: '' }, ...d.sentidos], nesta_fala: 2 };
  const r = lerSentidosIA(JSON.stringify(comVazio));
  assert.equal(r.sentidos.length, 3);
  assert.equal(r.atual, -1);
});

test('pedido leva o texto, a fala e os idiomas', () => {
  const p = montarPedidoSentidos('give up', 'Never give up on your dreams.', 'en', 'pt');
  assert.match(p, /EXPRESSION: give up/);
  assert.match(p, /SENTENCE: Never give up on your dreams\./);
  assert.match(p, /SOURCE language: en/);
  assert.match(p, /TARGET language: pt/);
  assert.match(montarPedidoSentidos('x', '', 'auto', 'pt'), /detect/);
});

test('lerSignificado: todas as classes e todos os termos, ordenados pela nota do Google', () => {
  const termos = ['t1', 't2', 't3', 't4', 't5', 't6', 't7'];
  const d = {
    sentences: [{ trans: 'correr' }], src: 'en',
    dict: [
      { pos: 'verbo', terms: termos, entry: termos.map((w, i) => ({ word: w, score: i === 6 ? 0.9 : 0.1 / (i + 1) })) },
      { pos: 'substantivo', terms: ['corrida'] },
      { pos: 'adjetivo', terms: ['a'] },
      { pos: 'advérbio', terms: ['b', 'c'] },
      { pos: 'vazio', terms: [] },
    ],
  };
  const r = lerSignificado(d);
  assert.equal(r.sentidos.length, 4);
  assert.equal(r.sentidos[0].termos.length, 7);
  assert.deepEqual(r.sentidos[0].termos.slice(0, 3), ['t7', 't1', 't2']);
  assert.deepEqual(r.sentidos[3].termos, ['b', 'c']);
  assert.equal(r.origem, 'en');
});

test('sentidosIA: guarda em memória; formato recusado (400) cai no pedido simples', async () => {
  const fetchOriginal = globalThis.fetch;
  const corpos = [];
  const resposta = { steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON_OK }] }] };
  globalThis.fetch = async (url, op) => {
    const corpo = JSON.parse(op.body);
    corpos.push(corpo);
    if (corpo.response_format) return { ok: false, status: 400, json: async () => ({ error: { message: 'Invalid JSON payload received. Unknown name "response_format"' } }) };
    return { ok: true, status: 200, json: async () => resposta };
  };
  try {
    const r = await sentidosIA('k', 'run', 'They run the company.', 'en', 'pt');
    assert.equal(r.ok, true);
    assert.equal(r.atual, 1);
    assert.equal(corpos.length, 2);
    assert.equal(corpos[1].store, false);
    assert.ok(corpos[1].system_instruction);
    const de2 = await sentidosIA('k', 'Run', 'They run the company.', 'en', 'pt');
    assert.equal(de2, r);
    assert.equal(corpos.length, 2, 'tocar de novo não faz pedido');
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
    assert.equal((await sentidosIA('k', 'set', 'Set it.', 'en', 'pt')).motivo, 'rede');
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'não sei' }] }] }) });
    assert.equal((await sentidosIA('k', 'get', 'Get it.', 'en', 'pt')).motivo, 'resposta');
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});
