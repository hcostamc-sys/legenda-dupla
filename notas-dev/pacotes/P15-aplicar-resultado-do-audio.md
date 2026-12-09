# P15 — Áudio: aplicar o resultado da bancada (trocar a nota e ajustar a correção, ou remover)
Status: concluído (régua 4 da nota, mixagem sem onda, tratamento só com nota ≤ 5; APK 0.30; números em notas-dev/bancada-audio.md)
Modelo sugerido: Opus
Depende de: P14 (relatório aprovado ou reprovado pelo Heric)

## Decisão do Heric (07/12/2026, depois de ouvir as amostras do P14)
Caminho A, "Manter e ajustar": a nota vira só aviso de áudio ruim, com o eco pesando mais; o tratamento só é oferecido
quando a nota é baixa. Todo ajuste é medido de novo na bancada (`tests/bancada_audio/`, inclusive o conjunto extra, fora
da amostra) antes de ir para o app; números em `notas-dev/bancada-audio.md`.
Achado dele ao ouvir: nos pares 5 e 8 (chiado 5 dB abaixo; eco médio + chiado) o volume fica "em onda", subindo e
descendo de forma estranha. Provável causa (hipótese, conferir): o `MixadorVoz` abaixa o fundo (que ali é o chiado)
durante a fala e solta nas pausas, e o chiado constante "bombeia". Corrigir isso no P15 e conferir ouvindo os mesmos pares.

## Objetivo
Levar ao app o que a bancada decidir. Este pacote só começa depois do relatório do P14; o caminho é escolhido pelo resultado e pela resposta do Heric.

## Itens do log
- 1 (ver P14).

## Onde mexer (do MAPA)
- `voz/AnaliseAudio.java` — `analisar`, `LIMITES`, `PESOS`, `TETO`; `ServicoVoz.java` — `analisarVideo`, `VERSAO_ANALISE`; `js/voz.js` — `VERSAO_ANALISE`, `descreverAnalise`, `textoNotaJanela`, `rotuloNota`, `decidirAprimorar`, `textoSubnotas`/`textoDiagnosticoAnalise` (diagnóstico provisório: sai aqui em qualquer caminho); `android/app/src/main/assets/` (modelo DNSMOS, se for o caminho A).
- Caminho de remoção: `index.html` (`#grupo-voz`, `#voz-video`, `#voz-modelo`, `#cartao-audio`, `#audio-aprimorar`), `js/voz.js`, `js/app.js` (`criarVoz`, `ctx.podeAnalisar`, chamadas em `perguntarIdioma` e `tique`), `ServicoVoz.java`, `MainActivity` (ações de voz), ajustes `vozMargem`/`vozLimpeza`/`vozAuto` em `AJUSTES_PADRAO`/`OPCOES`, `files/voz/` no celular (apagar o modelo de 316 MB na primeira abertura).

## O que fazer (o caminho fica escolhido no fim do P14)
- A) Nota nova: trocar o cálculo da nota pelo DNSMOS (SIG/OVRL, com a regra que o P14 aprovou), subir `VERSAO_ANALISE` nos dois lados (notas antigas são refeitas), tirar o diagnóstico provisório.
- B) Correção: aplicar só os ajustes que a bancada mostrou que melhoram (ex.: margem, limpeza, ordem das etapas), com os números do relatório no comentário.
- C) Remoção: tirar a nota e/ou o tratamento por inteiro, inclusive o modelo baixado, e os ajustes salvos (migração: chaves `voz*` descartadas por `misturarAjustes`).
- Este pacote provavelmente vai precisar de parte A/B (APK e página) quando o caminho estiver escolhido: dividir na hora, cada parte deixando o app funcionando.

## Critérios de aceitação
- [ ] Definidos no fim do P14 (números do relatório). Mínimo: o vídeo-documentário que deu 5/10 e o com trilha e floresta ficam ≥ 8; um vídeo com música alta por cima da voz fica ≤ 5.

## Não mexer / regressões a vigiar
- `CACHE` em `sw.js`; `versionCode`/`versionName`/`VERSAO_APK`.
- `ld.ajustes`: valores `voz*` antigos.

## Testes
- Automático: `node --test` (`tests/voz.test.mjs`), `sh tests/voz_java/rodar.sh`, script da bancada.
- Manual: abrir 3 vídeos (documentário com trilha, entrevista, vídeo com música alta) → nota coerente; Aprimorar o áudio → som melhor que o original.

## Ao terminar
Regra 9 do CLAUDE.md.
