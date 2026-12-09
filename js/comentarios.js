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
