# P43 — Qualidade da imagem nos Ajustes (APK + página)
Status: testar (25/12/2026; APK 48 e página `ld-v81`)
Modelo: Opus alto
Depende de: P13 (quadros dos Ajustes), P35 (gancho v8)

## Objetivo
Todo vídeo abre na melhor qualidade que o YouTube tem para ele, e o Heric troca a resolução (ou o Automático) no primeiro bloco dos Ajustes.

## Itens do log (texto original do Heric, 25/12/2026)
1. "Falta inserirmos função de qualidade de imagem (funcional, igual no yotube oficial de acordo com disponibilidade do vídeo, inclusive o modo automático, mas quero que sempre fique ativo o modo de melhor qualidade disponível, se ficar travando, eu corrijo reduzindo resolução manualmente) e tera o seu lugar no primeiro bloco do menu configurações (mantendo padrão de design do menu)."

## O que foi medido na página real (Pixel 7 simulado, 25/12/2026)
- Automático no player do app = 480p, mesmo em vídeo 4K: o YouTube escolhe pelo tamanho do quadro.
- A API do iframe não troca qualidade: `setPlaybackQuality` não faz nada e `setPlaybackQualityRange` não existe nela. Dentro do player (`#movie_player`) existe e funciona (2160p, 1080p, 240p e automático conferidos pela largura real da imagem). Por isso vai no `gancho.js` = APK novo.
- `getAvailableQualityData()` traz a lista com o nome do YouTube ("2160p60"), `isPlayable` e `formatId` (opções pagas); `getPreferredQuality()` diz o que está pedido ("auto" no automático).
- Pedida assim que a lista aparece (~0,7 s), a melhor qualidade entra logo no começo; no pior caso, os primeiros ~4 s já baixados tocam em 720p.

## Onde mexer (do MAPA)
- `android/app/src/main/assets/gancho.js` → v9, seção "qualidade da imagem"; APK 48 nos três lugares.
- `js/qualidade.js` (novo, puro) → ler a lista do gancho, qual opção marcar, textos; `tests/qualidade.test.mjs`.
- `js/player.js` → `pedirQualidade` (nos dois players). `js/app.js` → `S.qualidade`, `aoReceberQualidade`, `montarQualidade`, `abrirVideo`, `sincronizarPainel`.
- `index.html` → `#grupo-qualidade` no quadro Controles, antes de Velocidade. `css/app.css` → grade das opções. `sw.js` → `CACHE` ld-v80 e o arquivo novo.
- `tests/e2e_test.py` → caso 14 (gancho) e caso 29 (Ajustes). MAPA e MANUAL.

## O que fazer
1. Gancho: escolha de partida "melhor"; aplicar assim que a lista existir, uma vez por vídeo e de novo se o YouTube trocar (com limite, como na velocidade); nunca durante anúncio. Avisar a página: `{ldQualidade, video, lista: [{id, nome}], pedida, atual}`. Receber `{ldQualidadePedida: 'melhor' | 'auto' | id}`.
2. Gancho manda um aviso já ao nascer: se o player foi recriado (queda de internet), a página responde com a escolha antes de a lista chegar.
3. Página: escolha só do vídeo aberto; `abrirVideo` de outro vídeo volta a "melhor"; reabrir por queda de internet mantém.
4. Ajustes: "Qualidade da imagem" com Automático + as resoluções do vídeo; marcada a que vale. No Automático, a resolução atual entre parênteses, como no YouTube.
5. Lista ainda não chegou → texto curto no lugar das opções. App antes do 48 e site → bloco escondido (lição 7).
6. A troca recarrega o trecho: conta como salto (`S.saltoEm`), para não aparecer o aviso falso de internet fraca.

## Lições que se aplicam
- 2 → prints em 360 px, colunas alinhadas, mesmo estilo dos outros controles. 3 → caminho por dentro do player, não pela API. 7 → nada de botão sem função em app antigo. 8 → nomes compridos ("2160p60 HDR", "1080p Premium") têm de caber. 9 → página real em modo celular.

## Suposições
- A resolução escolhida à mão vale só para o vídeo aberto, como no YouTube oficial; o próximo volta à melhor ("sempre fique ativo o modo de melhor qualidade").
- "Menu configurações" = Ajustes; primeiro bloco = Controles. (Errada: veja a correção no fim.)
- Opção que a conta não pode usar (1080p Premium sem assinatura) não aparece.
- Os Shorts não mudam: já têm Qualidade nos 3 pontinhos, com Automático de padrão.

## Critérios de aceitação
- [ ] Abrir um vídeo: a imagem fica nítida sozinha, na maior resolução do vídeo.
- [ ] Ajustes → Qualidade de imagem (quadro próprio, acima do Controles): a maior resolução já marcada; só as que o vídeo tem.
- [ ] Escolher uma menor: muda em poucos segundos, sem perder o ponto do vídeo.
- [ ] Automático: marca e mostra a resolução atual.
- [ ] Outro vídeo: volta à melhor.

## Não mexer / regressões a vigiar
- Velocidade exata, formato da imagem (P35), pular anúncio, áudio original, aviso de internet, qualidade dos Shorts.

## Testes
- `node --test`; `tests/e2e_test.py`; player real do YouTube com o gancho novo; compilação no Actions.
- Manual: os critérios acima no celular.

## Ao terminar
Regra 9 do CLAUDE.md (APK novo: 48).

## Resultado (25/12/2026)
Feito como planejado, mais um ponto achado no teste: o YouTube guarda a última resolução, e o vídeo seguinte nascia nela (4 s em 360p depois de reduzir). O gancho apaga essa lembrança ao nascer.
- Página do app com o player real (Pixel 7 simulado, sem conta): vídeo 4K abre em 2160p logo no começo ou, no pior caso, depois de ~4 s em 720p; 720p, 360p, 480p e Automático trocam em menos de 1 s, tocando ou pausado, no mesmo ponto e sem aviso de internet; outro vídeo volta à melhor; player recriado mantém a escolha.
- Só no celular do Heric: quais resoluções o aparelho aceita, HDR, conta Premium e se 4K toca sem travar.

## Correção (25/12/2026, só página, `ld-v81`)
Pedido do Heric: qualidade não é controle. Saiu do quadro Controles e virou o quadro próprio "Qualidade de imagem", logo acima dele. Só `index.html`; caso 29 do e2e confere a ordem.
