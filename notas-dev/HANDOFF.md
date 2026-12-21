# HANDOFF
P28 (tocar em segundo plano, parte A) em andamento. P26 marcado como concluído; relato da busca com IA virou o P32 (triagem, sem código).

## Plano de execução do P28
Decisão de execução: o diagnóstico do passo 1 e o caminho A vão juntos no mesmo APK (37). Assim um único teste do Heric mostra se o som segue e, se não seguir, quem pausou. Se o caminho A falhar, o diagnóstico guia o caminho B no "Falhou:".

Ajuste ao pacote: o serviço entra em primeiro plano quando o vídeo começa a tocar dentro do app (e não só ao sair). O Android 12+ recusa começar serviço em primeiro plano com o app já fora da tela; o YouTube também mostra a notificação enquanto toca. Pausado, o serviço fica 10 min e some.

1. `assets/gancho.js` (v7), só no quadro do player: `document.hidden`/`visibilityState`/`webkitHidden` sempre visíveis; `visibilitychange` barrado no `window` (captura). Manda à página `{ldFundo:true, evento}` com o estado real ao esconder/mostrar e quando o vídeo pausa ou toca com o quadro escondido.
2. `ServicoTocando.java` (novo): primeiro plano tipo `mediaPlayback`, `MediaSession` mínima (tocar/pausar), notificação `MediaStyle` com título e tocar/pausar, toque abre o app; `WAKE_LOCK` parcial e trava do Wi‑Fi só tocando; 10 min pausado → para; `parar` ao fechar o vídeo, `onTaskRemoved` e `onDestroy` da Activity. Comandos → `ouvinte` → `window.ldMidia`; linhas de diagnóstico → `window.ldDiagFundo`.
3. `MainActivity`: ação `midia` (`estado` tocando/pausado/fechado + `titulo`), ouvintes, diagnóstico em `onPause/onStop/onStart/onResume`, `setRendererPriorityPolicy(IMPORTANT, false)`, `VERSAO_APK` 37; manifesto (permissão `FOREGROUND_SERVICE_MEDIA_PLAYBACK` + serviço); `build.gradle` 37/'0.37'; textos en/pt/es/fr.
4. `js/app.js`: `APK_FUNDO` = 37; `iniciarLaco` com a página escondida = `setInterval` de 1 s (`S.lacoFundo`) que chama `tique(true)` (sem desenhar legenda/barra nem conferir rede); `pararLaco` (grep de `S.raf`, lição 6); `visibilitychange` não desliga a voz no app 37+; `contarTempoAssistido` conta escondido no modo fundo; `avisarMidia` em `aoMudarEstado`, `lerTitulo` e `encerrarPlayer`; `window.ldMidia`; diagnóstico `S.fundo.diag` + caixa `#diag-fundo` (Copiar/Fechar) ao voltar depois de >3 s fora com o vídeo tocando, com resumo (tempo do vídeo ao sair e ao voltar).
5. `index.html` + `css/app.css` (caixa do diagnóstico), `sw.js` (`CACHE` ld-v62).
6. Testes: `node --test`, `node --check` dos JS, e2e se o Python/Playwright rodar aqui; build no Actions.

Riscos: Java só compila no Actions (conferir imports); aviso de rede falso ao voltar (P03/P04: `voltouAoApp` continua); tempo assistido (P08) contado em dobro (o laço da tela e o de fundo nunca rodam juntos: `pararLaco` antes de cada um); `appVisivel` dos outros serviços não muda.

## Feito
- (nada ainda)
