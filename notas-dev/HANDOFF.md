# HANDOFF
Em andamento: **P43** (qualidade da imagem; `pacotes/P43-qualidade-da-imagem.md`). Plano de execução:
1. [ ] `gancho.js` v9: aplicar a melhor, avisar a lista, receber a escolha; conferir no player real (abrir, trocar tocando e pausado, automático, player recriado).
2. [ ] `js/qualidade.js` + teste; `player.js`; `app.js`; `index.html`; `css/app.css`; prints em 360 px (lista curta, longa, HDR).
3. [ ] e2e casos 14 e 29; suíte inteira; `CACHE` ld-v80; APK 48.
4. [ ] MAPA, MANUAL, INDICE; push; conferir a compilação no Actions.
Riscos: forçar qualidade no anúncio; brigar com o YouTube em laço (limite de tentativas); aviso falso de internet fraca ao trocar.
P42 (animação dos menus dos 3 pontinhos, APK 47 + página `ld-v79`) está em "testar". Se não animar no celular, olhar primeiro: "Remover animações" ligado no Android (desliga de propósito) e as classes `.ytSpecBottomSheetLayoutContainer`/`.ytWebScrimHost` em `youtube.js`. Início, Inscrições, Histórico e playlists não foram vistos com conta.
P41 (Compartilhar em todo menu de 3 pontinhos, APK 46) está em "testar". Se faltar em alguma lista, olhar primeiro `cartaoDoBotao` (o cartão tem um vídeo só?) e `ITEM_DE_MENU` (nome do item da folha) em `youtube.js`; o histórico não foi visto com conta.
P40 (janela de compartilhar, APK 45) está em "testar". Se a lista antiga "Share" aparecer no celular, olhar primeiro `pegarCompartilhar` em `youtube.js` (nome do campo do link); se faltar um app na fileira, `<queries>` no manifesto e `listar` em `JanelaCompartilhar`.
P39 (comentários completos nos Shorts, APK 44 + página `ld-v78`) está em "testar". Se falhar no celular, olhar primeiro: fundo transparente da `web` (`setBackgroundColor`), Z das duas telas e `tecladoSoNaPagina` em `MainActivity`.

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
