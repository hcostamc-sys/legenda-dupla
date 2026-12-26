# P44 — Leitura completa dos comentários na pesquisa (APK + página)
Status: testar (26/12/2026; APK 49 e página `ld-v82`)
Modelo: Opus alto
Depende de: P21, P23

## Objetivo
A pesquisa lê todos os comentários que o YouTube entrega do vídeo, sem limite fixo, mostra "lidos X de Y" com o número exato e nunca diz que terminou sem ter terminado.

## Itens do log (texto original do Heric, 26/12/2026, com um print)
1. "Nao sei se deu algum problema, mas neste video, estava carregando os comentários, ja tava em mais de 2300, ai sumiu o "carregando" nesse momento (antes de 2400)e ja apareceu "pesquise uma palavra...", dando impressão que nao leu tudo."
2. "E quero mudar o sistema de quantidade maxima de leitura fixa para que seja variável conforme a quantidade exata de comentários total de cada video, q nesse caso da print seriam os 6,7k (mas teria que ser o número exato)"

## O que foi medido (vídeo do print, 4GMTBVa3p3c, 6.746 comentários, 26/12/2026)
- Ordem "Principais" (a que o app usava): o YouTube encerra a lista em 53 páginas, com 2.102 comentários, sem avisar. O app entendia isso como "leu tudo". O limite de 5.000 nem era alcançado.
- Ordem "Mais recentes": 222 páginas e 6.179 comentários lidos até o YouTube recusar (HTTP 403, página "Sorry… automated queries"); a lista não tinha acabado.
- Leitura inteira desse vídeo: cerca de 240 páginas + 500 pedidos de respostas.
- Os dois testes juntos fizeram perto de 960 pedidos em 64 s; a recusa durou mais de 3 min. Insistir não adianta: é parar e continuar depois.
- Respostas que falhavam eram puladas sem aviso (`catch → continue`).

## Onde mexer (do MAPA)
- `voz/Comentarios.java` (`buscarTodos` → `lerTodos`), `voz/ComentariosTexto.java` (mensagens), `voz/BaixadorHttp.java` (código da última resposta), `MainActivity.java` (ação `comentariosTodos`), versão 49 nos três lugares.
- `js/comentarios.js` (textos da leitura, ordem dos resultados), `js/app.js` (seção P23), `sw.js` (`ld-v82`).
- Testes: `tests/comentarios.test.mjs`, `tests/voz_java/TesteComentarios.java`, `tests/e2e_test.py` caso 27, `android/voz-ci` (comando `comentarios`).

## O que fazer
1. App: ler por "Mais recentes", sem limite, até a lista acabar. Entregar cada página com as respostas dela assim que fica pronta (`{id, parte, total, comentarios, proxima}`), e no fim `{id, estado, falhas, proxima, detalhe}`. Página interrompida no meio não é entregue: continuar recomeça nela, sem buraco.
2. Ritmo: no máximo 1 pedido a cada 250 ms. Rede ou 5xx = até 2 novas tentativas. 403/429 = parar na hora (`recusado`), sem insistir.
3. Continuar: `{acao:'comentariosTodos', id, pagina}` recomeça da ficha guardada na página.
4. Página: "Lendo comentários… 2.300 de 6.746"; vídeo grande ganha "Parar e pesquisar". Leitura interrompida: "Lidos X de Y", o motivo e "Continuar lendo". Só diz "todos" se o número bater com o do YouTube (folga de 10%, porque ele conta os ocultos).
5. Resultados: no mesmo nível, mais curtidos primeiro (a lista agora vem por data). Tocar num resultado leva à aba "Mais recentes", e a rolagem dali segue pelos comentários já lidos, sem pedir de novo ao YouTube.
6. IA: vídeo grande passa de 30 lotes. "Cota" depois de algum lote respondido = limite por minuto: esperar 30 s e seguir (até 4 vezes).
7. App antes do 49: segue como antes, mas diz "Lidos 2.102 de 6.746" e pede para instalar a versão nova.

## Lições que se aplicam
- 1 → todos os textos da leitura. 2 → print em 360 px. 4 → não culpar a internet; nova tentativa. 5 → conferir com o total do YouTube, em vídeo real. 6 → grep dos usos de `COM.lote`. 7 → botão só quando faz algo.

## Suposições
- "Quantidade exata" = o número do cabeçalho dos comentários (conta também as respostas). A leitura pode acabar um pouco abaixo, porque o YouTube conta comentários que não mostra.

## Critérios de aceitação
- [ ] No vídeo do print, a leitura passa de 2.400 e mostra "de 6.7xx".
- [ ] Terminou: diz quantos leu; não diz "todos" se faltou.
- [ ] "Parar e pesquisar" busca no que já leu; "Continuar lendo" segue do mesmo ponto.
- [ ] Tocar num resultado antigo abre o comentário certo, com a vinheta.

## Não mexer / regressões a vigiar
- Lote sem a conta do YouTube (ponto sensível do P25). Formato de `ldComentarios`. Download do áudio (mesmo `BaixadorHttp`).

## Testes
- `node --test`; `tests/e2e_test.py` caso 27; Java e compilação no Actions (branch `voz-*`).
- Manual: os critérios acima.

## Ao terminar
Regra 9 do CLAUDE.md (APK novo: 49).

## Resultado (26/12/2026)
- Leitura inteira do vídeo do print, no ritmo do app (script com os mesmos pedidos): 6.748 de 6.748 (4.646 comentários + 2.102 respostas) em 181 s, 721 pedidos, sem recusa.
- Código Java no Actions, com o YouTube real: total exato, parar e continuar sem repetir (220 comentários).
- Achado no teste: levar a um comentário antigo punha a lista inteira na tela (28 s com o processador limitado); agora entram só os vizinhos (0,2 s). Os resultados aparecem de 100 em 100.
- `node --test` (182) e a suíte de tela passaram; caso novo 30.
- Só no celular: a leitura no aparelho e o limite por minuto da chave da IA em vídeo grande.
