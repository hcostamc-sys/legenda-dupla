# P31 — Canal, Inscrever-se, compartilhar e copiar — parte B, linha no topo da caixa de legenda
Status: pendente
Modelo: Opus médio
Depende de: P30, P26

## Objetivo
No topo da caixa de legenda, uma linha com: à esquerda, a foto do canal num círculo (toque = página do canal) e o botão "Inscrever-se" ao lado; à direita, o botão de compartilhar e, à direita dele, o botão de copiar (só ícone). Todos com a mesma altura e alinhados pelo meio, no estilo do app.

## Itens do log (texto original do Heric, 21/12/2026)
- 3: "Deve haver um ícone circular (com imagem do perfil do canal do atual video) no canto superior esquerdo do campo de legendas, para ir direto para a página home do canal, e do lado direito do ícone circular do canal, tem que ter o botão "Inscrever-se" (tudo funcional no sistema do YouTube);"
- 5: "Deve haver um botão de compartilhar no canto superior direito do campo de legenda, e do lado direito dele, um botão de ícone "copiar" (somente ícone). Tudo deve estar com tamanhos alinhados;"
- Referência: print de 21/12 — a caixa de legenda tem espaço vazio no topo, acima da fala anterior.

## Onde mexer (do MAPA)
- `index.html` — `#caixa-legenda` (hoje: `#dica-ab` e `.legenda-meio`): linha nova `#caixa-topo` antes de `.legenda-meio`.
- `css/app.css` — `.caixa-legenda` e a linha nova; modo lista e modo uma fala; tela cheia deitada (`imersivo`).
- `js/app.js` — `abrirVideo` (pede `{acao:'canal'}`), `fecharVideo` (limpa), `window.ldCanal`/`ldInscricao`/`ldCopiado` (P30), `copiar` (já existe, com `navigator.clipboard`), `ligarGestos` da caixa (os toques nos botões não podem virar toque na legenda nem arraste); tirar o diagnóstico do P30.
- `js/comentarios.js` (ou novo `js/canal.js`, puro) — texto do link de compartilhar e do texto copiado; teste em `tests/`.
- `sw.js` — `CACHE`.

## O que fazer
1. Linha `#caixa-topo` dentro da caixa, no topo, sem empurrar a fala atual para baixo além do espaço que já sobra (medir em 360×640 e 412×915 dp, modo lista e modo uma fala). Altura dos 4 elementos: 32 px; foto 32 px redonda; "Inscrever-se" = pílula branca com letra preta (como no YouTube), "Inscrito" = pílula cinza escura com letra clara; compartilhar e copiar = círculos de 32 px com ícone de 18 px, fundo `--fundo-3`, como os botões de baixo em tamanho menor.
2. Foto: enquanto não chega, círculo com a inicial do canal (`inicialAutor`/`corAutor` do P22). Toque → pausa o vídeo e `{acao:'abrirCanal', url}`.
3. Inscrever-se: com conta, toque troca na hora para "Inscrito" e manda `inscrever`; erro → volta e aviso curto. "Inscrito" tocado → pergunta "Cancelar inscrição em <canal>?" (como no YouTube) → `inscrever:false`. Sem conta → aviso "Para se inscrever, entre na sua conta do YouTube pelo botão Entrar da tela inicial." (o mesmo jeito do P26). App sem as ações do P30 → foto, Inscrever-se, compartilhar e copiar do app apagados com o aviso "Atualize o app para usar este botão" (lição 7).
4. Compartilhar: `{acao:'compartilhar'}` com o link `https://youtu.be/ID?t=SEG` (segundo atual, inteiro) e o título do vídeo. Fora do app (navegador): `navigator.share` se existir, senão copia o link.
5. Copiar: copia a fala que está na tela — linha original e, se houver, a tradução embaixo — pelo `{acao:'copiarTexto'}` no app (lição 3), senão pelo `copiar` que já existe; aviso "Copiado." só quando o Android não mostrar o dele.
6. Tela cheia deitada e janelas abertas: a linha segue a caixa (se a caixa some, ela some junto).
7. Toques nos 4 botões não abrem o cartão da palavra nem contam como arraste/segurar da caixa (parar a propagação antes do `ligarGestos` da caixa).
8. Tirar o diagnóstico do P30; trocar `CACHE`.

## Lições que se aplicam
- 1 → grep de `caixa-legenda` em `index.html`, `css/app.css`, `js/app.js` e `tests/e2e_test.py` (modo lista, modo uma fala, imersivo).
- 2 → print em 360 px: os 4 elementos com a mesma altura e o meio na mesma linha; foto e "Inscrever-se" alinhados à esquerda da fala, compartilhar e copiar à direita; nada grande demais; comparar com o pedido ("canto superior esquerdo", "do lado direito", "somente ícone", "tamanhos alinhados").
- 3 → copiar e compartilhar pelo Android.
- 7 → nenhum botão sem função; botão sem suporte fica apagado com aviso.

## Suposições
- Copiar = a fala da tela (original + tradução). Se o Heric preferir copiar o link do vídeo, troca só o texto do passo 5.
- Compartilhar = link do vídeo no segundo atual (quem abre cai no mesmo ponto).
- Não mostrar o número de inscritos na linha (não foi pedido; ocuparia espaço).

## Critérios de aceitação
- [ ] Ao abrir um vídeo: foto redonda do canal no canto superior esquerdo da caixa, "Inscrever-se" ao lado; compartilhar e copiar no canto superior direito, copiar mais à direita; os 4 da mesma altura, alinhados.
- [ ] Foto → página do canal no YouTube do app; voltar → vídeo no mesmo ponto.
- [ ] Inscrever-se (com conta) → "Inscrito" e conferido no app oficial; tocar de novo → pergunta → cancela.
- [ ] Sem conta → aviso para entrar, sem abrir o app oficial.
- [ ] Compartilhar → janela do Android com o link no segundo atual.
- [ ] Copiar → a fala da tela vai para a área de transferência (colar no WhatsApp para conferir).
- [ ] A legenda continua visível inteira; tocar nas palavras e arrastar a caixa funcionam como antes.

## Não mexer / regressões a vigiar
- Gestos da caixa (P07: segurar = volta ao começo da fala), cartão da palavra, modo lista/uma fala, tela cheia, `#dica-ab`.

## Testes
- Automático: `node --test` (texto do link e do copiado); `python3 tests/e2e_test.py` (caixa e gestos com `?mock=1`).
- Manual: os critérios acima no celular, deitado e em pé.

## Ao terminar
Regra 9 do CLAUDE.md (só página: "só fechar e abrir o app").
