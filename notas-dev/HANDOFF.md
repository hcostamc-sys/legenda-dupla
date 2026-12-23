# HANDOFF
Em andamento: **P39** (comentários completos nos Shorts, APK 44 + página `ld-v78`).
P33 a P38 passaram a "concluído" em 23/12/2026 (pedido "Próxima ação pendente" = "Próximo pacote").

## Conferido na página real (23/12/2026, Pixel 7, 9 visitas, as duas barras de cima)
- Botão da lateral: `reel-action-bar-view-model > button-view-model` com `data.iconName` = `SHORTS_COMMENT` nas duas versões. A Descrição e o rodapé do Short não têm outra entrada para os comentários.
- O painel do próprio YouTube deixa 30% da tela para o vídeo: no Short, a nossa folha usa 70% da altura (no vídeo longo segue 78%), sem escurecer o vídeo.

## Plano de execução
1. `youtube.js`: clique em `COMMENT` → `{acao:'comentarios', id}`; `window.__ldComentariosAbertos(bool)` (rolagem automática parada); `window.__ldComentariosDoYoutube()` = reserva, repete o clique sem a barreira.
2. Página: `COM_SHORT` (`js/app.js`). `ldComentariosDoShort(id)` → 'ok' ou 'nao'; esconde as telas (`html.so-comentarios`), avisa `comentariosShortPronto` depois de desenhar; `ldComentariosShortNaTela()` → sobe a folha e devolve 'ok'; fechar → folha desce → `comentariosShortFechou`; `ldComentariosShortFora()` → telas de volta e comentários do vídeo longo de novo, se havia um aberto. `ldVoltar` com ordem própria. Abrir vídeo ou Meus vídeos sempre tira o modo.
3. `MainActivity` (APK 44): estado `comentariosShort` (0 fora, 1 pedindo, 2 na tela); fundo transparente e Z só depois de a página responder e desenhar; 1,5 s sem resposta ou 'nao' = painel do YouTube. O teclado encolhe só a página, não o Short (senão o YouTube refaz a tela e pode trocar de Short).
4. Testes: e2e caso 15 (clique manda a mensagem, reserva abre o painel) e caso 28 novo (modo Short com app falso); prints em 360 e 412 px; página real.
5. sw.js, README, MAPA, INDICE; push na main; conferir o Actions.

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
