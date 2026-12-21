# HANDOFF
P28 concluído (teste do Heric passou no APK 38); a caixa do diagnóstico saiu da página (commit 917c7ce).

## P32 — plano de execução (busca com IA sem resultados sem relação)
Conferido no código (21/12): o caminho número da IA → posição no lote → comentário mostrado está certo (`lote[n].i` → `COM.lote.lista[i]`, a lista não muda durante a busca). A causa está na resposta da IA: número trocado e/ou critério largo demais. Achado novo: o lote vai como "n: texto", e muitos comentários começam com minuto do vídeo ("57: 2:31 que parte") — o número pode se confundir com o minuto.

1. `js/traducao.js`
   - formato novo: `{"achados":[{"n":5,"trecho":"...","tipo":"igual|relacionado","nota":1-3}]}` (`ESQUEMA_BUSCA`, `INSTRUCAO_BUSCA` mais estrita: relacionado só do mesmo assunto específico; na dúvida, de fora; no máximo 40 por lote);
   - pedido numerado como "[n] texto" (`montarPedidoBusca`);
   - `lerBuscaIA(texto, lote)`: confere o trecho no comentário n (palavras sem acento e sem caixa, como `normalizarBusca`; "..." no meio vale); se não está, procura em n±1…±3 (o mais perto) e corrige; senão descarta; nota 1 descartada; resposta antiga só com números = descartada (não dá para conferir). Devolve `{ achados: [{n, nivel}], itens }` (itens = detalhes para o diagnóstico);
   - níveis: igual = 1, relacionado nota 3 = 2, relacionado nota 2 = 3 (a busca simples segue 0/1);
   - `buscarComentariosIA` devolve `{ ok, achados: [{ i, nivel }], itens, ms }`; tempo máximo do pedido da busca 40 s (opção `tempo` em `pedirGemini`; a resposta fica maior com os trechos).
2. `js/app.js` → `rodarBuscaComentarios` usa `r.achados`; diagnóstico temporário `COM.busca.diag` (busca, lotes, tempo de cada lote, cada achado: lista, nota, número, conferência, trecho e as 80 primeiras letras do comentário); `desenharBuscaComentarios` mostra a linha "Teste da IA: N aceitos · N corrigidos · N descartados" com o botão "Copiar diagnóstico".
3. `index.html` + `css/app.css` → linha `#comentarios-busca-diag` abaixo da linha de estado.
4. Testes (`tests/comentarios.test.mjs`): trecho certo, trecho do vizinho, trecho inexistente, nota 1, resposta antiga só com números, reticências, acentos/emoji; pedido com "[n]"; `buscarComentariosIA` com fetch falso no formato novo.
5. Lote: fica em 200 (o trecho já corrige número trocado; lote menor multiplica pedidos e esbarra no limite grátis por minuto). Se o diagnóstico mostrar muitos "descartados" por número longe, diminuir no próximo passo.
6. Fechamento: `CACHE` ld-v65, MAPA, P32 "testar", INDICE, commit "P32: ..." e push.

Riscos: lição 5 (a IA não roda aqui: a chave é do Heric; validação = roteiro do Heric com o diagnóstico), lição 6 (formato novo: grep de `lerBuscaIA`, `iguais`, `relacionados`), lição 4 (rede: 1 nova tentativa, sem mudar), "Pontos sensíveis/Comentários" (ids e `data-id` não mudam).
Critérios: conferidos pelos testes do leitor (passo 4), print da linha do diagnóstico em 360 px e roteiro do Heric (busca que falhou, palavra exata, outro idioma, sem chave).

## Andamento
- [x] 1 traducao.js (`trechoNoComentario`, `lerBuscaIA(texto, lote)`, `buscarComentariosIA` → `achados`/`itens`/`ms`)
- [ ] 2 app.js
- [ ] 3 index.html/css
- [x] 4 testes (comentarios.test.mjs, 24 passam)
- [ ] 6 fechamento
