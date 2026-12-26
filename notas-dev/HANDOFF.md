# HANDOFF
**Em andamento: P52 e depois P51** (mesma entrega; só levar à main com os dois prontos, para o celular não receber o P52 pela atualização antiga sem proteção). Plano de execução:
- [x] P52-1 `js/comentarios.js`, `comentarios-oficial.js`, `canal.js`: textos, `voltaDaCota`, `recusa` em `lerCanal`; testes do node.
- [x] P52-2 `js/app.js`: tirar a leitura em lote pelo app, descanso e trava; avisos e botão da chave.
- [x] P52-3 `js/app.js`: recusa do YouTube (`esperarFaixas`, `conferirRede`, `mostrarCarregando`, comentários, diagnóstico).
- [x] P52-4 suíte de tela: casos 27, 30 a 33, 35 e 36 pela chave; caso novo 37 (recusa). Prints em 360 px.
- [ ] P51-1 `notas-dev/versao.mjs`, `sw.js`, `versao.test.mjs`. P51-2 partida em `index.html`/`app.css`. P51-3 troca de versão em `app.js`. P51-4 `tests/atualizacao_test.py`.
- [ ] Fechamento: critérios, lições, MAPA, MANUAL, INDICE, push, conferir o site publicado.
- Riscos: aviso de recusa falso com internet lenta (só afirmar com 403/429); atualização que recarrega com vídeo aberto; toque do YouTube perdido na recarga. Não testar com o YouTube de verdade: a internet da casa está recusada.
P50 (pesquisa por palavra inteira, página `ld-v87`) está em "testar". Se ainda vier "whatever" ao pesquisar "hate": página antiga em cache (fechar e abrir o app); senão, olhar `valeAqui` em `js/comentarios.js`.
P49 (leitura dos comentários pela chave do YouTube, página `ld-v86`) está em "testar"; P48 concluído. Se a leitura não usar a chave: olhar `chaveDaLeitura` e `chaveFora` em `js/app.js`; o motivo do Google sai de `lerErroYoutube`.
P39 a P47 em teste. No P47, o YouTube recusou de novo com 310 lidos (26/12, 10:27): a leitura sem chave é só reserva.
P47 (leitura com descanso, trava e leitura guardada, página `ld-v84`) está em "testar". Se o YouTube recusar de novo mesmo devagar: não aumentar o ritmo; ir para o P49. Não testar leituras completas pela internet da casa.
P46 (IA começando pelas palavras parentes, página `ld-v84`) está em "testar". Se os relacionados demorarem, olhar `termosParecidosIA` (veio vazio?) e `IA_POR_MINUTO`.
Caso 29 da suíte de tela (P43, larguras dos botões de qualidade) falha neste computador desde antes do P46; não investigado.
P45 (resultados durante a leitura dos comentários, página `ld-v83`) está em "testar". Se os resultados só aparecerem no fim: página antiga em cache (fechar e abrir o app) ou app antes do 49 (lê tudo de uma vez). Se a lista pular, olhar `somarOrdem` e `segurarResultado`.
P44 (leitura completa dos comentários, APK 49 + página `ld-v82`) está em "testar". Se parar antes do fim, o aviso na tela diz o motivo; "O YouTube pediu uma pausa" = recusa 403/429 (aumentar `RITMO_MS` em `Comentarios.java`). "O YouTube encerrou a lista antes do fim" = a ordem "Mais recentes" mudou (`ComentariosOrdem.fichaRecentes`). A pausa de 30 s da IA no limite por minuto não foi vista com a chave de verdade.
P43 (qualidade da imagem, APK 48 + página `ld-v81`) está em "testar". Se não aparecer nos Ajustes: APK antigo (o "i" da tela inicial mostra a versão). Se a imagem não mudar, olhar primeiro `aplicarQualidade` em `gancho.js` (nomes `setPlaybackQualityRange`, `getAvailableQualityData` e `getPreferredQuality` do player).
P42 (animação dos menus dos 3 pontinhos, APK 47 + página `ld-v79`) está em "testar". Se não animar no celular, olhar primeiro: "Remover animações" ligado no Android (desliga de propósito) e as classes `.ytSpecBottomSheetLayoutContainer`/`.ytWebScrimHost` em `youtube.js`. Início, Inscrições, Histórico e playlists não foram vistos com conta.
P41 (Compartilhar em todo menu de 3 pontinhos, APK 46) está em "testar". Se faltar em alguma lista, olhar primeiro `cartaoDoBotao` (o cartão tem um vídeo só?) e `ITEM_DE_MENU` (nome do item da folha) em `youtube.js`; o histórico não foi visto com conta.
P40 (janela de compartilhar, APK 45) está em "testar". Se a lista antiga "Share" aparecer no celular, olhar primeiro `pegarCompartilhar` em `youtube.js` (nome do campo do link); se faltar um app na fileira, `<queries>` no manifesto e `listar` em `JanelaCompartilhar`.
P39 (comentários completos nos Shorts, APK 44 + página `ld-v78`) está em "testar". Se falhar no celular, olhar primeiro: fundo transparente da `web` (`setBackgroundColor`), Z das duas telas e `tecladoSoNaPagina` em `MainActivity`.

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
