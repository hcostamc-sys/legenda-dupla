# P48 — Ler os comentários pela via oficial do Google (sem a pausa)
Status: aguardando decisão
Modelo: Opus alto
Depende de: P46, P47

## Objetivo
Trocar a leitura "por fora" pela API oficial do YouTube, com uma chave grátis do Heric: sem a recusa por excesso, com cerca de 1/5 dos pedidos.

## Itens do log
1. O mesmo do P47 (26/12/2026): "pense fora da caixa para tentar resolver esse erro da print".

## O que a documentação do Google diz (26/12/2026)
- `commentThreads.list`: até 100 comentários por pedido (hoje vêm 20), por data, com chave e sem login; 1 unidade por pedido. Cota padrão conhecida: 10.000 unidades por dia (conferir na conta do Heric).
- `searchTerms`: o próprio YouTube devolve só as conversas com a palavra, sem ler o vídeo inteiro.
- As respostas podem vir incompletas; `comments.list` com `parentId` traz o resto, 100 por pedido.

## Decisão que falta
- O Heric aceita criar mais uma chave grátis (Google Cloud: ligar "YouTube Data API v3" e criar a chave)? Sem ela não dá para fazer nem validar.

## O que fazer (depois da decisão)
1. Campo da chave ao lado da do Tradutor com IA, com tutorial e teste.
2. Com a chave: palavra igual por `searchTerms` na hora, no vídeo inteiro; leitura completa por `commentThreads.list` + `comments.list`.
3. Sem chave, chave recusada ou cota acabada: a leitura de hoje (P44/P47).
4. Validar no vídeo 4GMTBVa3p3c: total, ids iguais aos do app (ir até o comentário) e número de pedidos (lição 5).

## Critérios de aceitação
- [ ] O vídeo do print é lido inteiro sem a pausa.
