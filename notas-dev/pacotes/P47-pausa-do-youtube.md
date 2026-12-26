# P47 — Leitura dos comentários: continuar sozinha depois da pausa e guardar o que já leu
Status: pendente
Modelo: Opus alto
Depende de: P44

## Objetivo
A pausa que o YouTube pede deixa de ser trabalho do Heric, e abrir de novo o mesmo vídeo não relê milhares de comentários.

## Itens do log (texto original do Heric, 26/12/2026, com um print)
1. "E também pense fora da caixa para tentar resolver esse erro da print" (print: "O YouTube pediu uma pausa na leitura. Espere alguns minutos e continue de onde parou. Resultados só dos 3.747 lidos, de 6.762.")

## O que se sabe
- A recusa (403) vale para a internet da casa inteira e dura mais de 10 min (MAPA, P44). Ler esse vídeo custa perto de 720 pedidos; no P44 uma leitura inteira no mesmo ritmo passou sem recusa. Causa provável aqui (não medida): várias leituras do mesmo vídeo na mesma manhã, somadas aos testes do P44. Hoje cada abertura do vídeo relê tudo.

## Onde mexer (do MAPA)
- `js/armazenamento.js` → `guardarLeitura`/`obterLeitura` (banco próprio, `ld-leituras`). `js/app.js` → `pedirLoteComentarios`, `ldComentariosTodos`, `iniciarComentarios`, `avisoBuscaComentarios`, `acaoAvisoBusca`. `js/comentarios.js` → `textoLeituraParada`, `textoHaQuanto`.

## O que fazer
1. Recusado: marcar a volta para 5, 10, 15 e 15 min depois; na hora, continuar da mesma ficha. O aviso diz os minutos que faltam e que a pesquisa já vale no que foi lido; botão "Continuar agora". Parte nova zera a contagem. Depois da 4ª recusa seguida, volta o aviso manual.
2. Guardar no celular a leitura (lista, total, ficha) ao parar, ao acabar, a cada 1.000 e ao trocar de vídeo; os 8 vídeos mais recentes, por 3 dias.
3. Abrir a lupa com leitura guardada completa: usar na hora, sem pedir nada; o aviso diz de quando é, com "Buscar novos" (lê só do mais novo até o primeiro já conhecido).
4. Guardada pela metade: usar na hora e continuar da ficha. Se a ficha não valer mais, ler do começo sem repetir comentário.

## Lições que se aplicam
- 4 → dizer o motivo certo. 7 → botão só quando faz algo. 11 → nunca dizer "todos" se faltou; dizer de quando é a leitura guardada.

## Suposições
- Resposta nova em comentário antigo só entra na releitura completa (depois de 3 dias).

## Critérios de aceitação
- [ ] Na pausa, a tela diz em quantos minutos volta, e volta sozinha do mesmo ponto.
- [ ] Sair e abrir o mesmo vídeo: a pesquisa funciona na hora com tudo o que já tinha sido lido.
- [ ] "Buscar novos" traz só os novos.

## Não mexer / regressões a vigiar
- Ritmo do app (P44); o lote só cresce pelo fim enquanto há busca (P45); banco dos vídeos e backup.

## Testes
- `node --test`; `tests/e2e_test.py` casos 30, 31 e 33 (novo). Manual: os critérios.

## Ao terminar
Regra 9 do CLAUDE.md (sem APK).
