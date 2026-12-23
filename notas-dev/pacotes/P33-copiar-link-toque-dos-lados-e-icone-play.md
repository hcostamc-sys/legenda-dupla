# P33 — Copiar o link, toque dos lados da legenda e ícone de play/pausa no vídeo
Status: concluído
Modelo: Opus médio
Depende de: P31

## Objetivo
Três ajustes na tela do vídeo, só na página (sem APK novo).

## Itens do log (texto original do Heric, 23/12/2026, teste da versão 0.40)
1. "o botão de copiar (ao lado do botão de compartilhar na região da legenda) deve ser para copiar o link do vídeo e não copiar a frase da legenda;"
2. "Ao dar um toque (invés de deslizar) no lado esquerdo da região da legenda, retrocede uma fala, e no lado direito avança para próxima frase;"
3. "Ao dar um toque na região do vídeo, modo play/pause já funciona, só falta um ícone do play e do pause aparecendo por 2s."

## Onde mexer (do MAPA)
- `index.html` — `#btn-copiar-fala` (vira `#btn-copiar-link`), ícone novo `#icone-play` em `#area-video`, Dicas dos Ajustes e janela `#tela-gestos`.
- `js/app.js` — `copiarFala` → `copiarLink`, `toqueNaCaixa`, `toqueNoVideo`, `alternarPlay`, `selo`, `mostrarRetorno`, `acelerarSegurando`; sai `irParaVizinha`.
- `js/canal.js` — sai `textoCopiado` (sem uso); `css/app.css` — ícone; `sw.js` — `CACHE`; `README.md`; testes.

## O que fazer
1. Copiar: `linkCompartilhar(id)` pelo `{acao:'copiarTexto'}` (app 40+) ou `navigator.clipboard`; aviso "Link copiado." quando o Android não mostrar o dele. App antigo: aviso de sempre.
2. Toque na caixa: palavra da linha original → cartão (como hoje); errar a palavra por até 10 px ainda vale como a palavra; qualquer outro ponto → metade esquerda `navegarAcao('voltar')`, metade direita `navegarAcao('avancar')`. Toque que só fechou o cartão da palavra ou o menu da tradução não muda de fala.
3. Ícone no meio do vídeo, 2 s: ▶ quando o toque faz tocar, ❚❚ quando pausa. Não pega toque. Some antes se aparecer outro aviso no mesmo lugar (Avançar/Retroceder, selo, carregando, sem internet) ou se o play mudar por outro botão.
4. Textos que explicam os gestos: Dicas, janela dos gestos e README.

## Lições que se aplicam
- 1 → grep de todos os textos que falam do toque na legenda e do copiar.
- 2 → print em 360 px do ícone (play e pausa), centralizado no vídeo.
- 3 → copiar pelo Android.
- 6 → grep dos nomes trocados (`copiarFala`, `btn-copiar-fala`, `textoCopiado`, `irParaVizinha`).

## Suposições
- O link copiado é o do vídeo desde o começo (`https://youtu.be/ID`); o compartilhar continua mandando no segundo atual. A frase segue podendo ser copiada em "Copiar frase", no cartão da palavra.
- Tocar numa palavra continua abrindo o significado, em qualquer lado.
- No modo lista, o lado do toque manda também em cima da fala anterior e da próxima.
- "Inverter direção do arraste" não muda o toque: esquerda volta, direita avança.

## Critérios de aceitação
- [ ] Copiar → colar no WhatsApp mostra o link do vídeo.
- [x] Toque à esquerda da legenda (fora das palavras) → fala anterior; à direita → próxima. (Tirado no P38 a pedido do Heric: só deslizar.)
- [ ] Toque numa palavra → significado; com o cartão aberto, tocar fora só fecha.
- [ ] Toque no vídeo → ícone de pausa ou play no meio, some em 2 s.

## Não mexer / regressões a vigiar
- Arrastar e segurar na caixa, trecho de várias palavras (P07), botões da linha do canal, tela cheia deitada, segurar 2× no vídeo.

## Testes
- `node --test`; `python tests/e2e_test.py` (casos 4, 6c, 23 e o novo 24).
- Manual: os critérios acima no celular.

## Ao terminar
Regra 9 do CLAUDE.md (só página: "só fechar e abrir o app").

## Resultado (23/12/2026)
Feito como planejado (`ld-v68`).
- Durante um anúncio, o toque dos lados da legenda não faz nada.
- Saiu o "tocar na fala anterior ou na próxima para ir até ela" do modo lista: agora o lado do toque decide.
- Conferido: `node --test` (só falha o teste de desempenho de `legendas.test.mjs`, que já falhava neste Windows), os 38 casos do `tests/e2e_test.py` (caso 24 = este pacote) e prints em 360 px.
- Só dá para conferir no celular: a cópia pelo Android e o ícone por cima do vídeo de verdade.

## Ajuste pedido no teste (23/12/2026)
"Reduza o tempo pela metade do ícone pause e ícone play ao tocar na região do vídeo (e também deve haver um pequena animação de movimento nesses ícones)"
1. `js/app.js`: `ICONE_PLAY_MS` 2000 → 1000; `mostrarIconePlay` recomeça a animação a cada toque, mesmo com o ícone ainda na tela.
2. `css/app.css` e `index.html`: o círculo entra com um pulinho; o ▶ desliza da esquerda e as duas barras do ❚❚ se juntam (pausa em dois `path`); na saída, cresce um pouco e some. Só movimento discreto, sem mexer na opacidade pela animação (o carregando e o aviso de rede escondem o ícone por ela). Com "remover animações" ligado no celular, sem movimento.
3. README, `sw.js` (`ld-v69`) e caso 24 do e2e (tempo, movimento e centro).
- [ ] Toque no vídeo → o ícone se mexe ao aparecer e some em 1 s, nos dois sentidos e em toques seguidos. (Trocado no mesmo dia pelos botões de pausa/play do P35, "Ajuste pedido no teste".)

Feito (`ld-v69`). Conferido: `node --test` (só o teste de desempenho de sempre falha), caso 24 do e2e 5 vezes seguidas (o e2e inteiro não foi rodado), quadros da animação em 360 px, toques seguidos e ícone escondido com o carregando na tela.
