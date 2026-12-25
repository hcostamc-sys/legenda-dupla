// youtube.js — roda no YouTube que é a tela inicial do app (m.youtube.com), antes do código dele.
// 1) Shorts (P37; até a versão 42 do app eles ficavam escondidos): aparecem na página inicial, na busca, nos canais
//    e no histórico, e abrem aqui mesmo, no YouTube, sem legenda do app (ver "tela de Shorts"). Só o botão
//    "Shorts" da barra de baixo segue escondido (pedido do Heric).
// 2) Troca de abas da barra de baixo (Início, Inscrições, Você), versão 17: igual ao app oficial do YouTube,
//    medida quadro a quadro numa gravação de tela dele (120 quadros/s, Galaxy S23 Ultra, 23/11/2026):
//    - a aba antiga some de uma vez (não se mexe);
//    - a página NOVA (barra de cima + conteúdo; a barra de abas fica parada) aparece 41 dp abaixo, a 89%,
//      e SOBE até o lugar em 0,375 s na curva "fast out slow in" (0.4, 0, 0.2, 1), clareando junto até 100%.
//    O erro da versão 16 (gravação do app de 23/11/2026): ela animava já no toque, mas o m.youtube.com só
//    troca a página uns 80 a 200 ms depois. Então a página ANTIGA é que descia e subia (com um quadro preto
//    no começo, da opacidade 0), e a nova entrava com a animação já pela metade.
//    Agora o toque só "arma" a troca; a animação começa no instante em que a página antiga sai da tela (o
//    observador de mudanças roda antes de a tela ser desenhada), então o 1º quadro da página nova já é o
//    1º quadro da subida. Até lá a página antiga fica parada, sem piscar. Tocar na aba aberta não anima.
//    Versão 18: a página nova só sobe completa, sem nada surgindo no meio (ver prepararAba).
//    Versão 19: sobe tudo o que está na tela menos a barra de abas, inclusive a fileira de chips da aba
//    Início, que pulava fora de sincronia (ver calcularPecas).
//    Outras páginas (Histórico, busca, canal) continuam sem animação.
// 3) Toque num vídeo: avisa o app (LDYoutube) antes de o YouTube abrir a página do vídeo. A lista fica
//    exatamente como estava (sem ir e voltar, sem recarregar). Sem LDYoutube, o YouTube segue normal e o
//    app pega a troca de endereço.
// 4) Compartilhar (P40): no lugar da lista de texto do site, a janela do app, igual à do app oficial.
// 5) Menu dos 3 pontinhos (P41): na busca, nos canais e em outras listas o site não manda o Compartilhar; o app põe.
// 6) Folhas de baixo (P42): o menu dos 3 pontinhos, as playlists e a qualidade sobem ao abrir e descem ao fechar.
// Os nomes dos elementos são do site do YouTube e podem mudar: aí o botão volta a aparecer, mas nada quebra
// (o conteúdo nunca fica escondido).
(function () {
  if (window.__ldYoutube) return;
  window.__ldYoutube = true;

  // Página que sobe na troca de aba: a barra de cima e o conteúdo (a barra de abas de baixo fica parada).
  var PAGINA = 'ytm-mobile-topbar-renderer, ytm-browse, ytm-search';
  var ABA_MS = 375;
  // Folhas (P42): o mesmo movimento da janela de compartilhar do app (JanelaCompartilhar.mover)
  var FOLHA_SOBE_MS = 250;
  var FOLHA_DESCE_MS = 200;
  var FOLHA_CURVA = 'cubic-bezier(0.05, 0, 0, 1)';
  var FOLHA_FORA = 'translate3d(0, calc(100% + 24px), 0)'; // 24 px = margem de baixo da folha do site

  var CSS = [
    // botão Shorts da barra de baixo
    'ytm-pivot-bar-item-renderer:has(.pivot-shorts) { display: none !important; }',
    'ytm-pivot-bar-item-renderer:has(a[href^="/shorts"]) { display: none !important; }',
    // tela de Shorts (P37): ver a seção "tela de Shorts"
    '.ld-fora { display: none !important; }',
    'html.ld-shorts .ytp-unmute { display: none !important; }', // o botão de som de cima faz esse papel
    'html.ld-shorts dialog:has(yt-enforcement-message-view-model a[href^="intent:"]),' +
      ' html.ld-shorts dialog:has(yt-enforcement-message-view-model a[href^="intent:"])::backdrop { opacity: 0 !important; }',
    // à esquerda da lupa, que fica à esquerda dos 3 pontinhos (48 px cada, nas duas barras do YouTube)
    '#ld-som { position: fixed; top: 0; right: 96px; width: 48px; height: 48px; z-index: 4; padding: 12px; margin: 0;' +
      ' border: 0; background: none; color: #fff; -webkit-tap-highlight-color: transparent; }',
    '#ld-som svg { display: block; }',
    '#ld-som:active { opacity: .6; }',
    'html:is(.ld-shorts-busca, .ld-oculta) #ld-som { display: none; }',
    'html.ld-shorts-painel #ld-som { opacity: .5; pointer-events: none; }', // escurece junto com a barra de cima
    '.ld-salvar svg { display: block; width: 24px; height: 24px; }',
    // Salvar: o menu do YouTube abre e troca pela folha das playlists sem aparecer
    'html.ld-salvando bottom-sheet-container { opacity: 0 !important; }',
    'html.ld-oculta :is(yt-top-bar-view-model, ytm-mobile-topbar-renderer, .reel-player-overlay-top-bar,' +
      ' .ytReelPlayerOverlayViewModelHost, yt-reel-metapanel-view-model, reel-action-bar-view-model)' +
      ' { opacity: 0 !important; pointer-events: none !important; }',
    // menu dos 3 pontinhos: a ordem é a do app oficial
    '.ld-menu { display: flex !important; flex-direction: column; }',
    '.ld-item { display: flex; align-items: center; box-sizing: border-box; min-height: 48px; padding: 0 16px 0 22px;' +
      ' font: 400 16px/22px Roboto, Arial, sans-serif; -webkit-tap-highlight-color: transparent; cursor: pointer; }',
    '.ld-item:active { background: rgba(128, 128, 128, .2); }',
    '.ld-item > svg, .ld-marca { flex: none; width: 24px; height: 24px; margin-right: 18px; }',
    '.ld-item-nome { flex: 1; min-width: 0; }',
    '.ld-item-valor { flex: none; display: flex; align-items: center; margin-left: 12px; font-size: 14px; opacity: .7; }',
    '.ld-item-valor svg { width: 20px; height: 20px; margin: 0 -4px 0 4px; }',
    '.ld-chave { flex: none; width: 36px; height: 20px; border-radius: 10px; background: rgba(144, 144, 144, .6);' +
      ' position: relative; transition: background .15s; }',
    '.ld-chave > span { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;' +
      ' background: #fff; transition: transform .15s; }',
    '[aria-checked="true"] > .ld-chave { background: #3ea6ff; }',
    '[aria-checked="true"] > .ld-chave > span { transform: translateX(16px); }',
    '#ld-folha { position: fixed; inset: 0; z-index: 20001; background: rgba(0, 0, 0, .5); display: flex; align-items: flex-end; }',
    '.ld-folha-caixa { box-sizing: border-box; width: calc(100% - 16px); max-height: 80%; margin: 0 8px 8px; padding: 0 0 8px;' +
      ' border-radius: 12px; overflow-y: auto; overscroll-behavior: contain; }',
    '.ld-folha-pega { width: 40px; height: 4px; border-radius: 2px; margin: 8px auto; background: currentColor; opacity: .25; }',
    '.ld-folha-titulo { padding: 6px 16px 10px; font: 500 16px/22px Roboto, Arial, sans-serif; }',
    // troca de aba (ver o item 2 no topo): sobe 41 dp em 0,375 s (0.4, 0, 0.2, 1) e a opacidade vai de 0,89
    // a 1 na mesma curva (na gravação, a opacidade acompanha a subida). Começa em 0,89, nunca em 0: se o
    // celular atrasar o 1º quadro, aparece a página nova parada embaixo, e não uma tela preta.
    '@keyframes ld-aba-sobe { from { transform: translate3d(0, 41px, 0); opacity: 0.89; }' +
      ' to { transform: translate3d(0, 0, 0); opacity: 1; } }',
    // As partes que sobem levam o atributo ld-aba-peca (versão 19, ver calcularPecas): tudo o que está na
    // tela menos a barra de abas, inclusive a fileira de chips da aba Início e os elementos fixos.
    'html.ld-aba [ld-aba-peca] { animation: ld-aba-sobe ' + ABA_MS + 'ms cubic-bezier(0.4, 0, 0.2, 1) both' +
      ' !important; will-change: transform, opacity; }',
    // espera da página nova completa (versão 18): parada no ponto de partida, invisível (0,01 e não 0, para o
    // navegador já desenhar as imagens; numa camada com opacidade 0 ele não desenha nada)
    'html.ld-aba-espera [ld-aba-peca] { transform: translate3d(0, 41px, 0) !important;' +
      ' opacity: 0.01 !important; will-change: transform, opacity; }',
    // transições do próprio YouTube (barra que entra deslizando, por exemplo): desligadas durante a troca,
    // para nada andar num tempo diferente da página; o que mudou já aparece no estado final
    'html:is(.ld-aba, .ld-aba-espera) [ld-aba-peca], html:is(.ld-aba, .ld-aba-espera) [ld-aba-peca] *' +
      ' { transition: none !important; }',
    '@media (prefers-reduced-motion: reduce) { html.ld-aba [ld-aba-peca] { animation: none !important; } }',
    // folhas de baixo (P42): ver a seção "animação das folhas"
    '@keyframes ld-folha-sobe { from { transform: ' + FOLHA_FORA + '; } }',
    '@keyframes ld-folha-desce { to { transform: ' + FOLHA_FORA + '; } }',
    '@keyframes ld-fundo-entra { from { opacity: 0; } }',
    '@keyframes ld-fundo-sai { to { opacity: 0; } }',
    '@keyframes ld-cor-entra { from { background-color: transparent; } }',
    '@keyframes ld-cor-sai { to { background-color: transparent; } }',
    'bottom-sheet-container .ytSpecBottomSheetLayoutContainer, .ld-folha-caixa' +
      ' { animation: ld-folha-sobe ' + FOLHA_SOBE_MS + 'ms ' + FOLHA_CURVA + '; }',
    'bottom-sheet-container .ytWebScrimHost { animation: ld-fundo-entra ' + FOLHA_SOBE_MS + 'ms ' + FOLHA_CURVA + '; }',
    '#ld-folha { animation: ld-cor-entra ' + FOLHA_SOBE_MS + 'ms ' + FOLHA_CURVA + '; }',
    // Salvar dos Shorts: a folha só conta como aberta (e sobe) quando deixa de estar escondida
    'html.ld-salvando bottom-sheet-container * { animation: none !important; }',
    // arrastada para baixo, é o site que leva a folha para fora (0,2 s): o fundo clareia junto
    '.ytWebScrimHost:has(+ bottom-sheet-layout > .ytSpecBottomSheetLayoutContainer[style*="translateY"])' +
      ' { opacity: 0; transition: opacity .2s; }',
    // a cópia que desce: por cima das barras do site e por baixo da próxima folha; os toques já são da lista
    '.ld-saindo { pointer-events: none !important; }',
    '.ld-copia { position: fixed; z-index: 4; }',
    '.ld-saindo .ytSpecBottomSheetLayoutContainer, .ld-saindo .ld-folha-caixa' +
      ' { animation: ld-folha-desce ' + FOLHA_DESCE_MS + 'ms ' + FOLHA_CURVA + ' both; }',
    '.ld-saindo .ytWebScrimHost { animation: ld-fundo-sai ' + FOLHA_DESCE_MS + 'ms ' + FOLHA_CURVA + ' both; }',
    '#ld-folha.ld-saindo { animation: ld-cor-sai ' + FOLHA_DESCE_MS + 'ms ' + FOLHA_CURVA + ' both; }',
    '@media (prefers-reduced-motion: reduce) { bottom-sheet-container :is(.ytSpecBottomSheetLayoutContainer, .ytWebScrimHost),' +
      ' #ld-folha, .ld-folha-caixa { animation: none !important; } }',
  ].join('\n');

  function por() {
    if (document.getElementById('ld-estilo')) return true;
    var alvo = document.head || document.documentElement;
    if (!alvo) return false;
    var st = document.createElement('style');
    st.id = 'ld-estilo';
    st.textContent = CSS;
    alvo.appendChild(st);
    return true;
  }

  if (!por()) document.addEventListener('DOMContentLoaded', por);
  // O site troca de página sem recarregar e pode refazer o <head>: confere de vez em quando.
  setInterval(por, 2000);

  // ------------------------------------------------------------------ toque num vídeo
  function enderecoDeVideo(href) {
    var u;
    try { u = new URL(href, location.href); } catch (e) { return ''; }
    var host = u.hostname;
    if (host === 'youtu.be') return u.pathname.length > 1 ? u.href : '';
    if (!/(^|\.)youtube\.com$/.test(host)) return '';
    if (u.pathname === '/watch') return u.searchParams.get('v') ? u.href : '';
    return /^\/live\/./.test(u.pathname) ? u.href : ''; // P37: /shorts/ abre no próprio YouTube
  }

  // Fase de captura na janela: roda antes do código do YouTube, que abriria a página do vídeo.
  window.addEventListener('click', function (ev) {
    var ponte = window.LDYoutube;
    if (!ponte || typeof ponte.postMessage !== 'function') return;
    if (ev.defaultPrevented || ev.button > 0 || !ev.target || !ev.target.closest) return;
    var a = ev.target.closest('a[href]');
    if (!a) return;
    // Botões dentro do cartão do vídeo (menu ⋮, por exemplo) continuam com o YouTube.
    var b = ev.target.closest('button, [role="button"]');
    if (b && a.contains(b) && b !== a) return;
    var url = enderecoDeVideo(a.getAttribute('href'));
    if (!url) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    try { ponte.postMessage(url); } catch (e) { /* nada: o YouTube não abre o vídeo, o toque se perde */ }
  }, true);

  // ------------------------------------------------------------------ compartilhar (P40)
  // O Compartilhar do site (3 pontinhos de um vídeo, canal, playlist) abre uma folha "Share" com os destinos em
  // texto. O link pronto fica num campo dela: o app o recebe e abre a janela dele, igual à do app oficial, e a
  // folha do site é fechada antes de ser desenhada (o observador roda antes de a tela ser pintada). Sem a ponte
  // do app, ou se o site mudar, a folha do site aparece como antes.
  var camposDeLink = document.getElementsByClassName('unified-share-url-input'); // lista viva: conferir é barato
  function tituloDaFolha(folha) {
    var a = folha.querySelector('a[href*="intent/tweet"]'); // o destino "X" leva o título do vídeo
    try { return (a && new URL(a.href).searchParams.get('text')) || ''; } catch (e) { return ''; }
  }
  function pegarCompartilhar() {
    var campo = camposDeLink[0];
    var ponte = window.LDYoutube;
    if (!campo || campo.__ldVisto || !ponte || typeof ponte.postMessage !== 'function') return;
    var folha = campo.closest('bottom-sheet-container');
    var fechar = folha && folha.querySelector('.ytWebScrimHiddenButton');
    var link = campo.value || campo.getAttribute('value') || '';
    if (!fechar || !/^https:\/\/([\w-]+\.)*(youtube\.com|youtu\.be)\//.test(link)) return;
    campo.__ldVisto = true;
    try {
      ponte.postMessage(JSON.stringify({ acao: 'compartilharLink', link: link, titulo: tituloDaFolha(folha).slice(0, 200) }));
    } catch (e) { return; }
    folha.style.setProperty('opacity', '0', 'important');
    fechar.click();
    // a mesma folha serve ao menu e ao Salvar: volta a aparecer quando este conteúdo sair dela
    var espera = setInterval(function () {
      if (campo.isConnected && !folha.hidden) return;
      clearInterval(espera);
      folha.style.removeProperty('opacity');
    }, 50);
  }
  new MutationObserver(pegarCompartilhar).observe(document, { childList: true, subtree: true });

  // ------------------------------------------------------------------ animação das folhas (P42)
  // O site mostra e apaga a folha de uma vez. A entrada é só CSS. Na saída ele já tirou o conteúdo quando o
  // observador roda (antes de a tela ser desenhada): uma cópia do que saiu entra no mesmo lugar e é ela que desce.
  var folhaAbriuEm = -1e9;
  function semMovimento() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  document.addEventListener('animationstart', function (ev) {
    if (ev.animationName === 'ld-folha-sobe') folhaAbriuEm = performance.now();
  }, true);
  // o elemento tirado da página perde a rolagem (lista de playlists comprida): fica anotada nele
  document.addEventListener('scroll', function (ev) {
    var t = ev.target;
    if (t && t.closest && t.closest('bottom-sheet-container')) t.__ldRolagem = t.scrollTop;
  }, { capture: true, passive: true });

  /** Fechada no meio da subida: a descida começa do ponto em que ela estava. */
  function noPontoDaSubida(el, de, prop, passou) {
    if (!el || !el.animate) return;
    var quadro = {};
    quadro[prop] = [de, prop === 'opacity' ? 1 : 'none'];
    var a = el.animate(quadro, { duration: FOLHA_SOBE_MS, easing: FOLHA_CURVA });
    a.pause();
    a.currentTime = passou;
    var valor = getComputedStyle(el)[prop];
    a.cancel();
    el.style[prop] = valor;
  }
  function descerFolha(nos) {
    if (document.documentElement.classList.contains('ld-salvando') || semMovimento()) return;
    var copia = document.createElement('div');
    copia.className = 'ld-copia';
    copia.setAttribute('aria-hidden', 'true');
    var rolagens = [];
    for (var i = 0; i < nos.length; i++) {
      var no = nos[i];
      if (no.nodeType !== 1 || no.tagName === 'BUTTON') continue; // o botão de fechar é invisível
      if (no.querySelector('.unified-share-url-input')) return; // P40: essa folha não chegou a aparecer
      copia.appendChild(no.cloneNode(true));
      var antes = no.querySelectorAll('.ytSpecBottomSheetLayoutContentWrapper');
      for (var j = 0; j < antes.length; j++) rolagens.push(antes[j].__ldRolagem || 0);
    }
    var folha = copia.querySelector('.ytSpecBottomSheetLayoutContainer');
    if (!folha) return;
    document.body.appendChild(copia);
    var listas = copia.querySelectorAll('.ytSpecBottomSheetLayoutContentWrapper');
    for (var k = 0; k < listas.length; k++) if (rolagens[k]) listas[k].scrollTop = rolagens[k];
    var passou = performance.now() - folhaAbriuEm;
    if (passou < FOLHA_SOBE_MS) {
      noPontoDaSubida(folha, FOLHA_FORA, 'transform', passou);
      noPontoDaSubida(copia.querySelector('.ytWebScrimHost'), 0, 'opacity', passou);
    }
    copia.classList.add('ld-saindo');
    setTimeout(function () { copia.remove(); }, FOLHA_DESCE_MS + 50);
  }
  new MutationObserver(function (lista) {
    for (var i = 0; i < lista.length; i++) {
      var r = lista[i];
      if (r.target.nodeName !== 'BOTTOM-SHEET-CONTAINER' || !r.removedNodes.length) continue;
      try { descerFolha(r.removedNodes); } catch (e) { /* sem animação: a folha já fechou */ }
    }
  }).observe(document, { childList: true, subtree: true });

  // ------------------------------------------------------------------ menu dos 3 pontinhos completo (P41)
  // Quem monta o menu é o site, e ele muda conforme a lista: na página inicial vem com Compartilhar; na busca e nos
  // canais, só com os dois "Salvar" (página real, dezembro de 2026). Para não depender da lista (o histórico só
  // aparece com conta), vale o menu que abriu: sem Compartilhar, entra um, copiado de um item do próprio menu.
  // "Não tenho interesse" e "Não recomendar o canal" não dá para pôr: usam um código que o YouTube só manda na
  // recomendação. Nome que mudar no site = fica o menu dele, inteiro.
  var ITEM_DE_MENU = 'ytm-menu-navigation-item-renderer, ytm-menu-service-item-renderer,' +
    ' ytm-toggle-menu-service-item-renderer, yt-list-item-view-model';
  var MENU_MS = 4000; // o menu pode vir da internet
  var obsMenu = null;
  var tMenu = 0;

  /** Vídeo ou Short de um link: { id, curto }; null se não for (Mix e playlist não são um vídeo). */
  function videoDoLink(a) {
    var u;
    try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { return null; }
    if (!/(^|\.)youtube\.com$/.test(u.hostname) || u.searchParams.get('start_radio')) return null;
    var m = /^\/(shorts|live)\/([\w-]{11})$/.exec(u.pathname);
    var id = m ? m[2] : (u.pathname === '/watch' && u.searchParams.get('v')) || '';
    return /^[\w-]{11}$/.test(id) ? { id: id, curto: !!m && m[1] === 'shorts' } : null;
  }
  /** O cartão do botão: subindo a partir dele, o primeiro elemento com link de vídeo, desde que seja de um só. */
  function cartaoDoBotao(botao) {
    for (var e = botao.parentElement, n = 0; e && e !== document.body && n < 12; e = e.parentElement, n++) {
      var achado = null;
      var links = e.querySelectorAll('a[href*="/watch?"], a[href*="/shorts/"], a[href*="/live/"]');
      for (var i = 0; i < links.length; i++) {
        var v = videoDoLink(links[i]);
        if (!v || (achado && achado.id !== v.id)) return null;
        achado = v;
      }
      if (!achado) continue;
      for (var c = e; c && c !== document.body; c = c.parentElement) {
        if (/playlist-renderer|radio|collection/i.test(c.tagName)) return null;
        var tipo = c.data && c.data.contentType;
        if (typeof tipo === 'string' && !/VIDEO|SHORT/.test(tipo)) return null;
      }
      var t = e.querySelector('h3, h4, .media-item-headline');
      achado.titulo = t ? t.textContent.trim().slice(0, 200) : '';
      return achado;
    }
    return null;
  }
  /** Ícone de cada item do menu, pelo texto dele, tirado dos dados do cartão (os itens da folha nem sempre os trazem). */
  function iconesDoCartao(botao) {
    var icones = {};
    function andar(o, n) {
      if (!o || typeof o !== 'object' || n > 25) return;
      var nome = '';
      var rotulo = '';
      try { nome = o.icon ? o.icon.iconType : o.leadingImage.sources[0].clientResource.imageName; } catch (e) { /* não é item */ }
      if (nome) {
        var x = o.text || o.title || o.defaultText || {};
        rotulo = x.content || x.simpleText || (x.runs || []).map(function (r) { return r.text; }).join('');
        if (rotulo) icones[String(rotulo).trim()] = String(nome);
      }
      Object.keys(o).forEach(function (k) { andar(o[k], n + 1); });
    }
    for (var e = botao; e && e !== document.body; e = e.parentElement) {
      if (!e.data) continue;
      andar(e.data, 0);
      if (Object.keys(icones).length) break;
    }
    return icones;
  }
  function iconeDoItem(item, icones) {
    var n = icones[item.textContent.trim()] || nomeDoItem(item);
    try { return n || String(item.data.icon.iconType || ''); } catch (e) { return n; }
  }
  function largarMenu() {
    clearTimeout(tMenu);
    if (obsMenu) { obsMenu.disconnect(); obsMenu = null; }
  }
  /**
   * O site põe os itens só com o texto e, uns 50 ms depois, os ícones. O novo entra já na primeira vez, antes de o site
   * medir a altura da folha. Item desconhecido: o novo fica no fim, até o nome do ícone chegar nos dados da folha.
   */
  function completarMenu(m) {
    if (m.itens && !m.itens[0].isConnected) { largarMenu(); return; } // outra folha na mesma caixa (as playlists)
    if (!m.itens) {
      var folhas = document.querySelectorAll('bottom-sheet-container:not([hidden])');
      for (var i = 0; i < folhas.length && !m.itens; i++) {
        var achados = folhas[i].querySelectorAll(ITEM_DE_MENU);
        if (achados.length) m.itens = Array.prototype.slice.call(achados);
      }
      if (!m.itens) return; // ainda não abriu
    }
    var depois = null;
    var completo = true;
    for (var j = 0; j < m.itens.length; j++) {
      var n = iconeDoItem(m.itens[j], m.icones);
      if (!n) completo = false;
      if (/SHARE/.test(n) || m.itens[j].textContent.trim() === texto('compartilhar')) {
        if (m.novo) m.novo.remove();
        largarMenu();
        return;
      }
      if (/WATCH_LATER|BOOKMARK|PLAYLIST_ADD|^SAVE/.test(n)) depois = m.itens[j];
    }
    if (!m.novo) {
      m.novo = itemCompartilhar(m.itens[0], m.video);
      if (!m.novo) { largarMenu(); return; }
      m.itens[m.itens.length - 1].after(m.novo);
    }
    if (depois) { if (depois.nextSibling !== m.novo) depois.after(m.novo); }
    else if (completo) m.itens[0].before(m.novo);
    if (completo) largarMenu();
  }
  function itemCompartilhar(modelo, video) {
    var novo = modelo.cloneNode(true);
    var lugar = novo.querySelector('c3-icon');
    var nome = novo.querySelector('.ytAttributedStringHost');
    if (!lugar || !nome) return null;
    lugar.replaceChildren(icone('compartilhar'));
    nome.textContent = texto('compartilhar');
    novo.classList.add('ld-compartilhar');
    novo.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var link = video.curto ? 'https://youtube.com/shorts/' + video.id : 'https://youtu.be/' + video.id;
      try {
        window.LDYoutube.postMessage(JSON.stringify({ acao: 'compartilharLink', link: link, titulo: video.titulo }));
      } catch (e) { return; }
      fecharMenu();
    });
    return novo;
  }
  window.addEventListener('click', function (ev) {
    var ponte = window.LDYoutube;
    if (SH.aberto || !ponte || typeof ponte.postMessage !== 'function' || !ev.target || !ev.target.closest) return;
    var botao = ev.target.closest('button, [role="button"]');
    if (!botao || botao.closest('bottom-sheet-container')) return;
    largarMenu();
    var video = cartaoDoBotao(botao);
    if (!video) return;
    var m = { video: video, icones: iconesDoCartao(botao), itens: null, novo: null };
    // o observador roda antes de a tela ser desenhada: o menu já aparece completo
    obsMenu = new MutationObserver(function () { completarMenu(m); });
    obsMenu.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    tMenu = setTimeout(largarMenu, MENU_MS);
  }, true);

  // ------------------------------------------------------------------ tela de Shorts (P37)
  // O Short abre no próprio YouTube (m.youtube.com/shorts/ID): deslizar, curtir, conta e histórico são
  // dele; os comentários abrem na janela do app (P39). Aqui entra só o que o site não tem e o app oficial tem: botão de som em cima, Salvar na lateral,
  // Compartilhar pelo Android e, no menu dos 3 pontinhos, Ocultar interface, Rolagem automática e Qualidade.
  // Conferido na página real (dezembro de 2026). O YouTube alterna entre duas barras de cima (yt-top-bar-view-model
  // e ytm-mobile-topbar-renderer; na segunda, os 3 pontinhos ficam dentro do vídeo): por isso o som é uma peça
  // própria, no lugar vago à esquerda da lupa, e não um filho da barra. Os itens do menu são reconhecidos pelo
  // nome do ícone nos dados deles (não depende do idioma). Nome que mudar = fica o menu do YouTube, inteiro.
  var TEXTOS = {
    pt: { som: 'Ativar o som', mudo: 'Desativar o som', salvar: 'Salvar', ocultar: 'Ocultar interface',
      rolagem: 'Rolagem automática', qualidade: 'Qualidade', auto: 'Automático', compartilhar: 'Compartilhar' },
    en: { som: 'Unmute', mudo: 'Mute', salvar: 'Save', ocultar: 'Clear screen',
      rolagem: 'Auto scroll', qualidade: 'Quality', auto: 'Auto', compartilhar: 'Share' },
    es: { som: 'Activar sonido', mudo: 'Silenciar', salvar: 'Guardar', ocultar: 'Ocultar interfaz',
      rolagem: 'Desplazamiento automático', qualidade: 'Calidad', auto: 'Automática', compartilhar: 'Compartir' },
    fr: { som: 'Activer le son', mudo: 'Couper le son', salvar: 'Enregistrer', ocultar: "Masquer l'interface",
      rolagem: 'Défilement automatique', qualidade: 'Qualité', auto: 'Automatique', compartilhar: 'Partager' },
  };
  function texto(k) {
    var l = ((document.documentElement && document.documentElement.lang) || navigator.language || 'pt').slice(0, 2);
    return (TEXTOS[l] || TEXTOS.en)[k];
  }

  // Traço de 2 px, como os ícones do YouTube.
  var ICONES = {
    som: 'M11 5 6 9H3v6h3l5 4V5Z M15.5 9a4.2 4.2 0 0 1 0 6 M18.3 6.2a8.2 8.2 0 0 1 0 11.6',
    mudo: 'M11 5 6 9H3v6h3l5 4V5Z M16 9.5l5 5 M21 9.5l-5 5',
    salvar: 'M5 3h14v18l-7-4.5L5 21V3Z',
    ocultar: 'M4 10V4h6 M4 4l6.5 6.5 M20 14v6h-6 M20 20l-6.5-6.5',
    rolagem: 'M20.5 3.5V9H15 M20 8.5A9 9 0 1 0 21 13 M10 9l5 3-5 3V9Z',
    qualidade: 'M10.3 3.5h3.4l.6 2.3 1.9 1.1 2.3-.7 1.7 3-1.7 1.7v2.2l1.7 1.7-1.7 3-2.3-.7-1.9 1.1-.6 2.3h-3.4' +
      'l-.6-2.3-1.9-1.1-2.3.7-1.7-3 1.7-1.7v-2.2L3.8 9.2l1.7-3 2.3.7 1.9-1.1.6-2.3Z M12 9.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2Z',
    compartilhar: 'M13.5 3.6 21.8 11.7 13.5 19.8V15.4C8.5 15.4 5 16.6 2.2 20.2 3 13.6 7 9 13.5 8V3.6Z',
    seta: 'M9 5l7 7-7 7',
    certo: 'M5 12.5l4.5 4.5L19 7.5',
  };

  // Criado por DOM, sem innerHTML: o YouTube pode exigir "Trusted Types".
  function criar(nome, classe, filhos) {
    var e = document.createElement(nome);
    if (classe) e.className = classe;
    (filhos || []).forEach(function (f) { e.appendChild(typeof f === 'string' ? document.createTextNode(f) : f); });
    return e;
  }
  function icone(nome) {
    var NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg');
    var atributos = { viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor',
      'stroke-width': '2', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'aria-hidden': 'true' };
    Object.keys(atributos).forEach(function (a) { s.setAttribute(a, atributos[a]); });
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', ICONES[nome]);
    s.appendChild(p);
    return s;
  }
  function guardado(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function guardar(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* nada */ } }
  function visivel(el) { return !!el && el.getClientRects().length > 0; }

  var SH = {
    aberto: false,
    id: '',
    mudo: false, // escolha da pessoa; vale para os próximos Shorts, até fechar o app
    qualidade: 'auto', // idem
    rolagem: guardado('ld-shorts-rolagem') === '1',
    tempo: 0,
    folha: null,
    obs: null,
    conviteEm: 0,
    comentarios: false, // P39: a janela de comentários do app está por cima do Short
    botaoComentarios: null,
    painelDoYoutube: false,
  };

  function idDoShort() {
    var m = /^\/shorts\/([\w-]{6,})/.exec(location.pathname);
    return m ? m[1] : '';
  }
  function player() { return document.getElementById('movie_player'); }

  // ---- som
  function estaMudo() {
    var p = player();
    try { if (p && p.isMuted) return !!p.isMuted(); } catch (e) { /* segue */ }
    var v = document.querySelector('video');
    return !!v && v.muted;
  }
  /** Põe o player como a pessoa escolheu. O YouTube começa mudo quando o navegador não deixa tocar com som. */
  function aplicarSom() {
    var p = player();
    if (!p || !p.isMuted || !p.mute || !p.unMute) return;
    try {
      if (SH.mudo && !p.isMuted()) p.mute();
      else if (!SH.mudo && p.isMuted()) {
        var v = document.querySelector('video');
        var tocava = !!v && !v.paused;
        p.unMute();
        // Som recusado (nenhum toque na página ainda): o vídeo para. Melhor tocar mudo, com o botão mostrando isso.
        if (tocava && !(navigator.userActivation && navigator.userActivation.hasBeenActive)) {
          setTimeout(function () {
            if (SH.aberto && v.paused && !SH.mudo) { SH.mudo = true; p.mute(); p.playVideo(); pintarSom(); }
          }, 400);
        }
      }
    } catch (e) { /* nada: o botão mostra o estado de verdade */ }
  }
  function pintarSom() {
    var b = document.getElementById('ld-som');
    if (!b) return;
    var m = estaMudo();
    var nome = m ? 'mudo' : 'som';
    if (b.getAttribute('data-icone') === nome) return;
    b.setAttribute('data-icone', nome);
    b.setAttribute('aria-label', texto(m ? 'som' : 'mudo'));
    b.replaceChildren(icone(nome));
  }
  function porBotaoDeSom() {
    if (document.getElementById('ld-som') || !document.body) return;
    var b = criar('button');
    b.id = 'ld-som';
    b.type = 'button';
    // Pelo pointerup e pelo click, sem repetir: logo depois de deslizar, o navegador às vezes não manda o click.
    var em = 0;
    function trocar(ev) {
      ev.stopPropagation();
      if (ev.type === 'click' && Date.now() - em < 600) return;
      em = Date.now();
      SH.mudo = !estaMudo();
      aplicarSom();
      pintarSom();
    }
    b.addEventListener('pointerup', trocar);
    b.addEventListener('click', trocar);
    document.body.appendChild(b);
  }

  // ---- lateral: Salvar entre Gostei e comentários; sem Remixes
  function nomeDoBotao(el) { return String((el.data && el.data.iconName) || ''); }
  function porSalvar() {
    var barras = document.querySelectorAll('reel-action-bar-view-model');
    for (var i = 0; i < barras.length; i++) {
      var filhos = barras[i].children;
      var tem = false;
      for (var j = 0; j < filhos.length; j++) {
        var f = filhos[j];
        var n = nomeDoBotao(f);
        var ordem = '6';
        if (f.classList.contains('ld-salvar')) { ordem = '2'; tem = true; }
        else if (/^(like|dislike)-/i.test(f.tagName) || /LIKE|HEART/.test(n)) ordem = '1';
        else if (/BOOKMARK|PLAYLIST_ADD/.test(n)) { ordem = '2'; tem = true; } // o YouTube passou a ter o dele
        else if (/COMMENT/.test(n)) ordem = '3';
        else if (/SHARE/.test(n)) ordem = '4';
        else if (/^pivot-/i.test(f.tagName)) ordem = '9';
        if (/REMIX/.test(n)) f.classList.add('ld-fora');
        if (f.style.order !== ordem) f.style.order = ordem;
      }
      if (!tem && filhos.length) barras[i].appendChild(botaoSalvar());
    }
  }
  function botaoSalvar() {
    // as mesmas classes dos botões do YouTube: mesmo tamanho, letra e sombra
    var b = criar('button', 'ytSpecButtonShapeNextHost ytSpecButtonShapeNextText ytSpecButtonShapeNextOverlay' +
      ' ytSpecButtonShapeNextSizeS ytSpecButtonShapeNextIconButton ytSpecButtonShapeNextOverrideSmallSizeIcon' +
      ' ytSpecButtonShapeNextMainstageIconSize ytSpecButtonShapeNextMainstagePadding',
    [criar('div', 'ytSpecButtonShapeNextIcon ytSpecButtonShapeNextElevatedContent', [icone('salvar')])]);
    b.type = 'button';
    b.setAttribute('aria-label', texto('salvar'));
    var caixa = criar('div', 'ytSpecButtonViewModelHost ytwReelActionBarViewModelHostMobileActionButton ld-salvar', [
      criar('label', 'ytSpecButtonShapeWithLabelHost ytSpecButtonShapeWithLabelIsOverlay', [
        b, criar('div', 'ytSpecButtonShapeWithLabelLabel', [criar('span', 'ytAttributedStringHost', [texto('salvar')])]),
      ]),
    ]);
    caixa.style.order = '2';
    caixa.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      salvarShort();
    });
    return caixa;
  }

  // ---- menu dos 3 pontinhos
  function botaoDoMenu() {
    var bs = document.querySelectorAll('.ytTopBarViewModelTrailingButtons button-view-model');
    for (var i = 0; i < bs.length; i++) if (nomeDoBotao(bs[i]) === 'MORE_VERT') return bs[i].querySelector('button');
    return document.querySelector('.reel-player-overlay-top-bar button') ||
      (bs.length ? bs[bs.length - 1].querySelector('button') : null);
  }
  function nomeDoItem(item) {
    try { return String(item.data.leadingImage.sources[0].clientResource.imageName || ''); } catch (e) { return ''; }
  }
  /** O menu do Short aberto agora (não o de um comentário nem a lista de legendas): a caixa que tem a Descrição. */
  function listaDoMenu() {
    var itens = document.querySelectorAll('yt-list-item-view-model');
    for (var i = 0; i < itens.length; i++) if (nomeDoItem(itens[i]) === 'ALIGN_LEFT') return itens[i].parentElement;
    return null;
  }
  // Ordem do app oficial. O que o YouTube mandar e não estiver aqui ("Não tenho interesse", "Não recomendar este
  // canal", só com a conta conectada) fica no 6, entre Qualidade e Denunciar, na ordem dele.
  var ORDEM_MENU = { ALIGN_LEFT: 1, PLAYER_FULL_ENTER_ALT: 2, CLOSED_CAPTION: 4, FLAG: 8, FEEDBACK: 9 };
  var FORA_DO_MENU = { BOOKMARK_BORDER: 1, BOOKMARK: 1, PERSON_RADAR: 1, SPEEDOMETER: 1, OPEN_IN_NEW: 1 };

  function arrumarMenu() {
    var lista = listaDoMenu();
    if (!lista) return;
    lista.classList.add('ld-menu');
    var itens = lista.querySelectorAll('yt-list-item-view-model');
    var temOcultar = false;
    var depoisDaDenuncia = false;
    for (var i = 0; i < itens.length; i++) {
      var n = nomeDoItem(itens[i]);
      if (n === 'PLAYER_FULL_ENTER_ALT') temOcultar = true;
      var fora = !!FORA_DO_MENU[n] || !!itens[i].querySelector('a[href^="intent:"]');
      itens[i].classList.toggle('ld-fora', fora);
      // sem nome nos dados e depois do Denunciar: é o Enviar feedback
      var ordem = String(ORDEM_MENU[n] || (depoisDaDenuncia ? 9 : 6));
      if (itens[i].style.order !== ordem) itens[i].style.order = ordem;
      if (n === 'FLAG') depoisDaDenuncia = true;
    }
    if (!temOcultar) porItem(lista, 'ocultar', 2, null, function () { fecharMenu(); ocultarInterface(true); });
    porItem(lista, 'rolagem', 3, chave, function (el) {
      SH.rolagem = !SH.rolagem;
      guardar('ld-shorts-rolagem', SH.rolagem ? '1' : '0');
      el.setAttribute('aria-checked', String(SH.rolagem));
    });
    if (qualidades().length) {
      porItem(lista, 'qualidade', 5, valorDaQualidade, function () {
        var cores = coresDoMenu(lista);
        fecharMenu();
        abrirQualidade(cores);
      });
    }
  }
  function porItem(lista, nome, ordem, direita, aoTocar) {
    if (lista.querySelector('.ld-item-' + nome)) return;
    var el = criar('div', 'ld-item ld-item-' + nome, [icone(nome), criar('span', 'ld-item-nome', [texto(nome)])]);
    if (direita) el.appendChild(direita());
    el.style.order = String(ordem);
    el.tabIndex = 0;
    el.setAttribute('role', nome === 'rolagem' ? 'menuitemcheckbox' : 'menuitem');
    if (nome === 'rolagem') el.setAttribute('aria-checked', String(SH.rolagem));
    el.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      aoTocar(el);
    });
    lista.appendChild(el);
  }
  function chave() { return criar('span', 'ld-chave', [criar('span')]); }
  function valorDaQualidade() { return criar('span', 'ld-item-valor', [nomeDaQualidade(true), icone('seta')]); }
  function coresDoMenu(lista) {
    var cor = getComputedStyle(lista.querySelector('yt-list-item-view-model') || lista).color;
    for (var e = lista; e && e !== document.body; e = e.parentElement) {
      var f = getComputedStyle(e).backgroundColor;
      if (f && f !== 'transparent' && !/, 0\)$/.test(f)) return { fundo: f, texto: cor };
    }
    return { fundo: '#212121', texto: '#fff' };
  }
  /** A folha do YouTube entra no histórico (#bottom-sheet): voltar é o jeito dele de fechar. */
  function fecharMenu() {
    if (/bottom-sheet/.test(location.hash)) { history.back(); return; }
    var b = document.querySelector('bottom-sheet-container .ytWebScrimHiddenButton');
    if (b) b.click();
  }

  /** Salvar: o item "Salvar na playlist" do menu do YouTube, aberto por baixo dos panos (é ele que sabe salvar). */
  function salvarShort() {
    var raiz = document.documentElement;
    var botao = botaoDoMenu();
    if (!botao || raiz.classList.contains('ld-salvando')) return;
    raiz.classList.add('ld-salvando');
    var ate = Date.now() + 2500;
    botao.click();
    (function esperar() {
      var lista = listaDoMenu();
      var itens = lista ? lista.querySelectorAll('yt-list-item-view-model') : [];
      var item = null;
      for (var i = 0; i < itens.length; i++) if (/BOOKMARK|PLAYLIST_ADD/.test(nomeDoItem(itens[i]))) item = itens[i];
      if (item) {
        (item.querySelector('a[href], button') || item).click();
        // a folha das playlists entra no lugar do menu: só aí a tela volta a mostrar as folhas
        var fim = Date.now() + 1200;
        (function trocar() {
          if (item.isConnected && listaDoMenu() && Date.now() < fim) { setTimeout(trocar, 40); return; }
          raiz.classList.remove('ld-salvando');
        })();
        return;
      }
      if (Date.now() < ate) { setTimeout(esperar, 40); return; }
      raiz.classList.remove('ld-salvando'); // o menu do YouTube mudou: fica aberto, para salvar por ele
    })();
  }

  // ---- qualidade (API do player, a mesma do menu de qualidade dos vídeos longos)
  var NOMES_QUALIDADE = { highres: '4320p', hd2880: '2880p', hd2160: '2160p', hd1440: '1440p', hd1080: '1080p', hd720: '720p',
    large: '480p', medium: '360p', small: '240p', tiny: '144p' };
  function qualidades() {
    var p = player();
    try {
      return p.setPlaybackQualityRange ? p.getAvailableQualityLevels().filter(function (q) { return NOMES_QUALIDADE[q]; }) : [];
    } catch (e) { return []; }
  }
  function nomeDaQualidade(comAtual) {
    if (SH.qualidade !== 'auto') return NOMES_QUALIDADE[SH.qualidade];
    var q = '';
    try { q = NOMES_QUALIDADE[player().getPlaybackQuality()] || ''; } catch (e) { /* nada */ }
    return texto('auto') + (comAtual && q ? ' (' + q + ')' : '');
  }
  function aplicarQualidade() {
    var p = player();
    var tem = qualidades();
    if (!tem.length) return;
    // Short sem a qualidade escolhida: a melhor abaixo dela
    var ordem = Object.keys(NOMES_QUALIDADE);
    var q = SH.qualidade;
    if (q !== 'auto' && tem.indexOf(q) < 0) {
      q = tem.filter(function (x) { return ordem.indexOf(x) >= ordem.indexOf(SH.qualidade); })[0] || 'auto';
    }
    try { p.setPlaybackQualityRange(q, q); } catch (e) { /* nada */ }
  }
  function abrirQualidade(cores) {
    fecharFolha();
    var caixa = criar('div', 'ld-folha-caixa', [criar('div', 'ld-folha-pega'), criar('div', 'ld-folha-titulo', [texto('qualidade')])]);
    caixa.style.background = cores.fundo;
    caixa.style.color = cores.texto;
    caixa.setAttribute('role', 'menu');
    ['auto'].concat(qualidades()).forEach(function (q) {
      var marca = criar('span', 'ld-marca', q === SH.qualidade ? [icone('certo')] : []);
      var el = criar('div', 'ld-item', [marca, criar('span', 'ld-item-nome', [q === 'auto' ? texto('auto') : NOMES_QUALIDADE[q]])]);
      el.setAttribute('role', 'menuitemradio');
      el.setAttribute('aria-checked', String(q === SH.qualidade));
      el.addEventListener('click', function () { SH.qualidade = q; aplicarQualidade(); fecharFolha(); });
      caixa.appendChild(el);
    });
    var folha = criar('div', '', [caixa]);
    folha.id = 'ld-folha';
    // nada passa para o vídeo por baixo (o toque pausaria, o deslizar trocaria de Short)
    ['click', 'pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend'].forEach(function (t) {
      folha.addEventListener(t, function (ev) { ev.stopPropagation(); }, { passive: true });
    });
    folha.addEventListener('click', function (ev) { if (ev.target === folha) fecharFolha(); });
    SH.folha = folha;
    document.body.appendChild(folha);
  }
  function fecharFolha() {
    if (!SH.folha) return false;
    var folha = SH.folha;
    SH.folha = null;
    folha.classList.add('ld-saindo');
    setTimeout(function () { folha.remove(); }, semMovimento() ? 0 : FOLHA_DESCE_MS); // P42
    return true;
  }

  // ---- ocultar interface: um toque na tela traz tudo de volta
  function ocultarInterface(sim) {
    document.documentElement.classList.toggle('ld-oculta', sim);
  }
  window.addEventListener('click', function (ev) {
    if (!SH.aberto || !document.documentElement.classList.contains('ld-oculta')) return;
    if (!ev.isTrusted) return; // o "próximo" da rolagem automática também é um clique
    ev.preventDefault();
    ev.stopImmediatePropagation();
    ocultarInterface(false);
  }, true);

  // ---- compartilhar pela janela do Android (a WebView não tem a do navegador)
  window.addEventListener('click', function (ev) {
    var ponte = window.LDYoutube;
    if (!SH.aberto || !ponte || typeof ponte.postMessage !== 'function' || !ev.target || !ev.target.closest) return;
    var bt = ev.target.closest('reel-action-bar-view-model > button-view-model');
    if (!bt || !/SHARE/.test(nomeDoBotao(bt)) || !SH.id) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    var h = document.querySelector('.ytShortsVideoTitleViewModelShortsVideoTitle');
    try {
      ponte.postMessage(JSON.stringify({ acao: 'compartilhar', id: SH.id, titulo: h ? h.textContent.trim().slice(0, 200) : '' }));
    } catch (e) { /* nada */ }
  }, true);

  // ---- comentários (P39): a janela do app, a mesma do vídeo longo, no lugar do painel do YouTube
  window.addEventListener('click', function (ev) {
    var ponte = window.LDYoutube;
    if (SH.painelDoYoutube || !SH.aberto || !ponte || typeof ponte.postMessage !== 'function') return;
    if (!ev.target || !ev.target.closest) return;
    var bt = ev.target.closest('reel-action-bar-view-model > button-view-model');
    if (!bt || !/COMMENT/.test(nomeDoBotao(bt)) || !/^[\w-]{11}$/.test(SH.id)) return;
    SH.botaoComentarios = bt;
    try { ponte.postMessage(JSON.stringify({ acao: 'comentarios', id: SH.id })); } catch (e) { return; } // painel do YouTube
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }, true);
  /** O app avisa quando a janela dele abre e fecha (com ela aberta, a rolagem automática espera). */
  window.__ldComentariosAbertos = function (sim) { SH.comentarios = !!sim; };
  /** Reserva: a página do app não respondeu (sem internet na abertura, por exemplo). Abre o painel do YouTube. */
  window.__ldComentariosDoYoutube = function () {
    var bt = SH.botaoComentarios;
    if (!SH.aberto || !bt || !bt.isConnected) return;
    SH.painelDoYoutube = true;
    try { (bt.querySelector('button') || bt).click(); } finally { SH.painelDoYoutube = false; }
  };

  // ---- rolagem automática: o Short repete sozinho; quando ele recomeça, passa ao próximo
  function algoPorCima() {
    return SH.comentarios || !!SH.folha || /bottom-sheet|searching/.test(location.hash) || !!botaoFecharPainel();
  }
  function botaoFecharPainel() {
    var bs = document.querySelectorAll('ytm-engagement-panel :is(.close-button, .ytVideoTitleHeaderViewModelHeaderButton) button');
    for (var i = 0; i < bs.length; i++) {
      var r = bs[i].getBoundingClientRect();
      if (r.width && r.top < window.innerHeight && r.bottom > 0 && getComputedStyle(bs[i]).visibility !== 'hidden') return bs[i];
    }
    return null;
  }
  document.addEventListener('timeupdate', function (ev) {
    var v = ev.target;
    if (!SH.aberto || !v || v.tagName !== 'VIDEO') return;
    var antes = SH.tempo;
    SH.tempo = v.currentTime;
    if (!SH.rolagem || !(v.duration > 1) || antes < v.duration - 0.8 || v.currentTime > 1) return;
    if (algoPorCima()) return;
    var bs = document.querySelectorAll('.ytShortsCarouselShortsA11yNavButton');
    if (bs.length) bs[bs.length - 1].click();
  }, true);

  // ---- convite "Assistir no app YouTube": cobre o Short e pausa o vídeo. Fecha pelo X dele e volta a tocar.
  function fecharConvite() {
    var link = document.querySelector('dialog yt-enforcement-message-view-model a[href^="intent:"]');
    var d = link && link.closest('dialog');
    var x = d && d.querySelector('.enforcementMessageViewModelDismissButton button');
    if (!x || !visivel(x) || Date.now() - SH.conviteEm < 500) return;
    SH.conviteEm = Date.now();
    x.click();
    setTimeout(function () {
      var p = player();
      try { if (SH.aberto && p && p.playVideo) p.playVideo(); } catch (e) { /* nada */ }
    }, 150);
  }

  /** O voltar do celular (MainActivity) pergunta antes: true = fechou algo por cima do Short, não sai dele. */
  window.__ldShortsVoltar = function () {
    if (!SH.aberto) return false;
    if (fecharFolha()) return true;
    if (document.documentElement.classList.contains('ld-oculta')) { ocultarInterface(false); return true; }
    var x = /bottom-sheet|searching/.test(location.hash) ? null : botaoFecharPainel();
    if (x) { x.click(); return true; }
    return false;
  };

  function cuidarDosShorts() {
    var id = idDoShort();
    var raiz = document.documentElement;
    if (!raiz || !document.body) return;
    if (!id) {
      if (!SH.aberto) return;
      SH.aberto = false;
      SH.id = '';
      if (SH.obs) { SH.obs.disconnect(); SH.obs = null; }
      raiz.classList.remove('ld-shorts', 'ld-salvando', 'ld-oculta', 'ld-shorts-busca', 'ld-shorts-painel');
      fecharFolha();
      var b = document.getElementById('ld-som');
      if (b) b.remove();
      return;
    }
    if (!SH.aberto) {
      SH.aberto = true;
      raiz.classList.add('ld-shorts');
      try {
        // antes de a tela ser desenhada: o menu já aparece arrumado, sem os itens pularem de lugar
        SH.obs = new MutationObserver(function () { arrumarMenu(); porSalvar(); fecharConvite(); });
        SH.obs.observe(document.body, { childList: true, subtree: true });
      } catch (e) { SH.obs = null; }
    }
    if (id !== SH.id) {
      SH.id = id;
      SH.tempo = 0;
      fecharFolha();
    }
    raiz.classList.toggle('ld-shorts-busca', /searching/.test(location.hash));
    raiz.classList.toggle('ld-shorts-painel', !!botaoFecharPainel());
    porBotaoDeSom();
    arrumarMenu();
    porSalvar();
    fecharConvite();
    pintarSom();
  }
  setInterval(cuidarDosShorts, 250);
  window.addEventListener('popstate', cuidarDosShorts);
  // Short novo tocando: som e qualidade escolhidos.
  document.addEventListener('playing', function (ev) {
    cuidarDosShorts();
    if (!SH.aberto || !ev.target || ev.target.tagName !== 'VIDEO') return;
    aplicarSom();
    pintarSom();
    if (SH.qualidade !== 'auto') aplicarQualidade();
  }, true);

  // ------------------------------------------------------------------ troca de aba (versão 16)
  // Ordem das abas da barra de baixo. Outras páginas: -1.
  function ordemAba(caminho) {
    if (caminho === '/' || caminho === '') return 0;
    if (caminho.indexOf('/feed/subscriptions') === 0) return 1;
    if (caminho.indexOf('/feed/you') === 0 || caminho.indexOf('/feed/library') === 0) return 2;
    return -1;
  }

  /** Aba de um botão da barra de baixo (pelo link ou pelo nome do ícone); -1 se não der para saber. */
  function abaDoBotao(item) {
    var a = item.querySelector('a[href]') || item.closest('a[href]');
    if (a) {
      try { return ordemAba(new URL(a.getAttribute('href'), location.href).pathname); } catch (e) { /* segue */ }
    }
    if (item.querySelector('.pivot-w2w, .pivot-home')) return 0;
    if (item.querySelector('.pivot-subs')) return 1;
    if (item.querySelector('.pivot-library, .pivot-you')) return 2;
    return -1;
  }

  var tAba = 0;
  var obsAba = null;
  var refAba = null; // a animação de uma parte que já estava na tela: o relógio da troca
  var inicioAba = null; // startTime do relógio (fica guardado se a parte de referência sair)

  // ------------------------------------------------------------------ partes que sobem (versão 19)
  // Versão 18: subiam só a barra de cima e o conteúdo (pelos nomes ytm-mobile-topbar-renderer e
  // ytm-browse). Na aba Você estava certo, mas na aba Início a fileira de chips (Tudo, Música, Ao vivo...)
  // pulava fora de sincronia (gravação do usuário, 23/11/2026). Três jeitos de isso acontecer, todos
  // reproduzidos em tests/youtube_aba_inicio_test.py:
  // - elemento com position: fixed dentro de uma parte deslocada passa a contar a partir dela (fica 41 dp
  //   mais um cabeçalho abaixo do lugar) e salta para o lugar no fim;
  // - elemento fora do ytm-browse não subia (ficava parado, ou aparecia na espera escura);
  // - transição do próprio YouTube (a barra entra deslizando no tempo dela).
  // Agora as partes não dependem dos nomes do YouTube: sobe tudo o que está na tela, menos a barra de abas.
  // Partindo do <body>, cada elemento que não contém a barra de abas nem um elemento fixo sobe inteiro (uma
  // "peça"); o que contém é aberto e os filhos viram peças. Assim um elemento fixo é sempre uma peça própria
  // (nunca fica dentro de outra deslocada) e se move igual às outras. As transições ficam desligadas (CSS).
  var ATR_PECA = 'ld-aba-peca';
  var pecas = [];

  function barraDeAbas() { return document.querySelector('ytm-pivot-bar-renderer'); }

  // deslocamento vertical que a animação está aplicando agora num elemento (0 se nenhum)
  function deslocamentoAtual(el) {
    if (!el.hasAttribute(ATR_PECA)) return 0;
    try {
      var tr = getComputedStyle(el).transform;
      return tr && tr !== 'none' ? new DOMMatrixReadOnly(tr).m42 : 0;
    } catch (e) { return 0; }
  }

  function calcularPecas() {
    var corpo = document.body;
    if (!corpo) return [];
    var barra = barraDeAbas();
    if (!barra) return Array.prototype.slice.call(document.querySelectorAll(PAGINA)); // nomes mudaram
    var exibicao = new Map(); // elemento visível -> display
    var fixos = [];
    var andar = document.createTreeWalker(corpo, NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (el) {
        if (el === barra) return NodeFilter.FILTER_REJECT;
        var cs = getComputedStyle(el);
        if (cs.display === 'none') return NodeFilter.FILTER_REJECT; // nem ele nem o que tem dentro aparece
        exibicao.set(el, cs.display);
        if (cs.position === 'fixed') fixos.push(el);
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    while (andar.nextNode()) { /* só percorre */ }
    var abrir = new Set(); // elementos que contêm a barra de abas ou um fixo
    function marcarAcima(el) {
      for (var e = el.parentElement; e && e !== corpo && !abrir.has(e); e = e.parentElement) abrir.add(e);
    }
    marcarAcima(barra);
    for (var i = 0; i < fixos.length; i++) marcarAcima(fixos[i]);
    var topoBarra = barra.getBoundingClientRect().top;
    var lista = [];
    (function visitar(pai) {
      for (var c = pai.firstElementChild; c; c = c.nextElementSibling) {
        if (c === barra || !exibicao.has(c)) continue;
        // display: contents não tem caixa própria (deslocá-lo não move nada): os filhos é que sobem
        if (abrir.has(c) || exibicao.get(c) === 'contents') { visitar(c); continue; }
        // elemento fixo que fica todo na faixa da barra de abas (um fundo dela, por exemplo): fica parado
        if (fixos.indexOf(c) >= 0 && c.getBoundingClientRect().top - deslocamentoAtual(c) >= topoBarra - 2) continue;
        lista.push(c);
      }
    })(corpo);
    return lista;
  }

  /** Marca as peças atuais; devolve as que entraram agora. */
  function aplicarPecas() {
    var novas = calcularPecas();
    var ficam = new Set(novas);
    for (var i = 0; i < pecas.length; i++) if (!ficam.has(pecas[i])) pecas[i].removeAttribute(ATR_PECA);
    var entraram = [];
    for (var j = 0; j < novas.length; j++) {
      if (!novas[j].hasAttribute(ATR_PECA)) { novas[j].setAttribute(ATR_PECA, ''); entraram.push(novas[j]); }
    }
    pecas = novas;
    return entraram;
  }

  function limparPecas() {
    for (var i = 0; i < pecas.length; i++) pecas[i].removeAttribute(ATR_PECA);
    pecas = [];
  }

  // O que as mudanças da página pedem: 'novos' (entrou ou saiu elemento: recalcula já, antes de a tela ser
  // desenhada) ou 'attr' (só classe/estilo: o YouTube muda muitos enquanto carrega as miniaturas, então
  // junta tudo num recálculo só, no próximo quadro, para não pesar). '' = só a barra de abas mudou.
  function tipoDeMudanca(lista) {
    var tipo = '';
    for (var i = 0; i < lista.length; i++) {
      var alvo = lista[i].target;
      if (alvo.closest && alvo.closest('ytm-pivot-bar-renderer')) continue;
      if (lista[i].type === 'childList') return 'novos';
      tipo = 'attr';
    }
    return tipo;
  }

  var quadroPecas = 0;
  /** Recalcula as peças no próximo quadro (uma vez só); depois chama aoTerminar(peças que entraram). */
  function recalcularNoQuadro(aoTerminar) {
    if (quadroPecas) return;
    quadroPecas = requestAnimationFrame(function () {
      quadroPecas = 0;
      var entraram = aplicarPecas();
      if (aoTerminar) aoTerminar(entraram);
    });
  }

  function cancelarRecalculo() {
    if (quadroPecas) cancelAnimationFrame(quadroPecas);
    quadroPecas = 0;
  }

  function animacoesAba(el) {
    try {
      return el.getAnimations().filter(function (a) { return /^ld-aba-/.test(a.animationName || ''); });
    } catch (e) { return []; }
  }

  function relogioAba() {
    if (refAba && refAba.playState !== 'idle' && refAba.startTime !== null) inicioAba = refAba.startTime;
    return inicioAba;
  }

  // Peça que entra no meio da subida (o YouTube pôs mais coisa na tela): entra no mesmo ponto da animação
  // das outras, em vez de começar de novo (apagada e 41 dp abaixo = pulo).
  function sincronizarAba(el) {
    var inicio = relogioAba();
    var anims = animacoesAba(el);
    for (var i = 0; i < anims.length; i++) {
      try {
        // mesmo instante de início no relógio da página (com currentTime ficaria um quadro atrasada)
        if (inicio !== null) anims[i].startTime = inicio;
        else if (refAba && refAba.currentTime !== null) anims[i].currentTime = refAba.currentTime;
      } catch (e) { /* nada */ }
    }
  }

  function fimAba() {
    clearTimeout(tAba);
    tAba = 0;
    if (obsAba) { obsAba.disconnect(); obsAba = null; }
    refAba = null;
    inicioAba = null;
    var raiz = document.documentElement;
    if (raiz) raiz.classList.remove('ld-aba');
    if (!preparo) { cancelarRecalculo(); limparPecas(); }
  }

  // A classe fica até a página terminar de subir (com folga). Peças que entram no meio: sincronizarAba().
  function prolongarAba() {
    clearTimeout(tAba);
    tAba = setTimeout(fimAba, ABA_MS + 60);
  }

  function animarAba() {
    var raiz = document.documentElement;
    if (!raiz || !document.body) return;
    var reduzir = false;
    try { reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* nada */ }
    if (reduzir) { cancelarRecalculo(); limparPecas(); return; }
    clearTimeout(tAba);
    if (obsAba) { obsAba.disconnect(); obsAba = null; }
    cancelarRecalculo(); // recálculo pendente da espera: feito agora, junto com a subida
    raiz.classList.remove('ld-aba');
    aplicarPecas();
    void raiz.offsetWidth; // recomeça a animação, mesmo com toques seguidos
    raiz.classList.add('ld-aba');
    prolongarAba();
    refAba = null;
    inicioAba = null;
    for (var k = 0; k < pecas.length && !refAba; k++) refAba = animacoesAba(pecas[k])[0] || null;
    try {
      // roda antes de a tela ser desenhada: o que o YouTube põe ou muda já entra no mesmo ponto da subida
      var sincronizar = function (entraram) {
        if (!raiz.classList.contains('ld-aba')) return;
        for (var j = 0; j < entraram.length; j++) sincronizarAba(entraram[j]);
      };
      obsAba = new MutationObserver(function (lista) {
        var tipo = tipoDeMudanca(lista);
        if (tipo === 'novos') { cancelarRecalculo(); sincronizar(aplicarPecas()); }
        else if (tipo === 'attr') recalcularNoQuadro(sincronizar);
      });
      obsAba.observe(document.body, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'style', 'class'],
      });
    } catch (e) { obsAba = null; }
  }

  // ------------------------------------------------------------------ espera da troca (versão 17)
  // O toque arma a troca; a animação começa quando a página antiga sai da tela. Para saber isso sem depender
  // dos nomes internos do YouTube: guarda os elementos que estão em 3 pontos do conteúdo e, a cada mudança
  // na página, confere se a maioria deles sumiu (saiu da página ou ficou escondida).
  var ESPERA_MS = 3000; // sem troca nesse tempo (o YouTube não mudou de página): desarma, nada anima
  var PONTOS = [[0.25, 0.35], [0.5, 0.55], [0.75, 0.75]];
  var armada = null; // { marcas: [elementos], ate: ms }
  var obsTroca = null;

  function elementoNoPonto(p) {
    var el = null;
    try { el = document.elementFromPoint(window.innerWidth * p[0], window.innerHeight * p[1]); } catch (e) { /* nada */ }
    if (!el || el === document.documentElement || el === document.body) return null;
    if (el.closest && el.closest('ytm-pivot-bar-renderer')) return null;
    return el;
  }

  function sumiu(el) {
    return !el.isConnected || el.getClientRects().length === 0;
  }

  function desarmar() {
    armada = null;
    if (obsTroca) { obsTroca.disconnect(); obsTroca = null; }
  }

  function conferirTroca() {
    if (!armada) return;
    if (Date.now() > armada.ate) { desarmar(); return; }
    var validos = 0, foram = 0;
    for (var i = 0; i < armada.marcas.length; i++) {
      var el = armada.marcas[i];
      if (!el) continue;
      validos++;
      if (sumiu(el)) foram++;
    }
    var trocou;
    if (validos) trocou = foram * 2 > validos;
    else trocou = PONTOS.some(function (p) { return !!elementoNoPonto(p); }); // tela vazia: veio conteúdo
    if (!trocou) return;
    desarmar();
    prepararAba();
  }

  // ------------------------------------------------------------------ página nova completa (versão 18)
  // Na gravação da v16, a página nova chegava incompleta e as coisas surgiam no meio da subida: a engrenagem
  // 1 quadro depois, a foto do perfil 2 quadros depois e as miniaturas como blocos cinza por 2 a 4 quadros.
  // No app oficial tudo já está lá no 1º quadro. Então a página nova fica parada no ponto de partida,
  // invisível (como os 1 ou 2 quadros escuros do app oficial), até as imagens à vista estarem carregadas e
  // decodificadas e o YouTube passar um quadro inteiro sem pôr nada novo; só aí a subida começa.
  // Limite: 120 ms. Com a internet lenta, sobe assim mesmo (melhor que a tela escura demorar).
  var ESPERA_COMPLETA_MS = 120;
  var preparo = null;

  function imagensAVista() {
    var lista = [];
    for (var k = 0; k < pecas.length; k++) {
      var imgs = pecas[k].querySelectorAll('img');
      for (var i = 0; i < imgs.length; i++) {
        var r = imgs[i].getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        if (r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) continue;
        lista.push(imgs[i]);
      }
    }
    return lista;
  }

  function cancelarPreparo() {
    if (!preparo) return;
    if (preparo.obs) preparo.obs.disconnect();
    preparo = null;
    var raiz = document.documentElement;
    if (raiz) raiz.classList.remove('ld-aba-espera');
    cancelarRecalculo();
    limparPecas();
  }

  function prepararAba() {
    cancelarPreparo();
    fimAba();
    var raiz = document.documentElement;
    aplicarPecas();
    raiz.classList.add('ld-aba-espera'); // aplicado antes de a tela ser desenhada: a página nova não aparece
    var p = preparo = { desde: performance.now(), mexeu: true, decod: null, pronto: false, obs: null };
    try {
      // o que o YouTube põe na tela durante a espera também fica escondido, já no mesmo quadro
      p.obs = new MutationObserver(function (lista) {
        var tipo = tipoDeMudanca(lista);
        // "quieto" (pronto para subir) olha só elementos novos: classes e estilos mudam o tempo todo
        if (tipo === 'novos') { p.mexeu = true; cancelarRecalculo(); aplicarPecas(); }
        else if (tipo === 'attr') recalcularNoQuadro(null);
      });
      // imagens: conferidas a cada quadro
      p.obs.observe(document.body, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'style', 'class'],
      });
    } catch (e) { p.obs = null; }

    function soltar() {
      if (preparo !== p) return;
      if (p.obs) p.obs.disconnect();
      preparo = null;
      // no mesmo quadro: sai da espera e começa a subida do mesmíssimo ponto (41 dp abaixo)
      raiz.classList.remove('ld-aba-espera');
      animarAba();
    }

    requestAnimationFrame(function passo() {
      if (preparo !== p) return;
      if (performance.now() - p.desde >= ESPERA_COMPLETA_MS) { soltar(); return; }
      var quieto = !p.mexeu;
      p.mexeu = false;
      var imgs = imagensAVista();
      var faltam = imgs.some(function (im) { return !im.complete || !im.naturalWidth; });
      if (faltam) {
        p.decod = null;
        p.pronto = false;
      } else if (!p.decod || p.decod.imgs.length !== imgs.length ||
          imgs.some(function (im, i) { return im !== p.decod.imgs[i]; })) {
        // todas carregadas: decodifica já (se o YouTube trocar alguma, decodifica de novo)
        var d = { imgs: imgs };
        p.decod = d;
        p.pronto = false;
        Promise.all(imgs.map(function (im) {
          try { return im.decode().catch(function () {}); } catch (e) { return null; }
        })).then(function () { if (p.decod === d) p.pronto = true; });
      }
      // sobe no quadro em que está tudo pronto e o YouTube passou o quadro anterior sem pôr nada novo
      if (!faltam && quieto && p.pronto) { soltar(); return; }
      requestAnimationFrame(passo);
    });
  }

  function armarTroca() {
    if (!document.body) return;
    var reduzir = false;
    try { reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* nada */ }
    if (reduzir) return;
    desarmar();
    cancelarPreparo();
    fimAba(); // toque no meio de uma subida: a página atual fica no lugar até a troca
    armada = { marcas: PONTOS.map(elementoNoPonto), ate: Date.now() + ESPERA_MS };
    try {
      // roda depois de cada mudança e antes de a tela ser desenhada: o 1º quadro da página nova já anima
      obsTroca = new MutationObserver(conferirTroca);
      obsTroca.observe(document.documentElement, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'style', 'class'],
      });
    } catch (e) { desarmar(); }
  }

  // Toque numa aba da barra de baixo: arma a troca (fase de captura, antes do código do YouTube).
  // Pelo pointerup (vem mesmo se o YouTube cancelar o click do toque) e pelo click, sem repetir.
  var ultimoToqueAba = { item: null, em: 0 };
  function aoTocarAba(ev) {
    if (ev.button > 0 || !ev.target || !ev.target.closest) return;
    var item = ev.target.closest('ytm-pivot-bar-item-renderer');
    if (!item) return;
    var agora = Date.now();
    // o click que vem logo depois do pointerup do mesmo toque
    if (ev.type === 'click' && ultimoToqueAba.item === item && agora - ultimoToqueAba.em < 600) return;
    ultimoToqueAba = { item: ev.type === 'pointerup' ? item : null, em: agora };
    if (item.getAttribute('aria-selected') === 'true' || item.querySelector('[aria-selected="true"]')) return;
    var destino = abaDoBotao(item);
    if (destino >= 0 && destino === ordemAba(location.pathname)) return; // já está nesta aba
    armarTroca();
  }
  window.addEventListener('pointerup', aoTocarAba, true);
  window.addEventListener('click', aoTocarAba, true);

  // Voltar do celular de uma aba para outra: a mesma animação.
  var caminhoAba = location.pathname;
  ['pushState', 'replaceState'].forEach(function (nome) {
    var original = history[nome];
    if (typeof original !== 'function') return;
    history[nome] = function () {
      var r = original.apply(this, arguments);
      caminhoAba = location.pathname;
      return r;
    };
  });
  window.addEventListener('popstate', function () {
    var de = caminhoAba;
    caminhoAba = location.pathname;
    var a = ordemAba(de);
    var b = ordemAba(caminhoAba);
    if (a >= 0 && b >= 0 && a !== b) armarTroca();
  });
})();
