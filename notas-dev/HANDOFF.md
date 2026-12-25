# HANDOFF
Em andamento: P42 (animação dos menus dos 3 pontinhos, APK 47). Plano de execução:
1. `youtube.js`: CSS da entrada; seção "animação das folhas" (saída pela cópia do conteúdo que o site tira); `#ld-folha`.
2. Riscos: medida da folha pelo site durante a subida; cópia aparecer quando a folha estava invisível (P40 e Salvar dos Shorts); tapar a folha seguinte (playlists).
3. Conferir: página real quadro a quadro (fundo, voltar, arrastar, item), caso 15 do e2e, testes de aba, build no Actions.
P41 (Compartilhar em todo menu de 3 pontinhos, APK 46) está em "testar". Se faltar em alguma lista, olhar primeiro `cartaoDoBotao` (o cartão tem um vídeo só?) e `ITEM_DE_MENU` (nome do item da folha) em `youtube.js`; o histórico não foi visto com conta.
P40 (janela de compartilhar, APK 45) está em "testar". Se a lista antiga "Share" aparecer no celular, olhar primeiro `pegarCompartilhar` em `youtube.js` (nome do campo do link); se faltar um app na fileira, `<queries>` no manifesto e `listar` em `JanelaCompartilhar`.
P39 (comentários completos nos Shorts, APK 44 + página `ld-v78`) está em "testar". Se falhar no celular, olhar primeiro: fundo transparente da `web` (`setBackgroundColor`), Z das duas telas e `tecladoSoNaPagina` em `MainActivity`.

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
