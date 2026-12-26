# HANDOFF
P49 em andamento (medição recebida, no arquivo do pacote). Plano de execução:
1. `js/comentarios-oficial.js`: `lerPelaChave` (partes no formato de `ldComentariosTodos`, ficha com prefixo `yt:`), sai a medição; testes em `tests/comentarios-oficial.test.mjs`.
2. `js/app.js`: `pedirLeitura` usa a chave quando ela vale (sem descanso nem trava); recusada ou sem cota e nada lido = leitura de antes, com o motivo; respostas tiradas do lote (`respostasNoLote`); aviso da pausa junto com o da IA; textos do cartão; sai `#medir-yt`.
3. Caso 35 no `e2e_test.py`, `ld-v86`, MAPA, MANUAL, INDICE.
Riscos: ficha `yt:` nunca pode ir ao app nem a do app à API; lote só cresce pelo fim (P45); não repetir pedido em laço quando falha (lição 12).
P39 a P47 em teste; o teste do P47 espera a pesquisa do YouTube oficial voltar na internet da casa.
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
