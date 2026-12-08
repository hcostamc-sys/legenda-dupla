import assert from 'node:assert/strict';
import test from 'node:test';
import { abreviarNumero, tituloComentarios, dataRelativa, textoEstadoComentarios } from '../js/comentarios.js';

test('abreviarNumero segue o jeito do YouTube (corta, não arredonda)', () => {
  assert.equal(abreviarNumero(0), '0');
  assert.equal(abreviarNumero(999), '999');
  assert.equal(abreviarNumero(1000), '1 mil');
  assert.equal(abreviarNumero(1299), '1,2 mil');
  assert.equal(abreviarNumero(2300), '2,3 mil');
  assert.equal(abreviarNumero(9999), '9,9 mil');
  assert.equal(abreviarNumero(15432), '15 mil');
  assert.equal(abreviarNumero(120999), '120 mil');
  assert.equal(abreviarNumero(1234567), '1,2 mi');
  assert.equal(abreviarNumero(25000000), '25 mi');
  assert.equal(abreviarNumero(-1), '');
  assert.equal(abreviarNumero(NaN), '');
});

test('tituloComentarios', () => {
  assert.equal(tituloComentarios(1), '1 comentário');
  assert.equal(tituloComentarios(1234), '1.234 comentários');
  assert.equal(tituloComentarios(-1), 'Comentários');
});

test('dataRelativa', () => {
  const agora = Date.UTC(2026, 11, 8);
  assert.equal(dataRelativa(0, agora), '');
  assert.equal(dataRelativa(agora - 30e3, agora), 'agora');
  assert.equal(dataRelativa(agora - 3600e3, agora), 'há 1 hora');
  assert.equal(dataRelativa(agora - 3 * 86400e3, agora), 'há 3 dias');
  assert.equal(dataRelativa(agora - 40 * 86400e3, agora), 'há 1 mês');
  assert.equal(dataRelativa(agora - 800 * 86400e3, agora), 'há 2 anos');
});

test('textoEstadoComentarios', () => {
  assert.equal(textoEstadoComentarios('desativados'), 'Comentários desativados');
  assert.equal(textoEstadoComentarios('ok'), '');
});
