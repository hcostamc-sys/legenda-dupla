# HANDOFF
P15 em andamento (caminho A, branch claude/project-thread-hp2t3j).
- Etapa 1 (feita): bancada guarda a voz limpa e o fundo separados (`estemas.sh`, `Bancada misturar`), para medir outra
  mixagem fora do Actions. Rodar `bancada-audio.yml` nesta branch (conjunto principal e extra) e baixar
  `estemas.tar`/`estemasextra.tar` da release `bancada-audio`.
- Achado no par 5 (mp3 da release, comparado com a voz do gabarito): o chiado vai de −31 dB (antes da fala) para −36 a −45
  durante a fala e −47 nas pausas; varia ~5 dB ao longo das palavras (desvio 4,6 dB; o original 1,3 dB).
- Etapa 2 (feita, commit): régua 4 da nota (AnaliseAudio LIMITES/PESOS/TETO, VERSAO_ANALISE 4 nos dois lados),
  diagnóstico provisório removido, tratamento só oferecido com nota ≤ 5 (`oferecerAprimorar`, `pedirAuto`). Falta:
  e2e do P10, CACHE do sw.js, versão do APK (30).
- Próximo: confirmar com as faixas separadas se é o ganho do MixadorVoz, corrigir; nota (eco forte, bateria e baixo);
  tratamento só com nota baixa (js/voz.js).
