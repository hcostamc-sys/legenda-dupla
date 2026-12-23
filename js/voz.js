// voz.js — "Voz mais clara" (app Android, versões 24 e 25; PLANO.md seções 22 e 23).
//
// O app Android trata o áudio do vídeo em segundo plano (ServicoVoz.java): separa a voz do fundo com um modelo
// de IA, limpa a voz separada (ruído e eco; versão 25) e abaixa o fundo só quando ele encobre a fala. Aqui a página:
// - mostra o estado e os botões nos Ajustes e o selo em Meus vídeos;
// - toca o áudio tratado (<audio>) junto com o vídeo, que fica sem som. O relógio do vídeo vem do gancho
//   (dentro do player do YouTube, v6), com o instante exato de cada leitura; o áudio segue esse relógio:
//   diferença pequena corrige mudando a velocidade um pouco, grande pula direto para o ponto;
// - durante anúncio, carregamento ou qualquer falha do áudio tratado, o som original do vídeo volta.
//
// A parte de cima é pura (sem DOM), testada no Node (tests/voz.test.mjs).

export const MARGENS = Object.freeze([
  { db: 8, nome: 'Pouco' },
  { db: 12, nome: 'Médio' },
  { db: 16, nome: 'Muito' },
  { db: 22, nome: 'Máximo' },
]);
export const MARGEM_PADRAO = 12;
/** Limpeza da voz (versão 25): quanto o ruído e o eco podem cair (dB; 0 = desligada). */
export const LIMPEZAS = Object.freeze([
  { db: 0, nome: 'Desligada' },
  { db: 12, nome: 'Suave' },
  { db: 100, nome: 'Máxima' },
]);
export const LIMPEZA_PADRAO = 100;
export const BYTES_MODELO = 316446953;

/** Diferença tolerada entre o áudio e o vídeo (s): abaixo disso não mexe. */
export const ZONA_MORTA = 0.035;
/** Diferença acima da qual o áudio pula direto para o ponto do vídeo (s). */
export const PULO = 0.25;
/** Correção máxima da velocidade do áudio para alcançar o vídeo (fração). */
export const CORRECAO_MAX = 0.05;
/** Relógio do gancho mais velho que isso (ms) não vale: usa o tempo do player. */
export const RELOGIO_VALIDADE = 700;
/** P29: pausa do Android sem o vídeo parar junto (ms): passado isso, o áudio tenta tocar de novo. */
const SISTEMA_MAX_MS = 3000;

/** Agora, no mesmo relógio do gancho (performance.timeOrigin + performance.now(), em ms). */
export function agoraMs() {
  return performance.timeOrigin + performance.now();
}

/**
 * Tempo do vídeo agora, a partir da última leitura do gancho r = { t, at, taxa, pausado, esperando }.
 * Tocando, o vídeo andou (agora − at) × taxa desde a leitura (no máximo 0,5 s de previsão).
 */
export function tempoDoRelogio(r, agora) {
  if (!r || !Number.isFinite(r.t)) return null;
  if (r.pausado || r.esperando) return r.t;
  const passou = Math.max(0, Math.min(0.5, (agora - r.at) / 1000));
  return r.t + passou * (r.taxa > 0 ? r.taxa : 1);
}

/**
 * O que fazer com o áudio tratado agora.
 * tAudio, tVideo: tempos (s); taxa: velocidade do vídeo; deveTocar: o vídeo está andando e o áudio tratado vale;
 * audioPausado, audioBuscando: estado do <audio>.
 * Devolve { pausar, tocar, irPara (s ou null), taxa }.
 */
export function decidirSincronia({ tAudio, tVideo, taxa, deveTocar, audioPausado, audioBuscando }) {
  const v = taxa > 0 ? taxa : 1;
  if (!deveTocar) return { pausar: !audioPausado, tocar: false, irPara: null, taxa: v };
  if (audioBuscando) return { pausar: false, tocar: audioPausado, irPara: null, taxa: v };
  const d = tAudio - tVideo; // > 0: o áudio está adiantado
  if (Math.abs(d) > PULO || (audioPausado && Math.abs(d) > ZONA_MORTA)) {
    return { pausar: false, tocar: audioPausado, irPara: Math.max(0, tVideo), taxa: v };
  }
  let t = v;
  if (Math.abs(d) > ZONA_MORTA) {
    // Corrige em cerca de 1 s: 50 ms atrasado → 5% mais rápido por um instante.
    const c = Math.max(-CORRECAO_MAX, Math.min(CORRECAO_MAX, d));
    t = v * (1 - c);
  }
  return { pausar: false, tocar: audioPausado, irPara: null, taxa: t };
}

/** "cerca de 12 min", "menos de 1 min". */
export function textoMinutos(seg) {
  const s = Number(seg);
  if (!Number.isFinite(s) || s < 0) return '';
  if (s < 60) return 'menos de 1 min';
  const m = Math.round(s / 60);
  if (m < 60) return `cerca de ${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return `cerca de ${h} h${r ? ` ${String(r).padStart(2, '0')}` : ''}`;
}

/**
 * Como mostrar um vídeo: { estado, selo, texto, progresso } a partir do estado do app (v = videos[id]).
 * estado: 'nada' | 'fila' | 'trabalhando' | 'pronto' | 'erro'.
 */
export function descreverVideo(v, geral = {}) {
  if (!v) return { estado: 'nada', selo: '', texto: '', progresso: null };
  const pct = Math.max(0, Math.min(100, Math.floor(100 * (Number(v.progresso) || 0))));
  const resta = Number(v.restante) > 0 ? `, faltam ${textoMinutos(v.restante)}` : '';
  switch (v.estado) {
    case 'pronto':
      return {
        estado: 'pronto',
        selo: 'Voz clara',
        texto: v.mixando ? 'Ajustando o som…'
          : v.limpa ? 'Pronto: a voz fica mais clara, sem ruído e com menos eco, e o fundo só abaixa quando alguém fala.'
            : 'Pronto, mas tratado antes da limpeza de ruído e eco (versão 24). Toque em Tratar de novo para limpar a voz.',
        progresso: null,
      };
    case 'fila': {
      const modelo = geral.modelo?.estado;
      const esperandoModelo = modelo === 'fila' || modelo === 'baixando' || modelo === 'verificando';
      return {
        estado: 'fila',
        selo: 'Na fila',
        texto: esperandoModelo ? 'Esperando o download do modelo de voz.' : 'Na fila: começa quando o vídeo anterior terminar.',
        progresso: null,
      };
    }
    case 'baixando':
      return { estado: 'trabalhando', selo: `Tratando ${pct}%`, texto: `Baixando o áudio do vídeo… ${pct}%`, progresso: pct };
    case 'separando':
      return { estado: 'trabalhando', selo: `Tratando ${pct}%`, texto: `Separando e limpando a voz… ${pct}%${resta}`, progresso: pct };
    case 'mixando':
      return { estado: 'trabalhando', selo: `Tratando ${pct}%`, texto: `Ajustando o volume do fundo… ${pct}%`, progresso: pct };
    case 'erro':
      return { estado: 'erro', selo: '', texto: v.erro || 'Não deu para tratar o áudio.', progresso: null };
    default:
      return { estado: 'nada', selo: '', texto: '', progresso: null };
  }
}

const MB = (b) => Math.round((Number(b) || 0) / 1e6);

const umaCasa = (x) => (Math.round((Number(x) || 0) * 10) / 10).toLocaleString('pt-BR');

/**
 * P09: a nota da qualidade do áudio (estado.analises[id] do app) para mostrar.
 * Devolve { estado: 'nada' | 'analisando' | 'pronta' | 'erro', nota (0–10, inteira, ou null), texto }.
 */
export function descreverAnalise(a, analisando = false) {
  if (analisando) return { estado: 'analisando', nota: null, texto: 'Qualidade do áudio: analisando…' };
  if (!a) return { estado: 'nada', nota: null, texto: '' };
  if (a.semFala) {
    // Régua 2: trecho só com música ou outros sons (abertura, montagem) não ganha nota errada.
    return { estado: 'semFala', nota: null, texto: 'Qualidade do áudio: sem nota, porque quase não há fala no começo do vídeo (só música ou outros sons).' };
  }
  if (a.erro || !Number.isFinite(Number(a.nota))) {
    return { estado: 'erro', nota: null, texto: `Qualidade do áudio: não foi possível analisar. ${a.erro || ''}`.trim() };
  }
  const nota = Math.max(0, Math.min(10, Math.round(Number(a.nota))));
  const partes = `fundo sob a voz ${umaCasa(a.fundo)}, eco ${umaCasa(a.eco)}, ruído de fundo ${umaCasa(a.ruido)}`;
  const tempo = Number(a.ms) > 0 ? `; analisado em ${umaCasa(Number(a.ms) / 1000)} s` : '';
  return { estado: 'pronta', nota, texto: `Qualidade do áudio: ${nota}/10 (${partes}${tempo}).` };
}

/**
 * Régua da nota feita pelo app (ServicoVoz.VERSAO_ANALISE). Nota guardada com régua antiga é pedida de novo uma
 * vez: a régua 2 (APK 28) mede só enquanto há fala; a 3 (APK 29) é menos severa com fundo bem abaixo da voz;
 * a 4 (P15, APK 30) é a da bancada do áudio: aviso de áudio ruim, mais severa com eco forte e fundo alto.
 */
export const VERSAO_ANALISE = 4;

/** A análise guardada já é da régua atual? (erro conta como "não": o app tenta de novo) */
export function analiseAtual(a) {
  return !!a && (a.nota !== undefined || !!a.semFala) && (Number(a.versao) || 1) >= VERSAO_ANALISE;
}

/**
 * P10: nota igual ou abaixo disso = áudio ruim. P15: só então o tratamento é oferecido (a bancada do P14 mostrou que
 * ele ajuda muito quando o fundo encobre a voz, mas piora um pouco a voz de um vídeo que já está bom).
 */
export const NOTA_BAIXA = 5;

/**
 * P15: oferecer "Aprimorar o áudio" (e tratar sozinho) para este vídeo? an = descreverAnalise.
 * Só com nota baixa; sem nota possível (pouca fala no começo ou erro), a pessoa decide (fica oferecido).
 */
export function oferecerAprimorar(an) {
  if (an?.estado === 'pronta') return Number(an.nota) <= NOTA_BAIXA;
  return an?.estado === 'semFala' || an?.estado === 'erro';
}

/** P10: rótulo da nota (0–4 ruim, 5–6 média, 7–10 boa). */
export function rotuloNota(nota) {
  const n = nota === null || nota === undefined || nota === '' ? NaN : Number(nota);
  if (!Number.isFinite(n)) return '';
  return n <= 4 ? 'ruim' : n <= 6 ? 'média' : 'boa';
}

/** P10: linha da nota na janela de idiomas, a partir de descreverAnalise. */
export function textoNotaJanela(an) {
  if (an?.estado === 'pronta') return `Qualidade do áudio: ${an.nota}/10 · ${rotuloNota(an.nota)}`;
  if (an?.estado === 'erro') return 'Qualidade do áudio: não foi possível analisar';
  if (an?.estado === 'semFala') return 'Qualidade do áudio: sem nota (quase não há fala no começo do vídeo)';
  return 'Qualidade do áudio: analisando…';
}

/** P16: itens da nota na janela de idiomas (nome, explicação curta e nota 0–10 de cada medida do app). */
const ITENS_NOTA = [
  { chave: 'fundo', nome: 'Fundo sob a voz', dica: 'música, barulho, outras vozes' },
  { chave: 'eco', nome: 'Eco', dica: 'reverberação do lugar' },
  { chave: 'ruido', nome: 'Ruído de fundo', dica: 'chiado ou som constante' },
];

/**
 * P16: as notas de cada item da análise a (como o app guarda: fundo, eco, ruido de 0 a 10), arredondadas, com o
 * rótulo da cor. Item sem medida fica de fora; análise sem nota (erro, sem fala, nada) = lista vazia.
 */
export function itensNota(a) {
  if (!a || a.semFala || a.erro || !Number.isFinite(Number(a.nota))) return [];
  return ITENS_NOTA.filter((i) => a[i.chave] !== null && a[i.chave] !== undefined && a[i.chave] !== ''
    && Number.isFinite(Number(a[i.chave]))).map((i) => {
    const nota = Math.max(0, Math.min(10, Math.round(Number(a[i.chave]))));
    return { ...i, nota, rotulo: rotuloNota(nota) };
  });
}

/**
 * P19: desenha o bloco "Qualidade do áudio" (caixa .qualidade-audio: .audio-nota + .audio-itens) na janela de idiomas
 * e nos Ajustes. an = descreverAnalise; bruta = a análise guardada pelo app (estado.analises[id]), para os itens.
 * Com nota: rótulo à esquerda, nota grande e selo à direita; abaixo, um item por linha (nome e nota, descrição e barra).
 * Sem nota: o texto do estado (analisando, sem fala, erro), como antes.
 */
export function desenharQualidade(caixa, an, bruta) {
  if (!caixa) return;
  const pronta = an?.estado === 'pronta';
  const analisando = !pronta && an?.estado !== 'erro' && an?.estado !== 'semFala';
  caixa.dataset.nota = pronta ? rotuloNota(an.nota) : '';
  caixa.querySelector('.audio-nota-roda').hidden = !analisando;
  caixa.querySelector('.audio-nota-texto').textContent = pronta ? 'Qualidade do áudio' : textoNotaJanela(an);
  const valor = caixa.querySelector('.audio-nota-valor');
  valor.hidden = !pronta;
  valor.querySelector('b').textContent = pronta ? String(an.nota) : '';
  const rotulo = caixa.querySelector('.audio-nota-rotulo');
  rotulo.hidden = !pronta;
  rotulo.textContent = pronta ? rotuloNota(an.nota) : '';
  const lista = caixa.querySelector('.audio-itens');
  const itens = pronta ? itensNota(bruta) : [];
  lista.hidden = !itens.length;
  lista.replaceChildren(...itens.map((i) => {
    const li = document.createElement('li');
    li.className = 'audio-item';
    li.dataset.item = i.chave;
    li.dataset.nota = i.rotulo;
    const nome = document.createElement('span');
    nome.className = 'audio-item-nome';
    nome.textContent = i.nome;
    const n = document.createElement('span');
    n.className = 'audio-item-nota';
    n.textContent = `${i.nota}/10`;
    const dica = document.createElement('small');
    dica.className = 'audio-item-dica';
    dica.textContent = i.dica;
    const barra = document.createElement('span');
    barra.className = 'audio-item-barra';
    barra.setAttribute('aria-hidden', 'true');
    const cheio = document.createElement('i');
    cheio.style.width = `${i.nota * 10}%`;
    barra.append(cheio);
    li.append(nome, n, dica, barra);
    return li;
  }));
}

/**
 * P10: a caixa "Aprimorar o áudio" vem marcada? A escolha da pessoa (mexeu) vale sempre; nota baixa marca;
 * fora isso (sem nota) segue o ajuste "Tratar sozinho". P15: nota alta não marca (a caixa nem aparece).
 */
export function decidirAprimorar({ nota = null, vozAuto = false, mexeu = false, marcada = false } = {}) {
  if (mexeu) return !!marcada;
  if (nota !== null && Number.isFinite(Number(nota))) return Number(nota) <= NOTA_BAIXA;
  return !!vozAuto;
}

// ---------------------------------------------------------------------------------------------- controle (DOM)

/**
 * ctx: {
 *   disponivel(): o app sabe tratar o áudio (APK 24+ com a ponte);
 *   ajustes(): objeto dos ajustes (vozMargem, vozAuto); salvar(): grava os ajustes;
 *   player(), registro(), salvarRegistro(reg), anuncio(), carregando(): o vídeo está na espera da legenda;
 *   velocidade(): velocidade confirmada do vídeo; mandar(msg): para o app; toast(msg, ms); dialogo(op);
 *   aoPausarSistema(), aoVoltarSistema(): o Android pausou o áudio tratado (ligação, outro app) ou o devolveu (P29);
 *   naTelaDoVideo(); urlArquivo(id, arquivo): endereço do áudio tratado; diag(texto);
 *   podeAnalisar(): o app sabe dar a nota da qualidade do áudio (APK 27+, P09)
 * }
 */
export function criarVoz(ctx) {
  const V = {
    estado: null, // último estado do app (ldVozEstado)
    relogio: null, // { t, at, taxa, pausado, esperando, anuncio, chegou }
    audio: null,
    src: '',
    mutei: false,
    falhaAte: 0, // falha do áudio tratado: som original até este instante (ms)
    ultimoAudio: { t: -1, em: 0 },
    autoPedido: new Set(),
    avisadoPronto: new Set(),
    avisadoErro: new Set(),
    anterior: {}, // estado anterior de cada vídeo (para avisar quando fica pronto)
    mudoEm: 0,
    falhouEm: '', // arquivo que já falhou (para não repetir o aviso)
    analisePedida: new Set(), // P09: vídeos cuja nota já foi pedida ao app nesta sessão
    janela: { aberta: false, mexeu: false }, // P10: cartão "Tratamento do áudio" da janela de idiomas
    noAr: false, // P29: o áudio tratado está tocando a pedido da página (parou sem ela pedir = foi o Android)
    sistema: null, // P29: { em, parou } desde que o Android pausou o áudio (ligação, outro app); null = nada
  };

  function elementoAudio() {
    if (V.audio) return V.audio;
    const a = document.createElement('audio');
    a.id = 'audio-voz';
    a.preload = 'auto';
    a.hidden = true;
    try { a.preservesPitch = true; } catch { /* nada */ }
    a.addEventListener('error', () => {
      if (!V.src) return;
      ctx.diag?.(`voz: o áudio tratado não tocou (${a.error?.code ?? '?'})`);
      // Avisa uma vez por arquivo (a cada 15 s o app tenta de novo, em silêncio).
      const primeira = V.falhouEm !== V.src;
      V.falhouEm = V.src;
      falhar(primeira ? 'Não consegui tocar o áudio tratado. O vídeo continua com o som original.' : '');
    });
    // P29: a WebView cuida do foco de áudio do Android: numa ligação ou com outro app tocando ela pausa o áudio (e, no
    // fim da ligação, toca de novo) por conta própria. Só o evento conta isso à página.
    a.addEventListener('pause', () => conferirSistema(a));
    a.addEventListener('play', () => conferirSistema(a));
    document.body.appendChild(a);
    V.audio = a;
    return a;
  }

  /**
   * P29: o áudio parou ou voltou sem a página pedir? Então foi o Android. Devolve true enquanto a pausa dele vale: até o
   * vídeo parar e tocar de novo (o som voltou ou a pessoa tocou), o laço não manda o áudio tocar.
   */
  function conferirSistema(a, deveTocar = null) {
    if (!V.src || a.ended || a.error) { V.sistema = null; return false; }
    if (V.noAr && a.paused) {
      V.noAr = false;
      V.sistema = { em: performance.now(), parou: false };
      ctx.aoPausarSistema?.();
    } else if (!V.noAr && !a.paused) {
      V.noAr = true;
      V.sistema = null;
      ctx.aoVoltarSistema?.();
    }
    if (V.sistema && deveTocar !== null) {
      if (!deveTocar) V.sistema.parou = true;
      else if (V.sistema.parou || performance.now() - V.sistema.em > SISTEMA_MAX_MS) V.sistema = null;
    }
    return !!V.sistema;
  }

  function pausarAudio(a) {
    V.noAr = false;
    a.pause();
  }

  function tocarAudio(a) {
    const r = a.play();
    V.noAr = !a.paused; // recusado (sem permissão, arquivo com erro): continua pausado
    return r;
  }

  function falhar(msg) {
    V.falhaAte = performance.now() + 15000;
    if (msg) ctx.toast?.(msg, 3500);
  }

  function videoAtual() {
    const reg = ctx.registro();
    return reg && V.estado?.videos ? V.estado.videos[reg.id] || null : null;
  }

  /** O áudio tratado deste vídeo vale agora? (pronto, ligado, sem falha recente) */
  function usar() {
    const reg = ctx.registro();
    const v = videoAtual();
    return !!(ctx.disponivel() && reg && v && v.estado === 'pronto' && v.arquivo && !reg.vozDesligada
      && performance.now() >= V.falhaAte);
  }

  function silenciarYoutube(sim) {
    const p = ctx.player();
    if (!p) return;
    p.silenciar?.(sim);
    V.mutei = sim;
  }

  function soltarAudio() {
    const a = V.audio;
    if (a && V.src) {
      try { pausarAudio(a); } catch { /* nada */ }
      a.removeAttribute('src');
      try { a.load(); } catch { /* nada */ }
    }
    V.sistema = null;
    V.src = '';
  }

  /** Volta ao som original (sem áudio tratado). */
  function desligar() {
    soltarAudio();
    if (V.mutei) {
      if (!ctx.carregando()) silenciarYoutube(false);
      V.mutei = false;
    }
  }

  /** Chamado a cada quadro (laço da tela do vídeo). */
  function tique() {
    const p = ctx.player();
    if (!p || !usar()) {
      if (V.src || V.mutei) desligar();
      // O YouTube guarda "sem som" no aparelho: se o app foi fechado com o áudio tratado tocando, o próximo
      // vídeo começaria mudo. Fora da espera da legenda e do anúncio, o vídeo sem áudio tratado tem som.
      if (p && ctx.disponivel() && !ctx.carregando() && !ctx.anuncio() && p.estaMudo?.()
        && performance.now() - V.mudoEm > 1000) {
        V.mudoEm = performance.now();
        p.silenciar?.(false);
      }
      pedirAuto();
      pedirAnaliseDoAtual();
      return;
    }
    pedirAnaliseDoAtual();
    const reg = ctx.registro();
    const v = videoAtual();
    const a = elementoAudio();
    const url = ctx.urlArquivo(reg.id, v.arquivo);
    if (V.src !== url) {
      V.src = url;
      V.noAr = false;
      V.sistema = null;
      a.src = url;
      V.ultimoAudio = { t: -1, em: performance.now() };
    }
    const anuncio = ctx.anuncio() || !!(V.relogio && V.relogio.anuncio && performance.now() - V.relogio.chegou < RELOGIO_VALIDADE);
    const espera = ctx.carregando();
    // Som do YouTube: sem som enquanto o áudio tratado vale; com som no anúncio.
    if (anuncio) {
      if (V.mutei) silenciarYoutube(false);
    } else if (!espera && (!V.mutei || p.estaMudo?.() === false) && performance.now() - V.mudoEm > 500) {
      V.mudoEm = performance.now(); // no máximo 2 pedidos por segundo
      silenciarYoutube(true);
    }
    // Relógio do vídeo
    const agora = agoraMs();
    const r = V.relogio;
    const fresco = r && performance.now() - r.chegou < RELOGIO_VALIDADE;
    let tVideo, tocando, taxa;
    if (fresco) {
      tVideo = tempoDoRelogio(r, agora);
      tocando = !r.pausado && !r.esperando;
      taxa = r.taxa;
    } else {
      tVideo = p.tempo();
      tocando = p.estado() === 1;
      taxa = ctx.velocidade();
    }
    if (a.readyState < 1) return; // ainda sem os dados do arquivo
    const deveTocar = tocando && !anuncio && !espera;
    if (conferirSistema(a, deveTocar)) return; // P29: o Android pausou (ligação, outro app): não insiste
    const d = decidirSincronia({
      tAudio: a.currentTime, tVideo, taxa, deveTocar, audioPausado: a.paused, audioBuscando: a.seeking,
    });
    if (d.pausar) pausarAudio(a);
    if (d.irPara !== null) {
      try { a.currentTime = d.irPara; } catch { /* nada */ }
      V.ultimoAudio = { t: -1, em: performance.now() };
    }
    if (Math.abs(a.playbackRate - d.taxa) > 1e-4) {
      try { a.playbackRate = d.taxa; } catch { /* nada */ }
    }
    if (d.tocar) tocarAudio(a).catch(() => { /* o próximo quadro tenta de novo */ });
    // Áudio travado (deveria andar e não anda há 2,5 s): volta ao som original por 15 s.
    if (deveTocar && !a.paused && !a.seeking) {
      if (Math.abs(a.currentTime - V.ultimoAudio.t) > 0.001) {
        V.ultimoAudio = { t: a.currentTime, em: performance.now() };
      } else if (performance.now() - V.ultimoAudio.em > 2500) {
        ctx.diag?.('voz: o áudio tratado travou; som original por 15 s');
        falhar('');
        desligar();
      }
    } else {
      V.ultimoAudio = { t: a.currentTime, em: performance.now() };
    }
  }

  /**
   * Tratar sozinho (ajuste vozAuto) o vídeo aberto, uma vez, se o modelo já estiver no celular. P15: no app que dá
   * nota, só vídeo com nota baixa (espera a nota; sem nota possível, não trata sozinho).
   */
  function pedirAuto() {
    const reg = ctx.registro();
    if (!ctx.ajustes().vozAuto || !reg || !reg.estudo || reg.vozAutoNao || !ctx.disponivel() || !V.estado) return;
    if (V.autoPedido.has(reg.id) || videoAtual()) return;
    if (V.estado.modelo?.estado !== 'pronto') return;
    if (ctx.podeAnalisar?.()) {
      const an = analise(reg.id);
      if (an.estado !== 'pronta' || !analiseAtual(V.estado.analises?.[reg.id]) || !oferecerAprimorar(an)) return;
    }
    V.autoPedido.add(reg.id);
    ctx.mandar({ acao: 'vozTratar', id: reg.id, titulo: reg.titulo || '', margem: margem(), limpeza: limpeza() });
  }

  // ------------------------------------------------------------------------------ P09: nota do áudio

  /**
   * Pede ao app a nota da qualidade do áudio do vídeo id (uma vez por sessão; refazer: de novo).
   * O app responde pelo estado (estado.analises[id], estado.analisando). Devolve false se o app não sabe.
   */
  function analisar(id, refazer = false) {
    if (!id || !ctx.podeAnalisar?.()) return false;
    if (!refazer && V.analisePedida.has(id)) return true;
    V.analisePedida.add(id);
    ctx.mandar({ acao: 'vozAnalisar', id, refazer: !!refazer });
    return true;
  }

  /** A nota do vídeo id, como descreverAnalise ({ estado, nota, texto }). */
  function analise(id) {
    const e = V.estado;
    return descreverAnalise(e?.analises?.[id] || null, !!id && e?.analisando === id);
  }

  /** Pede a nota do vídeo aberto, assim que o estado do app chegou. */
  function pedirAnaliseDoAtual() {
    const reg = ctx.registro();
    if (!reg || !V.estado || V.analisePedida.has(reg.id)) return;
    if (analiseAtual(V.estado.analises?.[reg.id])) {
      V.analisePedida.add(reg.id); // já tem nota guardada no app
      return;
    }
    analisar(reg.id);
  }

  // ------------------------------------------------------------------------------ P10: janela de idiomas

  /** A janela de idiomas abriu: mostra o cartão (só no app com a nota, APK 27+) e pede a nota. */
  function abrirJanela() {
    const cartao = $('#cartao-audio');
    if (!cartao) return;
    const reg = ctx.registro();
    const J = V.janela;
    J.aberta = !!(reg && ctx.disponivel() && ctx.podeAnalisar?.());
    J.mexeu = false;
    cartao.hidden = !J.aberta;
    if (!J.aberta) return;
    if (!V.estado) pedirEstado();
    if (!analiseAtual(V.estado?.analises?.[reg.id])) analisar(reg.id);
    renderJanela();
  }

  function renderJanela() {
    const cartao = $('#cartao-audio');
    const reg = ctx.registro();
    if (!cartao || !V.janela.aberta || !reg) return;
    const e = V.estado;
    const an = analise(reg.id);
    // P19: nota e itens desenhados pela mesma função dos Ajustes
    desenharQualidade(cartao.querySelector('.qualidade-audio'), an, e?.analises?.[reg.id]);
    cartao.dataset.nota = an.estado === 'pronta' ? rotuloNota(an.nota) : '';
    const analisando = an.estado !== 'pronta' && an.estado !== 'erro' && an.estado !== 'semFala';
    const est = cartao.querySelector('.pm-estado');
    const txt = cartao.querySelector('.pm-texto');
    const barra = cartao.querySelector('.pm-barra');
    const baixar = cartao.querySelector('.audio-baixar');
    const cancelar = cartao.querySelector('.audio-cancelar');
    const linha = cartao.querySelector('.audio-aprimorar-linha');
    const cx = $('#audio-aprimorar');
    const v = videoAtual();
    const d = descreverVideo(v, e || {});
    const m = e?.modelo || {};
    const baixandoM = m.estado === 'baixando' || m.estado === 'fila' || m.estado === 'verificando';
    const modeloPronto = m.estado === 'pronto';
    const jaTem = (d.estado === 'pronto' && (v?.limpa || v?.mixando)) || d.estado === 'fila' || d.estado === 'trabalhando';
    // P15: o tratamento só é oferecido com nota baixa (ou sem nota possível)
    const oferecer = oferecerAprimorar(an);
    let pct = null;
    if (jaTem) {
      // Este vídeo já foi (ou está sendo) tratado: nada a escolher aqui.
      cartao.dataset.estado = d.estado === 'pronto' ? 'pronto' : 'trabalhando';
      est.textContent = d.estado === 'pronto' ? (reg.vozDesligada ? 'Desligado' : 'Ligado') : d.estado === 'fila' ? 'Na fila' : `${d.progresso}%`;
      txt.textContent = d.estado === 'pronto'
        ? (reg.vozDesligada ? 'Este vídeo já tem o áudio tratado, mas está desligado (⚙ Ajustes → Tratamento do áudio).' : 'Este vídeo já tem o áudio tratado.')
        : d.texto;
      pct = d.progresso;
    } else if (!oferecer) {
      cartao.dataset.estado = 'nada';
      est.textContent = '';
      txt.textContent = analisando ? 'Analisando o áudio. O tratamento só é oferecido se a nota for 5 ou menos.'
        : 'O áudio já está bom: o tratamento só é oferecido quando a nota é 5 ou menos (fundo ou eco atrapalhando a voz).';
    } else if (modeloPronto) {
      cartao.dataset.estado = 'pronto';
      est.textContent = '';
      txt.textContent = 'Separa a voz do fundo e limpa ruído e eco no próprio celular. Leva mais ou menos o tempo do vídeo; o som muda sozinho quando ficar pronto.';
    } else if (baixandoM) {
      cartao.dataset.estado = 'trabalhando';
      pct = m.total ? Math.floor((100 * (m.feitos || 0)) / m.total) : 0;
      est.textContent = m.estado === 'verificando' ? '' : `${pct}%`;
      txt.textContent = m.estado === 'verificando' ? 'Conferindo o modelo baixado…'
        : `Baixando o modelo… ${MB(m.feitos)} de ${MB(m.total || BYTES_MODELO)} MB. Ao terminar, a caixa abaixo fica disponível.`;
    } else {
      cartao.dataset.estado = m.estado === 'erro' ? 'erro' : 'nada';
      est.textContent = m.estado === 'erro' ? 'Falhou' : 'Falta o modelo';
      txt.textContent = m.estado === 'erro' ? (m.erro || 'O download do modelo falhou.')
        : `Para aprimorar o áudio, baixe uma vez o modelo de tratamento do áudio (${MB(BYTES_MODELO)} MB; use Wi‑Fi).`;
    }
    barra.hidden = pct === null;
    if (pct !== null) barra.firstElementChild.style.width = `${pct}%`;
    baixar.hidden = jaTem || !oferecer || modeloPronto || baixandoM;
    baixar.textContent = m.estado === 'erro' ? 'Tentar de novo' : `Baixar modelo (${MB(BYTES_MODELO)} MB)`;
    cancelar.hidden = jaTem || !oferecer || !baixandoM;
    linha.hidden = jaTem || !oferecer;
    cx.disabled = !modeloPronto;
    linha.classList.toggle('desabilitada', !modeloPronto);
    if (!V.janela.mexeu) {
      cx.checked = modeloPronto && decidirAprimorar({ nota: an.estado === 'pronta' ? an.nota : null, vozAuto: !!ctx.ajustes().vozAuto });
    }
  }

  /** "Começar" na janela de idiomas: com a caixa marcada, trata o áudio deste vídeo (como "Tratar o áudio deste vídeo"). */
  async function comecarDaJanela() {
    const J = V.janela;
    if (!J.aberta) return;
    J.aberta = false;
    const reg = ctx.registro();
    const cartao = $('#cartao-audio');
    const cx = $('#audio-aprimorar');
    if (!reg || !cartao || cartao.hidden || cartao.querySelector('.audio-aprimorar-linha').hidden) return;
    if (cx.checked && !cx.disabled) {
      const v = videoAtual();
      if (reg.vozAutoNao) {
        reg.vozAutoNao = false;
        await ctx.salvarRegistro(reg);
      }
      const refazer = v?.estado === 'pronto' && !v.limpa;
      ctx.mandar({ acao: 'vozTratar', id: reg.id, titulo: reg.titulo || '', margem: margem(), limpeza: limpeza(), refazer });
      ctx.toast?.('Aprimorando o áudio deste vídeo. Pode assistir: o som muda sozinho quando ficar pronto.', 4000);
    } else if (!cx.checked && J.mexeu && ctx.ajustes().vozAuto && !reg.vozAutoNao) {
      // Desmarcou com "Tratar sozinho" ligado: este vídeo não é tratado sozinho (o ajuste geral não muda).
      reg.vozAutoNao = true;
      await ctx.salvarRegistro(reg);
    }
  }

  function fecharJanela() {
    V.janela.aberta = false;
  }

  function margem() {
    const m = Number(ctx.ajustes().vozMargem);
    return MARGENS.some((x) => x.db === m) ? m : MARGEM_PADRAO;
  }

  function limpeza() {
    const l = Number(ctx.ajustes().vozLimpeza);
    return LIMPEZAS.some((x) => x.db === l) ? l : LIMPEZA_PADRAO;
  }

  /** O gancho (dentro do player) manda o relógio do vídeo várias vezes por segundo. */
  function aoRelogio(d) {
    if (!d || d.ldTempo !== true || !Number.isFinite(Number(d.t))) return;
    V.relogio = {
      t: Number(d.t), at: Number(d.at) || agoraMs(), taxa: Number(d.taxa) || 1,
      pausado: !!d.pausado, esperando: !!d.esperando, anuncio: !!d.anuncio, chegou: performance.now(),
    };
  }

  /** O app mandou o estado (window.ldVozEstado). */
  function aoEstado(texto) {
    let e;
    try { e = JSON.parse(texto); } catch { return; }
    if (!e || typeof e !== 'object' || !e.videos) return;
    V.estado = e;
    const reg = ctx.registro();
    for (const [id, v] of Object.entries(e.videos)) {
      const antes = V.anterior[id];
      V.anterior[id] = v.estado;
      if (!antes || antes === v.estado) continue;
      if (v.estado === 'pronto' && !V.avisadoPronto.has(id)) {
        V.avisadoPronto.add(id);
        if (reg && reg.id === id && ctx.naTelaDoVideo()) {
          ctx.toast?.(reg.vozDesligada ? 'O áudio tratado deste vídeo está pronto. Ligue em ⚙ Ajustes → Tratamento do áudio.'
            : 'Áudio tratado pronto e ligado.', 3500);
        } else {
          ctx.toast?.(`Áudio tratado pronto: “${v.titulo || 'vídeo'}”. Está em Meus vídeos.`, 4000);
        }
      } else if (v.estado === 'erro' && !V.avisadoErro.has(id + v.erro)) {
        V.avisadoErro.add(id + v.erro);
        if (reg && reg.id === id) ctx.toast?.(`Não deu para tratar o áudio: ${v.erro || ''}`, 5000);
      }
    }
    renderAjustes();
    renderJanela();
    atualizarSelos();
  }

  function pedirEstado() {
    if (!ctx.disponivel()) return;
    ctx.mandar({ acao: 'vozEstado' });
  }

  // ------------------------------------------------------------------------------ Ajustes

  function $(s) { return document.querySelector(s); }

  function renderAjustes() {
    const grupo = $('#grupo-voz');
    if (!grupo) return;
    grupo.hidden = !ctx.disponivel();
    if (grupo.hidden) return;
    const e = V.estado;
    const reg = ctx.registro();
    // Este vídeo
    const bloco = $('#voz-video');
    bloco.hidden = !reg;
    if (reg) {
      const v = videoAtual();
      const d = descreverVideo(v, e || {});
      const est = bloco.querySelector('.pm-estado');
      const txt = bloco.querySelector('.pm-texto');
      const barra = bloco.querySelector('.pm-barra');
      bloco.dataset.estado = d.estado;
      barra.hidden = d.progresso === null;
      if (d.progresso !== null) barra.firstElementChild.style.width = `${d.progresso}%`;
      est.textContent = d.estado === 'pronto' ? (reg.vozDesligada ? 'Desligado' : 'Ligado')
        : d.estado === 'trabalhando' ? `${d.progresso}%` : d.estado === 'fila' ? 'Na fila' : d.estado === 'erro' ? 'Falhou' : '';
      if (!e) {
        txt.textContent = 'Consultando o app…';
      } else if (d.estado === 'nada') {
        const spp = Number(e.segPorSeg);
        const dur = Number(v?.duracao) || 0;
        txt.textContent = spp > 0 && dur > 0
          ? `O app separa a voz do fundo e limpa a voz no celular. Neste vídeo deve levar ${textoMinutos(spp * dur)}; dá para sair dele ou assistir outro enquanto isso.`
          : 'O app separa a voz do fundo e limpa a voz no celular. Leva mais ou menos o tempo do vídeo; dá para sair dele ou assistir outro enquanto isso (o andamento fica nas notificações).';
      } else {
        txt.textContent = d.texto;
      }
      const q = $('#voz-qualidade');
      if (q) {
        // P19: o mesmo bloco da janela de idiomas (nota em destaque, um item por linha), no lugar do texto corrido
        const an = ctx.podeAnalisar?.() ? analise(reg.id) : { estado: 'nada', texto: '' };
        q.hidden = an.estado === 'nada';
        if (!q.hidden) desenharQualidade(q, an, V.estado?.analises?.[reg.id]);
      }
      const antigo = d.estado === 'pronto' && !v?.limpa && !v?.mixando; // tratado na versão 24, sem a limpeza
      $('#voz-tratar').hidden = !(d.estado === 'nada' || d.estado === 'erro' || antigo);
      $('#voz-tratar').textContent = d.estado === 'erro' ? 'Tentar de novo' : antigo ? 'Tratar de novo' : 'Tratar o áudio deste vídeo';
      $('#voz-cancelar').hidden = !(d.estado === 'fila' || d.estado === 'trabalhando');
      $('#voz-apagar-video').hidden = d.estado !== 'pronto';
      $('#voz-copiar').hidden = !(d.estado === 'erro' && v?.detalhe);
      const linhaUsar = $('#voz-usar-linha');
      linhaUsar.hidden = d.estado !== 'pronto';
      $('#voz-usar').checked = !reg.vozDesligada;
    }
    // Margem
    const linha = $('#linha-voz-margem');
    if (linha && !linha.childElementCount) {
      for (const m of MARGENS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.dataset.db = String(m.db);
        b.textContent = m.nome;
        b.addEventListener('click', () => mudarMargem(m.db));
        linha.appendChild(b);
      }
    }
    for (const b of linha?.children || []) b.classList.toggle('confirmada', Number(b.dataset.db) === margem());
    // Limpeza da voz
    const linhaL = $('#linha-voz-limpeza');
    if (linhaL && !linhaL.childElementCount) {
      for (const l of LIMPEZAS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.dataset.db = String(l.db);
        b.textContent = l.nome;
        b.addEventListener('click', () => mudarLimpeza(l.db));
        linhaL.appendChild(b);
      }
    }
    for (const b of linhaL?.children || []) b.classList.toggle('confirmada', Number(b.dataset.db) === limpeza());
    const auto = $('#voz-auto');
    if (auto) auto.checked = !!ctx.ajustes().vozAuto;
    // Modelo
    const bm = $('#voz-modelo');
    const m = e?.modelo || {};
    const estM = bm.querySelector('.pm-estado');
    const txtM = bm.querySelector('.pm-texto');
    const barraM = bm.querySelector('.pm-barra');
    const baixando = m.estado === 'baixando' || m.estado === 'fila' || m.estado === 'verificando';
    barraM.hidden = !baixando;
    const pctM = m.total ? Math.floor((100 * (m.feitos || 0)) / m.total) : 0;
    if (baixando) barraM.firstElementChild.style.width = `${pctM}%`;
    $('#voz-baixar-modelo').hidden = m.estado === 'pronto' || baixando;
    $('#voz-baixar-modelo').textContent = m.estado === 'erro' ? 'Tentar de novo' : `Baixar (${MB(BYTES_MODELO)} MB)`;
    $('#voz-cancelar-modelo').hidden = !baixando;
    $('#voz-apagar-modelo').hidden = m.estado !== 'pronto';
    if (m.estado === 'pronto') {
      estM.textContent = 'Instalado';
      txtM.textContent = 'Modelo HT-Demucs (Meta, licença MIT). Roda no celular, sem internet.';
    } else if (m.estado === 'verificando') {
      estM.textContent = '';
      txtM.textContent = 'Conferindo o arquivo baixado…';
    } else if (baixando) {
      estM.textContent = `${pctM}%`;
      const vel = m.velocidade > 0 ? ` (${(m.velocidade / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB/s)` : '';
      txtM.textContent = `Baixando… ${MB(m.feitos)} de ${MB(m.total || BYTES_MODELO)} MB${vel}. Pode sair do app: o download continua (o andamento fica nas notificações).`;
    } else if (m.estado === 'erro') {
      estM.textContent = 'Falhou';
      txtM.textContent = m.erro || 'O download falhou.';
    } else {
      estM.textContent = '';
      txtM.textContent = `Baixado uma vez só (${MB(BYTES_MODELO)} MB; use Wi‑Fi). Sem ele, o app não consegue separar a voz.`;
    }
    // Espaço
    const esp = $('#voz-espaco');
    const qtd = e ? Object.values(e.videos).filter((x) => x.estado === 'pronto').length : 0;
    esp.textContent = e ? `Áudios tratados: ${qtd} vídeo${qtd === 1 ? '' : 's'}, ${MB(e.usado)} MB. Livre no celular: ${MB(e.livre)} MB.` : '';
    $('#voz-apagar-todos').hidden = !(e && (e.usado > 0 || qtd > 0));
  }

  async function tratarEste() {
    const reg = ctx.registro();
    if (!reg) return;
    const m = V.estado?.modelo?.estado;
    if (m !== 'pronto' && m !== 'baixando' && m !== 'fila' && m !== 'verificando') {
      const r = await ctx.dialogo({
        texto: `Para tratar o áudio, o app baixa uma vez o modelo de tratamento do áudio (${MB(BYTES_MODELO)} MB; use Wi‑Fi). `
          + 'Depois, o tratamento roda no próprio celular.',
        ok: 'Baixar e tratar',
        cancelar: 'Agora não',
      });
      if (!r.ok) return;
    }
    if (reg.vozAutoNao) {
      reg.vozAutoNao = false;
      await ctx.salvarRegistro(reg);
    }
    const v = videoAtual();
    const refazer = v?.estado === 'pronto' && !v.limpa; // tratado na versão 24: separa e limpa de novo
    ctx.mandar({ acao: 'vozTratar', id: reg.id, titulo: reg.titulo || '', margem: margem(), limpeza: limpeza(), refazer });
    ctx.toast?.('O áudio deste vídeo entrou na fila. Pode continuar assistindo: o som muda sozinho quando ficar pronto.', 4000);
  }

  async function mudarMargem(db) {
    if (db === margem()) return;
    ctx.ajustes().vozMargem = db;
    ctx.salvar();
    renderAjustes();
    const reg = ctx.registro();
    const v = videoAtual();
    if (reg && v && (v.estado === 'pronto' || v.estado === 'fila')) {
      ctx.mandar({ acao: 'vozMixar', id: reg.id, margem: db, limpeza: limpeza() });
      if (v.estado === 'pronto') ctx.toast?.('Ajustando o volume do fundo… o som muda em alguns segundos.', 3000);
    }
  }

  async function mudarLimpeza(db) {
    if (db === limpeza()) return;
    ctx.ajustes().vozLimpeza = db;
    ctx.salvar();
    renderAjustes();
    const reg = ctx.registro();
    const v = videoAtual();
    if (reg && v && (v.estado === 'pronto' || v.estado === 'fila')) {
      ctx.mandar({ acao: 'vozMixar', id: reg.id, margem: margem(), limpeza: db });
      if (v.estado === 'pronto' && v.limpa) ctx.toast?.('Ajustando a limpeza da voz… o som muda em alguns segundos.', 3000);
    }
  }

  async function aoMudarAuto(el) {
    const ligar = el.checked;
    if (ligar && V.estado?.modelo?.estado !== 'pronto') {
      const r = await ctx.dialogo({
        texto: `Para tratar os vídeos sozinho, o app precisa do modelo de tratamento do áudio (${MB(BYTES_MODELO)} MB; use Wi‑Fi). Baixar agora?`,
        ok: 'Baixar',
        cancelar: 'Cancelar',
      });
      if (!r.ok) { el.checked = false; return; }
      ctx.mandar({ acao: 'vozBaixarModelo' });
    }
    ctx.ajustes().vozAuto = ligar;
    ctx.salvar();
    renderAjustes();
  }

  async function apagarEste() {
    const reg = ctx.registro();
    if (!reg) return;
    const r = await ctx.dialogo({ texto: 'Apagar o áudio tratado deste vídeo? O vídeo volta ao som original. Dá para tratar de novo depois.', ok: 'Apagar' });
    if (!r.ok) return;
    desligar();
    ctx.mandar({ acao: 'vozApagar', id: reg.id });
  }

  async function apagarTodos() {
    const r = await ctx.dialogo({ texto: 'Apagar os áudios tratados de todos os vídeos? Os vídeos voltam ao som original (o modelo continua no celular).', ok: 'Apagar' });
    if (!r.ok) return;
    desligar();
    ctx.mandar({ acao: 'vozApagarTodos' });
  }

  async function apagarModelo() {
    const r = await ctx.dialogo({ texto: `Apagar o modelo de tratamento do áudio? Libera ${MB(BYTES_MODELO)} MB. Os áudios já tratados continuam funcionando.`, ok: 'Apagar' });
    if (!r.ok) return;
    ctx.mandar({ acao: 'vozApagarModelo' });
  }

  function ligarEventos() {
    $('#voz-tratar')?.addEventListener('click', tratarEste);
    $('#voz-cancelar')?.addEventListener('click', async () => {
      const reg = ctx.registro();
      if (!reg) return;
      ctx.mandar({ acao: 'vozCancelar', id: reg.id });
      // Cancelado pela pessoa: o "tratar sozinho" não pede de novo para este vídeo.
      reg.vozAutoNao = true;
      await ctx.salvarRegistro(reg);
    });
    $('#voz-apagar-video')?.addEventListener('click', apagarEste);
    $('#voz-usar')?.addEventListener('change', async (ev) => {
      const reg = ctx.registro();
      if (!reg) return;
      reg.vozDesligada = !ev.target.checked;
      await ctx.salvarRegistro(reg);
      renderAjustes();
    });
    $('#voz-auto')?.addEventListener('change', (ev) => aoMudarAuto(ev.target));
    $('#voz-baixar-modelo')?.addEventListener('click', () => ctx.mandar({ acao: 'vozBaixarModelo' }));
    $('#voz-cancelar-modelo')?.addEventListener('click', () => ctx.mandar({ acao: 'vozCancelarModelo' }));
    $('#voz-apagar-modelo')?.addEventListener('click', apagarModelo);
    $('#voz-apagar-todos')?.addEventListener('click', apagarTodos);
    // P10: cartão da janela de idiomas
    $('#cartao-audio .audio-baixar')?.addEventListener('click', () => ctx.mandar({ acao: 'vozBaixarModelo' }));
    $('#cartao-audio .audio-cancelar')?.addEventListener('click', () => ctx.mandar({ acao: 'vozCancelarModelo' }));
    $('#audio-aprimorar')?.addEventListener('change', () => { V.janela.mexeu = true; });
    $('#voz-copiar')?.addEventListener('click', async () => {
      const v = videoAtual();
      try { await navigator.clipboard.writeText(`Tratamento do áudio: ${v?.erro || ''}\n${v?.detalhe || ''}`); ctx.toast?.('Diagnóstico copiado.'); } catch { /* nada */ }
    });
  }

  // ------------------------------------------------------------------------------ Meus vídeos

  /** Selo de um vídeo em Meus vídeos ('' = nenhum). */
  function selo(id) {
    const v = V.estado?.videos?.[id];
    return descreverVideo(v, V.estado || {}).selo;
  }

  function atualizarSelos() {
    for (const li of document.querySelectorAll('#lista-biblioteca [data-id]')) {
      const s = li.querySelector('.selo-voz');
      if (!s) continue;
      const t = selo(li.dataset.id);
      s.textContent = t;
      s.hidden = !t;
    }
  }

  return {
    tique, aoRelogio, aoEstado, pedirEstado, renderAjustes, ligarEventos, selo, desligar, analisar, analise,
    abrirJanela, comecarDaJanela, fecharJanela,
    aoApagarVideo: (id) => ctx.mandar({ acao: 'vozApagar', id }),
    estado: () => V.estado,
    tocandoTratado: () => !!V.src && V.mutei,
  };
}
