# P41 — Menu dos 3 pontinhos completo na busca e nas outras listas (APK)
Status: testar (24/12/2026; APK 46)
Modelo: Opus alto
Depende de: P40

## Objetivo
"Compartilhar" no menu dos 3 pontinhos de todo vídeo e Short, em qualquer lista do YouTube do app (busca, canal, histórico, inscrições), como na página inicial.

## Itens do log (texto original do Heric, 24/12/2026, com dois prints)
1. "Na home page, menu do vídeo (3 pontinhos estão ok), mas quando pesquiso um vídeo, no resultado, esse menu ta incompleto. Corrija e ja verifique se no histórico também ta com menu do vídeo incompleto"

## Causa
Quem monta o menu é o site do YouTube, e ele manda itens diferentes em cada lista (conferido na página real, modo celular, 24/12/2026):
- vídeo na busca e no canal: só "Assistir mais tarde" e "Salvar na playlist";
- Short na busca: só "Enviar feedback" (sem conta);
- playlist na busca: já tem Compartilhar;
- histórico: só existe com conta; não deu para ver daqui.

## Decisão de projeto
- Não depender da tela: a cada toque nos 3 pontinhos, olhar o menu que abriu; se faltar o Compartilhar, acrescentar. Cobre o histórico sem precisar saber o que ele manda.
- "Não tenho interesse" e "Não recomendar o canal" não entram: cada um precisa de um código que o YouTube só gera para vídeo recomendado (página inicial). Sem ele, o botão não faria nada (lição 7).

## Onde mexer (do MAPA)
- `android/app/src/main/assets/youtube.js`: seção nova "menu completo", depois de "compartilhar"; textos e ícone.
- APK 46 nos três lugares; `tests/e2e_test.py` (caso 15); MAPA e MANUAL. A página não muda (sem trocar `CACHE`).

## O que fazer
1. Toque num botão fora da tela de Shorts: subir do botão até o cartão e achar o único vídeo/Short dele pelo link. Mais de um vídeo, playlist ou Mix: não mexe.
2. No primeiro menu que abrir depois do toque: já tem Compartilhar → nada; senão, copiar o visual de um item do próprio menu e pôr o novo depois dos "Salvar" (ou no começo, se não houver).
3. Tocar nele: `compartilharLink` (janela do P40, já existente no app) e fechar o menu.
4. Sem a ponte do app ou com nome mudado no site: o menu fica como o YouTube mandou.

## Lições que se aplicam
- 1 → todas as listas, não só a busca. 2 → print do menu antes e depois. 7 → nenhum item sem função. 9 → página real em modo celular.

## Suposições
- "Incompleto" = o que falta em relação à página inicial.

## Critérios de aceitação
- [ ] Busca: 3 pontinhos de um vídeo mostram "Compartilhar" abaixo de "Salvar na playlist", com o mesmo visual.
- [ ] Tocar nele abre a janela de compartilhar com o link do vídeo certo, e a lista não sai do lugar.
- [ ] Histórico, canal e Shorts da busca: também têm Compartilhar.
- [ ] Página inicial: um Compartilhar só. Playlists sem mudança.
- [ ] Salvar na playlist e Assistir mais tarde seguem funcionando.

## Não mexer / regressões a vigiar
- Folha de compartilhar do P40, menu e Salvar da tela de Shorts, folha das playlists.

## Testes
- `node --test`; `tests/e2e_test.py` (caso 15); `tests/youtube_aba_*`; página real do YouTube; compilação no Actions.
- Manual: os critérios acima no celular.

## Ao terminar
Regra 9 do CLAUDE.md (APK novo: 46).

## Resultado (24/12/2026)
Feito como planejado (a página não mudou).
- Página real (Pixel 7, sem conta), 14 aberturas em cada lista, fechando pelo item, pelo fundo e pelo voltar: busca, canal, Shorts da busca e `/hashtag` (formato novo) com o Compartilhar no lugar certo; playlist sem mudança. A lista não sai do lugar.
- Mudou em relação ao plano: os nomes dos ícones vêm dos dados do cartão, porque a folha nem sempre os traz.
- Só no celular do Heric: histórico, inscrições e página inicial, que exigem conta.
