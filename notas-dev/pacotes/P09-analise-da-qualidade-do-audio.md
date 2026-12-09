# P09 — Análise da qualidade do áudio (parte A: app nativo)
Status: concluído
Modelo sugerido: Opus
Depende de: P05

## Objetivo
O app passa a calcular, em poucos segundos, uma nota da qualidade do áudio de um vídeo, pronta para a página pedir (a tela que mostra a nota é o P10).

## Itens do log (texto original do Heric)
- 11a (item 10 do log): "Na função de melhoria de voz, o algoritmo faz uma análise prévia da qualidade do áudio para saber se vai aplicar ou não as funções de melhoria (...)? Se sim, desejo que essa análise seja mostrada ainda na janela de escolha de idiomas, mostrando uma pontuação."
- Decisão do Heric: se a análise não existir, criar.

## Onde mexer (do MAPA)
- `.../ServicoVoz.java` — `pedido`, `responder`, fila (`lacoSeparacao`) — nova ação "analisar"
- `.../voz/ObterAudio.java`, `DecodificadorAudio.java`, `LimpadorVoz.java`/`ModeloDfn3.java`, `Dereverberador.java` (só usar)
- `MainActivity.java` — `aoMensagem` (encaminhar a ação), `VERSAO_APK`
- `js/voz.js` — função para pedir a análise ao app e receber a nota (sem tela ainda)
- `android/app/build.gradle` — versionCode/versionName

## O que fazer
1. Primeira etapa — verificar no código se já existe análise prévia (procurar em `ServicoVoz.java`, `LimpezaVoz.java`, `MixadorVoz.java`, `js/voz.js` decisões do tipo "aplicar ou não" por nível de ruído, SNR, música etc.).
   - Se existe: expor o resultado como nota de 0 a 10 por uma ação "analisar" (reusar o cálculo) e seguir para o passo 3.
   - Se não existe: criar (passo 2).
2. Análise nova: baixar só um trecho do áudio (ex.: 30–60 s a partir de ~20% do vídeo, onde quase sempre há fala), decodificar e medir em poucos segundos, SEM o modelo grande de 316 MB (ele pode nem estar baixado): ruído de fundo (comparar com a saída do DeepFilterNet3, que está no APK), eco (estimativa de reverberação) e nível de fundo sob a voz (medidas de energia/espectro). Combinar numa nota de 0 a 10 (10 = áudio limpo) e devolver também os três componentes. Medir o tempo no celular; meta: nota em menos de ~10 s com internet boa.
3. Mensagem página↔app: `mandarAoApp({acao:'analisar', ...})` → resposta com nota, componentes e erro, sem bloquear a fila de tratamento. Guardar a nota por vídeo para não recalcular.
4. Na página, só a função em `js/voz.js` que pede e recebe a nota (a tela é o P10). Para testar sem tela: mostrar a nota no cartão `#voz-video` ("Qualidade do áudio: 7/10").
5. Subir versionCode, versionName e VERSAO_APK (a página vai conferir `APK` antes de pedir a análise).

## Critérios de aceitação
- [ ] Em Ajustes → Tratamento do áudio → Este vídeo aparece "Qualidade do áudio: N/10" poucos segundos depois de abrir um vídeo.
- [ ] Vídeo de estúdio com voz limpa tem nota alta; vídeo com música alta ou eco tem nota baixa (o Heric confere com 2 vídeos de cada tipo).
- [ ] A análise funciona sem o modelo de 316 MB baixado.
- [ ] Sem internet: erro tratado, sem travar o app.
- [ ] Build do Actions verde; versão incrementada.

## Decisões já tomadas e suposições (não perguntar de novo)
- Heric: criar a análise se não existir; a nota pode demorar alguns segundos.
- Suposição: nota de 0 a 10 a partir de um trecho do áudio, sem o modelo grande.

## Não mexer / regressões a vigiar
- Fila de tratamento e mixagem da voz.
- Download do modelo (corrigido no P05).

## Testes
- Automático: `sh tests/voz_java/rodar.sh` (acrescentar teste da nota com áudio sintético: voz limpa × voz + ruído, se a estrutura permitir); build no Actions.
- Roteiro manual (celular): instalar o APK; abrir 2 vídeos limpos e 2 ruins; anotar a nota e o tempo de cada um.

## Ao terminar
Seguir a regra 9 do CLAUDE.md. Gera APK novo.

## Como ficou (29/11/2026)
- Não havia análise prévia: o tratamento sempre aplicava tudo. Criada em `voz/AnaliseAudio.java`.
- Trecho: 20 s a 20% do vídeo (no máximo a 45 s). O app baixa só o começo do áudio até o fim do trecho (~1 MB num vídeo comum); vídeo já tratado usa o áudio que está no celular.
- Três medidas (passando o trecho pela mesma limpeza do tratamento): fundo sob a voz (o que o DeepFilterNet3 tira enquanto há fala), eco (o que o WPE tira) e ruído de fundo (fala × os 10% de quadros mais baixos). Nota = média ponderada (0,45/0,25/0,30), no máximo 3 pontos acima da pior medida.
- Calibração inicial com sinais de teste (fala sintetizada, 20 s, ~5 s de conta num PC com 2 núcleos): limpa 10; música 15 dB abaixo 5,9; eco 4,1; ruído 5 dB abaixo 3,6; eco + ruído 3,3; música 5 dB acima 0,1. Ajustar `LIMITES` com as notas dos vídeos reais (a linha mostra as três medidas e o tempo gasto).

## Falha 4 do teste da v0.27 e régua nova (29/11/2026)
- Heric: documentário oficial da National Geographic, narração excelente e entrevistas, levou 3/10 na janela de idiomas.
- Investigação: rodei a própria `AnaliseAudio` (com o DeepFilterNet3 de verdade pelo onnxruntime Java) num PC, com fala gravada (LibriSpeech, do repositório de exemplos do librosa) misturada com música de orquestra (Brahms, Tchaikovsky), valsa, música eletrônica, canto de baleia, ruído rosa e salas sintéticas. Achados na régua antiga:
  - trecho só com música ou som da natureza (abertura, montagem): nota 0 a 1, porque a "fala" era achada só pelo nível do que o DeepFilterNet3 deixou (numa música ele deixa −35 a −55 dB, que ainda viravam "fala");
  - o "ruído" comparava a fala com os 10% de quadros mais baixos do vídeo todo, e o "eco" incluía as pausas: trilha e som ambiente entre as falas (normais num documentário) viravam ruído;
  - "no máximo 3 pontos acima da pior medida": uma medida a 0 travava a nota em 3,0 (a nota do Heric foi exatamente 3). Ex.: voz em sala com eco, canto de baleia no fundo.
- Régua 2 (`VERSAO_ANALISE` = 2, APK 28):
  - quadro de fala = saída do DeepFilterNet3 a menos de 20 dB do topo E no máximo 20 dB tirados do quadro (separa bem: fala com música alta perde 3 a 10 dB; música sem voz perde 35 a 55 dB);
  - as três medidas só nos quadros de fala; o "ruído" virou o chão do que o DeepFilterNet3 tirou enquanto há fala (chiado/zumbido constante sob a voz);
  - menos de 8 s de fala no pedaço: analisa os 20 s seguintes (até 60 s); menos de 4 s no fim: sem nota ("quase não há fala no começo do vídeo"), em vez de nota errada;
  - limites fundo −2..22 dB, eco 6..26 dB, ruído 10..32 dB; pesos 0,4/0,2/0,4; no máximo 4 pontos acima da pior.
- Notas com a régua 2 (fala gravada, 20 s, ~5 s de conta num PC com 2 núcleos): limpa 10; trilha 25 dB abaixo 9,6–9,8; 20 dB 8,7–9,2; 15 dB 7,4–7,9; 10 dB 5,9–6,2; 5 dB 4,2–4,3; mesmo nível 2,5; narração com trilha que sobe nas pausas 8,4; abertura de 25 s só com música e depois narração 8,7 (régua antiga: ~1); ruído rosa 25 dB abaixo 9,8, 15 dB 7,5; entrevista em sala com bom microfone 7,5–8,2; voz distante em sala com eco 1,3–4,5; só música/baleia: sem nota.
- Limitação: a fala de teste é de audiolivro (16 kHz); documentários têm voz em banda cheia. Se uma nota ainda parecer errada, a linha em Ajustes → Tratamento do áudio → Este vídeo mostra as três medidas em dB para recalibrar.

## 2º teste (v0.28) e régua 3 (29/11/2026)
- Heric: o mesmo tipo de documentário levou 5/10 "média" (caixa Aprimorar marcada). "Há música no fundo e som de floresta, mas nada disso atrapalha a narração; os volumes se ajustam."
- Conclusão: a régua 2 era severa demais com fundo bem abaixo da voz (as notas-alvo que eu usei davam 6,5 para trilha 10 dB abaixo). Testei também com voz em banda cheia (48 kHz, `clean_freesound_33711.wav` do repositório do DeepFilterNet), trilha que abaixa sob a fala e "floresta" (vento/folhas, pássaro, insetos): régua 2 dava 6,3 a 7,9 nesses casos.
- Régua 3 (`VERSAO_ANALISE` = 3, APK 29): limites fundo −1..13 dB, eco 2..22 dB, ruído 8..32 dB; pesos 0,5/0,25/0,25; teto de 4 pontos sobre a pior entre fundo e eco (o ruído saiu do teto: som ambiente constante já pesa no fundo).
- Notas com a régua 3 (DeepFilterNet3 de verdade): voz banda cheia limpa 10; documentário (trilha −18/−8 nas pausas + floresta −22) 9,3; documentário forte (trilha −14/−6 + floresta −17) 8,8; floresta −15 8,9; trilha −10 8,7; entrevista em sala 8,9; trilha −5 5,8; ruído rosa −5 5,7; trilha no mesmo nível 3,3; voz distante com eco 2,6; só música: sem nota.
- Diagnóstico provisório: a janela de idiomas mostra as três medidas e "Copiar detalhes" (com os dB). Tirar quando a régua estiver confirmada com vídeos reais.
