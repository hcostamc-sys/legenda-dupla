# Bancada do áudio (P14): a nota e o tratamento passam ou não?

Estado: critérios fixados; medição ainda não feita.

## Critérios de aprovação (fixados em 07/12/2026, antes de qualquer medida; este commit é a prova)
Os números da triagem (pacote P14) continuam iguais. Abaixo só fica escrito como cada um é conferido.

Casos (cada voz passa por todos; "SNR" = nível da fala ativa menos o nível do fundo, em dB):
- limpa;
- música: +25, +20, +15, +10, +5, 0 e −5 dB;
- ruído rosa: +25, +20, +15, +10, +5, 0 e −5 dB;
- eco (sala sintética): leve (RT60 0,4 s, som direto 8 dB acima da reverberação), médio (0,7 s, +2 dB),
  forte (1,0 s, −3 dB), voz distante (1,5 s, −8 dB);
- documentário: trilha que fica 20 dB abaixo da fala e sobe para 8 dB abaixo nas pausas, mais floresta
  (passarinho e vento) 25 dB abaixo;
- eco médio + ruído rosa a +10 dB.
Vozes: 3 leituras do LibriSpeech (16 kHz; 2 homens, 1 mulher) e a voz de 48 kHz do DeepFilterNet.

Série = mesma voz, mesmo tipo de defeito, só a intensidade muda (a limpa entra como o melhor ponto de cada série).
A ordem real de piora de cada série é conhecida (é o gabarito).

### Nota do app (AnaliseAudio, régua 3, como está no app)
Aprovada só se todos passarem:
1. Spearman ≥ 0,9 com a ordem do gabarito em cada série (música, ruído e eco de cada voz);
2. música a +15 dB ou mais e documentário → nota ≥ 8 (em todos os casos);
3. música a 0 dB ou abaixo → nota ≤ 5 (em todos os casos);
4. eco forte e voz distante → nota ≤ 4 (em todos os casos);
5. concordância com o DNSMOS OVRL nos casos de ruído e eco (sem música): Spearman ≥ 0,8 em cada voz.

### DNSMOS P.835 como substituto da nota
Só a ordem é julgada aqui (a régua de 0 a 10 seria montada no P15): Spearman ≥ 0,9 do OVRL com o gabarito em cada
série de ruído e eco; a série de música é registrada à parte, porque o DNSMOS foi treinado para punir qualquer fundo,
e o Heric considera trilha bem abaixo da voz um áudio bom.

### Tratamento do app (separação HT-Demucs FT + WPE + DeepFilterNet3 + mixagem, vozMargem 12, vozLimpeza 100)
Aprovado só se todos passarem:
1. SI-SDR da voz (contra a voz limpa sem eco) melhora em média ≥ 3 dB nos casos de música e ruído de +10 a −5 dB;
2. DNSMOS OVRL do tratado ≥ original em ≥ 90% de todos os casos, e nunca cai mais de 0,2;
3. o Heric, ouvindo os pares antes/depois, acha que melhora.

Consequência combinada na triagem: nota reprovada e DNSMOS aprovado → P15 troca a nota pelo DNSMOS; tratamento
reprovado → P15 remove ou ajusta, conforme a escolha do Heric.
