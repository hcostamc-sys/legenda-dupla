# P20 — Tela inicial: nome no meio, Meus vídeos à esquerda e botão de informações (APK)
Status: concluído
Modelo sugerido: Sonnet
Depende de: nada

## Objetivo
Reorganizar a barra de cima da tela inicial (YouTube do app): "Meus vídeos" no canto superior esquerdo, ícone + nome do app centralizados, e um botão novo com ícone de "i" que abre uma janela com informações úteis do app.

## Itens do log (texto original do Heric, 09/12/2026)
- 2: "Na tela home, o ícone e nome do apk deve ficar no meio, o botão Meus Vídeos deve ir para o canto superior esquerdo, e adicionamos um botão com ícone de info para colocarmos detalhes úteis do app como versão e se tiver algo mais importante"

## Onde mexer (do MAPA)
- `MainActivity.java` — `criarPainelYoutube` (barra com `icone`, `nome`, `meus`, `botaoEntrar`, ~linha 430); `atualizarBotaoEntrar`.
- `res/values*/strings.xml` — textos novos (rótulo de acessibilidade e textos da janela; en, es, fr, pt).
- `android/app/build.gradle` e `VERSAO_APK` — subir para 32 / '0.32'.

## O que fazer
1. Barra em três partes: esquerda = "Meus vídeos"; centro = ícone + nome (centralizado na tela de verdade, não no espaço que sobra); direita = botão "i" e, quando aparece, "Entrar". Usar `FrameLayout`/pesos iguais dos lados para o centro não andar quando "Entrar" some.
2. Botão "i" (ícone redondo, mesmo tamanho de toque dos outros, 38 dp) → janela nativa simples, fundo escuro como o app, com:
   - versão do app (`versionName`) e da página carregada (`CACHE` do sw.js, pedir à página ou ler da WebView);
   - o que o app faz em 2 linhas; link do site/projeto;
   - "Tratamento do áudio": modelo baixado ou não e o tamanho; espaço ocupado pelo app (se for simples de obter);
   - botão Fechar.
   (Suposição: estes são os "detalhes úteis"; o Heric pode pedir outros depois.)
3. Subir versão (32), textos traduzidos nas 4 línguas.

## Critérios de aceitação
- [ ] "Meus vídeos" no canto esquerdo; ícone e nome no meio da tela, com e sem o botão Entrar.
- [ ] Botão "i" abre a janela com a versão certa (0.32) e fecha.
- [ ] Nada cortado num celular de 360 dp com o botão Entrar visível (se não couber, o nome encolhe ou some, o ícone fica).

## Não mexer / regressões a vigiar
- `abrirMeusVideos`, `entrarNaConta`, `escolherVideo`, a injeção de `youtube.js`.

## Testes
- Automático: só o build do Actions.
- Manual: instalar o APK 0.32 → tela inicial → posições; sair da conta / entrar → nome continua no meio; tocar "i" → janela com versão.

## Ao terminar
Regra 9 do CLAUDE.md (mexe em android/: APK novo).
