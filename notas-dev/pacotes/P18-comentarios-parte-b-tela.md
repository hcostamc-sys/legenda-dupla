# P18 — Comentários do vídeo — parte B, tela: botão com número e janela de leitura
Status: concluído
Modelo sugerido: Sonnet
Depende de: P17, P12

## Objetivo
Botão de balão de comentário na barra de baixo, com o número de comentários do vídeo dentro, e uma janela para ler todos (rolando carrega mais). Botão "Escrever no YouTube".

## Itens do log
- 4 (2ª parte), ver P17.

## Onde mexer (do MAPA)
- `index.html` — `#barra-botoes` → `.ctrl-grupo`: botão novo `#btn-comentarios` depois de `#btn-modo-legenda` (a barra já ficou com 3 botões no P12); janela nova `#tela-comentarios` (seguir o padrão de `#tela-tempo`).
- `css/app.css` — número dentro/sobre o balão (ex.: "1,2 mil" se grande), lista dos comentários.
- `js/app.js` — `abrirVideo` (pede o número ao abrir), handler `window.ldComentarios`, `abrirComentarios`/`fecharComentarios`, carregar mais ao chegar no fim da lista; `mandarAoApp`. Só aparece com `APK` ≥ 30 (como `ctx.podeAnalisar`).
- `sw.js` — `CACHE`.

## O que fazer
1. Ao abrir o vídeo, pedir o número; balão mostra o número (abreviado: 999, 1,2 mil, 15 mil, 1,2 mi). Sem número ainda → balão sem número.
2. Tocar no balão → pausa o vídeo, abre a janela com a lista (autor, texto, curtidas, data); rolar até o fim → próxima página.
3. Botão "Escrever no YouTube" → `mandarAoApp({acao:'youtube', url})` com o endereço do vídeo, abrindo no painel do YouTube do app.
4. Fechar a janela → volta ao vídeo como estava.

## Critérios de aceitação
- [ ] Balão com o número igual (ou abreviado) ao do YouTube para o mesmo vídeo.
- [ ] Lista abre, rola e carrega mais; comentários desativados → texto "Comentários desativados".
- [ ] APK antigo (< 30): o botão não aparece.

## Não mexer / regressões a vigiar
- Gestos e o laço `tique` com a janela aberta; `abrirMenuTraducao` (mesma barra).

## Testes
- Automático: `node --test`; `python3 tests/e2e_test.py` (o player falso não tem comentários: o botão fica escondido).
- Manual: abrir vídeo → balão com o número → tocar → lista → rolar → carrega mais → "Escrever no YouTube" → abre o vídeo no YouTube do app.

## Feito (08/12/2026, só página, cache ld-v52)
- `#btn-comentarios` (o próprio botão é um balão, com o número dentro) depois de `#btn-modo-legenda`; só aparece no app 31+ (o P17 saiu como APK 31, não 30) e com id de vídeo válido.
- Janela `#tela-comentarios`: lista (autor, data, texto, curtidas, coração do criador, fixado), "Ver N respostas" (mesma ação do app com `respostasPagina`), próxima página ao chegar a ~400 px do fim, avisos por estado e "Tentar de novo".
- Desvio do plano: "Escrever no YouTube" é um link para `https://www.youtube.com/watch?v=ID`, não `mandarAoApp({acao:'youtube'})`. Motivo: o painel do YouTube do app, ao abrir um vídeo, chama `escolherVideo` e devolve o vídeo ao Legenda Dupla (`doUpdateVisitedHistory`), sem dar tempo de comentar. O link vai pelo `shouldOverrideUrlLoading` da página, que abre fora (app oficial do YouTube; sem ele, o navegador). Sem mexer no APK.
- Partes puras em `js/comentarios.js` (`abreviarNumero`, `tituloComentarios`, `dataRelativa`, `textoEstadoComentarios`), teste `tests/comentarios.test.mjs`.

## Ao terminar
Regra 9 do CLAUDE.md.
