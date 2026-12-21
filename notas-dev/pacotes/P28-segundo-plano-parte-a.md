# P28 — Tocar em segundo plano — parte A: o som continua fora do app e com a tela apagada (APK + página)
Status: concluído
Modelo: Opus extra alto (investigar: atravessa o app, a página e o player do YouTube; caminho ainda não provado)
Depende de: nada (fila: depois do P26)

## Objetivo
Com um vídeo aberto no Legenda Dupla, sair do app (botão de início, trocar de app) ou apagar a tela não para o som: o vídeo continua tocando do mesmo jeito, como no YouTube Premium. Aparece a notificação de mídia com tocar/pausar. Ao voltar ao app, vídeo, barra e legenda estão no ponto em que o som está. Os controles completos (tela de bloqueio, fone Bluetooth, barra e ±10 s na notificação) são a parte B (P29).

## Itens do log (texto original do Heric, 21/12/2026)
- 6: "Ativar função de continuar tocando em segundo plano, exatamente como o meu youtube premium funciona no app YT Oficial;"

## Como é hoje (conferido na triagem)
- `js/app.js`, `ligarEventos` → ouvinte `visibilitychange`: com a página escondida, desliga o áudio tratado (`voz.desligar()`), salva a posição e para o laço (`cancelAnimationFrame(S.raf)`); ao voltar, `voltouAoApp` e `iniciarLaco`.
- O player é o iframe do YouTube (`PlayerYouTube`, `js/player.js`) dentro da WebView `web` da `MainActivity`; o Chromium avisa a página e o iframe que estão escondidos, e o player do YouTube pausa sozinho quando não está visível (comportamento a confirmar no passo 1).
- `MainActivity.onPause` só marca `appVisivel = false` (não chama `web.onPause()` nem `pauseTimers()`).
- O manifesto já tem `FOREGROUND_SERVICE` e `WAKE_LOCK`; não tem `FOREGROUND_SERVICE_MEDIA_PLAYBACK`.

## Onde mexer (do MAPA)
- `MainActivity.java` — `onPause`/`onResume`/`onStop`, `aoMensagem` (ações novas), `chamarPagina`, `VERSAO_APK`.
- Serviço novo `ServicoTocando.java` (primeiro plano, tipo `mediaPlayback`) + `AndroidManifest.xml` (permissão `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, declaração do serviço).
- `android/app/src/main/assets/gancho.js` — dentro do player: o que o faz pausar quando escondido.
- `js/app.js` — ouvinte `visibilitychange` (não parar o som quando o app manda tocar em segundo plano), `voltouAoApp`, `salvarPosicao`; `js/voz.js` — áudio tratado em segundo plano.
- `res/values*/strings.xml` — textos da notificação (en, es, fr, pt).
- `android/app/build.gradle` e `VERSAO_APK` — +1 sobre a versão do momento (37 se a ordem do INDICE for seguida; o P25 usou a 36).

## O que fazer
1. Investigar primeiro, com diagnóstico na tela (regra 6): uma lista com hora de cada evento (página escondida/visível, estado do player 1/2, `document.hidden` dentro do iframe, `onPause`/`onStop` do app) que fica guardada e aparece ao voltar ao app, com botão Copiar. Teste: tocar vídeo → botão de início → esperar 30 s → voltar; e o mesmo apagando a tela. Anotar no HANDOFF quem pausa (o player do YouTube pelo `visibilitychange`, o Chromium ao esconder a WebView, ou o Android ao parar a Activity).
2. Caminho A (preferido, mantém o player de hoje):
   a) serviço em primeiro plano `ServicoTocando` (tipo `mediaPlayback`) iniciado quando a página avisa "tocando" e o app vai para segundo plano; segura `WAKE_LOCK` parcial e trava o Wi‑Fi enquanto toca; para quando pausa por 10 min, quando fecha o vídeo ou quando o app é fechado;
   b) notificação de mídia mínima: título do vídeo, tocar/pausar (manda à página `window.ldMidia('tocar'|'pausar')`), toque na notificação abre o app;
   c) dentro do player (gancho): fazer o player achar que continua visível — sobrepor `document.hidden`/`visibilityState` (sempre `false`/`'visible'`) e barrar o evento `visibilitychange` no iframe, só quando o app avisar que o segundo plano está ligado;
   d) na página: com o segundo plano ativo, não desligar o áudio tratado nem parar o relógio; trocar o laço por um `setInterval` de 1 s só para `salvarPosicao`, `gravarTempoAssistido` e a sincronia do áudio tratado (o `requestAnimationFrame` não roda escondido).
3. Caminho B (se o A não segurar o som com a tela apagada): ao ir para segundo plano, pausar o vídeo e tocar no app o áudio do mesmo ponto pelo NewPipe (`ObterAudio`, o mesmo do tratamento do áudio; se o vídeo já foi tratado, o arquivo tratado local) com o `MediaPlayer` do Android; ao voltar, levar o vídeo ao ponto do áudio e continuar. Sem biblioteca nova. Anotar no HANDOFF o atraso para começar.
4. Se nenhum caminho funcionar: parar, escrever o que foi visto e passar o P29 para "aguardando decisão".
5. Sem o app 37+ (página aberta num APK antigo): nada muda.
6. Subir a versão; textos da notificação nas 4 línguas.

## Lições que se aplicam
- 3 → nada de API do navegador para mídia em segundo plano (Media Session da web não segura a WebView); tudo pelo app.
- 4 → falha de rede durante o segundo plano: o aviso de rede da página não roda escondido; ao voltar, conferir a rede uma vez (`conferirInternet(true)` já faz).
- 6 → se mudar `S.raf`/o laço, grep de todos os usos (`iniciarLaco`, `tique`, `cancelAnimationFrame`).

## Suposições
- Vale só para o vídeo aberto no Legenda Dupla (não para a lista da tela inicial).
- "Exatamente como o Premium" = o som segue ao sair do app e com a tela apagada, com notificação de mídia; a legenda não aparece fora do app. Imagem em janelinha (picture-in-picture) não foi pedida: fica fora (ver "Sugestões" da triagem).
- Repetição A–B e o loop da fala (tecla L) funcionam em segundo plano só se o intervalo de 1 s bastar; se não, ficam desligados fora do app (anotar).

## Critérios de aceitação
- [ ] Vídeo tocando → botão de início → o som continua por pelo menos 5 min; notificação com título e tocar/pausar.
- [ ] Tela apagada (botão de ligar) → o som continua por pelo menos 5 min.
- [ ] Pausar pela notificação pausa; tocar volta do mesmo ponto.
- [ ] Voltar ao app → vídeo, barra e legenda no ponto do som, sem pulo e sem "tentando reconectar" falso.
- [ ] Com o tratamento do áudio ligado, o som tratado continua em segundo plano e segue sincronizado ao voltar.
- [ ] Fechar o vídeo ou o app → a notificação some e o som para.
- [ ] O tempo assistido (P08) conta o tempo ouvido em segundo plano.

## Não mexer / regressões a vigiar
- Aviso de rede e anel de carregando (P03/P04): voltar do segundo plano não pode dar falso alarme.
- Ponto salvo ao abrir vídeo (`_ler`/`revelar`), tempo assistido (P08), `ServicoVoz`/`ServicoModelos` (notificações próprias, `appVisivel`).

## Testes
- Automático: `node --test`; `python3 tests/e2e_test.py` (o laço com `?mock=1`); build no Actions.
- Manual: os critérios acima, com Wi‑Fi e com dados móveis; depois de cada teste, abrir o diagnóstico e copiar se algo falhar.

## Ao terminar
Regra 9 do CLAUDE.md (mexe em android/: APK novo). Tirar o diagnóstico se o P29 não precisar dele.

## Como foi feito (21/12/2026)
- Diagnóstico (passo 1) e caminho A no mesmo APK 37: um teste só mostra se o som segue e, se não, quem pausou (caixa "Teste do segundo plano" ao voltar ao app, com "Copiar diagnóstico").
- O serviço entra em primeiro plano quando o vídeo começa a tocar no app (o Android 12+ não deixa começar fora da tela); a notificação aparece já tocando no app, como no YouTube. Pausado por 10 min, some.
- Repetição A–B e loop da fala seguem no laço de 1 s fora do app (podem passar até 1 s do fim antes de voltar).
- 21/12, "Falhou" (APK 37): o diagnóstico mostrou o vídeo pausando ao esconder o app e de novo a cada "tocar" da notificação: quem pausa é o Chromium da WebView, não o código do YouTube. Correção no APK 38: `WebViewTocando` segue "visível" com um vídeo aberto; o app avisa a página por `ldAppFora` (o `visibilitychange` não chega mais).
- Testado no computador com o player falso: escondida, o vídeo segue, o tempo assistido conta, tocar/pausar da notificação respondem, a caixa aparece ao voltar sem aviso de rede falso; no app 36 nada muda. No celular: falta o teste do Heric.
- 21/12: teste do Heric no APK 38 passou (fora do app 11 s, o vídeo andou 11 s, tocou o tempo todo). Pacote concluído. A caixa do diagnóstico saiu da página (aparecia a cada volta ao app); as linhas do lado do Android (`diagFundo`, `ouvinteDiag`, `{ldFundo}` do gancho) ficaram sem efeito, para o P29 tirar ou reaproveitar.

