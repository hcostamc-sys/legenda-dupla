# P19 — "Qualidade do áudio" organizada (uma nota por linha) e botão das Dicas numa linha
Status: concluído
Modelo sugerido: Sonnet
Depende de: nada (substitui a parte visual do P16, que o Heric achou igual)

## Objetivo
Onde aparece "Qualidade do áudio:", trocar o texto corrido por um bloco organizado: nota geral em destaque e, abaixo, cada item (fundo, eco, ruído) numa linha própria com a nota e a descrição. E fazer o botão "Ver como avançar e retroceder o vídeo" (Ajustes → Dicas) caber numa linha.

## Itens do log (texto original do Heric, 09/12/2026)
- 1: "A seção 'Qualidade do áudio:', onde ficam as notas, falta uma organização melhor e um visual melhor, cada nota e sua respectiva descrição em cada linha"
- 3: "Na sessão Dicas, no menu de configurações, o botão 'Ver como avançar e retroceder o vídeo' deve caber numa linha só, pois atualmente está quebrado"

## Onde mexer (do MAPA)
- `js/voz.js` — `descreverAnalise` (texto corrido "Qualidade do áudio: 7/10 (fundo…, eco…, ruído…)" da linha `#voz-qualidade` em `renderAjustes`), `itensNota` (P16, já devolve os itens com rótulo), `textoNotaJanela`, `renderJanela`.
- `css/app.css` — `.audio-nota*`, `.audio-item*` (P16) e o estilo da linha `#voz-qualidade` nos Ajustes; `#btn-ver-gestos`.
- `index.html` — `#btn-ver-gestos` (linha 434) só se precisar.
- `sw.js` — `CACHE`.

## O que fazer
1. Primeiro conferir por que o Heric viu "igual": se o que ele olha é a linha dos Ajustes (`#voz-qualidade`, que o P16 não tocou) ou a janela de idiomas. Fazer os dois lugares iguais.
2. Ajustes (`#voz-qualidade`): trocar o texto corrido pelo mesmo bloco da janela (reaproveitar `itensNota`): faixa da nota geral (nota grande + selo ruim/média/boa) e lista com uma linha por item: nome + descrição curta embaixo, nota à direita, barrinha colorida.
3. Janela de idiomas: revisar espaçamento, tamanho da fonte e alinhamento para ficar claramente "uma nota e sua descrição por linha"; nada cortado em 360 px.
4. Botão das Dicas: texto numa linha só (diminuir o espaçamento lateral e/ou a fonte do botão, `white-space: nowrap`; se ainda não couber em 360 px, encurtar para "Ver como avançar e voltar o vídeo" — avisar o Heric).
5. Trocar `CACHE`.

## Critérios de aceitação
- [ ] Nos Ajustes e na janela de idiomas: nota geral em destaque; fundo, eco e ruído em linhas separadas, cada um com descrição e nota alinhada.
- [ ] Estados "analisando", "sem fala" e "erro" seguem aparecendo.
- [ ] Botão das Dicas numa linha em 360 px.

## Não mexer / regressões a vigiar
- Lógica da nota (`analisar`, `decidirAprimorar`, `oferecerAprimorar`); `perguntarIdioma` e o botão Começar.
- `tests/voz.test.mjs` (textos de `descreverAnalise` podem estar testados: ajustar o teste junto).

## Testes
- Automático: `node --test`; `--check` de `js/voz.js`.
- Manual: abrir um vídeo → janela de idiomas → bloco do áudio; abrir Ajustes → "Tratamento do áudio" → mesmo bloco; Ajustes → Dicas → botão numa linha.

## Feito (09/12/2026, só página, cache ld-v53)
- O que o Heric via igual era a linha dos Ajustes (`#voz-qualidade`): texto corrido que o P16 não tinha tocado. Agora é o mesmo bloco da janela de idiomas.
- Bloco `.qualidade-audio` (index.html, nos dois lugares) desenhado por `desenharQualidade` (js/voz.js, exportada; `renderJanela` e `renderAjustes` usam). Quadro escuro com faixa colorida à esquerda pela nota; nota geral grande e selo; cada item: nome e nota na 1ª linha, descrição na 2ª, barra na 3ª.
- Estados analisando/sem fala/erro: texto de `textoNotaJanela` (Ajustes deixou de mostrar "analisado em X s").
- Botão das Dicas: sem recuo, fonte 14 px, `nowrap` (263 px de 324 em tela de 360 px).
- Conferido no navegador em 360 px (janela e Ajustes, nota 3 e "analisando"). e2e não rodado aqui (sem Playwright no computador); classes testadas pelo e2e não mudaram.

## Falhou (09/12/2026) e corrigido (cache ld-v54)
- Falha: bloco da nota grande e estranho; botão das Dicas não centralizado.
- Correção (só css/app.css): `.qualidade-audio` sem a faixa grossa colorida à esquerda; tamanhos no padrão do painel (título 13 px, nota 17 px, itens 13 px, descrição 12 px, barra 3 px, espaçamentos menores); `#btn-ver-gestos` centralizado (`display: flex; width: fit-content; margin: auto`). Conferido em 360 px.

## Falhou de novo (09/12/2026) e corrigido (cache ld-v55)
- Falha: números da nota geral desalinhados ("8" grande e verde, "/10" pequeno e cinza, fora da coluna das notas de baixo).
- Correção (só css/app.css): "8/10" inteiro com 14 px e a cor da nota, na ponta direita, na mesma coluna das notas dos itens; selo ("boa") logo depois do título (`order` no flex). Conferido em 360 px.

## Ao terminar
Regra 9 do CLAUDE.md. P16 marcado "concluído" (coberto por este).
