# HANDOFF
Nada em andamento. P52 (pesquisa só pela chave e aviso de recusa) e P51 (atualização inteira ou nenhuma), página `ld-v88`, estão em "testar".
P52: se o vídeo ficar carregando sem o aviso, pedir o diagnóstico (linha "Recusa do YouTube") e olhar `youtubeRecusou` e `ldCanal` em `js/app.js`. A internet da casa estava recusada em 26/12 às 15:40: não testar com o YouTube de verdade por ela.
P51: se a versão nova não entrar, conferir as somas (`node --test`) e o "i" da tela inicial; se aparecer "Atualizando o app", a linha pequena embaixo diz o motivo. No próximo APK, tirar `comentariosTodos` do Java (sem uso).
P50 (pesquisa por palavra inteira, página `ld-v87`) está em "testar". Se ainda vier "whatever" ao pesquisar "hate": página antiga em cache (fechar e abrir o app); senão, olhar `valeAqui` em `js/comentarios.js`.
P49 (leitura dos comentários pela chave do YouTube, página `ld-v86`) está em "testar"; P48 concluído. Se a leitura não usar a chave: olhar `chaveDaLeitura` e `chaveFora` em `js/app.js`; o motivo do Google sai de `lerErroYoutube`.
P39 a P47 em teste. A leitura sem chave (P44, P47) saiu no P52.
P46 (IA começando pelas palavras parentes, página `ld-v84`) está em "testar". Se os relacionados demorarem, olhar `termosParecidosIA` (veio vazio?) e `IA_POR_MINUTO`.
Caso 29 da suíte de tela (P43, larguras dos botões de qualidade) falhava neste computador; passou em 26/12, sem mudança nele.
P45 (resultados durante a leitura dos comentários, página `ld-v83`) está em "testar". Se os resultados só aparecerem no fim: página antiga em cache (fechar e abrir o app) ou app antes do 49 (lê tudo de uma vez). Se a lista pular, olhar `somarOrdem` e `segurarResultado`.
P44 (leitura completa dos comentários, APK 49 + página `ld-v82`) está em "testar". Se parar antes do fim, o aviso na tela diz o motivo. A pausa de 30 s da IA no limite por minuto não foi vista com a chave de verdade.
P43 (qualidade da imagem, APK 48 + página `ld-v81`) está em "testar". Se não aparecer nos Ajustes: APK antigo (o "i" da tela inicial mostra a versão). Se a imagem não mudar, olhar primeiro `aplicarQualidade` em `gancho.js` (nomes `setPlaybackQualityRange`, `getAvailableQualityData` e `getPreferredQuality` do player).
P42 (animação dos menus dos 3 pontinhos, APK 47 + página `ld-v79`) está em "testar". Se não animar no celular, olhar primeiro: "Remover animações" ligado no Android (desliga de propósito) e as classes `.ytSpecBottomSheetLayoutContainer`/`.ytWebScrimHost` em `youtube.js`. Início, Inscrições, Histórico e playlists não foram vistos com conta.
P41 (Compartilhar em todo menu de 3 pontinhos, APK 46) está em "testar". Se faltar em alguma lista, olhar primeiro `cartaoDoBotao` (o cartão tem um vídeo só?) e `ITEM_DE_MENU` (nome do item da folha) em `youtube.js`; o histórico não foi visto com conta.
P40 (janela de compartilhar, APK 45) está em "testar". Se a lista antiga "Share" aparecer no celular, olhar primeiro `pegarCompartilhar` em `youtube.js` (nome do campo do link); se faltar um app na fileira, `<queries>` no manifesto e `listar` em `JanelaCompartilhar`.
P39 (comentários completos nos Shorts, APK 44 + página `ld-v78`) está em "testar". Se falhar no celular, olhar primeiro: fundo transparente da `web` (`setBackgroundColor`), Z das duas telas e `tecladoSoNaPagina` em `MainActivity`.

Commits: esta máquina não tem nome do Git configurado; usar `git -c user.name=Claude -c user.email=noreply@anthropic.com commit ...` (igual aos commits anteriores). `gh` não existe aqui: ver o Actions por `https://api.github.com/repos/hcostamc-sys/legenda-dupla/actions/runs`.
