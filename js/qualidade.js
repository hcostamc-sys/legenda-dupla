// qualidade.js — PURO (P43): qualidade da imagem do vídeo aberto.
// Quem troca é o gancho do app (v9), dentro do player. Ele manda a lista do vídeo, da melhor para a pior.

// Nomes do YouTube, da melhor para a pior (a mesma ordem de gancho.js).
const ORDEM = ['highres', 'hd2880', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'];
const posicao = (id) => ORDEM.indexOf(String(id).split(':')[0]);

/** Aviso do gancho → { video, pedida, atual, lista: [{ id, nome }] }, ou null se não for dele. */
export function lerQualidades(d) {
  if (!d || typeof d !== 'object' || d.ldQualidade !== true) return null;
  const texto = (v) => (typeof v === 'string' ? v.slice(0, 120) : '');
  const lista = (Array.isArray(d.lista) ? d.lista : [])
    .filter((o) => o && typeof o.id === 'string' && posicao(o.id) >= 0 && /^\d{3,4}p/.test(String(o.nome)))
    .map((o) => ({ id: texto(o.id), nome: texto(o.nome).slice(0, 24) }));
  return { video: texto(d.video), pedida: texto(d.pedida), atual: texto(d.atual), lista };
}

/** Id da opção que vale para a escolha ('melhor', 'auto' ou um id). Sem ela neste vídeo, a melhor abaixo. */
export function opcaoQueVale(lista, escolha) {
  if (escolha === 'auto') return 'auto';
  if (!lista.length) return '';
  if (escolha === 'melhor') return lista[0].id;
  const o = lista.find((x) => x.id === escolha) || lista.find((x) => posicao(x.id) >= posicao(escolha));
  return (o || lista[lista.length - 1]).id;
}

/** "Automático" e, com ele ligado, a resolução do momento, como no YouTube: "Automático (480p)". */
export function rotuloAutomatico(escolha, atual) {
  const p = escolha === 'auto' ? /^\d{3,4}p/.exec(atual || '') : null;
  return p ? `Automático (${p[0]})` : 'Automático';
}
