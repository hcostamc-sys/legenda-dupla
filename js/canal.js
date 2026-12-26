// canal.js — PURO: textos da linha do canal no topo da caixa de legenda (P31).
// As ações (canal, inscrever, abrirCanal, compartilhar, copiarTexto) são do app Android 40+ (P30); curtirVideo, do 41+ (P34).

/** Link curto do vídeo no segundo atual: quem abrir cai no mesmo ponto. No começo do vídeo, sem o tempo (P33: o botão copiar usa sempre sem o tempo). */
export function linkCompartilhar(id, seg = 0) {
  if (!id) return '';
  const s = Math.floor(Number(seg) || 0);
  return `https://youtu.be/${id}${s > 0 ? `?t=${s}` : ''}`;
}

/**
 * Lê a resposta de {acao:'canal'} do app (window.ldCanal). Devolve null se não for deste vídeo ou não der para ler.
 * inscrito: true, false ou null (o app não sabe: sem conta ou conta não reconhecida).
 * curtida (P34): 'curti', 'naoCurti', '' ou null (o app não sabe ou é antigo).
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
    curtida: lerCurtida(r.curtida),
    conta: String(r.conta || ''),
    // P52: o YouTube recusou o pedido (não é erro do vídeo nem falta de internet)
    recusa: r.estado !== 'ok' && /^HTTP (403|429)\b/.test(String(r.detalhe || '')),
  };
}

/** Curtida do vídeo vinda do app: 'curti', 'naoCurti' ou ''; qualquer outra coisa = null (não se sabe). */
export function lerCurtida(v) {
  return v === 'curti' || v === 'naoCurti' || v === '' ? v : null;
}

/** Aviso curto da linha do canal. online: navigator.onLine (só false conta como "sem internet", lição 4). */
export function textoErroCanal(estado, online = true) {
  if (estado === 'appAntigo') return 'Atualize o app para usar este botão.';
  if (estado === 'semConta') return 'Para se inscrever, entre na sua conta do YouTube pelo botão Entrar da tela inicial.';
  if (estado === 'semContaCurtir') return 'Para curtir, entre na sua conta do YouTube pelo botão Entrar da tela inicial.';
  if (estado === 'recusado') return 'O YouTube não aceitou. Tente de novo mais tarde.';
  if (estado === 'semInternet' || online === false) return 'Sem internet. Tente de novo quando a conexão voltar.';
  if (estado === 'carregando') return 'Carregando o canal…';
  if (estado === 'aguarde') return 'Aguarde a resposta do YouTube.';
  return 'Não foi possível falar com o YouTube agora. Tente de novo.';
}
