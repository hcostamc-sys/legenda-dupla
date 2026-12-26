# HANDOFF
**Em andamento: P44** (plano em `pacotes/P44-leitura-completa-dos-comentarios.md`).
1. [ ] Java: `lerTodos`, mensagens, código HTTP, ação, versão 49
2. [ ] Página: leitura por partes, parar/continuar, textos, ordem, rolagem pelo lote, pausa da IA
3. [ ] Testes: node, e2e caso 27, Java e compilação no Actions (branch `voz-p44`), leitura real no ritmo do app
4. [ ] MAPA, MANUAL, LICOES, status "testar", push na main
Risco: o YouTube bloqueia por minutos quem lê rápido (403). Não repetir leituras completas em sequência nos testes.

P43 (qualidade da imagem, APK 48 + página `ld-v81`) está em "testar". Se não aparecer nos Ajustes: APK antigo (o "i" da tela inicial mostra a versão). Se a imagem não mudar, olhar primeiro `aplicarQualidade` em `gancho.js` (nomes `setPlaybackQualityRange`, `getAvailableQualityData` e `getPreferredQuality` do player).
P42 (animação dos menus dos 3 pontinhos, APK 47 + página `ld-v79`) está em "testar". Se não animar no celular, olhar primeiro: "Remover animações" ligado no Android (desliga de propósito) e as classes `.ytSpecBottomSheetLayoutContainer`/`.ytWebScrimHost` em `youtube.js`. Início, Inscrições, Histórico e playlists não foram vistos com conta.
P41 (Compartilhar em todo menu de 3 pontinhos, APK 46) está em "testar". Se faltar em alguma lista, olhar primeiro `cartaoDoBotao` (o cartão tem um vídeo só?) e `ITEM_DE_MENU` (nome do item da folha) em `youtube.js`; o histórico não foi visto com conta.
P40 (janela de compartilhar, APK 45) está em "testar". Se a lista antiga "Share" aparecer no celular, olhar primeiro `pegarCompartilhar` em `youtube.js` (nome do campo do link); se faltar um app na fileira, `<queries>` no manifesto e `listar` em `JanelaCompartilhar`.
P39 (comentários completos nos Shorts, APK 44 + página `ld-v78`) está em "testar". Se falhar no celular, olhar primeiro: fundo transparente da `web` (`setBackgroundColor`), Z das duas telas e `tecladoSoNaPagina` em `MainActivity`.

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
