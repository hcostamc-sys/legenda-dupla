// armazenamento.js — IndexedDB (vídeos) e localStorage (ajustes). PLANO.md seção 11.
// Todo acesso fica em try/catch. Se o IndexedDB não abrir, guarda só na memória.

import { IDIOMAS_TRADUCAO } from './idiomas.js';

const BANCO = 'legenda-dupla';
const STORE = 'videos';
const CHAVE_AJUSTES = 'ld.ajustes';

// Versão 2 (22/11/2026): interface enxuta. Os ajustes antigos que saíram são ignorados.
// Versão 3 (22/11/2026): o sentido padrão do arraste foi invertido (esquerda avança); o
// "inverter" salvo antes valia para o sentido antigo, por isso volta ao padrão.
// Versão 4 (28/11/2026, P01): folga antes da fala com opções 0,18 / 0,3 / 0,45 e padrão 0,3; a folga
// salva antes (0,45 era o padrão antigo) volta uma vez ao novo padrão.
export const VERSAO_AJUSTES = 4;
export const AJUSTES_PADRAO = Object.freeze({
  versao: VERSAO_AJUSTES,
  idioma: 'auto', // idioma do vídeo, para a tradução automática e o cartão da palavra
  destino: 'pt', // idioma da tradução automática; 'nao' = não traduzir
  // false: a tradução segue o idioma do celular (app.js troca o destino ao abrir). true: a pessoa escolheu.
  destinoManual: false,
  inverterArraste: false,
  // Padrões de quem acabou de instalar (22/11/2026): tradução "mostrar sempre" e as falas em lista.
  modoTraducao: 'sempre', // sempre | pausado (só com o vídeo parado) | desligada
  modoLegenda: 'lista', // lista (anterior, atual e próxima) | uma (uma fala por vez)
  legendaTelaCheia: true, // P35: legenda por cima do vídeo em tela cheia ou deitado (em pé, a caixa sempre mostra)
  fonteL1: 19, // a linha 2 usa 85% deste tamanho
  velocidade: 1,
  // Folga máxima (s) antes da fala ao avançar, retroceder ou repetir (versão 20). Com silêncio curto
  // antes da fala, a folga é menor (vai para logo depois do fim da fala anterior).
  folgaFala: 0.3,
  // Pontuação melhorada (modelo baixado à parte): usar quando o pacote do idioma estiver no aparelho.
  pontuacaoModelo: true,
  // A explicação animada de como avançar e retroceder o vídeo (antes do vídeo) já foi marcada "não mostrar mais".
  gestosExplicados: false,
  // Voz mais clara (app Android, versão 24): quanto o fundo fica abaixo da voz enquanto alguém fala (dB) e
  // tratar sozinho todo vídeo novo.
  vozMargem: 12,
  vozAuto: false,
  // Limpeza da voz separada (versão 25): quanto o ruído e o eco podem cair, em dB (0 = desligada, 100 = máxima).
  vozLimpeza: 100,
});

const OPCOES = {
  idioma: ['auto', ...IDIOMAS_TRADUCAO],
  destino: [...IDIOMAS_TRADUCAO, 'nao'],
  modoTraducao: ['sempre', 'pausado', 'desligada'],
  modoLegenda: ['uma', 'lista'],
  folgaFala: [0.18, 0.3, 0.45], // igual a FOLGAS_MAX (legendas.js)
  vozMargem: [8, 12, 16, 22], // igual a MARGENS (voz.js)
  vozLimpeza: [0, 12, 100], // igual a LIMPEZAS (voz.js)
};
const FAIXAS = {
  fonteL1: [14, 32],
  velocidade: [0.25, 2],
};

/** Mistura ajustes salvos com os padrões, descartando tipos, opções e faixas inválidos. */
export function misturarAjustes(salvos) {
  const a = { ...AJUSTES_PADRAO };
  if (salvos && typeof salvos === 'object') {
    for (const k of Object.keys(AJUSTES_PADRAO)) {
      if (k === 'versao' || !(k in salvos)) continue;
      // O tamanho de letra da versão 1 (22 px) ficava grande demais no celular: volta ao novo padrão.
      if (k === 'fonteL1' && !(salvos.versao >= 2)) continue;
      if (k === 'inverterArraste' && !(salvos.versao >= 3)) continue;
      if (k === 'folgaFala' && !(salvos.versao >= 4)) continue;
      const v = salvos[k];
      if (typeof v !== typeof AJUSTES_PADRAO[k]) continue;
      if (typeof v === 'number' && !Number.isFinite(v)) continue;
      if (OPCOES[k] && !OPCOES[k].includes(v)) continue;
      if (FAIXAS[k] && (v < FAIXAS[k][0] || v > FAIXAS[k][1])) continue;
      a[k] = v;
    }
  }
  return a;
}

export function carregarAjustes() {
  try {
    const bruto = localStorage.getItem(CHAVE_AJUSTES);
    return misturarAjustes(bruto ? JSON.parse(bruto) : null);
  } catch {
    return { ...AJUSTES_PADRAO };
  }
}

export function salvarAjustes(ajustes) {
  try {
    localStorage.setItem(CHAVE_AJUSTES, JSON.stringify({ ...ajustes, versao: VERSAO_AJUSTES }));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- IndexedDB

let promessaBanco = null;
let soMemoria = false;
const memoria = new Map();
let pediuPersistencia = false;

function abrir() {
  if (promessaBanco) return promessaBanco;
  promessaBanco = new Promise((resolve) => {
    try {
      const req = indexedDB.open(BANCO, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { soMemoria = true; resolve(null); };
      req.onblocked = () => { soMemoria = true; resolve(null); };
    } catch {
      soMemoria = true;
      resolve(null);
    }
  });
  return promessaBanco;
}

/** true se o navegador não deixou usar o IndexedDB. */
export async function estaSoNaMemoria() {
  await abrir();
  return soMemoria;
}

function pedido(db, modo, fn) {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE, modo);
      const store = tx.objectStore(STORE);
      const req = fn(store);
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    } catch (e) {
      reject(e);
    }
  });
}

function pedirPersistencia() {
  if (pediuPersistencia) return;
  pediuPersistencia = true;
  try { navigator.storage?.persist?.().catch(() => {}); } catch { /* nada */ }
}

export async function salvarVideo(registro) {
  pedirPersistencia();
  const db = await abrir();
  if (!db) { memoria.set(registro.id, structuredClone(registro)); return true; }
  try {
    await pedido(db, 'readwrite', (s) => s.put(registro));
    return true;
  } catch {
    memoria.set(registro.id, structuredClone(registro));
    return false;
  }
}

export async function obterVideo(id) {
  const db = await abrir();
  if (!db) return memoria.get(id) || null;
  try {
    return (await pedido(db, 'readonly', (s) => s.get(id))) || memoria.get(id) || null;
  } catch {
    return memoria.get(id) || null;
  }
}

export async function listarVideos() {
  const db = await abrir();
  let lista = [];
  if (db) {
    try { lista = (await pedido(db, 'readonly', (s) => s.getAll())) || []; } catch { lista = []; }
  }
  const ids = new Set(lista.map((v) => v.id));
  for (const v of memoria.values()) if (!ids.has(v.id)) lista.push(v);
  lista.sort((a, b) => String(b.abertoEm || '').localeCompare(String(a.abertoEm || '')));
  return lista;
}

export async function apagarVideo(id) {
  memoria.delete(id);
  const db = await abrir();
  if (!db) return true;
  try { await pedido(db, 'readwrite', (s) => s.delete(id)); return true; } catch { return false; }
}

// ---------------------------------------------------------------- backup (11.3)

const RE_ID = /^[A-Za-z0-9_-]{11}$/;

function falasValidas(falas) {
  return Array.isArray(falas) && falas.every((f) => f && Number.isFinite(f.s) && Number.isFinite(f.e) && typeof f.t === 'string');
}

/** Confere a forma de um registro de vídeo. */
export function registroValido(v) {
  if (!v || typeof v !== 'object' || !RE_ID.test(v.id || '')) return false;
  if (!v.estudo || !falasValidas(v.estudo.falas) || !v.estudo.falas.length) return false;
  if (v.traducao != null && !falasValidas(v.traducao.falas)) return false;
  return true;
}

function limparRegistro(v) {
  return {
    id: v.id,
    titulo: typeof v.titulo === 'string' ? v.titulo : '',
    criadoEm: typeof v.criadoEm === 'string' ? v.criadoEm : new Date().toISOString(),
    abertoEm: typeof v.abertoEm === 'string' ? v.abertoEm : new Date(0).toISOString(),
    posicao: Number.isFinite(v.posicao) ? v.posicao : 0,
    estudo: {
      arquivo: String(v.estudo.arquivo || ''),
      falas: v.estudo.falas.map(({ s, e, t }) => ({ s, e, t })),
      ...(v.estudo.origem === 'youtube' ? { origem: 'youtube' } : {}),
    },
    traducao: v.traducao ? { arquivo: String(v.traducao.arquivo || ''), falas: v.traducao.falas.map(({ s, e, t }) => ({ s, e, t })) } : null,
    ajusteEstudo: Number.isFinite(v.ajusteEstudo) ? v.ajusteEstudo : 0,
    ajusteTraducao: Number.isFinite(v.ajusteTraducao) ? v.ajusteTraducao : 0,
    traducaoAuto: traducaoAutoValida(v.traducaoAuto),
  };
}

/** Cache da tradução automática: { para, mapa: { texto: tradução } }. Devolve null se inválido. */
function traducaoAutoValida(t) {
  if (!t || typeof t !== 'object' || typeof t.para !== 'string' || !t.mapa || typeof t.mapa !== 'object') return null;
  const mapa = {};
  for (const [k, v] of Object.entries(t.mapa)) if (typeof v === 'string') mapa[k] = v;
  return { para: t.para, mapa };
}

export async function montarBackup(ajustes) {
  return {
    versao: 1,
    exportadoEm: new Date().toISOString(),
    ajustes: { ...ajustes, versao: VERSAO_AJUSTES },
    videos: await listarVideos(),
  };
}

/**
 * Mescla um backup. Devolve { novos, existiam, invalidos, ajustes } ou lança Error com mensagem amigável.
 * Se o ID já existir, fica o registro com abertoEm mais recente.
 */
export async function importarBackup(dados) {
  if (!dados || typeof dados !== 'object' || dados.versao !== 1 || !Array.isArray(dados.videos)) {
    throw new Error('Esse arquivo não é um backup do Legenda Dupla.');
  }
  let novos = 0;
  let existiam = 0;
  let invalidos = 0;
  for (const bruto of dados.videos) {
    if (!registroValido(bruto)) { invalidos++; continue; }
    const v = limparRegistro(bruto);
    const atual = await obterVideo(v.id);
    if (atual) {
      existiam++;
      if (String(v.abertoEm) > String(atual.abertoEm || '')) await salvarVideo(v);
    } else {
      novos++;
      await salvarVideo(v);
    }
  }
  return { novos, existiam, invalidos, ajustes: dados.ajustes ? misturarAjustes(dados.ajustes) : null };
}

// ============================================================ chave do Tradutor com IA (P06)
// Fica fora de ld.ajustes: "Restaurar ajustes padrão" e o backup não mexem nela.
// { chave, ok (último teste aceito pelo Google), testadaEm }. Nunca vai para log nem para o repositório.
const CHAVE_IA = 'ld.chaveGemini';
const CHAVE_YOUTUBE = 'ld.chaveYoutube'; // P48: chave da YouTube Data API v3 (comentários), no mesmo formato

export const carregarChaveIA = () => lerChave(CHAVE_IA);
export const salvarChaveIA = (chave, ok) => gravarChave(CHAVE_IA, chave, ok);
export const apagarChaveIA = () => tirarChave(CHAVE_IA);
export const carregarChaveYoutube = () => lerChave(CHAVE_YOUTUBE);
export const salvarChaveYoutube = (chave, ok) => gravarChave(CHAVE_YOUTUBE, chave, ok);
export const apagarChaveYoutube = () => tirarChave(CHAVE_YOUTUBE);

function lerChave(nome) {
  try {
    const d = JSON.parse(localStorage.getItem(nome) || 'null');
    if (!d || typeof d.chave !== 'string' || !d.chave) return null;
    return { chave: d.chave, ok: d.ok === true, testadaEm: typeof d.testadaEm === 'string' ? d.testadaEm : '' };
  } catch {
    return null;
  }
}

function gravarChave(nome, chave, ok) {
  try {
    localStorage.setItem(nome, JSON.stringify({ chave, ok: ok === true, testadaEm: new Date().toISOString() }));
    return true;
  } catch {
    return false;
  }
}

function tirarChave(nome) {
  try { localStorage.removeItem(nome); } catch { /* nada */ }
}

// ---------------------------------------------------------------- tempo assistido (P08)
// localStorage `ld.tempoAssistido` = { 'AAAA-MM-DD': segundos }, pelo dia do celular. Fica fora de `ld.ajustes`:
// "Restaurar ajustes padrão" não zera.
const CHAVE_TEMPO = 'ld.tempoAssistido';

/** 'AAAA-MM-DD' do dia local da data. */
export function chaveDia(data) {
  const d2 = (n) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${d2(data.getMonth() + 1)}-${d2(data.getDate())}`;
}

export function carregarTempoAssistido() {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE_TEMPO) || '{}');
    const dias = {};
    if (d && typeof d === 'object') {
      for (const [k, v] of Object.entries(d)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(v) && v > 0) dias[k] = v;
      }
    }
    return dias;
  } catch {
    return {};
  }
}

/** Soma segundos ao dia de `quando` (padrão: agora) e grava. */
export function somarTempoAssistido(segundos, quando = new Date()) {
  if (!Number.isFinite(segundos) || segundos <= 0) return;
  const dias = carregarTempoAssistido();
  const k = chaveDia(quando);
  dias[k] = Math.round(((dias[k] || 0) + segundos) * 10) / 10;
  try { localStorage.setItem(CHAVE_TEMPO, JSON.stringify(dias)); } catch { /* nada */ }
}

/** PURO: total, hoje, semana atual (segunda a domingo), mês atual e ano atual, em segundos. */
export function totaisPorPeriodo(dias, agora = new Date()) {
  const hoje = chaveDia(agora);
  const seg = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - ((agora.getDay() + 6) % 7));
  const dom = new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + 6);
  const ini = chaveDia(seg);
  const fim = chaveDia(dom);
  const mes = hoje.slice(0, 8); // 'AAAA-MM-'
  const ano = hoje.slice(0, 5); // 'AAAA-'
  const r = { total: 0, hoje: 0, semana: 0, mes: 0, ano: 0 };
  for (const [k, v] of Object.entries(dias || {})) {
    if (!Number.isFinite(v) || v <= 0) continue;
    r.total += v;
    if (k === hoje) r.hoje += v;
    if (k >= ini && k <= fim) r.semana += v;
    if (k.startsWith(mes)) r.mes += v;
    if (k.startsWith(ano)) r.ano += v;
  }
  return r;
}

/** PURO: "2 h 15 min", "3 h", "45 min"; menos de 1 min = "0 min". */
export function formatarTempoAssistido(segundos) {
  const min = Math.floor((Number.isFinite(segundos) && segundos > 0 ? segundos : 0) / 60);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// ---------------------------------------------------------------- P47: comentários já lidos
// Banco à parte: a leitura é só um atalho (dá para ler de novo) e não entra no backup nem mexe nos vídeos.
const BANCO_LEITURAS = 'ld-leituras';
const LEITURAS_MAX = 8;
const LEITURA_VALE_MS = 3 * 24 * 3600 * 1000;

function comLeituras(fn) {
  return new Promise((resolve) => {
    let req;
    try { req = indexedDB.open(BANCO_LEITURAS, 1); } catch { resolve(null); return; }
    req.onupgradeneeded = () => req.result.createObjectStore('leituras', { keyPath: 'id' }).createIndex('em', 'em');
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      const fim = (v) => { db.close(); resolve(v); };
      try {
        const tx = db.transaction('leituras', 'readwrite');
        const r = fn(tx.objectStore('leituras'));
        tx.oncomplete = () => fim(r?.result ?? null);
        tx.onerror = tx.onabort = () => fim(null);
      } catch { fim(null); }
    };
  });
}

/** Guarda a leitura dos comentários de um vídeo: { id, em, total, completo, proxima, falhas, lista }. Ficam as mais novas. */
export function guardarLeitura(leitura) {
  return comLeituras((store) => {
    store.put(leitura);
    let n = 0;
    const c = store.index('em').openKeyCursor(null, 'prev');
    c.onsuccess = () => {
      const k = c.result;
      if (!k) return;
      if (++n > LEITURAS_MAX) store.delete(k.primaryKey);
      k.continue();
    };
  });
}

/** Leitura guardada do vídeo, ou null (nenhuma, velha demais ou o navegador não deixou). */
export async function obterLeitura(id, agora = Date.now()) {
  const l = await comLeituras((store) => store.get(id));
  return l && Array.isArray(l.lista) && l.lista.length && agora - l.em < LEITURA_VALE_MS ? l : null;
}
