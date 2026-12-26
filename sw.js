// sw.js — guarda no celular a versão inteira do site e responde por ela (P51). Uma versão nova só vale quando todos os
// arquivos dela chegaram: o GitHub entrega cada um por servidores com cópias próprias, e por alguns minutos vinham
// misturados arquivos de duas versões, que juntos não ligam.
// CACHE e ARQUIVOS são gravados por: node notas-dev/versao.mjs (rodar ao mudar qualquer arquivo do site).
const CACHE = 'ld-v88';
const ARQUIVOS = {
  './index.html': '1bdc84739726288d',
  './manifest.webmanifest': 'dd6dfdc1cc207942',
  './css/app.css': 'b0d7e08917a7f439',
  './js/app.js': 'a204c2881258c33a',
  './js/armazenamento.js': '6f2ea53e088bfda5',
  './js/busca.js': 'c7f54d53adfe9302',
  './js/canal.js': 'c7fbd5c719611d0a',
  './js/comentarios-oficial.js': '265e2dea3751a7bd',
  './js/comentarios.js': '2e4edf4de97e62da',
  './js/gestos.js': 'b342ca20d7ab27a3',
  './js/i18n.js': '79547ee74b6669b3',
  './js/idiomas.js': 'a46cae250feb254a',
  './js/legendas.js': '37a231b8b4a5c4fe',
  './js/midia.js': '967ccf0d8bacb7e4',
  './js/modelos.js': 'be0e8aa3c3c8e249',
  './js/player.js': '294fe7edf70e3019',
  './js/pontuador-worker.js': '14a4a48389263e17',
  './js/pontuador.js': '664200cccaa1f9bb',
  './js/qualidade.js': '04a21cf331950ee4',
  './js/tela-cheia.js': '96c5be74d48bf4b7',
  './js/timedtext.js': 'dd43114d79f1a1b7',
  './js/traducao.js': 'cbcaa93cbb9ea77f',
  './js/voz.js': '7ca1c71a591ab0dc',
  './vendor/ort/ort.wasm.bundle.min.mjs': '51bd716817576732',
  './icons/icon-192.png': 'e08efb0da15afc29',
  './icons/icon-512.png': '789ec45f824a7ba3',
  './icons/icon-maskable-512.png': '2d4e471efdeb9e21',
};

/** Soma do conteúdo sem o CR antes do LF: a mesma conta de notas-dev/versao.mjs. */
async function somaDe(corpo) {
  const b = new Uint8Array(corpo);
  const limpo = new Uint8Array(b.length);
  let n = 0;
  for (let i = 0; i < b.length; i++) if (b[i] !== 13 || b[i + 1] !== 10) limpo[n++] = b[i];
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', limpo.subarray(0, n)));
  return Array.from(h, (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

/** Baixa e confere tudo antes de guardar. Um arquivo que falte ou seja de outra versão = nada é trocado. */
async function baixarVersao() {
  const prontos = await Promise.all(Object.entries(ARQUIVOS).map(async ([arquivo, soma]) => {
    const resp = await fetch(`${arquivo}?v=${CACHE}`, { cache: 'reload' });
    if (!resp.ok) throw new Error(`${arquivo}: HTTP ${resp.status}`);
    const corpo = await resp.arrayBuffer();
    if (await somaDe(corpo) !== soma) throw new Error(`${arquivo}: ainda é de outra versão`);
    return [arquivo, () => new Response(corpo.slice(0), { headers: { 'Content-Type': resp.headers.get('Content-Type') || '' } })];
  }));
  const c = await caches.open(CACHE);
  for (const [arquivo, resposta] of prontos) {
    await c.put(arquivo, resposta());
    if (arquivo === './index.html') await c.put('./', resposta());
  }
}

// Falhou: a versão que já estava continua valendo, e a página tenta de novo depois (ligarAtualizacoes em js/app.js).
self.addEventListener('install', (ev) => ev.waitUntil(baixarVersao()));

// A versão nova espera pronta. Quem diz a hora de trocar é a página, com o app parado.
self.addEventListener('message', (ev) => { if (ev.data === 'trocar') self.skipWaiting(); });

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('ld-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Nada do YouTube (youtube.com, ytimg.com, googlevideo.com) nem de outros sites passa por aqui.
  if (url.origin !== self.location.origin) return;
  // O motor da pontuação melhorada (15 MB) fica no cache dos pacotes (js/modelos.js), não aqui.
  if (url.pathname.endsWith('.wasm')) return;
  // Pacote baixado pelo app Android, entregue pelo próprio app (centenas de MB): passa direto.
  if (url.pathname.includes('/__ld_modelo/')) return;
  // Áudio tratado da voz mais clara (app Android, entregue pelo próprio app em pedaços) e qualquer pedido
  // de um pedaço (Range, usado pelo <audio> para pular): passa direto, sem cache.
  if (url.pathname.includes('/__ld_voz/') || req.headers.has('range')) return;
  ev.respondWith((async () => {
    const c = await caches.open(CACHE);
    const guardado = await c.match(url.origin + url.pathname); // sem parâmetros (?text=..., ?mock=1)
    if (guardado) return guardado;
    try {
      return await fetch(req); // fora da lista (o protótipo, por exemplo)
    } catch (e) {
      const inicio = req.mode === 'navigate' && await c.match('./index.html');
      if (inicio) return inicio;
      throw e;
    }
  })());
});
