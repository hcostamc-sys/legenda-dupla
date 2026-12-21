# P27 — Nome do app sempre ao lado do ícone, "i" menor e vídeo sem a nota da Wikipédia (APK)
Status: concluído
Modelo: Sonnet alto
Depende de: nada

## Objetivo
1. Na tela inicial, o nome "Legenda Dupla" aparece sempre ao lado do ícone, no meio da barra de cima, em qualquer largura de celular, com e sem o botão Entrar.
2. O círculo do botão "i" fica menor, no tamanho visual do ícone do app.
3. A nota de informação que o YouTube põe sobre o vídeo (painel com ícone de documento, ex.: "Morte de Osama bin …", fonte Wikipédia) não aparece mais no player.

## Itens do log (texto original do Heric, 21/12/2026)
- 1: "Deve haver nome do app junto do ícone no meio do topo página home do app, deixando visualmente tudo bem posicionado;"
- 2: "Círculo externo do Ícone "I" ficou muito grande, diminua um pouco;"
- 7: "A nota de informação do video (fonte Wikipedia) fica atrapalhando visualizer o video conforme mostra print" — print: vídeo "How the CIA Found Osama bin Laden", painel escuro com barra azul à esquerda, ícone de documento com "i" e o texto "Morte de Osama bin …" no canto superior esquerdo do vídeo.

## Causa (conferida na triagem)
- Item 1 = falha do P20: `ajustarCentroBarra` (`MainActivity.java`) põe margens iguais pelo lado mais largo (Meus vídeos de um lado; "i" + Entrar do outro) e, se o nome não cabe no que sobra, esconde o nome (`View.GONE`). Sem conta (botão Entrar visível) o lado direito fica largo e, em celulares de ~360–400 dp, o nome some. O próprio P20 aceitou esse "some"; o pedido era ícone e nome no meio (lição 8).
- Item 7: o painel é o "info panel" do player do YouTube (contexto da Wikipédia). A lista `CSS` de `assets/gancho.js` (seção "player limpo") esconde título, marca, cartões etc., mas não tem nenhum nome de "info panel".

## Onde mexer (do MAPA)
- `MainActivity.java` — `criarPainelYoutube` (botão `info` = `criarBotao("i")` em 38×38 dp; `nome` 17 sp; `meus`; `botaoEntrar`), `ajustarCentroBarra`, `criarBotao` (só ler, para saber o desenho do círculo).
- `android/app/src/main/assets/gancho.js` — array `CSS` (seção "player limpo").
- `android/app/build.gradle` (versionCode/versionName 33 → 34 / '0.34') e `VERSAO_APK` (33 → 34).

## O que fazer
1. Botão "i" (item 2): o círculo desenhado passa de 38 dp para 30 dp (mesma altura visual do ícone do app, 30 dp), letra "i" de 19 sp para 16 sp, ainda centralizada. A área de toque continua com pelo menos 38 dp (círculo menor dentro de uma área transparente maior, ex.: `InsetDrawable` no fundo ou margem/padding), para não ficar difícil de tocar.
2. Nome sempre visível (item 1), em `ajustarCentroBarra`:
   a) nunca usar `View.GONE` no nome;
   b) se o nome não cabe no espaço livre com o centro exato, diminuir a letra do nome passo a passo (17 → 13 sp, de 1 em 1) até caber;
   c) se ainda não couber a 13 sp, o bloco ícone + nome deixa de ficar no meio exato e usa o espaço entre os dois lados (margens = largura real de cada lado + 6 dp), com o nome em 13 sp; só aí, se faltar mesmo assim, o nome ganha reticências no fim — nunca some;
   d) recalcular quando o botão Entrar aparece ou some (os ouvintes de layout já existem).
   Antes de mexer, medir as larguras reais (Meus vídeos, "i", Entrar, nome) em 360, 393 e 412 dp e anotar no HANDOFF qual passo cada largura usa. Se o "i" menor (passo 1) já bastar, ótimo.
3. Nota da Wikipédia (item 7): acrescentar à lista `CSS` do `gancho.js` os nomes do painel de informação: `.ytp-info-panel-preview, .ytp-info-panel-detail, .ytp-info-panel-detail-skrim, .ytp-info-panel-action-item` e, na linha das "variações de nome", `[class*="info-panel"]` (com o mesmo `:not(.video-ads *):not([class*="ad-"])`).
   Em erro (a nota continua aparecendo no celular): o nome da classe no player do celular é outro. Fazer então um diagnóstico provisório (regra 6): o gancho manda à página, por postMessage, as classes dos elementos visíveis no canto superior esquerdo do player; a página mostra o texto com botão Copiar. Com o nome certo, acrescentar à lista e tirar o diagnóstico.
4. Subir a versão: 34 / '0.34' e `VERSAO_APK` = 34.

## Lições que se aplicam
- 1 → o nome e o "i" só existem na barra nativa da tela inicial (conferir com grep `info_desc`/`nomeBarra` que não há outra cópia); a nota só existe dentro do player (gancho).
- 2 → print (ou medida) em 360 dp antes e depois: ícone e nome lado a lado no meio, "i" do mesmo tamanho visual do ícone, nada cortado; comparar com o pedido palavra por palavra ("junto do ícone", "no meio", "bem posicionado").
- 8 → nada de reserva que esconde o nome: encolher o resto antes.

## Suposições
- "Diminua um pouco" = círculo de 38 para 30 dp (do tamanho do ícone do app). Se o Heric quiser outro tamanho, é ajuste de 1 número.
- A nota some sempre (não há opção para mostrar).

## Critérios de aceitação
- [ ] Tela inicial sem conta (botão Entrar visível): ícone + "Legenda Dupla" juntos no meio da barra, nome inteiro.
- [ ] Com conta (sem o botão Entrar): o mesmo, no meio exato da tela.
- [ ] Círculo do "i" visivelmente menor, do tamanho do ícone; tocar nele abre a janela de informações como antes.
- [ ] O vídeo do print (ou outro com nota da Wikipédia, ex.: assuntos históricos) abre sem o painel "Morte de Osama bin …"; o "Pular anúncio" continua aparecendo nos anúncios.
- [ ] APK 0.34 compila no Actions; a janela do "i" mostra 0.34.

## Não mexer / regressões a vigiar
- `abrirMeusVideos`, `entrarNaConta`, `abrirInformacoes`, `atualizarBotaoEntrar`, injeção do `youtube.js`.
- Nada de anúncio escondido no gancho (o "Pular anúncio" precisa aparecer); o botão grande de tocar antes do primeiro play.

## Testes
- Automático: `node --test` (nada da página muda, só conferir); build no Actions.
- Manual (celular): instalar o APK 0.34 → tela inicial → nome ao lado do ícone, no meio → tocar "i" → janela abre, versão 0.34 → tocar Entrar, entrar na conta → nome continua no meio → abrir "How the CIA Found Osama bin Laden" → sem a nota da Wikipédia; num vídeo com anúncio, "Pular anúncio" aparece.

## Conferência (Claude, antes de entregar)
- Nome nunca some: `View.GONE` saiu; a conta usa a medida dos textos (360/393/412 dp, com e sem o Entrar) e cai no último recurso com reticências. Estimativa (Arial negrito, mais largo que o Roboto do celular): 360 dp = botões compactos + nome 14 sp; 393 e 412 dp = botões compactos + nome 17 sp.
- "i": círculo de 30 dp, letra 16 sp, toque de 38 dp; o clique `abrirInformacoes` não mudou.
- Nota: `.ytp-info-panel-*` e `[class*="info-panel"]` na lista `CSS`; sem anúncio escondido. Se a nota continuar no celular, o nome da classe é outro: fazer o diagnóstico da regra 6 (passo 3 deste arquivo).
- Não compila aqui (sem Android SDK): conferir o APK no Actions. `node --test`: 144 de 145; o que falha é o teste de tempo "4.000 falas em menos de 100 ms" (700 ms neste computador), que falha igual sem as minhas mudanças.

## Teste do Heric (21/12/2026) e correção (APK 0.35)
- Passou: "i" menor, janela abre com 0.34. Falhou: a nota da Wikipédia continuava. "Pular anúncio" não testado (YouTube Premium, sem anúncios). Dúvida no passo do Entrar (explicado de novo no roteiro).
- Causa: o player do celular desenha a nota como `ytm-embeds-info-panel-renderer` (classe `ytmEmbedsInfoPanelRendererHost`), sem hífen, e não `.ytp-info-panel-*`. Conferido abrindo o vídeo no player embutido com Playwright em modo Pixel 7.
- Correção: esses nomes e `[class*="InfoPanelRenderer"]` na lista `CSS` do `gancho.js`. Com o `gancho.js` novo, no mesmo teste a nota fica `display: none` e o vídeo aparece normal. Versão 35 / '0.35'.

## Ao terminar
Regra 9 do CLAUDE.md (mexe em android/: APK novo).
