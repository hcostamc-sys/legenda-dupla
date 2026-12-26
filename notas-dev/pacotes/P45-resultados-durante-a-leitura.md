# P45 — Resultados da pesquisa aparecendo durante a leitura dos comentários (página)
Status: testar (26/12/2026; página `ld-v83`, sem APK novo)
Modelo: Opus médio
Depende de: P44

## Objetivo
Pesquisar sem esperar a leitura acabar: o que já foi lido é procurado na hora, e os achados novos entram na lista enquanto a leitura segue, com o carregando e o andamento em cima.

## Itens do log (texto original do Heric, 26/12/2026, com um print)
1. "Quero que, se eu colocar pra buscar algo, mesmo que nao tenha terminado a leitura de todos os comentários, o que ele for encontrando, ja ir exigindo para mim os resultados ja encontrados, e continua com ícone em cima de carregando (mostrando progresso). Tem como?"

## Onde mexer (do MAPA)
- `js/app.js`, seção P23: `rodarBuscaComentarios`, `aoTerminarLeitura`, `ldComentariosTodos`, `avisoBuscaComentarios`, `desenharBuscaComentarios`, `iniciarComentarios`.
- `js/comentarios.js` (puro): `lotesBusca`, `ordenarAchados`, textos da leitura.
- `index.html` (bloco `#comentarios-busca-carregando`), `css/app.css` (bloco compacto), `sw.js` (`ld-v83`).
- Testes: `tests/comentarios.test.mjs`, `tests/e2e_test.py` casos 27 e 30, caso novo 31.

## O que fazer
1. Busca simples por partes: cada página que chega é procurada uma vez só (`B.vistos`), sem refazer a lista inteira.
2. IA por partes: lote de até 200 vai assim que enche; a sobra vai quando a leitura termina ou para. Mesmo número de pedidos de hoje. Continuar a leitura não manda de novo o que a IA já viu.
3. Ordem: durante a leitura os achados novos entram no fim (nada muda de lugar na tela); quando a leitura termina, ordem de sempre (nível e curtidas), segurando na tela o comentário que está sendo visto.
4. Carregando: com resultados, bloco compacto numa faixa presa no alto da lista (roda, "Carregando" com a luz, "12 resultados · lidos 2.273 de 6.748"); sem resultados, no meio, com "Nenhum resultado até agora · lidos…".
5. "Parar e pesquisar" perde o sentido: vira "Parar", dentro do bloco do carregando. Antes de digitar, o aviso diz que já dá para pesquisar.
6. Tocar num resultado durante a leitura leva ao comentário; a aba "Mais recentes" recebe o que for chegando.
7. App 33 a 48 (tudo de uma vez no fim): segue como antes.

## Lições que se aplicam
- 1 → grep de "Parar e pesquisar" (app, testes, MANUAL). 2 → print em 360 px. 6 → grep dos usos de `COM.busca.ctl`/`procurando`/`falhas`. 7 → "Parar" só quando faz algo. 11 → não dizer "nenhum encontrado" antes de a leitura acabar.

## Suposições
- Achado novo entra no fim da lista até a leitura acabar (se entrasse por curtidas, a lista pularia a cada segundo e o toque cairia no comentário errado).

## Critérios de aceitação
- [ ] Pesquisar com a leitura no meio mostra resultados na hora, e o número cresce sozinho.
- [ ] A roda e "lidos X de Y" ficam no alto, mesmo rolando os resultados.
- [ ] Nada pula na tela enquanto a leitura segue.
- [ ] Terminou: a roda some e fica o número final de resultados.
- [ ] Tocar num resultado durante a leitura abre o comentário certo.

## Não mexer / regressões a vigiar
- Leitura do app (ritmo, P44), `lerBuscaIA`/`buscarComentariosIA` (P32), pausa de 30 s da IA, aparência do carregando sem resultados (P38).

## Testes
- `node --test`; `tests/e2e_test.py`. Manual: os critérios acima.

## Ao terminar
Regra 9 do CLAUDE.md (sem APK).

## Resultado (26/12/2026)
- `node --test` (185) e a suíte de tela (46 casos) passaram; caso novo 31: resultados com a leitura no meio, lista parada ao rolar, faixa no alto, toque num resultado durante a leitura, lotes da IA sem repetir nem pular comentário.
- "Parar e pesquisar" virou "Parar", na faixa do carregando.
- Só no celular: o ritmo real da leitura e o limite por minuto da chave da IA com a leitura andando junto.
