# HANDOFF
P25 em andamento (Opus 5.5). P23 e P27 marcados como concluídos.

## Investigação (21/12, do ambiente do Claude, sem conta)
- O ambiente agora alcança o YouTube (HTTP 200). Pedido "next" real (WEB, sem conta) conferido em dQw4w9WgXcQ:
  - cada comentário = `commentViewModel` com `commentId`, `commentKey`, `toolbarStateKey`, `toolbarSurfaceKey`;
  - `frameworkUpdates.entityBatchUpdate.mutations[]` por `entityKey`: `commentEntityPayload` (texto, autor),
    `engagementToolbarStateEntityPayload.likeState` (`TOOLBAR_LIKE_STATE_INDIFFERENT` / `_LIKED` / `_DISLIKED`),
    `engagementToolbarSurfaceEntityPayload` com `likeCommand`/`unlikeCommand`/`dislikeCommand`/`undislikeCommand`/`replyCommand`;
  - sem conta: `prepareAccountCommand` (janela "Sign in") e os comandos vazios (só `clickTrackingParams`); cabeçalho com
    `commentSimpleboxRenderer.prepareAccountEndpoint`; `responseContext.mainAppWebResponseContext.loggedOut = true`.
  - com conta (formato público do YouTube.js/yt-dlp, conferir no celular): `performCommentActionEndpoint.action` dentro de cada
    comando, `createCommentReplyEndpoint.createReplyParams` dentro do `replyCommand`, `createCommentEndpoint.createCommentParams`
    no `submitButton` do simplebox; `loggedOut = false`.
- Caminho escolhido: A (pelo app). O app já usa o cookie do `youtube.com` para o histórico (`registrarHistorico`).
  `Authorization` = `SAPISIDHASH t_sha1(t SAPISID origem)` (+ `SAPISID1PHASH`/`SAPISID3PHASH` com `__Secure-1PAPISID`/`__Secure-3PAPISID`, como o yt-dlp).

## Plano de execução
1. `voz/ComentariosConta.java` (puro, sem Android nem NewPipe): cookie → cabeçalhos da conta (SAPISIDHASH); leitura das fichas
   por comentário (formato novo e o antigo `commentRenderer`), estado da curtida, ficha do comentário novo, `loggedOut`,
   comentário criado → `Item`, status da ação, nome/foto da conta (`account/account_menu`); guarda das fichas por vídeo.
2. `BaixadorHttp`: gancho por thread (`CONTA`): só os pedidos `youtubei/v1` da thread dos comentários levam a conta; 401/403 =
   marca recusa e repete sem conta (a lista nunca quebra). O áudio não põe o gancho.
3. `Comentarios.buscar(..., cookie)`: com conta, liga o gancho, lê as fichas das respostas capturadas e põe `minhaCurtida` e
   `acoes` em cada item; campos `conta`, `contaDetalhe`, `podeComentar` na resposta. Falha com conta → repete sem conta.
   Ações `curtir`, `responder`, `comentar`, `conta` (pedidos pelo `Downloader` do NewPipe com os cabeçalhos da conta).
4. `ComentariosTexto.Item`: `minhaCurtida`, `acoes`, `podeResponder`.
5. `MainActivity`: cookie nos pedidos de comentários; ações `comentarioCurtir`, `comentarioResponder`, `comentarioNovo`,
   `comentariosConta` na fila `comentariosExec`; versão 36 (o P27 já usou a 35).
6. `js/app.js`: diagnóstico provisório na janela (linha "Conta… · fichas N de M", polegares mandam a ação no APK 36+, texto bruto
   + Copiar). `sw.js` CACHE.
7. Testes: `TesteComentarios` com JSON real (cortado) e um leitor de JSON mínimo no teste; `rodar.sh` inclui o arquivo novo.
   Rodar no Actions por uma branch `voz-p25` (aqui não há Java), depois levar à main.
8. Conferir critérios e lições 3, 4, 6, 7; MAPA, INDICE (P25 = APK 36; P28 37, P29 38, P30 39), commit e push.

## Feito
- Passos 1–6 escritos (Java + página + testes). Falta: rodar os testes Java e compilar no Actions (branch voz-p25), depois MAPA/INDICE e levar à main.
