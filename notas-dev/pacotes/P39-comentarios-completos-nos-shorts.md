# P39 — Comentários completos nos Shorts (APK + página)
Status: testar (23/12/2026; APK 44 e página `ld-v78`; transparência, ordem das telas e teclado só se conferem no celular)
Modelo: Opus alto
Depende de: P38

## Objetivo
O botão de comentários do Short abre a mesma janela de comentários do vídeo longo, com todas as funções, no lugar do painel do site do YouTube.

## Itens do log (texto original do Heric, 23/12/2026, depois do P37)
1. "Todo o campo de comentários do shorts é bem ruim (provavelmente feito de forma simplista e rápida), penso eu que basta vc copiar todo o campo de comentários que tivemos trabalho pra desenvolver (todas funções funcionando) e colocar também no shorts."

## Decisão de projeto
O painel ruim é o do próprio site do YouTube (o P37 não fez um). Não copiar o código: usar a MESMA janela (`#tela-comentarios`), para que toda melhoria futura valha nos dois lugares. O Short roda na `ytWeb`, que fica por cima da página (`web`). Ao tocar em comentários, a página vem para a frente com fundo transparente, mostrando só a folha de comentários; o Short continua visível e tocando em cima. Fechou, a página volta para trás.
Os pedidos ao YouTube (`comentarios`, `comentariosTodos`, `comentarioCurtir`…) já funcionam por id do vídeo e servem para Shorts sem mudança.

## Onde mexer (do MAPA)
- `android/app/src/main/assets/youtube.js`: seção "tela de Shorts" (clique da lateral, junto do Compartilhar; `algoPorCima`).
- `MainActivity.java`: `aoMensagemDoYoutube` (ação nova `comentarios`), `aoMensagem` (ação nova `comentariosShortFechou`), `onBackPressed`, `mostrarYoutube`, `fecharYoutube`, `atualizarModoShorts`; APK 44 nos três lugares.
- `js/app.js`: `iniciarComentarios`, `abrirComentarios`, `fecharComentarios`, `COM`, `window.ldVoltar`; `css/app.css` (modo só comentários); `sw.js`; `README.md`; `tests/e2e_test.py`.

## O que fazer
1. `youtube.js`: clique no botão da lateral cujo ícone é o de comentários (`nomeDoBotao`, conferir o nome na página real, nas duas versões do site) → barrar o clique e mandar `{acao:'comentarios', id}` pelo `LDYoutube`. Sem ponte, segue o painel do YouTube. Com a janela aberta, a rolagem automática não passa ao próximo (`algoPorCima` precisa saber: o app avisa por `window.__ldComentariosAbertos(true/false)`).
2. `MainActivity`, ao receber (id conferido, `emShorts` e YouTube na tela): chama `window.ldComentariosDoShort(id)` na página. A página prepara a janela e responde `{acao:'comentariosShortPronto'}`; só então (com `postVisualStateCallback`, como em `aoTelaPronta`) a `web` recebe fundo transparente (`setBackgroundColor(0)`), `translationX` 0 e Z acima do `painelYt`. Estado `comentariosShort`. Não pausar a `ytWeb`.
3. Página, `ldComentariosDoShort(id)`: `body` com a classe `so-comentarios` (`html` e `body` transparentes, telas do app com `visibility: hidden`; janelas, avisos e a da chave da IA continuam aparecendo); `iniciarComentarios(id)` só se o id mudou; `abrirComentarios` hoje exige `S.player`: aceitar o modo Short, sem pausar nem tocar o vídeo longo.
4. Ao fechar (X, toque fora, voltar do celular): folha desce, a página avisa `comentariosShortFechou` depois da animação, o app devolve a `web` para trás com o fundo de antes. Se havia vídeo longo aberto por baixo (Short aberto pela página do canal, P30), refazer `iniciarComentarios(S.registro.id)`, senão o balão do vídeo mostra os comentários do Short.
5. Voltar do celular: com `comentariosShort` ligado, perguntar primeiro à página (`ldVoltar`: campo → busca → janela), antes de `__ldShortsVoltar`. Nunca sair do Short com a janela aberta.
6. Se a página não responder em ~1,5 s (sem internet na abertura, página velha), desistir e abrir o painel do YouTube (repetir o clique com a barreira desligada). O botão nunca pode ficar sem fazer nada.
7. Sair do Short por outro caminho (Compartilhar de fora, `mostrarYoutube` com endereço novo, app recriado) fecha o modo.

## Lições que se aplicam
- 1 → não sobra nenhum caminho para o painel antigo (lateral nas duas versões do site; campo de comentário na descrição, se houver).
- 2 → print em 360 e 412 px: folha sobre o Short, com o vídeo visível em cima.
- 3 → transparência e ordem das WebViews são do Android: prever reserva (item 6).
- 7 → todas as funções valendo: abas, lupa com IA, curtir, não curtir, responder, comentar, respostas, "Ler mais".
- 9 → nome do botão conferido na página real (Playwright, Pixel 7), várias visitas.

## Suposições
- O Short continua tocando com os comentários abertos, como no app oficial.
- O número na lateral segue o do YouTube.
- Um comentário novo pode não somar na hora no número da lateral.

## Critérios de aceitação
- [ ] Comentários no Short → a mesma janela do vídeo longo sobe, com o Short visível em cima e tocando.
- [ ] Abas, respostas, lupa (com IA), curtir, não curtir, responder e comentar funcionam no Short.
- [ ] Voltar do celular: fecha o campo, a busca e a janela, nessa ordem, e continua no Short.
- [ ] Deslizar para outro Short e abrir comentários → os do Short novo.
- [ ] Vídeo longo → comentários dele, iguais a antes, também depois de ver um Short pela página do canal.

## Não mexer / regressões a vigiar
- Troca de telas entre YouTube e página (`fecharYoutube`, `animarSaidaYoutube`, `restaurarPagina`), teclado sobre a folha (`setOnApplyWindowInsetsListener`), segundo plano (P28: `manterVisivel`), Compartilhar e Salvar do Short (P37), busca com IA (P32).

## Testes
- `node --test`; `python tests/e2e_test.py` (caso novo: `ldComentariosDoShort` com app falso; caso 15: o clique manda a mensagem e não abre o painel); página real do YouTube em modo celular.
- Java: compilar pelo Actions. Manual: os critérios acima no celular.

## Ao terminar
Regra 9 do CLAUDE.md (APK novo: 44).
