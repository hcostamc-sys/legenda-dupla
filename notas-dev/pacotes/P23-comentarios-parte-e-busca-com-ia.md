# P23 — Comentários — parte E, busca com IA e ir até o comentário
Status: pendente
Modelo: Opus alto
Depende de: P22, P21, P06

## Objetivo
A lupa procura, com a mesma chave do Tradutor com IA (Gemini), os comentários iguais ou relacionados à palavra/frase digitada. Tocar num resultado fecha a busca, abre a conversa até ele (se for resposta), rola até ele e o destaca com uma piscada suave e vinheta forte em volta; depois a tela volta ao normal.

## Itens do log (texto original do Heric, 09/12/2026)
- 5: "Funções da lupa de pesquisa na seção comentários: vamos utilizar a mesma chave já inserida para o recurso de tradução via API Google Studio AI para que, seja filtrado todos os comentários que sejam iguais ou relacionados com a palavra ou frase inserida na busca (processo via IA da API já existente no app). Ao clicar em um ou um dos resultados, a tela irá rolar até se posicionar no comentário que foi clicado no filtro, e se o comentário estiver dentro de sub árvores (respostas de outros comentários), esse árvore do comentário raiz, deverá ser, primeiramente, ser aberto até ao comentário clicado lá no filtro, e então a tela da uma piscada suave com um forte vinheta em volta do comentário para destaca-lo, e então a tela volta ao normal."

## Onde mexer (do MAPA)
- `js/traducao.js` — `pedirGemini`, `MODELO_GEMINI`, `lerErroGemini` (reaproveitar; função nova `buscarComentariosIA`).
- `js/armazenamento.js` — `carregarChaveIA` (só leitura).
- `js/app.js` — seção comentários (P18/P22), `mandarAoApp({acao:'comentariosTodos'})` (P21).
- `js/comentarios.js` — partes puras novas: montar lotes, ler resposta da IA, busca simples por texto.
- `css/app.css` — resultados, vinheta/piscada.
- `sw.js` — `CACHE`.

## O que fazer
1. Ao abrir a lupa pela 1ª vez no vídeo: pedir `comentariosTodos` (P21) e mostrar "Lendo comentários… 340" enquanto chega.
2. Busca: se a chave está "Pronto", mandar ao Gemini em lotes (ex.: 200 comentários por pedido, só id + texto curto) a pergunta "quais ids são iguais ou relacionados a: <busca>"; resposta = lista de ids (JSON). Juntar os lotes; ordem: iguais primeiro, depois relacionados. Mostrar os achados aparecendo conforme cada lote volta.
3. Sem chave, chave recusada ou erro: busca simples por texto (sem acentos/maiúsculas) e uma linha "Busca simples — para busca por sentido, configure o Tradutor com IA" com link para a janela da chave (`abrirJanelaChave`).
4. Resultado: autor, trecho com a palavra destacada, e "resposta a @fulano" se for resposta.
5. Tocar no resultado: fechar a busca → se a aba atual não tem o comentário carregado, passar para a lista completa do lote → se `paiId`, abrir as respostas do pai (e carregar até o comentário) → `scrollIntoView` centralizado → vinheta (fundo escurece forte em volta, o comentário fica claro) + piscada suave de ~1,2 s → volta ao normal.
6. Parte pura testada: lotes, leitura da resposta da IA (ids inválidos ignorados), busca simples.
7. Trocar `CACHE`.

## Lições que se aplicam
- 2 → print em 360 px dos resultados e da vinheta; tamanhos e estilo iguais aos da janela de comentários do P22.
- 3 → nada de API do navegador que o WebView recuse; leitura dos comentários só pelo `mandarAoApp` do P21.
- 4 → erro do Gemini ou de rede: 1 nova tentativa; "sem internet" só com `navigator.onLine === false`; senão, cai na busca simples.
- 6 → se mudar o formato de `COM` ou das listas, grep de todos os usos.

Suposição a confirmar no teste: a busca olha os primeiros 1000 comentários (com respostas), por causa do tempo e do limite grátis da chave.

## Critérios de aceitação
- [ ] Com chave: buscar um assunto acha comentários que falam dele mesmo sem a palavra exata.
- [ ] Sem chave: busca simples funciona e o aviso aparece.
- [ ] Resultado que é resposta: a conversa abre, a tela rola até ele e ele pisca com a vinheta; depois tudo volta ao normal.

## Não mexer / regressões a vigiar
- Cartão da palavra e tradução com IA (mesmo `pedirGemini`, mesmo limite da chave); `sentidosIA`.

## Testes
- Automático: `node --test` (testes novos em `tests/comentarios.test.mjs`); `--check` dos JS mexidos.
- Manual: com chave → buscar uma ideia → resultados → tocar numa resposta → abre, rola, pisca; tirar a chave → busca simples com aviso.

## Ao terminar
Regra 9 do CLAUDE.md.
