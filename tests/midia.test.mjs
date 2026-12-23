// P29: avisos da página para a notificação de mídia e comandos que voltam dela.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mudouMidia, posicaoMostrada, lerComandoMidia, destinoMidia } from '../js/midia.js';

const base = { estado: 'tocando', titulo: 'Vídeo', canal: 'Canal', id: 'abcdefghijk', pos: 100, dur: 600, vel: 1 };
const ultimo = { ...base, em: 1000 };

test('P29: a posição mostrada anda com a velocidade e para na pausa e no fim', () => {
  assert.equal(posicaoMostrada(ultimo, 11000), 110);
  assert.equal(posicaoMostrada({ ...ultimo, vel: 2 }, 11000), 120);
  assert.equal(posicaoMostrada({ ...ultimo, vel: 0 }, 11000), 100); // carregando ou anúncio
  assert.equal(posicaoMostrada({ ...ultimo, estado: 'pausado' }, 11000), 100);
  assert.equal(posicaoMostrada({ ...ultimo, pos: 595 }, 11000), 600);
});

test('P29: tocando normalmente não avisa de novo; pulo, pausa, título, velocidade e duração avisam', () => {
  assert.equal(mudouMidia(null, base, 0), true);
  assert.equal(mudouMidia(ultimo, { ...base, pos: 110.4 }, 11000), false);
  assert.equal(mudouMidia(ultimo, { ...base, pos: 120 }, 11000), true); // avançou 10 s
  assert.equal(mudouMidia(ultimo, { ...base, pos: 100 }, 11000), true); // travou carregando
  assert.equal(mudouMidia(ultimo, { ...base, estado: 'pausado', pos: 110 }, 11000), true);
  assert.equal(mudouMidia(ultimo, { ...base, titulo: 'Outro', pos: 110 }, 11000), true);
  assert.equal(mudouMidia(ultimo, { ...base, canal: '', pos: 110 }, 11000), true);
  assert.equal(mudouMidia(ultimo, { ...base, vel: 0.95, pos: 110 }, 11000), true);
  assert.equal(mudouMidia(ultimo, { ...base, dur: 0, pos: 110 }, 11000), true);
  assert.equal(mudouMidia(ultimo, { ...base, dur: 600.4, pos: 110 }, 11000), false);
});

test('P29: pausado, só o pulo avisa', () => {
  const p = { ...ultimo, estado: 'pausado' };
  assert.equal(mudouMidia(p, { ...base, estado: 'pausado' }, 60000), false);
  assert.equal(mudouMidia(p, { ...base, estado: 'pausado', pos: 90 }, 60000), true);
});

test('P29: app antigo (37 e 38) só recebe a mudança de estado e de título', () => {
  assert.equal(mudouMidia(ultimo, { ...base, pos: 300, vel: 2, canal: 'x' }, 11000, false), false);
  assert.equal(mudouMidia(ultimo, { ...base, estado: 'pausado' }, 11000, false), true);
  assert.equal(mudouMidia(ultimo, { ...base, titulo: 'Outro' }, 11000, false), true);
});

test('P29: comandos da notificação e do fone', () => {
  assert.deepEqual(lerComandoMidia('tocar'), { acao: 'tocar', valor: 0 });
  assert.deepEqual(lerComandoMidia('pausar'), { acao: 'pausar', valor: 0 });
  assert.deepEqual(lerComandoMidia('ir:123.4'), { acao: 'ir', valor: 123.4 });
  assert.deepEqual(lerComandoMidia('pular:-10'), { acao: 'pular', valor: -10 });
  for (const ruim of ['', null, 'ir', 'ir:', 'ir:abc', 'fechar', 'pular']) assert.equal(lerComandoMidia(ruim), null);
});

test('P29: o destino fica dentro do vídeo', () => {
  assert.equal(destinoMidia({ acao: 'pular', valor: -10 }, 4, 600), 0);
  assert.equal(destinoMidia({ acao: 'pular', valor: 10 }, 50, 600), 60);
  assert.equal(destinoMidia({ acao: 'pular', valor: 10 }, 595, 600), 599);
  assert.equal(destinoMidia({ acao: 'ir', valor: 600 }, 0, 600), 599);
  assert.equal(destinoMidia({ acao: 'ir', valor: 300 }, 0, 0), 300); // duração ainda desconhecida
});
