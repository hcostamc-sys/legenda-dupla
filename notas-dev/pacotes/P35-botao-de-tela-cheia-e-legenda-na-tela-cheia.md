# P35 — Botão de tela cheia no canto da imagem e "Desativar legenda" na tela cheia
Status: concluído
Modelo: Opus alto
Depende de: P12 (botão à direita)

## Objetivo
O botão de tela cheia sempre dentro da imagem do vídeo, encostado no canto inferior direito dela, em pé e em tela cheia. No menu do botão de tradução, uma opção para desligar a legenda que fica por cima do vídeo, que só existe em tela cheia.

## Itens do log (texto original do Heric, 23/12/2026, com dois prints)
1. "Perceba que o ícone de tela cheia (ativar e desativar), estão em posição incoerentes. Corrija para que fique bem corretamente no canto inferior direito do video (tanto em tela cheia quanto fora dela)."
2. "Também adicione opção dentro do botão de tradução, opção para desativar legenda em modo tela cheia (Essa opção só mostra em tela cheia, fora de tela cheia não aparece, pois fora de tela cheia deve sempre aparecer legendas no campo de legenda)."

## Causa (conferida em 23/12/2026)
- O botão era preso ao quadro do player (16:9), não à imagem. O vídeo do print é 2:1 (1920×960): sobra faixa preta em cima e embaixo, e o círculo ficava metade na imagem, metade na faixa.
- Em tela cheia ele era preso à borda da tela (na faixa preta do lado) e a 134 px do fundo, quase no meio da altura.
- A página não tem como saber o formato do vídeo: o oEmbed do YouTube responde 16:9 para este vídeo 2:1. Dentro do player dá: `videoWidth`/`videoHeight` (medido no player real em modo celular: 2:1 = 1280×640, 4:3 = 320×240, 16:9 = 1280×720). Por isso há APK novo.

## Onde mexer (do MAPA)
- `android/.../assets/gancho.js` → `lerFormato`, campo `prop` no aviso `ldFaixas`, versão 8; versão 42 nos três lugares.
- `js/player.js` ou módulo puro → conta do canto; `js/app.js` → `aoReceberDoGancho`, seção "tela cheia e modo deitado", menu da tradução, `restaurarAjustesPadrao`; `js/armazenamento.js` → ajuste novo; `index.html` `#menu-traducao` e Ajuda; `css/app.css` `.btn-tela-cheia`, `.legenda-sobre`, `.menu-traducao`; `sw.js`.
- Testes: `tests/tela-cheia.test.mjs`, `tests/e2e_test.py` (caso 14 e caso novo).

## O que fazer
1. `gancho.js`: `prop` = largura ÷ altura da imagem (2 casas), 0 no anúncio ou sem medida. Vai junto do aviso das faixas (a cada 0,8 s quando muda), sem mensagem nova.
2. `js/tela-cheia.js` (puro): `sobraDoVideo(area, quadro, prop)` = quanto sobra de cada lado e embaixo entre a área e a imagem. Sem `prop` (app antigo, site) = 16:9.
3. `js/app.js`: `medirCantoDoVideo` grava `--canto-x` e `--canto-y` em `#area-video`; roda quando o quadro muda de tamanho (ResizeObserver) e quando o formato chega. Só vale o formato do vídeo aberto; vídeo novo começa em 16:9.
4. CSS em pé: a 6 px dos dois lados da imagem. Tela cheia: mesmo recuo na imagem, logo acima da barra do tempo (que cobre o fundo do vídeo); se a imagem acabar acima da barra, vai para o canto dela.
5. Legenda por cima do vídeo com os controles à mostra: fica acima do botão e não precisa mais se estreitar.
6. Menu da tradução: separador e "Desativar legenda" (✓ quando ligada a opção), só com `body.imersivo`. Esconde original e tradução por cima do vídeo. Ajuste `legendaTelaCheia` (padrão true), guardado.
7. Com a legenda desativada, escolher "Mostrar sempre" ou "Só quando pausar" em tela cheia liga a legenda de novo.
8. Entrar ou sair da tela cheia fecha o menu.

## Lições que se aplicam
- 1 → o botão aparece em pé, deitado e em tela cheia: conferir os três. O menu também abre em pé: lá a opção não pode aparecer.
- 2 → prints antes e depois em 360 px em pé e deitado, com vídeo 16:9, 2:1 e 4:3.
- 3 → a medida vem do player pelo app, não de truque na página.
- 7 → escolher um modo da tradução com a legenda desligada tem de fazer algo (item 7).
- 9 → conferido no player real do YouTube em modo celular.

## Suposições
- "Tela cheia" vale também para o celular deitado: nos dois casos a caixa de legenda some e a legenda vai por cima do vídeo.
- "Desativar legenda" esconde a original e a tradução, e fica guardada para os próximos vídeos.
- Em tela cheia o canto de verdade é ocupado pela barra do tempo e pelos botões: o botão fica logo acima da barra, como no YouTube.

## Critérios de aceitação
- [ ] Em pé: o círculo inteiro dentro da imagem, no canto inferior direito, também em vídeo com faixa preta.
- [ ] Tela cheia: dentro da imagem, à direita, logo acima da barra do tempo.
- [ ] Menu da tradução em tela cheia: "Desativar legenda" some com a legenda do vídeo; tocar de novo traz de volta.
- [ ] Em pé: a opção não aparece e a caixa de legenda continua mostrando as falas, mesmo com a legenda desativada na tela cheia.

## Não mexer / regressões a vigiar
- Modos da tradução, toque no vídeo (P33), botão que some em 3 s, A–B, cartão da palavra, tamanho do vídeo.

## Testes
- Automático: `node --test`; `tests/e2e_test.py`; gancho no player real do YouTube (Playwright, Pixel 7).
- Manual: os critérios acima.

## Ao terminar
Regra 9 do CLAUDE.md (mexe em android/: APK novo, 0.42).

## Resultado (23/12/2026, APK 42, `ld-v71`)
Feito como planejado.
- Medido em 354, 360 e 412 px em pé e 640, 758, 780 e 1024 px deitado, com vídeo 16:9, 2:1, 4:3 e 2,39:1: o botão fica a 6 px do canto da imagem em pé; em tela cheia, a 6 px do lado direito dela e 2 px acima da área de toque da barra do tempo.
- Com a página nova e o APK 41, o botão já sai da faixa do lado em tela cheia; em vídeo 2:1 em pé, só o APK 42 acerta (antes dele a página não sabe o formato).
- A legenda por cima do vídeo não se estreita mais quando os controles aparecem: sobe 8 px a mais e passa por cima do botão.

### Conferido sem o celular
- Player real do YouTube em modo celular com o gancho novo: o vídeo do print informa 2; um 4:3, 1,33; um 16:9, 1,78.
- `node --test` e `tests/e2e_test.py` (casos 14 e 26 são deste pacote).

### Só dá para conferir no celular
A posição com o recorte da câmera e a tela cheia de verdade do Android.

## Decisão do Heric (23/12/2026)
Pediu o vídeo ocupando a tela toda em tela cheia; depois viu que o YouTube oficial também deixa faixa preta dos lados e retirou o pedido. A imagem fica inteira, como antes. A versão que preenche a tela cortando em cima e embaixo (`ld-v72`, commit 9c8e352) foi desfeita na `ld-v73`; se ele quiser no futuro, partir desse commit.

## Ajuste pedido no teste (23/12/2026, comparado com o YouTube oficial)
"Ao tocar na tela na regiao do vídeo (comparei com YT Oficial): 1. Vídeo em reprodução: os botões Pause e Tela cheia aparecem de forma suave e ficam por 2 segundos se não tocar novamente; Se tocar fora do botão Pause, os botões Pause e tela cheia somem de forma suave; se tocar no botão tela cheia, o vídeo é ampliado para tela cheia sem exibir nenhum botão (nada) na tela (reprodução sem pausa); se apertar no botão Pausa, o botão Pausa se transforma no botão Play e ele permanece junto com o botão tela cheia o tempo todo até apertar em play novamente (mesmo se nesse momento, com vídeo pausado, tocar no botão tela cheia, os botões Play e tela cheia permanecem na tela); Se o vídeo tá pausado, e eu tocar na região do vídeo fora do botão play e botão tela cheia, os botões play e tela cheia somem suavemente e o vídeo permanece pausado com vídeo limpo sem nada na tela."

Troca o item 3 do P33 (o toque no vídeo pausava e o ícone aparecia por 1 s) e o "some em 3 s" do P02.

1. `index.html`: o ícone `#icone-play` vira o botão de verdade `#btn-play-video` (último item de `#area-video`).
2. `js/app.js`: um estado só para tudo que aparece por cima do vídeo (`CTRL` + classe `faixa-visivel` no `body`, em pé e em tela cheia): `mostrarControles`, `esconderControles`, `contarControles` (2 s, só tocando), `pedirPlay` (o ícone muda na hora), `controlesAoMudarEstado`. Saem `mostrarFaixa`, `alternarBotaoTelaCheia`, `mostrarIconePlay` e `esconderIconePlay`.
3. Tocar no vídeo só mostra ou esconde; quem toca e pausa é o botão. Deslizar começando em cima do botão continua mudando de fala.
4. Entrar ou sair da tela cheia: tocando, sem nada na tela, nem de relance; pausado, os botões ficam como estavam.
5. `acomodarControles`: em tela cheia, a legenda por cima do vídeo não pode ficar debaixo do botão do meio.
6. Textos: Ajuda e README. `sw.js`. Testes: casos 4, 24 e 26 do e2e.

Suposições: em tela cheia, as barras (título, tempo e botões de baixo) aparecem e somem junto com os dois botões; a legenda por cima do vídeo não conta como botão e continua (tem a opção própria de desligar); depois do play, os botões somem em 2 s; pausar pelo botão amarelo de baixo não faz nada aparecer no vídeo em pé.

- [ ] Tocando, toque no vídeo → pausa e tela cheia aparecem suaves, o vídeo não para, somem em 2 s ou num segundo toque.
- [ ] Botão de tela cheia tocando → tela cheia sem nada na tela, sem pausar.
- [ ] Pausa → vira play e fica com a tela cheia até tocar em play, também ao entrar e sair da tela cheia.
- [ ] Pausado, toque fora dos botões → somem e o vídeo fica pausado e limpo; outro toque traz de volta.

Feito (`ld-v74`, só página).
- Medido na tela deitada de 780×360, com vídeo 2:1 e 4:3: legenda curta fica na linha do botão de tela cheia e o botão do meio quase não sai do centro (9 px); legenda larga ou de duas linhas sobe para cima do botão, e o do meio sobe junto. Nada se sobrepõe. Só com letra muito grande e fala muito longa o botão ainda pode encostar na legenda.
- Dedo na barra do tempo ou menu da tradução aberto: os 2 s não contam.
- Parada de menos de 0,4 s avisada pelo player não faz os botões aparecerem em tela cheia.
- Conferido: `node --test` (só o teste de desempenho de sempre falha), os 40 casos do `tests/e2e_test.py` (4, 24 e 26 são deste ajuste), tela cheia pelo botão com toque de dedo simulado (nenhum quadro com botão à mostra ao ampliar tocando) e o player real do YouTube em modo celular (toque, pausa, limpo, play, girar, mudar de fala).
- Só dá para conferir no celular: a tela cheia de verdade do Android e a suavidade por cima do vídeo.
