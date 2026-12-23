// tela-cheia.js — PURO (P35): onde fica a imagem do vídeo dentro da área dele.
// O quadro do player é 16:9. Vídeo mais largo (2:1, cinema) ganha faixa preta em cima e embaixo; mais estreito (4:3),
// dos lados. O botão de tela cheia fica no canto da imagem, não no do quadro.

const PADRAO = 16 / 9;

/** Formato (largura ÷ altura) que o app informou; 0 se não dá para confiar. */
export function lerFormato(v) {
  return typeof v === 'number' && v >= 0.2 && v <= 5 ? v : 0;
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
