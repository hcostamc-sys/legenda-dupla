# P30 — Canal, Inscrever-se, compartilhar e copiar — parte A, app (APK)
Status: concluído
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

## Como foi feito (22/12/2026, APK 40)
Arquivos: `voz/CanalTexto.java` (puro), `voz/Canal.java` (pedidos), `MainActivity` (ações), `tests/voz_java/TesteCanal.java` + `canal_next_*.json`. O site não mudou (`CACHE` segue `ld-v66`).

### Formato exato para o P31
Todas as respostas chegam como TEXTO JSON (`JSON.parse` na página, como `ldComentarios`). Só no app 40+ (`APK >= 40`).

| A página manda (`mandarAoApp`) | O app chama |
|---|---|
| `{acao:'canal', video, novo}` | `window.ldCanal('{video, estado, nome, foto, url, id, inscritos, inscrito, conta, detalhe}')` |
| `{acao:'inscrever', canal: id, inscrever: true/false}` | `window.ldInscricao('{canal, estado, pedido, inscrito, detalhe}')` |
| `{acao:'abrirCanal', url}` | `window.ldCanalPagina('{estado, detalhe}')` |
| `{acao:'compartilhar', texto, titulo}` | `window.ldCompartilhado('{ok, detalhe}')` |
| `{acao:'copiarTexto', texto}` | `window.ldCopiado('{ok, detalhe, avisoDoSistema}')` |

- `ldCanal`: `estado` = ok | semInternet | erro. `foto` = endereço https de 176 px ("" = usar a inicial). `id` = UC… (o que vai em `inscrever`). `url` = `https://www.youtube.com/channel/UC…` (o que vai em `abrirCanal`). `inscritos` = número, -1 = escondido. `inscrito` = true | false | null (null = não se sabe: sem conta ou conta não reconhecida). `conta` = nao | sim | naoReconhecida | naoConferida | recusada ("" quando deu erro). O app guarda por vídeo por 10 min (e pede de novo se a pessoa entrar, sair ou trocar de conta); `novo: true` ignora o guardado.
- `ldInscricao`: `estado` = ok | semConta | recusado | semInternet | erro. `pedido` = o que foi pedido; `inscrito` = como a inscrição está agora pelo que o app sabe (null = não se sabe). Em qualquer estado diferente de ok, a página põe o botão em `inscrito` se não for null; se for null, volta ao que mostrava e pede `canal` com `novo: true`. `semConta` = ninguém entrou (aviso do botão Entrar). `recusado` com a conta vencida: o botão Entrar está escondido, então o aviso NÃO deve mandar tocar nele; usar "O YouTube não aceitou. Tente de novo mais tarde." ou parecido.
- `ldCanalPagina`: `estado` = aberto | fechado | recusado. `fechado` = a pessoa voltou da página do canal ao vídeo pelo voltar do celular: pedir `canal` com `novo: true` (ela pode ter mudado a inscrição lá). Não vem se ela tocou num vídeo do canal (abre o vídeo novo) ou em Meus vídeos.
- `ldCopiado`: `avisoDoSistema: true` = Android 13+, que já mostra que copiou (a página não repete o aviso).
- A página pausa o vídeo antes de `abrirCanal` e, deitado em tela cheia, sai dela antes.

### Decisões (sem o Heric, que pediu para não esperar)
- Um pedido "next" por vídeo no lugar do NewPipe `StreamInfo` + pedido da conta: a mesma resposta já traz nome, fotos, inscritos e a inscrição; mais rápido e sem mexer no caminho do áudio.
- Foto de 176 px em vez da menor com 88: o círculo de 32 dp chega a 112 px nas telas mais nítidas e a de 88 ficaria borrada.
- Vídeo de vários canais (colaboração): vale o 1º da lista, que é o dono do vídeo (conferido em 5 vídeos).
- Música: o botão do YouTube inscreve no canal oficial e o endereço leva ao canal automático ("- Tema"); o app usa o do botão nos dois.
- Sem reconhecer a conta, o YouTube responde "200" ao inscrever sem inscrever nada. Por isso `ok` só sai com a confirmação na resposta ou, na falta dela, lendo o vídeo de novo.
- `ldCopiado` leva um JSON (não só true/false) para ter `detalhe` e `avisoDoSistema`; `ldCanalPagina` e `ldCompartilhado` são novos.
- Voltar do celular na página do canal volta ao vídeo; se a pessoa andou dentro do YouTube, volta uma página por vez até o canal e então ao vídeo. O YouTube volta à lista de antes.
- A janela de compartilhar não mostra o próprio Legenda Dupla.
- Diagnóstico provisório na página: dispensado (o P31 vem em seguida e mostra os mesmos dados). O passo "tirar o diagnóstico do P30" do P31 não se aplica.

### O que só dá para conferir no celular
Inscrição com a conta (o formato da resposta com a conta foi montado a partir do formato público), voltar da página do canal, janela de compartilhar e copiar. O teste do Heric é pela tela do P31.

### Conferido sem o celular
- Actions: testes Java verdes (`TesteCanal` incluído), APK 40 compilado e `Canal.buscar` rodando contra o YouTube de verdade, sem conta: TED (um canal), KSI + MrBeast (colaboração), Anirudh Ravichander (música) e um vídeo que não existe (`erro` com o motivo); `inscrever` sem conta = `semConta`, sem chamar o YouTube.
- Página do canal aberta em modo celular (Pixel 7) com o `youtube.js` do app: abre, sem erros, e ocupa uma posição no histórico (é nisso que o voltar se apoia).
