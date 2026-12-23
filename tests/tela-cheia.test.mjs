import test from 'node:test';
import assert from 'node:assert/strict';
import { larguraDoQuadro, lerFormato, sobraDoVideo } from '../js/tela-cheia.js';

const cx = (l, a) => ({ l, a });

test('em pé: a sobra segue a faixa preta de cada formato', () => {
  const q = cx(360, 202.5);
  assert.deepEqual(sobraDoVideo(q, q, 16 / 9), { x: 0, y: 0 });
  assert.deepEqual(sobraDoVideo(q, q, 2), { x: 0, y: 11.3 }); // vídeo do print: 1920×960
  assert.deepEqual(sobraDoVideo(q, q, 4 / 3), { x: 45, y: 0 });
  assert.deepEqual(sobraDoVideo(q, q, 9 / 16), { x: 123, y: 0 });
});

test('quadro com a altura mínima de 200 px, um pouco mais alto que 16:9', () => {
  const q = cx(354, 200);
  assert.deepEqual(sobraDoVideo(q, q, 2), { x: 0, y: 11.5 });
  assert.deepEqual(sobraDoVideo(q, q, 0), { x: 0, y: 0.4 });
});

test('tela cheia: soma a faixa entre o quadro e a tela', () => {
  const tela = cx(758, 354);
  const quadro = cx(629.3, 354);
  assert.deepEqual(sobraDoVideo(tela, quadro, 16 / 9), { x: 64.4, y: 0 });
  assert.deepEqual(sobraDoVideo(tela, quadro, 2), { x: 64.4, y: 19.7 });
  assert.deepEqual(sobraDoVideo(tela, quadro, 4 / 3), { x: 143, y: 0 });
});

test('tela cheia: o quadro cresce até a imagem cobrir a tela', () => {
  const cobre = (tela, f) => {
    const l = larguraDoQuadro(tela, f);
    const s = sobraDoVideo(tela, cx(l, (l * 9) / 16), f);
    assert.deepEqual(s, { x: 0, y: 0 }, `${tela.l}x${tela.a} ${f}`);
    return l;
  };
  const celular = cx(827, 386); // o do print: 2316×1080
  assert.equal(cobre(celular, 16 / 9), 827);
  assert.equal(cobre(celular, 0), 827);
  assert.equal(cobre(celular, 2), 827);
  assert.ok(cobre(celular, 2.39) > 900); // cinema: corta dos lados
  cobre(cx(840, 360), 16 / 9); // celular 21:9
  assert.equal(cobre(cx(1920, 1080), 16 / 9), 1920);
});

test('tela cheia: imagem inteira no anúncio e quando o corte seria grande', () => {
  const celular = cx(827, 386);
  assert.equal(larguraDoQuadro(celular, 0, true), 686.3);
  assert.equal(larguraDoQuadro(celular, 4 / 3), 686.3);
  assert.equal(larguraDoQuadro(celular, 9 / 16), 686.3);
  assert.equal(larguraDoQuadro(cx(0, 0), 2), null);
});

test('área escondida não muda nada; formato desconhecido vale 16:9', () => {
  assert.equal(sobraDoVideo(cx(0, 0), cx(0, 0), 2), null);
  assert.deepEqual(sobraDoVideo(cx(360, 202.5), cx(360, 202.5), 0), { x: 0, y: 0 });
});

test('formato do app: só número possível', () => {
  assert.equal(lerFormato(2), 2);
  for (const v of [0, -1, NaN, Infinity, 50, '2', null, undefined]) assert.equal(lerFormato(v), 0);
});
