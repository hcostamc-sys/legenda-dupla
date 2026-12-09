# P17 — Comentários do vídeo — parte A, app (APK): buscar a lista e o número
Status: concluído
Modelo sugerido: Opus
Depende de: nada

## Objetivo
O app passa a buscar, pelo NewPipe Extractor que já está no APK, o número de comentários do vídeo e a lista (por páginas), e entrega à página. Nada aparece para o usuário ainda.

## Itens do log (texto original do Heric, 07/12/2026)
- 4 (2ª parte): "adicionar um botão de comentários do vídeo pra visualizar todos comentários (e se der pra inserir comentário, melhor ainda), o ícone do balão de comentário deve conter o número da quantidade de comentários atual do vídeo"

## Onde mexer (do MAPA e de grep de 07/12)
- `android/app/build.gradle` — NewPipe Extractor `v0.27.1` (não atualizar).
- `voz/ObterAudio.java` — `iniciar(pais)` (faz `NewPipe.init` com `BaixadorHttp`): reaproveitar a inicialização.
- `MainActivity.java` — `aoMensagem` (onde ficam as ações `youtube`, `rede`, `tocar`, `colar`…): ação nova `{acao:'comentarios', id, pagina}`; responder com `chamarPagina` (ex.: `window.ldComentarios`). Rodar fora da thread principal.
- Classe nova (ex.: `Comentarios.java`) se o código passar de ~60 linhas.
- `versionCode`/`versionName` e `VERSAO_APK` (hoje 29 / 0.29) → 30.

## O que fazer
1. Verificar no NewPipe 0.27.1 o que existe para comentários (`CommentsInfo`, `CommentsInfoItem`, número total: `getCommentsCount` ou parecido). Se não houver número total no 0.27.1: buscar o número na página do vídeo e anotar a fonte; não atualizar a biblioteca sem pedido.
2. Entregar: número total, e por página até 20 comentários com autor, texto, curtidas, data relativa e número de respostas; `pagina` = token da próxima página. Respostas de um comentário: só se for barato (senão fica para depois).
3. Erros: sem internet, comentários desativados (mostrar "Comentários desativados"), falha do YouTube.

## Critérios de aceitação
- [ ] Com um vídeo público, a página recebe o número e os 20 primeiros comentários em menos de ~5 s no Wi‑Fi.
- [ ] Vídeo com comentários desativados → resposta com estado próprio, sem erro genérico.
- [ ] APK compila no Actions.

## Decisões e suposições
- Suposição: escrever comentário dentro do app exigiria login do YouTube por API do Google (OAuth) — fora do escopo. O botão "Escrever no YouTube" (parte B) abre o vídeo no painel do YouTube do próprio app, onde o Heric já está logado, e lá ele comenta.

## Não mexer / regressões a vigiar
- `ObterAudio.escolher`/`baixar` (voz) usam o mesmo `NewPipe.init`: não mudar país/idioma do init.
- `aoMensagem`: não mudar as ações existentes.

## Testes
- Automático: build no Actions; teste Java puro só se a leitura for separada da rede.
- Manual (com a parte B).

## Feito (08/12/2026, APK 0.31)
- NewPipe 0.27.1 tem `CommentsInfo.getInfo` (lista + `getCommentsCount`, lido do cabeçalho dos comentários), `isCommentsDisabled`, `isLiveChat` e `getMoreItems` com a ficha (`Page.getId()`); não precisou buscar o número em outro lugar nem atualizar a biblioteca (fonte: código da tag v0.27.1).
- `voz/Comentarios.java` (`buscar(id, pagina)`, nunca lança) e `voz/ComentariosTexto.java` (puro: HTML → texto, JSON). `MainActivity.aoMensagem`: ação `comentarios` numa fila própria (`comentariosExec`) → `window.ldComentarios(json)`.
- Resposta: `{id, pagina, estado, total, comentarios:[{autor, texto, curtidas, curtidasTexto, data, em, respostas, respostasPagina, fixado, coracao, verificado, dono}], proxima, detalhe}`. `estado` = ok | desativados | aoVivo | indisponivel | semInternet | erro. `total` = -1 se não veio (e nas páginas seguintes). `data` vem em inglês ("2 years ago"); a página deve escrever a data pelo `em` (ms). Respostas de um comentário: pedir com `pagina` = `respostasPagina` (mesmo caminho das páginas).
- A página ainda não usa nada disso (P18). Teste puro: `sh tests/voz_java/rodar.sh` (`TesteComentarios`). Rede de verdade só no celular (o ambiente do Claude não alcança o YouTube).

## Ao terminar
Regra 9 do CLAUDE.md (mexe em android/: APK novo).
