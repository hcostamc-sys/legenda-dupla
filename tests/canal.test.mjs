import test from 'node:test';
import assert from 'node:assert/strict';
import { linkCompartilhar, lerCanal, lerCurtida, textoErroCanal } from '../js/canal.js';

test('P31: link de compartilhar com o segundo atual, inteiro', () => {
  assert.equal(linkCompartilhar('arj7oStGLkU', 83.9), 'https://youtu.be/arj7oStGLkU?t=83');
  assert.equal(linkCompartilhar('arj7oStGLkU', 0.7), 'https://youtu.be/arj7oStGLkU');
  assert.equal(linkCompartilhar('arj7oStGLkU'), 'https://youtu.be/arj7oStGLkU');
  assert.equal(linkCompartilhar('arj7oStGLkU', NaN), 'https://youtu.be/arj7oStGLkU');
  assert.equal(linkCompartilhar('arj7oStGLkU', -3), 'https://youtu.be/arj7oStGLkU');
  assert.equal(linkCompartilhar('', 10), '');
});

test('P31: resposta do canal: só a deste vídeo, só endereços https, inscrito com três valores', () => {
  const base = {
    video: 'v1', estado: 'ok', nome: 'TED', foto: 'https://yt3.ggpht.com/x', url: 'https://www.youtube.com/channel/UCx',
    id: 'UCx', inscritos: 10, inscrito: false, conta: 'sim', detalhe: '',
  };
  assert.deepEqual(lerCanal(JSON.stringify(base), 'v1'), {
    estado: 'ok', nome: 'TED', foto: base.foto, url: base.url, id: 'UCx', inscrito: false, curtida: null, conta: 'sim', recusa: false,
  });
  assert.equal(lerCanal(JSON.stringify(base), 'v2'), null);
  assert.equal(lerCanal(JSON.stringify(base), ''), null);
  assert.equal(lerCanal('isto não é json', 'v1'), null);
  assert.equal(lerCanal('null', 'v1'), null);
  assert.equal(lerCanal({ ...base, inscrito: null }, 'v1').inscrito, null);
  assert.equal(lerCanal({ ...base, inscrito: 'true' }, 'v1').inscrito, null);
  assert.equal(lerCanal({ ...base, foto: 'javascript:alert(1)' }, 'v1').foto, '');
  assert.equal(lerCanal({ ...base, url: '' }, 'v1').url, '');
  // P52: recusa do YouTube só com o 403/429 do pedido que valia
  const recusa = (o) => lerCanal({ ...base, ...o }, 'v1').recusa;
  assert.equal(recusa({ estado: 'erro', detalhe: 'HTTP 403: <html><head><title>Sorry...</title>' }), true);
  assert.equal(recusa({ estado: 'erro', detalhe: 'HTTP 429 (o YouTube pediu verificação)' }), true);
  assert.equal(recusa({ estado: 'ok', detalhe: 'com a conta: HTTP 403: x' }), false);
  assert.equal(recusa({ estado: 'erro', detalhe: 'HTTP 500' }), false);
  assert.equal(recusa({ estado: 'semInternet', detalhe: 'UnknownHostException' }), false);
  assert.equal(lerCanal({ video: 'v1' }, 'v1').estado, 'erro');
});

test('P31: avisos: conta vencida não manda tocar em Entrar; "sem internet" só quando é mesmo', () => {
  assert.match(textoErroCanal('semConta'), /botão Entrar/);
  assert.match(textoErroCanal('semContaCurtir'), /Para curtir.*botão Entrar/);
  assert.doesNotMatch(textoErroCanal('recusado'), /Entrar/);
  assert.match(textoErroCanal('appAntigo'), /Atualize o app/);
  assert.match(textoErroCanal('semInternet'), /Sem internet/);
  assert.match(textoErroCanal('erro', false), /Sem internet/);
  assert.doesNotMatch(textoErroCanal('erro', true), /internet/);
});

test('P34: curtida do vídeo: curti, não curti, nenhuma ou não se sabe', () => {
  for (const v of ['curti', 'naoCurti', '']) {
    assert.equal(lerCurtida(v), v);
    assert.equal(lerCanal({ video: 'v1', estado: 'ok', curtida: v }, 'v1').curtida, v);
  }
  for (const v of [null, undefined, true, 'LIKE']) assert.equal(lerCurtida(v), null);
  assert.equal(lerCanal({ video: 'v1', estado: 'ok' }, 'v1').curtida, null); // app 40: não manda o campo
});
