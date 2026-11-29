// P06: leitura dos erros e das respostas do Gemini (sem rede).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerErroGemini, textoDaInteracao, limparChave, testarChaveGemini, MODELO_GEMINI } from '../js/traducao.js';

test('erros do Gemini viram motivos em português', () => {
  assert.equal(lerErroGemini(0, null).motivo, 'rede');
  assert.match(lerErroGemini(0, null).texto, /Sem internet/);
  assert.equal(lerErroGemini('falhou', null).motivo, 'rede');
  assert.doesNotMatch(lerErroGemini('falhou', null).texto, /internet/);
  assert.equal(lerErroGemini('demora', null).motivo, 'demora');
  assert.equal(lerErroGemini(401, { error: { message: 'The API key is missing, invalid, or expired.' } }).motivo, 'chave');
  assert.equal(lerErroGemini(400, { error: { message: 'API key not valid. Please pass a valid API key.' } }).motivo, 'chave');
  assert.equal(lerErroGemini(400, null).motivo, 'chave');
  assert.equal(lerErroGemini(400, { error: { message: 'Invalid value at generation_config' } }).motivo, 'pedido');
  assert.equal(lerErroGemini(403, { error: { message: 'PERMISSION_DENIED' } }).motivo, 'chave');
  assert.equal(lerErroGemini(429, { error: { message: 'quota' } }).motivo, 'cota');
  assert.equal(lerErroGemini(503, null).motivo, 'servidor');
  assert.match(lerErroGemini(401, null).texto, /Chave errada/);
  assert.match(lerErroGemini(429, null).texto, /cota/);
});

test('texto da resposta do /interactions', () => {
  const d = { status: 'completed', steps: [
    { type: 'thought', content: [{ type: 'text', text: 'pensando' }] },
    { type: 'model_output', content: [{ type: 'text', text: 'o' }, { type: 'image' }, { type: 'text', text: 'k' }] },
  ] };
  assert.equal(textoDaInteracao(d), 'ok');
  assert.equal(textoDaInteracao(null), '');
  assert.equal(textoDaInteracao({ steps: 'x' }), '');
});

test('chave colada com espaços e quebras de linha', () => {
  assert.equal(limparChave('  AIza abc\n123 '), 'AIzaabc123');
  assert.equal(limparChave(null), '');
});

test('teste da chave: vazia não faz pedido; 429 conta como chave aceita; 401 = chave errada', async () => {
  const fetchOriginal = globalThis.fetch;
  const pedidos = [];
  const responder = (status, corpo) => {
    globalThis.fetch = async (url, op) => {
      pedidos.push({ url, op });
      return { ok: status >= 200 && status < 300, status, json: async () => corpo };
    };
  };
  try {
    assert.equal((await testarChaveGemini('   ')).motivo, 'vazia');
    assert.equal(pedidos.length, 0);
    responder(200, { steps: [{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }] });
    assert.equal((await testarChaveGemini('chave-secreta-1')).ok, true);
    const p = pedidos.at(-1);
    assert.ok(!p.url.includes('chave-secreta-1'), 'a chave não vai no endereço');
    assert.equal(p.op.headers['x-goog-api-key'], 'chave-secreta-1');
    assert.equal(JSON.parse(p.op.body).model, MODELO_GEMINI);
    responder(429, { error: { message: 'quota' } });
    const c = await testarChaveGemini('x');
    assert.equal(c.ok, true);
    assert.equal(c.cota, true);
    responder(401, { error: { message: 'invalid' } });
    assert.equal((await testarChaveGemini('x')).motivo, 'chave');
    // Falha passageira: tenta 2 vezes; com o celular dizendo que há internet, não fala em "sem internet".
    let n = 0;
    globalThis.fetch = async () => { n++; throw new TypeError('Failed to fetch'); };
    const f = await testarChaveGemini('x', undefined, { espera: 0 });
    assert.equal(f.motivo, 'rede');
    assert.equal(n, 2);
    assert.doesNotMatch(f.texto, /Sem internet/);
    assert.equal(f.detalhe, 'TypeError');
    // 1ª falha e 2ª funciona (o caso do teste da v0.27).
    n = 0;
    globalThis.fetch = async (url, op) => {
      if (n++ === 0) throw new TypeError('Failed to fetch');
      return { ok: true, status: 200, json: async () => ({ steps: [] }) };
    };
    assert.equal((await testarChaveGemini('x', undefined, { espera: 0 })).ok, true);
    // Chave errada não repete.
    n = 0;
    globalThis.fetch = async () => { n++; return { ok: false, status: 400, json: async () => ({ error: { message: 'API key not valid' } }) }; };
    await testarChaveGemini('x', undefined, { espera: 0 });
    assert.equal(n, 1);
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});
