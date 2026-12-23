# P37 — Shorts no app, quase iguais ao YouTube oficial (APK + página)
Status: concluído
Modelo: Opus alto
Depende de: nada

## Objetivo
Os Shorts voltam a aparecer (página inicial, busca, canais, histórico) e abrem no próprio YouTube de dentro do app, em tela própria, sem nada de legenda do Legenda Dupla.

## Itens do log (texto original do Heric, 23/12/2026, com três prints)
1. "O app Legenda-dupla não está aparecendo shorts na home page (e acho que nem nos históricos da conta Google)."
2. "Vai precisar remover o aviso que criamos no passado sobre shorts não ser o objetivo do app. Eles devem aparecer normalmente para caso eu queira assisti-los"
3. "se for video short, o campo de legenda não aparece mais (nem janela de opções de legenda que sempre aparece em todo vídeo longo novo), deixando quase tudo igual ao YouTube oficial, os botões da lateral inferior direita aparecem de forma funcional (menos o remixes pq não uso)"
4. "na parte de cima deixa os 3 pontinhos com as funções que estão na imagem anexada normalmente, a lupa de pesquisa, som mudo ou ativado, o resto não precisa (obviamente não tem opção de botão tela cheia)."
5. (mensagem seguinte) "Não precisa criar aba de shorts na tela inicial do app"

Funções do print dos 3 pontinhos, na ordem: Descrição, Ocultar interface, Rolagem automática (chave), Legendas, Qualidade, Não tenho interesse, Não recomendar este canal, Denunciar, Enviar feedback. Lateral do print: Gostei, Salvar, Comentários, Compartilhar, (Remixes), som do vídeo.

## Decisão de projeto
O Short não abre na página do Legenda Dupla (player embutido + legenda): abre em `m.youtube.com/shorts/ID`, na mesma WebView do YouTube do app. Assim deslizar, curtir, comentar, inscrever-se, histórico e conta são os do próprio YouTube. O app só completa o que o site não tem. Conferido na página real (Pixel 7, sem conta): deslizar troca o endereço sem empilhar histórico (voltar leva à lista); a barra de cima tem voltar, lupa e 3 pontinhos; a lateral tem Gostei, comentários, Compartilhar e o som do vídeo; cada item do menu traz `data` com um nome de ícone que não depende do idioma.

## Onde mexer (do MAPA)
- `android/app/src/main/assets/youtube.js`: sai o que esconde Shorts (fica só o botão da barra de baixo); entra a seção "tela de Shorts".
- `MainActivity.java`: `ehVideo` (sem `/shorts/`), `criarPainelYoutube`, `doUpdateVisitedHistory`, `mostrarYoutube`, `onBackPressed`, ouvinte `LDYoutube`; APK 43 (`build.gradle` e `VERSAO_APK`).
- `js/app.js`: `ehShorts`, `mostrarBloqueio('shorts')`, `abrirDoFormulario`, `lerCompartilhamento`, `ldAbrirDoYoutube`; `sw.js`; `README.md`; `tests/e2e_test.py` (casos 12d e 15).

## O que fazer
1. `youtube.js`: tirar CSS e observador que escondem Shorts; manter escondido o botão Shorts da barra de baixo (item 5); o toque num Short fica com o YouTube.
2. `youtube.js`, na tela de Shorts: botão de som ao lado da lupa (liga com som; a escolha vale para os próximos); Salvar na lateral, entre Gostei e comentários; Compartilhar abre a janela do Android; Remixes escondido.
3. `youtube.js`, menu dos 3 pontinhos: ordem do print; some o que o print não tem (Velocidade, Faixa de áudio, Abrir no app e Salvar, que foi para a lateral); entram Ocultar interface (se o YouTube não mandar), Rolagem automática e Qualidade.
4. `MainActivity`: na tela de Shorts a barra do app (Meus vídeos, nome, i) some, o "puxar para atualizar" desliga e o vídeo pode começar com som; ao sair, tudo volta. Voltar do celular: fecha comentários/interface oculta, senão volta à lista; Short aberto por fora, sem lista atrás, volta à página inicial.
5. Página: Short pelo Compartilhar ou pelo campo do link abre no YouTube do app; app antigo (antes do 43) explica que precisa da versão nova.

## Lições que se aplicam
- 1 → Shorts em todos os lugares: início, busca, canais, histórico, aba Você, Compartilhar, campo do link.
- 2 → print em 360 e 412 px, comparado com os prints do Heric.
- 3 → Compartilhar pelo Android (a WebView não tem `navigator.share`); som pelo ajuste da WebView, não só JS.
- 7 → nada de botão sem função: "Não tenho interesse" e "Não recomendar este canal" só aparecem se o YouTube mandar.
- 9 → nomes conferidos na página real de celular.

## Suposições
- "Não tenho interesse" e "Não recomendar este canal" dependem da conta conectada; sem conta o YouTube não manda esses itens. Só dá para confirmar no celular do Heric (print do menu).
- O número de salvos (195 no print) não existe no site do YouTube: o botão mostra "Salvar".
- Rolagem automática começa desligada e a escolha fica guardada; qualidade vale até fechar o app.
- A tela de Shorts usa a altura toda, sem a barra de baixo do YouTube (o site não a mostra ali).

## Critérios de aceitação
- [ ] Shorts aparecem na página inicial, na busca e no histórico; sem aba Shorts embaixo.
- [ ] Tocar num Short abre direto, com som, sem janela de legenda e sem aviso.
- [ ] Deslizar para cima/baixo troca de Short; voltar leva à lista.
- [ ] Em cima: voltar, som, lupa e 3 pontinhos, funcionando.
- [ ] Lateral: Gostei, Salvar, comentários e Compartilhar funcionam; sem Remixes.
- [ ] Menu na ordem do print; Rolagem automática passa sozinha ao próximo; Qualidade muda.
- [ ] Vídeo longo segue abrindo com a legenda, como antes.

## Não mexer / regressões a vigiar
- Troca de abas do YouTube (testes `youtube_aba_*`), página do canal (P30), vídeo ao vivo (o aviso dele continua), P36.

## Testes
- `node --test`; `python tests/e2e_test.py`; `tests/youtube_aba_test.py` e `youtube_aba_inicio_test.py`; script com a página real do YouTube (fora do repositório).
- Manual: os critérios acima no celular.

## Ao terminar
Regra 9 do CLAUDE.md (APK novo: 43).

## Resultado (23/12/2026)
Feito como planejado (APK 43, `ld-v76`).
- Conferido na página real do YouTube (Pixel 7, 360 e 412 px, sem conta), nas duas versões que o site sorteia: som liga/desliga e vale para o próximo Short, deslizar, menu na ordem do print, qualidade (144p e 1080p de verdade), rolagem automática, legendas, descrição, ocultar interface, comentários, lupa, Salvar (sem conta, leva ao login) e o voltar fechando o que está por cima.
- Apareceu no caminho: o convite "Assistir no app YouTube", que cobre o Short e pausa o vídeo; é fechado sozinho, sem aparecer.
- Testes: casos 12d e 15 do `e2e_test.py`.
- Só dá para conferir no celular: som ao abrir na WebView, janela de compartilhar, barra do app sumindo e voltando e tudo que depende da conta (Gostei, Salvar na playlist, histórico, "Não tenho interesse" e "Não recomendar este canal"). Se esses dois itens não vierem com a conta conectada, pedir o print do menu antes de mexer.
