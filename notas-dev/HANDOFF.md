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
- Etapa 3 (feita, commit): causa confirmada com as faixas do conjunto extra (o fundo separado fica constante; o ganho
  do MixadorVoz seguia a voz palavra por palavra e ia de 0 a −15 dB). `ganhos` novo (voz típica, fundo médio 0,4 s,
  pausa de 1,5 s segura, fundo constante = um ganho por bloco de 5 s com 6 dB a mais). Teste `testeChiadoSemOnda`.
- Próximo: faixas do conjunto principal (run 47959983380) → medir com /tmp scripts (Bancada misturar + dnsmos),
  depois mexer em avaliar.py para a medida da onda, relatório, pares 5 e 8 de novo, APK 30, CACHE, main.
