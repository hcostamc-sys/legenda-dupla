# HANDOFF
Em andamento: P45 (resultados durante a leitura dos comentários; só página). Plano de execução:
1. [ ] `js/comentarios.js`: `lotesNovos` (lotes a partir de uma posição, segurando o incompleto), `somarOrdem` (achados novos no fim), `textoLendoBusca`; testes.
2. [ ] `js/app.js`: busca por partes (`procurarNoLote`, `procurarComIA`, `trabalharIA`, `terminarBuscaIA`); desenho com a ordem estável. Risco: busca antiga cancelada mexer na nova (cada busca tem o seu objeto `ia`).
3. [ ] `index.html` e `css/app.css`: faixa compacta presa no alto, botão "Parar"; `sw.js` `ld-v83`. Risco: P38 (carregando no meio quando não há resultado).
4. [ ] Tela: casos 27, 30 e o novo 31 do `e2e_test.py`, prints em 360 px; depois a suíte inteira.
5. [ ] MAPA, MANUAL, status, push.
P44 (leitura completa dos comentários, APK 49 + página `ld-v82`) está em "testar". Se parar antes do fim, o aviso na tela diz o motivo; "O YouTube pediu uma pausa" = recusa 403/429 (aumentar `RITMO_MS` em `Comentarios.java`). "O YouTube encerrou a lista antes do fim" = a ordem "Mais recentes" mudou (`ComentariosOrdem.fichaRecentes`). A pausa de 30 s da IA no limite por minuto não foi vista com a chave de verdade.
P43 (qualidade da imagem, APK 48 + página `ld-v81`) está em "testar". Se não aparecer nos Ajustes: APK antigo (o "i" da tela inicial mostra a versão). Se a imagem não mudar, olhar primeiro `aplicarQualidade` em `gancho.js` (nomes `setPlaybackQualityRange`, `getAvailableQualityData` e `getPreferredQuality` do player).
P42 (animação dos menus dos 3 pontinhos, APK 47 + página `ld-v79`) está em "testar". Se não animar no celular, olhar primeiro: "Remover animações" ligado no Android (desliga de propósito) e as classes `.ytSpecBottomSheetLayoutContainer`/`.ytWebScrimHost` em `youtube.js`. Início, Inscrições, Histórico e playlists não foram vistos com conta.
P41 (Compartilhar em todo menu de 3 pontinhos, APK 46) está em "testar". Se faltar em alguma lista, olhar primeiro `cartaoDoBotao` (o cartão tem um vídeo só?) e `ITEM_DE_MENU` (nome do item da folha) em `youtube.js`; o histórico não foi visto com conta.
P40 (janela de compartilhar, APK 45) está em "testar". Se a lista antiga "Share" aparecer no celular, olhar primeiro `pegarCompartilhar` em `youtube.js` (nome do campo do link); se faltar um app na fileira, `<queries>` no manifesto e `listar` em `JanelaCompartilhar`.
P39 (comentários completos nos Shorts, APK 44 + página `ld-v78`) está em "testar". Se falhar no celular, olhar primeiro: fundo transparente da `web` (`setBackgroundColor`), Z das duas telas e `tecladoSoNaPagina` em `MainActivity`.

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
