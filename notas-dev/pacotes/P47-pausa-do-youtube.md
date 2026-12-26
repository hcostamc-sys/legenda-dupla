# P47 — Leitura dos comentários: não provocar a pausa do YouTube e guardar o que já leu
Status: testar (26/12/2026; página `ld-v84`)
Modelo: Opus alto
Depende de: P44

## Objetivo
A leitura deixa de prejudicar o YouTube da casa, e abrir de novo o mesmo vídeo não relê milhares de comentários.

## Itens do log (texto original do Heric, 26/12/2026, com um print)
1. "E também pense fora da caixa para tentar resolver esse erro da print" (print: "O YouTube pediu uma pausa na leitura. Espere alguns minutos e continue de onde parou. Resultados só dos 3.747 lidos, de 6.762.")
2. (08:40, print do app oficial com "Esta ação não é permitida" ao pesquisar) "Meu youtube oficial, mesmo trocando de deu certo erro (somente pesquisa), feed home page aparece e carrega normalmente. É perigoso?"

## O que se sabe
- A recusa (403) vale para a internet da casa inteira e dura mais de 10 min (MAPA, P44). Ler esse vídeo custa perto de 720 pedidos; no P44 uma leitura inteira no mesmo ritmo passou sem recusa. Causa provável aqui (não medida): várias leituras do mesmo vídeo na mesma manhã, somadas aos testes do P44. Hoje cada abertura do vídeo relê tudo.

## Onde mexer (do MAPA)
- `js/armazenamento.js` → `guardarLeitura`/`obterLeitura` (banco próprio, `ld-leituras`). `js/app.js` → `pedirLoteComentarios`, `ldComentariosTodos`, `iniciarComentarios`, `avisoBuscaComentarios`, `acaoAvisoBusca`. `js/comentarios.js` → `textoLeituraParada`, `textoHaQuanto`.

## O que fazer
1. (Mudou com o item 2: voltar sozinho em minutos podia prolongar o bloqueio.) Recusado: a leitura em lote trava em todos os vídeos por 1 h (3 h e 6 h se repetir em 24 h), sem botão para insistir; o aviso diz quanto falta e que a pesquisa vale no que foi lido.
1b. Ritmo: a cada 600 comentários, 45 s de descanso, somando todos os vídeos (média de 1 pedido por segundo em vez de 4). Valor de cautela, não medido.
2. Guardar no celular a leitura (lista, total, ficha) ao parar, ao acabar, a cada 1.000 e ao trocar de vídeo; os 8 vídeos mais recentes, por 3 dias.
3. Abrir a lupa com leitura guardada completa: usar na hora, sem pedir nada; o aviso diz de quando é, com "Buscar novos" (lê só do mais novo até o primeiro já conhecido).
4. Guardada pela metade: usar na hora e continuar da ficha. Se a ficha não valer mais, ler do começo sem repetir comentário.

## Lições que se aplicam
- 4 → dizer o motivo certo. 7 → botão só quando faz algo. 11 → nunca dizer "todos" se faltou; dizer de quando é a leitura guardada.

## Suposições
- Resposta nova em comentário antigo só entra na releitura completa (depois de 3 dias).

## Critérios de aceitação
- [ ] Recusado: a tela diz quanto tempo a leitura fica parada, e o app não insiste.
- [ ] A leitura de um vídeo grande vai até o fim, devagar, sem travar a pesquisa do YouTube oficial.
- [ ] Sair e abrir o mesmo vídeo: a pesquisa funciona na hora com tudo o que já tinha sido lido.
- [ ] "Buscar novos" traz só os novos.

## Não mexer / regressões a vigiar
- Ritmo do app (P44); o lote só cresce pelo fim enquanto há busca (P45); banco dos vídeos e backup.

## Testes
- `node --test`; `tests/e2e_test.py` casos 30, 31 e 33 (novo). Manual: os critérios.

## Ao terminar
Regra 9 do CLAUDE.md (sem APK).

## Resultado (26/12/2026)
- `node --test` (189) e a suíte de tela passaram (caso 29: ver P46). Caso novo 33: descanso, trava, leitura guardada, ficha vencida, buscar novos.
- Nada foi testado com o YouTube de verdade, de propósito: a internet da casa estava recusada. Falta ver se 1 pedido por segundo basta; se não bastar, o caminho é o P48.
