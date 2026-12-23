# P36 — Voltar do vídeo sempre leva ao YouTube
Status: concluído
Modelo: Sonnet médio
Depende de: nada

## Objetivo
O voltar da tela do vídeo leva sempre à tela do YouTube, também quando o vídeo foi aberto em Meus vídeos. Só página (sem APK novo).

## Itens do log (texto original do Heric, 23/12/2026)
"Sempre que eu clicar no botão "voltar" enquanto estou assistindo um vídeo (não tela cheia), mesmo que eu tenha ido a este vídeo através da lista "Meus vídeos", ao tocar em "voltar", não deve retornar para "Meus vídeos", mas sim para a tela home do YouTube."

## Onde mexer (do MAPA)
- `js/app.js` → `rota` (decide para onde vai o voltar), `abrirVideo`, `sairDoBloqueio`, textos de `#btn-voltar`, `#carregando-voltar` e `#idioma-cancelar`; `S.origem` (deixa de ter uso).
- `README.md` (linha do Voltar), `sw.js` (`CACHE`), `tests/e2e_test.py` (caso 12b).

## O que fazer
1. `rota`: no app (`APP_NOVO`), com vídeo aberto, sair do vídeo volta sempre ao YouTube, com a mesma transição de hoje.
2. Tirar `S.origem` e o parâmetro `origem` de `abrirVideo`: só serviam para escolher o destino.
3. `sairDoBloqueio`: a rota já abre o YouTube; não pedir duas vezes.
4. Textos: no app, os três botões dizem sempre "Voltar ao YouTube".

## Lições que se aplicam
- 1 → todos os lugares que saem do vídeo: seta do topo, voltar do celular, Cancelar da janela de idiomas, janela de carregamento, explicação dos gestos e Shorts.
- 6 → grep de `origem` depois de tirar.

## Suposições
- "Tela home do YouTube" = a tela do YouTube do app, do jeito que ela ficou (normalmente a página inicial). Se ficou numa busca, volta para a busca, como já acontece com vídeo aberto pelo YouTube.
- Tela cheia, menus e janelas abertos: o voltar do celular segue fechando primeiro o que está por cima.
- No site (fora do app) não há tela do YouTube: segue voltando para a lista.

## Critérios de aceitação
- [ ] Vídeo aberto em Meus vídeos → seta do topo → YouTube, sem Meus vídeos aparecer de relance.
- [ ] O mesmo com o voltar do celular.
- [ ] Vídeo aberto pelo YouTube → volta ao YouTube, como antes.
- [ ] O botão Meus vídeos continua abrindo a lista, com o ponto do vídeo salvo.

## Não mexer / regressões a vigiar
- Página do canal (P30: o voltar dela leva ao vídeo), tela cheia, transições, site fora do app.

## Testes
- `node --test`; `python tests/e2e_test.py` (caso 12b: seta e voltar do celular com vídeo da lista).
- Manual: os critérios acima no celular.

## Ao terminar
Regra 9 do CLAUDE.md (só página: "só fechar e abrir o app").

## Resultado (23/12/2026)
Feito como planejado (`ld-v75`).
- Conferido: `node --test` (só o teste de desempenho de sempre falha) e os 40 casos do `tests/e2e_test.py` (12b: seta do topo e voltar do celular com vídeo da lista; o YouTube é pedido uma vez só e a lista não aparece antes dele).
- Só dá para conferir no celular: a transição de verdade para o YouTube.
