# P40 — Compartilhar com a janela do app oficial (APK)
Status: testar (24/12/2026; APK 45)
Modelo: Opus alto
Depende de: P37, P30

## Objetivo
"Compartilhar" abre uma janela como a do app oficial do YouTube: fileira de apps com os ícones de verdade, "Copiar link" e "Quick Share", no lugar da lista de texto "Share" do site.

## Itens do log (texto original do Heric, 24/12/2026, com três prints)
1. "Ao clicar em compartilhar (nos 3 pontinhos verticais do vídeo), a função de compartilhamento não está igual a do app oficial youtube conforme dei exemplo na imagem anexada. Corrija"

## Causa
A janela "Share" é do site do YouTube (m.youtube.com). Conferido na página real: o site não usa `navigator.share`; pede `share/get_share_panel` e abre um `bottom-sheet-container` com o link em `input.unified-share-url-input` e os destinos em texto.

## Decisão de projeto
- Uma janela nativa do app (`JanelaCompartilhar.java`), usada por TODOS os botões de compartilhar: 3 pontinhos, Shorts e o da linha do canal (os dois últimos abriam a janela do Android).
- O link é o que o site gerou (serve para vídeo, Short, canal e playlist). A folha do site fica invisível e é fechada pelo próprio botão dela.
- A fileira de contatos do print ("Compartilhando como…") são conversas de dentro do app do YouTube; o site não as oferece e o Android não deixa um app ler contatos de outro. Não desenhar (lição 7). "Mais", no fim da fileira, abre a janela do Android, que tem as pessoas do WhatsApp etc.

## Onde mexer (do MAPA)
- `android/app/src/main/assets/youtube.js`: seção nova "compartilhar" (fora da tela de Shorts).
- `MainActivity.java`: `aoMensagemDoYoutube` (ação `compartilharLink`), `compartilhar` (abre a janela nova; a do Android vira `compartilharPeloAndroid`).
- `JanelaCompartilhar.java` (novo), `AndroidManifest.xml` (`queries`: sem isso o Android 11+ esconde os outros apps), ícones em `res/drawable`, textos em `res/values*`.
- APK 45 nos três lugares; `tests/e2e_test.py`; MAPA e MANUAL. A página não muda (sem trocar `CACHE`).

## O que fazer
1. `youtube.js`: com a ponte do app, esconder por CSS a folha que tem `.unified-share-url-input`; observador lê o link, manda `{acao:'compartilharLink', link, titulo}` uma vez e fecha a folha. Sem ponte ou sem link: a folha do site aparece como antes.
2. `MainActivity`: aceitar só `https` de `youtube.com`/`youtu.be`.
3. `JanelaCompartilhar`: medidas do print do app oficial (cartão a 8 dp das bordas; ícone redondo de 56 dp a cada 84 dp; linhas de 64 dp com círculo de 48 dp; fundo #212121). Fecha com toque fora, voltar e arrastar para baixo. Erro ao montar → janela do Android.
4. "Quick Share" só aparece se o celular tiver.

## Lições que se aplicam
- 1 → os três botões de compartilhar abrem a mesma janela.
- 2 → print da janela comparado com o do app oficial (emulador no Actions, numa branch `voz-p40`).
- 3 → lista de apps e cópia pelo Android, não pelo WebView.
- 7 → nada sem função: sem fileira de contatos; Quick Share só se existir.
- 9 → folha do site conferida na página real em modo celular.

## Suposições
- Ordem dos apps: WhatsApp, Gmail, Telegram, Instagram, Mensagens e outros comuns primeiro; o resto em ordem alfabética.

## Critérios de aceitação
- [ ] 3 pontinhos → Compartilhar: sobe a janela nova, sem piscar a lista "Share".
- [ ] Tocar num app abre o app com o link certo.
- [ ] Copiar link copia; Quick Share abre; Mais abre a janela do Android.
- [ ] Fecha com toque fora, voltar e arrastar para baixo; a lista do YouTube continua no mesmo lugar.
- [ ] Shorts e botão da caixa de legenda abrem a mesma janela.

## Não mexer / regressões a vigiar
- Salvar na playlist e o menu dos 3 pontinhos (mesma folha do site), comentários do Short (P39), voltar do celular.

## Testes
- `node --test`; `tests/e2e_test.py` (caso 15, parte nova); `tests/youtube_aba_*`; página real do YouTube; compilação e print no Actions.
- Manual: os critérios acima no celular.

## Ao terminar
Regra 9 do CLAUDE.md (APK novo: 45).

## Resultado (24/12/2026)
Feito como planejado (APK 45; a página não mudou).
- Página real do YouTube (Pixel 7): 3 pontinhos na busca e no canal, botão da página de vídeo e playlist → link e título certos, nenhum quadro com a lista antiga, segunda vez funciona, a lista não sai do lugar. Sem conta, o site não manda "Compartilhar" nos 3 pontinhos: no teste, o item foi acrescentado com o comando real do site.
- Android 14 simulado (Actions): janela, voltar, arrastar, toque fora, copiar, tocar num app, "Mais", letra grande, gestos, três botões e deitado, sem travamento.
- "Copiar para a área de transferência" do Google Drive fica fora da fileira (repetia o Copiar link).
- Só no celular do Heric: 3 pontinhos com a conta conectada, WhatsApp/Telegram/Instagram na fileira e o Quick Share da Samsung.
