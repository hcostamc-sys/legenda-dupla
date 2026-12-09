# P19 — "Qualidade do áudio" organizada (uma nota por linha) e botão das Dicas numa linha
Status: pendente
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

## Ao terminar
Regra 9 do CLAUDE.md. Marcar o P16 como "concluído" junto (fica coberto por este).
