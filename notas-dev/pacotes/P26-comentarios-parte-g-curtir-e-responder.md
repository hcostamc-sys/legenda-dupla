# P26 — Comentários — parte G, tela: curtir, não curtir e responder ali mesmo
Status: pendente
Modelo: Opus alto
Depende de: P25, P24

## Objetivo
Na janela de comentários, os polegares e o balão funcionam como no app oficial: curtir/não curtir mudam na hora (polegar preenchido, número +1/−1); o balão abre o campo de escrever embaixo, com "Respondendo para @autor" e o "@autor " já escrito, sem sair do app; o campo "Adicione um comentário…" do rodapé escreve um comentário novo ali mesmo. O que foi enviado aparece na lista.

## Itens do log (texto original do Heric, 09/12/2026)
- 2: "A função de curtir não estão funcionando"
- 3: "ao clicar no balão pra responder, não quero que abra o app oficial, quero responder ali mesmo, igual no app oficial."
- Teste do P25 (21/12/2026), já previstos aqui: "o ícone de curtir ficou azul, mas ele tem que ser preenchido com cor azul também"; "Ao clicar em curtir outros comentários, existe um delay (só fica azul depois de uns 1 a 2s)"; "Os botoes de responder qualquer um dos comentários existentes não estão funcionando." (O diagnóstico do P25 só pintava o contorno e esperava a resposta do YouTube; o balão ainda era só desenho.)
- Referência: 3º print (app oficial respondendo): lista escurecida por trás, faixa "Respondendo para @maestrosdaia", foto da conta à esquerda, campo arredondado com "@maestrosdaia" já escrito, teclado aberto.

## Onde mexer (do MAPA)
- `js/app.js` — seção comentários: `elementoComentario` (hoje os polegares e o balão são `span` só de desenho), `iconeComentario` (ícones cheios para "curtido"), `receberRespostas`, `abrirComentarios`/`fecharComentarios`, `#comentarios-escrever` (hoje link para `youtube.com/watch`, que abre o app oficial); `window.ldComentarioAcao` e `window.ldComentariosConta` (P25); tirar o diagnóstico provisório do P25.
- Entregue pelo P25 (APK 36): cada comentário traz `minhaCurtida` ('curti' | 'naoCurti' | ''), `acoes` (pode curtir) e `podeResponder`; a resposta da página traz `conta` (nao | sim | naoReconhecida | recusada | falhou | naoConferida), `contaDetalhe` e `podeComentar`. `ldComentarioAcao` traz `estado` = ok | semConta | semFicha (comentário sem ficha: lido sem a conta ou o YouTube não mandou) | recusado | semInternet | erro, `minhaCurtida`, `comentarioNovo` e `bruto` (começo da resposta do YouTube, só para diagnóstico). Diagnóstico a tirar: bloco `// ---------- P25: diagnóstico provisório` em `js/app.js` (`#comentarios-diag`, `curtirDiag`, `pintarPolegaresDiag`, `li.ldPolegares`, chamadas em `elementoComentario`, `ldComentarios` e `abrirComentarios`).
- `index.html` — `#tela-comentarios`: rodapé vira campo de verdade (faixa "Respondendo para…", foto/inicial da conta, campo, botão enviar).
- `css/app.css` — `.comentario-acao` ativa/curtida, rodapé de escrever, escurecer a lista enquanto escreve.
- `js/comentarios.js` — partes puras: novo número de curtidas ao curtir/tirar (com "1,2 mil" sem mudar se não der para saber), texto inicial "@autor " da resposta, validar texto (vazio, só espaços, limite do YouTube de 10 000 caracteres).
- `sw.js` — `CACHE`.

## O que fazer
1. Polegares: `button` de verdade. Tocar em "curtir" → muda na hora, sem esperar o app (ícone preenchido em azul `#3ea6ff`, pedido do Heric em 21/12, diferente do branco do app oficial; número +1) e manda `comentarioCurtir`; tocar de novo tira. "Não curtir" tira a curtida se houver (e vice-versa), como no YouTube; não curtir não mostra número. Se o app responder erro, volta ao estado anterior e mostra um aviso curto. Estado inicial pelo `minhaCurtida` (P25).
2. Balão: abre o campo no rodapé com a faixa "Respondendo para @autor" e "@autor " já escrito, cursor no fim, teclado aberto; a lista fica escurecida por trás e tocar nela ou no voltar do celular fecha o campo (perguntar "Descartar?" se já tiver texto além do "@autor "). Resposta de uma resposta: responde no mesmo fio (pai = comentário raiz), com o "@" da pessoa respondida, como no YouTube.
3. Rodapé "Adicione um comentário…": abre o mesmo campo sem a faixa e envia `comentarioNovo`.
4. Enviar (botão de enviar aparece quando há texto): desliga o botão, mostra o círculo de espera; com `ok`, fecha o campo, abre a conversa do pai e põe a resposta no fim dela (comentário novo: no topo da aba aberta), com o mesmo desenho dos outros. Com erro, o texto fica no campo e aparece o aviso.
5. Sem conta (`semConta` ou `ldComentariosConta` com `logado:false`): tocar em polegar, balão ou rodapé mostra "Para curtir e responder, entre na sua conta do YouTube pelo botão Entrar da tela inicial." — sem abrir o app oficial.
6. App antes do 36 (versão do P25; o P27 usou a 35): botões apagados com o aviso "Atualize o app para curtir e responder" (lição 7).
7. Remover o link `youtube.com/watch` do rodapé e o diagnóstico do P25. Trocar `CACHE`.

## Lições que se aplicam
- 1 → grep de todos os lugares com polegar/balão/"Adicione um comentário" (lista das duas abas, respostas, resultados da busca do P23 se já existirem).
- 2 → print em 360 px: polegar curtido, campo aberto com a faixa, teclado (simular altura menor), comparar com o 3º print do Heric.
- 3 → nada de API do navegador para colar ou enviar; envio só pelo `mandarAoApp`.
- 4 → erro de rede: 1 nova tentativa no app (P25); aviso "Sem internet" só com `navigator.onLine === false`.
- 6 → se mudar o formato de `COM` ou dos itens, grep de todos os usos.
- 7 → nenhum botão de desenho sem função.

## Suposições
- Só texto: sem os emojis rápidos, GIF, câmera e marca de tempo do 3º print.
- Campo com o teclado aberto: o rodapé sobe junto com o teclado (o WebView já encolhe a página); conferir no celular.

## Critérios de aceitação
- [ ] Tocar no polegar curte na hora e o número sobe 1; tocar de novo volta; conferido no app oficial.
- [ ] Balão → campo embaixo com "Respondendo para @autor" e "@autor " escrito; enviar → a resposta aparece na conversa, sem abrir o app oficial.
- [ ] "Adicione um comentário…" escreve um comentário novo ali mesmo.
- [ ] Sem conta → aviso para entrar, nada abre fora.

## Não mexer / regressões a vigiar
- Pausa ao abrir os comentários e volta ao fechar; voltar do celular fecha primeiro o campo, depois a busca, depois a janela.
- Linha das respostas (P24) com a resposta nova no fim da conversa.

## Testes
- Automático: `node --test` (testes novos em `tests/comentarios.test.mjs`); `--check` dos JS mexidos.
- Manual: com conta → curtir/tirar/não curtir → responder um comentário → responder uma resposta → comentário novo → voltar do celular com texto → sem conta → aviso.

## Ao terminar
Regra 9 do CLAUDE.md.
