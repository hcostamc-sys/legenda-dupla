# P13 — Menu de configurações em quadros com cantos arredondados
Status: concluído
Modelo sugerido: Sonnet
Depende de: P12

## Objetivo
Separar melhor os blocos do painel de Ajustes: cada grupo dentro de um quadro com cantos arredondados, com espaço entre os quadros.

## Itens do log (texto original do Heric, 07/12/2026)
- 5: "Melhorar a organização visual menu configurações, separando mais os blocos, inserindo os blocos em quadros com quinas abauladas."

## Onde mexer (do MAPA e de grep de 07/12)
- `css/app.css` — `.grupo` (hoje só uma linha embaixo: `border-bottom`), `.grupo h3`, `.grupo .subtitulo`, `.pm-bloco` — virar quadro: fundo um tom acima do painel (usar as variáveis que já existem, como `--fundo-2`/`--fundo-3`, conferir no `:root`), `border-radius` ~14 px, `padding` interno, `margin` entre quadros, sem a linha de baixo.
- `index.html` — `#painel-ajustes` e seus `.grupo` (`#grupo-sincronia` é subgrupo; `#grupo-pontuacao`, `#grupo-voz`, `.grupo-restaurar`) — só se algum bloco precisar de um invólucro; não renomear ids.

## O que fazer
1. Estilo de quadro só dentro de `#painel-ajustes` (para não mudar a janela de idiomas, que é o P16).
2. Blocos internos (`.pm-bloco`) dentro de um quadro: borda fina ou fundo levemente diferente, para não ficar quadro dentro de quadro com o mesmo fundo.
3. Conferir tema claro e escuro, se o app tiver os dois (conferir no `:root`/`prefers-color-scheme`).
4. Trocar `CACHE` em `sw.js`.

## Critérios de aceitação
- [ ] Cada grupo dos Ajustes aparece num quadro com cantos arredondados, com espaço visível entre um quadro e o outro.
- [ ] Nenhum texto ou botão cortado em tela de celular estreita (360 px).
- [ ] Os grupos escondidos (`hidden`, `so-android`) continuam escondidos (não sobra quadro vazio).

## Não mexer / regressões a vigiar
- `.pm-bloco` também é usado na janela de idiomas (`#cartao-pontuacao`, `.cartao-ia`, `#cartao-audio`): limitar as regras novas a `#painel-ajustes`.
- Testes e2e dependem dos ids.

## Testes
- Automático: `node --test`; `python3 tests/e2e_test.py`.
- Roteiro manual: abrir um vídeo → Ajustes → rolar até o fim → cada bloco num quadro arredondado e separado; abrir a janela de idiomas → igual a antes.

## Ao terminar
Seguir a regra 9 do CLAUDE.md.
