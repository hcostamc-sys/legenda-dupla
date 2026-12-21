# P30 — Canal, Inscrever-se, compartilhar e copiar — parte A, app (APK)
Status: pendente
Modelo: Opus alto
Depende de: P25 (caminho da conta do YouTube provado)

## Objetivo
O app passa a dar à página o que ela precisa para a linha nova no topo da caixa de legenda (P31): dados do canal do vídeo aberto (nome, foto, endereço, se a conta já é inscrita), inscrever/cancelar inscrição com a conta do YouTube, abrir a página do canal na tela do YouTube do app, abrir a janela de compartilhar do Android e copiar texto para a área de transferência pelo Android.

## Itens do log (texto original do Heric, 21/12/2026)
- 3: "Deve haver um ícone circular (com imagem do perfil do canal do atual video) no canto superior esquerdo do campo de legendas, para ir direto para a página home do canal, e do lado direito do ícone circular do canal, tem que ter o botão "Inscrever-se" (tudo funcional no sistema do YouTube);"
- 5: "Deve haver um botão de compartilhar no canto superior direito do campo de legenda, e do lado direito dele, um botão de ícone "copiar" (somente ícone). Tudo deve estar com tamanhos alinhados;"

## Onde mexer (do MAPA)
- `MainActivity.java` — `aoMensagem` (ações novas), `mostrarYoutube(url)` (já abre um endereço no painel do YouTube), `chamarPagina`, `ClipboardManager` (já usado em `lerAreaTransferencia`), `VERSAO_APK`.
- `voz/Comentarios.java` e o que o P25 criou para pedir com a conta (cabeçalho `SAPISIDHASH`, cookies do `ytWeb`) — reutilizar, não copiar.
- `voz/ObterAudio.java` / NewPipe `StreamInfo` — já lê o vídeo; dele saem `getUploaderName`, `getUploaderUrl`, `getUploaderAvatars`, `getUploaderSubscriberCount`.
- Leitura pura nova (ex.: `voz/CanalTexto.java`) para o JSON do estado de inscrição; teste em `tests/voz_java` (`TesteCanal`).
- Versão: +1 sobre a do momento (38 se a ordem do INDICE for seguida).

## O que fazer
1. `{acao:'canal', video}` → `window.ldCanal({video, estado, nome, foto, url, id, inscritos, inscrito})`:
   - `nome`, `foto` (a menor imagem com pelo menos 88 px), `url`, `id` (UC…) e `inscritos` pelo NewPipe (fila própria, fora da thread principal; guardar por vídeo para não pedir de novo);
   - `inscrito` (true/false) só com conta: pedido "next" (ou "browse" do canal) com a conta, ler `subscribeButtonRenderer.subscribed` (ou o formato novo em `frameworkUpdates`, como no P25); sem conta, `inscrito: null`;
   - `estado` = ok | semInternet | erro (lição 4: 1 nova tentativa em falha passageira).
2. `{acao:'inscrever', canal: id, inscrever: true|false}` → `subscription/subscribe` ou `subscription/unsubscribe` (`channelIds: [id]`) com a conta → `window.ldInscricao({canal, estado, inscrito})`, `estado` = ok | semConta | recusado | semInternet | erro. Sem conta não chama o YouTube.
3. `{acao:'abrirCanal', url}` → só aceita endereço `https://` de `youtube.com` (`/channel/…`, `/@…`); converte para `m.youtube.com` e chama `mostrarYoutube(url)` (a página pausa o vídeo antes, como em Meus vídeos).
4. `{acao:'compartilhar', texto, titulo}` → `Intent.createChooser(ACTION_SEND, text/plain)`.
5. `{acao:'copiarTexto', texto}` → `ClipboardManager.setPrimaryClip`; resposta `window.ldCopiado(true|false)` (no Android 13+ o próprio sistema mostra "Copiado"; a página não repete o aviso nesse caso).
6. Testes puros do estado de inscrição com pedaços de JSON anotados (formato antigo e novo).
7. Subir a versão.

## Lições que se aplicam
- 3 → compartilhar e copiar pelo Android (`navigator.share` e `navigator.clipboard` podem ser recusados no WebView).
- 4 → falha passageira = 1 nova tentativa; 401/403 = `semConta`/`recusado`, não erro genérico.
- 6 → nomes novos (`ldCanal`, `ldInscricao`, `ldCopiado`): grep de todos os usos.

## Suposições
- A conta é a do botão Entrar da tela inicial (a mesma do P25).
- "Página home do canal" = a página do canal no YouTube de dentro do Legenda Dupla (painel da tela inicial), não o app oficial.

## Critérios de aceitação
- [ ] Diagnóstico provisório (regra 6) mostra, ao abrir um vídeo: nome do canal, foto, inscritos e "inscrito: sim/não" (com conta) ou "sem conta".
- [ ] Inscrever pelo diagnóstico inscreve de verdade (conferir no app oficial) e cancelar desfaz.
- [ ] `abrirCanal` leva à página do canal no YouTube do app; voltar retorna ao vídeo.
- [ ] `compartilhar` abre a janela do Android; `copiarTexto` copia.
- [ ] APK compila no Actions.

## Não mexer / regressões a vigiar
- Download do áudio (`ObterAudio`): sem cookies; comentários (P17/P21/P25).

## Testes
- Automático: `sh tests/voz_java/rodar.sh`; `node --test`; build no Actions.
- Manual: os critérios acima, com e sem conta.

## Ao terminar
Regra 9 do CLAUDE.md (mexe em android/: APK novo). O diagnóstico sai no P31.
