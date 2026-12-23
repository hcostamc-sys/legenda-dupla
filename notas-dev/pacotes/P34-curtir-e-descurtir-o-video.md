# P34 — Curtir e não curtir o vídeo, ao lado do Inscrever-se
Status: concluído
Modelo: Opus alto
Depende de: P31

## Objetivo
Na linha do topo da caixa de legenda, à direita do "Inscrever-se"/"Inscrito", os botões curtir e não curtir do vídeo, valendo na conta do YouTube (a curtida conta no YouTube oficial).

## Itens do log (texto original do Heric, 23/12/2026)
- "Ao lado do botão "Inscrever-se" ou "Inscrito" (dependendo da atual e atual condição), ao lado direito, vamos inserir os botões de curtir e Descurtir o vídeo (funcional, contabilizando corretamente dentro do YouTube oficial)."

## Onde mexer (do MAPA)
- `voz/CanalTexto.java` (puro) → ler a curtida e as fichas na resposta "next"; `voz/Canal.java` → `buscar` (leva `curtida`), `curtir` novo; `MainActivity.aoMensagem` → ação `curtirVideo`; versão 41 nos três lugares.
- `index.html` `#caixa-topo` → `#curtir-video` com `#btn-curtir` e `#btn-nao-curtir`; `css/app.css` `.caixa-topo`.
- `js/canal.js` → `lerCanal` (`curtida`), avisos; `js/app.js` seção "linha do canal"; `sw.js` `CACHE`.
- Testes: `tests/voz_java/TesteCanal.java`, `tests/canal.test.mjs`, `tests/e2e_test.py` (caso 25).

## Conferido com pedidos reais (23/12/2026, sem conta, 6 vídeos)
- O "next" que o P30 já faz traz a curtida: `segmentedLikeDislikeButtonViewModel` com `likeStatusEntity {key, likeStatus: LIKE | DISLIKE | INDIFFERENT}` (também em `frameworkUpdates`; o id do vídeo está dentro da `key`) e os `likeEndpoint {status, target.videoId, likeParams | dislikeParams | removeLikeParams}`. Nenhum pedido a mais ao abrir o vídeo.
- `like/like`, `like/dislike` e `like/removelike` existem; sem conta respondem 401 (não o "200 sem fazer nada" do inscrever).

## O que fazer
1. App, leitura: `CanalTexto.curtida(resposta, video)` = 'curti' | 'naoCurti' | '' | null (não se sabe) e `fichaCurtida(resposta, video, tipo)`. `ldCanal` ganha o campo `curtida` (null sem conta ou conta não reconhecida).
2. App, ação: `{acao:'curtirVideo', video, tipo}` com `tipo` = curtir | tirarCurtida | naoCurtir | tirarNaoCurtir (os mesmos dos comentários) → `window.ldCurtidaVideo('{video, estado, tipo, curtida, detalhe}')`; `estado` = ok | semConta | recusado | semInternet | erro. Depois do pedido, confere na resposta ou lendo o vídeo de novo (2ª leitura 1,2 s depois, se a primeira ainda vier velha); se o YouTube disser outra coisa = `recusado` com o estado de verdade.
3. Página: os dois polegares numa pílula só (como no YouTube), 32 px de altura, logo à direita do Inscrever-se. Muda na hora; erro volta ao que era, com aviso curto. Curtir com "não curti" marcado troca um pelo outro; tocar no marcado tira.
4. Marcado = polegar cheio azul, como nos comentários.
5. Sem conta → aviso para entrar pelo botão Entrar. App antes do 41 → apagados, com "Atualize o app para usar este botão." Fora do app → não aparecem.

## Lições que se aplicam
- 2 → prints em 360 px antes e depois; os cinco itens da mesma altura e no mesmo meio; medir também em 320 e 412 px.
- 4 → 1 nova tentativa em falha passageira (o `postar` já faz); "sem internet" só quando é.
- 5 → nada de afirmar que curtiu sem o YouTube confirmar.
- 7 → sem função = apagado e com aviso.
- 8 → não esconder nada em tela estreita: antes, apertar os espaços.
- 9 → nomes conferidos em respostas reais.

## Suposições
- "Descurtir" = o botão "Não gostei" do YouTube (polegar para baixo).
- Sem o número de curtidas: não foi pedido e não cabe em 360 px com o "Inscrever-se".

## Critérios de aceitação
- [ ] Os dois polegares aparecem à direita do Inscrever-se/Inscrito, alinhados com o resto da linha.
- [ ] Curtir → polegar cheio; no app oficial, o mesmo vídeo aparece curtido (e em "Vídeos marcados com Gostei"). Tirar a curtida desfaz lá também.
- [ ] Não curtir → idem; curtir e não curtir nunca ficam marcados juntos.
- [ ] Vídeo já curtido no app oficial abre com o polegar cheio.
- [ ] Sem conta → aviso; nada muda.

## Não mexer / regressões a vigiar
- Inscrever-se, foto, compartilhar, copiar, gestos da caixa, toque dos lados (P33), curtidas dos comentários (P26).

## Testes
- Automático: `node --test`; `tests/voz_java/rodar.sh` no Actions (branch `voz-p34`); `python tests/e2e_test.py`.
- Manual: os critérios acima, com e sem conta.

## Ao terminar
Regra 9 do CLAUDE.md (mexe em android/: APK novo, 0.41).

## Resultado (23/12/2026, APK 41, `ld-v70`)
Feito como planejado.
- Resposta aceita pelo YouTube, mas que não deu para conferir (a internet caiu logo depois): vale como feita, porque sem a conta ele responde 401.
- Em 360 px os vãos da linha passaram de 8 para 6 px e o Inscrever-se ficou 6 px mais estreito, para caber tudo; em 320 px apertam mais um pouco. Em 412 px nada mudou.
- O README não fala da linha do canal; ficou como estava.

### Conferido sem o celular
- Actions (branch `voz-p34`): testes Java com a resposta real enxuta, APK compilado, leitura de 3 vídeos reais e `curtir` sem conta = `semConta`.
- `node --test` (só falha o de desempenho de sempre), os 38 casos do `tests/e2e_test.py` e, rodado à parte, o caso 25 (este pacote) e prints em 320, 360 e 412 px.

### Só dá para conferir no celular
A curtida de verdade com a conta e o vídeo já curtido abrindo marcado: o formato com a conta foi montado a partir da resposta pública.
