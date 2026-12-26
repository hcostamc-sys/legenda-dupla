// comentarios.js — P18: partes puras da janela de comentários (sem DOM), para poder testar com node --test.
// Os comentários vêm do app (P17, window.ldComentarios); aqui só o jeito de escrever números e datas.

/**
 * Número abreviado como o YouTube em português: 999, "1,2 mil", "15 mil", "1,2 mi".
 * Corta (não arredonda), como o YouTube: 1.299 → "1,2 mil". Negativo ou inválido → ''.
 */
export function abreviarNumero(n) {
  n = Math.floor(Number(n));
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1000) return String(n);
  // Conta só com inteiros (2.300 / 1000 em ponto flutuante daria 2,2).
  const passo = (base, sufixo) => {
    const inteiro = Math.floor(n / base);
    if (inteiro >= 10) return `${inteiro} ${sufixo}`; // 15 mil; 120 mil
    const decimo = Math.floor((n % base) / (base / 10)); // 1,2 mil
    return `${inteiro}${decimo ? `,${decimo}` : ''} ${sufixo}`;
  };
  if (n < 1e6) return passo(1e3, 'mil');
  if (n < 1e9) return passo(1e6, 'mi');
  return passo(1e9, 'bi');
}

/** Título da janela: "1.234 comentários", "1 comentário", "Comentários" (sem número). */
export function tituloComentarios(total) {
  const n = Math.floor(Number(total));
  if (!Number.isFinite(n) || n < 0) return 'Comentários';
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? 'comentário' : 'comentários'}`;
}

/** Data relativa em português ("há 3 dias"). em = ms desde 1970 (0 = não veio). */
export function dataRelativa(em, agora = Date.now()) {
  em = Number(em);
  if (!Number.isFinite(em) || em <= 0) return '';
  const s = Math.max(0, (agora - em) / 1000);
  const partes = [
    [365 * 86400, 'ano', 'anos'],
    [30 * 86400, 'mês', 'meses'],
    [7 * 86400, 'semana', 'semanas'],
    [86400, 'dia', 'dias'],
    [3600, 'hora', 'horas'],
    [60, 'minuto', 'minutos'],
  ];
  for (const [seg, um, varios] of partes) {
    const q = Math.floor(s / seg);
    if (q >= 1) return `há ${q} ${q === 1 ? um : varios}`;
  }
  return 'agora';
}

/** Texto que a janela mostra quando não há lista (estado da resposta do app). */
export function textoEstadoComentarios(estado) {
  return {
    desativados: 'Comentários desativados',
    aoVivo: 'Este vídeo tem chat ao vivo, não comentários.',
    indisponivel: 'Os comentários deste vídeo não estão disponíveis.',
    semInternet: 'Sem internet. Tente de novo quando a conexão voltar.',
    erro: 'Não foi possível carregar os comentários.',
    recusado: 'O YouTube pediu uma pausa na leitura. Espere alguns minutos e tente de novo.', // P44
  }[estado] || '';
}

/**
 * P22: data curta como a do YouTube no celular ("há 20 h", "há 2 sem.", "há 3 meses").
 * em = ms desde 1970 (0 = não veio → '').
 */
export function dataCurta(em, agora = Date.now()) {
  em = Number(em);
  if (!Number.isFinite(em) || em <= 0) return '';
  const s = Math.max(0, (agora - em) / 1000);
  const partes = [
    [365 * 86400, (q) => (q === 1 ? 'ano' : 'anos')],
    [30 * 86400, (q) => (q === 1 ? 'mês' : 'meses')],
    [7 * 86400, () => 'sem.'],
    [86400, (q) => (q === 1 ? 'dia' : 'dias')],
    [3600, () => 'h'],
    [60, () => 'min'],
  ];
  for (const [seg, nome] of partes) {
    const q = Math.floor(s / seg);
    if (q >= 1) return `há ${q} ${nome(q)}`;
  }
  return 'agora';
}

/** P22: letra do círculo do autor ("@joao_x" → "J"); sem letra ou número → '?'. */
export function inicialAutor(autor) {
  const m = String(autor || '').match(/[\p{L}\p{N}]/u);
  return m ? m[0].toLocaleUpperCase('pt-BR') : '?';
}

// Cores dos círculos sem foto (tons parecidos com os do YouTube).
export const CORES_AUTOR = ['#e8710a', '#1e88e5', '#43a047', '#8e24aa', '#e53935', '#00897b', '#5e35b1', '#6d4c41', '#f4511e', '#3949ab'];

/** P22: cor fixa por autor (o mesmo nome sempre tem a mesma cor). */
export function corAutor(autor) {
  let h = 0;
  for (const ch of String(autor || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return CORES_AUTOR[h % CORES_AUTOR.length];
}

// ============================================================ busca nos comentários (P23)
// A lupa procura no lote lido pelo app (P21, window.ldComentariosTodos). A busca simples (sem IA) acha as palavras
// sem olhar acentos nem maiúsculas; a busca com IA (traducao.js) manda os comentários em lotes ao Gemini.

/**
 * Texto sem acentos e em minúsculas, com o mapa de volta: mapa[k] = posição no texto original do caractere que
 * gerou norm[k] (mapa tem um item a mais, o fim do texto). Serve para destacar no texto original o que achou.
 */
export function normalizarBusca(texto) {
  const s = String(texto ?? '');
  let norm = '';
  const mapa = [];
  let pos = 0;
  for (const ch of s) {
    const n = ch.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
    for (let k = 0; k < n.length; k++) mapa.push(pos);
    norm += n;
    pos += ch.length;
  }
  mapa.push(pos);
  return { norm, mapa };
}

/** Palavras da busca, já sem acentos e em minúsculas ("Café, PÃO!" → ["cafe", "pao"]). */
export function palavrasBusca(busca) {
  return normalizarBusca(busca).norm.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

const escaparRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const letraOuNumero = (ch) => !!ch && /[\p{L}\p{N}]/u.test(ch);

/** Escritas sem espaço entre as palavras (chinês, japonês, tailandês…): não dá para saber onde uma palavra começa. */
export const SEM_ESPACO = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/**
 * A palavra da busca p, achada na posição k do texto normalizado, vale? (P50) Nunca no meio de outra ("hate" em
 * "whatever"). Inteira vale sempre; com outro final ("hated"), só a partir de 4 letras; a de 3 aceita o plural
 * ("cars", "boxes"). Escrita sem espaços: 3 letras ou mais valem em qualquer lugar.
 */
function valeAqui(norm, p, k) {
  if (p.length > 2 && SEM_ESPACO.test(p)) return true;
  if (letraOuNumero(norm[k - 1])) return false;
  if (p.length >= 4 || !letraOuNumero(norm[k + p.length])) return true;
  if (p.length < 3) return false;
  const final = norm.slice(k + p.length).match(/^[\p{L}\p{N}]+/u)[0];
  return final === 's' || (final === 'es' && /[sxz]$/.test(p));
}

/** Posições de uma palavra da busca no texto normalizado, pela regra de valeAqui. */
function ocorrencias(norm, p) {
  const r = [];
  for (let k = norm.indexOf(p); k >= 0; k = norm.indexOf(p, k + 1)) {
    if (valeAqui(norm, p, k)) r.push(k);
  }
  return r;
}

/**
 * Busca simples: comentários com todas as palavras da busca, em qualquer ordem (o que vale como palavra: valeAqui).
 * Devolve [{ i, nivel }] na ordem da lista: nivel 0 = a palavra ou a frase igual aparece; nivel 1 = palavra com
 * outro final ("hated" para "hate") ou palavras separadas.
 */
export function buscarSimples(lista, busca) {
  const palavras = palavrasBusca(busca);
  if (!palavras.length || !Array.isArray(lista)) return [];
  const [antes, depois] = palavras.some((p) => SEM_ESPACO.test(p)) ? ['', ''] : ['(?:^|[^\\p{L}\\p{N}])', '(?:$|[^\\p{L}\\p{N}])'];
  const frase = new RegExp(antes + palavras.map(escaparRegex).join('[^\\p{L}\\p{N}]+') + depois, 'u');
  const achados = [];
  lista.forEach((c, i) => {
    const t = normalizarBusca(c?.texto).norm;
    if (!palavras.every((p) => ocorrencias(t, p).length)) return;
    achados.push({ i, nivel: frase.test(t) ? 0 : 1 });
  });
  return achados;
}

/**
 * Trecho do comentário para a lista de resultados, com as palavras da busca destacadas.
 * Devolve pedaços [{ t, destaque }]. Texto maior que max: corta perto do 1º achado, com "…" no começo e/ou no fim.
 */
export function trechoComDestaque(texto, busca, max = 180) {
  const s = String(texto ?? '').replace(/\s+/g, ' ').trim();
  const { norm, mapa } = normalizarBusca(s);
  let faixas = [];
  for (const p of palavrasBusca(busca)) {
    for (const k of ocorrencias(norm, p)) faixas.push([mapa[k], mapa[k + p.length]]);
  }
  faixas.sort((a, b) => a[0] - b[0]);
  const juntas = [];
  for (const f of faixas) {
    const ult = juntas[juntas.length - 1];
    if (ult && f[0] <= ult[1]) ult[1] = Math.max(ult[1], f[1]);
    else juntas.push([...f]);
  }
  faixas = juntas;
  let ini = 0;
  let fim = s.length;
  if (s.length > max) {
    if (faixas.length && faixas[0][1] > max - 20) {
      // O 1º achado fica longe do começo: começa um pouco antes dele, numa divisa de palavra.
      ini = Math.max(0, faixas[0][0] - 50);
      const espaco = s.indexOf(' ', ini);
      if (ini > 0 && espaco >= 0 && espaco < faixas[0][0]) ini = espaco + 1;
    }
    fim = Math.min(s.length, ini + max);
    const espaco = s.lastIndexOf(' ', fim);
    if (fim < s.length && espaco > ini + max / 2 && (!faixas.length || espaco >= faixas[0][1])) fim = espaco;
  }
  const pedacos = [];
  if (ini > 0) pedacos.push({ t: '…', destaque: false });
  let k = ini;
  for (const [a, b] of faixas) {
    if (b <= ini || a >= fim) continue;
    const a2 = Math.max(a, ini);
    const b2 = Math.min(b, fim);
    if (a2 > k) pedacos.push({ t: s.slice(k, a2), destaque: false });
    pedacos.push({ t: s.slice(a2, b2), destaque: true });
    k = b2;
  }
  if (k < fim) pedacos.push({ t: s.slice(k, fim), destaque: false });
  if (fim < s.length) pedacos.push({ t: '…', destaque: false });
  return pedacos;
}

/** Tamanhos dos lotes mandados à IA: itens por pedido, caracteres por pedido e corte de cada comentário. */
export const LOTE_BUSCA = { maxItens: 200, maxCar: 30000, corte: 400 };

/**
 * Divide a lista em lotes para a IA: [[{ i, t }]] (i = posição na lista; t = texto numa linha, cortado em `corte`).
 * Comentário sem texto fica de fora.
 */
export function lotesBusca(lista, { maxItens = LOTE_BUSCA.maxItens, maxCar = LOTE_BUSCA.maxCar, corte = LOTE_BUSCA.corte } = {}) {
  const lotes = [];
  let atual = [];
  let car = 0;
  (Array.isArray(lista) ? lista : []).forEach((c, i) => {
    let t = String(c?.texto ?? '').replace(/\s+/g, ' ').trim();
    if (!t) return;
    if (t.length > corte) t = `${t.slice(0, corte)}…`;
    if (atual.length && (atual.length >= maxItens || car + t.length > maxCar)) {
      lotes.push(atual);
      atual = [];
      car = 0;
    }
    atual.push({ i, t });
    car += t.length;
  });
  if (atual.length) lotes.push(atual);
  return lotes;
}

/**
 * P45: lotes para a IA só dos comentários da posição `desde` em diante. Com a leitura ainda no meio (acabou = false),
 * o último lote fica de fora, porque ainda pode encher. Devolve { lotes, ate }: a próxima chamada começa em `ate`.
 */
export function lotesNovos(lista, desde, acabou, limites) {
  const lotes = lotesBusca(lista.slice(desde), limites).map((lote) => lote.map((x) => ({ ...x, i: x.i + desde })));
  const sobra = acabou ? null : lotes.pop();
  return { lotes, ate: sobra ? sobra[0].i : lista.length };
}

/** P46: comentários com palavras parentes da busca que passam para o começo da fila da IA. */
export const PRIMEIROS_MAX = 400;

/** O termo está no texto normalizado, começando no começo de uma palavra ("hunt" em "hunters", não em "shunt")? */
function temTermo(norm, termo) {
  for (let k = norm.indexOf(termo); k >= 0; k = norm.indexOf(termo, k + 1)) {
    if (!/^[a-z0-9]/.test(termo) || !letraOuNumero(norm[k - 1])) return true; // escrita sem espaços: em qualquer lugar
  }
  return false;
}

/**
 * P46: refaz a fila da IA com os comentários que têm um dos termos na frente (os dos primeiros termos antes, até
 * PRIMEIROS_MAX) e o resto na ordem em que estava. lotes = [[{ i, t }]]; nenhum item some nem se repete.
 */
export function primeirosDaFila(lotes, termos, { max = PRIMEIROS_MAX, maxItens = LOTE_BUSCA.maxItens, maxCar = LOTE_BUSCA.maxCar } = {}) {
  const lista = [...new Set((termos || []).map((x) => palavrasBusca(x).join(' ')).filter(Boolean))];
  const achados = [];
  if (lista.length) {
    for (const x of lotes.flat()) {
      const norm = palavrasBusca(x.t).join(' ');
      const ordem = lista.findIndex((p) => temTermo(norm, p));
      if (ordem >= 0) achados.push({ x, ordem });
    }
  }
  if (!achados.length) return lotes;
  const frente = achados.sort((a, b) => a.ordem - b.ordem).slice(0, max).map((a) => a.x);
  const novos = [[]];
  let car = 0;
  for (const x of frente) {
    const ult = novos[novos.length - 1];
    if (ult.length && (ult.length >= maxItens || car + x.t.length > maxCar)) { novos.push([]); car = 0; }
    novos[novos.length - 1].push(x);
    car += x.t.length;
  }
  const ja = new Set(frente);
  return [...novos, ...lotes.map((l) => l.filter((x) => !ja.has(x))).filter((l) => l.length)];
}

/**
 * P46: andamento da IA com a leitura parada ou terminada. achados = resultados na tela; vistos de total = comentários
 * que a IA já conferiu; pausa = esperando o limite por minuto da chave.
 */
export function textoBuscaIA({ busca, achados, vistos, total, pausa = false }) {
  const n = `${inteiroPt(vistos)} de ${inteiroPt(total)}`;
  if (achados) {
    const r = achados === 1 ? '1 resultado' : `${inteiroPt(achados)} resultados`;
    return `${r} · IA${pausa ? ' em pausa' : ''}: ${n}…`;
  }
  const b = String(busca ?? '').trim();
  const curta = b.length > 40 ? `${b.slice(0, 40).trim()}…` : b;
  return `Nenhum comentário com “${curta}”. A IA procura os relacionados: ${n}…${pausa ? ' Pausa curta: limite por minuto da chave grátis.' : ''}`;
}

/**
 * Junta achados no mapa posição → nível (0 = frase igual, 1 = iguais / todas as palavras, 2 = relacionados).
 * O mesmo comentário achado de dois jeitos fica com o nível menor.
 */
export function juntarAchados(mapa, indices, nivel) {
  for (const i of indices || []) {
    if (!Number.isInteger(i) || i < 0) continue;
    if (!mapa.has(i) || mapa.get(i) > nivel) mapa.set(i, nivel);
  }
  return mapa;
}

/**
 * Posições dos achados na ordem da tela de resultados: nível menor primeiro; no mesmo nível, o de maior peso
 * (P44: curtidas) e, empatado ou sem peso, a ordem da lista.
 */
export function ordenarAchados(mapa, peso = () => 0) {
  return [...mapa].sort((a, b) => a[1] - b[1] || peso(b[0]) - peso(a[0]) || a[0] - b[0]).map(([i]) => i);
}

/**
 * P45: ordem da tela com a leitura no meio: o que já está nela não sai do lugar e os achados novos vão para o fim
 * (entre si, na ordem de ordenarAchados).
 */
export function somarOrdem(ordem, mapa, peso) {
  const ja = new Set(ordem);
  return [...ordem, ...ordenarAchados([...mapa].filter(([i]) => !ja.has(i)), peso)];
}

// ---------------------------------------------------------------- P44: leitura completa para a busca

/** O YouTube conta também comentários que não mostra: até 10% a menos ainda é a lista inteira. */
export const FOLGA_LEITURA = 0.1;

const inteiroPt = (n) => Number(n).toLocaleString('pt-BR');

/** A lista acabou perto do número do YouTube? (total desconhecido = vale o que o app disse). */
export function leituraBate(lidos, total) {
  return !(total > 0) || lidos >= total * (1 - FOLGA_LEITURA);
}

/** Andamento: "Lendo comentários… 2.300 de 6.746" (só o que se sabe). */
export function textoLendo(lidos, total) {
  if (!lidos) return total > 0 ? `Lendo ${inteiroPt(total)} ${total === 1 ? 'comentário' : 'comentários'}…` : 'Lendo comentários…';
  return `Lendo comentários… ${inteiroPt(lidos)}${total >= lidos ? ` de ${inteiroPt(total)}` : ''}`;
}

/** P45: andamento com uma busca feita durante a leitura: "12 resultados · lidos 2.300 de 6.746". */
export function textoLendoBusca(achados, lidos, total) {
  const n = !achados ? 'Nenhum resultado até agora' : achados === 1 ? '1 resultado' : `${inteiroPt(achados)} resultados`;
  return `${n} · lidos ${inteiroPt(lidos)}${total >= lidos ? ` de ${inteiroPt(total)}` : ''}`;
}

/**
 * Linha de estado com a leitura parada e nada digitado. Só diz "todos" quando a lista acabou e o número bate com o do
 * YouTube. falhas = comentários cujas respostas não vieram.
 */
export function textoLido({ lidos, total, completo, falhas = 0 }) {
  const n = inteiroPt(lidos);
  const de = total > lidos ? ` de ${inteiroPt(total)}` : '';
  const palavra = (total > lidos ? total : lidos) === 1 ? 'comentário' : 'comentários';
  const pedir = 'Pesquise uma palavra, frase ou assunto.';
  if (!lidos) return completo && !(total > 0) ? 'Ainda não há comentários neste vídeo.' : `Nenhum comentário lido${de}.`;
  if (!completo) return `Lidos ${n}${de} ${palavra}. ${pedir}`;
  if (falhas) return `Lidos ${n}${de} ${palavra}; faltaram as respostas de ${inteiroPt(falhas)}. ${pedir}`;
  if (!leituraBate(lidos, total)) return `Lidos ${n}${de} ${palavra}: o YouTube encerrou a lista antes do fim. ${pedir}`;
  if (de) return `Lidos ${n} comentários, todos os que o YouTube mostra (ele conta ${inteiroPt(total)}). ${pedir}`;
  return `${lidos === 1 ? '1 comentário lido' : `Todos os ${n} comentários lidos`}. ${pedir}`;
}

/**
 * P47: trava depois de uma recusa do YouTube: { ate, recusas }. A recusa vale para a internet da casa e atinge até o app
 * oficial, então a leitura em lote fica parada, em todos os vídeos, por 1 h; outra recusa em 24 h = 3 h, depois 6 h.
 */
export function novaTrava(anterior, agora = Date.now()) {
  const antes = (Array.isArray(anterior?.recusas) ? anterior.recusas : []).filter((q) => agora - q < 24 * 3600000);
  const horas = [1, 3, 6][Math.min(antes.length, 2)];
  return { ate: agora + horas * 3600000, recusas: [...antes, agora].slice(-3) };
}

/** Espera em palavras: "12 min", "1 h", "2 h 05 min". */
export function textoEspera(minutos) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`;
}

/** P47: idade de uma leitura guardada: "agora há pouco", "há 20 min", "há 3 h", "ontem", "há 2 dias". */
export function textoHaQuanto(em, agora = Date.now()) {
  const min = Math.floor((agora - em) / 60000);
  if (!(min >= 5)) return 'agora há pouco';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  return h < 48 ? 'ontem' : `há ${Math.floor(h / 24)} dias`;
}

/** Por que a leitura parou antes do fim. minutos > 0 (P47) = o que falta da trava. */
export function textoLeituraParada(motivo, minutos = 0) {
  if (motivo === 'recusado' && minutos > 0) return `O YouTube pediu uma pausa. Para não atrapalhar o seu YouTube, a leitura fica parada por ${textoEspera(minutos)}.`;
  return {
    pedido: 'A leitura foi parada antes do fim.',
    recusado: 'O YouTube pediu uma pausa na leitura. Espere alguns minutos e continue de onde parou.',
    semInternet: 'A conexão falhou no meio da leitura. Dá para continuar de onde parou.',
    cotaYoutube: 'A cota grátis de hoje da chave do YouTube acabou; ela volta de madrugada.', // P49
    chaveYoutube: 'O Google recusou a chave do YouTube: confira em Ajustes → Legenda e tradução.',
  }[motivo] || 'A leitura falhou no meio. Dá para continuar de onde parou.';
}

// ---------------------------------------------------------------- P26: curtir e escrever com a conta

/** Limite do YouTube para o texto de um comentário ou resposta. */
export const LIMITE_COMENTARIO = 10000;

/**
 * Polegar tocado: ação a mandar ao app e estado depois dela, como no YouTube.
 * atual: 'curti' | 'naoCurti' | ''. lado: 'curtir' | 'naoCurtir'.
 * Curtir com "não curti" marcado troca direto (o YouTube tira o "não curti" sozinho), e vice-versa.
 */
export function proximaCurtida(atual, lado) {
  if (lado === 'naoCurtir') return atual === 'naoCurti' ? { tipo: 'tirarNaoCurtir', depois: '' } : { tipo: 'naoCurtir', depois: 'naoCurti' };
  return atual === 'curti' ? { tipo: 'tirarCurtida', depois: '' } : { tipo: 'curtir', depois: 'curti' };
}

/**
 * Número ao lado do polegar com a curtida da conta: o que o YouTube mandou (com a curtida que a conta já tinha)
 * +1 ao curtir, −1 ao tirar; 0 = sem número. De mil para cima ("1,2 mil") fica como veio: o YouTube só manda o
 * número arredondado, e +1/−1 nele poderia mostrar um número errado.
 * Sem o número exato (só o texto do YouTube), o texto fica como veio.
 */
export function textoCurtidas(curtidas, curtidasTexto, original, atual) {
  const delta = (atual === 'curti' ? 1 : 0) - (original === 'curti' ? 1 : 0);
  const n = Number(curtidas);
  if (curtidas !== null && curtidas !== '' && Number.isFinite(n) && n >= 0) {
    // De mil para cima o YouTube só manda o número arredondado ("1,2 mil" = 1.200 a 1.299): não dá para saber.
    if (Math.floor(n) >= 1000) return abreviarNumero(n);
    const m = Math.max(0, Math.floor(n) + delta);
    return m ? abreviarNumero(m) : '';
  }
  const t = String(curtidasTexto || '').trim();
  if (t && t !== '0') return t;
  return delta > 0 ? '1' : '';
}

/** "@autor " já escrito no campo ao responder (o YouTube manda o autor com "@"; sem "@", põe). */
export function textoInicialResposta(autor) {
  const a = String(autor || '').trim();
  if (!a) return '';
  return `${a.startsWith('@') ? a : `@${a}`} `;
}

/** Dá para enviar? Não: vazio, só espaços, só o "@autor " que já veio escrito, ou passou do limite do YouTube. */
export function podeEnviarComentario(texto, prefixo = '') {
  const t = String(texto || '').trim();
  if (!t || t.length > LIMITE_COMENTARIO) return false;
  return t !== String(prefixo || '').trim();
}

/**
 * Aviso curto quando o app responde erro a uma ação (curtir, responder, comentar).
 * online: navigator.onLine (só false conta como "sem internet", lição 4).
 * talvez: o YouTube demorou depois de receber o texto (o app avisa que pode ter sido publicado).
 */
export function textoErroAcao(estado, online = true, talvez = false) {
  if (estado === 'semConta') return 'Para curtir e responder, entre na sua conta do YouTube pelo botão Entrar da tela inicial.';
  if (estado === 'appAntigo') return 'Atualize o app para curtir e responder.';
  if (estado === 'semFicha') return 'O YouTube não liberou esta ação aqui. Feche e abra o vídeo de novo e tente outra vez.';
  if (estado === 'recusado') return 'O YouTube recusou. Tente de novo mais tarde.';
  if (talvez) return 'O YouTube demorou a responder e pode ter publicado. Confira antes de enviar de novo.';
  if (online === false) return 'Sem internet. Tente de novo quando a conexão voltar.';
  return 'Não foi possível falar com o YouTube agora. Tente de novo.';
}
