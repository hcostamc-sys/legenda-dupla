// versao.mjs — grava em sw.js a lista dos arquivos do site, cada um com a sua soma, e sobe o número da versão (P51).
// Rodar antes do commit sempre que mudar um arquivo do site:  node notas-dev/versao.mjs
// Sem mudança, não altera nada. O teste tests/versao.test.mjs avisa quando faltou rodar.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = resolve(fileURLToPath(new URL('..', import.meta.url)));

/** Os arquivos que o app usa. O .wasm e os pacotes têm cache próprio (js/modelos.js); o protótipo fica de fora. */
export function arquivosDoSite(raiz = RAIZ) {
  const js = readdirSync(join(raiz, 'js')).filter((n) => n.endsWith('.js') && n !== 'prototipo.js').sort();
  return [
    'index.html', 'manifest.webmanifest', 'css/app.css', ...js.map((n) => `js/${n}`), 'vendor/ort/ort.wasm.bundle.min.mjs',
    'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  ];
}

/** Soma do conteúdo sem o CR antes do LF: o Windows grava CRLF e o GitHub entrega LF. Mesma conta em sw.js. */
export function soma(bytes) {
  const limpo = Buffer.alloc(bytes.length);
  let n = 0;
  for (let i = 0; i < bytes.length; i++) if (bytes[i] !== 13 || bytes[i + 1] !== 10) limpo[n++] = bytes[i];
  return createHash('sha256').update(limpo.subarray(0, n)).digest('hex').slice(0, 16);
}

/** { numero, lista } escritos num sw.js (lista '' = de antes do P51). */
export function lerSw(texto) {
  const t = texto.replace(/\r\n/g, '\n');
  return { numero: Number(/const CACHE = 'ld-v(\d+)'/.exec(t)?.[1]) || 0, lista: /const ARQUIVOS = \{\n([\s\S]*?)\n\};/.exec(t)?.[1] || '' };
}

export function montarLista(raiz = RAIZ) {
  return arquivosDoSite(raiz).map((a) => `  './${a}': '${soma(readFileSync(join(raiz, a)))}',`).join('\n');
}

function gravar(raiz) {
  const caminho = join(raiz, 'sw.js');
  const atual = readFileSync(caminho, 'utf8');
  // Conta a partir do último commit: rodar várias vezes na mesma mudança sobe um número só.
  let base = atual;
  try {
    if (raiz === RAIZ) base = execFileSync('git', ['show', 'HEAD:sw.js'], { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { /* sem git: conta a partir do arquivo */ }
  const lista = montarLista(raiz);
  const antes = lerSw(base);
  const numero = antes.lista === lista ? antes.numero : antes.numero + 1;
  const novo = atual.replace(/\r\n/g, '\n')
    .replace(/const CACHE = 'ld-v\d+'/, `const CACHE = 'ld-v${numero}'`)
    .replace(/const ARQUIVOS = \{\n[\s\S]*?\n\};/, `const ARQUIVOS = {\n${lista}\n};`);
  writeFileSync(caminho, atual.includes('\r\n') ? novo.replace(/\n/g, '\r\n') : novo);
  console.log(`ld-v${numero}${numero === antes.numero ? ' (nada mudou)' : ''}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) gravar(resolve(process.argv[2] || RAIZ));
