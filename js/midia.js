// midia.js — PURO: o que a notificação de mídia do app (tela de bloqueio, fone) precisa saber e mandar (P29).
// O Android anda a barra sozinho a partir da última posição e da velocidade; por isso a página só avisa o app quando
// algo muda ou quando a posição de verdade se afasta da que ele está mostrando (pulo, carregando, anúncio).

/** Diferença, em segundos, entre a posição de verdade e a que a notificação mostra, a partir da qual vale avisar. */
export const DESVIO_MIDIA = 1.5;

/** Posição que a notificação mostra em `agora` (ms), a partir do último aviso `m` ({ estado, pos, vel, em }). */
export function posicaoMostrada(m, agora) {
  if (m.estado !== 'tocando') return m.pos;
  const p = m.pos + ((agora - m.em) / 1000) * m.vel;
  return m.dur > 0 ? Math.min(p, m.dur) : p;
}

/**
 * Precisa avisar o app? `ultimo` = último aviso (com `em`, ms) ou null; `novo` = { estado, titulo, canal, id, pos, dur, vel }.
 * `completa` = o app sabe da posição (39+); antes, só o estado e o título contam.
 */
export function mudouMidia(ultimo, novo, agora, completa = true) {
  if (!ultimo) return true;
  if (ultimo.estado !== novo.estado || ultimo.titulo !== novo.titulo) return true;
  if (!completa) return false;
  if (ultimo.id !== novo.id || ultimo.canal !== novo.canal || ultimo.vel !== novo.vel) return true;
  if (Math.abs(ultimo.dur - novo.dur) >= 1) return true;
  return Math.abs(posicaoMostrada(ultimo, agora) - novo.pos) > DESVIO_MIDIA;
}

/**
 * Comando do app: "tocar", "pausar", "ir:123.4" (barra da notificação, em segundos) ou "pular:-10" / "pular:10".
 * Devolve { acao, valor } ou null (comando que não dá para entender).
 */
export function lerComandoMidia(texto) {
  const [acao, resto] = String(texto ?? '').split(':');
  if (acao === 'tocar' || acao === 'pausar') return { acao, valor: 0 };
  if ((acao !== 'ir' && acao !== 'pular') || resto === undefined || resto.trim() === '') return null;
  const valor = Number(resto);
  return Number.isFinite(valor) ? { acao, valor } : null;
}

/** Ponto do vídeo para onde o comando leva: nunca antes do começo nem no fim exato (o vídeo acabaria). */
export function destinoMidia(comando, tempo, duracao) {
  const alvo = comando.acao === 'pular' ? tempo + comando.valor : comando.valor;
  const fim = duracao > 1 ? duracao - 1 : Infinity;
  return Math.max(0, Math.min(alvo, fim));
}
