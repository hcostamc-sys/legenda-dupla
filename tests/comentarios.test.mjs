import assert from 'node:assert/strict';
import test from 'node:test';
import { abreviarNumero, tituloComentarios, dataRelativa, textoEstadoComentarios, dataCurta, inicialAutor, corAutor, CORES_AUTOR } from '../js/comentarios.js';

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

test('P22: dataCurta escreve como o YouTube no celular', () => {
  const agora = Date.UTC(2026, 11, 9, 12);
  const antes = (s) => agora - s * 1000;
  assert.equal(dataCurta(0, agora), '');
  assert.equal(dataCurta(antes(30), agora), 'agora');
  assert.equal(dataCurta(antes(5 * 60), agora), 'há 5 min');
  assert.equal(dataCurta(antes(20 * 3600), agora), 'há 20 h');
  assert.equal(dataCurta(antes(86400), agora), 'há 1 dia');
  assert.equal(dataCurta(antes(3 * 86400), agora), 'há 3 dias');
  assert.equal(dataCurta(antes(14 * 86400), agora), 'há 2 sem.');
  assert.equal(dataCurta(antes(31 * 86400), agora), 'há 1 mês');
  assert.equal(dataCurta(antes(95 * 86400), agora), 'há 3 meses');
  assert.equal(dataCurta(antes(400 * 86400), agora), 'há 1 ano');
  assert.equal(dataCurta(antes(800 * 86400), agora), 'há 2 anos');
});

test('P22: inicial e cor do círculo do autor', () => {
  assert.equal(inicialAutor('@thiLam86A'), 'T');
  assert.equal(inicialAutor('@élio'), 'É');
  assert.equal(inicialAutor('@_42x'), '4');
  assert.equal(inicialAutor(''), '?');
  assert.equal(corAutor('@ana'), corAutor('@ana'));
  assert.ok(CORES_AUTOR.includes(corAutor('@qualquer')));
  assert.ok(CORES_AUTOR.includes(corAutor('')));
});
