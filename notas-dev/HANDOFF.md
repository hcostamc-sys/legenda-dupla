# HANDOFF
Nada em andamento. Não há pacote pendente: o próximo trabalho vem do teste do P39 e do P40 ou de um pedido novo (triagem).
P40 (janela de compartilhar, APK 45) está em "testar". Se a lista antiga "Share" aparecer no celular, olhar primeiro `pegarCompartilhar` em `youtube.js` (nome do campo do link); se faltar um app na fileira, `<queries>` no manifesto e `listar` em `JanelaCompartilhar`.
P39 (comentários completos nos Shorts, APK 44 + página `ld-v78`) está em "testar". Se falhar no celular, olhar primeiro: fundo transparente da `web` (`setBackgroundColor`), Z das duas telas e `tecladoSoNaPagina` em `MainActivity`.

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
