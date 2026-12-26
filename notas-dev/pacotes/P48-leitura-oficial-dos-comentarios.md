# P48 — Ler os comentários pela via oficial do Google (sem a pausa)
Status: pendente
Modelo: Opus alto
Depende de: nada que impeça (o código parte do P46 e do P47; pode começar com eles ainda em teste)

## Objetivo
Trocar a leitura "por fora" pela API oficial do YouTube, com uma chave grátis do Heric: sem a recusa por excesso, com cerca de 1/5 dos pedidos.

## Itens do log
1. O mesmo do P47 (26/12/2026): "pense fora da caixa para tentar resolver esse erro da print".

## O que a documentação do Google diz (26/12/2026)
- `commentThreads.list`: até 100 comentários por pedido (hoje vêm 20), por data, com chave e sem login; 1 unidade por pedido. Cota padrão conhecida: 10.000 unidades por dia (conferir na conta do Heric).
- `searchTerms`: o próprio YouTube devolve só as conversas com a palavra, sem ler o vídeo inteiro.
- As respostas podem vir incompletas; `comments.list` com `parentId` traz o resto, 100 por pedido.

## Decisão do Heric (26/12/2026)
- Aceitou criar a chave grátis e vai pedir este pacote na próxima sessão ("É melhor mesmo? Se sim, registre isso q vou pedir isso na próxima sessão").

## Ordem de trabalho
1. Primeiro o passo a passo da chave para o Heric, conferido no site do Google no dia: ligar "YouTube Data API v3", criar a chave e limitá-la a essa API. A chave ele cola só no app: nunca pedir no chat nem gravar no repositório (é público).
2. Campo da chave com teste no app; o Heric cola e testa no celular. Só então a leitura.

## O que ainda não se sabe (medir antes de confiar)
- Se `searchTerms` acha tudo: comparar com a busca simples na leitura completa do mesmo vídeo.
- Quantos pedidos as respostas gastam: "perto de 150 no vídeo de 6.762" é estimativa.
- A cota diária real do projeto dele e se a chave é aceita a partir da página do app.
- As medições saem do celular do Heric, com o resultado na tela e botão de copiar (regra 6).

## O que fazer
1. Campo da chave ao lado da do Tradutor com IA, com tutorial e teste.
2. Com a chave: palavra igual por `searchTerms` na hora, no vídeo inteiro; leitura completa por `commentThreads.list` + `comments.list`.
3. Sem chave, chave recusada ou cota acabada: a leitura de hoje (P44/P47).
4. Validar no vídeo 4GMTBVa3p3c: total, ids iguais aos do app (ir até o comentário) e número de pedidos (lição 5).

## Critérios de aceitação
- [ ] O vídeo do print é lido inteiro sem a pausa.
