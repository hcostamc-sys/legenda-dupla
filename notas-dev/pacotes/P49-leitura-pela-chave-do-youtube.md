# P49 — Comentários pela via oficial do Google — parte B: leitura e pesquisa pela chave
Status: aguardando medição (o texto que o Heric copia em Ajustes → Comentários pela chave do YouTube → Fazer a medição)
Modelo: Opus alto
Depende de: P48 concluído e o resultado da medição

## Objetivo
Com a chave do YouTube aceita, a janela de comentários lê o vídeo inteiro pela API oficial, sem a pausa do YouTube e sem o ritmo lento do P47.

## Itens do log (26/12/2026)
1. O mesmo do P47: "pense fora da caixa para tentar resolver esse erro da print".

## Onde mexer (do MAPA)
- `js/comentarios-oficial.js` → `pedirYoutube` (pronto), leitura nova; `js/app.js` → `pedirLeitura`, `ldComentariosTodos`, `descansarLeitura`, `avisoBuscaComentarios`, `rodarBuscaComentarios`, `CHAVES.youtube` (textos); `index.html`/`css/app.css` → tirar `#medir-yt`.

## O que fazer
1. Ler a medição antes de tudo: vieram todos? quantos pedidos? ids iguais aos do app? `searchTerms` deixou algo de fora (sobretudo palavra que só está numa resposta)? Corrigir este plano com os números.
2. Leitura por `commentThreads` (100 por pedido, por data) e `comments` (respostas que faltam), entregando partes no formato de `ldComentariosTodos` (`id`, `paiId`, autor, foto, data, curtidas, respostas): a pesquisa, a leitura guardada e a IA seguem sem mudança. Nada de descanso nem trava: eles são do YouTube sem chave.
3. `searchTerms` na hora, só se a medição mostrar que vale (não troca a busca no que foi lido).
4. Sem chave, chave recusada ou cota acabada: a leitura de hoje (P44/P47), com o motivo na tela.
5. Tirar a medição (`#medir-yt`, `medirPelaChaveYT`, `medirLeituraOficial`, `textoMedida`, `compararBusca`, `palavrasParaMedir`) e refazer os textos do cartão ("chega na próxima versão").

## Lições que se aplicam
- 5 → decidir pelos números da medição. 11 → conferir com o total do vídeo antes de dizer "todos". 12 → contar os pedidos e parar na cota. 7 → nenhum texto pode prometer o que não faz.

## Critérios de aceitação
- [ ] O vídeo do print (6.762 comentários) é lido inteiro sem a pausa.
- [ ] Tocar num resultado leva ao comentário certo.
- [ ] Sem a chave, tudo como hoje.

## Testes
- `node --test`; casos 30 a 34 do `e2e_test.py`. Manual: os critérios.

## Ao terminar
Regra 9 do CLAUDE.md (sem APK).
