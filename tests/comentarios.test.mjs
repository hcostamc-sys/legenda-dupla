import assert from 'node:assert/strict';
import test from 'node:test';
import { abreviarNumero, tituloComentarios, dataRelativa, textoEstadoComentarios, dataCurta, inicialAutor, corAutor, CORES_AUTOR } from '../js/comentarios.js';

test('abreviarNumero segue o jeito do YouTube (corta, não arredonda)', () => {
  assert.equal(abreviarNumero(0), '0');
  assert.equal(abreviarNumero(999), '999');
  assert.equal(abreviarNumero(1000), '1 mil');
  assert.equal(abreviarNumero(1299), '1,2 mil');
  assert.equal(abreviarNumero(2300), '2,3 mil');
  assert.equal(abreviarNumero(9999), '9,9 mil');
  assert.equal(abreviarNumero(15432), '15 mil');
  assert.equal(abreviarNumero(120999), '120 mil');
  assert.equal(abreviarNumero(1234567), '1,2 mi');
  assert.equal(abreviarNumero(25000000), '25 mi');
  assert.equal(abreviarNumero(-1), '');
  assert.equal(abreviarNumero(NaN), '');
});

test('tituloComentarios', () => {
  assert.equal(tituloComentarios(1), '1 comentário');
  assert.equal(tituloComentarios(1234), '1.234 comentários');
  assert.equal(tituloComentarios(-1), 'Comentários');
});

test('dataRelativa', () => {
  const agora = Date.UTC(2026, 11, 8);
  assert.equal(dataRelativa(0, agora), '');
  assert.equal(dataRelativa(agora - 30e3, agora), 'agora');
  assert.equal(dataRelativa(agora - 3600e3, agora), 'há 1 hora');
  assert.equal(dataRelativa(agora - 3 * 86400e3, agora), 'há 3 dias');
  assert.equal(dataRelativa(agora - 40 * 86400e3, agora), 'há 1 mês');
  assert.equal(dataRelativa(agora - 800 * 86400e3, agora), 'há 2 anos');
});

test('textoEstadoComentarios', () => {
  assert.equal(textoEstadoComentarios('desativados'), 'Comentários desativados');
  assert.equal(textoEstadoComentarios('ok'), '');
});

test('P22: dataCurta escreve como o YouTube no celular', () => {
  const agora = Date.UTC(2026, 11, 9, 12);
  const antes = (s) => agora - s * 1000;
  assert.equal(dataCurta(0, agora), '');
  assert.equal(dataCurta(antes(30), agora), 'agora');
  assert.equal(dataCurta(antes(5 * 60), agora), 'há 5 min');
  assert.equal(dataCurta(antes(20 * 3600), agora), 'há 20 h');
  assert.equal(dataCurta(antes(86400), agora), 'há 1 dia');
  assert.equal(dataCurta(antes(3 * 86400), agora), 'há 3 dias');
  assert.equal(dataCurta(antes(14 * 86400), agora), 'há 2 sem.');
  assert.equal(dataCurta(antes(31 * 86400), agora), 'há 1 mês');
  assert.equal(dataCurta(antes(95 * 86400), agora), 'há 3 meses');
  assert.equal(dataCurta(antes(400 * 86400), agora), 'há 1 ano');
  assert.equal(dataCurta(antes(800 * 86400), agora), 'há 2 anos');
});

test('P22: inicial e cor do círculo do autor', () => {
  assert.equal(inicialAutor('@thiLam86A'), 'T');
  assert.equal(inicialAutor('@élio'), 'É');
  assert.equal(inicialAutor('@_42x'), '4');
  assert.equal(inicialAutor(''), '?');
  assert.equal(corAutor('@ana'), corAutor('@ana'));
  assert.ok(CORES_AUTOR.includes(corAutor('@qualquer')));
  assert.ok(CORES_AUTOR.includes(corAutor('')));
});

// ============================================================ P23: busca nos comentários
import {
  normalizarBusca, palavrasBusca, buscarSimples, trechoComDestaque, lotesBusca, juntarAchados, ordenarAchados,
} from '../js/comentarios.js';
import { lerBuscaIA, montarPedidoBusca, buscarComentariosIA, trechoNoComentario } from '../js/traducao.js';

const juntar = (pedacos) => pedacos.map((p) => (p.destaque ? `[${p.t}]` : p.t)).join('');

test('normalizarBusca tira acentos e maiúsculas e mapeia de volta ao texto original', () => {
  const { norm, mapa } = normalizarBusca('Ação É');
  assert.equal(norm, 'acao e');
  assert.equal(mapa.length, norm.length + 1);
  assert.equal(mapa[2], 2); // "c" de "ç"
  assert.equal(mapa[5], 5); // "e" de "É"
  // letras fora do plano básico (emoji ocupa 2 posições no texto original)
  const e = normalizarBusca('😀Olá');
  assert.equal(e.norm, '😀ola');
  assert.equal(e.mapa[e.norm.indexOf('o')], 2);
  assert.deepEqual(palavrasBusca('  Café, PÃO!  '), ['cafe', 'pao']);
  assert.deepEqual(palavrasBusca('!!!'), []);
});

test('buscarSimples: todas as palavras, sem acento; frase inteira = nível 0', () => {
  const lista = [
    { texto: 'Que música linda' },
    { texto: 'A MUSICA é linda demais' },
    { texto: 'linda, a música!' },
    { texto: 'nada a ver' },
    { texto: '' },
    null,
  ];
  assert.deepEqual(buscarSimples(lista, 'musica'), [{ i: 0, nivel: 0 }, { i: 1, nivel: 0 }, { i: 2, nivel: 0 }]);
  assert.deepEqual(buscarSimples(lista, 'música linda'), [{ i: 0, nivel: 0 }, { i: 1, nivel: 1 }, { i: 2, nivel: 1 }]);
  // "a" (curta) só vale como palavra inteira: "música linda" não tem o "a" sozinho
  assert.deepEqual(buscarSimples(lista, 'linda, a música'), [{ i: 1, nivel: 1 }, { i: 2, nivel: 0 }]);
  assert.deepEqual(buscarSimples(lista, '   '), []);
  assert.deepEqual(buscarSimples(null, 'x'), []);
});

test('buscarSimples: palavra inteira ou com outro final, nunca no meio de outra (P50)', () => {
  const lista = [
    'you are basically an AI yourself. Parroting whatever you heard',
    'We need to let China do whatever they will do with Taiwan',
    'Hate the CCP but Taiwan is China',
    'I hated it',
    'haters gonna HATE!',
    'whatever, I hate it',
    'I love it, haters',
  ].map((texto) => ({ texto }));
  assert.deepEqual(buscarSimples(lista, 'Hate'), [
    { i: 2, nivel: 0 }, { i: 3, nivel: 1 }, { i: 4, nivel: 0 }, { i: 5, nivel: 0 }, { i: 6, nivel: 1 },
  ]);
  const acha = (texto, busca) => buscarSimples([{ texto }], busca).map((a) => a.nivel);
  assert.deepEqual(acha('Que corrida!', 'corr'), [1]);
  assert.deepEqual(acha('ódio', 'odio'), [0]);
  assert.deepEqual(acha('whatever', 'ever'), []); // nem no fim
  // 3 letras: inteira ou no plural
  for (const t of ['my car', "the car's door"]) assert.deepEqual(acha(t, 'car'), [0], t);
  assert.deepEqual(acha('two cars', 'car'), [1]);
  assert.deepEqual(acha('two boxes', 'box'), [1]);
  for (const t of ['I care', 'carry on', 'she cares', 'scar', 'Oscar']) assert.deepEqual(acha(t, 'car'), [], t);
  // 1 ou 2 letras: só inteira
  assert.deepEqual(acha('nos vemos', 'no'), []);
  // frase: igual primeiro; com outro final, depois
  assert.deepEqual(acha('I hate you all', 'hate you'), [0]);
  assert.deepEqual(acha('I hated your song', 'hate your'), [1]);
  assert.deepEqual(acha('whatever you say', 'hate you'), []);
  // escrita sem espaços: em qualquer lugar, como antes
  assert.deepEqual(acha('我爱中国人民', '中国人'), [0]);
});

test('trechoComDestaque: destaca no texto original, com acentos', () => {
  assert.equal(juntar(trechoComDestaque('Que Música linda, música boa', 'musica')), 'Que [Música] linda, [música] boa');
  assert.equal(juntar(trechoComDestaque('sem nada', 'xyz')), 'sem nada');
  assert.equal(juntar(trechoComDestaque('sem busca', '')), 'sem busca');
  // palavras que se encostam viram um destaque só
  assert.equal(juntar(trechoComDestaque('abcdef', 'abcd abcde')), '[abcde]f');
  // P50: nada marcado no meio de outra palavra; o corte procura a palavra que vale
  assert.equal(juntar(trechoComDestaque('whatever, I hate haters', 'hate')), 'whatever, I [hate] [hate]rs');
  assert.ok(juntar(trechoComDestaque(`whatever ${'x '.repeat(200)}hate`, 'hate', 100)).endsWith('[hate]'));
  // palavra curta: só inteira
  assert.equal(juntar(trechoComDestaque('a casa da avó', 'a')), '[a] casa da avó');
});

test('trechoComDestaque: texto longo corta perto do achado, com reticências', () => {
  const longo = `${'palavra '.repeat(60)}achado no fim ${'mais '.repeat(40)}`;
  const t = juntar(trechoComDestaque(longo, 'achado', 120));
  assert.ok(t.startsWith('…palavra'), t);
  assert.ok(t.includes('[achado]'), t);
  assert.ok(t.endsWith('…'), t);
  assert.ok(t.length <= 120 + 6, t.length);
  // achado no começo: corta só o fim
  const c = juntar(trechoComDestaque(`achado ${'x '.repeat(200)}`, 'achado', 100));
  assert.ok(c.startsWith('[achado]'), c);
  assert.ok(c.endsWith('…'), c);
  // sem achado (resultado da IA): começo do texto
  const s = juntar(trechoComDestaque('y '.repeat(200), 'zzz', 100));
  assert.ok(s.startsWith('y y'), s);
  assert.ok(s.endsWith('…'), s);
});

test('lotesBusca: limite de itens e de caracteres, corte e posições originais', () => {
  const lista = [{ texto: 'a' }, { texto: '' }, { texto: '  b\n c ' }, { texto: 'd'.repeat(10) }, { texto: 'e' }];
  const lotes = lotesBusca(lista, { maxItens: 2, maxCar: 100, corte: 5 });
  assert.deepEqual(lotes, [[{ i: 0, t: 'a' }, { i: 2, t: 'b c' }], [{ i: 3, t: 'ddddd…' }, { i: 4, t: 'e' }]]);
  const porCar = lotesBusca([{ texto: 'aaaa' }, { texto: 'bbbb' }, { texto: 'cccc' }], { maxItens: 99, maxCar: 8, corte: 99 });
  assert.equal(porCar.length, 2);
  assert.deepEqual(porCar[1], [{ i: 2, t: 'cccc' }]);
  assert.deepEqual(lotesBusca([]), []);
  assert.deepEqual(lotesBusca(null), []);
  // padrão: 1000 comentários curtos = 5 lotes de 200
  assert.equal(lotesBusca(Array.from({ length: 1000 }, () => ({ texto: 'oi' }))).length, 5);
});

test('juntarAchados fica com o menor nível; ordenarAchados = nível e depois a ordem da lista', () => {
  const m = new Map();
  juntarAchados(m, [5, 1], 2);
  juntarAchados(m, [5, 9], 1);
  juntarAchados(m, [3, -1, 2.5, 'x'], 0);
  juntarAchados(m, [3], 2);
  assert.deepEqual([...m].sort((a, b) => a[0] - b[0]), [[1, 2], [3, 0], [5, 1], [9, 1]]);
  assert.deepEqual(ordenarAchados(m), [3, 5, 9, 1]);
  // P44: com peso (curtidas), o maior primeiro no mesmo nível; empate = ordem da lista
  assert.deepEqual(ordenarAchados(m, (i) => ({ 9: 50, 1: 999 })[i] || 0), [3, 9, 5, 1]);
});

test('P32 trechoNoComentario: sem acento, caixa e pontuação; palavras inteiras; reticências; curto demais não vale', () => {
  const c = 'Minha parte favorita é quando ele fala do CAFÉ da manhã!! 😂';
  assert.equal(trechoNoComentario('quando ele fala do café', c), true);
  assert.equal(trechoNoComentario('Quando ele, fala do cafe', c), true);
  assert.equal(trechoNoComentario('minha parte ... do café', c), true);
  assert.equal(trechoNoComentario('minha parte… do café', c), true);
  assert.equal(trechoNoComentario('do café ... minha parte', c), false); // fora de ordem
  assert.equal(trechoNoComentario('quando ela fala do café', c), false); // palavra trocada
  assert.equal(trechoNoComentario('ando ele fa', c), false); // pedaço de palavra
  assert.equal(trechoNoComentario('do', c), false); // curto demais
  assert.equal(trechoNoComentario('😂', c), false);
  assert.equal(trechoNoComentario('', c), false);
  assert.equal(trechoNoComentario('lol', 'LOL'), true); // comentário curto: o trecho pode ser ele inteiro
  assert.equal(trechoNoComentario('おもしろい', 'この動画はおもしろいです'), true); // escrita sem espaço
  assert.equal(trechoNoComentario('2:31 bin Laden', '2:31 Bin Laden was found here'), true);
});

test('P32 lerBuscaIA: trecho certo, do vizinho, inexistente, nota 1, fora do lote e repetido', () => {
  const lote = [
    { i: 10, t: 'Primeiro comentário sobre gatos fofos' },
    { i: 11, t: 'Quem veio pelo TikTok?' },
    { i: 12, t: 'O gato preto no minuto 3 é o melhor' },
    { i: 13, t: 'Adoro a música do final' },
    { i: 14, t: 'Meu cachorro latiu vendo isso' },
  ];
  const resp = JSON.stringify({ achados: [
    { n: 2, trecho: 'o gato preto no minuto', tipo: 'igual', nota: 3 }, // certo
    { n: 1, trecho: 'gatos fofos', tipo: 'igual', nota: 3 }, // número trocado: o trecho está no 0
    { n: 3, trecho: 'gatos são independentes', tipo: 'relacionado', nota: 3 }, // trecho inventado
    { n: 4, trecho: 'meu cachorro latiu', tipo: 'relacionado', nota: 1 }, // nota 1
    { n: 9, trecho: 'qualquer coisa aqui', tipo: 'igual', nota: 3 }, // fora do lote
    { n: 2, trecho: 'é o melhor', tipo: 'relacionado', nota: 2 }, // repetido: fica o nível menor
    { n: '4', trecho: 'cachorro latiu vendo isso', tipo: 'relacionado', nota: 2 },
  ] });
  const r = lerBuscaIA(resp, lote);
  assert.deepEqual(r.achados, [{ n: 0, nivel: 1 }, { n: 2, nivel: 1 }, { n: 4, nivel: 3 }]);
  assert.deepEqual(r.itens.map((x) => [x.conferencia, x.final]), [
    ['certo', 2], ['vizinho', 0], ['trecho', -1], ['nota', -1], ['numero', -1], ['repetido', 2], ['certo', 4],
  ]);
});

test('P32 lerBuscaIA: relacionado nota 3 = nível 2, nota 2 = nível 3; sem nota = 2; tipo em inglês', () => {
  const lote = [{ i: 0, t: 'a história do Egito antigo' }, { i: 1, t: 'as pirâmides de Gizé são incríveis' }, { i: 2, t: 'faraós e múmias me assustam' }];
  const r = lerBuscaIA(JSON.stringify({ achados: [
    { n: 1, trecho: 'as pirâmides de Gizé', tipo: 'relacionado', nota: 3 },
    { n: 2, trecho: 'faraós e múmias', tipo: 'relacionado' },
    { n: 0, trecho: 'história do Egito antigo', tipo: 'same', nota: '3' },
  ] }), lote);
  assert.deepEqual(r.achados, [{ n: 0, nivel: 1 }, { n: 1, nivel: 2 }, { n: 2, nivel: 3 }]);
});

test('P32 lerBuscaIA: resposta antiga só com números é descartada (não dá para conferir); resposta ruim = null', () => {
  const lote = [{ i: 0, t: 'meu gato' }, { i: 1, t: 'outro gato' }];
  const r = lerBuscaIA('{"iguais":[0],"relacionados":[1]}', lote);
  assert.deepEqual(r.achados, []);
  assert.deepEqual(r.itens.map((x) => x.conferencia), ['trecho', 'trecho']);
  assert.deepEqual(lerBuscaIA('```json\n{"achados":[]}\n```', lote), { achados: [], itens: [] });
  assert.equal(lerBuscaIA('{"outra":1}', lote), null);
  assert.equal(lerBuscaIA('não sei', lote), null);
  assert.equal(lerBuscaIA('', lote), null);
});

test('montarPedidoBusca numera o lote a partir de 0 entre colchetes, uma linha por comentário', () => {
  const p = montarPedidoBusca(' gatos ', [{ i: 7, t: 'meu gato' }, { i: 9, t: '2:31 dois\nlinhas' }]);
  assert.equal(p, 'QUERY: gatos\nCOMMENTS:\n[0] meu gato\n[1] 2:31 dois linhas');
});

test('buscarComentariosIA devolve posições da lista inteira, confere o trecho e tenta de novo 1 vez se a rede falha', async () => {
  const original = globalThis.fetch;
  let chamadas = 0;
  try {
    globalThis.fetch = async (url, op) => {
      chamadas++;
      if (chamadas === 1) throw new TypeError('Failed to fetch');
      const corpo = JSON.parse(op.body);
      assert.match(corpo.input, /QUERY: gato/);
      assert.match(corpo.input, /\[1\] o gato dormiu/);
      assert.ok(corpo.response_format.schema.properties.achados);
      const texto = JSON.stringify({ achados: [
        { n: 1, trecho: 'o gato dormiu', tipo: 'igual', nota: 3 },
        { n: 0, trecho: 'um gato inventado', tipo: 'relacionado', nota: 3 },
      ] });
      return { ok: true, status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'text', text: texto }] }] }) };
    };
    const lote = [{ i: 10, t: 'cachorro' }, { i: 12, t: 'o gato dormiu no sofá' }];
    const r = await buscarComentariosIA('chave', 'gato', lote, undefined, { espera: 1 });
    assert.equal(r.ok, true);
    assert.deepEqual(r.achados, [{ i: 12, nivel: 1 }]);
    assert.deepEqual(r.itens.map((x) => [x.conferencia, x.apontado, x.usado]), [['certo', 12, 12], ['trecho', 10, -1]]);
    assert.ok(Number.isFinite(r.ms));
    assert.equal(chamadas, 2);
    // chave recusada: não tenta de novo
    chamadas = 0;
    globalThis.fetch = async () => { chamadas++; return { ok: false, status: 403, json: async () => ({}) }; };
    const e = await buscarComentariosIA('chave', 'gato', lote, undefined, { espera: 1 });
    assert.equal(e.ok, false);
    assert.equal(e.motivo, 'chave');
    assert.equal(chamadas, 1);
  } finally {
    globalThis.fetch = original;
  }
});

// ---------------------------------------------------------------- P26: curtir e escrever com a conta
import {
  proximaCurtida, textoCurtidas, textoInicialResposta, podeEnviarComentario, textoErroAcao, LIMITE_COMENTARIO,
} from '../js/comentarios.js';

test('P26 proximaCurtida: curtir e não curtir alternam, e um troca o outro', () => {
  assert.deepEqual(proximaCurtida('', 'curtir'), { tipo: 'curtir', depois: 'curti' });
  assert.deepEqual(proximaCurtida('curti', 'curtir'), { tipo: 'tirarCurtida', depois: '' });
  assert.deepEqual(proximaCurtida('naoCurti', 'curtir'), { tipo: 'curtir', depois: 'curti' });
  assert.deepEqual(proximaCurtida('', 'naoCurtir'), { tipo: 'naoCurtir', depois: 'naoCurti' });
  assert.deepEqual(proximaCurtida('naoCurti', 'naoCurtir'), { tipo: 'tirarNaoCurtir', depois: '' });
  assert.deepEqual(proximaCurtida('curti', 'naoCurtir'), { tipo: 'naoCurtir', depois: 'naoCurti' });
});

test('P26 textoCurtidas: +1 ao curtir, −1 ao tirar, pela curtida que a conta já tinha', () => {
  assert.equal(textoCurtidas(0, '', '', ''), '');
  assert.equal(textoCurtidas(0, '', '', 'curti'), '1');
  assert.equal(textoCurtidas(12, '', '', 'curti'), '13');
  assert.equal(textoCurtidas(12, '', '', 'naoCurti'), '12'); // não curtir não mostra número
  assert.equal(textoCurtidas(13, '', 'curti', ''), '12'); // a conta já tinha curtido e tirou
  assert.equal(textoCurtidas(13, '', 'curti', 'curti'), '13');
  assert.equal(textoCurtidas(1, '', 'curti', ''), ''); // só a curtida da conta: some o número
  assert.equal(textoCurtidas(1, '', 'curti', 'naoCurti'), '');
  assert.equal(textoCurtidas(999, '', '', 'curti'), '1 mil');
  assert.equal(textoCurtidas(1200, '1,2 mil', '', 'curti'), '1,2 mil'); // abreviado não muda
  assert.equal(textoCurtidas(1200, '1,2 mil', 'curti', ''), '1,2 mil'); // nem ao tirar (seria "1,1 mil" sem saber)
  assert.equal(textoCurtidas(1000, '1 mil', 'curti', 'naoCurti'), '1 mil');
});

test('P26 textoCurtidas: sem o número exato, o texto do YouTube fica como veio', () => {
  assert.equal(textoCurtidas(-1, '1,2 mil', '', 'curti'), '1,2 mil');
  assert.equal(textoCurtidas(undefined, '15 mil', 'curti', ''), '15 mil');
  assert.equal(textoCurtidas(-1, '', '', 'curti'), '1');
  assert.equal(textoCurtidas(null, '', '', ''), '');
});

test('P26 textoInicialResposta: "@autor " com espaço no fim', () => {
  assert.equal(textoInicialResposta('@maestrosdaia'), '@maestrosdaia ');
  assert.equal(textoInicialResposta(' @maestrosdaia '), '@maestrosdaia ');
  assert.equal(textoInicialResposta('Fulano'), '@Fulano ');
  assert.equal(textoInicialResposta(''), '');
  assert.equal(textoInicialResposta(undefined), '');
});

test('P26 podeEnviarComentario: vazio, só espaços, só o "@autor " ou longo demais não vai', () => {
  assert.equal(podeEnviarComentario(''), false);
  assert.equal(podeEnviarComentario('   \n '), false);
  assert.equal(podeEnviarComentario('Ótimo vídeo'), true);
  assert.equal(podeEnviarComentario('@maestrosdaia ', '@maestrosdaia '), false);
  assert.equal(podeEnviarComentario('@maestrosdaia', '@maestrosdaia '), false);
  assert.equal(podeEnviarComentario('@maestrosdaia obrigado!', '@maestrosdaia '), true);
  assert.equal(podeEnviarComentario('obrigado!', '@maestrosdaia '), true); // apagou o @ e escreveu
  assert.equal(podeEnviarComentario('a'.repeat(LIMITE_COMENTARIO)), true);
  assert.equal(podeEnviarComentario('a'.repeat(LIMITE_COMENTARIO + 1)), false);
});

test('P26 textoErroAcao: "sem internet" só com o celular sem rede', () => {
  assert.match(textoErroAcao('semConta'), /botão Entrar da tela inicial/);
  assert.match(textoErroAcao('appAntigo'), /Atualize o app/);
  assert.match(textoErroAcao('semFicha'), /não liberou/);
  assert.match(textoErroAcao('recusado'), /recusou/);
  assert.match(textoErroAcao('semInternet', false), /^Sem internet/);
  assert.doesNotMatch(textoErroAcao('semInternet', true), /Sem internet/);
  assert.match(textoErroAcao('erro', true), /Não foi possível/);
  assert.match(textoErroAcao('erro', true, true), /pode ter publicado/);
});

test('P44: textos da leitura completa', async () => {
  const { textoLendo, textoLido, leituraBate, textoLeituraParada } = await import('../js/comentarios.js');
  const pedir = ' Pesquise uma palavra, frase ou assunto.';
  assert.equal(textoLendo(0, -1), 'Lendo comentários…');
  assert.equal(textoLendo(0, 6746), 'Lendo 6.746 comentários…');
  assert.equal(textoLendo(2300, 6746), 'Lendo comentários… 2.300 de 6.746');
  assert.equal(textoLendo(2300, -1), 'Lendo comentários… 2.300');
  assert.equal(textoLendo(6750, 6746), 'Lendo comentários… 6.750'); // chegaram comentários durante a leitura
  const lido = (o) => textoLido({ completo: true, falhas: 0, ...o });
  assert.equal(lido({ lidos: 6746, total: 6746 }), `Todos os 6.746 comentários lidos.${pedir}`);
  assert.equal(lido({ lidos: 20, total: -1 }), `Todos os 20 comentários lidos.${pedir}`);
  assert.equal(lido({ lidos: 1, total: 1 }), `1 comentário lido.${pedir}`);
  assert.equal(lido({ lidos: 6700, total: 6746 }), `Lidos 6.700 comentários, todos os que o YouTube mostra (ele conta 6.746).${pedir}`);
  // O caso do print: a lista acabou cedo, e o app não pode dizer que leu tudo
  assert.equal(leituraBate(2102, 6746), false);
  assert.equal(lido({ lidos: 2102, total: 6746 }), `Lidos 2.102 de 6.746 comentários: o YouTube encerrou a lista antes do fim.${pedir}`);
  assert.equal(lido({ lidos: 6700, total: 6746, falhas: 2 }), `Lidos 6.700 de 6.746 comentários; faltaram as respostas de 2.${pedir}`);
  assert.equal(lido({ lidos: 2300, total: 6746, completo: false }), `Lidos 2.300 de 6.746 comentários.${pedir}`);
  assert.equal(lido({ lidos: 0, total: 0 }), 'Ainda não há comentários neste vídeo.');
  assert.match(textoLeituraParada('recusado'), /Espere alguns minutos/);
  assert.match(textoLeituraParada('outra coisa'), /continuar de onde parou/);
});

// ---------------------------------------------------------------- P45: resultados durante a leitura

test('lotesNovos: segura o lote incompleto até a leitura acabar, sem repetir nem pular comentário', async () => {
  const { lotesNovos } = await import('../js/comentarios.js');
  const lim = { maxItens: 3, maxCar: 1000, corte: 99 };
  const lista = Array.from({ length: 5 }, (_, i) => ({ texto: `t${i}` }));
  let r = lotesNovos(lista, 0, false, lim);
  assert.deepEqual([r.lotes.map((l) => l.map((x) => x.i)), r.ate], [[[0, 1, 2]], 3]);
  assert.deepEqual(lotesNovos(lista, 3, false, lim), { lotes: [], ate: 3 });
  lista.push({ texto: '' }, { texto: 't6' }, { texto: 't7' });
  r = lotesNovos(lista, 3, false, lim); // o vazio não conta
  assert.deepEqual([r.lotes.map((l) => l.map((x) => x.i)), r.ate], [[[3, 4, 6]], 7]);
  r = lotesNovos(lista, r.ate, true, lim);
  assert.deepEqual([r.lotes, r.ate], [[[{ i: 7, t: 't7' }]], 8]);
  assert.deepEqual(lotesNovos(lista, 8, true, lim), { lotes: [], ate: 8 });
  assert.deepEqual(lotesNovos([], 0, false, lim), { lotes: [], ate: 0 });
});

test('somarOrdem: o que está na tela fica no lugar e os novos vão para o fim, já ordenados', async () => {
  const { somarOrdem } = await import('../js/comentarios.js');
  const m = new Map([[4, 1], [2, 0], [9, 0], [7, 0]]);
  assert.deepEqual(somarOrdem([], m, (i) => i), [9, 7, 2, 4]);
  assert.deepEqual(somarOrdem([4, 2], m, (i) => i), [4, 2, 9, 7]);
  assert.deepEqual(somarOrdem([4, 2, 9, 7], m), [4, 2, 9, 7]);
});

test('textoLendoBusca: achados até agora e andamento da leitura', async () => {
  const { textoLendoBusca } = await import('../js/comentarios.js');
  assert.equal(textoLendoBusca(0, 2273, 6748), 'Nenhum resultado até agora · lidos 2.273 de 6.748');
  assert.equal(textoLendoBusca(1, 2273, 6748), '1 resultado · lidos 2.273 de 6.748');
  assert.equal(textoLendoBusca(1200, 2273, -1), '1.200 resultados · lidos 2.273');
});

// ---------------------------------------------------------------- P46: ordem da fila da IA

test('primeirosDaFila: os de palavras parentes na frente, sem sumir nem repetir ninguém', async () => {
  const { primeirosDaFila } = await import('../js/comentarios.js');
  const textos = ['nada', 'shunt antigo', 'um caçador ali', 'nada', 'they are HUNTING us', 'submarine hunters', 'nada', 'Кто охотник'];
  const fila = [textos.slice(0, 4), textos.slice(4)].map((l, k) => l.map((t, n) => ({ i: k * 4 + n, t })));
  const pos = (lotes) => lotes.map((l) => l.map((x) => x.i));
  assert.deepEqual(pos(primeirosDaFila(fila, ['hunt', 'Caçador', 'охотник'])), [[4, 5, 2, 7], [0, 1, 3], [6]]);
  assert.deepEqual(pos(primeirosDaFila(fila, ['hunt', 'caçador'], { max: 2 })), [[4, 5], [0, 1, 2, 3], [6, 7]]);
  assert.deepEqual(pos(primeirosDaFila(fila, ['hunt', 'caçador'], { maxItens: 2 })), [[4, 5], [2], [0, 1, 3], [6, 7]]);
  assert.equal(primeirosDaFila(fila, ['baleia', '', '!!']), fila); // nada achado: a fila de antes
  assert.equal(primeirosDaFila(fila, []), fila);
  assert.deepEqual(pos(primeirosDaFila([[{ i: 0, t: 'nada' }], [{ i: 1, t: '这是猎人吗' }]], ['猎人'])), [[1], [0]]);
});

test('lerTermosIA: aproveita só textos, sem repetir, até 30', async () => {
  const { lerTermosIA } = await import('../js/traducao.js');
  assert.deepEqual(lerTermosIA('{"termos":["Hunting","hunting ","caçador",5,null,"a","猎人","sub hunter"]}'), ['hunting', 'cacador', '猎人', 'sub hunter']);
  assert.deepEqual(lerTermosIA('{"achados":[]}'), []);
  assert.deepEqual(lerTermosIA('não sei'), []);
  assert.equal(lerTermosIA(JSON.stringify({ termos: Array.from({ length: 50 }, (_, i) => `termo${i}`) })).length, 30);
});

test('textoBuscaIA: diz que a palavra igual já foi conferida e até onde a IA chegou', async () => {
  const { textoBuscaIA } = await import('../js/comentarios.js');
  const t = (o) => textoBuscaIA({ busca: 'Hunter', achados: 0, vistos: 800, total: 3747, ...o });
  assert.equal(t({}), 'Nenhum comentário com “Hunter”. A IA procura os relacionados: 800 de 3.747…');
  assert.match(t({ pausa: true }), /800 de 3\.747… Pausa curta/);
  assert.equal(t({ achados: 1 }), '1 resultado · IA: 800 de 3.747…');
  assert.equal(t({ achados: 1200, pausa: true }), '1.200 resultados · IA em pausa: 800 de 3.747…');
});

// ---------------------------------------------------------------- P47: volta sozinha e leitura guardada

test('P47: aviso da pausa com os minutos e idade da leitura guardada', async () => {
  const { textoLeituraParada, textoHaQuanto, novaTrava, textoEspera } = await import('../js/comentarios.js');
  assert.match(textoLeituraParada('recusado', 55), /parada por 55 min\.$/);
  assert.deepEqual([5, 60, 125].map(textoEspera), ['5 min', '1 h', '2 h 05 min']);
  let t = novaTrava(null, 0); // 1 h, 3 h, 6 h; um dia depois, volta a 1 h
  assert.equal(t.ate, 3600000);
  t = novaTrava(t, 4e6); assert.equal(t.ate - 4e6, 3 * 3600000);
  t = novaTrava(t, 2e7); assert.equal(t.ate - 2e7, 6 * 3600000);
  t = novaTrava(t, 5e7); assert.equal(t.ate - 5e7, 6 * 3600000);
  assert.equal(novaTrava(t, 2e8).ate - 2e8, 3600000);
  assert.match(textoLeituraParada('semInternet', 5), /conexão falhou/);
  const h = 3600000;
  assert.deepEqual([0, h / 3, 3 * h, 30 * h, 50 * h].map((d) => textoHaQuanto(1e12, 1e12 + d)), ['agora há pouco', 'há 20 min', 'há 3 h', 'ontem', 'há 2 dias']);
});
