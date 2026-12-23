# P32 — Busca com IA nos comentários: tirar os resultados sem relação com a busca
Status: concluído
Modelo: Opus extra alto (falha de pacote entregue; causa ainda não provada; resultado de IA precisa de validação com casos reais — lição 5)
Depende de: nada (página só; fila: depois do P28)

## Objetivo
A lupa dos comentários só mostra comentários que têm a ver com o que foi digitado. Os "iguais" de verdade primeiro, os "relacionados" só quando o assunto é mesmo o da busca. Nada de comentário aleatório na lista.

## Itens do log (texto original do Heric, 21/12/2026, no pedido do P28)
- "Tudo funcionando no teste de comentários (só os resultados da IA que tá entregando comentários nada a ver, sem relação com o que coloquei na busca)"

## Como é hoje (conferido na triagem)
- `js/app.js`, `rodarBuscaComentarios`: busca simples na hora + IA em lotes (`lotesBusca`, `js/comentarios.js`: até 200 comentários e 30 000 caracteres por lote, `LOTE_BUSCA`), 2 lotes ao mesmo tempo (`IA_JUNTAS`).
- `js/traducao.js`, `buscarComentariosIA`: modelo `MODELO_GEMINI` (gemini-3.1-flash-lite), `thinking_level: low`, lote numerado "0: texto", a IA devolve só números em `iguais`/`relacionados` (`INSTRUCAO_BUSCA`, `lerBuscaIA`).
- Causas prováveis (a provar no passo 1):
  a) número trocado: com 200 linhas, o modelo leve devolve o número de um vizinho (o comentário certo está perto, mas o mostrado é outro);
  b) "relacionados" largo demais na instrução ("opinions, questions or jokes about it", "same subject");
  c) pensamento baixo e modelo leve para uma tarefa de julgar centenas de textos.

## Onde mexer (do MAPA)
- `js/traducao.js` → `INSTRUCAO_BUSCA`, `ESQUEMA_BUSCA`, `montarPedidoBusca`, `lerBuscaIA`, `buscarComentariosIA`.
- `js/comentarios.js` → `LOTE_BUSCA`/`lotesBusca` (tamanho do lote).
- `js/app.js` → `rodarBuscaComentarios`, `desenharBuscaComentarios` (diagnóstico temporário).
- `tests/gemini.test.mjs`/`tests/comentarios.test.mjs` → leitor novo.

## O que fazer
1. Diagnóstico na tela (regra 6), temporário: na busca, um botão "Copiar diagnóstico" que copia a busca, quantos lotes, e para cada achado da IA: lista (iguais/relacionados), número no lote, as primeiras 80 letras do comentário e o trecho que a IA citou (passo 2). O Heric repete a busca que deu errado e cola o texto na conversa.
2. Conferência contra número trocado: a IA devolve, para cada achado, o número **e** um trecho curto copiado do comentário (`{"n":5,"trecho":"..."}`); o app só aceita o achado se o trecho estiver no comentário daquele número (sem acento e sem caixa, como `normalizarBusca`); se estiver no vizinho (±3), corrige para o vizinho; senão descarta.
3. Instrução mais estrita: "relacionados" só quando o comentário fala do mesmo assunto específico da busca; dar uma nota de relevância 1–3 e mostrar só 2–3; na dúvida, deixar de fora.
4. Lote menor (ex.: 50 comentários) se o passo 1 mostrar número trocado mesmo com o trecho; manter 2 ao mesmo tempo e medir o tempo total com 1000 comentários (não pode passar muito do de hoje).
5. Validar (lição 5) com casos reais, não com metas inventadas: 3 vídeos reais e 5 buscas cada (palavra exata, frase, sinônimo, outro idioma, assunto); contar quantos achados têm relação. Meta: nenhum sem relação nos 10 primeiros. Se não der para rodar a IA no ambiente do Claude (a chave é do Heric e não pode ir ao repositório), o teste vai no roteiro do Heric com o diagnóstico do passo 1.
6. Tirar o diagnóstico quando o Heric aprovar.

## Lições que se aplicam
- 4 → erro de rede da IA segue com 1 nova tentativa; não confundir com "sem internet".
- 5 → resultado de IA validado com buscas reais antes de entregar.
- 6 → mudar o formato da resposta (`iguais`/`relacionados`) = grep de `lerBuscaIA` e dos testes.

## Suposições
- Os resultados ruins vieram da parte da IA (a busca simples só mostra comentários com as palavras digitadas). Se o diagnóstico mostrar o contrário, ajustar `buscarSimples`.
- Pode ficar alguns segundos mais lenta se for o preço de acertar.

## Critérios de aceitação
- [ ] A busca que deu errado no teste do P26 não traz mais comentários sem relação.
- [ ] Palavra exata: aparecem os comentários com a palavra, primeiro.
- [ ] Busca por assunto em outro idioma ainda acha comentários pelo sentido.
- [ ] Sem chave, ou com a IA fora do ar: busca simples, como hoje.

## Não mexer / regressões a vigiar
- Ir até o comentário (abre a conversa, rola, pisca) e as páginas que chegam depois (`data-id`, ids repetidos).
- Cota grátis: não multiplicar muito o número de pedidos por busca.

## Testes
- Automático: `node --test` (leitor novo com trecho certo, trecho do vizinho, trecho inexistente, resposta antiga só com números).
- Manual: repetir a busca do teste do P26 e as do passo 5; copiar o diagnóstico se algo sair sem relação.

## Ao terminar
Regra 9 do CLAUDE.md (só página: trocar `CACHE` em sw.js; sem APK).

## Como foi feito (21/12/2026)
- Conferido no código: o caminho número da IA → comentário mostrado estava certo; a falha vinha da resposta da IA. Achado a mais: o lote ia como "0: texto", e comentário que começa com minuto do vídeo ("57: 2:31 …") confunde o número. Agora vai "[57] 2:31 …".
- Passos 1 a 3 no mesmo envio (como no P28: um teste só mostra o resultado e, se falhar, o porquê): a IA devolve `{"achados":[{"n","trecho","tipo","nota"}]}`; o app confere o trecho no comentário n (sem acento, caixa e pontuação; palavras inteiras; "..." vale); se está num vizinho até ±3, corrige o número; senão descarta. Nota 1 descartada. Resposta antiga só com números: descartada (não dá para conferir).
- Instrução mais estrita: "relacionado" só do mesmo assunto específico; ser sobre o vídeo em geral não basta; na dúvida, de fora; no máximo 40 por lote.
- Ordem na tela: frase igual (busca simples), todas as palavras ou "igual" da IA, relacionado nota 3, relacionado nota 2.
- Passo 4 (lote menor): não feito; o trecho já corrige número trocado e lote menor multiplica os pedidos. Decidir pelo diagnóstico.
- Passo 5: a IA não roda no ambiente do Claude (a chave é do Heric). Conferido com testes do leitor e com o app e a IA simulados no navegador (print em 360 px). A validação com buscas reais é o roteiro do Heric, com o diagnóstico: linha "Teste da IA: aceitos · corrigidos · descartados" e o botão "Copiar diagnóstico" abaixo do número de resultados.
- Pedido da busca com até 40 s (antes 20 s), porque a resposta ficou maior com os trechos.
- Falta: o teste do Heric; depois, tirar o diagnóstico (passo 6).
- 22/12/2026: teste do Heric aprovado. Diagnóstico temporário (linha "Teste da IA" e "Copiar diagnóstico") tirado (passo 6). Pacote concluído.
