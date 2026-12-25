import test from 'node:test';
import assert from 'node:assert/strict';
import { lerQualidades, opcaoQueVale, rotuloAutomatico } from '../js/qualidade.js';

const lista = [
  { id: 'hd1080:616', nome: '1080p Premium' }, { id: 'hd1080', nome: '1080p60' }, { id: 'hd720', nome: '720p60' },
  { id: 'medium', nome: '360p' }, { id: 'tiny', nome: '144p' },
];

test('aviso do gancho: fica só o que dá para mostrar', () => {
  const d = { ldQualidade: true, video: 'abc', pedida: 'melhor', atual: '480p',
    lista: [...lista, { id: 'auto', nome: 'Automático' }, { id: 'xx', nome: '99p' }, { id: 'large', nome: '' }, null, 'hd720'] };
  assert.deepEqual(lerQualidades(d), { video: 'abc', pedida: 'melhor', atual: '480p', lista });
  assert.deepEqual(lerQualidades({ ldQualidade: true }), { video: '', pedida: '', atual: '', lista: [] });
  for (const x of [null, 'x', {}, { ldQualidade: 1 }, { ldFaixas: true }]) assert.equal(lerQualidades(x), null);
});

test('opção marcada: a melhor de partida, a escolhida ou a melhor abaixo dela', () => {
  assert.equal(opcaoQueVale(lista, 'melhor'), 'hd1080:616');
  assert.equal(opcaoQueVale(lista, 'auto'), 'auto');
  assert.equal(opcaoQueVale(lista, 'hd1080'), 'hd1080');
  assert.equal(opcaoQueVale(lista, 'large'), 'medium'); // este vídeo não tem 480p
  assert.equal(opcaoQueVale(lista, 'hd2160'), 'hd1080:616');
  assert.equal(opcaoQueVale(lista.slice(0, 3), 'tiny'), 'hd720'); // nada abaixo: a pior que houver
  assert.equal(opcaoQueVale([], 'melhor'), '');
});

test('automático mostra a resolução do momento, sem quadros por segundo nem HDR', () => {
  assert.equal(rotuloAutomatico('auto', '1080p60 HDR'), 'Automático (1080p)');
  assert.equal(rotuloAutomatico('auto', ''), 'Automático');
  assert.equal(rotuloAutomatico('hd720', '720p'), 'Automático');
});
