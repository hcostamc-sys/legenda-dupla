# P14 — Áudio: bancada de validação da nota e da correção (sem mexer no app)
Status: testar (relatório entregue; esperando o Heric ouvir as amostras e escolher o caminho do P15)
Modelo sugerido: Opus
Depende de: nada (decisão do Heric em 07/12/2026: validar antes; remover se reprovar)

## Objetivo
Saber de verdade se a nota do áudio e o tratamento do áudio prestam, com áudio de referência e uma régua treinada com notas de ouvintes, antes de mexer de novo no app. Sai um relatório com números e amostras para o Heric ouvir.

## Itens do log (texto original do Heric, 07/12/2026)
- 1: "Desconfiança tanto no sistema de avaliação quanto no sistema de correção da qualidade do áudio medido, fiquei com impressão que vc, na última vez, só fez alterar a média da nota do vídeo de 5 pra 8 (mais ou menos), mas a real é que o áudio deve avaliar corretamente, e a correção também deve ser muito bem acertada (nível editor profissional), se não for assim, prefiro remover esses recursos do app"

## O que se sabe (conferido na triagem de 07/12, commit d606598)
- A desconfiança procede em parte: a régua 3 mudou só `LIMITES`, `PESOS` e a regra do `TETO` em `AnaliseAudio`. A medição em si (fundo, eco e ruído em dB, só nos quadros com fala) é a mesma da régua 2.
- As "notas-alvo" das réguas 2 e 3 foram escolhidas pelo próprio Claude (ver P09), e os limites foram ajustados para bater nelas. Isso é circular: prova que a conta segue a régua escolhida, não que a nota concorda com ouvidos humanos.
- O tratamento (separação HT-Demucs FT + WPE + DeepFilterNet3 + mixagem) nunca foi medido com áudio de referência: só testes de funcionamento.

## Onde mexer
- Nada do app. Scripts novos em `tests/bancada_audio/` (novo) e, se precisar do modelo grande, um job novo em `.github/workflows/voz-ci.yml` (branches `voz-*`, que já roda os modelos de voz de verdade e alcança o Hugging Face; o ambiente do Claude não alcança).
- Classes usadas como estão: `voz/AnaliseAudio.java` (`analisar`), `voz/SeparadorVoz`, `voz/Dereverberador`, `voz/LimpadorVoz`+`ModeloDfn3`, `voz/MixadorVoz` (Java puro, compilam com o `onnxruntime-1.20.0.jar` do Maven Central; ver `tests/voz_java/rodar.sh`).

## O que fazer
1. Material com gabarito (licença livre, só GitHub; Hugging Face, wikimedia e openslr são bloqueados no ambiente):
   - voz limpa: LibriSpeech do `librosa/data` (16 kHz) e `clean_freesound_33711.wav` do repositório do DeepFilterNet (48 kHz);
   - fundos: músicas e sons do `librosa/data`, ruído rosa, salas sintéticas (eco);
   - misturas com a voz a +25, +20, +15, +10, +5, 0 e −5 dB do fundo, trilha que sobe nas pausas, eco leve/forte, voz distante. Guardar voz e fundo separados (gabarito).
2. Régua de referência: DNSMOS P.835 da Microsoft (`DNSMOS/DNSMOS/sig_bak_ovr.onnx` do repositório microsoft/DNS-Challenge; licença CC BY 4.0; ~1,2 MB; 16 kHz; treinado com notas de ouvintes no padrão ITU-T P.835; dá SIG = voz, BAK = fundo, OVRL = geral, de 1 a 5). Rodar em Python (onnxruntime) ou em Java. Atenção: o DNSMOS foi feito para ruído e penaliza música de fundo no BAK; para o critério do Heric (trilha bem abaixo da voz = bom) olhar SIG e OVRL, e registrar o BAK à parte.
3. Nota: comparar, caso a caso, a nota atual (`AnaliseAudio`, régua 3) com o DNSMOS e com a ordem real de piora (gabarito). Medir correlação de ordem (Spearman) e listar os casos em que divergem.
4. Correção: passar cada mistura pelo tratamento do app (com os ajustes padrão `vozMargem` 12, `vozLimpeza` 100) e medir: SI-SDR da voz contra a voz limpa (antes × depois), DNSMOS SIG/OVRL antes × depois, e artefatos (voz cortada, chiado metálico) ouvindo.
5. Relatório em `notas-dev/bancada-audio.md`: tabela por caso, conclusão sim/não para cada critério abaixo, e 6 a 10 pares de amostras (antes/depois, ~10 s, mp3/ogg) publicadas numa release `bancada-audio` ou na pasta do projeto, com link para o Heric ouvir no celular.
6. Commit a cada etapa (regra 8). Não mudar nada do app neste pacote.

## Critérios de aprovação (proposta da triagem, combinada antes de medir para não ajustar depois)
- Nota aprovada se: Spearman ≥ 0,9 com a ordem do gabarito; voz 15 dB ou mais acima da trilha → nota ≥ 8; voz no mesmo nível da trilha → ≤ 5; eco forte ou voz distante → ≤ 4; e concordar com o DNSMOS OVRL na ordem dos casos de ruído e eco.
- Correção aprovada se: SI-SDR melhora em média ≥ 3 dB nas misturas de +10 a −5 dB; DNSMOS OVRL do tratado ≥ original em ≥ 90% dos casos e nunca cai mais de 0,2; e o Heric, ouvindo as amostras, acha que melhora.
- Se a nota atual reprovar e o DNSMOS passar → P15 troca a nota pelo DNSMOS. Se a correção reprovar → P15 remove ou ajusta o tratamento, conforme a escolha do Heric no relatório.

## Testes
- Automático: os próprios scripts da bancada; `sh tests/voz_java/rodar.sh` continua passando.
- Manual: o Heric ouve as amostras pelo link do relatório e responde "aprovo" ou "não aprovo".

## Ao terminar
Status "testar" quer dizer aqui "relatório entregue, esperando o Heric ouvir". Regra 9 do CLAUDE.md, sem APK novo.
