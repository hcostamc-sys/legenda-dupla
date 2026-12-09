# P21 — Comentários — parte C, app: "Mais recentes" e leitura em lote para a busca (APK)
Status: concluído
Modelo sugerido: Opus
Depende de: P17

## Objetivo
Dar ao app o que a nova tela de comentários precisa: (a) a lista na ordem "Mais recentes", além de "Principais"; (b) um modo de buscar muitos comentários de uma vez (com as respostas) para a busca com IA do P23.

## Itens do log (texto original do Heric, 09/12/2026)
- 4: "Seção comentários tem que ser idêntico ao estilo de comentários do YouTube oficial, exatamente igual com abas 'Principais', 'Mais recentes', e um botão de lupa para pesquisar e localizar comentários…"
- 5: "Funções da lupa de pesquisa…" (ver P23)

## Onde mexer (do MAPA)
- `voz/Comentarios.java` (NewPipe `CommentsInfo`) e `voz/ComentariosTexto.java` (JSON).
- `MainActivity.java` — `aoMensagem`, ação `comentarios` (fila `comentariosExec`); `VERSAO_APK`; `build.gradle` (33 / '0.33', ou 32 se o P20 ainda não saiu).
- `tests/voz_java/` — `TesteComentarios`.

## O que fazer
1. Ordem: o NewPipe Extractor 0.27.1 não escolhe a ordem. O YouTube manda, no cabeçalho dos comentários, o menu de ordem (`sortFilterSubMenuRenderer`) com uma continuação para "Mais recentes". Ler essa continuação e pedir a 1ª página por ela; as seguintes seguem normais. Campo novo no pedido: `{acao:'comentarios', id, pagina, ordem:'recentes'|'principais'}`. Se não der (YouTube mudou), responder `ordemIndisponivel: true` e a página avisa.
   Não atualizar o NewPipe (regra 4); se for o único caminho, parar e perguntar.
2. Lote para a busca: ação `{acao:'comentariosTodos', id, limite}` que junta páginas e respostas até o `limite` (padrão 1000 comentários contando respostas) e devolve tudo de uma vez em `window.ldComentariosTodos(json)`, com progresso (`{progresso: n}`) a cada página. Cada item com `id`, `paiId` (vazio se é principal), autor, texto, curtidas, data. Cancelável (nova busca cancela a anterior).
   Suposição: limite de 1000 para não demorar demais em vídeos com dezenas de milhares de comentários; a página diz "procurando nos primeiros 1000".
3. Teste Java da leitura do menu de ordem com um JSON de exemplo.

## Critérios de aceitação
- [ ] Pedido com `ordem:'recentes'` devolve os comentários do mais novo para o mais velho (conferir com o YouTube).
- [ ] `comentariosTodos` devolve principais + respostas com `paiId`, com progresso, e para no limite.
- [ ] APK antigo continua servindo o P18 (campo `ordem` ausente = principais).

## Não mexer / regressões a vigiar
- Formato atual de `ldComentarios` (o P18 depende dele); `ServicoVoz` (mesmo NewPipe).

## Testes
- Automático: `sh tests/voz_java/rodar.sh`; build do Actions.
- Manual: depende da tela (P22); no P21 sozinho, nada visível.

## Feito (09/12/2026, APK 0.33)
- `voz/ComentariosOrdem.java` (novo, puro, recebe o JSON como Map/List): `fichaInicial` (seção "comments-section" da resposta "next"), `fichaRecentes` (2º item de `sortFilterSubMenuRenderer` no `commentsHeaderRenderer`), `total` (countText). Testado em `TesteComentarios` com JSON de exemplo.
- `Comentarios.buscar(id, pagina, ordem)`: com `ordem:'recentes'` e página vazia faz os mesmos 2 pedidos "next" do NewPipe (`YoutubeParsingHelper.getJsonPostResponse`/`prepareDesktopJsonBuilder`, públicos no 0.27.1) e lê a 1ª página pela ficha de "Mais recentes" com `CommentsInfo.getMoreItems` (o NewPipe lê os comentários; as páginas seguintes seguem na mesma ordem). Resposta ganha `"ordem":"recentes"`; sem menu: lista de Principais com `"ordem":"principais","ordemIndisponivel":true`. Sem `ordem` = igual ao P17.
- Para compilar foi preciso `compileOnly` do nanojson (mesma versão que o NewPipe já leva no APK; não muda o APK nem atualiza nada).
- Lote: `{acao:'comentariosTodos', id, limite}` → `window.ldComentariosTodos(json)`: a cada página `{id, progresso}`; no fim `{id, estado, total, limite, completo, comentarios:[…], detalhe}`. Principais em "Principais", cada um seguido das respostas (`paiId`); respostas buscadas 4 de cada vez; para no limite (padrão 1000, máximo 5000). `completo` = leu tudo; falha no meio = estado "ok", `completo:false`, motivo em `detalhe`. Pedido novo (ou `{acao:'comentariosTodos', cancelar:true}`) cancela o anterior, que não responde. Fila própria (`comentariosTodosExec`).
- Todos os comentários (também em `ldComentarios`) ganharam `id` e `paiId`.
- Rede de verdade só no celular; nada visível até o P22.

## Ao terminar
Regra 9 do CLAUDE.md (APK novo).
