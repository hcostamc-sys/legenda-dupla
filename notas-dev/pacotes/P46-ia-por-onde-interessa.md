# P46 — Pesquisa nos comentários: a IA começa pelo que interessa e mostra o andamento
Status: testar (26/12/2026; página `ld-v84`)
Modelo: Opus alto
Depende de: P45

## Objetivo
Com milhares de comentários lidos, os relacionados aparecem em segundos, e a tela diz que a palavra igual já foi conferida e até onde a IA chegou.

## Itens do log (texto original do Heric, 26/12/2026, com um print)
1. "Fiz um teste, uma palavra um pouco incomum, mas para este vídeo, comentários relacionados a essa palavra hunter pela IA, ja teria encontrado alguns resultados, principalmente considerando a alta quantidade de comentários. Ja havia feito comparação com 3747, então só tava tentando encontrar resultados iguais a palavra hunter, e nao utilizando a IA para comentários relacionados a palavra. Tem como fazer que a IA faça o trabalho ao mesmo tempo da procura pela palavra igual?"

## O que foi achado no código
- As duas buscas já correm juntas: a palavra igual é conferida em todos os lidos na hora; a IA vai em lotes de 200, na ordem de chegada. No print, "Hunter" já tinha dado zero nos 3.747 e a IA estava trabalhando, mas a tela só dizia "Procurando com a IA…".
- 3.747 comentários = uns 19 pedidos. O limite grátis por minuto do modelo (cerca de 15, segundo quem usa; o Google não publica) estoura no meio, e o app esperava 30 s calado.

## Onde mexer (do MAPA)
- `js/traducao.js` → `termosParecidosIA` (novo, ao lado de `buscarComentariosIA`). `js/comentarios.js` → `primeirosDaFila`, `textoBuscaIA` (novos). `js/app.js` → `procurarComIA`, `trabalharIA`, `desenharBuscaComentarios`.

## O que fazer
1. Fila com mais de 2 lotes: um pedido curto à IA devolve até 30 palavras parentes da busca (formas, sinônimos, traduções, nomes), com o título do vídeo como contexto. O app acha na hora, entre os que ainda não foram à IA, os comentários com essas palavras (até 400) e os põe no começo da fila. O pedido de conferência por lote não muda: palavra parente ruim só gasta lugar na fila, nunca vira resultado (lição 5).
2. Esse pedido falhou ou veio vazio: a fila segue como hoje.
3. Ritmo: no máximo 14 pedidos à IA em 60 s, contando todas as buscas, em vez de estourar o limite e parar 30 s.
4. Andamento: sem resultado, "Nenhum comentário com “Hunter”. A IA procura os relacionados: 800 de 3.747…"; com resultado, "12 resultados · IA: 800 de 3.747…"; na espera do limite, dizer que é pausa.

## Lições que se aplicam
- 1 → todos os textos do andamento. 2 → print em 360 px, faixa numa linha. 4 → falha das palavras parentes não vira aviso. 5 → resultado só com o trecho conferido. 6 → grep dos usos de `B.ia`.

## Suposições
- "Ao mesmo tempo" = ver as duas buscas andando, com os relacionados chegando cedo.

## Critérios de aceitação
- [ ] Pesquisar "Hunter" com milhares lidos: a tela diz na hora que não há a palavra igual e mostra a IA contando.
- [ ] Relacionados, se houver, aparecem nos primeiros segundos, não no fim.
- [ ] Nenhum comentário vai duas vezes à IA nem é pulado.

## Não mexer / regressões a vigiar
- `INSTRUCAO_BUSCA`, `lerBuscaIA`, tamanho do lote (P32); lista parada durante a leitura (P45).

## Testes
- `node --test`; `tests/e2e_test.py` casos 27, 30, 31 e 32 (novo). Manual: os critérios.

## Ao terminar
Regra 9 do CLAUDE.md (sem APK).

## Resultado (26/12/2026)
- `node --test` (189) e a suíte de tela passaram; o caso 29 (qualidade, P43) falha neste computador também na versão anterior. Caso novo 32: os parentes no 3º pedido de 19, todos os 3.747 pela IA uma vez só, pausa do limite escrita na tela.
- Só no celular: as palavras parentes e os relacionados com a chave de verdade (aqui a IA é de mentira).
