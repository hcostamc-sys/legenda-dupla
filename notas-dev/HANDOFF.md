# HANDOFF
Pedido do Heric (22/12/2026, à noite): "Não espere minhas próximas msgs para prosseguir com todas as pendências, coloque todas em início de nova sessão automática até vc fazer todas pendências." → P29 (esta sessão), depois P30 e P31, cada um em sessão nova, em sequência (mexem nos mesmos arquivos), sem esperar o teste do celular entre eles. O Heric testa tudo junto de manhã.

## P29 — plano de execução (APK 39)
Descoberta (código do Chromium, `AudioFocusDelegate.java` e `media_session_impl.cc`): a WebView já pede o foco de áudio sozinha; ligação (perda passageira) pausa e, ao acabar, volta a tocar; outro app tocando pausa de vez. O serviço NÃO pode pedir o foco: o pedido dele tiraria o da WebView e pausaria o vídeo.
Riscos: com o áudio tratado, o laço da página dava `play()` de novo no `<audio>` pausado pela ligação (tocaria por cima da ligação ou pausaria o outro app).
- [x] 0. P32 concluído (teste ok): diagnóstico temporário da busca com IA fora.
- [x] 1. `js/midia.js` (puro, com teste): quando avisar o app (mudou estado, título, canal, velocidade, duração, ou a posição saiu do previsto em mais de 1,5 s) e leitura do comando ("ir:SEG", "pular:±10").
- [x] 2. `js/app.js`: `avisarMidia` com posição, duração, velocidade, canal e id (app 39+; antes, como hoje); laços avisam os pulos; `window.ldMidia` com ir/pular. `js/player.js`: `canal()`.
- [x] 3. `js/voz.js`: pausa do `<audio>` feita pelo sistema (ligação, outro app) → a página pausa o vídeo e não insiste; a volta do sistema → toca.
- [x] 4. `ServicoTocando.java`: sessão completa (capa baixada pelo id, título, canal, duração, posição, velocidade, arrastar), notificação −10 / tocar-pausar / +10 com ícones próprios, botões do fone (1, 2, 3 toques e teclas próxima/anterior), fone tirado → pausa.
- [x] 5. `MainActivity.java`: campos novos da ação `midia`; sai `diagFundo`/`ouvinteDiag`; `gancho.js`: sai o `{ldFundo}`. Textos nas línguas.
- [ ] 6. Versão 39, `CACHE` ld-v66, `node --test`, navegador com o player falso, build no Actions, MAPA, INDICE, pacote em "testar".
Conferência dos critérios: página (posição, comandos, pausa do sistema) no navegador com o player falso; tela de bloqueio, fone e ligação = roteiro do Heric.
