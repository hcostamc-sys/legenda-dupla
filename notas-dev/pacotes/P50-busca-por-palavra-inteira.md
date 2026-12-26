# P50 — Pesquisa nos comentários por palavra inteira, sem achar no meio de outra
Status: testar (26/12/2026; página `ld-v87`)
Modelo: Opus médio
Depende de: P23

## Objetivo
Pesquisar "hate" traz "hate" e "hated", nunca "whatever".

## Itens do log (texto original do Heric, 26/12/2026, com um print)
1. "Está trazendo resultado "contém" na busca. Isso ta atrapalhando. O quê vc sugere?" → regra abaixo, sugerida e aprovada pelo Heric ("Aprovado").

## O que foi achado no código
- Não é a IA (o trecho dela já é conferido por palavra inteira, P32). É a busca simples do P23: palavra de 3 letras ou mais valia em qualquer lugar de outra (`ocorrencias`), e o destaque usa a mesma função.

## Onde mexer (do MAPA)
- `js/comentarios.js` → `ocorrencias`, `buscarSimples` (o destaque, `trechoComDestaque`, vem junto). `js/traducao.js` → só passa a importar `SEM_ESPACO`, para a lista de escritas ficar num lugar só. `sw.js` → `CACHE`.

## O que fazer
1. Palavra de 4 letras ou mais: vale inteira ou como começo de outra ("hate" → "hated", "hater"; "corr" → "corrida"). Nunca no meio nem no fim.
2. Palavra de 3 letras: inteira ou no plural ("car" → "cars"; "box" → "boxes"), não "care", "carry" nem "cares".
3. Palavra de 1 ou 2 letras: só inteira, como já era.
4. Escritas sem espaço entre as palavras (chinês, japonês, tailandês…): como antes.
5. Ordem: nível 0 = as palavras iguais (a frase igual, se forem várias); nível 1 = o resto (final diferente ou palavras separadas).
6. Destaque: pela mesma regra.

## Lições que se aplicam
- 1 → a regra vale na lista e no destaque. 2 → print em 360 px. 5 → exemplos do print do Heric nos testes. 6 → grep dos usos de `ocorrencias` e `SEM_ESPACO`.

## Suposições
- Plural de palavra de 3 letras = "s", ou "es" só depois de s, x ou z ("es" sempre traria "cares" para "car").
- Durante a leitura, os achados novos seguem entrando no fim (P45); "iguais primeiro" vale quando ela acaba.

## Critérios de aceitação
- [ ] Pesquisar "Hate": nenhum resultado por causa de "whatever".
- [ ] "hated", "hater", "haters" continuam aparecendo; terminada a leitura, ficam depois dos que têm "hate".
- [ ] O destaque cinza nunca marca um pedaço no meio de outra palavra.
- [ ] Pesquisar "car" acha "cars", não "care" nem "carry".

## Não mexer / regressões a vigiar
- A conferência da IA (`trechoNoComentario`), a fila dela (`primeirosDaFila`) e a lista parada durante a leitura (P45).

## Testes
- `node --test`; casos da pesquisa em `tests/e2e_test.py` (27, 30 a 33 e 35). Manual: os critérios.

## Ao terminar
Regra 9 do CLAUDE.md (sem APK).

## Resultado (26/12/2026)
- `node --test` (198) e os casos 27 e 30 a 36 da suíte de tela passaram. Caso novo 36: os comentários do print do Heric, "Hate", "car" e "ever", com a ordem e o destaque conferidos.
- Só no celular: a pesquisa num vídeo de verdade com milhares de comentários.
