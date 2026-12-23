// canal.js — PURO: textos da linha do canal no topo da caixa de legenda (P31).
// As ações (canal, inscrever, abrirCanal, compartilhar, copiarTexto) são do app Android 40+ (P30).

/** Link curto do vídeo no segundo atual: quem abrir cai no mesmo ponto. No começo do vídeo, sem o tempo. */
export function linkCompartilhar(id, seg = 0) {
  if (!id) return '';
  const s = Math.floor(Number(seg) || 0);
  return `https://youtu.be/${id}${s > 0 ? `?t=${s}` : ''}`;
}

/** Texto do botão copiar: a fala que está na tela e, se houver, a tradução na linha de baixo. */
export function textoCopiado(original, traducao = '') {
  return [original, traducao]
    .map((x) => String(x || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * Lê a resposta de {acao:'canal'} do app (window.ldCanal). Devolve null se não for deste vídeo ou não der para ler.
 * inscrito: true, false ou null (o app não sabe: sem conta ou conta não reconhecida).
 */
export function lerCanal(json, video) {
  let r;
  try { r = typeof json === 'string' ? JSON.parse(json) : json; } catch { return null; }
  if (!r || typeof r !== 'object' || !video || r.video !== video) return null;
  const https = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : '');
  return {
    estado: r.estado || 'erro',
    nome: String(r.nome || ''),
    foto: https(r.foto),
    url: https(r.url),
    id: String(r.id || ''),
    inscrito: typeof r.inscrito === 'boolean' ? r.inscrito : null,
    conta: String(r.conta || ''),
  };
}

/** Aviso curto da linha do canal. online: navigator.onLine (só false conta como "sem internet", lição 4). */
export function textoErroCanal(estado, online = true) {
  if (estado === 'appAntigo') return 'Atualize o app para usar este botão.';
  if (estado === 'semConta') return 'Para se inscrever, entre na sua conta do YouTube pelo botão Entrar da tela inicial.';
  if (estado === 'recusado') return 'O YouTube não aceitou. Tente de novo mais tarde.';
  if (estado === 'semInternet' || online === false) return 'Sem internet. Tente de novo quando a conexão voltar.';
  if (estado === 'carregando') return 'Carregando o canal…';
  if (estado === 'aguarde') return 'Aguarde a resposta do YouTube.';
  return 'Não foi possível falar com o YouTube agora. Tente de novo.';
}
