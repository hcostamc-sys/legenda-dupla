# P52 — Pesquisa nos comentários só pela chave do YouTube, e aviso quando o YouTube recusa a internet
Status: testar (26/12/2026; página `ld-v88`)
Modelo: Opus alto
Depende de: P49

## Objetivo
A pesquisa nunca mais faz centenas de pedidos ao YouTube por fora. Quando o YouTube recusar a internet, o app diz isso e para de insistir.

## Itens do log (texto original do Heric, 26/12/2026, com o diagnóstico da legenda das 15:25)
1. "Legendas não estão carregando, após fazer buscas nos comentários. Pq?"
2. "pense fora da caixa. Ha uma alternativa que resolva todos nossos problemas?" → alternativa aceita ("Faça"): leitura completa só pela chave. Uso particular: sem servidor.

## O que foi achado
- Player em 0,0 s, sem a resposta do YouTube (`resposta do player não`). Neste computador, o `youtubei/v1/player` de dois vídeos respondeu 403 com a página "Sorry…": recusa da internet, não do vídeo. Que foi a leitura de reserva que a causou é provável, não provado.
- Com esta internet recusada, a API oficial respondeu normalmente (400 com chave falsa, o esperado).
- O app 49 já manda o motivo na resposta do canal (`detalhe`: "HTTP 403: …"), e a página o ignorava: o aviso não precisa de APK.

## Onde mexer (do MAPA)
- `js/app.js` → `pedirLoteComentarios`, `pedirLeitura`, `lerComChave`, `usarLeituraGuardada`, `buscarComentariosNovos`, `ldComentariosTodos`, `avisoBuscaComentarios`, `acaoAvisoBusca`, `buscaComentariosAposChave`, `CHAVES.youtube`, `desenharEstadoComentarios`; `esperarFaixas`, `mostrarCarregando`, `conferirRede`, `textoDiagnostico`, `ldCanal`/`falhouCanal`. `js/comentarios.js` → textos; sai a trava. `js/comentarios-oficial.js` → hora em que a cota volta. `js/canal.js` → `lerCanal`.

## O que fazer
1. Tirar a leitura em lote pelo app (`comentariosTodos`), com o descanso, a trava e os textos dela. Nada mais na página manda essa ação.
2. Sem chave, chave recusada ou cota acabada: a pesquisa vale no que já foi lido (leitura guardada incluída) e o aviso diz o motivo. Sem chave ou recusada: botão que abre a janela da chave; chave aceita ali = a leitura começa sozinha. Cota: a hora em que volta (meia-noite do Pacífico, na hora do celular).
3. Recusa do YouTube: player sem resposta e canal com 403/429 = "O YouTube recusou esta internet" em cerca de 3 s; player sem resposta por 20 s, sem essa confirmação = "O YouTube não entregou o vídeo" (sem afirmar o motivo). Vale para vídeo novo e para vídeo salvo.
4. Com a recusa na tela, o app para de cutucar e recarregar o player. "Tentar de novo" recria o player.
5. Janela de comentários: o mesmo motivo no lugar do erro genérico. Diagnóstico: uma linha com a recusa.

## Lições que se aplicam
- 1 → todos os textos que falam da leitura devagar e da pausa. 4 → só afirmar a recusa com o 403/429. 6 → grep dos nomes tirados. 7 → botão só quando faz algo. 11 → nunca dizer "todos" se faltou. 12 → nenhum pedido automático a mais: a confirmação vem do canal, que já é pedido ao abrir o vídeo.

## Suposições
- As listas "Principais" e "Mais recentes" continuam pelo app: são poucos pedidos, conforme a rolagem.
- App antes do 49 deixa de pesquisar (pede a versão nova).

## Critérios de aceitação
- [ ] Com a chave: a pesquisa lê o vídeo inteiro, como no P49.
- [ ] Sem a chave: convite para configurar, e nenhum pedido em lote ao YouTube.
- [ ] Cota acabada: pesquisa no que foi lido, com a hora da volta.
- [ ] Internet recusada: aviso claro em vez de "carregando" sem fim, com "Tentar de novo".
- [ ] Vídeo que carrega normalmente nunca mostra esse aviso.

## Não mexer / regressões a vigiar
- Aviso de internet fraca (P03, P04), anúncio antes do vídeo, lista parada durante a leitura (P45), IA (P46), leitura guardada (P47).

## Testes
- `node --test`; casos 12, 19, 23, 27 e 30 a 36 do `e2e_test.py`, e um novo para a recusa. Manual: os critérios.

## Ao terminar
Regra 9 do CLAUDE.md (sem APK).

## Resultado (26/12/2026)
- `node --test`: 202 de 202. Suíte de tela: 52 de 52; caso novo 37 (recusa confirmada, sem confirmação, vídeo salvo, troca de internet, vídeo que carrega com o canal recusado). Prints em 360 px conferidos.
- Nada na página manda mais `comentariosTodos` ao app; a ação segue no APK 49, sem uso.
- Só no celular: o 403 chegar pela resposta do canal com a internet recusada de verdade (a leitura do código diz que sim; se a conta logada passar onde o player não passa, aparece o aviso de 20 s, sem afirmar o motivo).
