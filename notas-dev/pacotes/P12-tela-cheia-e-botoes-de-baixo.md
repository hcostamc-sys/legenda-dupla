# P12 — Tela cheia à direita e botões de baixo sem o loop da fala
Status: concluído
Modelo sugerido: Sonnet
Depende de: nada

## Objetivo
Botão de tela cheia no canto inferior direito do vídeo. Tirar o botão "loop da fala atual" da barra de baixo e encostar os outros três à esquerda.

## Itens do log (texto original do Heric, 07/12/2026)
- 3: "Ícone para tela cheia na área de vídeos está no canto inferior esquerdo invés de estar em canto inferior direito do vídeo"
- 4 (1ª parte): "Remover o botão de loop fala atual na parte inferior esquerda, mover todos os botões pra esquerda, ocupando espaço do botão que saiu (o botão loop a-b, botão tradução e botão modo fala lista/uma fala por vez)"

## Onde mexer (do MAPA e de grep de 07/12)
- `css/app.css` — `.btn-tela-cheia` — posição: canto inferior DIREITO de `#area-video` (o P02 tinha posto à esquerda a pedido; agora o Heric quer à direita). Mesmo comportamento de aparecer ao tocar e sumir em 3 s (`alternarBotaoTelaCheia`).
- `index.html` — `#barra-botoes` → `.ctrl-grupo` — apagar o `<button id="btn-loop">`; ordem fica `#btn-ab`, `#btn-traducao`, `#btn-modo-legenda`; atualizar o comentário acima da barra.
- `js/app.js` — `$('#btn-loop')` em `ligarEventos` (addEventListener) e o trecho que atualiza `aria-pressed` do `#btn-loop` (perto de `alternarLoop`): proteger contra botão ausente ou tirar a referência ao botão.
- `tests/e2e_test.py` — trecho que clica em `#btn-loop`: trocar pela tecla `L` ou remover a parte do botão.

## O que fazer
1. Mover o botão de tela cheia para a direita (só CSS). Conferir que não fica por baixo do botão de play nem de outro elemento sobre o vídeo; deitado, seguir a `faixa-visivel` como hoje.
2. Remover o botão do loop da fala. A função `alternarLoop`, a tecla `L` e o loop em `logicaRepeticao` continuam (segurar a legenda já repete a fala; ver P07).
3. Trocar `CACHE` em `sw.js`.

## Critérios de aceitação
- [ ] Tocar no vídeo → botão de tela cheia aparece no canto inferior direito do vídeo e some em ~3 s.
- [ ] Barra de baixo: só A–B, tradução e lista/uma fala, encostados à esquerda, sem buraco; play continua na ponta direita.
- [ ] Nenhum erro no console ao abrir um vídeo (sem `#btn-loop`).

## Decisões e suposições
- Suposição: o loop da fala continua existindo pela tecla L e pelo segurar a legenda; só o botão sai. Se o Heric quiser o loop totalmente fora, é outro pedido.

## Não mexer / regressões a vigiar
- `S.loop` e `logicaRepeticao` (A–B e segurar a legenda usam a mesma lógica).
- Ids `#btn-ab`, `#btn-traducao`, `#btn-modo-legenda` (testes e2e).

## Testes
- Automático: `node --test`; `node --input-type=module --check < js/app.js`; `python3 tests/e2e_test.py`.
- Roteiro manual: abrir vídeo → tocar no vídeo → ícone de tela cheia no canto inferior direito; tocar nele → tela cheia. Olhar a barra de baixo → 3 botões à esquerda, play à direita; segurar a legenda → a fala repete até soltar.

## Ao terminar
Seguir a regra 9 do CLAUDE.md.
