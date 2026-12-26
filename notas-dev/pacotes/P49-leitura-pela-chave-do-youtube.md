# P49 — Comentários pela via oficial do Google — parte B: leitura e pesquisa pela chave
Status: testar (26/12/2026; página `ld-v86`)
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

## Medição (celular do Heric, 26/12/2026, vídeo 4GMTBVa3p3c)
- 6.781 lidos de 6.781 (4.671 conversas) em 39 s; 128 pedidos (47 de conversas, 77 de respostas), 1,3% da cota do dia. 59 repetidos e 58 respostas a menos que o contador das conversas: o total do vídeo bateu, então conta-se o que veio, sem repetir.
- Ids: 310 de 310 iguais aos do app. `searchTerms`: 92 de 92 e 3 de 3 conversas, inclusive as só em resposta.
- Decisão: ler tudo pela chave. `searchTerms` fica de fora: acha o mesmo que a leitura de menos de 1 min, que a IA precisa de qualquer jeito.

## Acrescentado em 26/12/2026 (print do Heric: 310 lidos de 6.778 e recusa)
6. O aviso da pausa escondia o aviso da IA (sem chave, cota, falha): mostrar os dois.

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

## Resultado (26/12/2026)
- `node --test`: 196 de 197 (o de desempenho falha neste Windows, como antes). Suíte de tela: 49 de 50 (o caso 29, do P43, já falhava). Caso novo 35: leitura inteira com a trava em vigor, respostas, buscar novos, cota no meio, reserva do app, chave recusada, internet caindo.
- Aviso da pausa e aviso da IA aparecem juntos (item 6).
- Só no celular: a leitura com a chave de verdade dentro da janela de comentários e os relacionados pela IA em 6.781 comentários.
