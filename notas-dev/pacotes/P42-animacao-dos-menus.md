# P42 — Animação de entrada e saída nos menus dos 3 pontinhos (APK)
Status: testar (25/12/2026; APK 47 e página `ld-v79`)
Modelo: Opus médio
Depende de: P41

## Objetivo
Todo menu de 3 pontinhos do YouTube do app sobe ao abrir e desce ao fechar, com o fundo escurecendo e clareando junto.

## Itens do log (texto original do Heric, 25/12/2026, com um print da página inicial)
1. "Todos os menus (3 pontinhos) dos vídeos (em qualquer aba, seja home page, inscrições, histórico etc), a animação de entrada e saída está desativada. Deve haver uma animação de entrada e saída, com duração coerente"

## Causa
Não foi o app que desligou: o site do YouTube (m.youtube.com) mostra e apaga a folha de uma vez, sem transição nenhuma (medido quadro a quadro na página real, 25/12/2026). Ao fechar, ele apaga o conteúdo no mesmo instante; por isso só estilo não resolve a saída.

## Decisão de projeto
- Mesmo movimento da janela de compartilhar do app (P40): sobe em 250 ms, desce em 200 ms, curva (0.05, 0, 0, 1).
- Entrada: só CSS, na folha e no fundo escuro.
- Saída: o observador (roda antes de a tela ser desenhada) recebe o conteúdo que o site acabou de tirar, põe uma cópia no mesmo lugar e é ela que desce. A cópia não recebe toques: a lista já responde.

## Onde mexer (do MAPA)
- `android/app/src/main/assets/youtube.js`: CSS + seção nova "animação das folhas"; `abrirQualidade`/`fecharFolha`.
- APK 47 nos três lugares; `tests/e2e_test.py` (caso 15); MAPA. Página: ⋮ de Meus vídeos (`js/app.js`, `css/app.css`, `CACHE`).

## O que fazer
1. CSS de entrada em `bottom-sheet-container` (folha do menu, das playlists e do menu dos Shorts).
2. Saída pela cópia: começa de onde a folha estava (arrastada com o dedo, ou fechada no meio da subida) e mantém a rolagem da lista.
3. Folha "Qualidade" dos Shorts (`#ld-folha`, do app): mesma entrada e saída.
4. ⋮ de cada vídeo em Meus vídeos (`.menu-item-opcoes`): a animação de menu que a página já tem (`tr-menu-entra`/`tr-menu-sai`).
5. Sem cópia quando a folha estava invisível: "Share" do site (P40) e Salvar dos Shorts (`ld-salvando`).
6. Celular com "Remover animações" ligado: sem animação, como na troca de abas. Nome mudado no site: o menu abre e fecha como antes.

## Lições que se aplicam
- 1 → todas as folhas, não só a da página inicial. 2 → prints quadro a quadro. 9 → página real em modo celular.

## Suposições
- "Duração coerente" = a mesma da janela de compartilhar, para o app inteiro andar no mesmo ritmo.

## Critérios de aceitação
- [ ] Tocar nos 3 pontinhos: o menu sobe da borda de baixo e o fundo escurece junto.
- [ ] Fechar pelo fundo, pelo voltar, arrastando ou escolhendo um item: o menu desce e o fundo clareia, sem piscar.
- [ ] Vale em Início, Inscrições, Você, Histórico, busca, canal e Shorts.
- [ ] "Salvar na playlist": o menu desce e a folha das playlists sobe.
- [ ] A lista não sai do lugar e o Compartilhar segue no menu.

## Não mexer / regressões a vigiar
- Compartilhar (P40/P41), Salvar dos Shorts, troca de abas.

## Testes
- `node --test`; `tests/e2e_test.py`; `tests/youtube_aba_*`; página real do YouTube; compilação no Actions.
- Manual: os critérios acima no celular.

## Ao terminar
Regra 9 do CLAUDE.md (APK novo: 47).

## Resultado (25/12/2026)
Feito como planejado, mais o ⋮ de Meus vídeos (lição 1).
- Página real (Pixel 7, sem conta), quadro a quadro: sobe em 250 ms e desce em 200 ms, sem quadro vazio entre a folha e a cópia; fechando pelo fundo, voltar, arrastar, item e no meio da subida; a lista não sai do lugar.
- Só no celular do Heric: Início, Inscrições, Histórico e a folha das playlists, que exigem conta (a folha é a mesma).
