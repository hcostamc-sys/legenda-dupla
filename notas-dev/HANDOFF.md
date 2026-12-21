# HANDOFF
P23 (busca com IA nos comentários) em andamento — 21/12/2026. P27 segue em "testar" (o Heric ainda não confirmou o teste).

## Plano de execução do P23
1. `js/comentarios.js` (puro): `normalizarBusca` (sem acentos/maiúsculas, com mapa de volta ao texto original), `buscarSimples(lista, busca)` → [{i, nivel}] (frase inteira = nível 0; todas as palavras = nível 1), `trechoComDestaque(texto, busca, max)` → pedaços [{t, destaque}] (com "…" quando corta), `lotesBusca(lista, {maxItens: 200, maxCar: 30000, corte: 400})` → lotes de {i, t}, `juntarAchados(mapa, indices, nivel)` + `ordenarAchados(mapa)`.
2. `js/traducao.js`: `montarPedidoBusca`, `lerBuscaIA(texto, quantos)` (ids = número do item dentro do lote; inválidos, repetidos e fora do lote ignorados; relacionados sem os iguais) e `buscarComentariosIA(chave, busca, lote, sinal)` (mesmo jeito do `sentidosIA`: `response_format` + `thinking_level: minimal`, cai para só `system_instruction` se o Google recusar; falha de rede/demora/5xx = mais 1 tentativa; lição 4).
3. `index.html`: dentro de `#comentarios-rolagem`, `#comentarios-busca-estado` (linha "Lendo comentários… 340" / "Procurando com IA…" / "N resultados"), `#comentarios-busca-aviso` vira o aviso da busca simples com botão "Configurar" (`abrirJanelaChave`), lista `#comentarios-resultados`; `#comentarios-vinheta` (camada fixa, sem toque) dentro de `#tela-comentarios`.
4. `js/app.js` (seção comentários):
   - lupa: pede `{acao:'comentariosTodos', id, limite: 1000}` uma vez por vídeo; `window.ldComentariosTodos` guarda o lote em `COM.lote` (progresso → "Lendo comentários… N"); erro → tenta de novo ao abrir a lupa;
   - enviar a busca: busca simples na hora (sempre) + IA em lotes (2 pedidos ao mesmo tempo) se a chave está "Pronto"; resultados aparecem e se reordenam conforme cada lote volta (frase igual → iguais da IA → relacionados);
   - sem chave / chave recusada / cota / sem internet → só busca simples e o aviso com "Configurar";
   - resultado: círculo + "@autor • data", "resposta a @fulano", trecho com a palavra destacada (`<mark>`);
   - tocar: fecha a busca → aba atual se já tem o comentário principal, senão "Principais" completada pelo lote até ele (sem repetir: `data-id` e páginas novas pulam ids que já estão na lista) → se é resposta, abre a conversa com as respostas do lote → abre o "Ler mais" dele → rola até o centro → vinheta (escurece forte em volta, gradiente) + piscada suave do comentário (~1,4 s) → volta ao normal;
   - `elementoComentario` ganha `data-id` e guarda o fio das respostas no elemento; `ldComentarios`/`receberRespostas` pulam ids repetidos.
5. `css/app.css`: resultados (mesmo estilo dos comentários do P22), `mark`, vinheta e piscada.
6. `tests/comentarios.test.mjs`: lotes, busca simples, trecho, juntar/ordenar, `lerBuscaIA`.
7. `sw.js`: `CACHE` ld-v57 → ld-v58.
8. Prints em 360 px (resultados, aviso da busca simples, vinheta) com Playwright e a ponte `LDNativo` simulada; conferir critérios e lições 2, 3, 4, 6, 7.

## Feito até agora
- Etapa 1 (comentarios.js, traducao.js, testes) feita e com commit.
- Etapa 2 (index.html, app.js, app.css, sw.js ld-v58) feita e com commit. Falta: prints em 360 px e conferência; MAPA, INDICE, pacote.
