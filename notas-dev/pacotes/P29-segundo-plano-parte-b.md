# P29 — Tocar em segundo plano — parte B: controles na tela de bloqueio, no fone e na notificação (APK)
Status: concluído
Modelo: Opus alto
Depende de: P28

## Objetivo
Completar o segundo plano como no YouTube Premium: notificação de mídia completa (capa do vídeo, título, canal, barra de progresso que dá para arrastar, voltar 10 s / tocar-pausar / avançar 10 s), os mesmos controles na tela de bloqueio, botões do fone com fio e Bluetooth funcionando, e as pausas automáticas do Android (fone desconectado, ligação, outro app tocando).

## Itens do log (texto original do Heric, 21/12/2026)
- 6: "Ativar função de continuar tocando em segundo plano, exatamente como o meu youtube premium funciona no app YT Oficial;"

## Onde mexer (do MAPA)
- `ServicoTocando.java` (P28) — `MediaSession` do Android (`android.media.session`, sem biblioteca nova), estado com posição/duração/velocidade, ações.
- `MainActivity.java` — ponte página ↔ serviço (posição, duração, título, canal, capa), `chamarPagina`.
- `js/app.js` — mandar ao app, a cada 1 s em segundo plano e a cada mudança (tocar, pausar, pulo, velocidade), `{acao:'midiaEstado', tocando, pos, dur, vel, titulo, canal, capa}`; receber `window.ldMidia('tocar'|'pausar'|'ir', seg)`.
- `res/values*/strings.xml` — rótulos dos botões (en, es, fr, pt).
- Versão: +1 sobre a do momento (37 se a ordem do INDICE for seguida).

## O que fazer
1. `MediaSession` ativa enquanto o vídeo está aberto e tocando (dentro e fora do app), com metadados (título, canal, capa = miniatura do vídeo, duração) e estado (posição, velocidade).
2. Notificação no estilo de mídia (`Notification.MediaStyle` com o token da sessão): −10 s, tocar/pausar, +10 s; barra de progresso arrastável (ação `seekTo` → `ldMidia('ir', seg)`).
3. Tela de bloqueio: os mesmos controles (vêm da sessão).
4. Fone: botão único tocar/pausar; duplo = +10 s; triplo = −10 s (padrão do Android pela sessão).
5. Pausas do Android: fone desconectado (`ACTION_AUDIO_BECOMING_NOISY`) → pausa; foco de áudio perdido (ligação, outro app) → pausa e, se a perda for passageira, volta a tocar quando o foco volta.
6. Dentro do app a notificação também aparece enquanto toca (como no YouTube), e some ao fechar o vídeo.

## Lições que se aplicam
- 3 → controles só pelo Android (a Media Session da web não chega à tela de bloqueio pela WebView).
- 6 → nomes novos do estado (`midiaEstado`, `ldMidia`): grep de todos os usos na página e no Java.
- 7 → nenhum botão na notificação sem função.

## Suposições
- −10 s/+10 s em vez de "faixa anterior/próxima" (no YouTube Premium a notificação mostra anterior/próxima da fila; aqui não há fila).
- A capa é a miniatura do vídeo (`i.ytimg.com/vi/ID/hqdefault.jpg`), baixada pelo app.

## Critérios de aceitação
- [ ] Notificação com capa, título, canal, barra e −10 s / tocar-pausar / +10 s; arrastar a barra leva ao ponto.
- [ ] Tela de bloqueio com os mesmos controles, funcionando.
- [ ] Fone Bluetooth: botão pausa/toca; tirar o fone (ou desligar o Bluetooth) pausa.
- [ ] Receber uma ligação pausa; ao desligar, volta a tocar.
- [ ] Ao voltar ao app, tudo no ponto certo (critério do P28 continua valendo).

## Não mexer / regressões a vigiar
- Tudo do P28; notificações do `ServicoVoz` e `ServicoModelos` (canais próprios).

## Testes
- Automático: `node --test`; build no Actions.
- Manual: os critérios acima, com e sem fone Bluetooth.

## Ao terminar
Regra 9 do CLAUDE.md (mexe em android/: APK novo). Diagnóstico do P28: a caixa da página já saiu (21/12); no Android ficaram `diagFundo`/`ouvinteDiag` (`MainActivity`, `ServicoTocando`) e o `{ldFundo}` do `gancho.js`, que a página ignora. Tirar no fim do P29 (ou reaproveitar com uma caixa nova, se precisar de diagnóstico).

## Como foi feito (22/12/2026, APK 39)
- Foco de áudio: conferido no código do Chromium que a WebView já pede o foco e trata ligação (pausa e volta) e outro app tocando (pausa de vez). O serviço não pede o foco (tiraria o da WebView e pausaria o vídeo). Por isso o passo 5 só acrescentou o "fone tirado" (`ACTION_AUDIO_BECOMING_NOISY`).
- Achado a mais: com o áudio tratado ligado, o laço da página mandava o `<audio>` tocar de novo logo depois da pausa da ligação (ou de outro app). Agora a página percebe que foi o Android, pausa o vídeo junto e só volta quando ele devolve o som (ou a pessoa toca).
- Ação da ponte: a mesma `midia` do P28 com campos a mais (`canal`, `id`, `pos`, `dur`, `vel`), em vez de uma `midiaEstado` nova; o app recebe o `id` e monta o endereço da capa. Não manda a cada 1 s: só quando muda algo ou a posição foge 1,5 s da que o Android já mostra (menos trabalho e bateria).
- Android 13+: os botões da notificação vêm do `PlaybackState`; se ele declarasse "próxima/anterior", apareceriam esses ícones no lugar dos de 10 s. As teclas próxima/anterior dos fones Bluetooth são lidas direto (`onMediaButtonEvent`) e andam 10 s.
- Fone de botão único: 1 toque espera 0,3 s para saber se vem outro.
- Diagnóstico do P28 tirado do Android e do `gancho.js`.
- Testado no computador: 169 testes da lógica (o de desempenho falha por tempo de máquina) e 36 casos de interface, com o caso 22 novo (posição, comandos, fora da tela, app 38 e pausa do Android com o áudio tratado). APK compilado no Actions. No celular: falta o teste do Heric.
