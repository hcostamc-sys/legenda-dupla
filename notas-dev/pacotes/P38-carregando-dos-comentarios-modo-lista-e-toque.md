# P38 — "Carregando" dos comentários no lugar certo, modo lista fora da tela cheia e legenda sem toque dos lados
Status: concluído
Modelo: Sonnet médio
Depende de: nada

## Objetivo
Três ajustes na tela do vídeo longo, só na página (sem APK novo). É o 1º bloco do pedido; o 2º é o P39 (comentários nos Shorts), que aproveita o "Carregando" daqui.

## Itens do log (texto original do Heric, 23/12/2026, depois do P37)
1. (parte) "os ícones de carregamento circular (dentro da pesquisa de comentários) estava mal posicionado (muito colado na lateral superior esquerda), posicione-o corretamente e com título "carregando" com animação de iluminação pulsando da esquerda pra direita"
2. "Dentro do vídeo (longo) tela cheia, remova o botão "modo lista/modo legenda única", pois essa função só faz sentido fora de tela cheia, no campo de legendas"
3. "Remova a função de toque no lado esquerdo e direito do campo de legendas pra retroceder e avançar fala, deixando apenas funções de deslizar."

## Onde mexer (do MAPA)
- `index.html`: `#comentarios-busca-estado`, `#comentarios-carregando`, Dicas dos Ajustes, `#tela-gestos .dica-pequena`.
- `css/app.css`: fim do arquivo (comentários), `.comentarios-roda`, `.imersivo`.
- `js/app.js`: `desenharBuscaComentarios`, `toqueNaCaixa`, `toqueFechouCartao`; `sw.js`; `README.md`; `tests/e2e_test.py` (casos 6c e 24; caso novo 27).

## O que fazer
1. Causa: `.roda.roda-mini { margin: 0 }` tem mais peso que `.comentarios-roda { margin: 14px auto }`, então a roda da lista encosta no canto; na pesquisa ela é uma linha à esquerda. Criar um bloco só, `.com-carregando` = roda centralizada + título "Carregando" + detalhe pequeno opcional, e usar nos dois lugares.
   - Pesquisa sem resultado ainda: no meio da área livre. Com resultados já na tela (a IA ainda procurando): centralizado, compacto, acima deles.
   - Lista: 1ª página no meio da área; próximas páginas, centralizado no fim da lista.
   - Detalhe da pesquisa: "Lendo comentários… N" ou "Procurando com a IA…". Sem carregar, a linha de estado ("3 resultados") fica como hoje.
   - Título com faixa de luz que passa da esquerda para a direita, sem parar (`background-clip: text`).
2. `body.imersivo #btn-modo-legenda` escondido (vale também com o celular deitado, que usa a mesma tela).
3. `toqueNaCaixa`: só a palavra (e até 10 px dela) abre o significado; no resto o toque não faz nada. Tirar os textos que ensinam o toque dos lados.

## Lições que se aplicam
- 1 → grep de todas as rodas dos comentários e de todos os textos do toque dos lados.
- 2 → print em 360 px dos carregamentos e da tela cheia, comparados com o pedido.
- 6 → grep de `comentarios-busca-roda` e dos ids trocados.

## Suposições
- Tocar numa palavra continua abrindo o significado, e segurar a legenda continua repetindo a fala.
- A escolha lista/uma fala fica guardada e volta igual ao sair da tela cheia.

## Critérios de aceitação
- [ ] Lupa dos comentários, ao abrir e ao pesquisar: roda no meio, "Carregando" embaixo, com a luz passando da esquerda para a direita.
- [ ] Abrir os comentários antes de chegarem e rolar até o fim: o mesmo "Carregando", no meio.
- [ ] Tela cheia: sem o botão da lista; fora dela, o botão continua.
- [ ] Toque dos lados da legenda não muda de fala; deslizar muda; palavra abre o significado.

## Não mexer / regressões a vigiar
- Resultados e avisos da busca (P23, P32), "Tentar de novo", segurar e arrastar na caixa, cartão da palavra e trecho (P07), menu da tradução.

## Testes
- `node --test`; `python tests/e2e_test.py`.
- Manual: os critérios acima no celular.

## Ao terminar
Regra 9 do CLAUDE.md (só página: "só fechar e abrir o app").

## Resultado (23/12/2026)
Feito como planejado (`ld-v77`).
- Conferido: `node --test` (só falha o teste de desempenho de sempre), os 41 casos do `tests/e2e_test.py` (caso 27 = este pacote) e prints em 360 px da lista, da pesquisa e da tela cheia.
- Só dá para conferir no celular: a luz do título no aparelho e o deslizar com o dedo.
