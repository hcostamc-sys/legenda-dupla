# P16 — Aparência e organização de "Tratamento do áudio" na janela de idiomas
Status: concluído
Modelo sugerido: Sonnet
Depende de: P15 (se o tratamento for removido, este pacote é descartado), P13 (mesmo estilo de quadros)

## Objetivo
Deixar o cartão do áudio na janela de idiomas organizado e bonito: título, nota em destaque, itens (fundo, eco, ruído) alinhados com a nota de cada um, e a caixa "Aprimorar o áudio".

## Itens do log (texto original do Heric, 07/12/2026)
- 2: "Melhorar a aparecia e organização dos itens e suas notas em 'Tratamento de áudio' na janela de idiomas"

## Onde mexer (do MAPA)
- `index.html` — `#cartao-audio` (dentro de `#tela-idioma`), `#audio-aprimorar`.
- `css/app.css` — `.cartao-audio`, `.audio-nota`, `.audio-nota-texto`, `.audio-nota-roda`, `.audio-detalhe`.
- `js/voz.js` — `renderJanela`, `textoNotaJanela`, `rotuloNota`, `textoSubnotas` (se o P15 mantiver as subnotas).

## O que fazer
1. Esperar o P15 (os itens e notas podem mudar: DNSMOS dá voz/fundo/geral, não fundo/eco/ruído).
2. Montar: linha da nota geral grande com o rótulo; abaixo, uma linha por item com nome à esquerda e nota à direita (barra curta colorida opcional); "Aprimorar o áudio" separado por espaço; mesmo estilo de quadro do P13.
3. Trocar `CACHE` em `sw.js`.

## Critérios de aceitação
- [x] Nota geral em destaque; cada item numa linha própria com a nota alinhada à direita; nada cortado em 360 px.
- [x] Estados "analisando", "sem fala" e "erro" continuam aparecendo com o texto de hoje.

## Não mexer / regressões a vigiar
- `abrirJanela`/`comecarDaJanela`/`fecharJanela` e `perguntarIdioma` (o botão Começar).
- Testes e2e da janela de idiomas.

## Testes
- Automático: `node --test` (`tests/voz.test.mjs`); `python3 tests/e2e_test.py`.
- Manual: abrir um vídeo → janela de idiomas → cartão do áudio organizado, nota e itens alinhados.

## Ao terminar
Regra 9 do CLAUDE.md.

## Feito (08/12/2026)
- Nota geral numa faixa própria: "Qualidade do áudio" à esquerda, nota grande e selo (ruim/média/boa) à direita; cores vermelho/âmbar/verde.
- Itens fundo, eco e ruído numa lista, um por linha, com explicação curta, barrinha colorida e a nota à direita (`itensNota` em js/voz.js, puro).
- "Aprimorar o áudio" (texto, download e caixa) separado por uma linha. Estados analisando/sem fala/erro com o texto de antes. Cache ld-v51.
