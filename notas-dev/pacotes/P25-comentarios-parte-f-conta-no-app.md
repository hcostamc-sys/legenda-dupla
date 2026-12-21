# P25 — Comentários — parte F, app: curtir, não curtir e responder com a conta do YouTube (APK)
Status: testar
Modelo: Opus extra alto (investigar: o caminho com a conta ainda não foi provado)
Depende de: P21

## Objetivo
O app passa a fazer, com a conta do YouTube em que o Heric entrou pelo botão "Entrar" da tela inicial, as ações dos comentários: curtir / tirar curtida, não curtir / tirar, responder a um comentário e escrever um comentário novo. Também diz à página se há conta e quais comentários a conta já curtiu. A tela de verdade é o P26; aqui a página só ganha um diagnóstico provisório para o teste (regra 6).

## Itens do log (texto original do Heric, 09/12/2026)
- 2: "A função de curtir não estão funcionando"
- 3: "ao clicar no balão pra responder, não quero que abra o app oficial, quero responder ali mesmo, igual no app oficial."

## Onde mexer (do MAPA)
- `voz/Comentarios.java` — `pedirNext` (P21: pedido "next" próprio, cliente web), `buscar`, `buscarTodos`.
- `voz/ComentariosOrdem.java` / `voz/ComentariosTexto.java` — leitura pura do JSON do YouTube (lugar das leituras novas).
- `voz/BaixadorHttp.java` — só se o pedido com a conta passar por ele; NÃO pôr cookies nos pedidos do áudio.
- `MainActivity.java` — `aoMensagem` (ações novas na fila `comentariosExec`), `entrarNaConta`, `CookieManager` (cookies do `ytWeb`), `chamarPagina`; `VERSAO_APK`, `versionCode`/`versionName` (hoje 33; o P27 sobe para 34 → este vai a 35).
- `js/app.js` — só o diagnóstico provisório na janela de comentários (texto + Copiar), removido no P26.

## O que fazer
1. Investigar primeiro (anotar no HANDOFF o que deu certo e o que o YouTube recusou):
   a) Caminho A, pelo app: ler os cookies do `youtube.com` no `CookieManager` (os do `ytWeb`), montar o cabeçalho `Authorization: SAPISIDHASH <tempo>_<sha1(tempo + " " + SAPISID + " " + origem)>` com origem `https://www.youtube.com`, mais `Cookie`, `X-Origin` e `X-Goog-AuthUser: 0`; pedir o "next" dos comentários com a conta e ler, por comentário, a ficha de curtir/não curtir (`performCommentActionEndpoint.action` nos botões, ou o formato novo com `engagementToolbarStateEntityPayload`/`commentSurfaceEntityPayload` em `frameworkUpdates.entityBatchUpdate.mutations`), a ficha de resposta (`createReplyParams`), o estado "já curti / já não curti" e, no cabeçalho, a ficha de comentário novo (`createCommentParams`).
   b) Caminho B, se o A for recusado: fazer os mesmos pedidos de dentro do `ytWeb` (m.youtube.com, já com a conta), por `evaluateJavascript`, usando a configuração da própria página (`ytcfg`), e devolver o resultado ao app.
   c) Se nenhum funcionar: parar, escrever o que o YouTube respondeu e passar o P26 para "aguardando decisão" (opções ao Heric: abrir o comentário no YouTube do próprio app em vez do app oficial, ou deixar sem).
2. Lista com a conta: quando houver conta, os pedidos de comentários (P17/P21, as duas abas e as respostas) vão com a conta, e cada comentário ganha `minhaCurtida` (`'curti'` | `'naoCurti'` | `''`) e as fichas das ações (guardadas no app por `id` do comentário; a página só manda o `id`). Sem conta, tudo como hoje.
3. Ações novas em `aoMensagem` (fila `comentariosExec`, fora da thread principal), resposta em `window.ldComentarioAcao(json)`:
   - `{acao:'comentarioCurtir', video, comentario, tipo:'curtir'|'tirarCurtida'|'naoCurtir'|'tirarNaoCurtir'}` → `comment/perform_comment_action`;
   - `{acao:'comentarioResponder', video, comentario, texto}` → `comment/create_comment_reply`; devolve a resposta criada no mesmo formato dos comentários (autor = a conta, `dono` se for o caso);
   - `{acao:'comentarioNovo', video, texto}` → `comment/create_comment`; devolve o comentário criado.
   - Resposta: `{acao, video, comentario, estado, comentarioNovo?, detalhe}` com `estado` = ok | semConta | recusado | semInternet | erro. Sem conta não chama o YouTube.
4. `{acao:'comentariosConta'}` → `window.ldComentariosConta({logado, nome, foto})` (nome/foto do canal da conta, se for barato; a página usa no campo de escrever).
5. Diagnóstico provisório (regra 6): na janela de comentários, uma linha pequena "Conta: sim/não · fichas: N de M" e, ao tocar no polegar, o texto bruto da resposta do app com botão Copiar. Sai no P26.
6. Subir `versionCode`/`versionName` para 35/0.35 e `VERSAO_APK` = 35 (o P27 usa o 34). (Feito: 36/0.36, porque a correção do P27 já usou a 35.)
7. Testes puros (sem rede) em `TesteComentarios` para as leituras novas, com pedaços de JSON reais anotados no teste (fichas, estado da curtida, comentário criado). O ambiente do Claude não alcança o YouTube: os JSON de exemplo vêm do formato público conhecido e são conferidos no celular pelo diagnóstico.

## Lições que se aplicam
- 3 → ações só pelo app (`mandarAoApp`), nada de `fetch` da página ao YouTube.
- 4 → falha passageira ou 5xx: tentar 1 vez de novo; "sem internet" só sem rede de verdade; recusa do YouTube (401/403) vira `semConta` ou `recusado`, não erro genérico.
- 6 → campos novos nos comentários (`minhaCurtida`): grep de todos os usos na página e no Java.
- 7 → o P26 só liga os botões depois deste pacote provado; até lá eles continuam como estão.

## Suposições
- O Heric entra na conta pelo botão "Entrar" da tela inicial do Legenda Dupla (a conta do app oficial não vale aqui). Sem conta, o P26 mostra o aviso para entrar.
- Ações publicam de verdade na conta do Heric: no teste manual ele escolhe o vídeo e o comentário. Curtir é desfeito tocando de novo; resposta publicada se apaga pelo YouTube.

## Critérios de aceitação
- [ ] Com conta: o diagnóstico mostra "Conta: sim" e fichas para quase todos os comentários; tocar no polegar curte de verdade (conferir no app oficial) e tocar de novo tira.
- [ ] Sem conta: "Conta: não" e a ação responde `semConta` sem chamar o YouTube.
- [ ] A lista de comentários, as abas e a busca em lote (P21) continuam funcionando com e sem conta.
- [ ] APK compila no Actions.

## Não mexer / regressões a vigiar
- Download do áudio (`ObterAudio`, mesmo `NewPipe.init`): sem cookies, país e idioma iguais.
- Ações existentes de `aoMensagem`; o painel do YouTube (`ytWeb`) e o login.

## Testes
- Automático: `sh tests/voz_java/rodar.sh` (`TesteComentarios`); `node --test`; build no Actions.
- Manual: sem conta → abrir comentários → "Conta: não"; Entrar → abrir de novo → "Conta: sim" → curtir um comentário → conferir no app oficial → tirar a curtida.

## Ao terminar
Regra 9 do CLAUDE.md (mexe em android/: APK novo).

## Entrega (21/12/2026)
- Investigação: daqui o YouTube responde (sem conta). Formato real conferido: `commentViewModel` + mutações (`engagementToolbarSurfaceEntityPayload` com os comandos, `engagementToolbarStateEntityPayload.likeState`); sem conta os comandos vêm vazios e há `prepareAccountCommand`; `responseContext.mainAppWebResponseContext.loggedOut` diz se o YouTube reconheceu a conta. O formato com conta (fichas dentro de cada comando) é o público do site; só o celular confirma.
- Caminho A (pelo app): `voz/ComentariosConta.java` (puro: SAPISIDHASH + 1P/3P, fichas, estado, comentário criado, menu da conta, guarda por vídeo); gancho por thread em `BaixadorHttp` (`CONTA`) que só a busca dos comentários liga; 401/403 repete sem a conta. `Comentarios.buscar(…, cookie)`, `curtir`, `responder`, `comentar`, `conta`. Caminho B não foi preciso escrever; se o celular mostrar "recusada" ou "não reconheceu", ele é o próximo passo.
- Testes Java (no Actions, branch `voz-p25`): exemplo real sem conta, exemplo com conta montado do formato público, comentário criado, cabeçalho conferido com o hashlib do Python.

## Teste no celular (21/12/2026)
- Com conta: curtir → `estado: ok`, YouTube `STATUS_SUCCEEDED` / `FEEDBACK_LIKE`, `loggedOut: false` (a conta foi reconhecida pelo caminho A). Polegar ficou azul depois de 1 a 2 s (tempo da ida ao YouTube; a tela do P26 muda na hora).
- Sem conta: `estado: semConta`, sem chamar o YouTube.
- 2º teste (21/12): as quatro ações com `estado: ok` e `STATUS_SUCCEEDED` no mesmo comentário: curtir (`FEEDBACK_LIKE`), tirar curtida (`FEEDBACK_UNLIKE`), não curtir (`FEEDBACK_DISLIKE`), tirar não curtir (sem `feedback`, só o status).
- Responder não tinha botão neste pacote (é do P26): `comentarioResponder` e `comentarioNovo` só serão provados no P26; se falharem lá, o `bruto` mostra a recusa.
- Falta confirmar: a curtida aparece no app oficial; números "fichas" e "responder" da linha do diagnóstico.
