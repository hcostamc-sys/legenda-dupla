// P51: a lista de arquivos do sw.js bate com o que está na pasta (senão o celular recusa a versão nova).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { arquivosDoSite, lerSw, montarLista, soma } from '../notas-dev/versao.mjs';

const ler = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');

test('sw.js tem a soma de cada arquivo do site como ele está agora', () => {
  const { numero, lista } = lerSw(ler('sw.js'));
  assert.ok(numero > 87);
  assert.equal(lista, montarLista(), 'Faltou rodar: node notas-dev/versao.mjs');
});

test('todo arquivo que a página carrega está na lista', () => {
  const lista = arquivosDoSite();
  for (const n of lista) assert.ok(existsSync(new URL(`../${n}`, import.meta.url)), n);
  const pedidos = [...ler('index.html').matchAll(/(?:src|href)="\.\/([^"?#]+)"/g)].map((m) => m[1]);
  assert.ok(pedidos.includes('js/app.js'));
  for (const n of lista.filter((x) => x.startsWith('js/'))) {
    pedidos.push(...[...ler(n).matchAll(/from '\.\/([^']+)'/g)].map((m) => `js/${m[1]}`), ...[...ler(n).matchAll(/from '\.\.\/([^']+)'/g)].map((m) => m[1]));
  }
  assert.deepEqual([...new Set(pedidos)].filter((n) => !lista.includes(n)), []);
});

test('a soma não muda com o fim de linha do Windows', () => {
  assert.equal(soma(Buffer.from('a\r\nb\r\n')), soma(Buffer.from('a\nb\n')));
  assert.notEqual(soma(Buffer.from('a\rb')), soma(Buffer.from('ab')));
});
