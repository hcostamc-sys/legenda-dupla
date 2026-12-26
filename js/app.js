// app.js — estado, telas, eventos. Liga legendas, tradução, player, gestos e armazenamento.
// PLANO.md seções 7 a 11 e 15 (interface enxuta e tradução automática, 22/11/2026).

import {
  tituloDoArquivo, chaveTitulo, titulosParecidos, lerLink, lerArquivoLegenda, lerArquivoLegendaDupla, sugerirPapeis,
  processar, falaNoTempo, navegar, JANELA_NAVEGACAO_MS, tempoDestinoFolga, FOLGA_MIN, FOLGA_MIN_FRASES, FOLGAS_MAX, limparPalavra, formatarTempo, formatarNumero, LIMITE_BYTES,
  MSG_LINK_INVALIDO, decidirPapeis, detectarIdioma, NOMES_IDIOMAS, palavrasParaPontuar,
} from './legendas.js';
import {
  PACOTES, pacoteDoIdioma, pontuacaoSuportada, estadoPacote, baixarPacote, apagarPacote, pontuarPalavras, tamanhoDownload,
  arquivosDoPacote, instalarArquivosBaixados,
} from './modelos.js';
import {
  textosPendentes, aplicarMapa, traduzirTodos, detectarIdiomaTexto, significadoPalavra, testarChaveGemini, limparChave, sentidosIA,
  buscarComentariosIA, termosParecidosIA,
} from './traducao.js';
import {
  listaIdiomas, nomeIdioma, nomeCodigoIdioma, idiomaDoSistema, idiomaInterface, codigoTradutor, mesmoIdioma, urlDicionario,
} from './idiomas.js';
import { iniciarI18n, t } from './i18n.js';
import { criarPlayer, MSG_API } from './player.js';
import { lerTimedText, infoUrl, faixaSugerida } from './timedtext.js';
import { urlBusca, misturarFiltros, OPCOES_FILTROS } from './busca.js';
import { ligarGestos, TOQUE_MAX_MS } from './gestos.js';
import { criarVoz } from './voz.js';
import { mudouMidia, lerComandoMidia, destinoMidia } from './midia.js';
import { linkCompartilhar, lerCanal, lerCurtida, textoErroCanal } from './canal.js';
import { lerFormato, sobraDoVideo } from './tela-cheia.js';
import { lerQualidades, opcaoQueVale, rotuloAutomatico } from './qualidade.js';
import {
  abreviarNumero, textoEstadoComentarios, dataCurta, inicialAutor, corAutor,
  buscarSimples, trechoComDestaque, lotesNovos, primeirosDaFila, juntarAchados, ordenarAchados, somarOrdem, textoBuscaIA,
  textoLendo, textoLendoBusca, textoLido, textoLeituraParada, leituraBate, textoHaQuanto,
  proximaCurtida, textoCurtidas, textoInicialResposta, podeEnviarComentario, textoErroAcao,
} from './comentarios.js';
import { testarChaveYoutube, lerPelaChave, voltaDaCota, FICHA_CHAVE } from './comentarios-oficial.js';
import {
  carregarAjustes, salvarAjustes, salvarVideo, AJUSTES_PADRAO, obterVideo, listarVideos,
  apagarVideo, montarBackup, importarBackup, estaSoNaMemoria, carregarChaveIA, salvarChaveIA, apagarChaveIA,
  carregarChaveYoutube, salvarChaveYoutube, apagarChaveYoutube,
  carregarTempoAssistido, somarTempoAssistido, totaisPorPeriodo, formatarTempoAssistido, guardarLeitura, obterLeitura,
} from './armazenamento.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const MOCK = new URLSearchParams(location.search).get('mock') === '1';
// Testes (?mock=1): a explicação dos gestos só aparece com ?gestos=1 (os outros testes vão direto ao vídeo).
const GESTOS_MOCK = new URLSearchParams(location.search).get('gestos') === '1';

// Dentro do app Android (?app=android na primeira abertura): a legenda vem do próprio YouTube
// (PLANO.md 15.10). Fica guardado na sessão, porque o endereço perde os parâmetros depois.
const ANDROID = (() => {
  try {
    if (new URLSearchParams(location.search).get('app') === 'android') sessionStorage.setItem('ld.android', '1');
    return sessionStorage.getItem('ld.android') === '1';
  } catch {
    return new URLSearchParams(location.search).get('app') === 'android';
  }
})();

// Versão do app Android (parâmetro ?apk=). A busca no YouTube precisa da versão 3 ou mais nova.
const APK = (() => {
  try {
    const v = new URLSearchParams(location.search).get('apk');
    if (v) sessionStorage.setItem('ld.apk', v);
    return Number(sessionStorage.getItem('ld.apk')) || 0;
  } catch {
    return Number(new URLSearchParams(location.search).get('apk')) || 0;
  }
})();

// App Android versão 4 ou mais nova (22/11/2026): o YouTube é a tela inicial do app, a legenda vem só
// do YouTube (sem arquivos) e há botão "Pular anúncio". Esta página vira o player e a lista "Meus vídeos".
const APP_NOVO = ANDROID && APK >= 4;

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Valores fixos (antes eram ajustes; saíram do menu para deixá-lo simples).
// Ao avançar, retroceder ou repetir, a folga antes da fala acompanha o silêncio antes dela
// (tempoDestinoFolga, em legendas.js; versão 20). Só a folga máxima é ajuste.
// Descrições de sons ([Music], [Applause], [Música]...) sempre saem, de qualquer legenda e da tradução.
const OPCOES_PROCESSAR = { modoFrases: 'auto', esconderMarcacoes: true };
const opcoesProcessar = () => ({ ...OPCOES_PROCESSAR, usarModelo: S.ajustes.pontuacaoModelo });

// ============================================================ estado

// Idioma do celular: é o padrão da tradução (até a pessoa escolher outro na lista).
const IDIOMA_SISTEMA = idiomaDoSistema();
const IDIOMA_UI = idiomaInterface();

function ajustesIniciais() {
  const a = carregarAjustes();
  if (!a.destinoManual) a.destino = IDIOMA_SISTEMA;
  return a;
}

const S = {
  ajustes: ajustesIniciais(),
  // internet: online (último aviso do aparelho), travadoDesde (vídeo querendo tocar e o tempo parado),
  // cutucadas (pedidos do trecho de novo), recarregar (o player deu erro sem internet), reabrir (nem carregou)
  // gracaAte: depois de voltar ao app, um tempo sem aviso (o player retoma e o Android confirma a internet).
  rede: { online: navigator.onLine !== false, andandoEm: 0, ultimoT: -1, travadoDesde: 0, ultimaCutucada: 0, cutucadas: 0, querTocar: false, recarregar: false, reabrir: null, gracaAte: 0, aposSalto: false, abrindoDesde: 0, naAbertura: false },
  // vídeo aberto
  registro: null,
  unidades: [],
  frases: false,
  automatica: false,
  pontuada: false,
  pontuadaModelo: false, // a legenda na tela usa a pontuação melhorada (modelo)
  // pontuação melhorada: { reg, ctrl, feitas, total } enquanto o modelo trabalha
  modelo: null,
  pacotes: {}, // estado de cada pacote: 'pronto' | 'ausente'
  download: null, // { id, feitos, total, ctrl, nativo?, instalando? } | { id, erro }
  player: null,
  pronto: false,
  primeiroPlay: false,
  inicio: 0,
  exibida: -2, // índice mostrado na caixa
  exibidaTrad: null,
  memoriaNav: null,
  alvoNav: null,
  saltoEm: 0,
  assistido: { pendente: 0, ultimo: 0 }, // P08: ms tocando ainda não gravados; último quadro que contou
  // P28: laço de 1 s com a página escondida (app fora da tela ou tela apagada) e o vídeo seguindo; `midia` = último
  // aviso mandado à notificação (com `em`, o instante dele; null = nenhum). P29: `pausaSistema` = o Android pausou o
  // áudio tratado (ligação, outro app tocando); se ele devolver o som, o vídeo volta a tocar.
  lacoFundo: 0,
  fundo: { midia: null, appFora: false, escondida: false, pausaSistema: false },
  loop: { ligado: false, alvo: null }, // loop da fala atual
  // Dedo segurando a legenda: { alvo: índice da fala } repete até soltar (pedido do Heric, 29/11/2026).
  // null = não está segurando. Não mexe em S.loop.
  segurandoFala: null,
  ab: { a: null, b: null }, // trecho A–B (índices das falas)
  marcandoAB: null, // null | 'a' | 'b': na tela de escolha do A–B, o próximo toque marca esse ponto
  abTocava: false, // o vídeo tocava quando a tela do A–B abriu
  abAvisoTimer: 0, // some com o aviso de B inválido
  abHistorico: false, // a tela do A–B pôs uma entrada no histórico (para o voltar do celular)
  velConfirmada: 1,
  velPedida: null,
  velArrastando: false, // dedo na barra de velocidade (versão 22)
  rapido: null, // segurando o dedo no vídeo: { pausarAoSoltar, controles } enquanto anda em 2×
  velFina: false, // gancho v5 do app Android: velocidades de 0,05 em 0,05
  tocandoLogico: false, // 1, ou 3 (carregando) logo depois de 1
  ajustouVelInicio: false,
  tituloConferido: false,
  raf: 0,
  ultimoProgresso: 0,
  ultimoSalvamento: 0,
  arrastandoBarra: false,
  telaLigada: null,
  formatoVideo: 0, // P35: largura ÷ altura da imagem (gancho v8, app 42+); 0 = não se sabe, vale 16:9
  // P43: qualidade da imagem. escolha: 'melhor' (todo vídeo começa assim), 'auto' ou o id de uma opção, e vale só para
  // o vídeo aberto (`video`); lista e atual (a do momento) vêm do gancho v9.
  qualidade: { video: '', escolha: 'melhor', lista: [], atual: '' },
  vindoDaBiblioteca: false,
  // tradução automática
  trad: { estado: 'ocioso', feitos: 0, total: 0, controle: null },
  // formulário
  escolha: { estudo: null, traducao: null },
  // legenda pega do YouTube (app Android)
  yt: novoEstadoYt(),
  // anúncio do YouTube (avisado pelo gancho do app Android)
  anuncio: { ativo: false, pulavel: false, x: 0, y: 0, w: 0, h: 0 },
};

// Voz mais clara (app Android, versão 24): áudio tratado no celular tocando junto com o vídeo (js/voz.js).
const PARAMS_VOZ = new URLSearchParams(location.search);
const voz = criarVoz({
  disponivel: () => (ANDROID && APK >= 24 && !!window.LDNativo) || (MOCK && PARAMS_VOZ.get('mockVoz') === '1'),
  podeAnalisar: () => ANDROID && APK >= 27 && !!window.LDNativo, // P09: nota da qualidade do áudio
  ajustes: () => S.ajustes,
  salvar: () => salvar(),
  player: () => S.player,
  registro: () => S.registro,
  salvarRegistro: (reg) => salvarVideo(reg),
  anuncio: () => S.anuncio.ativo,
  carregando: () => !!(S.yt.preparando || S.yt.fase),
  velocidade: () => S.velConfirmada || 1,
  mandar: (msg) => mandarAoApp(msg),
  toast: (msg, ms) => toast(msg, ms),
  dialogo: (op) => dialogo(op),
  naTelaDoVideo: () => !$('#tela-assistir').hidden,
  aoPausarSistema: () => pausaDoSistema(), // P29: ligação ou outro app tocando
  aoVoltarSistema: () => voltaDoSistema(),
  // Testes (?mock=1&mockVozArquivo=...): um arquivo de áudio qualquer no lugar do entregue pelo app.
  urlArquivo: (id, arquivo) => (MOCK && PARAMS_VOZ.get('mockVozArquivo')) || new URL(`./__ld_voz/${id}/${arquivo}`, location.href).href,
  diag: (texto) => diag(texto),
});

/**
 * fase: null | 'procurando' (vídeo toca sem som até o player informar as legendas) | 'escolhendo' |
 * 'baixando' | 'sem' (o vídeo não tem legenda) | 'erro' | 'parado' (o vídeo não começou).
 * preparando: o vídeo está tocando sem som por causa da legenda; retorno: { tempo, tocava } para depois.
 */
function novoEstadoYt() {
  return {
    estado: 'ocioso', faixa: null, capturas: new Map(), tentativas: 0, timer: 0, trocando: false,
    fase: null, preparando: false, retorno: null, geracao: 0,
    // gancho do app (dentro do player): última lista de faixas (inclui as automáticas) e diagnóstico
    gancho: null, vistoGancho: false, diag: [], baixou: [], inicioDiag: performance.now(),
  };
}

/** Linha do diagnóstico (botão "Copiar diagnóstico" quando a legenda não vem). */
function diag(texto) {
  const d = S.yt.diag;
  d.push(`${((performance.now() - S.yt.inicioDiag) / 1000).toFixed(1)} s · ${texto}`);
  if (d.length > 80) d.splice(0, d.length - 80);
}

// ============================================================ utilidades de interface

let timerToast = null;
function toast(msg, ms = 2600) {
  const el = $('#toast');
  el.textContent = msg;
  posicionarToast(el);
  el.hidden = false;
  el.classList.remove('visivel');
  void el.offsetWidth; // reinicia a animação de entrada
  el.classList.add('visivel');
  clearTimeout(timerToast);
  timerToast = setTimeout(() => { el.classList.remove('visivel'); el.hidden = true; }, ms);
}

/**
 * Na tela do vídeo, o aviso fica logo acima dos botões (antes ficava em cima deles).
 * Nas outras telas, perto da borda de baixo.
 */
function posicionarToast(el) {
  el.style.bottom = '';
  // P26: com a janela de comentários aberta, o aviso fica logo acima do rodapé dela (campo de escrever).
  const rodape = !$('#tela-comentarios').hidden && $('#comentarios-rodape');
  if (rodape) {
    const topo = rodape.getBoundingClientRect().top;
    if (topo > 0 && topo < window.innerHeight) el.style.bottom = `${Math.round(window.innerHeight - topo + 10)}px`;
    return;
  }
  const barra = $('#barra-botoes');
  if ($('#tela-assistir').hidden || !barra || document.body.classList.contains('imersivo')) return;
  const topo = barra.getBoundingClientRect().top;
  if (topo > 0 && topo < window.innerHeight) el.style.bottom = `${Math.round(window.innerHeight - topo + 10)}px`;
}

// Ícone de velocidade (não há botão de velocidade na barra para copiar o desenho).
const ICONE_VELOCIDADE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.38 8.57l-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1 10 10 0 0 0-.27-10.44zm-9.79 6.84a2 2 0 0 0 2.83 0l5.66-8.49-8.49 5.66a2 2 0 0 0 0 2.83z"/></svg>';

let timerSelo = null;
/**
 * Selo dos botões de controle (loop, A–B, tradução, lista, velocidade): aparece no meio do vídeo,
 * no estilo do app (ícone âmbar do próprio botão + texto). desligado: ícone apagado.
 * icone: seletor do botão (o desenho dele é copiado) ou o SVG pronto.
 */
function selo(msg, ms = 1300, icone = '', desligado = false) {
  const el = $('#selo-controle');
  if (!el || $('#tela-assistir').hidden) { toast(msg, ms); return; }
  const caixa = el.querySelector('.selo-icone');
  caixa.textContent = '';
  if (icone.startsWith('<')) caixa.innerHTML = icone;
  else {
    const svg = icone ? $(icone)?.querySelector('svg') : null;
    if (svg) caixa.appendChild(svg.cloneNode(true));
  }
  caixa.hidden = !caixa.firstChild;
  el.querySelector('.selo-texto').textContent = msg;
  el.classList.toggle('desligado', !!desligado);
  el.classList.toggle('longo', msg.length > 34);
  el.classList.remove('visivel');
  void el.offsetWidth;
  el.classList.add('visivel');
  clearTimeout(timerSelo);
  timerSelo = setTimeout(() => el.classList.remove('visivel'), ms);
}

// ============================================================ transições (entrada pelo CSS; saída aqui)

const REDUZIR_MOVIMENTO = (() => {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
})();

/** Mostra um elemento (cancela a saída animada, se ela estava em andamento). A entrada é animada pelo CSS. */
function mostrarComAnimacao(el) {
  if (!el) return;
  if (el._saida) { clearTimeout(el._saida); el._saida = 0; }
  el.classList.remove('saindo');
  el.hidden = false;
}

/** Esconde com a animação de saída (.saindo no CSS) e só depois põe hidden. */
function esconderComAnimacao(el, ms = 200) {
  if (!el || el.hidden || el._saida) return;
  if (REDUZIR_MOVIMENTO) { el.hidden = true; return; }
  el.classList.add('saindo');
  el._saida = setTimeout(() => {
    el._saida = 0;
    el.classList.remove('saindo');
    el.hidden = true;
  }, ms);
}

/** Saindo (animação de saída em andamento) conta como fechado. */
function aberto(el) {
  return !!el && !el.hidden && !el._saida;
}

let timerRetorno = null;
// Ícones de retroceder e avançar (os mesmos da explicação dos gestos).
const SVG_RETROCEDER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z"/></svg>';
const SVG_AVANCAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z"/></svg>';

/** Aviso rápido no meio do vídeo depois de um gesto. acao 'voltar' ou 'avancar' põe o ícone. */
function mostrarRetorno(texto, acao = '') {
  const el = $('#retorno-gesto');
  el.textContent = '';
  const rotulo = document.createElement('span');
  rotulo.textContent = texto;
  if (acao === 'voltar' || acao === 'avancar') {
    const ic = document.createElement('span');
    ic.className = 'retorno-icone';
    ic.innerHTML = acao === 'voltar' ? SVG_RETROCEDER : SVG_AVANCAR;
    if (acao === 'voltar') el.append(ic, rotulo); else el.append(rotulo, ic);
  } else {
    el.append(rotulo);
  }
  el.classList.add('visivel');
  clearTimeout(timerRetorno);
  timerRetorno = setTimeout(() => el.classList.remove('visivel'), 500);
}

function vibrar() {
  try { navigator.vibrate?.(15); } catch { /* nada */ }
}

/** Diálogo da própria página (sem alert/confirm/prompt). */
function dialogo({ texto, ok = 'OK', cancelar = 'Cancelar', campo = null, caixa = null }) {
  return new Promise((resolve) => {
    const d = $('#dialogo');
    $('#dialogo-texto').textContent = texto;
    const extra = $('#dialogo-extra');
    extra.textContent = '';
    let input = null;
    let check = null;
    if (campo !== null) {
      input = document.createElement('input');
      input.type = 'text';
      input.value = campo;
      input.setAttribute('aria-label', texto);
      extra.appendChild(input);
    }
    if (caixa) {
      const label = document.createElement('label');
      label.className = 'ajuste ajuste-check';
      check = document.createElement('input');
      check.type = 'checkbox';
      label.append(check, document.createTextNode(' ' + caixa));
      extra.appendChild(label);
    }
    $('#dialogo-ok').textContent = ok;
    const btnCancelar = $('#dialogo-cancelar');
    btnCancelar.textContent = cancelar;
    btnCancelar.hidden = cancelar === null;
    d.hidden = false;
    (input || $('#dialogo-ok')).focus();
    const fim = (confirmou) => {
      d.hidden = true;
      $('#dialogo-ok').onclick = null;
      btnCancelar.onclick = null;
      d.onkeydown = null;
      resolve({ ok: confirmou, valor: input ? input.value : null, marcado: check ? check.checked : false });
    };
    $('#dialogo-ok').onclick = () => fim(true);
    btnCancelar.onclick = () => fim(false);
    d.onkeydown = (ev) => {
      if (ev.key === 'Escape') fim(false);
      if (ev.key === 'Enter' && input) fim(true);
    };
  });
}

// ============================================================ aparência

/**
 * Tamanho das letras enquanto a barra do Ajustes está sendo arrastada (versão 15): a legenda já mostra o
 * tamanho novo, mas ele só é salvo depois de a pessoa confirmar na janela de pergunta. null = sem prévia.
 */
let fontePrevia = null;
/** Tamanho salvo antes de começar a arrastar a barra (para voltar a ele se a pessoa cancelar). */
let fonteAntesDaPrevia = null;

function fonteAtual() {
  return fontePrevia ?? S.ajustes.fonteL1;
}

function aplicarAparencia() {
  const raiz = document.documentElement.style;
  const f = fonteAtual();
  raiz.setProperty('--fonte-l1', `${f}px`);
  raiz.setProperty('--fonte-l2', `${Math.round(f * 0.85)}px`);
  ajustarEscala();
}

function salvar() {
  salvarAjustes(S.ajustes);
}

// ============================================================ biblioteca: formulário

function textoSemTraducao() {
  const d = S.ajustes.destino;
  return d === 'nao' ? 'Nenhum arquivo escolhido.' : `Sem arquivo: o app traduz sozinho (${nomeIdioma(d)}).`;
}

function validarFormulario() {
  const texto = $('#campo-link').value;
  const link = lerLink(texto);
  const msg = $('#msg-link');
  if (texto.trim() && !link) {
    msg.textContent = MSG_LINK_INVALIDO;
    msg.className = 'msg msg-erro';
  } else if (msg.classList.contains('msg-erro')) {
    msg.textContent = '';
    msg.className = 'msg';
  }
  // No app Android basta o link: a legenda vem do YouTube.
  $('#btn-abrir').disabled = !(link && (S.escolha.estudo || ANDROID));
}

/** Idioma da tradução: o da tradução automática (ou português, se ela estiver desligada). */
function idiomaAlvo() {
  const d = S.ajustes.destino;
  return d === 'nao' ? IDIOMA_SISTEMA : d;
}

/** Idioma de origem para o tradutor: o da legenda estudada (vinda do YouTube) ou o dos ajustes. */
function idiomaOrigem() {
  const c = codigoTradutor(S.registro?.estudo?.idioma || '');
  return c || S.ajustes.idioma || 'auto';
}

function mostrarEscolha(papel) {
  const el = $(papel === 'estudo' ? '#info-estudo' : '#info-traducao');
  const e = S.escolha[papel];
  if (e) {
    const n = e.falas.length;
    const parte = e.dupla ? (papel === 'estudo' ? ' (parte do idioma estudado)' : ' (parte da tradução)') : '';
    const idioma = e.idioma ? `${NOMES_IDIOMAS[e.idioma]} · ` : '';
    el.textContent = `${e.arquivo}${parte} — ${idioma}${n.toLocaleString('pt-BR')} ${n === 1 ? 'fala lida' : 'falas lidas'}`;
    el.className = 'info-arquivo ok';
  } else {
    el.textContent = papel === 'traducao' && S.escolha.estudo ? textoSemTraducao() : 'Nenhum arquivo escolhido.';
    el.className = 'info-arquivo';
  }
}

function mostrarErroArquivo(papel, arquivo, erro) {
  const el = $(papel === 'estudo' ? '#info-estudo' : '#info-traducao');
  el.textContent = `${arquivo}: ${erro}`;
  el.className = 'info-arquivo erro';
}

async function lerArquivo(file, dupla = false) {
  if (file.size > LIMITE_BYTES) return { arquivo: file.name, erro: 'Arquivo grande demais (limite de 5 MB).' };
  try {
    const buf = await file.arrayBuffer();
    if (dupla) {
      const r = lerArquivoLegendaDupla(buf, idiomaAlvo(), S.ajustes.idioma);
      if (r.erro) return { arquivo: file.name, erro: r.erro };
      return { arquivo: file.name, estudo: r.estudo, traducao: r.traducao, idiomaEstudo: r.idiomaEstudo, idiomaTraducao: r.idiomaTraducao };
    }
    const r = lerArquivoLegenda(buf);
    if (r.erro) return { arquivo: file.name, erro: r.erro };
    return { arquivo: file.name, falas: r.falas };
  } catch {
    return { arquivo: file.name, erro: 'Não consegui ler esse arquivo.' };
  }
}

function definirEscolha(papel, r) {
  S.escolha[papel] = r && !r.erro ? { arquivo: r.arquivo, falas: r.falas, idioma: detectarIdioma(r.falas) } : null;
  mostrarEscolha(papel);
  if (r?.erro) mostrarErroArquivo(papel, r.arquivo, r.erro);
}

/**
 * Com as duas legendas escolhidas, decide sozinho qual é a estudada e qual é a tradução,
 * pelo idioma do texto (não pelo botão usado nem pela ordem). Mostra o resultado.
 */
function organizarPapeis() {
  const { estudo, traducao } = S.escolha;
  if (!estudo || !traducao) {
    // Só uma legenda, e ela já está no idioma da tradução: falta a do idioma estudado.
    const so = estudo || traducao;
    if (so && so.idioma && so.idioma === idiomaAlvo() && !so.dupla) {
      avisarLink(`Esse arquivo está em ${NOMES_IDIOMAS[so.idioma]}. Escolha também a legenda do idioma que você estuda.`);
    }
    if (!estudo && traducao) {
      // Só veio a tradução: ela passa a ser a legenda principal até chegar a outra.
      S.escolha = { estudo: traducao, traducao: null };
      mostrarAmbas();
    }
    return;
  }
  const d = decidirPapeis(estudo, traducao, idiomaAlvo(), S.ajustes.idioma);
  if (d.conflito) {
    S.escolha.traducao = null;
    mostrarAmbas();
    mostrarErroArquivo('traducao', traducao.arquivo, `os dois arquivos estão em ${NOMES_IDIOMAS[d.idiomaA]}. Escolha a legenda em ${nomeIdioma(idiomaAlvo())} ou deixe vazio para o app traduzir.`);
    return;
  }
  if (d.trocar) {
    S.escolha.estudo = traducao;
    S.escolha.traducao = estudo;
  }
  mostrarAmbas();
}

function mostrarAmbas() {
  mostrarEscolha('estudo');
  mostrarEscolha('traducao');
}

async function receberArquivos(lista, papel) {
  const arquivos = Array.from(lista || []);
  if (!arquivos.length) return;
  if (arquivos.length > 2) toast('Escolha no máximo dois arquivos. Usei os dois primeiros.');
  if (arquivos.length >= 2) {
    const dois = arquivos.slice(0, 2);
    const papeis = sugerirPapeis(dois.map((f) => f.name));
    const lidos = await Promise.all(dois.map((f) => lerArquivo(f)));
    definirEscolha('estudo', lidos[papeis.estudo]);
    definirEscolha('traducao', lidos[papeis.traducao]);
  } else {
    const lido = await lerArquivo(arquivos[0]);
    // Um arquivo da legenda dupla estava escolhido: trocar uma parte desfaz o par.
    for (const k of ['estudo', 'traducao']) if (S.escolha[k]?.dupla) S.escolha[k].dupla = false;
    // Os papéis são decididos pelo idioma, então o botão usado só desempata:
    // mesmo idioma de um arquivo já escolhido → substitui esse; senão → vai para o lugar vazio.
    const idioma = lido.erro ? '' : detectarIdioma(lido.falas);
    const { estudo, traducao } = S.escolha;
    let alvo;
    if (idioma && estudo?.idioma === idioma) alvo = 'estudo';
    else if (idioma && traducao?.idioma === idioma) alvo = 'traducao';
    else if (!estudo) alvo = 'estudo';
    else if (!traducao) alvo = 'traducao';
    else alvo = papel || 'traducao';
    definirEscolha(alvo, lido);
    if (alvo === 'estudo' && !S.escolha.traducao) mostrarEscolha('traducao');
  }
  // Os erros de leitura ficam na tela; sem erro, o app arruma os papéis pelo idioma.
  const comErro = $$('.info-arquivo.erro').length > 0;
  if (!comErro) organizarPapeis();
  validarFormulario();
  await preencherLinkAutomatico();
}

async function receberDupla(lista) {
  const file = Array.from(lista || [])[0];
  if (!file) return;
  const r = await lerArquivo(file, true);
  if (r.erro) {
    S.escolha = { estudo: null, traducao: null };
    mostrarAmbas();
    mostrarErroArquivo('estudo', r.arquivo, r.erro);
    validarFormulario();
    return;
  }
  S.escolha.estudo = { arquivo: r.arquivo, falas: r.estudo, dupla: true, idioma: r.idiomaEstudo || '' };
  S.escolha.traducao = { arquivo: r.arquivo, falas: r.traducao, dupla: true, idioma: r.idiomaTraducao || '' };
  mostrarAmbas();
  validarFormulario();
  await preencherLinkAutomatico();
}

/** Link de um vídeo no formato que o campo mostra. */
function linkDoVideo(id, inicioSeg = 0) {
  return `https://www.youtube.com/watch?v=${id}${inicioSeg ? `&t=${inicioSeg}s` : ''}`;
}

function avisarLink(texto, tipo = 'msg-alerta') {
  const msg = $('#msg-link');
  msg.textContent = texto;
  msg.className = `msg ${tipo}`;
}

/**
 * Sem link no campo: 1) procura na biblioteca um vídeo com o mesmo título do arquivo;
 * 2) usa o link que estiver copiado (o mesmo que foi colado no DownSub).
 */
async function preencherLinkAutomatico() {
  if (lerLink($('#campo-link').value)) return;
  const nome = S.escolha.estudo?.arquivo || S.escolha.traducao?.arquivo;
  if (!nome) return;
  const chave = chaveTitulo(tituloDoArquivo(nome));
  if (chave) {
    const videos = await listarVideos();
    const bate = (c) => c && chaveTitulo(c) === chave;
    // Primeiro pelo nome dos arquivos já usados; se não decidir, pelo título do vídeo.
    let achados = videos.filter((v) => bate(tituloDoArquivo(v.estudo?.arquivo)) || bate(tituloDoArquivo(v.traducao?.arquivo)));
    if (achados.length !== 1) achados = videos.filter((v) => bate(v.titulo));
    if (achados.length === 1) {
      const v = achados[0];
      $('#campo-link').value = linkDoVideo(v.id);
      avisarLink(`Link preenchido: é o vídeo “${v.titulo || 'Vídeo ' + v.id}” da sua biblioteca.`);
      validarFormulario();
      return;
    }
  }
  try {
    const link = lerLink(await navigator.clipboard.readText());
    if (link) {
      $('#campo-link').value = linkDoVideo(link.videoId, link.inicioSeg);
      avisarLink('Link pego do que você copiou no YouTube. Ao abrir, o app confere se o título bate com as legendas.');
      validarFormulario();
      return;
    }
  } catch { /* sem permissão ou sem texto copiado */ }
  if (!$('#msg-link').textContent) avisarLink('Agora cole o link do vídeo (botão Colar).');
}

function limparFormulario() {
  $('#campo-link').value = '';
  S.escolha = { estudo: null, traducao: null };
  mostrarAmbas();
  $('#msg-link').textContent = '';
  $('#msg-link').className = 'msg';
  validarFormulario();
}

async function abrirDoFormulario() {
  if (ANDROID && ehShorts($('#campo-link').value)) { abrirShort($('#campo-link').value); return; }
  const link = lerLink($('#campo-link').value);
  if (!link || (!S.escolha.estudo && !ANDROID)) return;
  const existente = await obterVideo(link.videoId);
  const agora = new Date().toISOString();
  if (!S.escolha.estudo) {
    // App Android, só o link: vídeo já na biblioteca abre como está; vídeo novo pega a legenda do YouTube.
    const reg = existente ? { ...existente, abertoEm: agora } : {
      id: link.videoId, titulo: '', criadoEm: agora, abertoEm: agora, posicao: 0,
      estudo: null, traducao: null, ajusteEstudo: 0, ajusteTraducao: 0, traducaoAuto: null,
    };
    const inicio = link.inicioSeg > 0 ? link.inicioSeg : existente ? Math.max(0, reg.posicao - 2) : 0;
    if (existente) await salvarVideo(reg);
    limparFormulario();
    abrirVideo(reg, inicio);
    return;
  }
  const so = (e) => (e ? { arquivo: e.arquivo, falas: e.falas } : null);
  const estudo = so(S.escolha.estudo);
  const reg = {
    id: link.videoId,
    titulo: existente?.titulo || '',
    criadoEm: existente?.criadoEm || agora,
    abertoEm: agora,
    posicao: existente?.posicao || 0,
    estudo,
    traducao: so(S.escolha.traducao),
    ajusteEstudo: 0,
    ajusteTraducao: 0,
    // A tradução automática já feita continua valendo se a legenda estudada for a mesma.
    traducaoAuto: existente?.traducaoAuto && existente.estudo?.arquivo === estudo.arquivo ? existente.traducaoAuto : null,
  };
  const inicio = link.inicioSeg > 0 ? link.inicioSeg : existente ? Math.max(0, reg.posicao - 2) : 0;
  await salvarVideo(reg);
  limparFormulario();
  abrirVideo(reg, inicio);
}

async function colar() {
  try {
    const texto = await navigator.clipboard.readText();
    $('#campo-link').value = texto;
    validarFormulario();
    if (!lerLink(texto)) toast(MSG_LINK_INVALIDO);
  } catch {
    toast('Não consegui colar. Toque e segure no campo e escolha “Colar”.');
    $('#campo-link').focus();
  }
}

// ============================================================ biblioteca: lista

function fecharMenusItens() {
  $$('.menu-item-opcoes:not(.saindo)').forEach((m) => { // P42: some com animação
    m.classList.add('saindo');
    setTimeout(() => m.remove(), REDUZIR_MOVIMENTO ? 0 : 150);
  });
}

async function renderBiblioteca() {
  const ul = $('#lista-biblioteca');
  const videos = await listarVideos();
  ul.textContent = '';
  $('#biblioteca-vazia').hidden = videos.length > 0;
  for (const v of videos) {
    const li = document.createElement('li');
    li.className = 'item-bib';
    li.dataset.id = v.id;

    const abrir = document.createElement('button');
    abrir.type = 'button';
    abrir.className = 'abrir-item';
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.src = `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`;
    img.onerror = () => { img.style.visibility = 'hidden'; };
    const textos = document.createElement('div');
    textos.className = 'textos';
    const titulo = document.createElement('div');
    titulo.className = 'titulo';
    titulo.setAttribute('translate', 'no');
    titulo.textContent = v.titulo || `Vídeo ${v.id}`;
    const detalhe = document.createElement('div');
    detalhe.className = 'detalhe';
    let data = '';
    try { data = new Date(v.abertoEm).toLocaleDateString('pt-BR'); } catch { /* nada */ }
    detalhe.textContent = `parou em ${formatarTempo(v.posicao || 0)}${data ? ' · ' + data : ''}`;
    // Voz mais clara: "Voz clara", "Tratando 45%" ou "Na fila" (atualizado quando o app manda o estado)
    const seloVoz = document.createElement('span');
    seloVoz.className = 'selo-voz';
    seloVoz.textContent = voz.selo(v.id);
    seloVoz.hidden = !seloVoz.textContent;
    detalhe.appendChild(seloVoz);
    textos.append(titulo, detalhe);
    abrir.append(img, textos);
    abrir.addEventListener('click', async () => {
      const reg = await obterVideo(v.id);
      if (!reg) return;
      reg.abertoEm = new Date().toISOString();
      await salvarVideo(reg);
      abrirVideo(reg, Math.max(0, (reg.posicao || 0) - 2));
    });

    const menu = document.createElement('div');
    menu.className = 'menu-item';
    const btnMenu = document.createElement('button');
    btnMenu.type = 'button';
    btnMenu.className = 'btn-topo';
    btnMenu.textContent = '⋮';
    btnMenu.setAttribute('aria-label', `Opções de ${titulo.textContent}`);
    btnMenu.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const jaAberto = menu.querySelector('.menu-item-opcoes:not(.saindo)');
      fecharMenusItens();
      if (jaAberto) return;
      const op = document.createElement('div');
      op.className = 'menu-item-opcoes';
      const item = (rotulo, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = rotulo;
        b.addEventListener('click', (e) => { e.stopPropagation(); fecharMenusItens(); fn(); });
        op.appendChild(b);
      };
      item('Renomear', () => renomear(v.id));
      if (!APP_NOVO) item('Trocar legendas', () => trocarLegendas(v)); // no app: ⚙ Ajustes do vídeo
      item('Apagar', () => apagar(v));
      menu.appendChild(op);
    });
    menu.appendChild(btnMenu);
    li.append(abrir, menu);
    ul.appendChild(li);
  }
}

async function renomear(id) {
  const reg = await obterVideo(id);
  if (!reg) return;
  const r = await dialogo({ texto: 'Novo nome do vídeo:', campo: reg.titulo || '', ok: 'Salvar' });
  if (!r.ok) return;
  reg.titulo = r.valor.trim();
  await salvarVideo(reg);
  renderBiblioteca();
}

function trocarLegendas(v) {
  limparFormulario();
  $('#campo-link').value = `https://youtu.be/${v.id}`;
  const msg = $('#msg-link');
  msg.textContent = `Escolha as novas legendas para “${v.titulo || 'Vídeo ' + v.id}” e toque em Abrir vídeo.`;
  msg.className = 'msg msg-alerta';
  validarFormulario();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function apagar(v) {
  const r = await dialogo({ texto: `Apagar “${v.titulo || 'Vídeo ' + v.id}” da biblioteca?`, ok: 'Apagar' });
  if (!r.ok) return;
  await apagarVideo(v.id);
  if (voz.estado()?.videos?.[v.id]) voz.aoApagarVideo(v.id); // o áudio tratado dele também
  renderBiblioteca();
  toast('Vídeo apagado.');
}

// ============================================================ backup

function dataHoje() {
  const d = new Date();
  const dd = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
}

async function exportar() {
  try {
    const dados = await montarBackup(S.ajustes);
    const blob = new Blob([JSON.stringify(dados)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `legenda-dupla-backup-${dataHoje()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    const n = dados.videos.length;
    toast(`Backup salvo com ${n} ${n === 1 ? 'vídeo' : 'vídeos'}. Procure em Downloads.`);
  } catch {
    toast('Não consegui gerar o backup.');
  }
}

let importarAjustesJunto = false;
async function importar() {
  const r = await dialogo({
    texto: 'Escolha o arquivo de backup (.json) do Legenda Dupla.',
    ok: 'Escolher arquivo',
    caixa: 'Também importar ajustes',
  });
  if (!r.ok) return;
  importarAjustesJunto = r.marcado;
  $('#arq-importar').click();
}

async function aoEscolherBackup(file) {
  if (!file) return;
  try {
    const texto = await file.text();
    let dados;
    try { dados = JSON.parse(texto); } catch { throw new Error('Esse arquivo não é um backup do Legenda Dupla.'); }
    const r = await importarBackup(dados);
    if (importarAjustesJunto && r.ajustes) {
      S.ajustes = r.ajustes;
      salvar();
      aplicarAparencia();
    }
    const v = (n) => `${n} ${n === 1 ? 'vídeo' : 'vídeos'}`;
    let msg = `Importados ${v(r.novos)}, ${r.existiam} já ${r.existiam === 1 ? 'existia' : 'existiam'}.`;
    if (r.invalidos) msg += ` ${r.invalidos} com problema foram ignorados.`;
    toast(msg, 4000);
    renderBiblioteca();
  } catch (e) {
    const nossa = /^Esse arquivo não é um backup/.test(String(e?.message));
    if (!nossa) diag(`importar falhou: ${detalheErro(e)}`);
    toast(nossa ? `${e.message} Escolha o arquivo .json criado em Exportar biblioteca.` : 'Não consegui importar esse arquivo. Confira se é o .json criado em Exportar biblioteca e tente de novo.', 5000);
  }
}

// ============================================================ telas e histórico

// Troca entre Meus vídeos e o vídeo sem "piscada escura" (versão 14) e sem tela "fantasma" (versão 15):
// - dentro da página: a tela nova entra deslizando, inteira, por cima da antiga (View Transitions do Chrome;
//   css: vt-entra-direita). Abrir o vídeo: entra pela direita; voltar: Meus vídeos entra pela esquerda.
//   Na versão 14 as duas se dissolviam e a tela do vídeo aparecia meio transparente sobre a lista. Onde a
//   View Transitions não existir, a troca é na hora;
// - vindo do YouTube do app (abrir um vídeo, Meus vídeos): a troca aqui é na hora e quem anima é o app, que
//   espera o aviso "telaPronta" para a página já estar com a tela nova desenhada.

/** A próxima troca de tela é na hora e o app Android é avisado ("telaPronta"): ele faz a animação. */
let trocaDoApp = false;

/** Tela que uma transição em andamento ainda vai mostrar ('assistir' ou 'biblioteca'), ou null. */
let telaACaminho = null;

/** Troca de tela: na hora (avisando o app, se ele pediu) ou dissolvendo uma na outra. */
function trocarTela(mudar, destino, naHora) {
  const doApp = trocaDoApp;
  trocaDoApp = false;
  const animar = !naHora && !doApp && !REDUZIR_MOVIMENTO && !paginaEscondida()
    && typeof document.startViewTransition === 'function';
  if (!animar) {
    mudar();
    if (doApp) avisarTelaPronta();
    return;
  }
  telaACaminho = destino;
  const raiz = document.documentElement;
  raiz.dataset.troca = destino === 'assistir' ? 'avanca' : 'volta';
  const limpar = () => { if (!telaACaminho) delete raiz.dataset.troca; };
  try {
    const vt = document.startViewTransition(() => {
      if (telaACaminho === destino) telaACaminho = null;
      mudar();
    });
    vt.finished.then(limpar, limpar);
  } catch {
    telaACaminho = null;
    delete raiz.dataset.troca;
    mudar();
  }
}

/** Avisa o app Android que a tela nova já está na página (depois de desenhada). */
function avisarTelaPronta() {
  if (!ANDROID || !window.LDNativo) return;
  requestAnimationFrame(() => requestAnimationFrame(() => mandarAoApp({ acao: 'telaPronta' })));
}

function mostrarBiblioteca(naHora = false) {
  const mudar = () => {
    $('#tela-assistir').hidden = true;
    $('#tela-biblioteca').hidden = false;
    document.body.classList.remove('imersivo', 'faixa-visivel');
  };
  fecharPaineis();
  if (telaACaminho === 'biblioteca') return; // a transição em andamento já vai mostrar Meus vídeos
  const jaNela = $('#tela-assistir').hidden && !telaACaminho;
  trocarTela(mudar, 'biblioteca', naHora || jaNela);
}

function mostrarTelaAssistir() {
  const mudar = () => {
    $('#tela-biblioteca').hidden = true;
    $('#tela-assistir').hidden = false;
    atualizarImersivo();
  };
  if (telaACaminho === 'assistir') return; // a transição em andamento já vai mostrar o vídeo
  const jaNela = (!$('#tela-assistir').hidden || $('#tela-biblioteca').hidden) && !telaACaminho;
  trocarTela(mudar, 'assistir', jaNela);
}

function rota() {
  if (location.hash === '#assistir') {
    if (!S.registro) {
      history.replaceState(null, '', location.pathname + location.search + '#biblioteca');
      mostrarBiblioteca();
      renderBiblioteca();
    } else {
      mostrarTelaAssistir();
    }
  } else {
    if (APP_NOVO && S.registro) {
      // P36: sair do vídeo volta sempre ao YouTube, também se ele foi aberto em Meus vídeos.
      // O YouTube entra por cima desta tela; a troca para Meus vídeos aqui embaixo só acontece
      // depois que ele cobriu tudo (antes, Meus vídeos aparecia de relance).
      fecharVideo();
      abrirYoutube('');
      setTimeout(() => {
        if (S.registro || location.hash === '#assistir') return; // outro vídeo abriu nesse meio-tempo
        mostrarBiblioteca(true);
      }, 500);
      return;
    }
    if (S.registro) fecharVideo();
    mostrarBiblioteca();
  }
}

function voltarParaBiblioteca() {
  if (S.vindoDaBiblioteca) {
    S.vindoDaBiblioteca = false;
    history.back();
  } else {
    location.hash = '#biblioteca';
  }
}

// ============================================================ abrir e fechar vídeo

function tituloAtual() {
  return S.registro?.titulo || (S.registro ? `Vídeo ${S.registro.id}` : '');
}

function reprocessar() {
  const reg = S.registro;
  if (!reg) return;
  const r = processar(
    { estudo: reg.estudo, traducao: reg.traducao, ajusteEstudo: reg.ajusteEstudo, ajusteTraducao: reg.ajusteTraducao },
    opcoesProcessar(),
  );
  S.unidades = r.unidades;
  S.frases = r.frases;
  S.automatica = r.automatica;
  S.pontuada = r.pontuada;
  S.pontuadaModelo = r.pontuadaModelo;
  S.memoriaNav = null;
  S.alvoNav = null;
  if (S.ab.a !== null || S.loop.alvo !== null) zerarRepeticao(); // os índices das falas mudaram
  if (traducaoAutomaticaAtiva()) {
    aplicarMapa(S.unidades, mapaDaTraducao());
    iniciarTraducaoAuto();
  } else {
    cancelarTraducaoAuto();
  }
  S.exibida = -2;
  renderLegenda(true);
  atualizarAviso();
}

/**
 * Vídeos salvos antes da detecção pelo idioma podem estar com as legendas trocadas
 * (a tradução no lugar da estudada). Arruma, guarda e avisa.
 */
function corrigirPapeisSalvos(reg) {
  if (!reg?.estudo?.falas?.length || !reg?.traducao?.falas?.length) return false;
  const d = decidirPapeis(reg.estudo, reg.traducao, idiomaAlvo(), S.ajustes.idioma);
  if (!d.trocar) return false;
  [reg.estudo, reg.traducao] = [reg.traducao, reg.estudo];
  [reg.ajusteEstudo, reg.ajusteTraducao] = [reg.ajusteTraducao || 0, reg.ajusteEstudo || 0];
  reg.traducaoAuto = null;
  salvarVideo(reg);
  return true;
}

async function abrirVideo(reg, inicio) {
  sairDoModoShort(); // P39
  if (S.player) encerrarPlayer();
  zerarLegendaYoutube();
  zerarAnuncio();
  $('#tela-bloqueio').hidden = true;
  $('#btn-voltar').setAttribute('aria-label', APP_NOVO ? 'Voltar ao YouTube' : 'Voltar para a biblioteca');
  const corrigido = corrigirPapeisSalvos(reg);
  clearTimeout(timerToast);
  $('#toast').hidden = true;
  S.registro = reg;
  S.inicio = inicio;
  zerarRede();
  S.pronto = false;
  S.primeiroPlay = false;
  S.tocandoLogico = false;
  zerarControles();
  S.ajustouVelInicio = false;
  S.tituloConferido = false;
  S.gestosNestaAbertura = false;
  S.histVideo = null;
  S.formatoVideo = 0;
  medirCantoDoVideo();
  // P43: vídeo aberto pela pessoa começa na melhor qualidade; o mesmo, refeito por queda da internet, mantém a escolha.
  if (S.qualidade.video !== reg.id) S.qualidade = { video: reg.id, escolha: 'melhor', lista: [], atual: '' };
  // O app já busca no YouTube o que precisa para pôr o vídeo no histórico: quando o vídeo começar, o
  // registro sai na hora (antes, essa busca só começava com o vídeo tocando e atrasava tudo).
  if (ANDROID && APK >= 11) mandarAoApp({ acao: 'historico', evento: 'preparar', video: reg.id, tempo: 0 });
  cancelarToqueLivre();
  zerarRepeticao();
  fecharMenuTraducao();
  atualizarBotaoTraducao();
  atualizarBotaoModoLegenda();
  iniciarComentarios(reg.id); // P18: número do balão
  iniciarCanal(reg.id); // P31: linha do canal na caixa de legenda
  if (S.modelo) S.modelo.ctrl.abort(); // o modelo trabalhava para o vídeo anterior
  reprocessar();
  pontuarAoFundo(); // vídeo salvo antes do pacote: ganha a pontuação melhorada agora
  $('#titulo-video').textContent = tituloAtual();
  $('#erro-player').hidden = true;
  $('#aviso-toque').hidden = true;
  // App Android, vídeo novo: a legenda vem do próprio vídeo. Até ela ficar pronta, o vídeo fica coberto
  // pela roda girando, sem botão "Tocar": ele começa sozinho depois de "Começar" na escolha do idioma.
  const preparar = ANDROID && !reg.estudo;
  // App Android, vídeo já salvo (tocado no histórico do YouTube ou em Meus vídeos): começa sozinho, sem o
  // botão de tocar. Antes, a explicação dos gestos (se ainda não foi marcada "não mostrar mais").
  const sozinho = APP_NOVO && !!reg.estudo;
  mostrarPreparandoVideo(preparar);
  $('#btn-tocar-grande').hidden = preparar || sozinho;
  esconderParaEntrada(false);
  document.body.classList.remove('gestos-ativos');
  atualizarBotaoPlay();
  // P02: a barra já nasce no ponto salvo. Enquanto o player não informa a duração, vale a guardada na
  // última vez (ou o fim da última fala); antes, a barra ficava com o máximo antigo e ia ao fim.
  S.durProvisoria = Number(reg.duracao) || S.unidades[S.unidades.length - 1]?.e || 0;
  const barraIni = $('#barra-progresso');
  barraIni.max = String(Math.max(S.durProvisoria, inicio, 1));
  barraIni.value = String(inicio);
  $('#tempo-atual').textContent = formatarTempo(inicio);
  $('#tempo-total').textContent = S.durProvisoria > 0 ? formatarTempo(S.durProvisoria) : '0:00';

  mostrarTelaAssistir();
  if (location.hash !== '#assistir') {
    S.vindoDaBiblioteca = true;
    location.hash = '#assistir';
  }

  const p = criarPlayer($('#player-host'));
  S.player = p;
  p.on('estado', aoMudarEstado);
  p.on('velocidade', (v) => {
    S.velConfirmada = v;
    // Só grava quando a troca foi pedida pelo usuário (um anúncio pode forçar 1×).
    if (S.velPedida && Math.abs(S.velPedida.v - v) < 1e-3 && performance.now() - S.velPedida.quando < 5000) {
      S.ajustes.velocidade = v;
      salvar();
      S.velPedida = null;
    }
    if (!$('#painel-ajustes').hidden) montarVelocidades();
  });
  p.on('erro', (codigo) => {
    // Erro por falta de internet (ou internet travada): não mostra o erro; o player é recarregado no mesmo
    // ponto quando a conexão voltar. Erros do próprio vídeo (proibido, não existe) aparecem como antes.
    if (![2, 100, 101, 150].includes(codigo) && (!S.rede.online || S.rede.travadoDesde)) {
      diag(`erro ${codigo} do player com a internet ${S.rede.online ? 'fraca' : 'caída'}: recarrega quando voltar`);
      S.rede.recarregar = true;
      S.rede.querTocar = S.rede.querTocar || S.tocandoLogico;
      atualizarAvisoRede(true);
      if (S.rede.online) setTimeout(() => { if (S.player === p) recuperarRede(); }, 3000);
      return;
    }
    // Erro do player durante a espera da legenda: a janela sai para mostrar o erro.
    if (S.yt.fase) { S.yt.fase = null; S.yt.preparando = false; S.yt.geracao++; $('#tela-carregando').hidden = true; }
    mostrarErroPlayer(codigo);
  });
  p.on('autoplayBloqueado', mostrarAvisoToque);
  if (ANDROID && !reg.estudo) p.manterLegendas?.(true);
  iniciarLaco();
  // Vídeo salvo sem a explicação dos gestos para mostrar antes: o player já nasce tocando (autoplay), sem
  // esperar o "pronto" e o pedido de tocar (versão 16: abre mais rápido, direto no ponto salvo).
  const tocarJa = sozinho && !(precisaExplicarGestos() && !S.gestosNestaAbertura);
  if (sozinho) iniciarSozinho(p);
  try {
    await p.carregar(reg.id, inicio, { tocar: tocarJa });
  } catch (e) {
    if (S.player !== p) return;
    diag(`player não carregou: ${detalheErro(e)}`);
    // Sem internet ou com internet fraca (P04: antes, com a internet fraca, aparecia o erro e o vídeo não
    // tentava de novo): o aviso de reconexão; o vídeo abre sozinho quando a internet voltar ou melhorar.
    S.rede.reabrir = { reg, inicio };
    mostrarPreparandoVideo(false);
    atualizarAvisoRede();
    if (S.rede.online) setTimeout(() => { if (S.player === p && S.rede.reabrir?.reg === reg) recuperarRede(); }, 5000);
    return;
  }
  if (S.player !== p) return;
  S.pronto = true;
  aplicarVelocidadeSalva();
  lerTitulo();
  if (ANDROID && !reg.estudo) escolherLegendaYoutube();
  if (corrigido) toast(`As legendas estavam trocadas e foram arrumadas: a tradução (${nomeIdioma(idiomaAlvo())}) fica embaixo.`, 4000);
  $('#titulo-video').textContent = tituloAtual();
  atualizarProgresso(true);
}

/** Roda girando por cima do vídeo (app Android, enquanto a legenda é preparada). */
function mostrarPreparandoVideo(sim) {
  $('#video-preparando').hidden = !sim;
}

function encerrarPlayer() {
  S.segurandoFala = null;
  gravarTempoAssistido();
  voz.desligar();
  $('#video-carregando').hidden = true;
  pararAceleracao();
  mostrarPreparandoVideo(false);
  salvarPosicao();
  if (S.player?.estado() === 1) avisarHistorico('progresso', true);
  pararLaco();
  avisarMidia('fechado');
  try { S.player?.destruir(); } catch { /* nada */ }
  S.player = null;
  soltarTelaLigada();
}

function fecharVideo() {
  S.fimExplicacao?.(false);
  esconderParaEntrada(false);
  zerarRede();
  zerarLegendaYoutube();
  zerarAnuncio();
  $('#tela-idioma').hidden = true;
  fecharComentarios(false);
  encerrarPlayer();
  cancelarToqueLivre();
  cancelarTraducaoAuto();
  try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch { /* nada */ }
  S.registro = null;
  S.qualidade.video = '';
  S.unidades = [];
  iniciarCanal('');
  zerarRepeticao();
  fecharMenuTraducao();
  fecharCartao();
  document.body.classList.remove('gestos-ativos');
  renderBiblioteca();
}

/** A velocidade escolhida nos Ajustes, entre as que o player aceita. */
function velocidadeSalvaAlvo() {
  const vels = listaVelocidades();
  return vels.reduce((a, b) => (Math.abs(b - S.ajustes.velocidade) < Math.abs(a - S.ajustes.velocidade) ? b : a), vels[0] ?? 1);
}

function aplicarVelocidadeSalva() {
  const p = S.player;
  if (!p) return;
  if (S.rapido) return; // segurando o dedo no vídeo (2×): a velocidade salva volta ao soltar
  const alvo = velocidadeSalvaAlvo();
  S.velConfirmada = p.velocidade() || 1;
  if (Math.abs(alvo - S.velConfirmada) > 1e-6) {
    if (velocidadeFina()) {
      S.velPedida = { v: alvo, quando: performance.now() };
      p.definirVelocidadeExata(alvo);
    } else {
      p.definirVelocidade(alvo);
    }
  }
}

const MENSAGENS_ERRO = {
  2: 'Link inválido. Confira o endereço do vídeo.',
  5: 'O navegador não conseguiu tocar este vídeo. Tente recarregar a página.',
  100: 'Vídeo não encontrado: foi removido ou é privado.',
  101: 'O dono do vídeo não permite tocar fora do YouTube.',
  150: 'O dono do vídeo não permite tocar fora do YouTube.',
  153: 'O YouTube recusou o player por falta de identificação do site. Abra pelo endereço do GitHub Pages, não pelo arquivo no aparelho.',
};

function mostrarErroPlayer(codigo, texto) {
  const msg = texto || MENSAGENS_ERRO[codigo] || `Erro do YouTube (código ${codigo}). Tente recarregar.`;
  $('#erro-texto').textContent = msg;
  const link = $('#erro-abrir-yt');
  const proibido = codigo === 101 || codigo === 150;
  link.hidden = !proibido;
  if (proibido && S.registro) link.href = `https://www.youtube.com/watch?v=${S.registro.id}`;
  $('#erro-player').hidden = false;
  esconderParaEntrada(false);
  mostrarPreparandoVideo(false);
  $('#btn-tocar-grande').hidden = true;
  $('#aviso-toque').hidden = true;
}

// ============================================================ tradução automática

function traducaoAutomaticaAtiva() {
  if (!S.registro || S.registro.traducao || S.ajustes.destino === 'nao') return false;
  // Vídeo já no idioma da tradução (ex.: vídeo em português, tradução para português): nada a traduzir.
  return !mesmoIdioma(S.registro.estudo?.idioma, S.ajustes.destino);
}

/** Preenche uma lista de idiomas: opções fixas no começo ([valor, texto]) e depois todos os idiomas. */
function montarListaIdiomas(sel, fixas) {
  const atual = sel.value;
  sel.textContent = '';
  for (const [v, texto] of fixas) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = texto;
    sel.appendChild(o);
  }
  for (const { codigo, nome } of listaIdiomas(IDIOMA_UI)) {
    const o = document.createElement('option');
    o.value = codigo;
    o.textContent = nome;
    o.setAttribute('translate', 'no'); // o nome já vem no idioma do celular
    sel.appendChild(o);
  }
  if (atual) sel.value = atual;
}

function montarListasIdiomas() {
  const naoTraduzir = ['nao', 'Não traduzir'];
  montarListaIdiomas($('#sel-traducao-video'), [naoTraduzir]);
  montarListaIdiomas($('[data-ajuste="destino"]'), [naoTraduzir]);
  montarListaIdiomas($('[data-ajuste="idioma"]'), [['auto', 'Descobrir sozinho']]);
}

/** Mapa { texto: tradução } do vídeo aberto, no idioma de destino atual. */
function mapaDaTraducao() {
  const reg = S.registro;
  const para = S.ajustes.destino;
  if (!reg.traducaoAuto || reg.traducaoAuto.para !== para || typeof reg.traducaoAuto.mapa !== 'object') {
    reg.traducaoAuto = { para, mapa: {} };
  }
  return reg.traducaoAuto.mapa;
}

function cancelarTraducaoAuto() {
  try { S.trad.controle?.abort(); } catch { /* nada */ }
  S.trad = { estado: 'ocioso', feitos: 0, total: 0, controle: null };
}

async function iniciarTraducaoAuto() {
  const reg = S.registro;
  if (!traducaoAutomaticaAtiva()) return;
  const mapa = mapaDaTraducao();
  const para = reg.traducaoAuto.para;
  const U = S.unidades;
  const t0 = S.player ? S.player.tempo() : S.inicio;
  const i0 = Math.max(0, falaNoTempo(U, t0).indice);
  const pendentes = textosPendentes(U, mapa, i0);
  const total = textosPendentes(U, {}, 0).length;
  // Já está traduzindo exatamente isto: deixa continuar.
  if (S.trad.estado === 'traduzindo' && S.trad.reg === reg && S.trad.para === para) {
    S.trad.total = total;
    return;
  }
  cancelarTraducaoAuto();
  if (!pendentes.length) {
    S.trad = { estado: total ? 'ok' : 'ocioso', feitos: total, total, controle: null };
    atualizarAviso();
    return;
  }
  const controle = new AbortController();
  S.trad = { estado: 'traduzindo', feitos: total - pendentes.length, total, controle, reg, para };
  atualizarAviso();
  const atual = () => S.registro === reg && S.trad.controle === controle && !controle.signal.aborted;
  try {
    await traduzirTodos(pendentes, {
      de: idiomaOrigem(),
      para,
      sinal: controle.signal,
      aoLote: (textos, traducoes) => {
        if (!atual()) return;
        textos.forEach((t, i) => { mapa[t] = traducoes[i] || ''; });
        S.trad.feitos += textos.length;
        aplicarMapa(S.unidades, mapa);
        salvarVideo(reg);
        renderLegenda(false);
        atualizarAviso();
      },
    });
    if (!atual()) return;
    S.trad.estado = 'ok';
    S.trad.controle = null;
  } catch (e) {
    if (!atual() || e?.name === 'AbortError') return;
    S.trad.estado = 'erro';
    S.trad.controle = null;
  }
  atualizarAviso();
}

/** Linha pequena embaixo da legenda: frases montadas e andamento da tradução automática. */
function atualizarAviso() {
  const partes = [];
  let erro = false;
  if (S.yt.estado === 'pegando') partes.push('Pegando a legenda do YouTube…');
  else if (S.yt.estado === 'erro') { partes.push('Não consegui pegar a legenda do YouTube.'); erro = true; }
  else if (S.yt.estado === 'sem') partes.push(APP_NOVO ? 'Este vídeo não tem legenda no YouTube.' : 'Este vídeo não tem legenda no YouTube. Use arquivos (DownSub).');
  if (S.modelo && S.modelo.reg === S.registro) {
    const m = S.modelo;
    partes.push(m.total ? `Pontuação melhorada… ${Math.floor((100 * m.feitas) / m.total)}%` : 'Pontuação melhorada: preparando…');
  } else if (S.frases) {
    partes.push(S.pontuadaModelo ? 'Pontuação melhorada (modelo no celular)' : S.pontuada ? 'Frases e pontuação montadas pelo app' : 'Frases montadas pelo app');
  }
  if (traducaoAutomaticaAtiva()) {
    const nome = nomeIdioma(S.ajustes.destino);
    const tr = S.trad;
    if (tr.estado === 'traduzindo') {
      const pct = tr.total ? Math.floor((100 * tr.feitos) / tr.total) : 0;
      partes.push(`Traduzindo (${nome})… ${pct}%`);
    } else if (tr.estado === 'ok') {
      partes.push(`Tradução automática (${nome})`);
    } else if (tr.estado === 'erro') {
      partes.push('Não consegui traduzir. Confira a internet.');
      erro = true;
    }
  }
  $('#aviso-legenda').textContent = partes.join(' · ');
  $('#btn-tentar-traducao').hidden = !erro;
}

// ============================================================ legenda do próprio YouTube (app Android, 15.10)
// O app Android injeta um gancho no player do YouTube que manda para esta página uma cópia de
// cada legenda que o player baixa (/api/timedtext). Aqui: escolher a faixa, pedir e guardar.

function chaveFaixa(languageCode, asr) {
  return `${languageCode}|${asr ? 'asr' : ''}`;
}

/** Nome do idioma de uma faixa (código do YouTube) no idioma do celular: 'en-US' → "Inglês (Estados Unidos)". */
function nomeCodigo(codigo) {
  return nomeCodigoIdioma(codigo, IDIOMA_UI);
}

function nomeFaixa(f) {
  // O YouTube chama de "English (auto-generated)": fica "Inglês (automática)".
  if (f.kind === 'asr') return `${nomeCodigo(f.languageCode) || f.languageName || f.languageCode} (${t('automática')})`;
  return nomeCodigo(f.languageCode) || f.languageName || f.displayName || f.languageCode;
}

const mesmaFaixa = (a, b) => a.languageCode === b.languageCode && (a.kind === 'asr') === (b.kind === 'asr');

/**
 * Faixas do vídeo aberto: as do gancho do app (lidas dentro do player, inclusive as automáticas)
 * mais as da API do iframe (que deixa as automáticas de fora).
 */
function juntarFaixas(p) {
  const reg = S.registro;
  const g = S.yt.gancho && reg && S.yt.gancho.video === reg.id ? S.yt.gancho.faixas : [];
  const a = p.faixasLegenda().faixas;
  const lista = g.map((f) => ({ ...f }));
  for (const f of a) if (!lista.some((x) => mesmaFaixa(x, f))) lista.push(f);
  return { faixas: lista, doGancho: g.length, daApi: a.length };
}

function zerarLegendaYoutube() {
  clearTimeout(S.yt.timer);
  const geracao = S.yt.geracao + 1;
  S.yt = novoEstadoYt();
  S.yt.geracao = geracao; // cancela as esperas que estavam em andamento
  $('#tela-carregando').hidden = true;
}

/**
 * Pega a legenda do YouTube. O player só informa quais legendas o vídeo tem depois que o vídeo começa
 * (e depois do anúncio, se houver): por isso o vídeo toca sem som atrás da janela "Carregando a legenda"
 * e volta ao começo, com som, quando a legenda chega.
 */
async function escolherLegendaYoutube(trocando = false) {
  const p = S.player;
  const reg = S.registro;
  if (!p || !reg || !p.faixasLegenda) return;
  clearTimeout(S.yt.timer);
  const geracao = ++S.yt.geracao;
  const vale = () => S.player === p && S.registro === reg && S.yt.geracao === geracao;
  p.manterLegendas?.(true);
  S.yt.trocando = trocando;
  S.yt.tentativas = 0;
  S.yt.faixa = null;
  S.yt.estado = 'pegando';
  $('#erro-player').hidden = true;
  atualizarAviso();
  diag(`procurando legendas${trocando ? ' (troca de idioma)' : ''}; app ${APK || '?'}`);
  p.pedirFaixasAoGancho?.();
  let r = juntarFaixas(p);
  if (!r.faixas.length) {
    if (!S.yt.preparando) {
      S.yt.retorno = { tempo: trocando ? p.tempo() : S.inicio, tocava: trocando && p.estado() === 1 };
      S.yt.preparando = true;
    }
    S.yt.fase = 'procurando';
    mostrarCarregando();
    p.silenciar?.(true);
    if (p.estado() !== 1) p.tocar();
    r = await esperarFaixas(p, vale);
    if (!r) return; // fechou o vídeo, cancelou ou o vídeo não começou
  }
  diag(`faixas: ${r.faixas.length} (gancho ${r.doGancho ?? 0}, API ${r.daApi ?? 0}): ${r.faixas.map((f) => `${f.languageCode}${f.kind === 'asr' ? '/asr' : ''}`).join(', ') || 'nenhuma'}`);
  if (!r.faixas.length) {
    S.yt.estado = 'sem';
    S.yt.fase = 'sem';
    p.esconderLegendas?.();
    atualizarAviso();
    mostrarCarregando();
    return;
  }
  const idiomaAudio = await descobrirIdiomaAudio(r.faixas, vale);
  if (!vale()) return;
  S.yt.fase = 'escolhendo';
  $('#tela-carregando').hidden = true;
  // O vídeo não toca atrás da janela de escolha: para aqui e só começa depois de "Começar"
  // (finalizarPreparo, quando a legenda chega). Cancelar devolve como estava.
  if (!S.yt.preparando) {
    S.yt.retorno = { tempo: trocando ? p.tempo() : S.inicio, tocava: trocando && p.estado() === 1 };
    S.yt.preparando = true;
  }
  p.silenciar?.(true);
  p.pausar();
  const escolha = await perguntarIdioma(r.faixas, trocando, idiomaAudio);
  if (!vale()) return;
  if (!escolha) {
    S.yt.estado = 'ocioso';
    atualizarAviso();
    if (trocando) {
      finalizarPreparo(S.yt.retorno?.tocava);
    } else if (APP_NOVO || !S.primeiroPlay || S.yt.preparando) {
      // Vídeo novo sem legenda escolhida: não há o que estudar. Volta (ao YouTube, no app novo).
      voltarParaBiblioteca();
    }
    return;
  }
  if (escolha.mudouDestino && escolha.destino !== S.ajustes.destino) {
    S.ajustes.destino = escolha.destino;
    S.ajustes.destinoManual = true; // a pessoa escolheu: deixa de seguir o idioma do celular
    salvar();
  }
  S.yt.fase = 'baixando';
  // Vídeo novo: "Baixando a legenda" só aparece se demorar mais que a pausa entre as janelas.
  S.yt.carregandoApos = trocando ? 0 : performance.now() + SAIDA_JANELA + PAUSA_ENTRE_JANELAS;
  mostrarCarregando();
  pedirFaixa(escolha.faixa);
}

/**
 * Idioma do áudio original do vídeo, para pré-selecionar a legenda do idioma falado:
 * 1) o gancho do app (faixas de áudio do player: a marcada como original);
 * 2) com legendas automáticas em mais de um idioma (vídeo com dublagem automática) e sem a
 *    informação do player, o idioma do título do vídeo, descoberto pelo tradutor.
 * Devolve '' quando não precisa (uma automática só: ela já indica o idioma) ou não descobre.
 */
async function descobrirIdiomaAudio(faixas, vale) {
  const reg = S.registro;
  const g = S.yt.gancho;
  if (g && reg && g.video === reg.id && g.audio) return g.audio;
  const doPlayer = S.player?.idiomaAudio?.() || '';
  if (doPlayer) return doPlayer;
  const asr = [...new Set(faixas.filter((f) => f.kind === 'asr').map((f) => String(f.languageCode).split('-')[0]))];
  if (asr.length < 2) return '';
  const titulo = reg?.titulo || S.player?.titulo?.() || '';
  if (!titulo) return '';
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), 3000);
  try {
    const idioma = await detectarIdiomaTexto(titulo, controle.signal);
    if (!vale()) return '';
    const bate = asr.find((c) => mesmoIdioma(c, idioma));
    diag(`várias automáticas (${asr.join(', ')}): título em ${idioma || '?'}${bate ? '' : ' (sem automática nesse idioma)'}`);
    return bate || '';
  } catch {
    return '';
  } finally {
    clearTimeout(limite);
  }
}

/** Espera o player informar as faixas. Devolve { faixas } (vazio: o vídeo não tem legenda) ou null. */
async function esperarFaixas(p, vale) {
  let tocandoSemLegenda = 0; // ms do vídeo de verdade tocando sem o player informar legenda
  let parado = 0; // ms sem tocar (nem anúncio)
  let esperaGancho = 0; // a API achou faixas, mas o gancho (que vê também as automáticas) ainda não listou
  let semConfirmado = 0; // ms com o gancho dizendo que a resposta do YouTube não tem legenda
  let ultimoTempo = p.tempo();
  let ultimoEstado = null;
  for (;;) {
    await espera(500);
    if (!vale() || S.yt.fase !== 'procurando') return null;
    const r = juntarFaixas(p);
    if (r.faixas.length) {
      if (!r.doGancho && S.yt.vistoGancho && esperaGancho < 2000) { esperaGancho += 500; continue; }
      return r;
    }
    const t = p.tempo();
    // Só conta o vídeo de verdade andando: num anúncio o tempo do vídeo fica parado
    // (vale mesmo se o aviso de anúncio do gancho falhar).
    const andou = t - ultimoTempo > 0.2;
    ultimoTempo = t;
    const est = p.estado();
    if (est !== ultimoEstado) { diag(`player: estado ${est}, ${t.toFixed(1)} s${S.anuncio.ativo ? ', anúncio' : ''}`); ultimoEstado = est; }
    if (S.anuncio.ativo) { parado = 0; continue; } // durante o anúncio o player não informa as legendas
    if (est === 1) {
      parado = 0;
      if (andou) tocandoSemLegenda += 500;
      const g = S.yt.gancho;
      if (g && g.video === S.registro?.id && g.semCaptions && andou) semConfirmado += 500;
      // O gancho viu a resposta do YouTube sem nenhuma legenda: confirma em 1,5 s. Sem essa certeza, 12 s.
      if (semConfirmado >= 1500 || tocandoSemLegenda >= 12000) return { faixas: [], traducoes: [], doGancho: 0, daApi: 0 };
    } else {
      parado += 500;
      if (youtubeRecusou(est, parado)) { mostrarRecusa(); return null; }
      if (parado % 3000 === 0 && !CANAL.recusa) { p.silenciar?.(true); p.tocar(); } // insiste: o player pode ter ignorado
      if (parado >= 20000) {
        S.yt.fase = 'parado';
        S.yt.estado = 'erro';
        atualizarAviso();
        mostrarCarregando();
        return null;
      }
    }
  }
}

// P52: recusa do YouTube à internet da pessoa. O player fica carregando em 0,0 s, sem a resposta que traz o vídeo e a
// legenda. A certeza vem do canal, que o app pede ao abrir o vídeo e volta com 403/429 (lerCanal); sem ela, só se diz
// que o YouTube não respondeu, e depois de mais tempo.
const RECUSA_CERTA_MS = 3000;
const RECUSA_PROVAVEL_MS = 20000;

/** O gancho está no player deste vídeo, e o YouTube não mandou a resposta dele. */
function playerSemResposta() {
  const g = S.yt.gancho;
  return !!g && !!S.registro && g.video === S.registro.id && !g.temResposta;
}

/** parado = ms com o vídeo querendo começar sem andar; est = estado do player (3 = carregando). */
function youtubeRecusou(est, parado) {
  if (!S.rede.online || !playerSemResposta()) return false;
  return CANAL.recusa ? parado >= RECUSA_CERTA_MS : est === 3 && parado >= RECUSA_PROVAVEL_MS;
}

/** Diz o motivo e para de insistir: pedido repetido pode prolongar a recusa. */
function mostrarRecusa() {
  diag(CANAL.recusa ? 'o YouTube recusou esta internet (403/429)' : 'o YouTube não respondeu ao player');
  S.yt.fase = 'recusado';
  if (!S.registro?.estudo) S.yt.estado = 'erro';
  Object.assign(S.rede, { travadoDesde: 0, abrindoDesde: 0, querTocar: false, recarregar: false, cutucadas: 0 });
  atualizarAvisoRede();
  atualizarCarregandoVideo();
  atualizarAviso();
  mostrarCarregando();
}

/** "Tentar de novo" (ou a internet voltou): o player recusado não se recupera, então abre o vídeo outra vez. */
function reabrirRecusado() {
  if (S.registro) abrirVideo(S.registro, S.player?.tempo() || S.inicio);
}

/** Fim da espera: o vídeo volta ao ponto de antes, com som; tocando se for o caso. */
function finalizarPreparo(tocar) {
  const p = S.player;
  const ret = S.yt.retorno;
  S.yt.fase = null;
  $('#tela-carregando').hidden = true;
  mostrarPreparandoVideo(false);
  if (!p || !S.yt.preparando) return;
  S.yt.preparando = false;
  S.yt.retorno = null;
  if (!tocar) p.pausar();
  p.irPara(ret ? ret.tempo : S.inicio);
  p.silenciar?.(false);
  S.memoriaNav = null;
  S.alvoNav = null;
  if (tocar && p.estado() !== 1) p.tocar();
  if (tocar) {
    entradaSuave();
    // O vídeo pode já estar tocando (sem som, por baixo): sem troca de estado, avisa o histórico aqui.
    setTimeout(() => {
      if (S.player === p && p.estado() === 1 && !S.anuncio.ativo && !S.yt.fase && !S.yt.preparando) avisarHistorico('inicio');
    }, 1500);
  }
  renderLegenda(true);
}

/** Janela "Carregando a legenda": textos e botões conforme a fase e o anúncio. */
function mostrarCarregando() {
  const f = S.yt.fase;
  const tela = $('#tela-carregando');
  if (!f || f === 'escolhendo' || f === 'gestos') { tela.hidden = true; return; }
  const a = S.anuncio;
  // Logo depois da escolha do idioma: espera a pausa entre as janelas (com anúncio, aparece na hora).
  const falta = (S.yt.carregandoApos || 0) - performance.now();
  if (falta > 0 && (f === 'baixando' || f === 'procurando') && !a.ativo) {
    tela.hidden = true;
    clearTimeout(S.yt.timerCarregando);
    S.yt.timerCarregando = setTimeout(mostrarCarregando, falta + 10);
    return;
  }
  let titulo = 'Carregando a legenda…';
  let texto = 'Aguarde: o vídeo começa quando a legenda estiver pronta.';
  if (f === 'baixando') titulo = 'Baixando a legenda…';
  if ((f === 'procurando' || f === 'baixando') && a.ativo) {
    texto = a.pulavel
      ? 'Há um anúncio antes do vídeo. Toque em Pular anúncio para continuar.'
      : 'Há um anúncio antes do vídeo. A legenda carrega quando ele terminar (o botão Pular aparece em alguns segundos, se o anúncio permitir).';
  }
  if (f === 'sem') {
    const g = S.yt.gancho;
    const certeza = !!g && g.video === S.registro?.id && g.semCaptions;
    titulo = certeza ? 'Este vídeo não tem legenda' : 'Não achei a legenda deste vídeo';
    texto = certeza
      ? 'O YouTube não tem legenda para este vídeo, nem a automática. Escolha outro vídeo.'
      : !S.yt.vistoGancho && ANDROID
        ? 'Instale a versão nova do app (o mesmo link de sempre): ela acha também as legendas automáticas. Depois tente de novo.'
        : 'Toque em Copiar diagnóstico e mande para o Claude, para ele achar o problema.';
  } else if (f === 'erro') {
    titulo = 'Não consegui baixar a legenda';
    texto = 'Confira a internet e toque em Tentar de novo.';
  } else if (f === 'parado') {
    titulo = 'O vídeo não começou';
    texto = 'O YouTube não começou o vídeo, por isso a legenda não carregou. Toque em Tentar de novo.';
  } else if (f === 'recusado') {
    titulo = CANAL.recusa ? 'O YouTube recusou a sua internet' : 'O YouTube não entregou o vídeo';
    texto = CANAL.recusa
      ? 'O vídeo e a legenda estão normais: o YouTube está barrando esta internet por um tempo, e depois libera sozinho. Para assistir agora, troque o Wi-Fi pelos dados móveis (ou o contrário) e toque em Tentar de novo.'
      : 'Ele não respondeu ao pedido do vídeo. Pode ser uma recusa passageira a esta internet. Toque em Tentar de novo ou troque o Wi-Fi pelos dados móveis (ou o contrário).';
  } else if (f === 'pontuando') {
    const m = S.modelo;
    titulo = 'Pontuando a legenda…';
    texto = m?.total
      ? `Pontuação melhorada: ${Math.floor((100 * m.feitas) / m.total)}%. O modelo roda no celular; leva alguns segundos.`
      : 'Pontuação melhorada: preparando o modelo no celular…';
  }
  const esperando = f === 'procurando' || f === 'baixando' || f === 'pontuando';
  $('#carregando-titulo').textContent = titulo;
  $('#carregando-texto').textContent = texto;
  $('#carregando-roda').hidden = !esperando;
  $('#carregando-pular').hidden = !(esperando && a.ativo && a.pulavel);
  $('#carregando-sem').hidden = f !== 'sem' || S.yt.trocando;
  $('#carregando-tentar').hidden = !(f === 'erro' || f === 'parado' || f === 'recusado' || (f === 'sem' && !S.yt.trocando));
  $('#carregando-diag').hidden = !(f === 'sem' || f === 'erro' || f === 'parado' || f === 'recusado');
  $('#carregando-voltar').textContent = S.yt.trocando ? 'Cancelar' : APP_NOVO ? 'Voltar ao YouTube' : 'Voltar';
  $('#carregando-voltar').hidden = f === 'pontuando';
  $('#carregando-simples').hidden = f !== 'pontuando';
  tela.hidden = false;
}

/** Botão Voltar/Cancelar da janela de carregamento (e o voltar do celular). */
function cancelarCarregando() {
  if (S.yt.fase === 'pontuando') { pularPontuacao(); return; } // a legenda já chegou: segue com a simples
  const trocando = S.yt.trocando;
  clearTimeout(S.yt.timer);
  S.yt.geracao++;
  S.yt.estado = 'ocioso';
  S.yt.faixa = null;
  atualizarAviso();
  if (trocando) {
    finalizarPreparo(S.yt.retorno?.tocava);
    return;
  }
  S.yt.fase = null;
  $('#tela-carregando').hidden = true;
  voltarParaBiblioteca();
}

/**
 * Pausa entre a saída da janela do idioma e a entrada da explicação dos gestos (pedido de 22/11): as janelas
 * não emendam uma na outra. Conta a partir do fim da animação de saída da janela do idioma (0,2 s).
 * A janela "Baixando a legenda" também espera esse tempo: se a legenda chegar antes, ela nem aparece.
 */
const PAUSA_ENTRE_JANELAS = 1000;
const SAIDA_JANELA = 200;
const esperarMs = (ms) => new Promise((r) => setTimeout(r, ms));

/** Janela de escolha: idioma da legenda (as faixas do vídeo) e tradução. Devolve { faixa, destino } ou null. */
function perguntarIdioma(faixas, trocando = false, idiomaAudio = '') {
  return new Promise((resolve) => {
    const sel = $('#sel-legenda-video');
    sel.textContent = '';
    faixas.forEach((f, i) => {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = nomeFaixa(f);
      sel.appendChild(o);
    });
    const sugerida = faixaSugerida(faixas, S.ajustes.idioma, idiomaAudio);
    sel.value = String(sugerida);
    S.faixasEscolha = faixas;
    sel.onchange = atualizarCartaoPontuacao;
    atualizarCartaoPontuacao();
    voz.abrirJanela(); // P10: nota do áudio e "Aprimorar o áudio" (só no app; não atrasa o Começar)
    const audio = idiomaAudio || (faixas[sugerida]?.kind === 'asr' ? faixas[sugerida].languageCode : '');
    const dica = $('#idioma-dica-audio');
    dica.textContent = audio ? `Pré-selecionada pelo áudio do vídeo: ${nomeCodigo(audio) || audio}.` : '';
    dica.hidden = !audio;
    const trad = $('#sel-traducao-video');
    trad.value = S.ajustes.destino;
    let mudouDestino = false;
    trad.onchange = () => { mudouDestino = true; };
    $('#idioma-cancelar').textContent = trocando ? 'Cancelar' : APP_NOVO ? 'Voltar ao YouTube' : 'Voltar';
    const tela = $('#tela-idioma');
    tela.hidden = false;
    $('#idioma-ok').focus();
    const fim = (r) => {
      tela.hidden = true;
      S.idiomaSaiuEm = r ? performance.now() + SAIDA_JANELA : 0;
      $('#idioma-ok').onclick = null;
      $('#idioma-cancelar').onclick = null;
      trad.onchange = null;
      sel.onchange = null;
      resolve(r);
    };
    $('#idioma-ok').onclick = () => {
      voz.comecarDaJanela().catch(() => { /* nada */ }); // P10: caixa marcada = trata o áudio deste vídeo
      fim({ faixa: faixas[Number(sel.value)], destino: trad.value, mudouDestino });
    };
    $('#idioma-cancelar').onclick = () => { voz.fecharJanela(); fim(null); };
  });
}

/** Pede a faixa ao player. Se a legenda não chegar, tenta de novo (o player pode estar num anúncio). */
function pedirFaixa(faixa) {
  const p = S.player;
  if (!p) return;
  S.yt.faixa = faixa;
  S.yt.estado = 'pegando';
  atualizarAviso();
  // Já chegou antes (o player baixa sozinho a legenda do idioma do aparelho): usa na hora.
  const guardada = S.yt.capturas.get(chaveFaixa(faixa.languageCode, faixa.kind === 'asr'));
  if (guardada) { aplicarLegendaYoutube(guardada); return; }
  // O player só baixa a legenda com o vídeo andando: toca sem som se estiver parado.
  if (p.estado() !== 1) {
    if (!S.yt.preparando) {
      S.yt.retorno = { tempo: p.tempo(), tocava: false };
      S.yt.preparando = true;
    }
    p.silenciar?.(true);
    p.tocar();
  }
  S.yt.tentativas += 1;
  diag(`pedindo ${faixa.languageCode}${faixa.kind === 'asr' ? '/asr' : ''} (tentativa ${S.yt.tentativas})`);
  p.pedirLegenda(faixa);
  p.baixarPeloGancho?.(faixa); // dentro do player: pelo próprio player e, se ele não baixar, direto
  clearTimeout(S.yt.timer);
  S.yt.timer = setTimeout(() => {
    if (S.player !== p || S.yt.estado !== 'pegando' || S.yt.faixa !== faixa) return;
    if (S.anuncio.ativo) { S.yt.tentativas -= 1; pedirFaixa(faixa); return; } // anúncio não conta tentativa
    if (S.yt.tentativas < 8) { pedirFaixa(faixa); return; }
    S.yt.estado = 'erro';
    atualizarAviso();
    if (S.yt.fase === 'baixando') { S.yt.fase = 'erro'; mostrarCarregando(); }
  }, 8000);
}

// ============================================================ faixas e downloads vistos pelo gancho

function deQuadroDoPlayer(ev) {
  const p = S.player;
  if (!p) return false;
  if (!MOCK) {
    let host = '';
    try { host = new URL(ev.origin).hostname; } catch { /* nada */ }
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return false;
  }
  const janela = p.janela?.();
  return !janela || ev.source === janela;
}

function aoReceberDoGancho(ev) {
  const d = ev.data;
  if (!ANDROID || !d || typeof d !== 'object' || !(d.ldFaixas === true || d.ldBaixou === true)) return;
  if (!deQuadroDoPlayer(ev)) return;
  const texto = (v) => (typeof v === 'string' ? v.slice(0, 80) : '');
  if (d.ldBaixou) {
    const linha = d.ok ? `download direto ok (${d.tamanho} letras)` : `download direto falhou: ${texto(d.motivo) || `HTTP ${d.status}, ${d.tamanho} letras`}`;
    S.yt.baixou.push(linha);
    diag(linha + (d.token ? ', com token' : ''));
    return;
  }
  const faixas = (Array.isArray(d.faixas) ? d.faixas : [])
    .filter((f) => f && typeof f.languageCode === 'string' && f.languageCode)
    .map((f) => ({ languageCode: f.languageCode, kind: f.kind === 'asr' ? 'asr' : texto(f.kind), languageName: texto(f.languageName), vss_id: texto(f.vss_id) }));
  const novo = {
    video: texto(d.video), faixas, fontes: Array.isArray(d.fontes) ? d.fontes.map(texto).join('+') : '',
    status: texto(d.status), semCaptions: !!d.semCaptions, temResposta: !!d.temResposta,
    getPlayerResponse: !!d.getPlayerResponse, versao: Number(d.versao) || 0,
    aoVivo: d.aoVivo === true, agendado: d.agendado === true,
    // Idioma do áudio original (gancho v4): o idioma falado no vídeo, mesmo com dublagens.
    audio: d.audio && typeof d.audio === 'object' ? texto(d.audio.original) : '',
    audioFonte: d.audio && typeof d.audio === 'object' ? texto(d.audio.fonte) : '',
  };
  const antes = S.yt.gancho;
  if (!S.yt.vistoGancho) diag(`gancho v${novo.versao} respondeu`);
  S.yt.vistoGancho = true;
  if (!antes || antes.video !== novo.video || antes.faixas.length !== faixas.length || antes.semCaptions !== novo.semCaptions || antes.fontes !== novo.fontes || antes.audio !== novo.audio) {
    diag(`gancho: vídeo ${novo.video || '?'}, ${faixas.length} faixas (${faixas.map((f) => `${f.languageCode}${f.kind === 'asr' ? '/asr' : ''}`).join(', ') || '—'}), fontes ${novo.fontes || '—'}, resposta ${novo.temResposta ? novo.status || 'sim' : 'não'}${novo.semCaptions ? ', SEM legendas' : ''}${novo.audio ? `, áudio original ${novo.audio} (${novo.audioFonte || '?'})` : ''}`);
  }
  S.yt.gancho = novo;
  // Gancho v8 (P35): formato da imagem do vídeo aberto (0 no anúncio: fica o que já se sabia).
  const formato = lerFormato(d.prop);
  if (formato && formato !== S.formatoVideo && novo.video && novo.video === S.registro?.id) {
    S.formatoVideo = formato;
    medirCantoDoVideo();
  }
  // Gancho v5: velocidades de 0,05 em 0,05. Vale para a sessão toda (é o mesmo app).
  if (d.velFina === true && !S.velFina) {
    S.velFina = true;
    aplicarVelocidadeSalva();
    if (!$('#painel-ajustes').hidden) montarVelocidades();
  }
  conferirAoVivo();
}

// ============================================================ vídeos não suportados: ao vivo (e Shorts em app antigo)

/** Link de um vídeo Shorts (youtube.com/shorts/...). */
function ehShorts(texto) {
  return /(^|[/.])youtube\.com\/shorts\//i.test(String(texto || ''));
}

const APK_SHORTS = 43; // P37: o YouTube de dentro do app mostra os Shorts

/** Short (Compartilhar ou campo do link): abre no YouTube de dentro do app, sem legenda, como no app oficial. */
function abrirShort(texto) {
  const id = /youtube\.com\/shorts\/([\w-]{6,})/i.exec(String(texto || ''))?.[1];
  if (!id || APK < APK_SHORTS) { mostrarBloqueio('shorts'); return; }
  limparFormulario();
  abrirYoutube(`https://m.youtube.com/shorts/${id}`);
}

/**
 * Transmissão ao vivo (ou agendada): o app precisa da legenda inteira do vídeo, que uma live ainda não tem.
 * Fontes: o gancho do app (resposta do YouTube: isLive/isUpcoming) e o player (getVideoData().isLive).
 */
function conferirAoVivo() {
  const reg = S.registro;
  const p = S.player;
  if (!ANDROID || !reg || !p || reg.estudo || !$('#tela-bloqueio').hidden) return;
  const g = S.yt.gancho;
  const doGancho = !!g && g.video === reg.id && (g.aoVivo || g.agendado);
  let doPlayer = false;
  try { doPlayer = !!p.aoVivo?.(); } catch { /* nada */ }
  if (!doGancho && !doPlayer) return;
  diag(`vídeo ao vivo (${doGancho ? 'gancho' : 'player'}${g?.agendado ? ', agendado' : ''}): não suportado`);
  // Para tudo o que esperava a legenda (janelas, tentativas) e o próprio vídeo.
  clearTimeout(S.yt.timer);
  S.yt.geracao++;
  S.yt.estado = 'ocioso';
  S.yt.fase = null;
  S.yt.faixa = null;
  S.yt.preparando = false;
  $('#tela-carregando').hidden = true;
  if (!$('#tela-idioma').hidden) $('#idioma-cancelar').click(); // a espera da escolha termina sem efeito
  try { p.silenciar?.(true); p.pausar(); } catch { /* nada */ }
  atualizarAviso();
  mostrarBloqueio(g?.agendado && !g?.aoVivo ? 'agendado' : 'aoVivo');
}

/** Janela "não suportado" com um botão só, que volta ao YouTube. */
function mostrarBloqueio(tipo) {
  const textos = {
    aoVivo: ['Vídeos ao vivo não são suportados',
      'Esta é uma transmissão ao vivo. O Legenda Dupla precisa da legenda completa do vídeo para montar as falas, e uma live ainda não tem. Quando a transmissão terminar e ficar salva no canal, tente de novo.'],
    agendado: ['Vídeos ao vivo não são suportados',
      'Esta transmissão ao vivo ainda não começou. O Legenda Dupla só abre vídeos já gravados: quando a live terminar e ficar salva no canal, tente de novo.'],
    shorts: ['Atualize o app para ver Shorts',
      'Os Shorts abrem no Legenda Dupla a partir da versão 0.43 do app. Instale a versão nova e tente de novo.'],
  };
  const [titulo, texto] = textos[tipo] || textos.aoVivo;
  $('#bloqueio-selo').dataset.tipo = tipo === 'shorts' ? 'shorts' : 'aoVivo';
  $('#bloqueio-titulo').textContent = titulo;
  $('#bloqueio-texto').textContent = texto;
  $('#bloqueio-voltar').textContent = APP_NOVO ? 'Voltar ao YouTube' : 'Voltar';
  fecharPaineis();
  fecharCartao();
  fecharMenuTraducao();
  $('#tela-bloqueio').hidden = false;
  if (trocaDoApp) { trocaDoApp = false; avisarTelaPronta(); }
  $('#bloqueio-voltar').focus();
  try { navigator.vibrate?.(30); } catch { /* nada */ }
}

/** Único botão da janela: sai do vídeo (se abriu) e volta ao YouTube. */
function sairDoBloqueio() {
  $('#tela-bloqueio').hidden = true;
  if (S.registro) {
    voltarParaBiblioteca(); // no app, a rota fecha o vídeo e volta ao YouTube
  } else if (APP_NOVO) {
    abrirYoutube('');
  }
}

/** Texto do diagnóstico para o usuário colar na conversa. */
function textoDiagnostico() {
  const g = S.yt.gancho;
  const p = S.player;
  let api = 0;
  try { api = p?.faixasLegenda?.().faixas.length || 0; } catch { /* nada */ }
  return [
    'Legenda Dupla — diagnóstico da legenda',
    `Data: ${new Date().toLocaleString('pt-BR')}`,
    `App: versão ${APK || '?'}; vídeo: ${S.registro?.id || '?'}`,
    `Faixas pela API do iframe: ${api}`,
    g ? `Gancho v${g.versao}: vídeo ${g.video || '?'}, ${g.faixas.length} faixas (${g.faixas.map((f) => `${f.languageCode}${f.kind === 'asr' ? '/asr' : ''}`).join(', ') || '—'}), fontes ${g.fontes || '—'}, resposta do player ${g.temResposta ? g.status || 'sim' : 'não'}, getPlayerResponse ${g.getPlayerResponse ? 'sim' : 'não'}${g.semCaptions ? ', resposta SEM legendas' : ''}` : 'Gancho: não respondeu',
    `Recusa do YouTube: ${CANAL.recusa ? 'sim, com HTTP 403 ou 429 no pedido do canal' : playerSemResposta() ? 'sem confirmação (o player ficou sem resposta)' : 'não'}`,
    `Downloads diretos: ${S.yt.baixou.join(' | ') || 'nenhum'}`,
    `Legendas capturadas: ${[...S.yt.capturas.keys()].join(', ') || 'nenhuma'}`,
    'Linha do tempo:',
    ...S.yt.diag,
  ].join('\n');
}

async function copiarDiagnostico() {
  const t = textoDiagnostico();
  try {
    await navigator.clipboard.writeText(t);
  } catch {
    const area = document.createElement('textarea');
    area.value = t;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch { /* nada */ }
    area.remove();
  }
  toast('Diagnóstico copiado. Cole na conversa com o Claude.', 3500);
}

// ============================================================ anúncios (app Android)
// O gancho do app avisa quando o player mostra anúncio e quando o "Pular" do YouTube aparece.

function zerarAnuncio() {
  S.anuncio = { ativo: false, pulavel: false, x: 0, y: 0, w: 0, h: 0 };
  document.body.classList.remove('toque-nativo');
  atualizarAnuncio();
}

function aoReceberAnuncio(ev) {
  const d = ev.data;
  if (!ANDROID || !d || typeof d !== 'object' || d.ldAnuncio !== true) return;
  const p = S.player;
  if (!p) return;
  if (!MOCK) {
    let host = '';
    try { host = new URL(ev.origin).hostname; } catch { /* nada */ }
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return;
  }
  const janela = p.janela?.();
  if (janela && ev.source !== janela) return; // aviso de outro quadro
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  S.anuncio = { ativo: !!d.ativo, pulavel: !!d.ativo && !!d.pulavel, x: n(d.x), y: n(d.y), w: n(d.w), h: n(d.h) };
  if (S.anuncio.ativo) p.revelar?.(); // o anúncio (e o "Pular") precisa aparecer
  atualizarAnuncio();
}

function atualizarAnuncio() {
  const a = S.anuncio;
  $('#selo-anuncio').hidden = !a.ativo;
  $('#selo-anuncio-texto').textContent = a.pulavel ? 'Anúncio' : 'Anúncio · aguarde';
  $('#btn-pular').hidden = !(a.ativo && a.pulavel);
  if (S.yt.fase === 'procurando' || S.yt.fase === 'baixando') mostrarCarregando();
}

let pulando = false;
/** "Pular anúncio": o gancho clica no botão do YouTube; se o YouTube ignorar, o app toca nele de verdade. */
async function pularAnuncio() {
  const p = S.player;
  if (!p || pulando) return;
  pulando = true;
  try {
    p.pularAnuncio?.();
    await espera(700);
    if (S.player !== p || !S.anuncio.ativo || !S.anuncio.pulavel) return;
    const r = p.retangulo?.();
    const a = S.anuncio;
    if (!r || !window.LDNativo || !APP_NOVO || a.w <= 0) {
      toast('O YouTube não deixou pular. Tente de novo em instantes.');
      return;
    }
    const x = r.left + a.x + a.w / 2;
    const y = r.top + a.y + a.h / 2;
    document.body.classList.add('toque-nativo'); // o toque passa por cima da janela e chega ao player
    try {
      window.LDNativo.postMessage(JSON.stringify({ acao: 'tocar', x, y, largura: window.innerWidth }));
    } catch { /* nada */ }
    await espera(900);
    document.body.classList.remove('toque-nativo');
    if (S.player === p && S.anuncio.ativo && S.anuncio.pulavel) toast('O YouTube não deixou pular. Tente de novo em instantes.');
  } finally {
    pulando = false;
  }
}

/** Cópia de uma legenda que o player baixou (vinda do gancho do app Android). */
function aoReceberLegenda(ev) {
  const d = ev.data;
  if (!ANDROID || !d || typeof d !== 'object' || d.ldLegenda !== true) return;
  let host = '';
  try { host = new URL(ev.origin).hostname; } catch { /* nada */ }
  if (!MOCK && !/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return;
  const reg = S.registro;
  if (!reg) return;
  const info = infoUrl(d.url);
  const nome = `${info.idioma || '?'}${info.automatica ? '/asr' : ''}`;
  if (info.video === reg.id && Number(d.status) !== 200) diag(`legenda ${nome}: HTTP ${d.status} (${d.via || '?'})`);
  if (Number(d.status) !== 200) return;
  // Legenda de um anúncio (outro vídeo) ou traduzida pelo YouTube: não serve.
  if (info.video !== reg.id || info.traducao) return;
  const r = lerTimedText(d.texto);
  if (!r.falas?.length) { diag(`legenda ${nome} veio sem falas: ${r.erro || '?'} (${String(d.texto || '').length} letras, ${d.via || '?'})`); return; }
  const cap = { idioma: info.idioma, automatica: info.automatica, falas: r.falas };
  S.yt.capturas.set(chaveFaixa(info.idioma, info.automatica), cap);
  // Formato pedido pelo player (fmt) e quantas falas trazem o tempo de cada palavra: sem ele, a
  // legenda automática não ganha a pontuação pelas pausas (só a melhorada, que lê o texto).
  const comPalavras = r.falas.filter((x) => x.ps?.length).length;
  diag(`legenda capturada: ${info.idioma}${info.automatica ? '/asr' : ''}, ${r.falas.length} falas, ${r.formato}${info.formato ? ` (fmt=${info.formato})` : ''}, tempo por palavra em ${comPalavras} (${d.via || '?'})`);
  const f = S.yt.faixa;
  if (S.yt.estado === 'pegando' && f && f.languageCode === info.idioma && (f.kind === 'asr') === info.automatica) {
    aplicarLegendaYoutube(cap);
  }
}

function aplicarLegendaYoutube(cap) {
  const reg = S.registro;
  const p = S.player;
  if (!reg) return;
  clearTimeout(S.yt.timer);
  const titulo = reg.titulo || p?.titulo() || '';
  const nome = nomeFaixa(S.yt.faixa || { languageCode: cap.idioma, kind: cap.automatica ? 'asr' : '' });
  // "(auto-generated)" no nome faz o app montar frases inteiras, como nos arquivos do DownSub.
  const rotulo = cap.automatica ? `${nomeIdioma(codigoTradutor(cap.idioma) || cap.idioma, 'en')} (auto-generated)` : nome;
  reg.estudo = { arquivo: `[${rotulo}] ${titulo || 'YouTube'}`, falas: cap.falas, origem: 'youtube', idioma: cap.idioma, automatica: !!cap.automatica };
  if (S.yt.trocando) { reg.traducao = null; reg.ajusteEstudo = 0; reg.ajusteTraducao = 0; }
  reg.traducaoAuto = null;
  if (!reg.titulo && titulo) reg.titulo = titulo;
  S.yt.estado = 'ok';
  S.yt.faixa = null;
  S.tituloConferido = true; // a legenda veio do próprio vídeo: não há o que conferir
  p?.esconderLegendas?.();
  const concluir = async () => {
    // Vídeo novo: antes de começar, a explicação de como avançar e retroceder o vídeo (até a pessoa marcar
    // "não mostrar mais"). O vídeo espera parado, coberto; depois começa com entrada suave.
    if (!S.yt.trocando && (S.yt.preparando || S.yt.fase) && precisaExplicarGestos()) {
      S.yt.fase = 'gestos';
      const carregandoAberto = !$('#tela-carregando').hidden;
      $('#tela-carregando').hidden = true;
      p?.pausar();
      // 1 s entre a saída da janela do idioma e a explicação (e um instante depois de "Baixando a legenda").
      let espera = S.idiomaSaiuEm ? S.idiomaSaiuEm + PAUSA_ENTRE_JANELAS - performance.now() : 0;
      if (carregandoAberto) espera = Math.max(espera, SAIDA_JANELA + 250);
      S.idiomaSaiuEm = 0;
      if (espera > 0) {
        await esperarMs(espera);
        if (S.registro !== reg || S.player !== p || S.yt.fase !== 'gestos') return;
      }
      const seguir = await mostrarExplicacaoGestos();
      if (!seguir || S.registro !== reg || S.player !== p || S.yt.fase !== 'gestos') return;
    }
    // Vídeo novo: começa do início, com som. Troca de idioma: volta como estava.
    if (S.yt.preparando || S.yt.fase) finalizarPreparo(S.yt.trocando ? !!S.yt.retorno?.tocava : true);
    salvarVideo(reg);
    zerarRepeticao();
    reprocessar();
    atualizarAviso();
  };
  // Pontuação melhorada instalada: pontua antes de o vídeo começar (a janela mostra o andamento).
  const info = infoPontuacao(reg);
  if (info && (S.yt.preparando || S.yt.fase)) {
    S.yt.fase = 'pontuando';
    mostrarCarregando();
    pontuarComModelo(reg, info).finally(() => {
      if (S.registro === reg && S.yt.fase === 'pontuando') concluir();
    });
    return;
  }
  concluir();
  pontuarAoFundo();
}

// ============================================================ pontuação melhorada (modelo no celular)

/** O que mandar ao modelo para este vídeo, ou null (não se aplica, pacote ausente ou já pontuado). */
function infoPontuacao(reg) {
  if (!S.ajustes.pontuacaoModelo || !reg?.estudo?.falas) return null;
  const pac = pacoteDoIdioma(reg.estudo.idioma || '');
  if (!pac || S.pacotes[pac.id] !== 'pronto') return null;
  const info = palavrasParaPontuar({ estudo: reg.estudo }, OPCOES_PROCESSAR);
  if (!info) return null;
  const feito = reg.estudo.pontuacaoModelo;
  if (feito && feito.pacote === pac.id && feito.conferencia === info.conferencia) return null;
  return { ...info, pacote: pac, estudo: reg.estudo };
}

/** Roda o modelo e guarda o resultado na legenda do vídeo. Devolve true se deu certo. */
async function pontuarComModelo(reg, info) {
  S.modelo?.ctrl.abort();
  const ctrl = new AbortController();
  const estado = { reg, ctrl, feitas: 0, total: 0 };
  S.modelo = estado;
  atualizarAviso();
  try {
    const r = await pontuarPalavras(info.pacote.id, info.palavras, reg.estudo.idioma || '', {
      sinal: ctrl.signal,
      aoProgresso: (feitas, total) => {
        estado.feitas = feitas;
        estado.total = total;
        if (S.yt.fase === 'pontuando') mostrarCarregando();
        atualizarAviso();
      },
    });
    if (reg.estudo !== info.estudo || r.length !== info.palavras.length) return false; // trocou de legenda
    reg.estudo.pontuacaoModelo = { pacote: info.pacote.id, conferencia: info.conferencia, palavras: r.map((x) => x.w) };
    salvarVideo(reg);
    return true;
  } catch (e) {
    if (e?.name !== 'AbortError') {
      diag(`pontuação melhorada falhou: ${detalheErro(e)}`);
      toast(explicarErro(e, 'pontuar'), 7000);
    }
    return false;
  } finally {
    if (S.modelo === estado) S.modelo = null;
    atualizarAviso();
  }
}

/** Vídeo já aberto (reaberto, pacote recém-baixado ou ajuste ligado): pontua sem parar o vídeo. */
function pontuarAoFundo() {
  const reg = S.registro;
  const info = infoPontuacao(reg);
  if (!info || (S.modelo && S.modelo.reg === reg)) return;
  pontuarComModelo(reg, info).then((ok) => {
    if (ok && S.registro === reg) reprocessar();
  });
}

/** Botão "Usar pontuação simples" da janela de carregamento: para o modelo e segue. */
function pularPontuacao() {
  S.modelo?.ctrl.abort();
}

// ---- Mensagens de erro para pessoas (#2, 22/11/2026) ----
// Nada de texto técnico (inglês, nomes de funções, códigos) na tela: cada erro vira o que aconteceu e o
// que fazer, em português (a interface traduz para o idioma do celular). O detalhe técnico vai só para
// o diagnóstico (Copiar diagnóstico).

/** Texto técnico do erro (para o diagnóstico). */
function detalheErro(e) {
  if (!e) return '';
  if (typeof e === 'string') return e;
  return `${e.name || 'Erro'}: ${e.message || e}`;
}

/** Mensagens que nós mesmos escrevemos (já são para pessoas). */
const MSGS_NOSSAS = [
  /^Falta espaço/, /^Sem internet/, /^O download foi interrompido/, /^O Android pausou/,
  /^A internet caiu/, /^Não consegui (terminar|baixar|instalar|criar|gravar)/, /^O site dos pacotes/,
  /^Este aparelho não consegue/, /^O app (não respondeu|não conseguiu)/,
];

/**
 * Erro → frase objetiva e didática. etapa: 'baixar' (download do pacote), 'instalar' (copiar o pacote
 * baixado pelo app para dentro da página) ou 'pontuar' (rodar o modelo).
 */
function explicarErro(e, etapa) {
  const msg = typeof e === 'string' ? e : String(e?.message || '');
  const nome = typeof e === 'string' ? '' : String(e?.name || '');
  if (nome === 'QuotaExceededError' || /quota|Falta espaço|No space|ENOSPC/i.test(msg)) {
    return 'Falta espaço no celular. Apague fotos, vídeos ou apps que não usa e toque em Tentar de novo.';
  }
  if (etapa === 'pontuar') {
    if (/memory|memória|Out of memory|RangeError|allocation/i.test(msg + nome)) {
      return 'O celular ficou sem memória para a pontuação melhorada. Feche outros apps e abra o vídeo de novo. Por enquanto, usei a pontuação simples.';
    }
    if (/não está no aparelho|not found|404/i.test(msg)) {
      return 'O pacote da pontuação melhorada está incompleto. Abra ⚙ Ajustes, apague o pacote e baixe de novo. Por enquanto, usei a pontuação simples.';
    }
    return 'A pontuação melhorada não funcionou neste vídeo. Usei a pontuação simples (pelas pausas da fala).';
  }
  if (/incompleto|recomeçou|maior que o esperado/.test(msg)) {
    return etapa === 'instalar'
      ? 'O download terminou, mas um arquivo chegou com defeito. Toque em Tentar de novo para baixar outra vez.'
      : 'Um arquivo chegou incompleto. Toque em Tentar de novo: o download continua de onde parou.';
  }
  if (MSGS_NOSSAS.some((re) => re.test(msg))) return msg;
  const servidor = msg.match(/respondeu (\d{3})/);
  if (servidor) {
    return Number(servidor[1]) >= 500 || Number(servidor[1]) === 429
      ? 'O site dos pacotes está fora do ar ou ocupado agora. Espere alguns minutos e toque em Tentar de novo.'
      : 'O site dos pacotes não entregou o arquivo. Toque em Tentar de novo; se continuar, avise o Claude (Copiar diagnóstico).';
  }
  if (etapa === 'instalar') {
    return 'O download terminou, mas não consegui guardar o pacote no app. Toque em Tentar de novo: não precisa baixar outra vez.';
  }
  if (nome === 'TypeError' || /network|fetch|Failed|conex|connection|timeout|reset|Load failed/i.test(msg)) {
    return 'A internet caiu ou ficou lenta demais durante o download. Confira o Wi‑Fi e toque em Tentar de novo: ele continua de onde parou.';
  }
  return 'Não consegui terminar o download. Toque em Tentar de novo.';
}

async function atualizarEstadoPacotes() {
  for (const id of Object.keys(PACOTES)) S.pacotes[id] = await estadoPacote(id);
  renderPacotes();
}

const MB = (bytes) => formatarNumero(bytes / 1e6, 0); // MB como o Hugging Face e o Android mostram

async function baixarPacoteUI(id) {
  if (S.download?.ctrl) return;
  // O app já baixou e só faltou guardar: guarda de novo, sem baixar outra vez.
  if (S.download?.id === id && S.download.reinstalar) { instalarPacoteNativo(id, S.download.reinstalar); return; }
  if (downloadNativo()) { baixarPacoteNativo(id); return; }
  const ctrl = new AbortController();
  S.download = { id, feitos: 0, total: await tamanhoDownload(id), ctrl };
  renderPacotes();
  try {
    await baixarPacote(id, {
      sinal: ctrl.signal,
      aoProgresso: (feitos, total) => {
        if (S.download?.ctrl !== ctrl) return;
        S.download.feitos = feitos;
        S.download.total = total;
        renderPacotes();
      },
    });
    S.download = null;
    S.pacotes[id] = 'pronto';
    toast(`Pontuação melhorada (${PACOTES[id].nome}) instalada.`, 3000);
    renderPacotes();
    pontuarAoFundo(); // o vídeo aberto já ganha a pontuação nova
  } catch (e) {
    if (e?.name !== 'AbortError') diag(`download do pacote ${id} falhou: ${detalheErro(e)}`);
    S.download = e?.name === 'AbortError' ? null : { id, erro: explicarErro(e, 'baixar') };
    renderPacotes();
  }
}

// ---- App Android 9+: quem baixa é o Android ----
// O download continua com o app em segundo plano (a barra de progresso fica nas notificações).
// O app avisa o andamento em window.ldModelosEstado; no fim, a página copia os arquivos para o cache.

/** O app Android sabe baixar os pacotes sozinho? */
function downloadNativo() {
  return ANDROID && APK >= 9 && !!window.LDNativo;
}

function mandarAoApp(msg) {
  try { window.LDNativo?.postMessage(JSON.stringify(msg)); return true; } catch { return false; }
}

/** Download em andamento pelo app: o "Cancelar download" da página pede ao app para parar. */
function novoDownloadNativo(id, total = 0) {
  const ctrl = new AbortController();
  ctrl.signal.addEventListener('abort', () => mandarAoApp({ acao: 'cancelarModelos' }), { once: true });
  S.download = { id, feitos: 0, total, ctrl, nativo: true };
  return S.download;
}

async function baixarPacoteNativo(id) {
  let arquivos;
  try {
    arquivos = await arquivosDoPacote(id);
  } catch (e) {
    diag(`lista do pacote ${id} falhou: ${detalheErro(e)}`);
    S.download = { id, erro: explicarErro(e, 'baixar') };
    renderPacotes();
    return;
  }
  if (S.download?.ctrl) return;
  novoDownloadNativo(id, arquivos.reduce((s, a) => s + a.bytes, 0));
  renderPacotes();
  const ok = mandarAoApp({ acao: 'baixarModelos', id, nome: PACOTES[id].nome, arquivos });
  if (!ok) { S.download = { id, erro: 'O app não respondeu.' }; renderPacotes(); }
}

/** O app Android chama esta função com o estado da voz mais clara (ServicoVoz.estadoPublico). */
window.ldVozEstado = (texto) => voz.aoEstado(texto);

/** O app Android chama esta função com o estado do download: { id, estado, feitos, total, erro, arquivos }. */
window.ldModelosEstado = (texto) => {
  let e;
  try { e = JSON.parse(texto); } catch { return; }
  if (!e || typeof e !== 'object') return;
  const id = e.id;
  const d = S.download;
  if (e.estado === 'nada') return;
  if (!PACOTES[id]) return;
  if (e.detalhe) diag(`app, pacote ${id}: ${e.estado} (${e.detalhe})`);
  if (e.estado === 'pedindoPermissao' || e.estado === 'semPermissao') {
    // O download só começa com a permissão de notificações (#1): o Android pergunta; se a pessoa negar,
    // o cartão explica e o botão pede de novo (ou abre as configurações, quando o Android não pergunta mais).
    if (d?.instalando) return;
    S.download = { id, permissao: e.estado === 'pedindoPermissao' ? 'pedindo' : e.bloqueado ? 'bloqueada' : 'negada' };
    renderPacotes();
    return;
  }
  if (e.estado === 'baixando') {
    if (d?.instalando) return;
    // Página aberta (ou recarregada) com o download já em andamento: mostra a barra.
    const atual = d?.ctrl && d.id === id ? d : novoDownloadNativo(id);
    atual.feitos = Number(e.feitos) || 0;
    atual.total = Number(e.total) || atual.total;
    renderPacotes();
  } else if (e.estado === 'pronto') {
    instalarPacoteNativo(id, e.arquivos);
  } else if (e.estado === 'erro') {
    if (d?.instalando) return;
    S.download = { id, erro: explicarErro(String(e.erro || ''), 'baixar') };
    renderPacotes();
  } else if (e.estado === 'cancelado') {
    if (d?.nativo && d.id === id && !d.instalando) { S.download = null; renderPacotes(); }
  }
};

/** O app terminou o download: copia os arquivos para o cache dos pacotes e pede ao app para apagar os dele. */
async function instalarPacoteNativo(id, arquivos) {
  if (S.download?.instalando) return;
  const d = S.download?.ctrl && S.download.id === id ? S.download : novoDownloadNativo(id);
  d.instalando = true;
  d.feitos = 0;
  renderPacotes();
  try {
    await instalarArquivosBaixados(id, arquivos, {
      sinal: d.ctrl.signal,
      aoProgresso: (feitos, total) => {
        if (S.download !== d) return;
        d.feitos = feitos;
        d.total = total;
        renderPacotes();
      },
    });
    mandarAoApp({ acao: 'apagarModelos' });
    if (S.download === d) S.download = null;
    S.pacotes[id] = 'pronto';
    toast(`Pontuação melhorada (${PACOTES[id].nome}) instalada.`, 3000);
    renderPacotes();
    pontuarAoFundo();
  } catch (e) {
    if (e?.name === 'AbortError') {
      mandarAoApp({ acao: 'apagarModelos' }); // a pessoa cancelou: libera o espaço
      if (S.download === d) S.download = null;
    } else {
      // Os arquivos baixados pelo app ficam: "Tentar de novo" só guarda outra vez, sem baixar de novo.
      diag(`guardar o pacote ${id} falhou: ${detalheErro(e)}`);
      const defeito = /incompleto/.test(String(e?.message)); // arquivo do app com defeito: baixa de novo
      if (defeito) mandarAoApp({ acao: 'apagarModelos' });
      if (S.download === d) S.download = { id, erro: explicarErro(e, 'instalar'), reinstalar: defeito ? null : arquivos };
    }
    renderPacotes();
  }
}

async function apagarPacoteUI(id) {
  const ok = await dialogo({
    texto: `Apagar a pontuação melhorada (${PACOTES[id].nome})? Libera cerca de ${MB(PACOTES[id].bytesModelo)} MB. Dá para baixar de novo depois.`,
    ok: 'Apagar',
  });
  if (!ok) return;
  if (S.modelo) S.modelo.ctrl.abort();
  await apagarPacote(id);
  await atualizarEstadoPacotes();
}

/** Desenha o estado de um pacote num bloco (cartão da escolha do idioma ou linha dos Ajustes). */
function desenharPacote(bloco, id) {
  const p = PACOTES[id];
  const d = S.download?.id === id ? S.download : null;
  const pronto = S.pacotes[id] === 'pronto';
  const est = bloco.querySelector('.pm-estado');
  const txt = bloco.querySelector('.pm-texto');
  const barra = bloco.querySelector('.pm-barra');
  const baixar = bloco.querySelector('.pm-baixar');
  const cancelar = bloco.querySelector('.pm-cancelar');
  const apagar = bloco.querySelector('.pm-apagar');
  bloco.dataset.estado = d?.ctrl ? 'baixando' : pronto ? 'pronto' : d?.erro || d?.permissao ? 'erro' : 'ausente';
  barra.hidden = !d?.ctrl;
  cancelar.hidden = !d?.ctrl;
  baixar.hidden = pronto || !!d?.ctrl || d?.permissao === 'pedindo' || (!!S.download?.ctrl && !d);
  if (apagar) apagar.hidden = !pronto;
  if (d?.ctrl) {
    const pct = d.total ? Math.floor((100 * d.feitos) / d.total) : 0;
    barra.firstElementChild.style.width = `${pct}%`;
    est.textContent = `${pct}%`;
    txt.textContent = d.instalando
      ? `Instalando… ${MB(d.feitos)} de ${MB(d.total)} MB.`
      : d.nativo
        ? `Baixando… ${MB(d.feitos)} de ${MB(d.total)} MB. Pode começar o vídeo ou sair do app: o download continua (o andamento fica nas notificações).`
        : `Baixando… ${MB(d.feitos)} de ${MB(d.total)} MB. Pode começar o vídeo: a pontuação entra quando terminar.`;
  } else if (pronto) {
    est.textContent = 'Instalada';
    txt.textContent = 'O modelo roda no celular, sem internet.';
  } else if (d?.permissao === 'pedindo') {
    est.textContent = '';
    txt.textContent = 'Responda ao aviso do Android: toque em Permitir. É pelas notificações que o app mostra o andamento do download.';
  } else if (d?.permissao) {
    est.textContent = 'Falta permissão';
    if (d.permissao === 'bloqueada') {
      txt.textContent = 'O download precisa da permissão de notificações, e o Android não vai perguntar de novo. Toque em Abrir configurações, ligue as notificações do Legenda Dupla e volte ao app: o download começa sozinho.';
      baixar.textContent = 'Abrir configurações';
    } else {
      txt.textContent = 'O download precisa da permissão de notificações: é por ela que o Android mostra o andamento e deixa o download continuar com o app fechado. Toque em Tentar de novo e escolha Permitir.';
      baixar.textContent = 'Tentar de novo';
    }
  } else if (d?.erro) {
    est.textContent = 'Falhou';
    txt.textContent = d.erro;
    baixar.textContent = 'Tentar de novo';
  } else {
    est.textContent = '';
    const total = p.bytesModelo + p.bytesSp + (Object.values(S.pacotes).includes('pronto') ? 0 : 14848852);
    txt.textContent = `${p.descricao}: pontos, vírgulas, interrogações e maiúsculas de nomes, colocados por um modelo de IA que roda no celular. Baixa uma vez só (${MB(total)} MB, use Wi‑Fi).`;
    baixar.textContent = `Baixar (${MB(total)} MB)`;
  }
}

function renderPacotes() {
  for (const bloco of $$('[data-pacote]')) desenharPacote(bloco, bloco.dataset.pacote);
  atualizarCartaoPontuacao();
}

/** Cartão da janela de escolha do idioma: aparece só para legenda automática de um idioma com pacote. */
function atualizarCartaoPontuacao() {
  const cartao = $('#cartao-pontuacao');
  if (!cartao) return;
  const faixa = S.faixasEscolha?.[Number($('#sel-legenda-video').value)];
  const pac = faixa && faixa.kind === 'asr' && pontuacaoSuportada() ? pacoteDoIdioma(faixa.languageCode) : null;
  cartao.hidden = !pac;
  if (!pac) return;
  cartao.dataset.pacote = pac.id;
  desenharPacote(cartao, pac.id);
  $('#pm-usar').hidden = S.pacotes[pac.id] !== 'pronto';
  $('#pm-usar input').checked = !!S.ajustes.pontuacaoModelo;
}

// ============================================================ primeiro play (7.2)

async function tocarPrimeiraVez() {
  const p = S.player;
  if (!p) return;
  if (precisaExplicarGestos() && !S.gestosNestaAbertura) {
    S.gestosNestaAbertura = true;
    const seguir = await mostrarExplicacaoGestos();
    if (!seguir || S.player !== p) return;
  }
  entradaSuave();
  pedirInicio();
  p.tocar();
  setTimeout(() => {
    if (S.player === p && !S.primeiroPlay && [-1, 5].includes(p.estado())) mostrarAvisoToque();
  }, 1500);
}

function mostrarAvisoToque() {
  if (S.primeiroPlay) return;
  // O vídeo espera o toque da pessoa: não é internet ruim.
  S.rede.abrindoDesde = 0;
  if (S.rede.naAbertura) { S.rede.travadoDesde = 0; S.rede.naAbertura = false; }
  $('#btn-tocar-grande').hidden = true;
  $('#aviso-toque').hidden = false;
}

function aoMudarEstado(st) {
  const antes = S.tocandoLogico;
  // O estado 3 (carregando) logo depois do 1 continua sendo "tocando" para a interface.
  S.tocandoLogico = st === 1 || (st === 3 && antes);
  if ((st === 1 || st === 3) && !S.primeiroPlay) {
    $('#btn-tocar-grande').hidden = true;
  }
  if (st === 1 && !S.primeiroPlay) {
    S.primeiroPlay = true;
    $('#aviso-toque').hidden = true;
    document.body.classList.add('gestos-ativos');
  }
  // Pedido de legenda feito antes de um anúncio pode se perder: pede de novo quando o vídeo toca.
  if (st === 1 && S.yt.estado === 'pegando' && S.yt.faixa) S.player?.pedirLegenda?.(S.yt.faixa);
  if (st === 1 && !S.yt.preparando && !S.yt.fase && !S.anuncio.ativo) avisarHistorico('inicio');
  if (st === 2 || st === 0) avisarHistorico('progresso', true);
  if (st !== 1 && st !== 3) gravarTempoAssistido(); // P08: pausou ou acabou
  if (st === 2 || st === 0) S.rede.abrindoDesde = 0; // pausado: não espera mais o vídeo começar
  if (st === 1 && !S.ajustouVelInicio && S.pronto) {
    S.ajustouVelInicio = true;
    aplicarVelocidadeSalva(); // o player pode ter ignorado o pedido feito antes de tocar
    lerTitulo();
  }
  if (st === 1) { S.fundo.pausaSistema = false; avisarMidiaTocando(); }
  else if (st === 2 || st === 0) avisarMidia('pausado');
  atualizarBotaoPlay();
  controlesAoMudarEstado();
  if (S.tocandoLogico !== antes) renderLegenda(false); // modo "só quando pausar"
  if (S.tocandoLogico) {
    pedirTelaLigada();
  } else if (st !== 3) {
    soltarTelaLigada();
    if (st === 2 || st === 0) salvarPosicao();
  }
  if (!S.raf && !S.lacoFundo) iniciarLaco();
}

function lerTitulo() {
  const reg = S.registro;
  const t = S.player?.titulo();
  if (reg && t && !reg.titulo) {
    reg.titulo = t;
    if (reg.estudo || !ANDROID) salvarVideo(reg); // no app, o vídeo só entra na lista com a legenda
    $('#titulo-video').textContent = tituloAtual();
    if (S.tocandoLogico) avisarMidiaTocando(); // a notificação passa a mostrar o título
  }
  conferirTitulo(t);
}

/** Avisa se o título do vídeo não bate com o título no nome do arquivo de legenda. */
function conferirTitulo(tituloVideo) {
  const reg = S.registro;
  if (!reg || !tituloVideo || S.tituloConferido) return;
  S.tituloConferido = true;
  const nome = reg.estudo?.arquivo || '';
  if (reg.estudo?.origem === 'youtube') return; // a legenda veio do próprio vídeo
  if (!/^\s*\[/.test(nome)) return; // só nomes no padrão do DownSub trazem o título
  const doArquivo = tituloDoArquivo(nome);
  if (titulosParecidos(tituloVideo, doArquivo)) return;
  toast(`Atenção: as legendas parecem ser de outro vídeo. Arquivo: “${doArquivo}”. Vídeo: “${tituloVideo}”. Confira o link.`, 9000);
}

function atualizarBotaoPlay() {
  const tocando = S.tocandoLogico;
  const b = $('#btn-play');
  b.classList.toggle('tocando', tocando);
  b.setAttribute('aria-label', tocando ? 'Pausar' : 'Tocar');
}

function alternarPlay() {
  const p = S.player;
  if (!p) return;
  if (!S.primeiroPlay) { tocarPrimeiraVez(); return; }
  pedirAoPlayer(p.estado() !== 1);
  // Em pé, o botão amarelo não mostra nada por cima do vídeo; em tela cheia ele faz parte dos botões que aparecem.
  if (document.body.classList.contains('imersivo')) mostrarControles(); else contarControles();
}

// ============================================================ como avançar e retroceder o vídeo (explicação) e entrada suave

function precisaExplicarGestos() {
  return !S.ajustes.gestosExplicados && (!MOCK || GESTOS_MOCK);
}

/**
 * Janela com a animação dos gestos (deslizar para um lado e para o outro). Respeita "Inverter direção
 * do arraste". Devolve true no Concluir e false se a pessoa saiu pelo voltar do celular.
 */
function mostrarExplicacaoGestos() {
  if (S.fimExplicacao) S.fimExplicacao(false);
  return new Promise((resolve) => {
    const inv = !!S.ajustes.inverterArraste;
    const retroceder = 'retrocede o vídeo';
    const avancar = 'avança o vídeo';
    $('#gestos-acao-direita').textContent = inv ? avancar : retroceder;
    $('#gestos-acao-esquerda').textContent = inv ? retroceder : avancar;
    // Ícones, barra do tempo e legenda da demonstração andam no sentido do gesto: com a direção invertida,
    // deslizar para a direita avança.
    $('#demo-gestos').classList.toggle('invertido', inv);
    const caixa = $('#gestos-nao-mostrar');
    caixa.checked = !!S.ajustes.gestosExplicados;
    const tela = $('#tela-gestos');
    tela.hidden = false;
    $('#gestos-ok').focus();
    const fim = (concluiu) => {
      S.fimExplicacao = null;
      $('#gestos-ok').onclick = null;
      tela.hidden = true;
      if (concluiu && S.ajustes.gestosExplicados !== caixa.checked) {
        S.ajustes.gestosExplicados = caixa.checked;
        salvar();
      }
      resolve(concluiu);
    };
    S.fimExplicacao = fim;
    $('#gestos-ok').onclick = () => fim(true);
  });
}

/**
 * Vídeo já salvo aberto no app Android: começa sozinho. Com a explicação dos gestos pendente, ela aparece
 * na hora (o vídeo carrega escondido por trás); ao fechar, entrada suave e o vídeo toca. Sem a explicação,
 * a entrada suave começa já no toque do vídeo e ele toca assim que o player estiver pronto.
 */
async function iniciarSozinho(p) {
  if (precisaExplicarGestos() && !S.gestosNestaAbertura) {
    S.gestosNestaAbertura = true;
    esconderParaEntrada(true);
    const seguir = await mostrarExplicacaoGestos();
    if (!seguir || S.player !== p) return;
  }
  entradaSuave();
  pedirInicio();
  // Espera o player carregar (P04: sem limite; com a internet ruim, o carregando e o aviso de reconexão
  // aparecem enquanto isso, e o player é recriado se não ficar pronto).
  while (S.player === p && !S.pronto) await espera(100);
  if (S.player !== p || !S.pronto || S.primeiroPlay) return;
  p.tocar();
  setTimeout(() => {
    if (S.player === p && !S.primeiroPlay && [-1, 5].includes(p.estado())) mostrarAvisoToque();
  }, 1500);
}

/** Vídeo e legenda escondidos (escuros) até a entrada suave começar. */
function esconderParaEntrada(sim) {
  for (const el of [$('#area-video'), $('#caixa-legenda')]) el.classList.toggle('antes-da-entrada', sim);
}

/** Vídeo e legenda aparecem devagar (fade in) quando o vídeo começa. */
function entradaSuave() {
  esconderParaEntrada(false);
  for (const el of [$('#area-video'), $('#caixa-legenda')]) {
    el.classList.remove('entrada-suave');
    void el.offsetWidth; // reinicia a animação
    el.classList.add('entrada-suave');
    el.addEventListener('animationend', () => el.classList.remove('entrada-suave'), { once: true });
  }
}

// ============================================================ internet fraca ou sem internet
// Com a internet caída ou fraca, o player do YouTube fica parado carregando e parecia que o app tinha
// travado. Agora aparece por cima do vídeo o aviso animado "Tentando reconectar à Internet…", e o app:
// pede o trecho de novo de tempos em tempos enquanto estiver travado; quando a internet volta, continua
// do mesmo ponto (e recarrega o player, se ele deu erro sem internet). Os gestos continuam funcionando.

const REDE_AVISO_MS = 2500; // carregando por mais que isto: mostra o aviso
const REDE_CUTUCAR_MS = 8000; // ainda travado: pede o trecho de novo (e a cada 10 s depois disso)
const REDE_GRACA_MS = 4000; // de volta ao app: tempo sem aviso enquanto o player retoma
// P03: passar falas rápido por gestos faz o player carregar a cada salto. Antes, o "parado desde" não
// recomeçava a cada salto e somava o carregamento de vários saltos seguidos: com 2,5 s passando falas, o aviso
// aparecia com o Wi-Fi perfeito. Agora o tempo parado conta a partir do último salto, e logo depois de um
// salto o aviso espera mais (o YouTube precisa baixar o trecho novo). Sem internet, o aviso do aparelho
// (ldRede) continua aparecendo na hora.
const REDE_AVISO_SALTO_MS = 5000; // parado logo depois de um salto: só mostra o aviso depois disto
const REDE_SALTO_RECENTE_MS = 1500; // "logo depois de um salto"
// P04: o vídeo pedido para começar (abertura) e ainda parado também conta como "quer tocar" (antes só contava
// depois do primeiro play, e com a internet ruim ficava só a tela preta). Na abertura o aviso espera mais.
const REDE_ABERTURA_MS = 10000; // abertura sem o vídeo andar: mostra o aviso depois disto
const CARREGANDO_ATRASO_MS = 300; // parado por mais que isto: mostra o carregando sobre o vídeo
let timerGracaRede = 0;

function zerarRede() {
  const r = S.rede;
  Object.assign(r, { andandoEm: 0, ultimoT: -1, travadoDesde: 0, ultimaCutucada: 0, cutucadas: 0, querTocar: false, recarregar: false, reabrir: null, aposSalto: false, abrindoDesde: 0, naAbertura: false });
  atualizarAvisoRede();
  atualizarCarregandoVideo();
}

/** O vídeo foi pedido para começar (tocar pela primeira vez): até ele andar, conta como "quer tocar". */
function pedirInicio() {
  S.rede.abrindoDesde = performance.now();
  S.rede.querTocar = true;
}

/**
 * P04: anel de carregando sobre o vídeo, como no YouTube: aparece quando o vídeo deveria estar tocando e
 * está parado (abertura, espera do ponto salvo, carregamento depois de um salto ou de uma queda) há mais
 * de CARREGANDO_ATRASO_MS, e some assim que ele anda. Não aparece com o vídeo pausado, em anúncio, nem
 * junto com o aviso de reconexão (que já tem a própria animação).
 */
function atualizarCarregandoVideo() {
  const r = S.rede;
  const parado = !!r.travadoDesde && performance.now() - r.travadoDesde >= CARREGANDO_ATRASO_MS;
  const mostrar = parado && !!S.player && !paginaEscondida() && !$('#tela-assistir').hidden && !S.anuncio.ativo &&
    $('#aviso-rede').hidden && $('#video-preparando').hidden && $('#erro-player').hidden && $('#aviso-toque').hidden;
  const el = $('#video-carregando');
  if (el.hidden === mostrar) el.hidden = !mostrar;
}

/** Mostra, troca o texto ou esconde o aviso de reconexão. */
function atualizarAvisoRede(forcar = false) {
  const r = S.rede;
  const aberto = !!S.registro && !$('#tela-assistir').hidden;
  const agora = performance.now();
  const limite = r.naAbertura ? REDE_ABERTURA_MS : r.aposSalto ? REDE_AVISO_SALTO_MS : REDE_AVISO_MS;
  const travado = !!r.travadoDesde && agora - r.travadoDesde >= limite;
  // O vídeo está andando: a internet chega, mesmo que o aparelho diga o contrário (rede sem verificação).
  const andando = agora - r.andandoEm < 1500;
  const semInternet = !r.online && !andando;
  // App em segundo plano, ou acabou de voltar: nada de aviso (falso alarme ao sair do app e voltar).
  if (paginaEscondida() || agora < r.gracaAte) {
    if (!$('#aviso-rede').hidden) $('#aviso-rede').hidden = true;
    if (agora < r.gracaAte) {
      clearTimeout(timerGracaRede);
      timerGracaRede = setTimeout(() => atualizarAvisoRede(), r.gracaAte - agora + 50);
    }
    return;
  }
  const mostrar = aberto && (semInternet || travado || r.recarregar || !!r.reabrir || (forcar && semInternet));
  const aviso = $('#aviso-rede');
  if (!mostrar) {
    if (!aviso.hidden) aviso.hidden = true;
    return;
  }
  const titulo = r.online ? 'Internet fraca. Tentando reconectar…' : 'Sem Internet. Tentando reconectar…';
  const texto = r.online
    ? 'Carregando o vídeo. Ele continua sozinho quando a conexão melhorar.'
    : 'Confira o Wi-Fi ou os dados móveis. O vídeo continua sozinho quando a conexão voltar.';
  if ($('#aviso-rede-titulo').textContent !== titulo) $('#aviso-rede-titulo').textContent = titulo;
  if ($('#aviso-rede-texto').textContent !== texto) $('#aviso-rede-texto').textContent = texto;
  if (aviso.hidden) aviso.hidden = false;
}

/** A cada 250 ms (pelo laço): o vídeo quer tocar e o tempo não anda? */
function conferirRede(st, t) {
  const r = S.rede;
  const p = S.player;
  if (!p) return;
  if (S.yt.fase === 'recusado') { // P52: a janela do motivo está na tela; só sai se o vídeo começar mesmo assim
    if (st !== 1 || !S.registro?.estudo) return;
    S.yt.fase = null;
    mostrarCarregando();
  }
  const agora = performance.now();
  // Quer tocar: tocando, ou carregando depois de tocar. Pausa, fim e anúncio não contam. P04: o vídeo pedido
  // para começar e ainda parado (abertura) também conta; durante um anúncio, a espera da abertura recomeça.
  if (r.abrindoDesde && S.anuncio.ativo) r.abrindoDesde = agora;
  const abrindo = !!r.abrindoDesde && !S.anuncio.ativo && st !== 2 && st !== 0;
  const querTocar = abrindo || (S.primeiroPlay && !S.anuncio.ativo && (st === 1 || st === 3) && S.tocandoLogico);
  const andou = r.ultimoT < 0 || Math.abs(t - r.ultimoT) > 0.04;
  if (st === 1 && andou && r.ultimoT >= 0) {
    r.andandoEm = agora;
    r.abrindoDesde = 0; // o vídeo começou de verdade
  }
  if (!querTocar || (st === 1 && andou)) {
    r.ultimoT = t;
    r.naAbertura = false;
    if (r.travadoDesde) {
      if (r.cutucadas) diag(`internet: o vídeo voltou a andar (${Math.round((agora - r.travadoDesde) / 1000)} s parado)`);
      r.travadoDesde = 0;
      r.cutucadas = 0;
      if (!querTocar || st === 1) r.querTocar = false;
    }
    if (st === 1) r.querTocar = false;
    atualizarAvisoRede();
    atualizarCarregandoVideo();
    return;
  }
  // Parado: conta a partir do último salto (passar falas rápido não soma o carregamento de vários saltos).
  if (!r.travadoDesde || S.saltoEm > r.travadoDesde) {
    // Na abertura, conta desde o pedido de começar (a espera pelo player também é tempo parado).
    r.naAbertura = abrindo && !r.travadoDesde && S.saltoEm < r.abrindoDesde;
    r.travadoDesde = r.naAbertura ? r.abrindoDesde : agora;
    r.aposSalto = agora - S.saltoEm < REDE_SALTO_RECENTE_MS;
  }
  if (youtubeRecusou(st, agora - r.travadoDesde)) { mostrarRecusa(); return; }
  r.querTocar = true;
  atualizarAvisoRede();
  atualizarCarregandoVideo();
  // Com internet, mas travado: pede o trecho de novo. Depois de 3 tentativas, recarrega o player no mesmo ponto.
  if (r.online && agora >= r.gracaAte && agora - r.travadoDesde >= REDE_CUTUCAR_MS && agora - r.ultimaCutucada >= 10000) {
    // P04: player que nem ficou pronto (abertura com a internet ruim) é recriado já na segunda vez.
    if ((r.cutucadas >= 3 || (!S.pronto && r.cutucadas >= 1)) && S.registro?.estudo) {
      r.cutucadas = 0;
      recarregarPlayer();
    } else {
      r.cutucadas++;
      cutucarPlayer();
    }
  }
}

/** Pede ao player o trecho atual de novo (o YouTube refaz o download a partir dali). */
function cutucarPlayer() {
  const p = S.player;
  if (!p) return;
  S.rede.ultimaCutucada = performance.now();
  const t = p.tempo();
  diag(`internet: vídeo parado em ${t.toFixed(1)} s, pedindo o trecho de novo`);
  try { p.irPara(t, true); } catch { /* nada */ }
  if (S.rede.querTocar) p.tocar();
}

/** Recria o player no mesmo ponto (depois de um erro sem internet, ou travado demais). */
async function recarregarPlayer() {
  const p = S.player;
  const reg = S.registro;
  if (!p || !reg) return;
  const t = p.tempo();
  const tocar = S.rede.querTocar || S.tocandoLogico;
  S.rede.recarregar = false;
  S.rede.ultimaCutucada = performance.now();
  if (!reg.estudo) { abrirVideo(reg, t); return; } // ainda pegava a legenda: começa de novo
  diag(`internet: recarregando o player em ${t.toFixed(1)} s`);
  $('#erro-player').hidden = true;
  try {
    await p.carregar(reg.id, t);
  } catch (e) {
    if (S.player !== p) return;
    diag(`internet: o player não recarregou: ${detalheErro(e)}`);
    S.rede.recarregar = true; // tenta de novo na próxima volta da internet
    atualizarAvisoRede(true);
    return;
  }
  if (S.player !== p) return;
  S.pronto = true; // P04: o player recriado está pronto (o da abertura pode nunca ter ficado)
  aplicarVelocidadeSalva();
  if (tocar) p.tocar();
  else p.revelar?.(); // pausado: mostra a imagem do player (sem esperar o vídeo andar)
}

/** A internet voltou: continua de onde parou. */
function recuperarRede() {
  const r = S.rede;
  const reg = S.registro;
  if (!reg || !r.online) { atualizarAvisoRede(); return; }
  if (S.yt.fase === 'recusado') { reabrirRecusado(); return; } // P52: pode ser outra internet (dados móveis)
  if (r.reabrir && r.reabrir.reg === reg) {
    const { inicio } = r.reabrir;
    r.reabrir = null;
    abrirVideo(reg, inicio);
    return;
  }
  if (r.recarregar) { recarregarPlayer(); return; }
  // P04: o player da abertura não ficou pronto sem internet: recria no ponto salvo e começa.
  if (r.abrindoDesde && !S.pronto && reg.estudo) { recarregarPlayer(); return; }
  if (r.querTocar || S.player?.estado() === 3) cutucarPlayer();
  atualizarAvisoRede();
}

/**
 * Voltou ao app (ou a tela ligou): o tempo parado em segundo plano não conta como vídeo travado. Antes, o
 * "parado desde" antigo continuava valendo e o aviso de reconectar aparecia na hora, com o Wi-Fi perfeito.
 * O app Android (versão 14) confere a internet de novo e manda o estado atual.
 */
function voltouAoApp() {
  const r = S.rede;
  r.travadoDesde = 0;
  r.naAbertura = false;
  if (r.abrindoDesde) r.abrindoDesde = performance.now();
  r.aposSalto = false;
  r.ultimoT = -1;
  r.cutucadas = 0;
  r.gracaAte = performance.now() + REDE_GRACA_MS;
  if (APK >= 14) mandarAoApp({ acao: 'rede' });
  atualizarAvisoRede();
}

/** Aviso do aparelho (eventos online/offline da página e, no app Android 11+, o próprio Android). */
function aoMudarRede(online) {
  const r = S.rede;
  if (r.online === online) return;
  r.online = online;
  diag(`internet: ${online ? 'voltou' : 'caiu'}`);
  if (!online) {
    if (!paginaEscondida()) r.querTocar = r.querTocar || S.tocandoLogico;
    atualizarAvisoRede(true);
    return;
  }
  r.cutucadas = 0;
  // Um instante para a conexão firmar antes de pedir o vídeo de novo.
  setTimeout(recuperarRede, 800);
  setTimeout(() => { if (CANAL.estado === 'erro') pedirCanal(); }, 1500); // P31
}

window.addEventListener('online', () => aoMudarRede(true));
window.addEventListener('offline', () => aoMudarRede(false));
window.ldRede = (v) => aoMudarRede(v === '1' || v === true);

// ============================================================ histórico do YouTube (app Android 10+)
// O player embutido não põe o vídeo no histórico da conta. O app avisa o YouTube (com a conta conectada):
// "preparar" quando o vídeo abre (o app já busca os endereços de registro), "inicio" quando o vídeo começa
// de verdade (com som, sem anúncio) e "progresso" a cada 10 s, ao pausar, ao pular para outro ponto e ao
// sair (para o histórico guardar até onde a pessoa assistiu).

function avisarHistorico(evento, forcar = false) {
  const reg = S.registro;
  const p = S.player;
  if (!ANDROID || APK < 10 || !reg || !p) return;
  const agora = performance.now();
  if (evento === 'inicio') {
    if (S.histVideo === reg.id) return;
    S.histVideo = reg.id;
    S.histUltimo = agora;
  } else {
    if (S.histVideo !== reg.id) return;
    if (!forcar && agora - S.histUltimo < 10000) return;
    S.histUltimo = agora;
  }
  const t = p.tempo();
  if (!Number.isFinite(t)) return;
  mandarAoApp({ acao: 'historico', evento, video: reg.id, tempo: Math.round(t * 1000) / 1000 });
}

window.ldHistorico = (texto) => diag(`histórico do YouTube: ${texto}`);

// ============================================================ tela ligada (7.8)

async function pedirTelaLigada() {
  // App Android: a própria janela fica acesa (o Wake Lock pode não existir na WebView).
  try { if (ANDROID) window.LDNativo?.postMessage(JSON.stringify({ acao: 'telaLigada', ligada: true })); } catch { /* nada */ }
  try {
    if (!('wakeLock' in navigator) || S.telaLigada || paginaEscondida()) return;
    S.telaLigada = await navigator.wakeLock.request('screen');
    S.telaLigada.addEventListener('release', () => { S.telaLigada = null; });
  } catch {
    S.telaLigada = null;
  }
}

function soltarTelaLigada() {
  try { if (ANDROID) window.LDNativo?.postMessage(JSON.stringify({ acao: 'telaLigada', ligada: false })); } catch { /* nada */ }
  try { S.telaLigada?.release(); } catch { /* nada */ }
  S.telaLigada = null;
}

// ============================================================ tocar em segundo plano (P28, app 37+)
// O vídeo segue tocando com o app fora da tela ou a tela apagada: o gancho (v7) faz o player se ver sempre
// visível; o app segura o processo com um serviço de mídia (ServicoTocando) e mostra a notificação com
// tocar/pausar. A página avisa o estado do vídeo (acao 'midia') e recebe os comandos em window.ldMidia.
// P29 (app 39+): o aviso leva também a posição, a duração, a velocidade, o canal e o id (capa), para a barra e os
// botões −10 s / +10 s da notificação, da tela de bloqueio e do fone.
const APK_FUNDO = 37;
const APK_MIDIA_COMPLETA = 39;

function podeFundo() {
  return ANDROID && APK >= APK_FUNDO && !!window.LDNativo;
}

/**
 * Página fora da vista. Com um vídeo aberto, o app 38+ mantém a WebView "visível" para o navegador não pausar o
 * vídeo (o document.visibilityState fica 'visible'); por isso o app avisa à parte quando sai e volta (ldAppFora).
 */
function paginaEscondida() {
  return document.visibilityState !== 'visible' || S.fundo.appFora;
}

/** Saiu ou voltou ao app. O aviso do navegador sempre vale; o do app (ldAppFora) só quando muda algo. */
function aoMudarVisibilidade(doApp = false) {
  const escondida = paginaEscondida();
  if (doApp && escondida === S.fundo.escondida) return;
  S.fundo.escondida = escondida;
  if (escondida) {
    soltarAceleracao(); // saiu do app segurando o dedo no vídeo: volta à velocidade normal
    // P28: no app 37+ o vídeo segue tocando e o áudio tratado também (laço de 1 s); antes, parava com o laço.
    if (!podeFundo()) voz.desligar();
    salvarPosicao();
    gravarTempoAssistido(); // P08
    iniciarLaco(); // escondida: o laço de 1 s (app 37+) ou nenhum
  } else {
    voltouAoApp();
    if (S.player) iniciarLaco(); else pararLaco();
    if (S.player?.estado() === 1) pedirTelaLigada();
  }
}

/** O app (38+) avisa: true = saiu da tela (início, outro app, tela apagada); false = voltou. */
window.ldAppFora = (fora) => {
  S.fundo.appFora = fora === true || fora === 'true';
  aoMudarVisibilidade(true);
};

/** Estado do vídeo para a notificação do app: 'tocando', 'pausado' ou 'fechado' (só manda o que mudou). */
function avisarMidia(estado) {
  if (!podeFundo()) return;
  if (estado === 'fechado') {
    S.fundo.pausaSistema = false;
    if (S.fundo.midia) mandarAoApp({ acao: 'midia', estado, titulo: '' });
    S.fundo.midia = null;
    return;
  }
  const completa = APK >= APK_MIDIA_COMPLETA;
  const agora = performance.now();
  const novo = { estado, titulo: tituloAtual(), ...(completa ? posicaoMidia() : {}) };
  if (!mudouMidia(S.fundo.midia, novo, agora, completa)) return;
  S.fundo.midia = { ...novo, em: agora };
  mandarAoApp({ acao: 'midia', ...novo });
}

/** P29: o que a barra da notificação precisa. Parada (vel 0) com o vídeo carregando ou num anúncio. */
function posicaoMidia() {
  const p = S.player;
  const id = S.registro?.id || '';
  const ultimo = S.fundo.midia?.id === id ? S.fundo.midia : null;
  const anuncio = S.anuncio.ativo; // o tempo do player no anúncio não é o do vídeo
  const pos = anuncio ? (ultimo?.pos ?? S.inicio) : p?.tempo();
  const dur = p?.duracao() || S.durProvisoria || 0;
  return {
    canal: p?.canal?.() || ultimo?.canal || '',
    id,
    pos: Math.max(0, Math.round((Number(pos) || 0) * 10) / 10),
    dur: Math.round(dur * 10) / 10,
    vel: !anuncio && p?.estado() === 1 ? S.velConfirmada || 1 : 0,
  };
}

/** Tocando de verdade: fora da espera mudo da legenda e da janela de idioma (aí ainda não há notificação). */
function avisarMidiaTocando() {
  if (S.player?.estado() === 1 && !S.yt.preparando && !S.yt.fase) avisarMidia('tocando');
}

/** P29: nos laços, para a barra da notificação acompanhar os pulos e as paradas para carregar. */
function acompanharMidia(st) {
  if (st === 1) { avisarMidiaTocando(); return; }
  const m = S.fundo.midia;
  if (!m || APK < APK_MIDIA_COMPLETA) return;
  if (st === 3 && m.estado === 'tocando') avisarMidia('tocando');
  else if ((st === 2 || st === 0) && m.estado === 'pausado') avisarMidia('pausado');
}

/** Comandos da notificação, da tela de bloqueio e do fone: "tocar", "pausar", "ir:SEG" e "pular:±10" (P29). */
window.ldMidia = (texto) => {
  const p = S.player;
  if (!p) { avisarMidia('fechado'); return; }
  const c = lerComandoMidia(texto);
  if (!c) return;
  if (c.acao === 'tocar') {
    if (!S.primeiroPlay) tocarPrimeiraVez(); else p.tocar();
  } else if (c.acao === 'pausar') {
    S.fundo.pausaSistema = false; // pausou de propósito: o fim da ligação não volta a tocar
    p.pausar();
  } else if (!S.anuncio.ativo) {
    irParaTempo(destinoMidia(c, p.tempo(), p.duracao() || S.durProvisoria || 0));
  }
};

/** P29: vai para um ponto do vídeo (s), como soltar a barra do tempo; continua tocando ou pausado como estava. */
function irParaTempo(seg) {
  const p = S.player;
  if (!p) return;
  p.irPara(seg, true);
  S.saltoEm = performance.now();
  S.memoriaNav = null;
  S.alvoNav = null;
  if (!paginaEscondida()) { renderLegenda(true); atualizarProgresso(); }
  acompanharMidia(p.estado());
  setTimeout(() => { if (S.player === p) avisarHistorico('progresso', true); }, 1500);
}

/**
 * P29: o Android tirou o som do áudio tratado (ligação, outro app tocando). O vídeo, que está sem som, seguiria
 * sozinho e o laço mandaria tocar de novo por cima da ligação: pausa junto. Sem o áudio tratado, quem pausa e volta
 * é o próprio navegador do app (foco de áudio da WebView), direto no vídeo.
 */
function pausaDoSistema() {
  const p = S.player;
  if (!p || (p.estado() !== 1 && p.estado() !== 3)) return;
  p.pausar();
  S.fundo.pausaSistema = true;
}

/** P29: a ligação acabou e o Android devolveu o som: volta a tocar, se foi ele que pausou. */
function voltaDoSistema() {
  if (!S.fundo.pausaSistema) return;
  S.fundo.pausaSistema = false;
  S.player?.tocar();
}

// ============================================================ laço, relógio e exibição

/** Para os dois laços (o da tela e o de 1 s do segundo plano): nunca rodam juntos (tempo assistido em dobro). */
function pararLaco() {
  cancelAnimationFrame(S.raf);
  S.raf = 0;
  clearInterval(S.lacoFundo);
  S.lacoFundo = 0;
}

function iniciarLaco() {
  pararLaco();
  if (!S.player) return;
  if (paginaEscondida()) {
    // P28: escondida, o requestAnimationFrame não roda; no app 37+ o vídeo segue tocando, então um laço de 1 s
    // continua a repetição, o tempo assistido, o ponto salvo e a sincronia do áudio tratado.
    if (podeFundo()) S.lacoFundo = setInterval(() => { try { tique(true); } catch (e) { console.error(e); } }, 1000);
    return;
  }
  const quadro = () => {
    S.raf = requestAnimationFrame(quadro);
    try { tique(); } catch (e) { console.error(e); }
  };
  S.raf = requestAnimationFrame(quadro);
}

/** `fundo` = laço de 1 s com a página escondida (P28): sem desenhar a legenda e a barra e sem conferir a rede. */
function tique(fundo = false) {
  const p = S.player;
  if (!p) return;
  const t = p.tempo();
  const st = p.estado();
  // A fala de destino de um salto vale até o vídeo chegar nela (ou ir para longe).
  const alvo = S.unidades[S.alvoNav];
  if (S.alvoNav !== null && performance.now() - S.saltoEm > 600 && (!alvo || t >= alvo.s || t < alvo.s - 1.5)) S.alvoNav = null;
  if (st === 1) logicaRepeticao(t);
  if (!fundo) renderLegenda(false);
  const agora = performance.now();
  contarTempoAssistido(st, agora, fundo);
  if (!fundo && agora - S.ultimoProgresso >= 250) {
    S.ultimoProgresso = agora;
    atualizarProgresso();
    conferirAoVivo();
    conferirRede(st, t);
    acompanharMidia(st); // P28: a espera da legenda acabou com o vídeo já tocando (sem mudar de estado); P29: pulos
  }
  if (fundo) acompanharMidia(st);
  if (st === 1 && agora - S.ultimoSalvamento >= 5000) {
    S.ultimoSalvamento = agora;
    salvarPosicao();
    if (!S.anuncio.ativo) avisarHistorico('progresso');
  }
  voz.tique();
}

// ============================================================ tempo assistido (P08)

/**
 * Soma na memória o tempo de relógio com o vídeo de fato tocando (sem anúncio, sem a espera da legenda e
 * sem a janela de idioma). A 2×, 1 min real conta 1 min. Grava a cada 10 s e ao pausar, fechar ou sair.
 */
function contarTempoAssistido(st, agora, fundo = false) {
  const a = S.assistido;
  // P28: no segundo plano o tempo ouvido conta (laço de 1 s; até 2,5 s por volta, o Android atrasa o relógio).
  const conta = st === 1 && !S.anuncio.ativo && !S.yt.preparando && !S.yt.fase && (fundo || !paginaEscondida());
  if (conta && a.ultimo) a.pendente += Math.min(agora - a.ultimo, fundo ? 2500 : 1000); // quadro longo (app travou): no máximo 1 s
  a.ultimo = conta ? agora : 0;
  if (a.pendente >= 10000) gravarTempoAssistido(false);
}

/** Grava o tempo pendente no dia de hoje. `parar` = o vídeo parou (o próximo quadro recomeça a contar do zero). */
function gravarTempoAssistido(parar = true) {
  const a = S.assistido;
  if (parar) a.ultimo = 0;
  if (a.pendente <= 0) return;
  somarTempoAssistido(a.pendente / 1000);
  a.pendente = 0;
}

function abrirTempoAssistido() {
  gravarTempoAssistido(false);
  const r = totaisPorPeriodo(carregarTempoAssistido());
  for (const k of ['total', 'hoje', 'semana', 'mes', 'ano']) $(`#assistido-${k}`).textContent = formatarTempoAssistido(r[k]);
  $('#tela-tempo').hidden = false;
  $('#tempo-fechar').focus();
}

function fecharTempoAssistido() {
  $('#tela-tempo').hidden = true;
}

// ============================== COMENTÁRIOS DO VÍDEO (P18, P22) ==============================
// O app (31+, P17) busca os comentários pelo NewPipe e responde em window.ldComentarios. O número aparece no
// balão da barra de baixo; a janela mostra a lista e pede a próxima página ao chegar perto do fim.
// P22: janela no jeito do YouTube no celular, com as abas "Principais" e "Mais recentes" (app 33+, P21), cada
// uma com a sua lista guardada enquanto o vídeo está aberto, e a lupa.
// P23: a lupa pede ao app os comentários com as respostas (P21) e procura neles: busca simples pelas palavras sempre,
// e com a IA (chave do Tradutor com IA) pelo sentido. Tocar num resultado leva até ele.
// P44: a leitura vai até o fim da lista do YouTube, sem limite fixo; chega em partes, e dá para parar e continuar.
const COMENTARIOS_DEMORA_MS = 25000; // pedido sem resposta depois disso pode ser feito de novo
const APK_COMENTARIOS_RECENTES = 33; // P21: ordem "Mais recentes"
const APK_LEITURA_COMPLETA = 49; // pesquisa nos comentários (P52: só pela chave do YouTube) e "Mais recentes" em volta de um comentário antigo (P44)
const PARAR_LEITURA_MIN = 1000; // com mais que isto por ler, aparece "Parar"
const LOTE_ROLAGEM = 20; // comentários já lidos postos na aba a cada chegada ao fim da rolagem
const RESULTADOS_TELA = 100; // resultados da busca desenhados de cada vez; a rolagem traz os outros
const IA_PAUSA_MS = 30000; // limite por minuto da chave: espera antes de seguir a busca
const IA_PAUSAS = 4;
const GUARDAR_CADA = 1000; // P47: comentários novos entre uma gravação da leitura e outra
const LOTE_DEMORA_MS = 180000; // leitura em lote sem notícia depois disso pode ser pedida de novo
const IA_JUNTAS = 2; // pedidos ao Gemini ao mesmo tempo (limite grátis por minuto da chave)
// P46: pedidos da busca em 60 s, somando todas as buscas. O limite grátis do modelo fica perto de 15 por minuto (o
// Google não publica); passar dele custava uma parada de IA_PAUSA_MS. Nos testes (?mock=1): ?iaMinuto=.
const IA_POR_MINUTO = MOCK ? Number(new URLSearchParams(location.search).get('iaMinuto')) || 1000 : 14;
const IA_FILA_GRANDE = 2; // com mais lotes que isto, vale pedir as palavras parentes para ordenar a fila
const iaSaidas = []; // hora de cada pedido da busca à IA no último minuto
const VINHETA_MS = 1600; // vinheta e piscada em volta do comentário achado

function podeComentarios() {
  return ANDROID && APK >= 31 && !!window.LDNativo;
}

function novaAbaComentarios() {
  // P44 (verDoLote): doLote = próxima posição do lote a pôr no fim da aba (-1 = segue pelas páginas do app);
  // antesLote = posição do lote do 1º comentário da aba (acima de 0, há mais novos para pôr no começo)
  return { estado: '', qtd: 0, proxima: '', pedindo: null, pedidoEm: 0, erroMais: '', rolagem: 0, ordemIndisponivel: false, doLote: -1, antesLote: 0 };
}

/**
 * P23: lote lido para a busca (estado: '', 'lendo', 'ok', 'appAntigo', o erro da leitura ou, desde o P52, um de FALTA_CHAVE).
 * P44: total = número do YouTube; 'ok' com completo false = parou no meio (parou = 'pedido', o erro ou FALTA_CHAVE);
 * proxima = ficha de onde continuar; falhas = comentários cujas respostas não vieram.
 * P47: em = hora em que a leitura começou (o que veio depois é novo); guardados = quantos já estão gravados no celular; daGuardada = a ficha em uso veio de uma
 * leitura gravada (pode ter vencido); novos = lista de "Buscar novos" no meio (null = não é isso que se lê).
 * P49: ctl = AbortController da leitura pela chave do YouTube.
 */
function novoLoteComentarios() {
  return {
    estado: '', lidos: 0, total: -1, lista: [], porId: new Map(), completo: false, parou: '', proxima: '', falhas: 0, pedidoEm: 0,
    em: 0, guardados: 0, daGuardada: false, novos: null, ctl: null,
  };
}

/**
 * P23: busca atual. achados = posição no lote → nível (0 frase igual, 1 iguais, 2 relacionados).
 * P45: vistos = quantos do lote já foram procurados; ordem = posições na ordem da tela; itens = posição → li já
 * montado; ia = andamento dos pedidos à IA (procurarComIA).
 */
function novaBuscaComentarios() {
  return { texto: '', achados: new Map(), vistos: 0, ordem: [], itens: new Map(), ia: null, aviso: '', rolagem: 0, mostrar: RESULTADOS_TELA };
}

// abas: estado de cada lista. primeiras: fila das abas que pediram a 1ª página (pagina vazia nas duas; o app
// responde na ordem dos pedidos). fichas: ficha da próxima página → aba.
const COM = {
  id: '', total: -1, aba: 'principais', abas: { principais: novaAbaComentarios(), recentes: novaAbaComentarios() },
  primeiras: [], fichas: new Map(), respostas: new Map(), tocava: false,
  lote: novoLoteComentarios(), busca: novaBuscaComentarios(),
  // P26: conta (da lista: 'nao', 'sim'…), eu (foto e nome da conta), minhas (curtida mostrada por id),
  // curtindo (ações de curtir ainda sem resposta, por id), campo (campo de escrever do rodapé)
  conta: '', eu: null, contaPedida: false, minhas: new Map(), curtindo: new Map(), campo: novoCampoComentario(),
};

const listaComentarios = (aba) => $(aba === 'recentes' ? '#comentarios-lista-recentes' : '#comentarios-lista');

/** P23: ids dos comentários já na lista (filhos diretos do ul). */
const idsDaLista = (ul) => new Set([...ul.children].map((li) => li.dataset.id).filter(Boolean));
/** P23: o comentário de id `id` entre os filhos diretos do ul (ou null). */
const acharNaLista = (ul, id) => [...ul.children].find((li) => li.dataset.id === id) || null;

/** Vídeo novo: zera as listas e pede a primeira página de "Principais" (traz o número para o balão). */
function iniciarComentarios(id) {
  fecharComentarios(false);
  if (COM.lote.estado === 'lendo') cancelarLeitura(COM.lote);
  guardarLote();
  COM.busca.ia?.ctl.abort();
  Object.assign(COM, {
    id: id || '', total: -1, aba: 'principais', abas: { principais: novaAbaComentarios(), recentes: novaAbaComentarios() },
    primeiras: [], fichas: new Map(), respostas: new Map(),
    lote: novoLoteComentarios(), busca: novaBuscaComentarios(),
    conta: '', eu: null, contaPedida: false, minhas: new Map(), curtindo: new Map(), campo: novoCampoComentario(),
  });
  desenharFotoConta();
  listaComentarios('principais').textContent = '';
  listaComentarios('recentes').textContent = '';
  $('#comentarios-resultados').textContent = '';
  $('#comentarios-busca-campo').value = '';
  mostrarAbaComentarios();
  const ok = podeComentarios() && /^[A-Za-z0-9_-]{11}$/.test(COM.id);
  $('#btn-comentarios').hidden = !ok;
  atualizarBotaoComentarios();
  if (ok) pedirPaginaComentarios('principais', '');
}

function pedirPaginaComentarios(aba, pagina) {
  const A = COM.abas[aba];
  if (aba === 'recentes' && APK < APK_COMENTARIOS_RECENTES) { // app antigo: só "Principais"
    A.estado = 'appAntigo';
    desenharEstadoComentarios();
    return;
  }
  A.pedindo = pagina;
  A.pedidoEm = Date.now();
  A.erroMais = '';
  const msg = { acao: 'comentarios', id: COM.id, pagina };
  if (pagina === '') {
    COM.primeiras.push(aba);
    if (aba === 'recentes') msg.ordem = 'recentes';
  } else {
    COM.fichas.set(pagina, aba);
  }
  mandarAoApp(msg);
  desenharEstadoComentarios();
}

function pedidoComentariosParado(A) {
  return A.pedindo !== null && Date.now() - A.pedidoEm > COMENTARIOS_DEMORA_MS;
}

function atualizarBotaoComentarios() {
  const numero = COM.total >= 0 ? abreviarNumero(COM.total) : '';
  $('#comentarios-numero').textContent = numero;
  $('#btn-comentarios').setAttribute('aria-label', numero ? `Comentários do vídeo: ${numero}` : 'Comentários do vídeo');
}

// ---------- P26: curtir, não curtir e escrever com a conta do YouTube (app 36+, P25) ----------
// O app faz as ações com a conta em que o Heric entrou pelo botão Entrar da tela inicial (P25). Os polegares mudam
// na hora e voltam ao estado do app se ele responder erro; o balão e o rodapé abrem o campo de escrever no rodapé.
const APK_COMENTARIOS_CONTA = 36;
const ENVIO_DEMORA_MS = 45000; // envio sem resposta do app depois disso: libera o campo com o aviso
const CAMPO_MAX_PX = 120; // o campo cresce até 5 linhas; depois rola

/** Campo de escrever: modo 'resposta' (balão) ou 'novo' (rodapé); raiz = li do comentário que recebe a resposta. */
function novoCampoComentario() {
  return { aberto: false, modo: '', paiId: '', raiz: null, prefixo: '', enviando: null };
}

function podeAcoesComentarios() {
  return APK >= APK_COMENTARIOS_CONTA;
}

/** Já se sabe que não há conta: a lista veio sem login ou o app disse "sem conta". */
function semContaComentarios() {
  return COM.conta === 'nao' || COM.eu?.logado === false;
}

/** Antes de uma ação: app antigo ou sem conta = só o aviso (nada abre fora do app). */
function conferirAcaoComentario() {
  if (!podeAcoesComentarios()) { toast(textoErroAcao('appAntigo'), 3200); return false; }
  if (semContaComentarios()) { toast(textoErroAcao('semConta'), 4500); return false; }
  return true;
}

/** Pinta os polegares e o número de todos os comentários com este id (o mesmo pode estar nas duas abas). */
function pintarPolegares(id) {
  for (const li of document.querySelectorAll('#tela-comentarios li.comentario')) {
    if (li.ldCurtir && li.dataset.id === id) pintarPolegaresDe(li);
  }
}

function pintarPolegaresDe(li) {
  const { curtir, naoCurtir, numero, c } = li.ldCurtir;
  const minha = c.id && COM.minhas.has(c.id) ? COM.minhas.get(c.id) : (c.minhaCurtida || '');
  const n = textoCurtidas(c.curtidas, c.curtidasTexto, c.minhaCurtida || '', minha);
  numero.textContent = n;
  numero.hidden = !n;
  for (const [b, marcado, nome] of [[curtir, minha === 'curti', 'Curtir'], [naoCurtir, minha === 'naoCurti', 'Não curtir']]) {
    b.classList.toggle('ativa', marcado);
    b.setAttribute('aria-pressed', String(marcado));
    b.querySelector('path').setAttribute('d', ICONES_COMENTARIOS[marcado ? 'curtirCheio' : 'curtir']);
    b.setAttribute('aria-label', b === curtir && n ? `${nome} (${n} curtidas)` : nome);
  }
}

/** Polegar tocado: muda na hora e manda ao app; a resposta dele confirma ou desfaz (ldComentarioAcao). */
function tocarPolegar(li, lado) {
  if (!conferirAcaoComentario()) return;
  const c = li.ldCurtir.c;
  if (!c.id) { toast(textoErroAcao('semFicha'), 3200); return; }
  const atual = COM.minhas.get(c.id) ?? (c.minhaCurtida || '');
  const { tipo, depois } = proximaCurtida(atual, lado);
  COM.minhas.set(c.id, depois);
  COM.curtindo.set(c.id, (COM.curtindo.get(c.id) || 0) + 1);
  pintarPolegares(c.id);
  vibrar();
  mandarAoApp({ acao: 'comentarioCurtir', video: COM.id, comentario: c.id, tipo });
}

function respostaCurtida(r) {
  const id = r.comentario || '';
  const resta = Math.max(0, (COM.curtindo.get(id) || 0) - 1);
  if (resta) COM.curtindo.set(id, resta); else COM.curtindo.delete(id);
  if (r.estado === 'semConta') COM.conta = 'nao';
  if (r.estado !== 'ok') toast(textoErroAcao(r.estado, navigator.onLine), r.estado === 'semConta' ? 4500 : 3200);
  if (resta || !id) return; // outro toque no mesmo comentário ainda vai responder: vale o dele
  COM.minhas.set(id, r.minhaCurtida || ''); // ok: o estado novo; erro: o que o app sabe (volta ao de antes)
  pintarPolegares(id);
}

window.ldComentarioAcao = (json) => {
  let r;
  try { r = typeof json === 'string' ? JSON.parse(json) : json; } catch { return; }
  if (!r || r.video !== COM.id) return; // de um vídeo anterior
  if (r.acao === 'comentarioCurtir') respostaCurtida(r);
  else if (r.acao === 'comentarioResponder' || r.acao === 'comentarioNovo') respostaEnvio(r);
};

// {logado, estado, nome, arroba, foto, detalhe}: a foto e o nome vão no rodapé, ao lado do campo.
window.ldComentariosConta = (json) => {
  let r;
  try { r = typeof json === 'string' ? JSON.parse(json) : json; } catch { return; }
  if (!r) return;
  COM.eu = { logado: !!r.logado, nome: r.nome || '', arroba: r.arroba || '', foto: r.foto || '' };
  desenharFotoConta();
};

/** Círculo da conta no rodapé: a foto do canal (ou a inicial, se a foto não vier ou não abrir). */
function desenharFotoConta() {
  const el = $('#comentarios-eu');
  const eu = COM.eu;
  const nome = eu?.nome || eu?.arroba || '';
  const tem = !!(eu?.logado && (nome || eu.foto));
  el.hidden = !tem;
  el.textContent = '';
  el.style.background = '';
  if (!tem) return;
  el.textContent = inicialAutor(nome);
  el.style.background = corAutor(nome);
  if (eu.foto) {
    const img = document.createElement('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => img.remove());
    img.src = eu.foto;
    el.append(img);
  }
}

/** Balão (resposta) ou "Adicione um comentário…" (novo): abre o campo no rodapé com o teclado. */
function abrirCampoComentario(modo, li = null) {
  if (!conferirAcaoComentario()) return;
  const F = COM.campo;
  if (F.enviando) return;
  let raiz = null;
  let prefixo = '';
  if (modo === 'resposta') {
    // Resposta de uma resposta: vai para a mesma conversa (pai = comentário raiz), com o "@" de quem foi respondido.
    raiz = li.parentElement?.closest('li.comentario') || li;
    if (!raiz.dataset.id) { toast(textoErroAcao('semFicha'), 3200); return; }
    prefixo = textoInicialResposta(li.ldCurtir?.c.autor);
  } else if (buscaComentariosAberta()) {
    fecharBuscaComentarios(); // o comentário novo aparece no topo da aba
  }
  Object.assign(F, { aberto: true, modo, paiId: raiz?.dataset.id || '', raiz, prefixo });
  const faixa = $('#comentarios-respondendo');
  faixa.hidden = modo !== 'resposta';
  $('#comentarios-respondendo-autor').textContent = prefixo.trim();
  $('#comentarios-escrever').hidden = true;
  $('#comentarios-campo-caixa').hidden = false;
  $('#comentarios-escuro').hidden = false;
  desenharFotoConta();
  const campo = $('#comentarios-texto');
  campo.value = prefixo;
  campo.placeholder = modo === 'resposta' ? 'Adicione uma resposta…' : 'Adicione um comentário…';
  ajustarAlturaCampo();
  desenharEnvio();
  if (!$('#toast').hidden) posicionarToast($('#toast')); // o rodapé cresceu: o aviso aberto sobe junto
  campo.focus();
  campo.setSelectionRange(campo.value.length, campo.value.length);
}

/** Fecha o campo. perguntar: com texto além do "@autor ", pergunta antes de descartar. Devolve se fechou. */
async function fecharCampoComentario(perguntar = true) {
  const F = COM.campo;
  if (!F.aberto) return true;
  if (F.enviando && perguntar) { toast('Enviando… aguarde a resposta do YouTube.', 2200); return false; }
  const campo = $('#comentarios-texto');
  if (perguntar && podeEnviarComentario(campo.value, F.prefixo)) {
    const { ok } = await dialogo({ texto: 'Descartar o que você escreveu?', ok: 'Descartar', cancelar: 'Continuar escrevendo' });
    if (!ok) { campo.focus(); return false; }
    if (!COM.campo.aberto) return true;
  }
  clearTimeout(F.enviando?.timer);
  Object.assign(F, novoCampoComentario());
  campo.blur();
  campo.value = '';
  $('#comentarios-respondendo').hidden = true;
  $('#comentarios-campo-caixa').hidden = true;
  $('#comentarios-escrever').hidden = false;
  $('#comentarios-escuro').hidden = true;
  desenharEnvio();
  return true;
}

function campoComentarioAberto() {
  return COM.campo.aberto;
}

/** O campo cresce com o texto até 5 linhas (depois rola por dentro). */
function ajustarAlturaCampo() {
  const campo = $('#comentarios-texto');
  campo.style.height = 'auto';
  campo.style.height = `${Math.min(campo.scrollHeight, CAMPO_MAX_PX)}px`;
}

/** Botão de enviar: aparece com texto para enviar; enviando = apagado com o círculo de espera. */
function desenharEnvio() {
  const F = COM.campo;
  const campo = $('#comentarios-texto');
  const b = $('#comentarios-enviar');
  const enviando = !!F.enviando;
  b.hidden = !F.aberto || (!enviando && !podeEnviarComentario(campo.value, F.prefixo));
  b.disabled = enviando;
  b.classList.toggle('enviando', enviando);
  b.setAttribute('aria-label', enviando ? 'Enviando' : 'Enviar');
  campo.readOnly = enviando;
}

function enviarComentario() {
  const F = COM.campo;
  const campo = $('#comentarios-texto');
  const texto = campo.value.trim();
  if (!F.aberto || F.enviando || !podeEnviarComentario(texto, F.prefixo)) return;
  if (!conferirAcaoComentario()) return;
  const acao = F.modo === 'resposta' ? 'comentarioResponder' : 'comentarioNovo';
  const comentario = F.modo === 'resposta' ? F.paiId : '';
  F.enviando = { acao, comentario, texto, timer: setTimeout(envioParado, ENVIO_DEMORA_MS) };
  desenharEnvio();
  mandarAoApp(acao === 'comentarioResponder' ? { acao, video: COM.id, comentario, texto } : { acao, video: COM.id, texto });
}

/** O app não respondeu ao envio: libera o campo (o texto fica) e avisa para conferir antes de mandar de novo. */
function envioParado() {
  const F = COM.campo;
  if (!F.enviando) return;
  F.enviando = null;
  desenharEnvio();
  toast(textoErroAcao('erro', navigator.onLine, navigator.onLine !== false), 4500);
}

function respostaEnvio(r) {
  const F = COM.campo;
  const E = F.enviando;
  if (!E || r.acao !== E.acao || (r.comentario || '') !== E.comentario) return;
  clearTimeout(E.timer);
  F.enviando = null;
  desenharEnvio();
  if (r.estado !== 'ok') {
    if (r.estado === 'semConta') COM.conta = 'nao';
    toast(textoErroAcao(r.estado, navigator.onLine, /pode ter sido publicado/.test(r.detalhe || '')), 4500);
    return; // o texto continua no campo
  }
  const c = r.comentarioNovo && typeof r.comentarioNovo === 'object' ? { ...r.comentarioNovo } : { texto: E.texto };
  if (!c.texto) c.texto = E.texto;
  if (!c.autor) c.autor = COM.eu?.arroba || COM.eu?.nome || 'Você';
  if (!(Number(c.em) > 0)) c.em = Date.now();
  if (!(Number(c.curtidas) >= 0)) c.curtidas = 0;
  const { modo, raiz } = F;
  const aviso = $('#toast'); // um aviso de erro de antes não fica por cima do que deu certo
  aviso.classList.remove('visivel');
  aviso.hidden = true;
  fecharCampoComentario(false);
  const li = modo === 'resposta' ? porRespostaNova(raiz, c) : porComentarioNovo(c);
  if (li) requestAnimationFrame(() => rolarAteComentario(li, () => {}));
}

/** Resposta publicada: abre a conversa do pai (carrega as respostas, se ainda não vieram) e põe a nova no fim. */
function porRespostaNova(raiz, c) {
  if (!raiz?.isConnected) return null;
  let f = raiz.ldFio;
  if (!f) { // primeira resposta deste comentário: a conversa nasce como as outras (linha + "Ocultar respostas")
    const corpo = raiz.querySelector(':scope > .comentario-corpo');
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'comentario-ver-respostas';
    const fio = { pagina: '', ul: null, total: 0, aberto: false, proxima: '' };
    botao.addEventListener('click', () => clicarRespostas(fio, corpo, botao));
    corpo.append(botao);
    raiz.classList.add('com-respostas');
    f = { fio, corpo, botao };
    raiz.ldFio = f;
  }
  const { fio, corpo, botao } = f;
  fio.total++;
  let carregar = false;
  if (!fio.ul) {
    fio.ul = document.createElement('ul');
    fio.ul.className = 'comentario-respostas';
    corpo.insertBefore(fio.ul, botao);
    // As que já existiam ainda não foram lidas: "outras respostas" busca a primeira página (como o P23).
    if (fio.pagina) { fio.proxima = fio.pagina; carregar = true; }
    else porRespostasDoLote(fio.ul, raiz.dataset.id); // P49
  }
  const li = elementoComentario(c, false);
  li.classList.add('comentario-minha');
  fio.ul.append(li);
  fio.aberto = true;
  fio.ul.hidden = false;
  if (carregar && !botao.disabled) clicarRespostas(fio, corpo, botao);
  else if (!botao.disabled) textoBotaoRespostas(botao, fio);
  medirTextosComentarios(fio.ul);
  return li;
}

/** Comentário novo publicado: no topo da aba aberta. */
function porComentarioNovo(c) {
  const ul = listaComentarios(COM.aba);
  const li = elementoComentario(c, true);
  li.classList.add('comentario-minha');
  ul.prepend(li);
  COM.abas[COM.aba].qtd++;
  if (COM.total >= 0) COM.total++;
  atualizarBotaoComentarios();
  desenharEstadoComentarios();
  medirTextosComentarios(ul);
  return li;
}
// ---------- fim do P26 ----------

window.ldComentarios = (json) => {
  let r;
  try { r = typeof json === 'string' ? JSON.parse(json) : json; } catch { return; }
  if (!r || r.id !== COM.id) return; // resposta de um vídeo anterior
  if (r.conta) COM.conta = r.conta; // P26: 'nao' = lista lida sem a conta (sem login no app)
  const pagina = r.pagina || '';
  const resp = COM.respostas.get(pagina);
  if (resp) { receberRespostas(resp, pagina, r); return; }
  let aba;
  if (pagina === '') {
    aba = COM.primeiras.shift();
    if (r.ordem === 'recentes' || r.ordemIndisponivel) aba = 'recentes';
  } else {
    aba = COM.fichas.get(pagina);
    COM.fichas.delete(pagina);
  }
  const A = aba && COM.abas[aba];
  if (!A || pagina !== A.pedindo) return;
  A.pedindo = null;
  if (pagina === '') {
    A.estado = r.estado || 'erro';
    A.ordemIndisponivel = !!r.ordemIndisponivel;
    if (Number(r.total) >= 0 && (COM.total < 0 || aba === 'principais')) COM.total = Number(r.total);
  } else if (r.estado !== 'ok') {
    A.erroMais = r.estado || 'erro';
  }
  if (r.estado === 'ok') {
    const lista = Array.isArray(r.comentarios) ? r.comentarios : [];
    const frag = document.createDocumentFragment();
    const ul = listaComentarios(aba);
    const ja = idsDaLista(ul); // P23: a busca pode ter posto comentários do lote antes desta página chegar
    for (const c of lista) if (!c?.id || !ja.has(c.id)) frag.append(elementoComentario(c, true));
    ul.append(frag);
    if (aba === COM.aba) medirTextosComentarios(ul);
    A.qtd += lista.length;
    A.proxima = r.proxima || '';
  }
  atualizarBotaoComentarios();
  desenharEstadoComentarios();
  conferirFimComentarios();
};

const ICONES_COMENTARIOS = {
  curtirCheio: 'M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z', // P26: curtido
  enviar: 'M2.01 21 23 12 2.01 3 2 10l15 2-15 2z',
  curtir: 'M9 21h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.58 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2zM9 9l4.34-4.34L12 10h9v2l-3 7H9V9zM1 9h4v12H1z',
  responder: 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12zM7 9h10v2H7zm0-3h10v2H7zm0 6h7v2H7z',
  seta: 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z',
  fixado: 'M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z',
  coracao: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
  verificado: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
};

function iconeComentario(nome, classe = '') {
  const span = document.createElement('span');
  span.className = `comentario-ico ${classe}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICONES_COMENTARIOS[nome]}"/></svg>`;
  return span;
}

/** Um comentário na lista, no arranjo do YouTube: círculo do autor | "@autor • data", texto, ações, respostas. */
function elementoComentario(c, comRespostas) {
  const li = document.createElement('li');
  li.className = 'comentario';
  if (c.id) li.dataset.id = c.id; // P23: a busca acha o comentário na lista pelo id
  const foto = document.createElement('span');
  foto.className = 'comentario-foto';
  foto.setAttribute('aria-hidden', 'true');
  foto.textContent = inicialAutor(c.autor);
  foto.style.background = corAutor(c.autor);
  const corpo = document.createElement('div');
  corpo.className = 'comentario-corpo';
  if (c.fixado) {
    const f = document.createElement('div');
    f.className = 'comentario-fixado';
    f.append(iconeComentario('fixado'), 'Fixado');
    corpo.append(f);
  }
  const cabeca = document.createElement('div');
  cabeca.className = 'comentario-cabeca';
  const autor = document.createElement('span');
  autor.className = `comentario-autor${c.dono ? ' dono' : ''}`;
  autor.translate = false;
  autor.textContent = c.autor || '';
  if (c.verificado) autor.append(iconeComentario('verificado', 'comentario-verificado'));
  cabeca.append(autor);
  const quando = dataCurta(c.em);
  if (quando) cabeca.append(` • ${quando}`);
  const caixaTexto = document.createElement('div');
  caixaTexto.className = 'comentario-texto-caixa';
  const texto = document.createElement('p');
  texto.className = 'comentario-texto recolhido';
  texto.translate = false;
  texto.textContent = c.texto || '';
  const lerMais = document.createElement('button');
  lerMais.type = 'button';
  lerMais.className = 'comentario-ler-mais';
  lerMais.textContent = 'Ler mais';
  lerMais.hidden = true;
  lerMais.addEventListener('click', () => { texto.classList.remove('recolhido'); lerMais.remove(); });
  caixaTexto.append(texto, lerMais);
  const acoes = document.createElement('div');
  acoes.className = 'comentario-acoes';
  // P26: polegares e balão de verdade (com a conta, P25); no app antes do 36 ficam apagados e só avisam.
  const botaoAcao = (nome, rotulo, classe = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `comentario-acao${podeAcoesComentarios() ? '' : ' apagada'}`;
    b.setAttribute('aria-label', rotulo);
    b.append(iconeComentario(nome, classe));
    return b;
  };
  const curtir = botaoAcao('curtir', 'Curtir');
  const numero = document.createElement('span');
  numero.className = 'comentario-curtidas';
  curtir.append(numero);
  const naoCurtir = botaoAcao('curtir', 'Não curtir', 'comentario-ico-baixo');
  const responder = botaoAcao('responder', 'Responder');
  li.ldCurtir = { curtir, naoCurtir, numero, c };
  if (c.id && !COM.minhas.has(c.id)) COM.minhas.set(c.id, c.minhaCurtida || '');
  pintarPolegaresDe(li);
  curtir.addEventListener('click', () => tocarPolegar(li, 'curtir'));
  naoCurtir.addEventListener('click', () => tocarPolegar(li, 'naoCurtir'));
  responder.addEventListener('click', () => abrirCampoComentario('resposta', li));
  acoes.append(curtir, naoCurtir, responder);
  if (c.coracao) {
    const s = document.createElement('span');
    s.className = 'comentario-acao comentario-coracao';
    s.setAttribute('aria-label', 'Coração do criador');
    s.append(iconeComentario('coracao'));
    acoes.append(s);
  }
  corpo.append(cabeca, caixaTexto, acoes);
  const n = Number(c.respostas);
  if (comRespostas && n > 0 && (c.respostasPagina || c.respostasNoLote)) {
    li.classList.add('com-respostas');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'comentario-ver-respostas';
    const fio = { pagina: c.respostasPagina, ul: null, total: n, aberto: false, proxima: '' };
    textoBotaoRespostas(b, fio);
    b.addEventListener('click', () => clicarRespostas(fio, corpo, b));
    corpo.append(b);
    li.ldFio = { fio, corpo, botao: b }; // P23: a busca abre a conversa até a resposta achada
  }
  li.append(foto, corpo);
  return li;
}

/** "2 respostas ⌄" (fechado), "outras respostas ⌄" (há mais para carregar) ou "Ocultar respostas ⌃". */
function textoBotaoRespostas(b, fio) {
  b.textContent = '';
  let t;
  if (!fio.aberto) t = fio.total === 1 ? '1 resposta' : `${abreviarNumero(fio.total)} respostas`;
  else t = fio.proxima ? 'outras respostas' : 'Ocultar respostas';
  b.append(t, iconeComentario('seta', fio.aberto && !fio.proxima ? 'comentario-seta-cima' : ''));
  b.setAttribute('aria-expanded', String(fio.aberto));
}

/** Põe no fim da conversa as respostas do lote que ainda não estão nela. */
function porRespostasDoLote(ul, paiId) {
  const ja = idsDaLista(ul);
  const frag = document.createDocumentFragment();
  for (const x of COM.lote.lista) if (x.paiId === paiId && x.id && !ja.has(x.id)) frag.append(elementoComentario(x, false));
  ul.append(frag);
}

function clicarRespostas(fio, corpo, botao) {
  if (botao.disabled) return;
  if (fio.aberto && !fio.proxima) { // ocultar
    fio.aberto = false;
    fio.ul.hidden = true;
    textoBotaoRespostas(botao, fio);
    return;
  }
  if (!fio.aberto && fio.ul) { // já carregadas: só mostra de novo
    fio.aberto = true;
    fio.ul.hidden = false;
    textoBotaoRespostas(botao, fio);
    return;
  }
  if (!fio.ul) {
    fio.ul = document.createElement('ul');
    fio.ul.className = 'comentario-respostas';
    corpo.insertBefore(fio.ul, botao);
  }
  if (!fio.aberto && !fio.pagina) { // P49: lido pela chave: as respostas já vieram com a leitura
    porRespostasDoLote(fio.ul, botao.closest('li.comentario').dataset.id);
    fio.aberto = true;
    fio.ul.hidden = false;
    medirTextosComentarios(fio.ul);
    textoBotaoRespostas(botao, fio);
    return;
  }
  const pagina = fio.aberto ? fio.proxima : fio.pagina;
  COM.respostas.set(pagina, { fio, botao });
  botao.disabled = true;
  botao.textContent = 'Carregando…';
  mandarAoApp({ acao: 'comentarios', id: COM.id, pagina });
}

function receberRespostas(resp, pagina, r) {
  COM.respostas.delete(pagina);
  const { fio, botao } = resp;
  botao.disabled = false;
  if (r.estado === 'ok') {
    const frag = document.createDocumentFragment();
    const ja = idsDaLista(fio.ul); // P23: respostas postas pela busca não se repetem
    for (const c of (Array.isArray(r.comentarios) ? r.comentarios : [])) if (!c?.id || !ja.has(c.id)) frag.append(elementoComentario(c, false));
    fio.ul.append(frag);
    for (const x of fio.ul.querySelectorAll(':scope > li.comentario-minha')) fio.ul.append(x); // P26: a nova fica no fim
    fio.ul.hidden = false;
    fio.aberto = true;
    fio.proxima = r.proxima || '';
    medirTextosComentarios(fio.ul);
    textoBotaoRespostas(botao, fio);
  } else {
    botao.textContent = 'Tentar de novo';
  }
}

/** "Ler mais" só onde o texto passa das 3 linhas (precisa da lista visível para medir). */
function medirTextosComentarios(raiz) {
  requestAnimationFrame(() => {
    // Mede todos e só depois muda: alternar refaz o desenho a cada um, e a lista pode ter milhares (P44).
    const medidas = [...raiz.querySelectorAll('.comentario-texto.recolhido:not([data-medido])')]
      .map((p) => [p, p.clientHeight, p.scrollHeight]);
    for (const [p, altura, inteira] of medidas) {
      if (!altura) continue; // escondido: mede quando aparecer
      p.dataset.medido = '1';
      const mais = inteira > altura + 2;
      if (mais) p.nextElementSibling.hidden = false;
      else p.classList.remove('recolhido');
    }
  });
}

function desenharEstadoComentarios() {
  $('#comentarios-total').textContent = COM.total >= 0 ? abreviarNumero(COM.total) : '';
  const A = COM.abas[COM.aba];
  const recusado = CANAL.recusa && CANAL.video === COM.id; // P52
  const pedindo = A.pedindo !== null;
  $('#comentarios-carregando').hidden = !pedindo;
  $('#comentarios-carregando').classList.toggle('inteiro', !listaComentarios(COM.aba).childElementCount); // 1ª página: no meio da área (P38)
  let aviso = '';
  let tentar = false;
  if (A.estado === 'appAntigo') {
    aviso = 'Para ver os mais recentes, instale a versão nova do app.';
  } else if (!pedindo) {
    if (A.estado && A.estado !== 'ok') {
      aviso = textoEstadoComentarios(A.estado === 'erro' && recusado ? 'recusado' : A.estado);
      tentar = A.estado === 'semInternet' || A.estado === 'erro';
    } else if (A.erroMais) {
      aviso = A.erroMais === 'semInternet' || recusado ? textoEstadoComentarios(A.erroMais === 'semInternet' ? 'semInternet' : 'recusado') : 'Não foi possível carregar mais comentários.';
      tentar = true;
    } else if (A.estado === 'ok' && !A.qtd && !A.proxima) {
      aviso = 'Ainda não há comentários neste vídeo.';
    }
  }
  $('#comentarios-aviso').textContent = aviso;
  $('#comentarios-aviso').hidden = !aviso;
  $('#comentarios-tentar').hidden = !tentar;
  const ordem = COM.aba === 'recentes' && A.ordemIndisponivel;
  $('#comentarios-ordem-aviso').textContent = ordem ? 'O YouTube não mandou a ordem dos mais recentes; aqui estão os principais.' : '';
  $('#comentarios-ordem-aviso').hidden = !ordem;
}

/** Janela aberta e lista perto do fim (ou curta demais para rolar): pede a próxima página da aba. */
function conferirFimComentarios() {
  const A = COM.abas[COM.aba];
  if ($('#tela-comentarios').hidden || buscaComentariosAberta()) return;
  const r = $('#comentarios-rolagem');
  const noFim = () => r.scrollTop + r.clientHeight >= r.scrollHeight - 400;
  if (A.doLote >= 0 && (!noFim() || porMaisDoLote())) return;
  if (!A.proxima || A.erroMais) return;
  if (A.pedindo !== null && !pedidoComentariosParado(A)) return;
  if (noFim()) pedirPaginaComentarios(COM.aba, A.proxima);
}

/**
 * P44: "Mais recentes" vista pelo que a busca já leu, a partir da posição ini do lote (0 = do mais novo). Só os
 * vizinhos entram na tela, e o resto conforme a rolagem, para cima (antesLote) e para baixo (doLote): a lista inteira
 * de um vídeo grande travaria o celular. Nada é pedido de novo ao YouTube.
 */
function verDoLote(ini) {
  const A = COM.abas.recentes;
  Object.assign(A, { estado: 'ok', pedindo: null, erroMais: '', proxima: '', qtd: 0, rolagem: 0, ordemIndisponivel: false, antesLote: ini, doLote: ini });
  listaComentarios('recentes').textContent = '';
  porMaisDoLote(2 * LOTE_ROLAGEM);
}

/** Próximos comentários do lote no fim da aba. false = acabaram: a aba volta às páginas do app, de onde a leitura parou. */
function porMaisDoLote(quantos = LOTE_ROLAGEM) {
  const A = COM.abas.recentes;
  const L = COM.lote;
  const frag = document.createDocumentFragment();
  while (A.doLote < L.lista.length && frag.childElementCount < quantos) {
    const c = L.lista[A.doLote++];
    if (!c.paiId) frag.append(elementoComentario(c, true));
  }
  if (!frag.childElementCount) {
    if (L.estado === 'lendo') return true; // ainda chegam mais: a próxima rolagem confere de novo
    if (L.proxima.startsWith(FICHA_CHAVE)) { // P49: esta ficha não serve ao app: segue pela própria leitura
      if (L.parou === 'pedido' && !A.erroMais) pedirLoteComentarios(true);
      else A.erroMais = L.parou === 'semInternet' ? 'semInternet' : 'erro'; // falhou: só com "Tentar de novo"
      desenharEstadoComentarios();
      return true;
    }
    A.doLote = -1;
    A.proxima = L.proxima;
    return false;
  }
  porNaAba(A, frag, false);
  return true;
}

/** Comentários do lote anteriores aos da aba, sem tirar do lugar o que está na tela. */
function porAntesDoLote() {
  const A = COM.abas.recentes;
  const r = $('#comentarios-rolagem');
  if (COM.aba !== 'recentes' || A.antesLote <= 0 || buscaComentariosAberta() || r.scrollTop > 400) return;
  const ini = recuarNoLote(A.antesLote, LOTE_ROLAGEM);
  const frag = document.createDocumentFragment();
  for (const c of COM.lote.lista.slice(ini, A.antesLote)) if (!c.paiId) frag.append(elementoComentario(c, true));
  A.antesLote = ini;
  const primeiro = listaComentarios('recentes').firstElementChild;
  const antes = primeiro.getBoundingClientRect().top;
  porNaAba(A, frag, true);
  r.scrollTop += primeiro.getBoundingClientRect().top - antes; // 0 se o navegador já segurou o lugar
}

function porNaAba(A, frag, noComeco) {
  const ul = listaComentarios('recentes');
  A.qtd += frag.childElementCount;
  if (noComeco) ul.prepend(frag); else ul.append(frag);
  medirTextosComentarios(ul);
}

/** Posição do lote que fica `quantos` comentários principais antes de i (0 = o começo). */
function recuarNoLote(i, quantos) {
  const lista = COM.lote.lista;
  while (i > 0 && quantos > 0) if (!lista[--i].paiId) quantos--;
  return i;
}

/** Toque na pílula: "Mais recentes" parada num ponto antigo pela busca volta a começar do mais novo. */
function tocarAbaComentarios(aba) {
  if (aba === 'recentes' && COM.abas.recentes.antesLote > 0) {
    verDoLote(0);
    if (COM.aba === 'recentes') { $('#comentarios-rolagem').scrollTop = 0; return; }
  }
  trocarAbaComentarios(aba);
}

/** Aba sem lista (nunca pedida, ou a 1ª página falhou): pede a primeira página. */
function pedirPrimeiraSeFalta(aba) {
  const A = COM.abas[aba];
  if ((A.estado === '' || A.estado === 'semInternet' || A.estado === 'erro')
      && (A.pedindo === null || pedidoComentariosParado(A))) pedirPaginaComentarios(aba, '');
}

function tentarComentariosDeNovo() {
  const A = COM.abas[COM.aba];
  if (A.estado !== 'ok') pedirPaginaComentarios(COM.aba, '');
  else if (A.proxima) pedirPaginaComentarios(COM.aba, A.proxima);
  else if (A.doLote >= 0) { // P49: a aba segue a leitura para a pesquisa
    A.erroMais = '';
    pedirLoteComentarios(true);
    desenharEstadoComentarios();
    conferirFimComentarios();
  }
}

/** Mostra a lista da aba atual e marca a pílula. */
function mostrarAbaComentarios() {
  for (const aba of ['principais', 'recentes']) {
    listaComentarios(aba).hidden = aba !== COM.aba;
    $(`#comentarios-aba-${aba}`).setAttribute('aria-selected', String(aba === COM.aba));
  }
}

/** P22: troca de aba sem perder a lista nem o ponto da rolagem da outra. */
function trocarAbaComentarios(aba) {
  if (aba === COM.aba || !COM.abas[aba]) return;
  const r = $('#comentarios-rolagem');
  COM.abas[COM.aba].rolagem = r.scrollTop;
  COM.aba = aba;
  mostrarAbaComentarios();
  r.scrollTop = COM.abas[aba].rolagem;
  medirTextosComentarios(listaComentarios(aba));
  pedirPrimeiraSeFalta(aba);
  desenharEstadoComentarios();
  conferirFimComentarios();
}

/** P22: a lupa troca a linha das abas pela barra de busca; P23: e a lista da aba pelos resultados. */
function abrirBuscaComentarios() {
  const r = $('#comentarios-rolagem');
  COM.abas[COM.aba].rolagem = r.scrollTop;
  $('#comentarios-barra').hidden = true;
  $('#comentarios-busca').hidden = false;
  r.classList.add('buscando');
  $('#comentarios-busca-area').hidden = false;
  r.scrollTop = COM.busca.rolagem;
  pedirLoteComentarios();
  desenharBuscaComentarios();
  if (!COM.busca.texto) $('#comentarios-busca-campo').focus();
}

/** Volta às abas. A busca e os resultados ficam guardados: abrir a lupa de novo mostra os mesmos. */
function fecharBuscaComentarios() {
  const r = $('#comentarios-rolagem');
  const estava = buscaComentariosAberta();
  if (estava) COM.busca.rolagem = r.scrollTop;
  $('#comentarios-busca').hidden = true;
  $('#comentarios-busca-area').hidden = true;
  r.classList.remove('buscando');
  $('#comentarios-barra').hidden = false;
  if (estava) {
    r.scrollTop = COM.abas[COM.aba].rolagem;
    medirTextosComentarios(listaComentarios(COM.aba));
  }
}

/**
 * P23: pede o lote para a busca (uma vez por vídeo; de novo só se falhou ou ficou sem notícia).
 * P44: com deNovo, a leitura que parou no meio continua da ficha guardada, com o que já foi lido.
 */
function pedirLoteComentarios(deNovo = false) {
  const L = COM.lote;
  const continuar = deNovo && leituraPodeContinuar();
  if (!COM.id || (L.estado === 'ok' && !continuar) || ['desativados', 'aoVivo', 'indisponivel'].includes(L.estado)) return;
  if (APK < APK_LEITURA_COMPLETA) { L.estado = 'appAntigo'; return; }
  if (L.estado === 'lendo' && !deNovo && Date.now() - L.pedidoEm < LOTE_DEMORA_MS) return;
  if (L.novos) { Object.assign(L, { estado: 'ok', novos: null }); return; } // "Buscar novos" ficou sem resposta
  const primeira = L.estado === '';
  Object.assign(L, { estado: 'lendo', lidos: L.lista.length, parou: '', pedidoEm: Date.now() });
  if (primeira) usarLeituraGuardada(L);
  else pedirLeitura(L);
}

// P49: chave do YouTube que falhou numa leitura: { motivo, ate }. Até lá, lê-se sem ela.
let chaveFora = null;
const CHAVE_FORA_MS = 3600000;

/** P49: a chave do YouTube com que ler, ou null (nenhuma, recusada ou sem cota). */
function chaveDaLeitura() {
  if (chaveFora && Date.now() < chaveFora.ate) return null;
  const c = carregarChaveYoutube();
  return c?.ok ? c.chave : null;
}

// P52: a leitura em lote só vai pela chave. Pelo app, sem ela, eram centenas de pedidos ao YouTube, que recusava a
// internet da casa inteira, até para tocar os vídeos. Sem chave, a pesquisa vale no que já foi lido.
const FALTA_CHAVE = ['semChaveYoutube', 'chaveYoutube', 'cotaYoutube'];

function motivoSemChave() {
  if (chaveFora && Date.now() < chaveFora.ate) return chaveFora.motivo;
  return carregarChaveYoutube() ? 'chaveYoutube' : 'semChaveYoutube';
}

/** Para a leitura em andamento. */
function cancelarLeitura(L) {
  L.ctl?.abort();
  L.ctl = null;
}

/**
 * P49: lê pela API do YouTube e entrega as partes a ldComentariosTodos. Chave recusada ou sem cota com nada lido: fica a
 * leitura guardada, se houver uma (P52). Com parte já lida, para e diz o motivo.
 */
async function lerComChave(L, chave, pagina) {
  const id = COM.id;
  L.ctl?.abort();
  const ctl = new AbortController();
  L.ctl = ctl;
  const entregar = (r) => { if (L.ctl === ctl && L === COM.lote) window.ldComentariosTodos({ id, ...r }); };
  let r;
  try {
    r = await lerPelaChave(chave, id, { pagina, sinal: ctl.signal, aoChegar: (p) => entregar({ parte: true, ...p }) });
  } catch (e) {
    if (ctl.signal.aborted) return;
    r = { estado: 'erro', detalhe: String(e?.message || e) };
  }
  if (L.ctl !== ctl || L !== COM.lote) return;
  const recusada = ['chave', 'desligada', 'limite'].includes(r.motivo);
  if (recusada || r.motivo === 'cota') {
    chaveFora = { motivo: recusada ? 'chaveYoutube' : 'cotaYoutube', ate: Date.now() + CHAVE_FORA_MS };
    if (recusada) { salvarChaveYoutube(chave, false); atualizarCartoesIA(); }
    if (!L.lista.length && L.estado === 'lendo') {
      L.ctl = null;
      usarLeituraGuardada(L);
      desenharBuscaComentarios();
      return;
    }
    r.estado = chaveFora.motivo;
  }
  entregar(r);
  if (L.ctl === ctl) L.ctl = null;
}

/** Pede a leitura a partir da ficha do lote. P52: sem a chave do YouTube, fica com o que já foi lido e diz o motivo. */
function pedirLeitura(L) {
  const chave = chaveDaLeitura();
  if (!chave) {
    const motivo = motivoSemChave();
    Object.assign(L, L.lista.length ? { estado: 'ok', completo: false, parou: motivo } : { estado: motivo });
    return;
  }
  L.pedidoEm = Date.now();
  const daChave = L.proxima.startsWith(FICHA_CHAVE);
  if (L.proxima && !daChave) recomecarLote(L); // leitura do app antigo pela metade: a ordem e a ficha são outras
  lerComChave(L, chave, daChave ? L.proxima : '');
}

/** Esvazia o lote para ler do mais novo; a busca aberta recomeça (os achados são posições nele). */
function recomecarLote(L) {
  Object.assign(L, { lista: [], porId: new Map(), lidos: 0, guardados: 0, proxima: '', daGuardada: false, em: 0 });
  Object.assign(COM.abas.recentes, { doLote: -1, antesLote: 0 });
  COM.busca.ia?.ctl.abort();
  Object.assign(COM.busca, novaBuscaComentarios(), { texto: COM.busca.texto });
}

/** P47: o vídeo já foi lido há pouco: usa a leitura guardada na hora e, se ela ficou no meio, continua da ficha. */
async function usarLeituraGuardada(L) {
  let g = await obterLeitura(COM.id).catch(() => null);
  if (L !== COM.lote || L.estado !== 'lendo') return; // outro vídeo, ou o app já respondeu
  // Leitura do app antigo pela metade: a da chave recomeça do mais novo em menos de 1 min, com a lista em ordem (P49).
  if (g && !g.completo && chaveDaLeitura() && !g.proxima?.startsWith(FICHA_CHAVE)) g = null;
  if (g) {
    Object.assign(L, {
      lista: g.lista, porId: new Map(g.lista.filter((c) => c.id).map((c) => [c.id, c])), lidos: g.lista.length, guardados: g.lista.length,
      total: Math.max(g.total, COM.total), falhas: g.falhas, em: g.em, completo: g.completo, proxima: g.proxima,
    });
    if (g.completo) L.estado = 'ok';
    else L.daGuardada = !!g.proxima;
  }
  if (L.estado === 'lendo') pedirLeitura(L);
  aoCrescerLote();
}

/** P47: grava o que foi lido (se há algo novo), para não ler de novo ao voltar ao vídeo. */
function guardarLote() {
  const L = COM.lote;
  if (L.lista.length <= L.guardados) return;
  L.guardados = L.lista.length;
  guardarLeitura({ id: COM.id, em: L.em || Date.now(), total: L.total, completo: L.completo, proxima: L.proxima, falhas: L.falhas, lista: L.lista });
}

/** P47: "Buscar novos": lê do mais novo até o primeiro que a leitura guardada já tem. */
function buscarComentariosNovos() {
  const L = COM.lote;
  const chave = chaveDaLeitura();
  if (L.estado !== 'ok' || !L.completo || !chave) return;
  Object.assign(L, { estado: 'lendo', novos: [], pedidoEm: Date.now() });
  lerComChave(L, chave, '');
}

/** Uma página de "Buscar novos". Chegou aos conhecidos quando o último comentário principal dela já estava lido. */
function parteDosNovos(L, comentarios) {
  const principais = comentarios.filter((c) => c && !c.paiId);
  const novos = new Set(principais.filter((c) => !L.porId.has(c.id)).map((c) => c.id));
  L.novos.push(...comentarios.filter((c) => c && !L.porId.has(c.id) && novos.has(c.paiId || c.id)));
  L.pedidoEm = Date.now();
  if (!principais.length || L.porId.has(principais[principais.length - 1].id)) {
    cancelarLeitura(L);
    juntarNovos(L);
  }
}

/** Os novos entram na frente (a lista é por data). As posições mudam todas: a busca aberta recomeça. */
function juntarNovos(L) {
  const { novos } = L;
  Object.assign(L, { estado: 'ok', novos: null, em: Date.now() });
  toast(novos.length ? `${numeroPt(novos.length)} ${novos.length === 1 ? 'comentário novo' : 'comentários novos'}` : 'Nenhum comentário novo');
  if (novos.length) {
    L.lista = [...novos, ...L.lista];
    for (const c of novos) if (c.id) L.porId.set(c.id, c);
    L.lidos = L.lista.length;
    const A = COM.abas.recentes;
    if (A.antesLote > 0 || A.doLote >= 0) A.antesLote += novos.length; // aba montada pelo lote
    if (A.doLote >= 0) A.doLote += novos.length;
  }
  L.guardados = 0; // grava de novo, ao menos pela hora
  guardarLote();
  if (novos.length && COM.busca.texto) rodarBuscaComentarios(COM.busca.texto);
  else desenharBuscaComentarios();
}

/** P44: a leitura parou antes do fim e se sabe de onde seguir. */
function leituraPodeContinuar() {
  const L = COM.lote;
  return L.estado === 'ok' && !L.completo && !!L.proxima;
}

/** P44: "Parar": fica com o que já foi lido; "Continuar lendo" segue da mesma página. */
function pararLeituraComentarios() {
  const L = COM.lote;
  if (L.estado !== 'lendo' || !L.lista.length) return;
  cancelarLeitura(L);
  Object.assign(L, { estado: 'ok', completo: false, parou: 'pedido' });
  guardarLote();
  aoCrescerLote();
}

/** Chegou uma parte, ou a leitura acabou ou parou: a busca feita enquanto lia segue com o que chegou (P45). */
function aoCrescerLote() {
  procurarNoLote();
  desenharBuscaComentarios();
  if (COM.abas.recentes.doLote >= 0) conferirFimComentarios(); // aba aberta por um resultado, à espera do que vem depois
}

/** P44: total mais certo do vídeo: o da leitura ou, sem ele, o da janela. */
const totalDaLeitura = () => (COM.lote.total >= 0 ? COM.lote.total : COM.total);

// P52: quem chama é lerComChave (o app não lê mais em lote): uma mensagem por página {id, parte, total, comentarios,
// proxima} e, no fim, {id, estado, total, falhas, proxima}.
window.ldComentariosTodos = (json) => {
  let r;
  try { r = typeof json === 'string' ? JSON.parse(json) : json; } catch { return; }
  const L = COM.lote;
  if (!r || r.id !== COM.id || L.estado !== 'lendo') return; // de outro vídeo, ou já chegou
  if (Number(r.total) >= 0) L.total = Number(r.total);
  if (r.parte) {
    if (L.novos) { parteDosNovos(L, Array.isArray(r.comentarios) ? r.comentarios : []); return; }
    const antes = L.lista.length;
    for (const c of Array.isArray(r.comentarios) ? r.comentarios : []) {
      if (!c || typeof c !== 'object' || (c.id && L.porId.has(c.id))) continue; // chegou de novo ao continuar
      if (c.id) L.porId.set(c.id, c);
      L.lista.push(c);
    }
    L.lidos = L.lista.length;
    L.proxima = r.proxima || '';
    L.pedidoEm = Date.now();
    if (L.lista.length > antes) Object.assign(L, { daGuardada: false, em: L.em || Date.now() });
    if (L.lista.length >= L.guardados + GUARDAR_CADA) guardarLote();
    aoCrescerLote();
    return;
  }
  if (L.novos) {
    if (r.estado === 'ok') { juntarNovos(L); return; }
    Object.assign(L, { estado: 'ok', novos: null }); // fica com a leitura guardada
    toast(FALTA_CHAVE.includes(r.estado) ? textoLeituraParada(r.estado, voltaDaCota()) : 'Não foi possível buscar os novos agora.', 3200);
  } else if (L.daGuardada && (r.estado === 'erro' || (r.estado === 'ok' && !leituraBate(L.lidos, totalDaLeitura())))) {
    // A ficha guardada venceu: lê do começo; o que já se conhece não entra de novo.
    Object.assign(L, { daGuardada: false, proxima: '', em: 0 });
    pedirLeitura(L);
    desenharBuscaComentarios();
    return;
  } else {
    L.falhas += Number(r.falhas) || 0;
    if (r.estado === 'ok') Object.assign(L, { estado: 'ok', completo: true, proxima: '' });
    else if (L.lista.length) Object.assign(L, { estado: 'ok', completo: false, parou: r.estado || 'erro', proxima: r.proxima || L.proxima });
    else L.estado = r.estado || 'erro';
    if (r.estado === 'ok') L.guardados = 0; // grava que chegou ao fim, mesmo sem comentário a mais
    guardarLote();
  }
  aoCrescerLote();
};

/**
 * P23: começa uma busca. A busca simples (palavras, sem acento) sai na hora; com a chave "Pronto", a IA procura
 * pelo sentido em lotes de até 200 comentários (2 pedidos ao mesmo tempo) e os achados entram conforme cada
 * lote volta. Sem chave, chave recusada ou falha da IA: fica a busca simples, com o aviso do motivo.
 * P32: cada achado da IA só entra se o trecho que ela copiou estiver no comentário (buscarComentariosIA).
 * P45: não espera a leitura acabar: procura no que já chegou, e procurarNoLote segue com cada parte nova.
 */
function rodarBuscaComentarios(texto) {
  const B = COM.busca;
  B.ia?.ctl.abort();
  Object.assign(B, novaBuscaComentarios(), { texto });
  $('#comentarios-rolagem').scrollTop = 0;
  if (texto) {
    pedirLoteComentarios();
    procurarNoLote();
  }
  desenharBuscaComentarios();
}

/** P45: procura nos comentários do lote que esta busca ainda não viu (cada um é visto uma vez só). */
function procurarNoLote() {
  const B = COM.busca;
  const lista = COM.lote.lista;
  if (!B.texto || !lista.length) return;
  const desde = B.vistos;
  B.vistos = lista.length;
  for (const { i, nivel } of buscarSimples(lista.slice(desde), B.texto)) juntarAchados(B.achados, [desde + i], nivel === 0 ? 0 : 1);
  procurarComIA();
}

/** Manda à IA os lotes que já encheram; com a leitura parada ou terminada, também a sobra. */
function procurarComIA() {
  const B = COM.busca;
  if (B.ia?.parou) return;
  const chave = carregarChaveIA();
  if (!chave?.ok) {
    B.aviso = chave ? 'chave' : 'semChave';
    return;
  }
  B.aviso = '';
  // parou = falha que vale para todos os lotes (chave recusada, cota): não adianta seguir.
  // pausa (P44) = espera do limite por minuto, a mesma para os pedidos que correm juntos.
  const ia = (B.ia ||= {
    ctl: new AbortController(), chave: chave.chave, texto: B.texto, lotes: [], vistos: 0, pedidos: 0, ativos: 0,
    falhas: 0, respondidos: 0, pausas: 0, pausa: null, parou: null,
    termos: false, naFila: 0, conferidos: 0, esperando: 0, // P46: ordem da fila e andamento
  });
  const { lotes, ate } = lotesNovos(COM.lote.lista, ia.vistos, COM.lote.estado !== 'lendo');
  ia.vistos = ate;
  ia.pedidos += lotes.length;
  ia.lotes.push(...lotes);
  for (const l of lotes) ia.naFila += l.length;
  if (!ia.termos && ia.lotes.length > IA_FILA_GRANDE) ordenarFilaIA(ia);
  for (let k = Math.min(IA_JUNTAS - ia.ativos, ia.lotes.length); k > 0; k--) trabalharIA(ia);
  terminarBuscaIA(ia);
}

/** P46: pede à IA as palavras parentes da busca e passa os comentários que as têm para o começo da fila. */
async function ordenarFilaIA(ia) {
  ia.termos = true;
  iaSaidas.push(Date.now());
  const titulo = S.registro?.id === COM.id ? S.registro.titulo || S.player?.titulo?.() || '' : ''; // num Short, o vídeo é outro
  let termos;
  try { termos = await termosParecidosIA(ia.chave, ia.texto, titulo, ia.ctl.signal); } catch { return; } // cancelada
  if (!ia.ctl.signal.aborted && termos.length) ia.lotes = primeirosDaFila(ia.lotes, termos);
}

/** P46: ms até caber mais um pedido no último minuto (0 = já cabe). */
function esperaDaIA() {
  const agora = Date.now();
  while (iaSaidas.length && agora - iaSaidas[0] >= 60000) iaSaidas.shift();
  return iaSaidas.length < IA_POR_MINUTO ? 0 : iaSaidas[iaSaidas.length - IA_POR_MINUTO] + 60000 - agora;
}

/** Pede os lotes da fila, um de cada vez, até ela esvaziar (a próxima parte da leitura chama de novo). */
async function trabalharIA(ia) {
  const { signal } = ia.ctl;
  ia.ativos++;
  try {
    while (ia.lotes.length && !ia.parou) {
      const espera = ia.pausa ? 0 : esperaDaIA();
      if (ia.pausa || espera) { // o lote só sai da fila depois da espera: a ordem dela ainda pode mudar
        ia.esperando++;
        desenharBuscaComentarios();
        await (ia.pausa || new Promise((ok) => setTimeout(ok, espera)));
        ia.esperando--;
        if (signal.aborted) return;
        continue;
      }
      const lote = ia.lotes.shift();
      if (!lote) break;
      iaSaidas.push(Date.now());
      let r;
      try { r = await buscarComentariosIA(ia.chave, ia.texto, lote, signal); } catch { return; } // cancelada
      if (signal.aborted) return;
      // Cota depois de a IA já ter respondido é quase sempre o limite por minuto: espera e repete este lote.
      if (r.motivo === 'cota' && ia.respondidos && (ia.pausa || ia.pausas < IA_PAUSAS)) {
        ia.lotes.unshift(lote);
        if (!ia.pausa) {
          ia.pausas++;
          ia.pausa = new Promise((ok) => setTimeout(ok, IA_PAUSA_MS)).then(() => { ia.pausa = null; });
        }
        continue;
      }
      if (r.ok) {
        ia.respondidos++;
        for (const a of r.achados) juntarAchados(COM.busca.achados, [a.i], a.nivel); // P32: 1 = igual; 2 e 3 = relacionado
      } else if (r.motivo === 'chave' || r.motivo === 'cota') {
        ia.parou = r;
      } else {
        ia.falhas++;
      }
      ia.conferidos += lote.length;
      desenharBuscaComentarios();
    }
  } finally {
    ia.ativos--;
  }
  terminarBuscaIA(ia);
  desenharBuscaComentarios();
}

/** Fila vazia e nenhum pedido no ar: guarda o aviso do que falhou (na leitura ainda no meio, só o que parou a IA). */
function terminarBuscaIA(ia) {
  const B = COM.busca;
  if (B.ia !== ia || ia.ativos) return;
  if (ia.parou?.motivo === 'chave') {
    salvarChaveIA(ia.chave, false); // o selo vira "Indisponível" até testar uma chave nova (como no P11)
    atualizarCartoesIA();
    B.aviso = 'chave';
  } else if (ia.parou) {
    B.aviso = 'cota';
  } else if (ia.falhas && COM.lote.estado !== 'lendo') {
    B.aviso = ia.falhas >= ia.pedidos ? (navigator.onLine === false ? 'semInternet' : 'falhou') : 'parcial';
  }
}

/** P44: leitura grande no meio, já com o que pesquisar: vale oferecer parar. */
function leituraPodeParar() {
  const L = COM.lote;
  return L.estado === 'lendo' && !L.novos && L.lista.length > 0 && totalDaLeitura() - L.lidos > PARAR_LEITURA_MIN;
}

/** Aviso acima dos resultados: [texto, rótulo do botão, ação do botão]. */
function avisoBuscaComentarios() {
  const L = COM.lote;
  const B = COM.busca;
  const falta = !chaveDaLeitura();
  const porChave = (motivo, texto) => (motivo === 'cotaYoutube' ? [texto, '', ''] : [texto, motivo === 'chaveYoutube' ? 'Conferir a chave' : 'Configurar', 'chaveYoutube']);
  if (leituraPodeContinuar()) {
    const n = B.texto ? ` Resultados só dos ${numeroPt(L.lidos)} lidos${totalDaLeitura() > L.lidos ? `, de ${numeroPt(totalDaLeitura())}` : ''}.` : '';
    const [daIA, botao, acao] = B.texto ? avisoDaIA() : ['', '', '']; // P49: a pausa não esconde o que houve com a IA
    const texto = textoLeituraParada(L.parou, voltaDaCota()) + n + (daIA && ` ${daIA}`);
    if (!falta || !FALTA_CHAVE.includes(L.parou)) return [texto, 'Continuar lendo', 'lote'];
    return L.parou === 'cotaYoutube' ? [texto, botao, acao] : porChave(L.parou, texto);
  }
  if (FALTA_CHAVE.includes(L.estado)) {
    return falta ? porChave(L.estado, textoLeituraParada(L.estado, voltaDaCota())) : ['A chave do YouTube já pode ser usada.', 'Ler os comentários', 'lote'];
  }
  if (L.estado && !['ok', 'lendo', 'appAntigo'].includes(L.estado)) {
    const texto = L.estado === 'erro' ? 'Não foi possível ler os comentários para a busca.' : textoEstadoComentarios(L.estado);
    return [texto, ['semInternet', 'erro'].includes(L.estado) ? 'Tentar de novo' : '', 'lote'];
  }
  if (!B.texto && L.estado === 'ok' && L.completo && L.em && Date.now() - L.em > 5 * 60000) {
    return [`Comentários lidos ${textoHaQuanto(L.em)}.`, falta ? '' : 'Buscar novos', 'novos'];
  }
  return B.texto && ['ok', 'lendo'].includes(L.estado) ? avisoDaIA() : ['', '', ''];
}

/** O que houve com a IA na busca atual: [texto, rótulo do botão, ação do botão]. */
function avisoDaIA() {
  return {
    semChave: ['Busca simples, só pelas palavras. Para buscar também pelo sentido, configure o Tradutor com IA.', 'Configurar', 'chave'],
    chave: ['O Tradutor com IA está sem uma chave aceita pelo Google: busca simples, só pelas palavras.', 'Trocar chave', 'chave'],
    cota: ['A cota grátis da IA acabou por agora: busca simples, só pelas palavras.', '', ''],
    semInternet: ['Sem internet: busca simples, só pelas palavras.', 'Tentar com IA', 'repetir'],
    falhou: ['A IA não respondeu agora: busca simples, só pelas palavras.', 'Tentar com IA', 'repetir'],
    parcial: ['A IA não respondeu sobre parte dos comentários; nessa parte, a busca foi só pelas palavras.', 'Tentar com IA', 'repetir'],
  }[COM.busca.aviso] || ['', '', ''];
}

function acaoAvisoBusca(acao) {
  if (acao === 'chave') abrirJanelaChave();
  else if (acao === 'chaveYoutube') abrirJanelaChave(CHAVES.youtube); // P52
  else if (acao === 'repetir') rodarBuscaComentarios(COM.busca.texto);
  else if (acao === 'novos') { buscarComentariosNovos(); desenharBuscaComentarios(); }
  else if (acao === 'lote') { pedirLoteComentarios(true); desenharBuscaComentarios(); }
}

/** Chave salva pela janela aberta no aviso da busca: a do YouTube começa a leitura (P52); a da IA procura de novo com ela. */
function buscaComentariosAposChave() {
  const L = COM.lote;
  const B = COM.busca;
  if ($('#tela-comentarios').hidden || !buscaComentariosAberta()) return;
  if ((FALTA_CHAVE.includes(L.estado) || (L.estado === 'ok' && FALTA_CHAVE.includes(L.parou))) && chaveDaLeitura()) {
    pedirLoteComentarios(true);
    desenharBuscaComentarios();
  }
  if (B.texto && (B.aviso === 'semChave' || B.aviso === 'chave') && carregarChaveIA()?.ok) rodarBuscaComentarios(B.texto);
}

const numeroPt = (n) => Number(n).toLocaleString('pt-BR');

/** Linha de estado, aviso e lista de resultados (só com a busca aberta; abrir a lupa desenha de novo). */
function desenharBuscaComentarios() {
  if ($('#comentarios-busca-area').hidden) return;
  const L = COM.lote;
  const B = COM.busca;
  const n = B.achados.size;
  const segurar = segurarResultado();
  const resultados = n === 1 ? '1 resultado' : `${numeroPt(n)} resultados`;
  let estado = '';
  let roda = false;
  if (L.estado === 'appAntigo') {
    estado = 'Para pesquisar nos comentários, instale a versão nova do app.';
  } else if (L.estado === 'lendo') {
    roda = true;
    estado = B.texto && L.lista.length ? textoLendoBusca(n, L.lidos, totalDaLeitura()) : textoLendo(L.lidos, totalDaLeitura());
  } else if (L.estado === 'ok' && !B.texto) {
    estado = textoLido({ lidos: L.lidos, total: totalDaLeitura(), completo: L.completo, falhas: L.falhas });
  } else if (L.estado === 'ok' && B.ia?.ativos) {
    roda = true;
    estado = textoBuscaIA({ busca: B.texto, achados: n, vistos: B.ia.conferidos, total: B.ia.naFila, pausa: B.ia.esperando >= B.ia.ativos });
  } else if (L.estado === 'ok') {
    estado = n ? resultados : 'Nenhum comentário encontrado.';
  }
  // P38: carregando = bloco no meio; P45: com resultados na tela, faixa presa no alto. Parado = linha de estado.
  const carregando = $('#comentarios-busca-carregando');
  carregando.hidden = !roda;
  carregando.classList.toggle('inteiro', !n);
  $('#comentarios-busca-parar').hidden = !leituraPodeParar();
  $('#comentarios-busca-detalhe').textContent = roda ? estado : '';
  $('#comentarios-busca-estado').textContent = roda ? '' : estado;
  $('#comentarios-busca-estado').hidden = roda || !estado;
  const [aviso, botao, acao] = avisoBuscaComentarios();
  $('#comentarios-busca-aviso').hidden = !aviso;
  $('#comentarios-busca-aviso-texto').textContent = aviso;
  const b = $('#comentarios-busca-aviso-botao');
  b.hidden = !botao;
  b.textContent = botao;
  b.dataset.acao = acao;
  // P44: a lista vem por data: no mesmo nível, os mais curtidos primeiro.
  // P45: com a leitura no meio, achado novo entra no fim, para nada sair do lugar debaixo do dedo.
  const peso = (i) => Number(L.lista[i].curtidas) || 0;
  B.ordem = L.estado === 'lendo' ? somarOrdem(B.ordem, B.achados, peso) : ordenarAchados(B.achados, peso);
  if (segurar) B.mostrar = Math.max(B.mostrar, B.ordem.indexOf(segurar.i) + LOTE_ROLAGEM); // o que está na tela não some
  const lis = B.ordem.slice(0, B.mostrar).map((i) => {
    if (!B.itens.has(i)) B.itens.set(i, elementoResultado(i, B.texto));
    return B.itens.get(i);
  });
  const ul = $('#comentarios-resultados');
  const iguais = Math.min(ul.children.length, lis.length);
  if (lis.slice(0, iguais).every((li, k) => li === ul.children[k])) { // só cresceu (ou nada mudou)
    while (ul.children.length > lis.length) ul.lastElementChild.remove();
    ul.append(...lis.slice(iguais));
  } else {
    ul.replaceChildren(...lis);
  }
  segurar?.soltar();
}

/**
 * P45: com a lista rolada, guarda o resultado do alto da tela; soltar() o põe de volta no mesmo lugar depois de a
 * lista mudar de ordem ou de o aviso de cima mudar de altura. null = lista no começo (ou vazia): nada a segurar.
 */
function segurarResultado() {
  const r = $('#comentarios-rolagem');
  if (r.scrollTop <= 0) return null;
  const topo = r.getBoundingClientRect().top;
  const li = [...$('#comentarios-resultados').children].find((x) => x.getBoundingClientRect().bottom > topo);
  if (!li || !li.previousElementSibling) return null;
  const y = li.getBoundingClientRect().top;
  return {
    i: Number(li.dataset.i),
    soltar() { if (li.isConnected) r.scrollTop += li.getBoundingClientRect().top - y; },
  };
}

/** P44: perto do fim dos resultados desenhados, desenha mais (vídeo grande pode ter milhares). */
function maisResultadosComentarios() {
  const B = COM.busca;
  const r = $('#comentarios-rolagem');
  if (!buscaComentariosAberta() || B.achados.size <= B.mostrar || r.scrollTop + r.clientHeight < r.scrollHeight - 800) return;
  B.mostrar += RESULTADOS_TELA;
  desenharBuscaComentarios();
}

/** Um resultado: círculo | "@autor • data", "resposta a @fulano" e o trecho com as palavras da busca destacadas. */
function elementoResultado(i, busca) {
  const c = COM.lote.lista[i];
  const li = document.createElement('li');
  li.className = 'comentario comentario-resultado';
  li.dataset.i = String(i);
  li.tabIndex = 0;
  li.setAttribute('role', 'button');
  const foto = document.createElement('span');
  foto.className = 'comentario-foto';
  foto.setAttribute('aria-hidden', 'true');
  foto.textContent = inicialAutor(c.autor);
  foto.style.background = corAutor(c.autor);
  const corpo = document.createElement('div');
  corpo.className = 'comentario-corpo';
  const cabeca = document.createElement('div');
  cabeca.className = 'comentario-cabeca';
  const autor = document.createElement('span');
  autor.className = 'comentario-autor';
  autor.translate = false;
  autor.textContent = c.autor || '';
  cabeca.append(autor);
  const quando = dataCurta(c.em);
  if (quando) cabeca.append(` • ${quando}`);
  corpo.append(cabeca);
  if (c.paiId) {
    const pai = COM.lote.porId.get(c.paiId);
    const linha = document.createElement('div');
    linha.className = 'comentario-resposta-a';
    linha.append('resposta a ');
    const quem = document.createElement('span');
    quem.translate = false;
    quem.textContent = pai?.autor || 'um comentário';
    linha.append(quem);
    corpo.append(linha);
  }
  const texto = document.createElement('p');
  texto.className = 'comentario-texto recolhido';
  texto.translate = false;
  for (const { t: pedaco, destaque } of trechoComDestaque(c.texto, busca)) {
    if (!destaque) { texto.append(pedaco); continue; }
    const m = document.createElement('mark');
    m.textContent = pedaco;
    texto.append(m);
  }
  corpo.append(texto);
  li.append(foto, corpo);
  return li;
}

/**
 * P23: tocar num resultado. Fecha a busca, acha o comentário principal na aba atual (ou em "Mais recentes",
 * refeita em volta dele (P44)), abre a conversa se o achado é uma resposta, rola até ele e faz a vinheta.
 */
function irParaComentario(i) {
  const c = COM.lote.lista[i];
  if (!c) return;
  const raizId = c.paiId || c.id;
  fecharBuscaComentarios();
  let raiz = acharNaLista(listaComentarios(COM.aba), raizId);
  let deLonge = false; // P44: aba refeita em volta dele: já aparece no lugar, sem rolar a partir do começo
  if (!raiz) {
    raiz = acharNaLista(listaComentarios('recentes'), raizId);
    if (!raiz) {
      const pos = COM.lote.lista.findIndex((x) => x.id === raizId);
      if (pos < 0) return;
      verDoLote(recuarNoLote(pos, LOTE_ROLAGEM));
      raiz = acharNaLista(listaComentarios('recentes'), raizId);
      deLonge = true;
    }
    trocarAbaComentarios('recentes');
  }
  if (!raiz) return;
  const alvo = (c.paiId && abrirRespostasAte(raiz, c)) || raiz;
  // O texto inteiro do achado aparece (sem "Ler mais").
  const p = alvo.querySelector(':scope > .comentario-corpo .comentario-texto');
  if (p) {
    p.classList.remove('recolhido');
    p.dataset.medido = '1';
    p.nextElementSibling?.classList.contains('comentario-ler-mais') && p.nextElementSibling.remove();
  }
  if (deLonge) alvo.scrollIntoView({ block: 'center' });
  requestAnimationFrame(() => rolarAteComentario(alvo, () => piscarComentario(alvo)));
}

/** Abre as respostas do comentário raiz com as do lote (as que faltam) e devolve a resposta procurada. */
function abrirRespostasAte(raiz, c) {
  const f = raiz.ldFio;
  if (!f) return null;
  const { fio, corpo, botao } = f;
  if (!fio.ul) {
    fio.ul = document.createElement('ul');
    fio.ul.className = 'comentario-respostas';
    corpo.insertBefore(fio.ul, botao);
  }
  let alvo = acharNaLista(fio.ul, c.id);
  if (!alvo) {
    porRespostasDoLote(fio.ul, c.paiId);
    alvo = acharNaLista(fio.ul, c.id);
    // O lote parou no limite no meio desta conversa: "outras respostas" busca de novo (as repetidas são puladas).
    if (!fio.proxima && fio.ul.children.length < fio.total) fio.proxima = fio.pagina;
  }
  fio.aberto = true;
  fio.ul.hidden = false;
  if (!botao.disabled) textoBotaoRespostas(botao, fio);
  medirTextosComentarios(fio.ul);
  return alvo;
}

/** Área do comentário na tela, sem as respostas: do topo até a linha dos botões. */
function areaDoComentario(li) {
  const r = li.getBoundingClientRect();
  const acoes = li.querySelector(':scope > .comentario-corpo > .comentario-acoes');
  return { left: r.left, right: r.right, top: r.top, bottom: acoes ? acoes.getBoundingClientRect().bottom : r.bottom };
}

const MOVIMENTO_REDUZIDO = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Rola a lista até o comentário ficar no meio (o fim da rolagem chama `depois`). */
function rolarAteComentario(li, depois) {
  const rol = $('#comentarios-rolagem');
  const a = areaDoComentario(li);
  const rr = rol.getBoundingClientRect();
  const max = rol.scrollHeight - rol.clientHeight;
  const destino = Math.max(0, Math.min(max, Math.round(rol.scrollTop + (a.top + a.bottom) / 2 - (rr.top + rr.bottom) / 2)));
  if (Math.abs(destino - rol.scrollTop) < 2) { depois(); return; }
  // Muito longe: pula para perto e rola suave só a última tela.
  const tela = rol.clientHeight;
  if (Math.abs(destino - rol.scrollTop) > 2 * tela) rol.scrollTop = destino - Math.sign(destino - rol.scrollTop) * tela;
  let feito = false;
  let timer = 0;
  const seguir = () => {
    if (feito) return;
    feito = true;
    clearTimeout(timer);
    rol.removeEventListener('scrollend', seguir);
    depois();
  };
  rol.addEventListener('scrollend', seguir);
  timer = setTimeout(seguir, 900); // WebView sem "scrollend" ou rolagem interrompida
  rol.scrollTo({ top: destino, behavior: MOVIMENTO_REDUZIDO() ? 'auto' : 'smooth' });
}

let fimVinheta = null;
/** Vinheta (a tela escurece forte em volta, o comentário fica claro) e piscada suave; depois tudo volta. */
function piscarComentario(li) {
  fimVinheta?.();
  const v = $('#comentarios-vinheta');
  const luz = v.firstElementChild;
  const rol = $('#comentarios-rolagem');
  const posicionar = () => {
    const a = areaDoComentario(li);
    const w = a.right - a.left;
    const h = a.bottom - a.top;
    // Elipse que passa pelos cantos do comentário em 80% do raio: claro dentro, escuro de 80% a 100%.
    const rx = ((w / 2) * Math.SQRT2) / 0.8;
    const ry = ((h / 2) * Math.SQRT2) / 0.8;
    v.style.background = `radial-gradient(${rx}px ${ry}px at ${(a.left + a.right) / 2}px ${(a.top + a.bottom) / 2}px, rgba(0, 0, 0, 0) 80%, rgba(0, 0, 0, 0.82) 100%)`;
    Object.assign(luz.style, { left: `${a.left + 6}px`, top: `${a.top + 2}px`, width: `${Math.max(0, w - 12)}px`, height: `${Math.max(0, h - 4)}px` });
  };
  posicionar();
  v.hidden = false;
  v.classList.remove('ativa');
  void v.offsetWidth; // recomeça a animação
  v.classList.add('ativa');
  rol.addEventListener('scroll', posicionar, { passive: true });
  const timer = setTimeout(() => fimVinheta?.(), VINHETA_MS + 50);
  fimVinheta = () => {
    clearTimeout(timer);
    rol.removeEventListener('scroll', posicionar);
    v.classList.remove('ativa');
    v.hidden = true;
    fimVinheta = null;
  };
}

function buscaComentariosAberta() {
  return !$('#comentarios-busca').hidden;
}

function abrirComentarios() {
  if (!COM.id || (!S.player && !SHORT.naTela)) return;
  if (!SHORT.naTela) { // P39: o Short toca no YouTube do app e segue tocando
    fecharCartao();
    fecharMenuTraducao();
    fecharPaineis();
    COM.tocava = S.player.estado() === 1;
    if (COM.tocava) S.player.pausar();
  }
  $('#tela-comentarios').hidden = false;
  // P26: foto e nome da conta para o rodapé (uma vez por vídeo; sem conta o app responde sem ir ao YouTube)
  if (podeAcoesComentarios() && !COM.contaPedida) { COM.contaPedida = true; mandarAoApp({ acao: 'comentariosConta' }); }
  $('#comentarios-escrever').classList.toggle('apagada', !podeAcoesComentarios());
  // A primeira página falhou ou não chegou: pede de novo ao abrir.
  pedirPrimeiraSeFalta(COM.aba);
  medirTextosComentarios(listaComentarios(COM.aba));
  desenharEstadoComentarios();
  conferirFimComentarios();
  if (!SHORT.naTela) $('#comentarios-fechar').focus(); // P39: no Short a página ainda não recebeu toque, e o X ganharia o anel de foco
}

/** Fecha a janela; volta a tocar se o vídeo tocava quando ela abriu. */
function fecharComentarios(voltarATocar = true) {
  const estavaAberta = !$('#tela-comentarios').hidden;
  $('#tela-comentarios').hidden = true;
  fecharCampoComentario(false); // P26
  fecharBuscaComentarios();
  fimVinheta?.(); // P23
  if (estavaAberta && voltarATocar && COM.tocava && S.player) S.player.tocar();
  COM.tocava = false;
  if (estavaAberta && SHORT.naTela) { // P39: a página volta para trás do YouTube quando a folha terminar de descer
    SHORT.naTela = false;
    SHORT.saindo = setTimeout(() => { SHORT.saindo = 0; mandarAoApp({ acao: 'comentariosShortFechou' }); }, REDUZIR_MOVIMENTO ? 0 : FOLHA_DESCE_MS);
  }
}

// ---------- P39: comentários de um Short (app 44+) ----------
// O Short toca no YouTube do app, que fica por cima desta página. Ao tocar em comentários lá, a página se prepara
// por baixo (só a folha de comentários; o resto invisível e transparente), o app a põe por cima do Short e a folha
// sobe. É a mesma janela do vídeo longo, com tudo o que ela faz. Fechou: a folha desce e a página volta para trás.
const FOLHA_DESCE_MS = 220; // css: transição de .dialogo[hidden] (0,2 s)
// ativo: a página está só com a folha. naTela: por cima do Short. saindo: a folha está descendo.
const SHORT = { ativo: false, naTela: false, saindo: 0 };

/** O app pede (página ainda coberta). 'nao' = o app abre o painel do YouTube. */
window.ldComentariosDoShort = (id) => {
  if (!podeComentarios() || !/^[A-Za-z0-9_-]{11}$/.test(String(id))) return 'nao';
  if (COM.id !== id) iniciarComentarios(id); // o mesmo Short de novo: a lista continua onde estava
  SHORT.ativo = true;
  document.documentElement.classList.add('so-comentarios');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (SHORT.ativo && !SHORT.naTela) mandarAoApp({ acao: 'comentariosShortPronto' });
  }));
  return 'ok';
};

/** A página já está por cima do Short: a folha sobe. */
window.ldComentariosShortNaTela = () => {
  if (!SHORT.ativo) return 'nao';
  SHORT.naTela = true;
  abrirComentarios();
  return $('#tela-comentarios').hidden ? 'nao' : 'ok';
};

/** A página voltou para trás do YouTube: telas de volta e, com um vídeo longo aberto, os comentários dele. */
function sairDoModoShort() {
  if (!SHORT.ativo) return;
  clearTimeout(SHORT.saindo);
  Object.assign(SHORT, { ativo: false, naTela: false, saindo: 0 });
  fecharComentarios(false);
  document.documentElement.classList.remove('so-comentarios');
  if (S.registro && COM.id !== S.registro.id) iniciarComentarios(S.registro.id);
}
window.ldComentariosShortFora = sairDoModoShort;
// ---------- fim do P39 ----------

/** Vai para o início de uma unidade, um pouco antes, dentro do silêncio que a separa da anterior. */
function irParaIndice(i) {
  const p = S.player;
  const u = S.unidades[i];
  if (!p || !u) return;
  p.irPara(tempoDestinoFolga(S.unidades, i, {
    max: S.ajustes.folgaFala,
    min: S.frases ? FOLGA_MIN_FRASES : FOLGA_MIN,
  }));
  S.saltoEm = performance.now();
  S.alvoNav = i;
  renderLegenda(true);
}

function modoLista() {
  return S.ajustes.modoLegenda === 'lista';
}

/** A tradução está aparecendo agora? (depende do modo 文A, de tocar/pausar e de haver tradução) */
function traducaoNaTela() {
  const modo = S.ajustes.modoTraducao;
  if (modo === 'desligada' || (modo === 'pausado' && S.tocandoLogico)) return false;
  return !!S.registro && (!!S.registro.traducao || traducaoAutomaticaAtiva());
}

function renderLegenda(forcar) {
  const p = S.player;
  const U = S.unidades;
  let indice = -1;
  if (p && U.length) {
    const t = p.tempo();
    ({ indice } = falaNoTempo(U, t));
    if (S.alvoNav !== null && U[S.alvoNav]) indice = S.alvoNav;
  }
  // Entre duas falas, a última continua na tela.
  const u = U[indice];
  const t1 = u ? u.texto : '';
  const t2 = textoLinha2(u);
  // Tudo o que pode mudar sem a fala mudar: traduções (a atual e as vizinhas), modo e trecho A–B.
  const lista = modoLista();
  const assinatura = [t2, lista, lista ? textoLinha2(U[indice - 1]) : '', lista ? textoLinha2(U[indice + 1]) : '', S.ab.a, S.ab.b].join('\u0001');
  if (indice === S.exibida && assinatura === S.exibidaTrad && !forcar) return;
  if (indice === S.exibida && !forcar) {
    // Só mudou a tradução (chegou, ou tocou/pausou no modo "só quando pausar") ou o A–B:
    // não mexe na linha 1, porque o cartão da palavra pode estar aberto.
    S.exibidaTrad = assinatura;
    mostrarLinha2(t2);
    mostrarVizinhas(indice);
    ajustarEscala();
    return;
  }
  const avancou = indice === S.exibida + 1 && S.exibida >= 0;
  if (indice !== S.exibida) fecharCartao();
  S.exibida = indice;
  S.exibidaTrad = assinatura;

  // caixa: linha 1 com palavras tocáveis
  const c1 = $('#caixa-l1');
  c1.textContent = '';
  if (t1) {
    for (const parte of t1.split(/(\s+)/)) {
      if (!parte) continue;
      if (/^\s+$/.test(parte)) { c1.appendChild(document.createTextNode(' ')); continue; }
      const span = document.createElement('span');
      span.className = 'palavra';
      span.textContent = parte;
      c1.appendChild(span);
    }
  }
  $('#caixa-legenda').scrollTop = 0;
  $('#legenda-sobre .l1').textContent = t1; // legendas sobre o vídeo (deitado ou tela cheia)
  mostrarLinha2(t2);
  mostrarVizinhas(indice);
  ajustarEscala();
  // No modo lista, a fala nova sobe suavemente para o meio (como letra de música).
  if (lista && avancou) {
    const meio = $('#caixa-legenda .legenda-meio');
    meio.classList.remove('subindo');
    void meio.offsetWidth; // reinicia a animação
    meio.classList.add('subindo');
  }
}

/** Modo lista: fala anterior e próxima, mais apagadas. No modo uma fala, ficam escondidas. */
function mostrarVizinhas(indice) {
  const lista = modoLista();
  const U = S.unidades;
  const { a, b } = S.ab;
  const abAtivo = a !== null && b !== null;
  for (const [sel, i] of [['#fala-ant', indice - 1], ['#fala-prox', indice + 1]]) {
    const el = $(sel);
    const u = lista ? U[i] : null;
    el.hidden = !u;
    el.dataset.indice = u ? String(i) : '';
    if (!u) continue;
    el.querySelector('.l1').textContent = u.texto;
    const t2 = textoLinha2(u);
    const l2 = el.querySelector('.l2');
    l2.textContent = t2;
    l2.hidden = !t2;
    // Com o trecho A–B repetindo, a fala que fica fora dele aparece ainda mais apagada.
    el.classList.toggle('fora-ab', abAtivo && (i < a || i > b));
  }
}

/** Texto da linha 2 conforme o modo da tradução (sempre, só quando pausar, desativada). */
function textoLinha2(u) {
  const trad = u?.trad || '';
  const modo = S.ajustes.modoTraducao;
  if (!trad || modo === 'desligada') return '';
  if (modo === 'pausado' && S.tocandoLogico) return '';
  return trad;
}

/**
 * Mostra a linha 2 e ajusta o tamanho: sem tradução na tela, a legenda original fica maior.
 * Uma fala por vez: depende da fala atual. Lista: depende do modo da tradução, para as três
 * falas mudarem de tamanho juntas (e não uma grande e outra pequena).
 */
function mostrarLinha2(t2) {
  const c2 = $('#caixa-l2');
  c2.textContent = t2;
  c2.hidden = !t2;
  $('#legenda-sobre .l2').textContent = t2;
  const soOriginal = modoLista() ? !traducaoNaTela() : !t2;
  $('#caixa-legenda').classList.toggle('so-original', soOriginal);
  $('#legenda-sobre').classList.toggle('so-original', !t2);
}

/**
 * Se a fala não cabe na caixa, diminui as letras (até 70%) em vez de criar rolagem.
 * Uma fala por vez: a fala inteira precisa caber. Lista: a fala atual precisa caber no meio;
 * a anterior e a próxima podem ficar cortadas nas bordas.
 */
function ajustarEscala() {
  const caixa = $('#caixa-legenda');
  if (!caixa || caixa.offsetParent === null) return;
  caixa.style.setProperty('--escala', '1');
  const lista = modoLista();
  const meio = caixa.querySelector('.legenda-meio');
  const atual = $('#fala-atual');
  const disponivel = () => {
    if (lista) return Math.max(40, meio.clientHeight * 0.62);
    const est = getComputedStyle(caixa);
    const dica = $('#dica-ab');
    const topo = $('#caixa-topo'); // P31: linha do canal, com a margem que ela tem
    const estTopo = getComputedStyle(topo);
    const linha = topo.offsetHeight + parseFloat(estTopo.marginTop) + parseFloat(estTopo.marginBottom);
    return caixa.clientHeight - parseFloat(est.paddingTop) - parseFloat(est.paddingBottom) - linha - (dica.hidden ? 0 : dica.offsetHeight + 6);
  };
  const ocupado = () => (lista ? atual.offsetHeight : meio.scrollHeight);
  let escala = 1;
  for (let k = 0; k < 4; k++) {
    const d = disponivel();
    const o = ocupado();
    if (o <= d + 1 || escala <= 0.7) break;
    // a altura cresce mais ou menos com o quadrado do tamanho da letra (mais linhas e linhas mais altas)
    escala = Math.max(0.7, Math.floor(escala * Math.sqrt(d / o) * 100) / 100);
    caixa.style.setProperty('--escala', String(escala));
  }
  // P31: em caixa muito baixa (celular de 320 px), a linha do canal tira o espaço que a fala longa usava. Só nesse
  // caso as letras descem mais um pouco, para a fala não ser cortada nem criar rolagem.
  const inteira = () => (lista ? meio.clientHeight + parseFloat(getComputedStyle(meio).marginTop) : disponivel());
  while (escala <= 0.7 && escala > 0.6 && ocupado() > inteira() + 1) {
    escala = Math.round((escala - 0.02) * 100) / 100;
    caixa.style.setProperty('--escala', String(escala));
  }
}

function alternarModoLegenda() {
  S.ajustes.modoLegenda = modoLista() ? 'uma' : 'lista';
  salvar();
  atualizarBotaoModoLegenda();
  renderLegenda(true);
  selo(modoLista() ? 'Lista: fala anterior, atual e próxima' : 'Uma fala por vez', 1300, '#btn-modo-legenda');
}

function atualizarBotaoModoLegenda() {
  const lista = modoLista();
  const b = $('#btn-modo-legenda');
  b.setAttribute('aria-pressed', String(lista));
  b.setAttribute('aria-label', lista ? 'Voltar a mostrar uma fala por vez' : 'Mostrar as falas em lista (anterior, atual e próxima)');
  $('#caixa-legenda').classList.toggle('modo-lista', lista);
}

function atualizarProgresso(forcar = false) {
  const p = S.player;
  if (!p || S.arrastandoBarra) return;
  const durReal = p.duracao() || 0;
  // P02: sem a duração do player, a barra não mexe (ela já está no ponto salvo, ver abrirVideo).
  if (durReal <= 0 && !(S.durProvisoria > 0)) return;
  const dur = durReal || S.durProvisoria;
  // P02: enquanto o player não chegou ao ponto salvo, o tempo dele não vale para a barra.
  const aguardado = p.pontoAguardado?.();
  const t = aguardado ?? p.tempo();
  const barra = $('#barra-progresso');
  if (dur > 0 && (forcar || Number(barra.max) !== dur)) {
    barra.max = String(dur);
    $('#tempo-total').textContent = formatarTempo(dur);
  }
  barra.value = String(Math.min(t, dur || t));
  $('#tempo-atual').textContent = formatarTempo(t);
}

function salvarPosicao() {
  const reg = S.registro;
  const p = S.player;
  if (!reg || !p || !S.pronto) return;
  // Vídeo tocando sem som enquanto a legenda carrega, ou vídeo do app sem legenda: não entra na lista.
  if (S.yt.preparando || (ANDROID && !reg.estudo)) return;
  // P02: o player ainda não chegou ao ponto salvo (fechou logo depois de abrir): o ponto fica como está.
  if (p.pontoAguardado?.() != null) return;
  const t = p.tempo();
  if (!Number.isFinite(t)) return;
  const dur = p.duracao() || 0;
  if (dur > 0) reg.duracao = dur; // para a barra já nascer no lugar certo na próxima abertura
  reg.posicao = Math.round(t * 10) / 10;
  salvarVideo(reg);
}

// ============================================================ loop da fala e trecho A–B

/** Com o vídeo tocando: no fim da fala (ou do trecho A–B), volta para o começo dela. */
function logicaRepeticao(t) {
  const U = S.unidades;
  if (!U.length || performance.now() - S.saltoEm < 350) return; // logo depois de um salto o tempo ainda é o antigo
  const { a, b } = S.ab;
  if (a !== null && b !== null) {
    const fim = U[b];
    if (fim && t >= fim.e - 0.05 && t < fim.e + 1) irParaIndice(a);
    return;
  }
  if (S.segurandoFala) {
    const alvoS = U[S.segurandoFala.alvo];
    if (alvoS && t >= alvoS.e - 0.05 && t < alvoS.e + 1) irParaIndice(S.segurandoFala.alvo);
    return;
  }
  if (!S.loop.ligado) return;
  const atual = falaNoTempo(U, t).indice;
  let alvo = U[S.loop.alvo];
  // Foi para outro ponto (barra do tempo): o loop passa a ser da fala de lá.
  if (!alvo || t > alvo.e + 1 || t < alvo.s - 2) {
    S.loop.alvo = atual >= 0 ? atual : null;
    alvo = U[S.loop.alvo];
  }
  if (alvo && t >= alvo.e - 0.05 && t < alvo.e + 1) irParaIndice(S.loop.alvo);
}

function falaAtual() {
  return S.exibida >= 0 ? S.exibida : -1;
}

function atualizarBotoesRepeticao() {
  const { a, b } = S.ab;
  const ab = $('#btn-ab');
  const completo = a !== null && b !== null;
  ab.setAttribute('aria-pressed', String(completo));
  ab.setAttribute('aria-label', completo ? 'Parar o trecho A–B' : 'Repetir um trecho de A até B');
  // Com o trecho repetindo, a legenda muda de estilo (borda cheia, fundo âmbar e selo com o trecho).
  const caixa = $('#caixa-legenda');
  caixa.classList.toggle('loop-ab', completo);
  $('#legenda-sobre').classList.toggle('loop-ab', completo);
  const dica = $('#dica-ab');
  dica.hidden = !completo;
  dica.classList.toggle('ativo', completo);
  if (completo) {
    const n = b - a + 1;
    dica.textContent = `⟲ Repetindo A–B · ${formatarTempo(S.unidades[a]?.s)} → ${formatarTempo(S.unidades[b]?.e)} · ${n} ${n === 1 ? 'fala' : 'falas'}`;
  }
  ajustarEscala();
}

// P12: o botão do loop saiu da barra; o selo da tecla L leva o mesmo ícone
const ICONE_LOOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2V9h-1l-2 1v1h1.5v4H13z"/></svg>';

function alternarLoop() {
  if (!S.unidades.length) return;
  S.loop.ligado = !S.loop.ligado;
  S.loop.alvo = S.loop.ligado ? (falaAtual() >= 0 ? falaAtual() : null) : null;
  if (S.loop.ligado) S.ab = { a: null, b: null }; // um modo de repetição por vez
  atualizarBotoesRepeticao();
  selo(S.loop.ligado ? 'Loop da fala ligado' : 'Loop da fala desligado', 1300, ICONE_LOOP, !S.loop.ligado);
}

/** Botão A–B: abre a tela de escolha do trecho; com o trecho repetindo, desliga. */
function tocarAB() {
  if (!S.unidades.length) return;
  const { a, b } = S.ab;
  if (a !== null && b !== null) {
    S.ab = { a: null, b: null };
    atualizarBotoesRepeticao();
    selo('Trecho A–B desligado', 1300, '#btn-ab', true);
    return;
  }
  abrirTelaAB();
}

// ------------------------------------------------ tela de escolha do A–B (lista de falas na tela inteira)

function telaABAberta() {
  return !$('#tela-ab').hidden;
}

/** Fala de referência para centralizar a lista: a da tela, ou a mais próxima do tempo atual. */
function indiceDeReferencia() {
  if (S.exibida >= 0) return S.exibida;
  const U = S.unidades;
  const t = S.player ? S.player.tempo() : 0;
  let i = U.findIndex((u) => u.s >= t);
  if (i < 0) i = U.length - 1;
  return Math.max(0, i);
}

function abrirTelaAB() {
  const p = S.player;
  S.loop = { ligado: false, alvo: null }; // um modo de repetição por vez
  S.ab = { a: null, b: null };
  S.marcandoAB = 'a';
  fecharCartao();
  fecharMenuTraducao();
  fecharPaineis();
  // Pausa enquanto escolhe; ao cancelar, volta a tocar se estava tocando.
  S.abTocava = !!p && p.estado() === 1;
  if (S.abTocava) p.pausar();
  const agora = indiceDeReferencia();
  const lista = $('#ab-lista');
  lista.textContent = '';
  const frag = document.createDocumentFragment();
  S.unidades.forEach((u, i) => {
    const li = document.createElement('li');
    const bt = document.createElement('button');
    bt.type = 'button';
    bt.className = 'ab-fala';
    bt.dataset.i = String(i);
    const tempo = document.createElement('span');
    tempo.className = 'ab-tempo';
    tempo.textContent = formatarTempo(u.s);
    const selo = document.createElement('span');
    selo.className = 'ab-selo';
    tempo.appendChild(selo);
    const l1 = document.createElement('span');
    l1.className = 'ab-l1';
    l1.textContent = u.texto;
    bt.append(tempo, l1);
    if (u.trad) {
      const l2 = document.createElement('span');
      l2.className = 'ab-l2';
      l2.textContent = u.trad;
      bt.appendChild(l2);
    }
    if (i === agora) bt.classList.add('agora');
    li.appendChild(bt);
    frag.appendChild(li);
  });
  lista.appendChild(frag);
  $('#tela-ab').hidden = false;
  atualizarTelaAB();
  atualizarBotoesRepeticao();
  // O botão "voltar" do celular fecha esta tela em vez de sair do vídeo.
  try { history.pushState({ telaAB: true }, '', location.href); S.abHistorico = true; } catch { S.abHistorico = false; }
  const alvo = lista.querySelector(`.ab-fala[data-i="${agora}"]`);
  alvo?.scrollIntoView({ block: 'center' });
}

function atualizarTelaAB() {
  const escolhendoB = S.marcandoAB === 'b';
  const a = S.ab.a;
  $('#ab-titulo').textContent = escolhendoB ? 'Agora o fim (B)' : 'Escolha o início (A)';
  $('#ab-sub').textContent = escolhendoB
    ? `A em ${formatarTempo(S.unidades[a]?.s)}. Toque numa fala depois do A, onde o trecho termina.`
    : 'Role a lista e toque na fala onde o trecho começa.';
  $('#ab-refazer').hidden = !escolhendoB;
  for (const bt of $$('#ab-lista .ab-fala')) {
    const i = Number(bt.dataset.i);
    const ehA = escolhendoB && i === a;
    bt.classList.toggle('marca-a', ehA);
    // Escolhendo o B: as falas antes do A ficam apagadas (não podem ser o fim do trecho).
    bt.classList.toggle('antes-a', escolhendoB && i < a);
    bt.querySelector('.ab-selo').textContent = ehA ? 'A' : bt.classList.contains('agora') ? 'agora' : '';
  }
}

/** Aviso flutuante da tela A–B (some sozinho) e a fala tocada balança em vermelho. */
function avisarAB(titulo, texto, bt) {
  const av = $('#ab-aviso');
  $('#ab-aviso-titulo').textContent = titulo;
  $('#ab-aviso-texto').textContent = texto;
  av.hidden = false;
  av.classList.remove('saindo', 'entrando');
  void av.offsetWidth; // reinicia a animação se o aviso já estava na tela
  av.classList.add('entrando');
  clearTimeout(S.abAvisoTimer);
  S.abAvisoTimer = setTimeout(() => {
    av.classList.add('saindo');
    S.abAvisoTimer = setTimeout(esconderAvisoAB, 260);
  }, 3600);
  if (bt) {
    bt.classList.remove('recusada');
    void bt.offsetWidth;
    bt.classList.add('recusada');
    setTimeout(() => bt.classList.remove('recusada'), 700);
  }
  try { navigator.vibrate?.([35, 60, 35]); } catch { /* nada */ }
}

function esconderAvisoAB() {
  clearTimeout(S.abAvisoTimer);
  const av = $('#ab-aviso');
  av.hidden = true;
  av.classList.remove('entrando', 'saindo');
}

/**
 * Toque numa fala da lista: marca A; no segundo toque marca B, volta ao vídeo e repete.
 * O trecho tem no mínimo 2 falas: B na mesma fala do A, ou antes dele, mostra um aviso.
 */
function escolherPontoAB(i) {
  if (!S.unidades[i] || !S.marcandoAB) return;
  const bt = $(`#ab-lista .ab-fala[data-i="${i}"]`);
  if (S.marcandoAB === 'a') {
    vibrar();
    esconderAvisoAB();
    S.ab = { a: i, b: null };
    S.marcandoAB = 'b';
    atualizarTelaAB();
    return;
  }
  const a = S.ab.a;
  if (i === a) {
    avisarAB('O trecho precisa de 2 falas ou mais',
      'Você tocou na mesma fala do A. Toque numa fala mais abaixo para ser o fim (B).', bt);
    return;
  }
  if (i < a) {
    avisarAB('O B tem que vir depois do A',
      `Essa fala é anterior ao início (A em ${formatarTempo(S.unidades[a].s)}). Toque numa fala mais abaixo, ou em Refazer A.`, bt);
    return;
  }
  vibrar();
  esconderAvisoAB();
  S.ab = { a, b: i };
  S.marcandoAB = null;
  fecharTelaAB(false);
  atualizarBotoesRepeticao();
  selo(`Repetindo de ${formatarTempo(S.unidades[S.ab.a].s)} até ${formatarTempo(S.unidades[S.ab.b].e)}. Toque em A–B para parar.`, 3500, '#btn-ab');
  // Começa já pelo ponto A, tocando.
  irParaIndice(S.ab.a);
  if (S.player && S.player.estado() !== 1) {
    if (S.primeiroPlay) S.player.tocar(); else tocarPrimeiraVez();
  }
}

function refazerA() {
  esconderAvisoAB();
  S.ab = { a: null, b: null };
  S.marcandoAB = 'a';
  atualizarTelaAB();
}

/** Fecha a tela sem trecho (✕, Esc ou o voltar do celular). */
function cancelarTelaAB(peloVoltar = false) {
  if (!telaABAberta()) return;
  S.marcandoAB = null;
  S.ab = { a: null, b: null };
  fecharTelaAB(peloVoltar);
  atualizarBotoesRepeticao();
  if (S.abTocava && S.player) S.player.tocar();
  S.abTocava = false;
}

function fecharTelaAB(peloVoltar) {
  esconderAvisoAB();
  $('#tela-ab').hidden = true;
  $('#ab-lista').textContent = '';
  if (S.abHistorico) {
    S.abHistorico = false;
    if (!peloVoltar) history.back(); // tira a entrada que a tela pôs no histórico
  }
}

function zerarRepeticao() {
  if (telaABAberta()) {
    // Fechando o vídeo ou trocando as falas: some sem mexer no histórico nem voltar a tocar.
    esconderAvisoAB();
    $('#tela-ab').hidden = true;
    $('#ab-lista').textContent = '';
    S.abHistorico = false;
    S.abTocava = false;
  }
  S.loop = { ligado: false, alvo: null };
  S.ab = { a: null, b: null };
  S.marcandoAB = null;
  atualizarBotoesRepeticao();
}

// ============================================================ menu da tradução

function atualizarBotaoTraducao() {
  const modo = S.ajustes.modoTraducao;
  const b = $('#btn-traducao');
  b.classList.toggle('modo-desligada', modo === 'desligada');
  b.querySelector('.marca-modo').textContent = modo === 'pausado' ? '⏸' : '';
  const nomes = { sempre: 'mostrando sempre', pausado: 'só quando pausar', desligada: 'desativada' };
  b.setAttribute('aria-label', `Opções da tradução (agora: ${nomes[modo]})`);
  for (const op of $$('#menu-traducao [data-modo]')) op.setAttribute('aria-checked', String(op.dataset.modo === modo));
  // P35: legenda por cima do vídeo (tela cheia ou deitado). A caixa de legenda, em pé, não depende disto.
  const semLegenda = !S.ajustes.legendaTelaCheia;
  $('#op-legenda-tela-cheia').setAttribute('aria-checked', String(semLegenda));
  $('#legenda-sobre').classList.toggle('desligada', semLegenda);
}

function abrirMenuTraducao() {
  const menu = $('#menu-traducao');
  if (aberto(menu)) { fecharMenuTraducao(); return; }
  atualizarBotaoTraducao();
  mostrarComAnimacao(menu);
  $('#btn-traducao').setAttribute('aria-expanded', 'true');
  const r = $('#btn-traducao').getBoundingClientRect();
  const larg = menu.offsetWidth;
  const alt = menu.offsetHeight;
  const esquerda = Math.min(window.innerWidth - larg - 8, Math.max(8, r.right - larg));
  let topo = r.top - alt - 8;
  let embaixo = false;
  if (topo < 8) { topo = r.bottom + 8; embaixo = true; }
  menu.style.left = `${esquerda}px`;
  menu.style.top = `${topo}px`;
  // O menu cresce a partir do botão: do canto mais perto dele.
  const xOrigem = Math.min(larg, Math.max(0, r.left + r.width / 2 - esquerda));
  menu.style.transformOrigin = `${Math.round(xOrigem)}px ${embaixo ? '0' : '100%'}`;
}

function fecharMenuTraducao() {
  esconderComAnimacao($('#menu-traducao'), 150);
  $('#btn-traducao').setAttribute('aria-expanded', 'false');
}

function definirModoTraducao(modo) {
  S.ajustes.modoTraducao = modo;
  // P35: em tela cheia com a legenda desativada, pedir para mostrar a tradução traz a legenda de volta.
  if (modo !== 'desligada' && document.body.classList.contains('imersivo')) S.ajustes.legendaTelaCheia = true;
  salvar();
  atualizarBotaoTraducao();
  fecharMenuTraducao();
  renderLegenda(false);
}

function seloTraducao(modo) {
  selo({ sempre: 'Tradução: mostrar sempre', pausado: 'Tradução: só quando pausar', desligada: 'Tradução desativada' }[modo], 1300, '#btn-traducao', modo === 'desligada');
}

/** P35: "Desativar legenda" do menu (só aparece em tela cheia ou deitado): some com a original e a tradução. */
function alternarLegendaTelaCheia() {
  const ligar = !S.ajustes.legendaTelaCheia;
  S.ajustes.legendaTelaCheia = ligar;
  salvar();
  atualizarBotaoTraducao();
  fecharMenuTraducao();
  selo(ligar ? 'Legenda ativada' : 'Legenda desativada', 1300, '#btn-traducao', !ligar);
}

function ciclarModoTraducao() {
  const ordem = ['sempre', 'pausado', 'desligada'];
  const novo = ordem[(ordem.indexOf(S.ajustes.modoTraducao) + 1) % 3];
  definirModoTraducao(novo);
  seloTraducao(novo);
}

// ============================================================ navegação por gesto (7.4)

// Padrão (desde 22/11/2026): como virar página — arrastar para a esquerda avança, para a direita volta.
function direcaoDoArraste(dir) {
  const esquerda = S.ajustes.inverterArraste ? 'voltar' : 'avancar';
  const direita = S.ajustes.inverterArraste ? 'avancar' : 'voltar';
  return dir === 'esquerda' ? esquerda : direita;
}

const TEXTO_RETORNO = { voltar: 'Retroceder', avancar: 'Avançar', repetir: '↻ Repetindo' };

function navegarAcao(acao) {
  const p = S.player;
  const U = S.unidades;
  if (!p || !U.length) return;
  const agora = performance.now();
  // Depois de um salto, o vídeo fica um pouco antes da fala de destino (no silêncio). Até chegar nela,
  // a fala atual é a de destino (a que está na tela), e não a anterior: senão, com o vídeo pausado,
  // avançar iria de novo para a mesma fala.
  let memoria = S.memoriaNav;
  if (S.alvoNav !== null && U[S.alvoNav] && !(memoria && agora - memoria.quando < JANELA_NAVEGACAO_MS)) {
    memoria = { indice: S.alvoNav, quando: agora };
  }
  const r = navegar(U, p.tempo(), acao, memoria, agora);
  if (r.indice === null) {
    if (r.aviso) mostrarRetorno(r.aviso);
    return;
  }
  S.memoriaNav = { indice: r.indice, quando: agora };
  if (S.loop.ligado) S.loop.alvo = r.indice; // o loop acompanha a fala escolhida
  // Pausado pelo usuário: continua pausado (só o play volta a tocar). Tocando: continua tocando.
  const pausado = S.primeiroPlay && p.estado() === 2;
  irParaIndice(r.indice);
  if (!pausado && p.estado() !== 1 && p.estado() !== 3) {
    if (S.primeiroPlay) p.tocar(); else tocarPrimeiraVez();
  }
  mostrarRetorno(TEXTO_RETORNO[acao], acao);
  vibrar();
}

// ============================================================ segurar o dedo no vídeo: 2× (versão 14)
// Como no app do YouTube: enquanto o dedo fica no vídeo, ele anda em 2× (com o selo "2×" no topo do vídeo);
// ao soltar, volta à velocidade dos Ajustes. Pausado: anda em 2× enquanto segura e pausa de novo ao soltar.
// A velocidade dos Ajustes não muda (o 2× não é salvo). Durante anúncio, nada acontece.

const VEL_RAPIDA = 2;

/** Troca a velocidade na hora, sem guardar nos Ajustes. */
function velocidadeMomentanea(v) {
  const p = S.player;
  if (!p) return;
  if (velocidadeFina()) p.definirVelocidadeExata(v);
  else p.definirVelocidade(v);
}

function acelerarSegurando() {
  const p = S.player;
  if (!p || S.rapido || !S.primeiroPlay || S.anuncio.ativo) return;
  const st = p.estado();
  const pausado = st === 2;
  if (!pausado && st !== 1 && st !== 3) return;
  S.rapido = { pausarAoSoltar: pausado, controles: controlesVisiveis() };
  esconderControles();
  velocidadeMomentanea(VEL_RAPIDA);
  if (pausado) p.tocar();
  const selo = $('#selo-rapido');
  selo.hidden = false;
  selo.classList.remove('visivel');
  void selo.offsetWidth;
  selo.classList.add('visivel');
  vibrar();
}

/** O dedo saiu do vídeo: volta à velocidade dos Ajustes (e pausa de novo, se estava pausado). */
function soltarAceleracao() {
  const r = S.rapido;
  if (!r) return;
  pararAceleracao();
  const p = S.player;
  if (!p) return;
  velocidadeMomentanea(velocidadeSalvaAlvo());
  if (r.pausarAoSoltar && !S.anuncio.ativo) {
    pedirAoPlayer(false);
    if (r.controles) mostrarControles(); // estava pausado com os botões na tela: eles voltam
  }
}

/** Some com o selo do 2× (sem mexer no player). */
function pararAceleracao() {
  S.rapido = null;
  const selo = $('#selo-rapido');
  if (selo) { selo.classList.remove('visivel'); selo.hidden = true; }
}

// ============================================================ velocidade (no painel de ajustes)

// Para mais devagar, de 0,05 em 0,05 (0,95× … 0,60×; abaixo disso a fala fica distorcida e não ajuda).
// Para mais rápido, as do YouTube (1,25× … 2×). Só no app Android com o gancho v5: a API do iframe
// arredonda para a lista do YouTube.
const VEL_MINIMA = 0.6;
const VELS_LENTAS = Array.from({ length: 8 }, (_, i) => Math.round((VEL_MINIMA + i * 0.05) * 100) / 100);
const VEL_FINA_MOCK = MOCK && new URLSearchParams(location.search).get('mockVelFina') === '1';

/** "0,95" e "0,90" (sempre duas casas abaixo de 1×); "1", "1,25" acima. */
function rotuloVelocidade(v) {
  return v < 1 - 1e-6 ? v.toFixed(2).replace('.', ',') : formatarNumero(v);
}

function velocidadeFina() {
  return !!S.player && (S.velFina || VEL_FINA_MOCK) && typeof S.player.definirVelocidadeExata === 'function';
}

function listaVelocidades() {
  const p = S.player;
  if (!p) return [1];
  const vels = p.velocidades().filter((v) => v >= VEL_MINIMA - 1e-6);
  if (!velocidadeFina()) return vels.length ? vels : [1];
  const rapidas = vels.filter((v) => v > 1 + 1e-6);
  return [...VELS_LENTAS, 1, ...(rapidas.length ? rapidas : [1.25, 1.5, 1.75, 2])];
}

function pedirVelocidade(v) {
  const p = S.player;
  if (!p) return;
  S.velPedida = { v, quando: performance.now() };
  // Com o gancho, toda troca passa por ele (inclusive 1× e 1,5×): o YouTube não sabe das velocidades finas.
  if (velocidadeFina()) p.definirVelocidadeExata(v);
  else p.definirVelocidade(v);
}

// Barra de velocidade (versão 22): mesmos valores dos antigos botões (listaVelocidades), um por passo.
// Enquanto arrasta, só o número muda; ao soltar, pede a velocidade. Não refaz a barra durante o arraste.
function posVelocidade(vels, v) {
  let k = 0;
  vels.forEach((x, j) => { if (Math.abs(x - v) < Math.abs(vels[k] - v)) k = j; });
  return k;
}

function pintarVelocidade(barra, vels, k) {
  const pct = vels.length > 1 ? (k / (vels.length - 1)) * 100 : 0;
  barra.style.setProperty('--pct', `${pct}%`);
  const rot = `${rotuloVelocidade(vels[k])}×`;
  barra.setAttribute('aria-valuetext', rot);
  $('#valor-velocidade').textContent = rot;
}

function montarVelocidades() {
  const caixa = $('#linha-velocidade');
  const vels = listaVelocidades();
  const assinatura = vels.join(',');
  let barra = caixa.querySelector('input.barra-vel');
  if (barra && barra.dataset.vels === assinatura) {
    if (!S.velArrastando) {
      barra.value = String(posVelocidade(vels, S.velConfirmada));
      pintarVelocidade(barra, vels, Number(barra.value));
    }
    return;
  }
  caixa.textContent = '';
  const topo = document.createElement('div');
  topo.className = 'vel-topo';
  const menos = document.createElement('span');
  menos.className = 'vel-ponta';
  menos.textContent = `${rotuloVelocidade(vels[0])}×`;
  const valor = document.createElement('output');
  valor.id = 'valor-velocidade';
  valor.className = 'vel-valor';
  const mais = document.createElement('span');
  mais.className = 'vel-ponta';
  mais.textContent = `${rotuloVelocidade(vels[vels.length - 1])}×`;
  topo.append(menos, valor, mais);
  barra = document.createElement('input');
  barra.type = 'range';
  barra.className = 'barra-vel';
  barra.min = '0';
  barra.max = String(Math.max(0, vels.length - 1));
  barra.step = '1';
  barra.dataset.vels = assinatura;
  barra.setAttribute('aria-label', 'Velocidade');
  barra.value = String(posVelocidade(vels, S.velConfirmada));
  const marcas = document.createElement('div');
  marcas.className = 'vel-marcas';
  marcas.setAttribute('aria-hidden', 'true');
  vels.forEach((v) => {
    const m = document.createElement('i');
    if (Math.abs(v - 1) < 1e-6) m.className = 'um';
    marcas.appendChild(m);
  });
  barra.addEventListener('input', () => {
    S.velArrastando = true;
    pintarVelocidade(barra, vels, Number(barra.value));
  });
  // Soltou sem mudar de valor: não há 'change'; só libera a barra para as atualizações.
  const soltar = () => { S.velArrastando = false; };
  barra.addEventListener('pointerup', soltar);
  barra.addEventListener('pointercancel', soltar);
  barra.addEventListener('blur', soltar);
  barra.addEventListener('change', () => {
    S.velArrastando = false;
    pintarVelocidade(barra, vels, Number(barra.value));
    pedirVelocidade(vels[Number(barra.value)]);
  });
  caixa.append(topo, barra, marcas);
  pintarVelocidade(barra, vels, Number(barra.value));
}

function montarFolgas() {
  const linha = $('#linha-folga');
  if (!linha) return;
  linha.textContent = '';
  for (const v of FOLGAS_MAX) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (Math.abs(v - S.ajustes.folgaFala) < 1e-3 ? ' confirmada' : '');
    b.textContent = `${formatarNumero(v, 2)} s`;
    b.addEventListener('click', () => {
      S.ajustes.folgaFala = v;
      salvar();
      montarFolgas();
    });
    linha.appendChild(b);
  }
}

function mudarVelocidadePasso(passo) {
  const p = S.player;
  if (!p) return;
  const vels = listaVelocidades().slice().sort((a, b) => a - b);
  // Toques rápidos seguidos partem do último valor pedido (a confirmação do player chega depois).
  const base = S.velPedida && performance.now() - S.velPedida.quando < 1500 ? S.velPedida.v : S.velConfirmada;
  let i = vels.findIndex((v) => Math.abs(v - base) < 1e-3);
  if (i < 0) i = vels.indexOf(1);
  const j = Math.min(vels.length - 1, Math.max(0, i + passo));
  if (j !== i) {
    pedirVelocidade(vels[j]);
    selo(`Velocidade ${rotuloVelocidade(vels[j])}×`, 1100, ICONE_VELOCIDADE);
  }
}

/** Velocidade real do vídeo, avisada pelo gancho v5 (muda também quando o YouTube a troca sozinho). */
function aoReceberVelocidade(ev) {
  const d = ev.data;
  if (!ANDROID || !d || typeof d !== 'object' || d.ldVel !== true || d.anuncio === true) return;
  if (!deQuadroDoPlayer(ev)) return;
  S.player?.receberVelocidade?.(d.v);
}

// ============================================================ qualidade da imagem (P43, no painel de ajustes)

const APK_QUALIDADE = 48; // gancho v9: só ele troca (a API do iframe não troca)

function podeQualidade() {
  return ANDROID && APK >= APK_QUALIDADE && !!S.registro && typeof S.player?.pedirQualidade === 'function';
}

function aoReceberQualidade(ev) {
  if (!ANDROID) return;
  const d = lerQualidades(ev.data);
  if (!d || !podeQualidade() || !deQuadroDoPlayer(ev)) return;
  const q = S.qualidade;
  // Player recriado (queda da internet): o gancho novo começa na melhor; aqui ele recebe a escolha que valia.
  if (d.pedida !== q.escolha) S.player.pedirQualidade(q.escolha);
  if (d.video !== q.video || !d.lista.length) return; // anúncio, ou o player ainda não tem a lista
  q.lista = d.lista;
  q.atual = d.atual;
  if (!$('#painel-ajustes').hidden) montarQualidade();
}

function escolherQualidade(id) {
  if (!podeQualidade() || id === opcaoQueVale(S.qualidade.lista, S.qualidade.escolha)) return;
  S.qualidade.escolha = id;
  S.saltoEm = performance.now(); // o player baixa o trecho de novo: não é internet fraca (conferirRede)
  S.player.pedirQualidade(id);
  montarQualidade();
}

/** As opções só são refeitas quando mudam: refazer no meio de um toque perderia o toque. */
function montarQualidade() {
  const grupo = $('#grupo-qualidade');
  grupo.hidden = !podeQualidade();
  if (grupo.hidden) return;
  const { lista, escolha, atual } = S.qualidade;
  const linha = $('#linha-qualidade');
  linha.hidden = !lista.length;
  $('#dica-qualidade').hidden = !lista.length;
  $('#espera-qualidade').hidden = !!lista.length;
  const assinatura = lista.map((o) => `${o.id} ${o.nome}`).join('|');
  if (linha.dataset.opcoes !== assinatura) {
    linha.dataset.opcoes = assinatura;
    linha.textContent = '';
    linha.classList.toggle('nomes-longos', lista.some((o) => o.nome.length > 7)); // "2160p60 HDR", "1080p Premium"
    for (const o of [{ id: 'auto' }, ...lista]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.qualidade = o.id;
      if (o.nome) {
        b.textContent = o.nome;
        b.setAttribute('translate', 'no');
      }
      b.addEventListener('click', () => escolherQualidade(o.id));
      linha.appendChild(b);
    }
  }
  const vale = opcaoQueVale(lista, escolha);
  for (const b of linha.children) {
    const id = b.dataset.qualidade;
    b.setAttribute('aria-pressed', String(id === vale));
    const texto = t(rotuloAutomatico(escolha, atual));
    if (id === 'auto' && b.textContent !== texto) b.textContent = texto;
  }
}

// ============================================================ cartão da palavra (9.3)

let palavraAtual = '';
let fraseAtual = '';
let pedidoSignificado = null;

/** Mostra o significado do Google no cartão: tradução principal e todos os sentidos por classe de palavra. */
function mostrarSignificado(r) {
  const caixa = $('#cp-significado');
  caixa.textContent = '';
  caixa.classList.remove('carregando', 'erro');
  const principal = document.createElement('p');
  principal.className = 'cp-principal';
  principal.textContent = r.principal;
  caixa.appendChild(principal);
  const extras = r.sentidos.filter((x) => x.termos.some((tm) => tm.toLowerCase() !== r.principal.toLowerCase()) || x.termos.length > 1);
  for (const x of extras) {
    const linha = document.createElement('p');
    linha.className = 'cp-sentido';
    if (x.classe) {
      const c = document.createElement('span');
      c.className = 'cp-classe';
      c.textContent = x.classe;
      linha.append(c, ' ');
    }
    linha.append(x.termos.join(', '));
    caixa.appendChild(linha);
  }
}

/** P11: sentidos da IA, numerados na ordem recebida; o desta fala com um destaque discreto. */
function mostrarSentidosIA(r) {
  const caixa = $('#cp-significado');
  caixa.textContent = '';
  caixa.classList.remove('carregando', 'erro');
  const lista = document.createElement('ol');
  lista.className = 'cp-lista';
  r.sentidos.forEach((x, i) => {
    const item = document.createElement('li');
    if (i === r.atual) item.className = 'cp-atual';
    const linha = document.createElement('p');
    linha.className = 'cp-traducao';
    if (x.classe) {
      const c = document.createElement('span');
      c.className = 'cp-classe';
      c.textContent = x.classe;
      linha.append(c, ' ');
    }
    const tr = document.createElement('strong');
    tr.textContent = x.traducao;
    linha.appendChild(tr);
    if (i === r.atual) {
      const marca = document.createElement('span');
      marca.className = 'cp-nesta-fala';
      marca.textContent = t('nesta fala');
      linha.append(' ', marca);
    }
    item.appendChild(linha);
    if (x.exemplo) {
      const ex = document.createElement('p');
      ex.className = 'cp-exemplo';
      ex.translate = false;
      ex.textContent = x.exemplo;
      item.appendChild(ex);
    }
    if (x.exemploTrad) {
      const et = document.createElement('p');
      et.className = 'cp-exemplo-trad';
      et.textContent = x.exemploTrad;
      item.appendChild(et);
    }
    lista.appendChild(item);
  });
  caixa.appendChild(lista);
  caixa.scrollTop = 0;
}

/** P11: linha no fim do cartão quando a IA não pôde ser usada (sem chave ou erro), com o botão da chave. */
function avisoIA(texto, botao) {
  const caixa = $('#cp-significado');
  const linha = document.createElement('div');
  linha.className = 'cp-ia-aviso';
  const p = document.createElement('p');
  p.textContent = t(texto);
  linha.appendChild(p);
  if (botao) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn cp-ia-chave';
    b.textContent = t(botao);
    b.addEventListener('click', () => { fecharCartao(); abrirJanelaChave(); });
    linha.appendChild(b);
  }
  caixa.appendChild(linha);
}

/** Tradução do Google no cartão (sem IA ou quando a IA falha). Lança erro se nem o Google respondeu. */
async function significadoDoGoogle(palavra, controle) {
  const r = await significadoPalavra(palavra, idiomaOrigem(), idiomaAlvo(), IDIOMA_UI, controle.signal);
  if (pedidoSignificado !== controle) return null;
  if (!r.principal) throw new Error('vazio');
  mostrarSignificado(r);
  // Idioma descoberto pelo tradutor (quando o do vídeo não é conhecido): dicionário certo.
  if (r.origem && idiomaOrigem() === 'auto') $('#cp-dicionario').href = urlDicionario(palavra, r.origem, idiomaAlvo());
  return r;
}

async function buscarSignificado(palavra) {
  try { pedidoSignificado?.abort(); } catch { /* nada */ }
  const controle = new AbortController();
  pedidoSignificado = controle;
  const caixa = $('#cp-significado');
  const chave = carregarChaveIA();
  caixa.textContent = t(chave?.ok ? 'Buscando os sentidos…' : 'Buscando o significado…');
  caixa.classList.add('carregando');
  caixa.classList.remove('erro');
  // Com chave aceita: IA primeiro. Sem chave ou com erro: Google, mais a linha explicando por que a IA ficou de fora.
  let aviso = ['Tradutor com IA indisponível.', 'Inserir chave'];
  try {
    if (chave?.ok) {
      const ia = await sentidosIA(chave.chave, palavra, fraseAtual, idiomaOrigem(), idiomaAlvo(), controle.signal);
      if (pedidoSignificado !== controle) return;
      if (ia.ok) {
        mostrarSentidosIA(ia);
        posicionarCartao();
        return;
      }
      if (ia.motivo === 'chave') {
        salvarChaveIA(chave.chave, false); // o selo vira "Indisponível" até testar uma chave nova
        atualizarCartoesIA();
        aviso = ['Tradutor com IA: ' + ia.texto, 'Trocar chave'];
      } else {
        aviso = ['Tradutor com IA: ' + ia.texto, ''];
      }
    } else if (chave) {
      aviso = ['Tradutor com IA indisponível: a chave salva não passou no teste.', 'Trocar chave'];
    }
    const r = await significadoDoGoogle(palavra, controle);
    if (!r) return;
    avisoIA(...aviso);
  } catch (e) {
    if (e?.name === 'AbortError' || pedidoSignificado !== controle) return;
    caixa.textContent = t('Não consegui buscar o significado. Confira a internet ou toque em Dicionário.');
    caixa.classList.remove('carregando');
    caixa.classList.add('erro');
    if (chave?.ok) avisoIA(aviso[0], aviso[1]);
  }
  posicionarCartao();
}

let spanCartao = null;
function posicionarCartao() {
  const cartao = $('#cartao-palavra');
  if (cartao.hidden || !spanCartao) return;
  const caixa = $('#caixa-legenda').getBoundingClientRect();
  const alt = cartao.offsetHeight;
  const meiaLargura = cartao.offsetWidth / 2;
  const centro = Math.min(window.innerWidth - meiaLargura - 10, Math.max(meiaLargura + 10, caixa.left + caixa.width / 2));
  cartao.style.left = `${centro}px`;
  const r = spanCartao.getBoundingClientRect();
  let top = r.top - alt - 8;
  if (top < 8) top = Math.min(window.innerHeight - alt - 8, r.bottom + 8);
  cartao.style.top = `${Math.max(8, top)}px`;
}

// P07: trecho escolhido na legenda. inicio = palavra do primeiro toque; fim = palavra do último toque
// (qualquer direção). Só vale dentro da mesma fala e com o cartão aberto.
let trecho = null; // { fala, inicio, fim } (posições das palavras em #caixa-l1)

/** Toque numa palavra: com o cartão aberto na mesma fala, estende o trecho até ela; senão, começa um novo. */
function escolherPalavra(span) {
  const spans = [...$$('#caixa-l1 .palavra')];
  const pos = spans.indexOf(span);
  if (pos < 0) return;
  const continua = trecho && !$('#cartao-palavra').hidden && trecho.fala === S.exibida &&
    spanCartao?.isConnected && spans[trecho.inicio];
  if (continua) trecho.fim = pos;
  else trecho = { fala: S.exibida, inicio: pos, fim: pos };
  const a = Math.min(trecho.inicio, trecho.fim);
  const b = Math.max(trecho.inicio, trecho.fim);
  abrirCartao(spans.slice(a, b + 1));
}

function abrirCartao(escolhidas) {
  const palavra = limparPalavra(escolhidas.map((e) => e.textContent).join(' '));
  if (!palavra) return;
  S.player?.pausar();
  palavraAtual = palavra;
  fraseAtual = S.unidades[S.exibida]?.texto || '';
  $$('.palavra.tocada').forEach((e) => e.classList.remove('tocada'));
  for (const e of escolhidas) e.classList.add('tocada');
  $('#cp-palavra').textContent = palavra;
  $('#cp-dicionario').href = urlDicionario(palavra, idiomaOrigem(), idiomaAlvo());
  spanCartao = escolhidas[0];
  $('#cartao-palavra').hidden = false;
  buscarSignificado(palavra);
  posicionarCartao();
}

function fecharCartao() {
  const c = $('#cartao-palavra');
  if (!c || c.hidden) return;
  c.hidden = true;
  spanCartao = null;
  trecho = null;
  palavraAtual = '';
  try { pedidoSignificado?.abort(); } catch { /* nada */ }
  pedidoSignificado = null;
  $$('.palavra.tocada').forEach((e) => e.classList.remove('tocada'));
}

async function copiar(texto, aviso = 'Copiado.') {
  try {
    await navigator.clipboard.writeText(texto);
    toast(aviso, 1200);
  } catch {
    toast('Não consegui copiar.');
  }
}

// ============================================================ linha do canal na caixa de legenda (P31, app 40+)
// Foto do canal (abre a página dele no YouTube do app), Inscrever-se, compartilhar e copiar. Quem fala com o
// YouTube e com o Android é o app (P30); o formato das respostas está no arquivo do pacote P30.
const APK_CANAL = 40;
const APK_CURTIR_VIDEO = 41; // P34
const CANAL_DEMORA_MS = 45000; // sem resposta do app depois disso: conta como erro
const CANAL_REPETIR_MS = 3000; // falha passageira: tenta de novo uma vez (lição 4)

// estado: '' (sem vídeo ou sem app 40+), 'carregando', 'ok' ou 'erro'. dados: o que lerCanal devolveu (null = ainda não).
// inscrevendo e curtindo (P34): o pedido em andamento { alvo, antes, timer }. recusa (P52): o YouTube respondeu 403/429.
let CANAL = novoCanal('');

function novoCanal(video) {
  return { video, estado: '', dados: null, inscrevendo: null, curtindo: null, tentou: false, timer: 0, recusa: false };
}

function podeCanal() {
  return ANDROID && APK >= APK_CANAL && !!window.LDNativo;
}

function podeCurtirVideo() {
  return podeCanal() && APK >= APK_CURTIR_VIDEO;
}

/** Vídeo novo (ou '' ao fechar): limpa a linha e pede o canal ao app. */
function iniciarCanal(video) {
  clearTimeout(CANAL.timer);
  clearTimeout(CANAL.inscrevendo?.timer);
  clearTimeout(CANAL.curtindo?.timer);
  CANAL = novoCanal(video);
  if (video && podeCanal()) pedirCanal();
  else desenharCanal();
}

/** novo: ignora o que o app guardou (a inscrição pode ter mudado na página do canal). */
function pedirCanal(novo = false) {
  const c = CANAL;
  if (!c.video || !podeCanal()) return;
  c.estado = 'carregando';
  clearTimeout(c.timer);
  c.timer = setTimeout(() => { if (CANAL === c) falhouCanal(); }, CANAL_DEMORA_MS);
  mandarAoApp({ acao: 'canal', video: c.video, novo });
  desenharCanal();
}

function falhouCanal() {
  const c = CANAL;
  clearTimeout(c.timer);
  c.estado = 'erro';
  desenharCanal();
  if (c.tentou || navigator.onLine === false) return; // sem internet: pede de novo quando ela voltar (aoMudarRede)
  c.tentou = true;
  c.timer = setTimeout(() => { if (CANAL === c && c.estado === 'erro') pedirCanal(); }, CANAL_REPETIR_MS);
}

window.ldCanal = (json) => {
  const r = lerCanal(json, CANAL.video);
  if (!r) return; // de um vídeo anterior
  CANAL.recusa = r.recusa;
  if (r.recusa) { // P52: nada de repetir sozinho; os comentários e a janela da legenda dizem o motivo
    CANAL.tentou = true;
    diag('canal: o YouTube recusou o pedido (403/429)');
    desenharEstadoComentarios();
    mostrarCarregando();
  }
  if (r.estado !== 'ok') { falhouCanal(); return; }
  clearTimeout(CANAL.timer);
  CANAL.estado = 'ok';
  CANAL.tentou = false;
  if (CANAL.inscrevendo) r.inscrito = CANAL.inscrevendo.alvo; // o toque ainda sem resposta vale mais que a leitura
  if (CANAL.curtindo) r.curtida = CANAL.curtindo.alvo;
  CANAL.dados = r;
  desenharCanal();
};

function desenharCanal() {
  const d = CANAL.dados;
  const antigo = ANDROID && !podeCanal();
  // Fora do app não há como abrir o canal, se inscrever nem curtir: não aparecem (lição 7).
  $('#btn-canal').hidden = !ANDROID;
  $('#btn-inscrever').hidden = !ANDROID;
  $('#curtir-video').hidden = !ANDROID;
  for (const id of ['#btn-canal', '#btn-compartilhar', '#btn-copiar-link']) $(id).classList.toggle('apagado', antigo);

  const foto = $('#canal-foto');
  const nome = d?.nome || S.player?.canal?.() || '';
  if (foto.dataset.foto !== `${nome}|${d?.foto || ''}`) { // não recarrega a mesma foto (evita piscar)
    foto.dataset.foto = `${nome}|${d?.foto || ''}`;
    foto.textContent = nome ? inicialAutor(nome) : '';
    foto.style.background = nome ? corAutor(nome) : 'var(--borda)';
    if (d?.foto) {
      const img = document.createElement('img');
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => img.remove()); // fica a inicial
      img.src = d.foto;
      foto.append(img);
    }
  }

  const b = $('#btn-inscrever');
  const inscrito = d?.inscrito === true;
  b.textContent = inscrito ? 'Inscrito' : 'Inscrever-se';
  b.classList.toggle('inscrito', inscrito);
  b.classList.toggle('apagado', !d); // ainda sem os dados do canal (ou app antigo)
  b.setAttribute('aria-pressed', String(inscrito));

  for (const [id, valor] of [['#btn-curtir', 'curti'], ['#btn-nao-curtir', 'naoCurti']]) { // P34
    const p = $(id);
    const marcado = d?.curtida === valor;
    p.classList.toggle('ativa', marcado);
    p.classList.toggle('apagado', !d || !podeCurtirVideo());
    p.setAttribute('aria-pressed', String(marcado));
    p.querySelector('path').setAttribute('d', ICONES_COMENTARIOS[marcado ? 'curtirCheio' : 'curtir']);
  }
}

/** Antes de usar os dados do canal: app antigo, canal ainda carregando ou que não veio = só o aviso. */
function conferirCanal() {
  if (!podeCanal()) { toast(textoErroCanal('appAntigo'), 3200); return false; }
  if (CANAL.dados) return true;
  if (CANAL.estado === 'carregando') { toast(textoErroCanal('carregando'), 1500); return false; }
  toast(textoErroCanal('erro', navigator.onLine), 3200);
  pedirCanal();
  return false;
}

function tocarFotoDoCanal() {
  if (!conferirCanal()) return;
  if (!CANAL.dados.url) { toast('Este vídeo não informa a página do canal.', 3200); return; }
  S.fundo.pausaSistema = false; // pausou de propósito: o fim de uma ligação não volta a tocar
  S.player?.pausar();
  mandarAoApp({ acao: 'abrirCanal', url: CANAL.dados.url });
}

/** A pessoa voltou da página do canal: a inscrição pode ter mudado lá. */
window.ldCanalPagina = (json) => {
  const r = lerRespostaDoApp(json);
  if (r?.estado === 'recusado') toast('Não consegui abrir a página do canal.', 3200);
  if (r?.estado === 'fechado') pedirCanal(true);
};

async function tocarInscrever() {
  if (!conferirCanal()) return;
  const c = CANAL;
  if (c.inscrevendo) { toast(textoErroCanal('aguarde'), 1800); return; }
  if (c.dados.conta === 'nao') { toast(textoErroCanal('semConta'), 4500); return; }
  if (!c.dados.id) { toast(textoErroCanal('erro'), 3200); return; }
  const alvo = c.dados.inscrito !== true;
  if (!alvo) {
    const r = await dialogo({ texto: `Cancelar inscrição em ${c.dados.nome || 'este canal'}?`, ok: 'Cancelar inscrição', cancelar: 'Voltar' });
    if (!r.ok || CANAL !== c || c.inscrevendo) return;
  }
  // Muda na hora; a resposta do app confirma ou desfaz (ldInscricao).
  c.inscrevendo = { alvo, antes: c.dados.inscrito, timer: setTimeout(() => { if (CANAL === c) respostaInscricao({ estado: 'erro' }); }, CANAL_DEMORA_MS) };
  c.dados.inscrito = alvo;
  desenharCanal();
  vibrar();
  mandarAoApp({ acao: 'inscrever', canal: c.dados.id, inscrever: alvo });
}

function respostaInscricao(r) {
  const c = CANAL;
  const pedido = c.inscrevendo;
  if (!pedido) return;
  clearTimeout(pedido.timer);
  c.inscrevendo = null;
  const sabe = typeof r.inscrito === 'boolean';
  if (r.estado === 'ok') {
    c.dados.inscrito = sabe ? r.inscrito : pedido.alvo;
  } else {
    c.dados.inscrito = sabe ? r.inscrito : pedido.antes;
    if (r.estado === 'semConta') c.dados.conta = 'nao';
    toast(textoErroCanal(r.estado, navigator.onLine), r.estado === 'semConta' ? 4500 : 3200);
    if (!sabe && r.estado !== 'semConta') pedirCanal(true); // não se sabe como ficou: lê de novo
  }
  desenharCanal();
}

window.ldInscricao = (json) => {
  const r = lerRespostaDoApp(json);
  if (r && r.canal === CANAL.dados?.id) respostaInscricao(r);
};

/** P34: curtir ou não curtir o vídeo (lado: 'curtir' ou 'naoCurtir'). Tocar no que está marcado tira a marca. */
function tocarCurtirVideo(lado) {
  if (podeCanal() && !podeCurtirVideo()) { toast(textoErroCanal('appAntigo'), 3200); return; }
  if (!conferirCanal()) return;
  const c = CANAL;
  if (c.curtindo) { toast(textoErroCanal('aguarde'), 1800); return; }
  if (c.dados.conta === 'nao') { toast(textoErroCanal('semContaCurtir'), 4500); return; }
  const { tipo, depois } = proximaCurtida(c.dados.curtida || '', lado);
  // Muda na hora; a resposta do app confirma ou desfaz (ldCurtidaVideo).
  c.curtindo = { alvo: depois, antes: c.dados.curtida, timer: setTimeout(() => { if (CANAL === c) respostaCurtidaVideo({ estado: 'erro' }); }, CANAL_DEMORA_MS) };
  c.dados.curtida = depois;
  desenharCanal();
  vibrar();
  mandarAoApp({ acao: 'curtirVideo', video: c.video, tipo });
}

function respostaCurtidaVideo(r) {
  const c = CANAL;
  const pedido = c.curtindo;
  if (!pedido) return;
  clearTimeout(pedido.timer);
  c.curtindo = null;
  const ficou = lerCurtida(r.curtida); // null = o app não sabe como ficou
  if (r.estado === 'ok') {
    c.dados.curtida = ficou ?? pedido.alvo;
  } else {
    c.dados.curtida = ficou ?? pedido.antes;
    const semConta = r.estado === 'semConta';
    if (semConta) c.dados.conta = 'nao';
    toast(textoErroCanal(semConta ? 'semContaCurtir' : r.estado, navigator.onLine), semConta ? 4500 : 3200);
    if (ficou === null && !semConta) pedirCanal(true); // lê de novo
  }
  desenharCanal();
}

window.ldCurtidaVideo = (json) => {
  const r = lerRespostaDoApp(json);
  if (r && r.video === CANAL.video) respostaCurtidaVideo(r);
};

function lerRespostaDoApp(json) {
  try { return typeof json === 'string' ? JSON.parse(json) : json; } catch { return null; }
}

/** Link do vídeo no segundo atual (num anúncio, o do vídeo; antes do primeiro play, o ponto salvo). */
async function compartilharVideo() {
  if (!S.registro) return;
  if (ANDROID && !podeCanal()) { toast(textoErroCanal('appAntigo'), 3200); return; }
  const link = linkCompartilhar(S.registro.id, S.primeiroPlay ? posicaoMidia().pos : S.inicio);
  const titulo = tituloAtual();
  if (podeCanal()) { mandarAoApp({ acao: 'compartilhar', texto: link, titulo }); return; }
  if (navigator.share) {
    try { await navigator.share({ title: titulo, url: link }); return; } catch (e) {
      if (e?.name === 'AbortError') return; // a pessoa fechou a janela
    }
  }
  copiar(link, 'Link copiado.');
}

window.ldCompartilhado = (json) => {
  if (lerRespostaDoApp(json)?.ok === false) toast('Não consegui abrir a janela de compartilhar.', 3200);
};

/** P33: copia o link do vídeo, sem o tempo (com o segundo atual é o compartilhar). */
function copiarLink() {
  if (!S.registro) return;
  if (ANDROID && !podeCanal()) { toast(textoErroCanal('appAntigo'), 3200); return; }
  const link = linkCompartilhar(S.registro.id);
  if (podeCanal()) mandarAoApp({ acao: 'copiarTexto', texto: link }); // o WebView pode recusar a área de transferência (lição 3)
  else copiar(link, 'Link copiado.');
}

window.ldCopiado = (json) => {
  const r = lerRespostaDoApp(json);
  if (!r) return;
  if (!r.ok) toast('Não consegui copiar.');
  else if (!r.avisoDoSistema) toast('Link copiado.', 1200); // o Android 13+ já mostra o aviso dele
};

function ligarLinhaDoCanal() {
  // O toque nos botões não chega à caixa: não abre o cartão da palavra, não arrasta nem segura a fala.
  $('#caixa-topo').addEventListener('pointerdown', (ev) => { if (ev.target.closest('button')) ev.stopPropagation(); });
  $('#btn-canal').addEventListener('click', tocarFotoDoCanal);
  $('#btn-inscrever').addEventListener('click', tocarInscrever);
  $('#btn-curtir').addEventListener('click', () => tocarCurtirVideo('curtir'));
  $('#btn-nao-curtir').addEventListener('click', () => tocarCurtirVideo('naoCurtir'));
  $('#btn-compartilhar').addEventListener('click', compartilharVideo);
  $('#btn-copiar-link').addEventListener('click', copiarLink);
}

// ============================================================ gestos

/** Toque no vídeo, fora dos botões: só mostra ou esconde os botões. Quem toca e pausa é o botão do meio. */
function toqueNoVideo() {
  if (controlesVisiveis()) esconderControles(); else mostrarControles();
}

const PALAVRA_PERTO_PX = 10; // errar a palavra por até isso ainda é tocar nela (P33)
let toqueFechouCartao = false; // este toque fechou o cartão da palavra: não abre outro

/** Palavra da fala atual mais perto do ponto, até PALAVRA_PERTO_PX; senão, null. */
function palavraPerto(x, y) {
  let perto = null;
  let menor = PALAVRA_PERTO_PX;
  for (const e of $$('#caixa-l1 .palavra')) {
    for (const r of e.getClientRects()) {
      const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (d <= menor) { menor = d; perto = e; }
    }
  }
  return perto;
}

/** Toque na legenda: só a palavra faz algo (significado). Mudar de fala é só deslizando (P38). */
function toqueNaCaixa(alvo, ev) {
  if (!(alvo instanceof Element)) return;
  if (alvo.classList.contains('palavra') && alvo.closest('#caixa-l1')) { escolherPalavra(alvo); return; }
  if (toqueFechouCartao || $('#btn-traducao').getAttribute('aria-expanded') === 'true') return; // o toque só fecha o que estava aberto
  const perto = palavraPerto(ev.clientX, ev.clientY);
  if (perto) escolherPalavra(perto);
}

// P07: segurar o dedo na legenda volta ao início da fala atual (mesmo destino do "repetir", com a folga antes
// da fala). Não liga o loop nem muda o estado dele; pausado continua pausado.
// Pedido do Heric (teste da v0.27): repetir na hora, sem esperar 1,5 s. O tempo é o mínimo que separa o segurar
// do toque que abre o cartão da palavra: um toque dura menos de TOQUE_MAX_MS (350 ms, js/gestos.js); passou
// disso com o dedo parado, já não é toque, então repete.
const TEMPO_SEGURAR_LEGENDA = TOQUE_MAX_MS;

function segurarLegenda() {
  if (!S.player || !S.unidades.length || S.anuncio.ativo) return;
  fecharCartao();
  const antes = S.memoriaNav;
  navegarAcao('repetir');
  // Continua segurando: a mesma fala volta ao começo cada vez que termina, até soltar o dedo. A fala é a que o
  // "repetir" escolheu (não a do tempo: logo depois do salto o vídeo está na folga, antes da fala).
  if (S.memoriaNav && S.memoriaNav !== antes) S.segurandoFala = { alvo: S.memoriaNav.indice };
}

function soltarLegenda() {
  S.segurandoFala = null;
}

// ============================================================ liberar o toque no vídeo (anúncios)

let timerToqueLivre = null;

function cancelarToqueLivre() {
  clearInterval(timerToqueLivre);
  timerToqueLivre = null;
  document.body.classList.remove('toque-livre');
  const b = $('#btn-liberar');
  if (b) b.textContent = '👆';
}

/** Deixa o toque chegar ao player do YouTube por 10 s (para tocar em “Pular anúncio”). */
function liberarToque() {
  if (timerToqueLivre) { cancelarToqueLivre(); return; }
  if (!S.primeiroPlay) { toast('Antes do primeiro play o toque no vídeo já vai direto para o YouTube.'); return; }
  const fim = performance.now() + 10000;
  document.body.classList.add('toque-livre');
  toast('Toque livre no vídeo por 10 s: use para tocar em “Pular anúncio”.', 3000);
  const b = $('#btn-liberar');
  const atualizar = () => {
    const resta = Math.ceil((fim - performance.now()) / 1000);
    if (resta <= 0) { cancelarToqueLivre(); return; }
    b.textContent = `👆${resta}`;
  };
  atualizar();
  timerToqueLivre = setInterval(atualizar, 250);
}

// ============================================================ botões por cima do vídeo (como no app do YouTube)
// Um toque no vídeo mostra o botão do meio (pausa ou play) e o de tela cheia; em tela cheia ou deitado, também as barras.
// Tocando, somem em CONTROLES_MS ou no toque seguinte. Pausado, ficam até o play, ou até um toque fora deles, que deixa
// a imagem limpa. Tudo aparece e some junto, pela classe faixa-visivel do body.

const CONTROLES_MS = 2000;
const RESPOSTA_PLAYER_MS = 3000; // sem resposta do player até aqui, o ícone volta ao estado de verdade
const PARADA_MS = 400; // parada mais curta que isso (o player pode avisar "pausado" ao mudar de fala) não é pausa
// tocando: o que o botão do meio mostra (muda no toque, antes de o player responder); pedido: timer que espera o player
const CTRL = { tocando: false, pedido: 0, timer: 0 };

function controlesVisiveis() {
  return document.body.classList.contains('faixa-visivel');
}

function mostrarControles() {
  document.body.classList.add('faixa-visivel');
  contarControles();
}

function esconderControles() {
  clearTimeout(CTRL.timer);
  document.body.classList.remove('faixa-visivel');
}

/** (Re)começa a contagem para os botões sumirem. Pausado não conta: eles ficam. */
function contarControles() {
  clearTimeout(CTRL.timer);
  if (!CTRL.tocando || !controlesVisiveis()) return;
  CTRL.timer = setTimeout(() => {
    // Arrastando a barra do tempo ou com o menu da tradução aberto: a pessoa ainda está usando.
    if (S.arrastandoBarra || aberto($('#menu-traducao'))) contarControles(); else esconderControles();
  }, CONTROLES_MS);
}

function mudarIconeDoVideo(tocando) {
  CTRL.tocando = tocando;
  const b = $('#btn-play-video');
  b.classList.toggle('tocando', tocando);
  b.setAttribute('aria-label', tocando ? 'Pausar' : 'Tocar');
  b.classList.remove('mudou');
  if (!controlesVisiveis()) return;
  void b.offsetWidth; // recomeça a animação em toques seguidos
  b.classList.add('mudou');
}

/** Toca ou pausa e já muda o ícone: o player demora um pouco a responder. */
function pedirAoPlayer(tocar) {
  mudarIconeDoVideo(tocar);
  clearTimeout(CTRL.pedido);
  CTRL.pedido = setTimeout(() => { CTRL.pedido = 0; controlesAoMudarEstado(true); }, RESPOSTA_PLAYER_MS);
  if (tocar) S.player.tocar(); else S.player.pausar();
}

function tocarBotaoDoVideo() {
  if (!S.player) return;
  pedirAoPlayer(!CTRL.tocando);
  contarControles();
}

/** O player mudou de estado (resposta ao toque, notificação, fim do vídeo...). certo: já esperou, vale o que está agora. */
function controlesAoMudarEstado(certo = false) {
  // Carregando (3) não muda o ícone: o vídeo segue no que já estava pedido.
  const tocando = S.tocandoLogico || (CTRL.tocando && S.player?.estado() === 3);
  if (tocando === CTRL.tocando) { clearTimeout(CTRL.pedido); CTRL.pedido = 0; return; }
  if (CTRL.pedido) return; // ainda não respondeu ao toque
  if (!tocando && !certo) {
    CTRL.pedido = setTimeout(() => { CTRL.pedido = 0; controlesAoMudarEstado(true); }, PARADA_MS);
    return;
  }
  mudarIconeDoVideo(tocando);
  // Em tela cheia, parar sem ser pelos botões (notificação, fim do vídeo) traz os botões: não há outro na tela.
  if (!tocando && document.body.classList.contains('imersivo')) mostrarControles(); else contarControles();
}

/** Vídeo novo: nada na tela. */
function zerarControles() {
  clearTimeout(CTRL.pedido);
  CTRL.pedido = 0;
  esconderControles();
  mudarIconeDoVideo(false);
}

/** A próxima troca é na hora: ao ampliar, as barras não podem aparecer nem de relance. */
function trocarControlesNaHora() {
  document.body.classList.add('controles-na-hora');
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('controles-na-hora')));
}

/**
 * Tela cheia ou deitado, com os botões na tela: a legenda por cima do vídeo fica logo acima da barra do tempo, ou acima do
 * botão de tela cheia quando é larga e bateria nele; e o botão do meio sobe só o que faltar para não cobrir a legenda.
 */
function acomodarControles() {
  const area = $('#area-video');
  let sobe = 0;
  if (document.body.classList.contains('imersivo')) {
    const alt = area.clientHeight;
    const cheia = $('#btn-tela-cheia');
    const legenda = $('#legenda-sobre');
    const altLegenda = legenda.offsetHeight;
    const largLegenda = Math.max(...[...legenda.children].map((l) => l.offsetWidth));
    let fundo = alt - $('#barra-progresso').getBoundingClientRect().top + 2;
    const bate = (area.clientWidth + largLegenda) / 2 + 8 > cheia.offsetLeft
      && alt - fundo - altLegenda < cheia.offsetTop + cheia.offsetHeight + 4 && alt - fundo > cheia.offsetTop - 4;
    if (bate) fundo = alt - cheia.offsetTop + 4;
    area.style.setProperty('--legenda-fundo', `${fundo}px`);
    const raio = $('#btn-play-video').offsetHeight / 2;
    const falta = alt / 2 + raio + 8 - (alt - fundo - altLegenda);
    const espaco = alt / 2 - raio - $('.caixa-titulo').getBoundingClientRect().bottom - 4;
    sobe = Math.max(0, Math.min(falta, espaco));
  }
  area.style.setProperty('--play-sobe', `${sobe}px`);
}

// ============================================================ tela cheia e modo deitado (8.3)

const mqDeitado = window.matchMedia('(orientation: landscape) and (max-height: 600px) and (pointer: coarse)');

function atualizarImersivo() {
  const assistindo = !$('#tela-assistir').hidden;
  const im = assistindo && (!!document.fullscreenElement || mqDeitado.matches);
  const antes = document.body.classList.contains('imersivo');
  if (im !== antes) trocarControlesNaHora();
  document.body.classList.toggle('imersivo', im);
  // Antes do primeiro play o toque no vídeo vai para o YouTube: em tela cheia, as barras precisam estar à mostra.
  if (im && !S.primeiroPlay) mostrarControles();
  // Tocando, a tela cheia começa (e termina) sem nada por cima do vídeo; pausado, os botões ficam como estavam.
  else if (im !== antes && (CTRL.tocando || !S.primeiroPlay)) esconderControles();
  if (im !== antes) {
    fecharMenuTraducao(); // o botão mudou de lugar e o menu muda de itens (P35)
    medirCantoDoVideo();
  }
  if (!im && antes) requestAnimationFrame(ajustarEscala); // a caixa da legenda voltou a aparecer
}

/**
 * P35: diz ao CSS onde fica a imagem do vídeo (--canto-x e --canto-y = faixa preta do lado e embaixo), para o botão
 * de tela cheia ficar no canto dela. Roda quando o quadro muda de tamanho e quando o app informa o formato do vídeo.
 */
function medirCantoDoVideo() {
  const area = $('#area-video');
  const quadro = $('#player-host');
  const sobra = sobraDoVideo(
    { l: area.clientWidth, a: area.clientHeight }, { l: quadro.clientWidth, a: quadro.clientHeight }, S.formatoVideo,
  );
  if (!sobra) return; // tela de assistir escondida: mede quando ela aparecer
  area.style.setProperty('--canto-x', `${sobra.x}px`);
  area.style.setProperty('--canto-y', `${sobra.y}px`);
  acomodarControles();
}

async function alternarTelaCheia() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    // A página inteira vai para tela cheia: vídeo, legendas, ajustes e avisos continuam visíveis.
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    try { await screen.orientation.lock('landscape'); } catch { /* nada */ }
  } catch {
    toast('Tela cheia não disponível neste navegador.');
  }
}

// ============================================================ painel de ajustes

function mostrarValor(chave) {
  const el = document.querySelector(`[data-mostra="${chave}"]`);
  if (el && chave === 'fonteL1') {
    const f = fonteAtual();
    const padrao = AJUSTES_PADRAO.fonteL1;
    el.textContent = f === padrao ? `${f} px (padrão)` : `${f} px (padrão: ${padrao} px)`;
  }
}

function sincronizarPainel() {
  for (const el of $$('[data-ajuste]')) {
    const k = el.dataset.ajuste;
    const v = S.ajustes[k];
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = String(v);
    mostrarValor(k);
  }
  montarQualidade();
  montarVelocidades();
  montarFolgas();
  const reg = S.registro;
  $('#grupo-sincronia').hidden = !reg;
  montarLegendaAjustes();
  $('#grupo-pontuacao').hidden = !pontuacaoSuportada();
  renderPacotes();
  voz.renderAjustes();
  if (reg) {
    for (const bloco of $$('.ajuste-sinc')) {
      const alvo = bloco.dataset.alvo;
      const v = reg[alvo] || 0;
      bloco.querySelector('.valor-sinc').textContent = `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatarNumero(Math.abs(v), 1)} s`;
      // A tradução automática anda junto com a legenda estudada: não tem ajuste próprio.
      if (alvo === 'ajusteTraducao') bloco.hidden = !reg.traducao;
    }
  }
}

/** Faixa da legenda que está na tela: { languageCode, kind } ou null. */
function faixaAtualDoVideo() {
  const e = S.registro?.estudo;
  if (!e || e.origem !== 'youtube' || !e.idioma) return null;
  // Vídeos salvos antes desta versão não guardavam "automatica": o nome do arquivo diz.
  const auto = e.automatica ?? /\(auto-generated\)/.test(e.arquivo || '');
  return { languageCode: e.idioma, kind: auto ? 'asr' : '' };
}

/**
 * Ajustes → "Idioma do vídeo": a lista das legendas que o YouTube tem para o vídeo aberto,
 * com a que está na tela já marcada. Trocar na lista baixa a outra legenda na hora.
 */
function montarLegendaAjustes() {
  const sel = $('#sel-legenda-ajustes');
  const rotulo = $('#ajuste-legenda-video');
  const dica = $('#dica-legenda-ajustes');
  const reg = S.registro;
  const p = S.player;
  const disponivel = !!(reg && p?.faixasLegenda);
  rotulo.hidden = !disponivel;
  dica.hidden = true;
  if (!disponivel) return;
  const atual = faixaAtualDoVideo();
  const faixas = juntarFaixas(p).faixas;
  if (atual && !faixas.some((f) => mesmaFaixa(f, atual))) faixas.unshift(atual);
  S.faixasAjustes = faixas;
  sel.textContent = '';
  if (!atual) {
    const o = document.createElement('option');
    o.value = '';
    o.textContent = t('Escolha a legenda');
    sel.appendChild(o);
  }
  faixas.forEach((f, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = nomeFaixa(f);
    sel.appendChild(o);
  });
  sel.value = atual ? String(faixas.findIndex((f) => mesmaFaixa(f, atual))) : '';
  sel.disabled = S.yt.estado === 'pegando';
  if (faixas.length <= 1) {
    dica.textContent = t(faixas.length ? 'O YouTube só tem esta legenda para este vídeo.' : 'O YouTube ainda não mostrou as legendas deste vídeo.');
    dica.hidden = false;
  }
}

function aoTrocarLegendaAjustes(ev) {
  const faixa = (S.faixasAjustes || [])[Number(ev.target.value)];
  const atual = faixaAtualDoVideo();
  if (!faixa || (atual && mesmaFaixa(faixa, atual))) return;
  fecharPaineis();
  trocarFaixaDireto(faixa);
}

/** Troca a legenda do vídeo aberto por outra faixa, sem a janela de escolha. */
function trocarFaixaDireto(faixa) {
  const p = S.player;
  if (!p || !S.registro) return;
  clearTimeout(S.yt.timer);
  S.yt.geracao++;
  p.manterLegendas?.(true);
  S.yt.trocando = true;
  S.yt.tentativas = 0;
  S.yt.faixa = null;
  $('#erro-player').hidden = true;
  diag(`troca pelos Ajustes: ${faixa.languageCode}${faixa.kind === 'asr' ? '/asr' : ''}`);
  S.yt.fase = 'baixando';
  mostrarCarregando();
  pedirFaixa(faixa);
}

function abrirPainel(id) {
  for (const outro of ['#painel-ajustes', '#ajuda']) if (outro !== id) $(outro).hidden = true;
  if (id === '#painel-ajustes') sincronizarPainel();
  mostrarComAnimacao($('#fundo-painel'));
  mostrarComAnimacao($(id));
}

function fecharPaineis() {
  // 0,25 s: o painel desce até sair da tela (css: tr-painel-desce)
  esconderComAnimacao($('#fundo-painel'), 250);
  esconderComAnimacao($('#painel-ajustes'), 250);
  esconderComAnimacao($('#ajuda'), 250);
}

/** Barra do tamanho das letras sendo arrastada: só mostra o tamanho novo (ainda não salva). */
function previaFonte(el) {
  if (fonteAntesDaPrevia === null) fonteAntesDaPrevia = S.ajustes.fonteL1;
  fontePrevia = Number(el.value);
  mostrarValor('fonteL1');
  aplicarAparencia();
  renderLegenda(true);
}

/** Dedo solto da barra: pergunta antes de trocar o tamanho das letras; "Cancelar" volta ao de antes. */
async function confirmarFonte(el) {
  const antes = fonteAntesDaPrevia ?? S.ajustes.fonteL1;
  const novo = Number(el.value);
  fonteAntesDaPrevia = null;
  if (novo === antes) {
    fontePrevia = null;
    mostrarValor('fonteL1');
    aplicarAparencia();
    return;
  }
  const r = await dialogo({
    texto: `Alterar o tamanho das letras da legenda de ${antes}\u00a0px para ${novo}\u00a0px?`,
    ok: 'Alterar',
    cancelar: 'Cancelar',
  });
  fontePrevia = null;
  if (r.ok) {
    S.ajustes.fonteL1 = novo;
    salvar();
  } else {
    S.ajustes.fonteL1 = antes;
  }
  el.value = String(S.ajustes.fonteL1);
  mostrarValor('fonteL1');
  aplicarAparencia();
  renderLegenda(true);
}

/**
 * Botão "Restaurar ajustes padrão" (versão 15): depois de confirmar, todos os ajustes voltam ao padrão de
 * quem acabou de instalar. Não mexe nos vídeos salvos (nem na sincronia de cada vídeo), nos pacotes de
 * pontuação baixados nem na explicação dos gestos já marcada "não mostrar mais".
 */
async function restaurarAjustesPadrao() {
  const r = await dialogo({
    texto: 'Restaurar todos os ajustes ao padrão? Velocidade 1×, letras de 19\u00a0px, sentido de deslizamento '
      + 'normal, tradução para o idioma do celular e mostrada sempre, legenda na tela cheia e falas em lista. Seus vídeos, as '
      + 'legendas salvas e os pacotes de pontuação baixados continuam como estão.',
    ok: 'Restaurar',
    cancelar: 'Cancelar',
  });
  if (!r.ok) return;
  const antes = { ...S.ajustes };
  const novo = { ...AJUSTES_PADRAO, gestosExplicados: antes.gestosExplicados };
  novo.destino = IDIOMA_SISTEMA; // sem escolha manual, a tradução segue o idioma do celular
  Object.assign(S.ajustes, novo);
  fontePrevia = null;
  fonteAntesDaPrevia = null;
  salvar();
  aplicarAparencia();
  atualizarBotaoTraducao();
  atualizarBotaoModoLegenda();
  aplicarVelocidadeSalva();
  const reg = S.registro;
  if (reg) {
    const mudouIdioma = antes.idioma !== S.ajustes.idioma;
    const refazer = mudouIdioma || antes.destino !== S.ajustes.destino || antes.pontuacaoModelo !== S.ajustes.pontuacaoModelo;
    if (refazer) {
      if (mudouIdioma && traducaoAutomaticaAtiva()) reg.traducaoAuto = null;
      cancelarTraducaoAuto();
      reprocessar();
      pontuarAoFundo();
    } else {
      renderLegenda(true);
    }
  }
  mostrarAmbas();
  sincronizarPainel();
  toast('Ajustes restaurados ao padrão.');
}

function aoMudarAjuste(el) {
  const k = el.dataset.ajuste;
  let v;
  if (el.type === 'checkbox') v = el.checked;
  else if (el.type === 'range') v = Number(el.value);
  else v = el.value;
  S.ajustes[k] = v;
  if (k === 'destino') S.ajustes.destinoManual = true;
  salvar();
  mostrarValor(k);
  aplicarAparencia();
  if (k === 'pontuacaoModelo') {
    for (const c of $$('[data-ajuste="pontuacaoModelo"]')) c.checked = !!v;
    if (!v) S.modelo?.ctrl.abort();
    reprocessar();
    pontuarAoFundo();
  } else if (k === 'destino') {
    cancelarTraducaoAuto();
    reprocessar();
    mostrarAmbas();
  } else if (k === 'idioma' && traducaoAutomaticaAtiva()) {
    // Outro idioma de origem: refaz a tradução automática deste vídeo.
    S.registro.traducaoAuto = null;
    cancelarTraducaoAuto();
    reprocessar();
  } else {
    renderLegenda(true);
  }
}

function ajustarSincronia(alvo, d) {
  const reg = S.registro;
  if (!reg) return;
  reg[alvo] = d === 'zerar' ? 0 : Math.round(((reg[alvo] || 0) + Number(d)) * 10) / 10;
  salvarVideo(reg);
  reprocessar();
  sincronizarPainel();
}

// ============================================================ teclado (notebook)

function aoTeclar(ev) {
  if ($('#tela-assistir').hidden || !S.player) return;
  if (!$('#dialogo').hidden || !$('#tela-chave-ia').hidden || !$('#tela-tutorial-ia').hidden || !$('#tela-tutorial-yt').hidden) return;
  if (!$('#tela-comentarios').hidden) { // P18; P22: Esc fecha primeiro a busca
    if (ev.key === 'Escape') { if (campoComentarioAberto()) fecharCampoComentario(); else if (buscaComentariosAberta()) fecharBuscaComentarios(); else fecharComentarios(); }
    return;
  }
  if (ev.key === 'Escape') {
    fecharCartao();
    fecharMenuTraducao();
    fecharPaineis();
    cancelarTelaAB();
    return;
  }
  if (telaABAberta()) return; // escolhendo o trecho: só a lista e o Esc valem
  const alvo = ev.target;
  if (alvo instanceof HTMLElement) {
    const campoTexto = alvo.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(alvo.type);
    if (alvo.isContentEditable || campoTexto || ['TEXTAREA', 'SELECT'].includes(alvo.tagName)) return;
    if (alvo.id === 'barra-progresso') alvo.blur(); // atalhos valem mesmo depois de mexer na barra
  }
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const k = ev.key;
  // Espaço num botão focado ativaria o botão: tira o foco e usa como tocar/pausar.
  if ((k === ' ' || ev.code === 'Space') && alvo instanceof HTMLElement && alvo.tagName === 'BUTTON') alvo.blur();
  let feito = true;
  if (k === ' ' || ev.code === 'Space') alternarPlay();
  else if (k === 'ArrowLeft') navegarAcao('voltar');
  else if (k === 'ArrowRight') navegarAcao('avancar');
  else if (k === 'r' || k === 'R' || k === 'ArrowDown') navegarAcao('repetir');
  else if (k === '[') mudarVelocidadePasso(-1);
  else if (k === ']') mudarVelocidadePasso(1);
  else if (k === 'f' || k === 'F') alternarTelaCheia();
  else if (k === 'l' || k === 'L') alternarLoop();
  else if (k === 'b' || k === 'B') tocarAB();
  else if (k === 't' || k === 'T') ciclarModoTraducao();
  else if (k === 'v' || k === 'V') alternarModoLegenda();
  else feito = false;
  if (feito) ev.preventDefault();
}

// ============================================================ compartilhar do app do YouTube (5.1)

function lerCompartilhamento() {
  const p = new URLSearchParams(location.search);
  const texto = ['title', 'text', 'url'].map((k) => p.get(k) || '').join(' ').trim();
  if (!texto) return;
  const link = lerLink(texto);
  const limpo = new URLSearchParams();
  if (p.get('mock')) limpo.set('mock', p.get('mock'));
  if (p.get('mockErro')) limpo.set('mockErro', p.get('mockErro'));
  const q = limpo.toString();
  history.replaceState(null, '', location.pathname + (q ? `?${q}` : '') + '#biblioteca');
  if (ANDROID && ehShorts(texto)) { abrirShort(texto); return; }
  if (!link) {
    toast(MSG_LINK_INVALIDO);
    return;
  }
  $('#campo-link').value = linkDoVideo(link.videoId, link.inicioSeg);
  if (ANDROID) {
    // App Android: o vídeo abre direto e a legenda vem do YouTube.
    validarFormulario();
    abrirDoFormulario();
    return;
  }
  const msg = $('#msg-link');
  msg.textContent = 'Link recebido. Agora escolha os arquivos de legenda.';
  msg.className = 'msg msg-alerta';
  validarFormulario();
}

// ============================================================ busca no YouTube (app Android, 15.11)

const CHAVE_FILTROS = 'ld.filtrosBusca';
let filtrosBusca = (() => {
  try { return misturarFiltros(JSON.parse(localStorage.getItem(CHAVE_FILTROS) || 'null')); } catch { return misturarFiltros(null); }
})();

function montarFiltros() {
  for (const el of $$('[data-filtro]')) {
    const k = el.dataset.filtro;
    if (el.type === 'checkbox') {
      el.checked = filtrosBusca.legendas;
    } else {
      el.textContent = '';
      for (const [v, nome] of OPCOES_FILTROS[k]) {
        const o = document.createElement('option');
        o.value = String(v);
        o.textContent = nome;
        el.appendChild(o);
      }
      el.value = String(filtrosBusca[k]);
    }
  }
  resumirFiltros();
}

function resumirFiltros() {
  const partes = [];
  for (const k of ['data', 'duracao', 'ordem']) {
    if (filtrosBusca[k]) partes.push(OPCOES_FILTROS[k].find(([v]) => v === filtrosBusca[k])[1]);
  }
  if (filtrosBusca.legendas) partes.push('com legenda (CC)');
  $('#resumo-filtros').textContent = partes.length ? `(${partes.join(', ')})` : '';
}

function aoMudarFiltro(el) {
  const k = el.dataset.filtro;
  filtrosBusca = misturarFiltros({ ...filtrosBusca, [k]: el.type === 'checkbox' ? el.checked : Number(el.value) });
  try { localStorage.setItem(CHAVE_FILTROS, JSON.stringify(filtrosBusca)); } catch { /* nada */ }
  resumirFiltros();
}

/** Abre o YouTube dentro do app Android (tela por cima). Sem endereço: volta ao YouTube onde estava. */
function abrirYoutube(url) {
  if (!window.LDNativo) { if (url) toast('A busca no YouTube só funciona dentro do app Android.'); return; }
  try {
    window.LDNativo.postMessage(JSON.stringify({ acao: 'youtube', url }));
  } catch {
    toast('Não consegui abrir o YouTube.');
  }
}

/** O app Android chama esta função quando um vídeo é tocado no YouTube de dentro do app. */
window.ldAbrirDoYoutube = (url) => {
  trocaDoApp = true; // quem anima é o app (ele espera o aviso "telaPronta")
  if (ehShorts(url)) { mostrarBloqueio('shorts'); return; } // só app antes do 43: o novo não manda Shorts para cá
  const link = lerLink(String(url || ''));
  if (!link) { trocaDoApp = false; return; }
  if (S.registro) fecharVideo();
  limparFormulario();
  $('#campo-link').value = linkDoVideo(link.videoId, link.inicioSeg);
  validarFormulario();
  abrirDoFormulario();
};

/** O app Android chama esta função no botão "Meus vídeos" (em cima do YouTube). */
window.ldMostrarBiblioteca = () => {
  sairDoModoShort(); // P39
  trocaDoApp = true; // quem anima é o app (ele espera o aviso "telaPronta")
  $('#tela-bloqueio').hidden = true;
  if (S.registro) {
    fecharVideo();
    history.replaceState(null, '', location.pathname + location.search + '#biblioteca');
  }
  mostrarBiblioteca();
  renderBiblioteca();
  window.scrollTo(0, 0);
};

/**
 * O app Android chama esta função no "voltar" do celular. Devolve 'ok' se a página fez algo
 * (fechou uma janela ou saiu do vídeo) e 'nao' se não há o que fazer (o app volta ao YouTube).
 */
window.ldVoltar = () => {
  // P39: com os comentários de um Short na tela, as janelas do vídeo longo estão invisíveis por baixo.
  if (!SHORT.ativo && !$('#tela-bloqueio').hidden) { sairDoBloqueio(); return 'ok'; }
  if (!SHORT.ativo && !$('#tela-gestos').hidden) {
    // Na explicação antes do vídeo, voltar sai do vídeo (aberta pelos Ajustes, só fecha a janela).
    const antesDoVideo = S.yt.fase === 'gestos' || !S.primeiroPlay;
    S.fimExplicacao?.(false);
    if (antesDoVideo && !$('#tela-assistir').hidden) voltarParaBiblioteca();
    return 'ok';
  }
  if (!$('#dialogo').hidden) { $('#dialogo-cancelar').click(); return 'ok'; }
  if (!$('#tela-tutorial-ia').hidden) { fecharTutorialIA(); return 'ok'; }
  if (!$('#tela-tutorial-yt').hidden) { fecharTutorialYT(); return 'ok'; }
  if (!$('#tela-chave-ia').hidden) { fecharJanelaChave(); return 'ok'; }
  if (!$('#tela-tempo').hidden) { fecharTempoAssistido(); return 'ok'; }
  if (!$('#tela-comentarios').hidden) { // P26: primeiro o campo de escrever, depois a busca, depois a janela
    if (campoComentarioAberto()) fecharCampoComentario(); else if (buscaComentariosAberta()) fecharBuscaComentarios(); else fecharComentarios();
    return 'ok';
  }
  if (SHORT.ativo) return SHORT.saindo ? 'ok' : 'nao'; // P39: a folha já está descendo ('nao' = o app fecha)
  if (!$('#tela-carregando').hidden) { cancelarCarregando(); return 'ok'; }
  if (!$('#tela-idioma').hidden) { $('#idioma-cancelar').click(); return 'ok'; }
  if (aberto($('#painel-ajustes')) || aberto($('#ajuda'))) { fecharPaineis(); return 'ok'; }
  if (!$('#cartao-palavra').hidden) { fecharCartao(); return 'ok'; }
  if (aberto($('#menu-traducao'))) { fecharMenuTraducao(); return 'ok'; }
  if (telaABAberta()) { cancelarTelaAB(); return 'ok'; }
  if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return 'ok'; }
  if (!$('#tela-assistir').hidden) { voltarParaBiblioteca(); return 'ok'; }
  return 'nao';
};

function ligarBusca() {
  const atualizado = ANDROID && APK >= 3;
  $('#busca-ativa').hidden = !atualizado;
  $('#busca-atualizar').hidden = atualizado;
  montarFiltros();
  for (const el of $$('[data-filtro]')) el.addEventListener('change', () => aoMudarFiltro(el));
  $('#form-busca').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const termo = $('#campo-busca').value.trim();
    if (!termo) { $('#campo-busca').focus(); return; }
    $('#campo-busca').blur(); // fecha o teclado
    abrirYoutube(urlBusca(termo, filtrosBusca));
  });
  $('#btn-youtube-inicio').addEventListener('click', () => abrirYoutube(urlBusca('')));
}

// ============================================================ Tradutor com IA: chave do Gemini (P06)
// Um só cartão (.cartao-ia) na janela de idiomas e nos Ajustes; uma só janela da chave e um só tutorial.
// Selo "Pronto" = chave salva e aceita pelo Google no último teste; senão "Indisponível".
// P48: a mesma janela serve à chave do YouTube (cartão .cartao-youtube, só nos Ajustes), com tutorial próprio.

const CHAVES = {
  ia: {
    carregar: carregarChaveIA, salvar: salvarChaveIA, apagar: apagarChaveIA, testar: testarChaveGemini, tutorial: abrirTutorialIA,
    titulo: 'Chave do Tradutor com IA', campo: 'Chave do Gemini',
    explica: 'Cole aqui a chave grátis que você criou no Google AI Studio. Ela fica guardada só neste celular.',
    apagarTexto: 'Apagar a chave do Tradutor com IA deste celular? O recurso fica indisponível até você inserir uma chave de novo.',
    pronto: 'Chave salva e funcionando. Toque numa palavra da legenda para ver todos os sentidos, cada um com um exemplo.',
    falta: 'Mostra todos os sentidos da palavra tocada, cada um com um exemplo. Precisa de uma chave grátis do Google (feita uma vez só).',
  },
  youtube: {
    carregar: carregarChaveYoutube, testar: testarChaveYoutube, tutorial: abrirTutorialYT,
    // P49: chave testada ou apagada: a leitura volta a olhar para ela
    salvar: (chave, ok) => { if (ok) chaveFora = null; return salvarChaveYoutube(chave, ok); },
    apagar: () => { chaveFora = null; apagarChaveYoutube(); },
    titulo: 'Chave do YouTube', campo: 'Chave do YouTube',
    explica: 'Cole aqui a chave grátis que você criou no Google Cloud. Ela fica guardada só neste celular.',
    apagarTexto: 'Apagar a chave do YouTube deste celular?',
    pronto: 'Ligada: a pesquisa nos comentários lê o vídeo inteiro por esta chave. Se a cota grátis do dia acabar, a pesquisa fica no que já foi lido até a madrugada.',
    falta: 'A pesquisa nos comentários lê o vídeo inteiro por esta chave. Precisa de uma chave grátis do Google, diferente da do Tradutor com IA.',
  },
};
let chaveAberta = CHAVES.ia; // a chave que a janela está mostrando
let testandoChave = null; // AbortController do teste em andamento

const chaveDoCartao = (cartao) => (cartao.classList.contains('cartao-youtube') ? CHAVES.youtube : CHAVES.ia);

function atualizarCartoesIA() {
  for (const cartao of $$('.cartao-ia')) {
    const qual = chaveDoCartao(cartao);
    const c = qual.carregar();
    const pronto = !!(c && c.ok);
    cartao.dataset.estado = pronto ? 'pronto' : 'indisponivel';
    cartao.querySelector('.pm-estado').textContent = pronto ? 'Pronto' : 'Indisponível';
    cartao.querySelector('.pm-texto').textContent = pronto ? qual.pronto : qual.falta;
    const inserir = cartao.querySelector('.ia-inserir');
    inserir.textContent = c ? 'Trocar chave' : 'Inserir chave';
    inserir.classList.toggle('principal', !c);
  }
}

function mostrarResultadoChave(texto, tipo = '') {
  const el = $('#chave-ia-resultado');
  el.textContent = texto;
  if (tipo === 'testando') {
    // Círculo girando enquanto o teste não termina (pedido do Heric no teste da v0.27).
    const roda = document.createElement('span');
    roda.className = 'roda roda-mini';
    roda.setAttribute('aria-hidden', 'true');
    el.prepend(roda);
  }
  el.className = tipo ? 'chave-ia-resultado ' + tipo : 'chave-ia-resultado';
  el.hidden = !texto;
}

const BOTOES_CHAVE = ['#chave-ia-campo', '#chave-ia-colar', '#chave-ia-salvar', '#chave-ia-apagar', '#chave-ia-testar'];

function travarJanelaChave(sim) {
  for (const id of BOTOES_CHAVE) $(id).disabled = sim;
}

// ---- Colar: no app (versão 28+) quem lê a área de transferência é o Android, porque o WebView recusa o
// navigator.clipboard.readText (falha 1 do teste da v0.27). No navegador, segue o navigator.clipboard.
let esperaColado = null;
window.ldColado = (texto) => {
  const fim = esperaColado;
  esperaColado = null;
  fim?.(String(texto ?? ''));
};

function colarPeloApp() {
  return ANDROID && APK >= 28 && !!window.LDNativo;
}

function podeColar() {
  return colarPeloApp() || !!navigator.clipboard?.readText;
}

function lerAreaTransferencia() {
  if (!colarPeloApp()) return navigator.clipboard.readText();
  return new Promise((ok, falha) => {
    const fim = (texto) => { clearTimeout(timer); ok(texto); };
    const timer = setTimeout(() => {
      if (esperaColado === fim) esperaColado = null;
      falha(new Error('o app não respondeu'));
    }, 3000);
    esperaColado = fim;
    if (!mandarAoApp({ acao: 'colar' })) { esperaColado = null; clearTimeout(timer); falha(new Error('sem ponte')); }
  });
}

/**
 * 'pronta' = o campo tem a chave salva e ela passou no último teste: botões "Apagar chave", "Testar chave
 * novamente" e "Fechar" (principal). 'editar' = falta salvar e testar: "Cancelar" e "Salvar e testar".
 */
function modoJanelaChave() {
  const c = chaveAberta.carregar();
  return c?.ok && limparChave($('#chave-ia-campo').value) === c.chave ? 'pronta' : 'editar';
}

function atualizarBotoesChave() {
  const c = chaveAberta.carregar();
  const pronta = modoJanelaChave() === 'pronta';
  $('#chave-ia-salvar').hidden = pronta;
  $('#chave-ia-cancelar').hidden = pronta;
  $('#chave-ia-testar').hidden = !pronta;
  $('#chave-ia-fechar').hidden = !pronta;
  $('#chave-ia-apagar').hidden = !c;
  $('#chave-ia-colar').textContent = pronta ? 'Colar outra chave' : 'Colar';
  $('#chave-ia-colar').hidden = !podeColar();
}

function abrirJanelaChave(qual = CHAVES.ia) {
  chaveAberta = qual;
  const c = qual.carregar();
  const campo = $('#chave-ia-campo');
  $('#chave-ia-titulo').textContent = qual.titulo;
  $('#chave-ia-explica').textContent = qual.explica;
  campo.setAttribute('aria-label', qual.campo);
  campo.value = c?.chave || '';
  campo.type = 'password';
  $('#chave-ia-ver').textContent = 'Mostrar';
  $('#chave-ia-ver').setAttribute('aria-pressed', 'false');
  travarJanelaChave(false);
  atualizarBotoesChave();
  mostrarResultadoChave(c?.ok ? '✓ Chave salva e funcionando.' : '', c?.ok ? 'ok' : '');
  $('#tela-chave-ia').hidden = false;
  if (!c) campo.focus();
}

function fecharJanelaChave() {
  testandoChave?.abort();
  testandoChave = null;
  $('#chave-ia-campo').value = ''; // a chave não fica no campo com a janela fechada
  $('#tela-chave-ia').hidden = true;
  buscaComentariosAposChave(); // P23: chave configurada pela busca → busca de novo, agora com a IA
}

async function colarChave() {
  try {
    const texto = limparChave(await lerAreaTransferencia());
    if (!texto) {
      mostrarResultadoChave('A área de transferência está vazia. Copie a chave no site do Google e tente de novo.', 'erro');
      return;
    }
    $('#chave-ia-campo').value = texto;
    atualizarBotoesChave();
    mostrarResultadoChave(modoJanelaChave() === 'pronta' ? '✓ Esta é a chave que já está salva e funcionando.' : '',
      modoJanelaChave() === 'pronta' ? 'ok' : '');
    if (modoJanelaChave() === 'editar') $('#chave-ia-salvar').focus();
  } catch {
    $('#chave-ia-colar').hidden = true;
    mostrarResultadoChave('Não consegui colar. Toque e segure no campo e escolha “Colar”.', 'erro');
    $('#chave-ia-campo').focus();
  }
}

/** Roda o teste da chave com o círculo girando e a janela travada. null = janela fechada no meio. */
async function rodarTesteChave(chave) {
  if (testandoChave) return null;
  const ctl = new AbortController();
  testandoChave = ctl;
  travarJanelaChave(true);
  mostrarResultadoChave('Testando a chave…', 'testando');
  let r = null;
  try {
    r = await chaveAberta.testar(chave, ctl.signal);
  } catch {
    r = null; // janela fechada durante o teste
  } finally {
    if (testandoChave === ctl) { testandoChave = null; travarJanelaChave(false); }
  }
  return !r || ctl.signal.aborted ? null : r;
}

async function salvarETestarChave() {
  if (testandoChave || modoJanelaChave() === 'pronta') return;
  const chave = limparChave($('#chave-ia-campo').value);
  $('#chave-ia-campo').value = chave;
  if (!chave) { mostrarResultadoChave('Cole a chave antes de salvar.', 'erro'); return; }
  const r = await rodarTesteChave(chave);
  if (!r) return;
  if (r.ok) {
    if (!chaveAberta.salvar(chave, true)) {
      mostrarResultadoChave('A chave funciona, mas não consegui guardá-la neste celular.', 'erro');
      return;
    }
    mostrarResultadoChave(r.cota ? '✓ ' + r.texto : '✓ Chave funcionando. Pronto!', 'ok');
  } else {
    // Chave errada: a nova não é guardada (a anterior, se havia, continua como estava).
    // Sem internet ou Google fora do ar: não dá para saber se a chave está certa; nada muda.
    mostrarResultadoChave(r.texto, 'erro');
  }
  atualizarCartoesIA();
  atualizarBotoesChave();
  if (r.ok) $('#chave-ia-fechar').focus();
}

/** "Testar chave novamente": testa a chave salva. Recusada pelo Google = volta a pedir "Salvar e testar". */
async function testarChaveDeNovo() {
  const c = chaveAberta.carregar();
  if (!c || testandoChave) return;
  const r = await rodarTesteChave(c.chave);
  if (!r) return;
  if (r.ok) {
    chaveAberta.salvar(c.chave, true);
    mostrarResultadoChave(r.cota ? '✓ ' + r.texto : '✓ Chave funcionando.', 'ok');
  } else {
    if (['chave', 'desligada', 'limite'].includes(r.motivo)) chaveAberta.salvar(c.chave, false); // o selo vira "Indisponível"
    mostrarResultadoChave(r.texto, 'erro');
  }
  atualizarCartoesIA();
  atualizarBotoesChave();
}

async function apagarChaveDaJanela() {
  const r = await dialogo({
    texto: chaveAberta.apagarTexto,
    ok: 'Apagar',
    cancelar: 'Cancelar',
  });
  if (!r.ok) return;
  chaveAberta.apagar();
  atualizarCartoesIA();
  fecharJanelaChave();
  toast('Chave apagada.');
}

function abrirTutorialIA() {
  $('#tela-tutorial-ia').hidden = false;
  $('#tela-tutorial-ia .caixa-tutorial-ia').scrollTop = 0;
  $('#tutorial-ia-abrir').focus();
}

function fecharTutorialIA() {
  $('#tela-tutorial-ia').hidden = true;
}

function abrirTutorialYT() {
  $('#tela-tutorial-yt').hidden = false;
  $('#tela-tutorial-yt .caixa-tutorial-ia').scrollTop = 0;
  $('#tutorial-yt-abrir').focus({ preventScroll: true });
}

function fecharTutorialYT() {
  $('#tela-tutorial-yt').hidden = true;
}

function ligarChaveIA() {
  for (const cartao of $$('.cartao-ia')) {
    cartao.querySelector('.ia-inserir').addEventListener('click', () => abrirJanelaChave(chaveDoCartao(cartao)));
    cartao.querySelector('.ia-como').addEventListener('click', () => chaveDoCartao(cartao).tutorial());
  }
  $('#chave-ia-ver').addEventListener('click', () => {
    const campo = $('#chave-ia-campo');
    const mostrar = campo.type === 'password';
    campo.type = mostrar ? 'text' : 'password';
    $('#chave-ia-ver').textContent = mostrar ? 'Ocultar' : 'Mostrar';
    $('#chave-ia-ver').setAttribute('aria-pressed', String(mostrar));
  });
  $('#chave-ia-colar').addEventListener('click', colarChave);
  $('#chave-ia-salvar').addEventListener('click', salvarETestarChave);
  $('#chave-ia-apagar').addEventListener('click', apagarChaveDaJanela);
  $('#chave-ia-cancelar').addEventListener('click', fecharJanelaChave);
  $('#chave-ia-fechar').addEventListener('click', fecharJanelaChave);
  $('#chave-ia-testar').addEventListener('click', testarChaveDeNovo);
  $('#chave-ia-campo').addEventListener('input', () => {
    const antes = !$('#chave-ia-salvar').hidden;
    atualizarBotoesChave();
    if (antes === $('#chave-ia-salvar').hidden) mostrarResultadoChave(''); // trocou de modo: o resultado antigo sai
  });
  $('#chave-ia-como').addEventListener('click', () => chaveAberta.tutorial());
  $('#chave-ia-campo').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') salvarETestarChave(); });
  $('#tela-chave-ia').addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fecharJanelaChave(); });
  $('#tutorial-ia-fechar').addEventListener('click', fecharTutorialIA);
  $('#tutorial-ia-inserir').addEventListener('click', () => { fecharTutorialIA(); abrirJanelaChave(); });
  $('#tela-tutorial-ia').addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fecharTutorialIA(); });
  $('#tutorial-yt-fechar').addEventListener('click', fecharTutorialYT);
  $('#tutorial-yt-inserir').addEventListener('click', () => { fecharTutorialYT(); abrirJanelaChave(CHAVES.youtube); });
  $('#tela-tutorial-yt').addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fecharTutorialYT(); });
  atualizarCartoesIA();
}

// ============================================================ ligar tudo

function ligarEventos() {
  ligarBusca();
  ligarChaveIA(); // P06
  // biblioteca
  $('#campo-link').addEventListener('input', validarFormulario);
  $('#btn-colar').addEventListener('click', colar);
  $('#arq-estudo').addEventListener('change', (ev) => { receberArquivos(ev.target.files, 'estudo'); ev.target.value = ''; });
  $('#arq-traducao').addEventListener('change', (ev) => { receberArquivos(ev.target.files, 'traducao'); ev.target.value = ''; });
  $('#arq-dupla').addEventListener('change', (ev) => { receberDupla(ev.target.files); ev.target.value = ''; });
  $('#btn-abrir').addEventListener('click', abrirDoFormulario);
  const zona = $('#zona-arquivos');
  zona.addEventListener('dragover', (ev) => { ev.preventDefault(); zona.classList.add('arrastando'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('arrastando'));
  zona.addEventListener('drop', (ev) => {
    ev.preventDefault();
    zona.classList.remove('arrastando');
    receberArquivos(ev.dataTransfer?.files, null);
  });
  $('#btn-exportar').addEventListener('click', exportar);
  $('#btn-tempo-assistido').addEventListener('click', abrirTempoAssistido); // P08
  $('#tempo-fechar').addEventListener('click', fecharTempoAssistido);
  $('#tela-tempo').addEventListener('click', (ev) => { if (ev.target === ev.currentTarget) fecharTempoAssistido(); });
  $('#tela-tempo').addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fecharTempoAssistido(); });
  $('#btn-importar').addEventListener('click', importar);
  $('#arq-importar').addEventListener('change', (ev) => { aoEscolherBackup(ev.target.files?.[0]); ev.target.value = ''; });
  $('#btn-ajuda').addEventListener('click', () => abrirPainel('#ajuda'));
  $('#btn-fechar-ajuda').addEventListener('click', fecharPaineis);
  document.addEventListener('click', (ev) => {
    if (!ev.target.closest?.('.menu-item')) fecharMenusItens();
    if (!ev.target.closest?.('#menu-traducao, #btn-traducao')) fecharMenuTraducao();
  });
  document.addEventListener('pointerdown', (ev) => {
    const c = $('#cartao-palavra');
    toqueFechouCartao = !c.hidden && !ev.target.closest?.('#cartao-palavra') && !ev.target.closest?.('.palavra');
    if (toqueFechouCartao) fecharCartao();
  });

  // assistir
  $('#btn-voltar').addEventListener('click', voltarParaBiblioteca);
  $('#btn-tocar-grande').addEventListener('click', tocarPrimeiraVez);
  $('#btn-play').addEventListener('click', alternarPlay);
  $('#btn-ab').addEventListener('click', tocarAB);
  $('#ab-cancelar').addEventListener('click', () => cancelarTelaAB());
  $('#bloqueio-voltar').addEventListener('click', sairDoBloqueio);
  $('#ab-refazer').addEventListener('click', refazerA);
  $('#ab-lista').addEventListener('click', (ev) => {
    const bt = ev.target.closest?.('.ab-fala');
    if (bt) escolherPontoAB(Number(bt.dataset.i));
  });
  window.addEventListener('popstate', () => { if (telaABAberta()) cancelarTelaAB(true); });
  $('#btn-traducao').addEventListener('click', (ev) => { ev.stopPropagation(); abrirMenuTraducao(); });
  $('#btn-modo-legenda').addEventListener('click', alternarModoLegenda);
  // P18: comentários do vídeo
  $('#btn-comentarios').addEventListener('click', abrirComentarios);
  $('#comentarios-fechar').addEventListener('click', () => fecharComentarios());
  $('#tela-comentarios').addEventListener('click', (ev) => {
    if (ev.target !== ev.currentTarget) return;
    if (campoComentarioAberto()) fecharCampoComentario(); else fecharComentarios();
  });
  // P26: escrever ali mesmo (comentário novo pelo rodapé, resposta pelo balão)
  $('#comentarios-escrever').addEventListener('click', () => abrirCampoComentario('novo'));
  $('#comentarios-escuro').addEventListener('click', () => fecharCampoComentario());
  $('#comentarios-texto').addEventListener('input', () => { ajustarAlturaCampo(); desenharEnvio(); });
  $('#comentarios-campo').addEventListener('submit', (ev) => { ev.preventDefault(); enviarComentario(); });
  $('#comentarios-rolagem').addEventListener('scroll', () => {
    conferirFimComentarios();
    porAntesDoLote();
    maisResultadosComentarios();
  }, { passive: true });
  $('#comentarios-tentar').addEventListener('click', tentarComentariosDeNovo);
  // P22: abas e lupa
  for (const b of document.querySelectorAll('.comentarios-aba')) b.addEventListener('click', () => tocarAbaComentarios(b.dataset.aba));
  $('#comentarios-lupa').addEventListener('click', abrirBuscaComentarios);
  $('#comentarios-busca-voltar').addEventListener('click', fecharBuscaComentarios);
  // P23: busca ao tocar em pesquisar no teclado; apagar tudo volta ao começo
  $('#comentarios-busca').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const campo = $('#comentarios-busca-campo');
    campo.blur(); // fecha o teclado para os resultados aparecerem
    rodarBuscaComentarios(campo.value.trim());
  });
  $('#comentarios-busca-campo').addEventListener('input', (ev) => {
    if (!ev.target.value.trim() && COM.busca.texto) rodarBuscaComentarios('');
  });
  $('#comentarios-busca-aviso-botao').addEventListener('click', (ev) => acaoAvisoBusca(ev.currentTarget.dataset.acao));
  $('#comentarios-busca-parar').addEventListener('click', pararLeituraComentarios);
  $('#comentarios-resultados').addEventListener('click', (ev) => {
    const li = ev.target.closest?.('.comentario-resultado');
    if (li) irParaComentario(Number(li.dataset.i));
  });
  $('#comentarios-resultados').addEventListener('keydown', (ev) => {
    const li = ev.target.closest?.('.comentario-resultado');
    if (li && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); irParaComentario(Number(li.dataset.i)); }
  });
  window.addEventListener('resize', () => ajustarEscala());
  for (const op of $$('#menu-traducao [data-modo]')) {
    op.addEventListener('click', (ev) => { ev.stopPropagation(); definirModoTraducao(op.dataset.modo); seloTraducao(op.dataset.modo); });
  }
  $('#op-legenda-tela-cheia').addEventListener('click', (ev) => { ev.stopPropagation(); alternarLegendaTelaCheia(); });
  new ResizeObserver(medirCantoDoVideo).observe($('#player-host')); // P35
  const obsLegenda = new ResizeObserver(acomodarControles); // a legenda por cima do vídeo mudou de tamanho
  for (const l of $('#legenda-sobre').children) obsLegenda.observe(l);
  $('#btn-tela-cheia').addEventListener('click', () => {
    if (CTRL.tocando) { trocarControlesNaHora(); esconderControles(); } // tocando: amplia sem nada na tela
    alternarTelaCheia();
  });
  // Botão do meio do vídeo. Deslizar começando em cima dele muda de fala, como no resto do vídeo, e não conta como toque.
  let deslizouNoBotao = false;
  ligarGestos($('#btn-play-video'), {
    arrastar: (dir) => {
      deslizouNoBotao = true;
      setTimeout(() => { deslizouNoBotao = false; }, 50);
      navegarAcao(direcaoDoArraste(dir));
    },
  });
  $('#btn-play-video').addEventListener('click', () => { if (!deslizouNoBotao) tocarBotaoDoVideo(); });
  $('#btn-liberar').addEventListener('click', liberarToque);
  $('#btn-ajustes').addEventListener('click', () => {
    // Abrir os Ajustes pausa o vídeo na hora (volta a tocar só pelo play).
    // (Não enquanto a legenda carrega: aí o vídeo toca sem som, coberto, para o YouTube entregar a legenda.)
    if (S.player && S.primeiroPlay && !S.yt.preparando && !S.yt.fase && [1, 3].includes(S.player.estado())) S.player.pausar();
    abrirPainel('#painel-ajustes');
  });
  $('#btn-fechar-ajustes').addEventListener('click', fecharPaineis);
  $('#btn-ver-gestos').addEventListener('click', () => { fecharPaineis(); mostrarExplicacaoGestos(); });
  $('#fundo-painel').addEventListener('click', fecharPaineis);
  $('#btn-tentar-traducao').addEventListener('click', () => {
    if (S.yt.estado === 'erro') { escolherLegendaYoutube(); return; }
    cancelarTraducaoAuto();
    iniciarTraducaoAuto();
  });
  $('#sel-legenda-ajustes').addEventListener('change', aoTrocarLegendaAjustes);
  window.addEventListener('message', aoReceberLegenda);
  window.addEventListener('message', aoReceberAnuncio);
  window.addEventListener('message', aoReceberDoGancho);
  window.addEventListener('message', aoReceberVelocidade);
  window.addEventListener('message', aoReceberQualidade);
  // Voz mais clara: relógio exato do vídeo, mandado pelo gancho (v6) de dentro do player
  window.addEventListener('message', (ev) => {
    if (ANDROID && ev.data && ev.data.ldTempo === true && deQuadroDoPlayer(ev)) voz.aoRelogio(ev.data);
  });
  voz.ligarEventos();
  $('#carregando-diag').addEventListener('click', copiarDiagnostico);
  $('#btn-pular').addEventListener('click', pularAnuncio);
  $('#carregando-pular').addEventListener('click', pularAnuncio);
  $('#carregando-voltar').addEventListener('click', cancelarCarregando);
  $('#carregando-tentar').addEventListener('click', () => (S.yt.fase === 'recusado' ? reabrirRecusado() : escolherLegendaYoutube(S.yt.trocando)));
  $('#carregando-sem').addEventListener('click', () => {
    // Sem legenda: assiste mesmo assim, do começo e com som.
    S.yt.estado = 'ocioso';
    atualizarAviso();
    finalizarPreparo(true);
  });
  $('#btn-ir-youtube').addEventListener('click', () => abrirYoutube(''));
  $('#carregando-simples').addEventListener('click', pularPontuacao);
  // Pontuação melhorada: botões do cartão (escolha do idioma) e das linhas dos Ajustes
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('.pm-baixar, .pm-cancelar, .pm-apagar');
    const bloco = b?.closest('[data-pacote]');
    if (!bloco) return;
    const id = bloco.dataset.pacote;
    if (b.classList.contains('pm-baixar')) baixarPacoteUI(id);
    else if (b.classList.contains('pm-cancelar')) S.download?.ctrl?.abort();
    else apagarPacoteUI(id);
  });

  // barra de progresso
  const barra = $('#barra-progresso');
  barra.addEventListener('input', () => {
    S.arrastandoBarra = true;
    const x = Number(barra.value);
    S.player?.irPara(x, false);
    $('#tempo-atual').textContent = formatarTempo(x);
  });
  // Soltou sem mudar de valor: não há 'change'; só libera a barra para as atualizações.
  const soltar = () => { S.velArrastando = false; };
  barra.addEventListener('pointerup', soltar);
  barra.addEventListener('pointercancel', soltar);
  barra.addEventListener('blur', soltar);
  barra.addEventListener('change', () => {
    const x = Number(barra.value);
    S.player?.irPara(x, true);
    S.arrastandoBarra = false;
    barra.blur();
    S.memoriaNav = null;
    S.alvoNav = null;
    renderLegenda(true);
    // O histórico do YouTube fica com o ponto novo (inclusive quando a pessoa volta no vídeo).
    const p = S.player;
    setTimeout(() => { if (S.player === p) avisarHistorico('progresso', true); }, 1500);
  });

  // tela cheia ou deitado: tocar na faixa mantém ela visível por mais 2 s
  for (const sel of ['#faixa', '#barra-botoes', '#barra-topo']) {
    $(sel).addEventListener('pointerdown', () => {
      if (document.body.classList.contains('imersivo')) mostrarControles();
    });
  }

  // cartão da palavra
  $('#cp-fechar').addEventListener('click', fecharCartao);
  $('#cp-copiar-palavra').addEventListener('click', () => copiar(palavraAtual));
  $('#cp-copiar-frase').addEventListener('click', () => copiar(fraseAtual));

  // gestos
  ligarGestos($('#camada-gestos'), {
    arrastar: (dir) => navegarAcao(direcaoDoArraste(dir)),
    toque: () => toqueNoVideo(),
    // Segurar o dedo no vídeo: anda em 2× até soltar (como no app do YouTube). Repetir a fala: tecla R ou ↓.
    segurar: () => acelerarSegurando(),
    soltar: () => soltarAceleracao(),
  });
  ligarLinhaDoCanal(); // P31
  ligarGestos($('#caixa-legenda'), {
    arrastar: (dir) => navegarAcao(direcaoDoArraste(dir)),
    toque: (alvo, ev) => toqueNaCaixa(alvo, ev),
    // P07: segurar a legenda (350 ms) volta ao início da fala atual (com a folga), sem ligar o loop.
    segurar: () => segurarLegenda(),
    soltar: () => soltarLegenda(), // fim da repetição enquanto segura
    tempoSegurar: TEMPO_SEGURAR_LEGENDA,
  });

  // ajustes
  for (const el of $$('[data-ajuste]')) {
    if (el.dataset.ajuste === 'fonteL1') {
      // Tamanho das letras: prévia enquanto arrasta; ao soltar, pergunta antes de salvar (versão 15).
      el.addEventListener('input', () => previaFonte(el));
      el.addEventListener('change', () => confirmarFonte(el));
      continue;
    }
    el.addEventListener(el.type === 'range' ? 'input' : 'change', () => aoMudarAjuste(el));
  }
  $('#btn-restaurar-padrao').addEventListener('click', restaurarAjustesPadrao);
  for (const bloco of $$('.ajuste-sinc')) {
    bloco.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-d]');
      if (b) ajustarSincronia(bloco.dataset.alvo, b.dataset.d);
    });
  }

  // sistema
  document.addEventListener('keydown', aoTeclar);
  window.addEventListener('hashchange', rota);
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) {
      try { screen.orientation.unlock(); } catch { /* nada */ }
    }
    atualizarImersivo();
  });
  mqDeitado.addEventListener?.('change', atualizarImersivo);
  document.addEventListener('visibilitychange', () => aoMudarVisibilidade());
  window.addEventListener('pagehide', () => { salvarPosicao(); gravarTempoAssistido(); });
}

// ============================================================ versão nova da página (P51)
// sw.js baixa a versão nova inteira e a deixa esperando. A troca recarrega a página, então só acontece com o app parado:
// nenhum vídeo aberto, nenhuma janela, nada digitado.

const TROCA_ESPERA_MS = 5000;
const VERSAO_REPETIR_MS = 180000; // a versão nova veio pela metade: pede de novo depois disto
const VERSAO_REPETIR_MAX = 10;

function appParado() {
  // No app, o campo do link fica escondido e guarda o do último vídeo: lá não quer dizer nada.
  return !S.registro && !trocaDoApp && !SHORT.ativo && !$('#tela-biblioteca').hidden && (APP_NOVO || !$('#campo-link').value)
    && !$$('[role="dialog"], [role="alertdialog"]').some((d) => !d.hidden) && !$$('.pm-cancelar').some((b) => !b.hidden); // pacote baixando
}

/** Chama fn assim que o app estiver parado. */
function quandoParado(fn) {
  if (appParado()) fn(); else setTimeout(() => quandoParado(fn), TROCA_ESPERA_MS);
}

async function ligarAtualizacoes() {
  const sw = navigator.serviceWorker;
  let atendida = !!sw.controller; // a página já é atendida por uma versão guardada
  let trocou = false;
  sw.addEventListener('controllerchange', () => {
    if (!atendida) { atendida = true; return; } // a primeira instalação não troca nada
    if (trocou) return;
    trocou = true;
    quandoParado(() => {
      if (window.ldPartida) window.ldAbrirDoYoutube = window.ldPartida.guardar; // vídeo tocado durante a recarga
      location.reload();
    });
  });
  const reg = await sw.register('./sw.js');
  let repetidas = 0;
  const seguir = (novo) => {
    if (!novo) return;
    let chegou = false;
    const ver = () => {
      if (novo.state === 'installed') {
        chegou = true;
        if (reg.active) quandoParado(() => novo.postMessage('trocar'));
      } else if (novo.state === 'redundant' && !chegou && repetidas < VERSAO_REPETIR_MAX) {
        repetidas++;
        setTimeout(() => reg.update().catch(() => {}), VERSAO_REPETIR_MS);
      }
    };
    novo.addEventListener('statechange', ver);
    ver();
  };
  reg.addEventListener('updatefound', () => seguir(reg.installing));
  seguir(reg.waiting);
  seguir(reg.installing);
}

async function iniciar() {
  document.body.classList.toggle('android', ANDROID);
  document.body.classList.toggle('app-novo', APP_NOVO);
  montarListasIdiomas();
  iniciarI18n();
  aplicarAparencia();
  ligarEventos();
  lerCompartilhamento();
  if (location.hash === '#assistir' || !location.hash) {
    history.replaceState(null, '', location.pathname + location.search + '#biblioteca');
  }
  mostrarBiblioteca();
  window.ldPartida?.ligou(); // P51
  try { localStorage.removeItem('ld.pausaYoutube'); } catch { /* nada */ } // P52: trava da leitura antiga
  const pendente = window.ldPartida?.pendente(); // P51: vídeo tocado antes de a página ligar
  if (pendente && !S.registro) window.ldAbrirDoYoutube(pendente);
  atualizarEstadoPacotes(); // sem esperar: só olha o cache do aparelho
  if (downloadNativo()) mandarAoApp({ acao: 'estadoModelos' }); // download do app em andamento ou terminado
  voz.pedirEstado(); // voz mais clara: o que o app já tratou ou está tratando
  await renderBiblioteca();
  if (await estaSoNaMemoria()) $('#aviso-memoria').hidden = false;
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    ligarAtualizacoes().catch(() => {});
  }
  if (MOCK) {
    window.__ld = {
      S,
      tempo: () => S.player?.tempo(),
      estado: () => S.player?.estado(),
      textoDiagnostico,
      atualizarEstadoPacotes,
      PACOTES, // os testes trocam os tamanhos pelos do modelo falso
      comentarios: { COM, iniciar: iniciarComentarios, trocarAba: trocarAbaComentarios }, // P22
    };
  }
}

iniciar();
