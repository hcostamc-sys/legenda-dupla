// tela-cheia.js — PURO (P35): onde fica a imagem do vídeo dentro da área dele.
// O quadro do player é 16:9. Vídeo mais largo (2:1, cinema) ganha faixa preta em cima e embaixo; mais estreito (4:3),
// dos lados. O botão de tela cheia fica no canto da imagem, não no do quadro. Em tela cheia o quadro cresce até a imagem
// cobrir a tela toda (larguraDoQuadro).

const PADRAO = 16 / 9;
/** Parte da imagem que pode ser cortada para cobrir a tela (16:9 em celular 21:9 = 24%). 4:3 e vertical passam disso. */
export const CORTE_MAX = 0.25;

/** Formato (largura ÷ altura) que o app informou; 0 se não dá para confiar. */
export function lerFormato(v) {
  return typeof v === 'number' && v >= 0.2 && v <= 5 ? v : 0;
}

/**
 * Tela cheia: largura (px) do quadro 16:9 do player para a imagem cobrir a área toda, cortando o que passa da borda.
 * Se o corte passaria de CORTE_MAX, ou com inteira = true (anúncio), a imagem aparece inteira, do maior tamanho que cabe.
 * null = a área está escondida.
 */
export function larguraDoQuadro(area, formato, inteira = false) {
  if (!(area.l > 0 && area.a > 0)) return null;
  const f = formato || PADRAO;
  const tela = area.l / area.a;
  const corte = 1 - Math.min(f / tela, tela / f);
  const cobrir = !inteira && corte <= CORTE_MAX;
  const largura = cobrir ? Math.max(area.l, area.a * f) : Math.min(area.l, area.a * f);
  // O quadro é maior que a imagem quando o vídeo é mais estreito que 16:9 (faixas dos lados dentro dele).
  return Math.ceil(Math.max(largura, (largura / f) * PADRAO) * 10) / 10;
}

/**
 * Quanto sobra (px) entre a imagem e a borda da área, de cada lado (x) e em cima e embaixo (y).
 * A imagem fica no meio do quadro do player, e o quadro no meio da área.
 * formato 0 = ainda não se sabe (ou app antes do 42): vale 16:9. null = a área está escondida.
 */
export function sobraDoVideo(area, quadro, formato) {
  if (!(area.l > 0 && area.a > 0 && quadro.l > 0 && quadro.a > 0)) return null;
  const f = formato || PADRAO;
  const largura = Math.min(quadro.l, quadro.a * f);
  const altura = Math.min(quadro.a, quadro.l / f);
  const metade = (v) => Math.max(0, Math.round(v * 5) / 10);
  return { x: metade(area.l - largura), y: metade(area.a - altura) };
}
