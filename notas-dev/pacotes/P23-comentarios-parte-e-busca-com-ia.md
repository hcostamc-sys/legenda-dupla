# P23 — Comentários — parte E, busca com IA e ir até o comentário
Status: concluído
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

## Feito (21/12/2026, sem APK novo; página ld-v58)
- A lupa pede ao app `comentariosTodos` (limite 1000, com respostas) uma vez por vídeo e mostra "Lendo comentários… N". Busca digitada antes do lote chegar roda quando ele chega.
- Busca: a simples (palavras sem acento/maiúsculas; palavra de até 2 letras só inteira) sai na hora; com a chave "Pronto", a IA procura em lotes de até 200 comentários / 30 000 caracteres (cada um cortado em 400), 2 pedidos ao mesmo tempo, e os achados entram conforme cada lote volta. Ordem: frase igual → iguais da IA e todas as palavras → relacionados.
- Sem chave, chave recusada (vira "Indisponível", como no P11), cota, sem internet ou IA sem resposta: fica a busca simples, com um aviso do motivo e o botão "Configurar" (abre a janela da chave, agora por cima dos comentários) ou "Tentar com IA". Salvar a chave por ali refaz a busca com a IA.
- Resultado: círculo, "@autor • data", "resposta a @fulano" e o trecho com as palavras em negrito; texto longo corta perto do achado com "…".
- Tocar: fecha a busca → aba atual se já tem o comentário; senão "Principais", completada com os do lote até ele (as páginas que chegam depois não repetem) → se é resposta, abre a conversa com as respostas do lote → texto inteiro (sem "Ler mais") → rola até o meio → vinheta (a tela escurece forte em volta) + piscada suave, 1,6 s → volta ao normal. Os resultados ficam guardados: a lupa de novo mostra os mesmos.
- Conferido com Playwright em 360 px (ponte do app e Gemini simulados): ordem, destaques, "resposta a", abrir a conversa até a 46ª, centralizar, sem repetidos, aviso sem chave e janela da chave por cima.
- Lições: 2 (prints em 360 px, estilo da janela do P22; corrigida a margem da linha de estado), 3 (comentários só pelo `mandarAoApp`), 4 (rede/demora/5xx = 1 nova tentativa; "Sem internet" só com `navigator.onLine === false`), 6 (`data-id`/`ldFio` novos; grep feito), 7 (nenhum botão novo sem função).
- Suposição a confirmar no teste: primeiros 1000 comentários (com respostas).
- Teste do Heric (21/12/2026): busca com IA ok (alguns achados pareceram pouco ligados ao assunto; não mexer sem exemplo concreto); ir até a resposta com vinheta "ficou ótimo"; teste sem chave ainda não feito. Pedido: 5000 comentários → `LIMITE_BUSCA` = 5000 (o app já aceitava até 5000, `LIMITE_MAX`; sem APK novo; página ld-v59).

## Ao terminar
Regra 9 do CLAUDE.md.
