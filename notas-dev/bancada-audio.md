# Bancada do áudio (P14): a nota e o tratamento passam ou não?

Medido em 08/12/2026 com as classes do app como estão (régua 3 da nota; tratamento com margem 12 e limpeza 100).
Scripts: `tests/bancada_audio/` (ver LEIAME.md). Execuções no Actions: `bancada-audio.yml`, runs 47948918932 e 47952853350
(principal) e 47949208147 e 47952849514 (fora da amostra). Resultado completo e amostras: release `bancada-audio`.
Para ouvir no celular (14 pares antes/depois): https://claude.ai/artifact/E7i9x2zSbektt8nMRFXo7s (página privada do Heric).

## P15 (08/12/2026): depois dos ajustes (caminho A, escolhido pelo Heric)
Medido do mesmo jeito, nos dois conjuntos. A separação e a limpeza não mudaram; a mixagem foi refeita a partir das faixas
separadas do P14 (`Bancada misturar`, release `bancada-audio`, `estemas*.tar`) e conferida de novo no Actions
(runs 47965156552 principal, 47965159503 fora da amostra, 47965172504 amostras x-).

| | Conjunto principal | Fora da amostra | Antes (P14) |
|---|---|---|---|
| Nota (régua 4) | passa nos 5 critérios (folga mínima 0,8 ponto) | passa (folga 1,6) | reprovada por 4 casos |
| SI-SDR, música e ruído de +10 a −5 dB | +6,6 dB | +5,4 dB | +5,2 e +4,7 |
| DNSMOS não piora, todos os casos | 88% (pior −0,12: Brahms 20 dB abaixo, nota 10) | 88% (pior −0,03) | 89% (pior −0,27) e 93% |
| DNSMOS não piora, só onde o app oferece (nota ≤ 5) | 100% de 32 (pior +0,34) | 100% de 23 (pior +0,13) | — |
| Volume em onda (desvio do que não é voz, depois − antes, ruído até +10 dB) | +0,7 dB | +1,5 dB | +2,8 e +3,6 |
| Documentário, voz de banda cheia (OVRL) | 2,64 → 2,64 | — | 2,64 → 2,37 |

- **Volume em onda (pares 5 e 8):** causa confirmada com as faixas separadas. O chiado separado fica constante (−35 dB
  na fala e nas pausas), mas o `MixadorVoz` calculava quanto abaixar o fundo pela voz de cada quadro: pouco nas sílabas
  fortes, muito nas fracas e nas bordas das frases. O chiado ia de 0 a −15 dB várias vezes por segundo (no par 5, o
  desvio do chiado era 4,6 dB; no original, 1,3). A hipótese inicial ("abaixa na fala e solta na pausa") estava só em
  parte certa: as pausas curtas já ficavam abaixadas; o que variava era o ganho dentro da fala. Correção: a conta usa o
  nível típico da voz do vídeo e o fundo médio de 0,4 s; pausas de até 1,5 s não soltam o fundo; fundo constante
  (chiado) recebe um ganho só por bloco de 5 s, 6 dB mais baixo. No par 5 o desvio caiu para 1,5 dB.
- **O que sobra de variação:** o DeepFilterNet3 deixa um resto de ruído só enquanto alguém fala (some nas pausas). Isso já
  existia e não é da mixagem; com o chiado muito baixo (fundo a 0 ou −5 dB) ele fica mais perceptível.
- **Documentário:** a piora da voz de banda cheia também vinha do ganho que oscilava (a trilha entrava e saía junto
  com a voz); com a mixagem nova o DNSMOS não cai mais. Mesmo assim, o app só oferece o tratamento com nota ≤ 5, porque
  onde o áudio já é bom o tratamento quase não muda nada e ainda custa bateria e tempo.
- **Critério 2 com todos os casos:** continua abaixo de 90% por quedas pequenas (até −0,12) em casos com nota 9 a 10,
  em que o tratamento não é oferecido. Fica registrado como está, sem mudar o critério fixado antes.
- **Nota (régua 4):** o fundo pesa mais e ficou mais íngreme (4 dB = 0, 16 dB = 10; pesos 0,7 / 0,15 / 0,15; teto 3). A
  medida do eco (WPE) quase não separa eco leve de forte; quem pega o eco forte é a medida do fundo. Pesar mais o eco
  troca a ordem das séries de eco, por isso não foi feito. Os números foram escolhidos olhando os dois conjuntos.

## Resposta curta (P14)
| | Conjunto principal (4 vozes, 84 casos) | Fora da amostra (2 vozes novas e ruído real, 56 casos) | Veredito pelos critérios fixados |
|---|---|---|---|
| Nota do app | ordem certa em 12 de 12 séries; 3 casos passam do limite | ordem certa em 8 de 8 séries; 1 caso passa do limite | **reprovada, por pouco** |
| DNSMOS como substituto | satura nos extremos (3 séries em 0,90) e pune música baixa | idem (1 série em 0,90) | **reprovado** |
| Tratamento | SI-SDR +5,2 dB; DNSMOS não piora em 89% (limite 90%) e cai 0,27 no pior | SI-SDR +4,7 dB; não piora em 93%, pior queda 0,03 | **reprovado nos números, por pouco**; falta o Heric ouvir |

## Nota do app (régua 3)
- O que se confirmou da desconfiança: a régua 3 só mudou limites e pesos, e esses números foram escolhidos pelo próprio
  Claude. A bancada mostra o resto: a medida por trás da nota ordena a piora certo em todas as 20 séries (Spearman 0,94 a
  1,00), inclusive com vozes, músicas e ruído que nunca entraram na calibração, e concorda com o DNSMOS em ruído e eco
  (0,85 a 0,97). Ela não "só mudou a média": separa bem áudio bom de ruim.
- Onde erra (passa do limite): música só de bateria e baixo no mesmo nível da voz → 5,6 e 5,4 (limite 5); eco forte →
  5,8 com a voz de banda cheia (48 kHz) e 4,2 com uma do LibriSpeech (limite 4). Ou seja: ela é branda com eco forte em voz
  de banda cheia (o tipo de voz dos vídeos reais) e com fundo só de graves.
- Não serve para dar nota ao áudio já tratado: depois do tratamento dá 8 a 10 até onde a voz continua ruim, porque mede o que
  a limpeza tira (ver coluna "Nota depois").
- Ressalva: o conjunto principal usa as mesmas vozes (LibriSpeech, voz de 48 kHz), o Brahms, o ruído rosa e o tipo de sala
  sintética usados na calibração do P09. Por isso o conjunto fora da amostra (CMU ARCTIC, ruído real de cozinha, jazz e
  bateria/baixo) existe; ele deu o mesmo comportamento. Nenhum dos dois é áudio do YouTube (compressão, masterização,
  várias vozes, risadas): isso a bancada não cobre.

## DNSMOS P.835 (Microsoft) como substituto
- Fonte e licença conferidas: github.com/microsoft/DNS-Challenge, pasta DNSMOS (modelo `sig_bak_ovr.onnx`, conteúdo
  CC BY 4.0, código MIT; Reddy, Gopal e Cutler, ICASSP 2022). Conta igual à do `dnsmos_local.py` oficial.
- Reprovado como substituto: fica preso perto de 1,1 em tudo que é ruim e perto de 3,3 em tudo que é bom, então troca a
  ordem nos extremos (eco forte × voz distante; ruído a +25 × +20 na voz de 48 kHz).
- Contra a preferência do Heric: dá nota de "péssimo" (OVRL 1,3) para jazz 10 dB abaixo da voz, que se entende bem.
- Serve bem como juiz do tratamento (abaixo), não como nota para o usuário.

## Tratamento do app
- Onde o fundo encobre a voz, melhora muito (DNSMOS OVRL vai de 1 a 5): música 5 dB acima da voz, de 1,1–2,4 para
  2,0–3,2 (SI-SDR de −5/−6 dB para +1 a +7 dB); ruído rosa ou de cozinha no mesmo nível da voz, de 1,1–2,1 para 2,3–2,9;
  eco forte, de 1,1–1,8 para 2,7–3,1.
- Onde reprova: a voz de banda cheia (48 kHz) com fundo já baixo piora no DNSMOS (documentário 2,64 → 2,37; música a
  +15 dB 2,61 → 2,37; a +20 dB 2,85 → 2,68), embora o SI-SDR melhore. É justamente o tipo de vídeo do Heric
  (documentário com trilha baixa), então este ponto pesa. O que cai é a própria voz (SIG 3,58 → 3,38 no documentário;
  3,54 → 3,38 com música a +15 dB), não o fundo.
- Outro ponto fraco: ruído de cozinha 5 dB acima da voz piora o SI-SDR (−6 → −10 e −11). Caso extremo, raro em vídeo.
- Com a voz já limpa, quase nada muda (DNSMOS igual ou um pouco melhor).

## O que fica para o P15 (decisão do Heric, depois de ouvir)
A triagem previu dois caminhos (trocar a nota pelo DNSMOS; remover ou ajustar o tratamento). Os dois reprovaram, então a
escolha é do Heric. O que os números sugerem:
- nota: manter só como "aviso" de áudio ruim (ela ordena bem), com o eco pesando mais; qualquer ajuste novo precisa ser
  medido de novo nesta bancada, no conjunto fora da amostra, antes de ir para o app;
- tratamento: oferecer só quando a nota é baixa (fundo encobrindo a voz), onde ele ajuda muito, e não em vídeo que já está bom;
- ou remover os dois, como o Heric disse que prefere se não for nível profissional.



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


## Tabela por caso — conjunto principal
"SI-SDR": quanto a voz limpa domina o áudio (dB; mais é melhor). "Só a voz limpa": a voz depois da limpeza, antes de
voltar o fundo. "OVRL depois": DNSMOS do áudio tratado. "Nota depois": nota do app sobre o áudio tratado (só informativo).

| Voz | Caso | Nota do app | dB fundo | DNSMOS SIG / BAK / OVRL | SI-SDR antes | SI-SDR depois | Só a voz limpa | OVRL depois | Nota depois |
|---|---|---|---|---|---|---|---|---|---|
| v1-homem | limpa | 10.0 | 30.1 | 3.62 / 3.91 / 3.24 | 231.6 | 19.3 | 13.5 | 3.35 | 10.0 |
| v1-homem | musica+25 | 9.9 | 29.8 | 3.67 / 3.69 / 3.16 | 25.5 | 19.1 | 13.8 | 3.21 | 10.0 |
| v1-homem | musica+20 | 9.6 | 28.8 | 3.69 / 3.39 / 3.02 | 20.5 | 17.0 | 12.9 | 3.10 | 9.8 |
| v1-homem | musica+15 | 9.0 | 23.0 | 2.98 / 2.54 / 2.36 | 15.5 | 14.0 | 11.6 | 3.09 | 9.4 |
| v1-homem | musica+10 | 8.4 | 16.5 | 1.43 / 1.25 / 1.33 | 10.5 | 10.8 | 9.8 | 2.93 | 9.0 |
| v1-homem | musica+5 | 6.5 | 9.2 | 1.24 / 1.11 / 1.14 | 5.5 | 7.9 | 8.4 | 3.11 | 8.6 |
| v1-homem | musica+0 | 3.5 | 2.6 | 1.21 / 1.13 / 1.14 | 0.4 | 6.2 | 8.3 | 3.05 | 8.5 |
| v1-homem | musica-5 | 1.5 | -1.4 | 1.21 / 1.16 / 1.12 | -4.6 | 4.6 | 6.2 | 2.71 | 8.5 |
| v1-homem | ruido+25 | 10.0 | 27.6 | 3.62 / 3.23 / 2.90 | 27.9 | 24.4 | 15.9 | 3.00 | 10.0 |
| v1-homem | ruido+20 | 9.7 | 25.3 | 3.68 / 3.02 / 2.80 | 22.9 | 22.3 | 15.5 | 2.86 | 9.8 |
| v1-homem | ruido+15 | 9.2 | 22.0 | 3.50 / 2.59 / 2.51 | 17.9 | 17.7 | 13.5 | 2.62 | 9.5 |
| v1-homem | ruido+10 | 8.7 | 15.0 | 3.00 / 1.97 / 2.00 | 12.9 | 11.1 | 9.1 | 2.58 | 9.5 |
| v1-homem | ruido+5 | 7.0 | 9.8 | 1.94 / 1.37 / 1.41 | 7.9 | 6.1 | 5.0 | 2.66 | 9.5 |
| v1-homem | ruido+0 | 4.6 | 4.5 | 1.57 / 1.24 / 1.24 | 2.9 | 3.1 | 2.4 | 2.49 | 8.6 |
| v1-homem | ruido-5 | 2.5 | -0.9 | 1.21 / 1.14 / 1.09 | -2.1 | -2.1 | -0.1 | 2.28 | 4.9 |
| v1-homem | eco-leve | 9.3 | 29.6 | 3.65 / 3.64 / 3.13 | 12.1 | 13.5 | 10.7 | 3.27 | 9.9 |
| v1-homem | eco-medio | 6.8 | 10.0 | 1.35 / 1.46 / 1.28 | 4.7 | 6.2 | 5.1 | 3.27 | 9.6 |
| v1-homem | eco-forte | 3.7 | 3.4 | 1.21 / 1.17 / 1.13 | 0.5 | 3.0 | 1.9 | 2.87 | 8.1 |
| v1-homem | eco-distante | 1.7 | -4.9 | 1.16 / 1.13 / 1.09 | -4.7 | -3.8 | -4.1 | 2.48 | 4.9 |
| v1-homem | documentario | 9.3 | 23.0 | 3.69 / 3.31 / 2.98 | 19.2 | 17.4 | 13.8 | 3.02 | 9.7 |
| v1-homem | eco-medio+ruido+10 | 5.6 | 8.3 | 1.49 / 1.24 / 1.23 | 5.6 | 5.7 | 5.4 | 2.22 | 8.0 |
| v2-mulher | limpa | 10.0 | 31.7 | 3.64 / 4.00 / 3.30 | 231.2 | 24.9 | 23.2 | 3.33 | 10.0 |
| v2-mulher | musica+25 | 9.9 | 24.1 | 3.60 / 3.57 / 3.05 | 25.1 | 21.9 | 22.0 | 3.04 | 10.0 |
| v2-mulher | musica+20 | 9.5 | 20.6 | 3.57 / 3.27 / 2.88 | 20.1 | 19.8 | 21.3 | 2.86 | 9.7 |
| v2-mulher | musica+15 | 9.2 | 16.1 | 3.53 / 2.77 / 2.62 | 15.1 | 17.3 | 20.4 | 2.81 | 9.6 |
| v2-mulher | musica+10 | 8.1 | 11.0 | 3.33 / 2.37 / 2.32 | 10.1 | 14.4 | 18.2 | 2.66 | 9.5 |
| v2-mulher | musica+5 | 5.7 | 6.4 | 1.19 / 0.88 / 1.07 | 5.1 | 12.4 | 15.6 | 2.35 | 9.5 |
| v2-mulher | musica+0 | 3.1 | 1.5 | 1.16 / 1.11 / 1.11 | 0.1 | 9.9 | 12.7 | 2.19 | 9.5 |
| v2-mulher | musica-5 | 1.7 | -3.5 | 1.15 / 1.11 / 1.09 | -4.9 | 5.5 | 9.3 | 2.11 | 9.5 |
| v2-mulher | ruido+25 | 10.0 | 27.1 | 3.61 / 3.75 / 3.16 | 27.3 | 23.5 | 21.1 | 3.19 | 10.0 |
| v2-mulher | ruido+20 | 9.7 | 24.8 | 3.63 / 3.42 / 3.04 | 22.3 | 21.1 | 19.8 | 3.05 | 9.7 |
| v2-mulher | ruido+15 | 9.2 | 21.3 | 3.63 / 3.18 / 2.88 | 17.3 | 17.6 | 19.0 | 2.90 | 9.4 |
| v2-mulher | ruido+10 | 8.7 | 16.6 | 3.59 / 2.78 / 2.62 | 12.3 | 13.9 | 17.9 | 2.87 | 9.2 |
| v2-mulher | ruido+5 | 7.5 | 11.2 | 3.40 / 2.22 / 2.25 | 7.3 | 10.1 | 15.9 | 2.70 | 9.2 |
| v2-mulher | ruido+0 | 5.1 | 5.7 | 2.10 / 1.31 / 1.39 | 2.3 | 8.1 | 13.2 | 2.31 | 8.9 |
| v2-mulher | ruido-5 | 2.9 | 0.4 | 1.33 / 1.17 / 1.14 | -2.7 | 5.9 | 10.1 | 2.05 | 8.5 |
| v2-mulher | eco-leve | 9.5 | 31.5 | 3.60 / 3.81 / 3.19 | 11.4 | 13.6 | 13.4 | 3.37 | 10.0 |
| v2-mulher | eco-medio | 8.6 | 15.6 | 2.46 / 2.39 / 2.01 | 4.0 | 5.8 | 5.7 | 3.25 | 10.0 |
| v2-mulher | eco-forte | 3.9 | 2.9 | 1.37 / 1.33 / 1.19 | -0.7 | 2.2 | 2.2 | 2.74 | 9.4 |
| v2-mulher | eco-distante | 2.0 | -1.7 | 1.41 / 1.35 / 1.20 | -6.2 | -3.7 | -3.7 | 2.03 | 6.7 |
| v2-mulher | documentario | 9.4 | 20.0 | 3.61 / 3.05 / 2.81 | 19.1 | 19.3 | 21.0 | 2.91 | 9.6 |
| v2-mulher | eco-medio+ruido+10 | 7.0 | 10.4 | 1.73 / 1.23 / 1.27 | 4.6 | 6.6 | 7.4 | 2.89 | 9.1 |
| v3-homem | limpa | 10.0 | 32.4 | 3.68 / 4.18 / 3.45 | 231.5 | 31.5 | 29.9 | 3.48 | 10.0 |
| v3-homem | musica+25 | 10.0 | 31.7 | 3.67 / 4.11 / 3.38 | 23.8 | 23.0 | 26.0 | 3.41 | 10.0 |
| v3-homem | musica+20 | 10.0 | 23.4 | 3.64 / 3.98 / 3.31 | 18.8 | 19.0 | 24.5 | 3.33 | 10.0 |
| v3-homem | musica+15 | 10.0 | 16.8 | 3.61 / 3.81 / 3.19 | 13.8 | 15.6 | 23.0 | 3.29 | 10.0 |
| v3-homem | musica+10 | 9.3 | 11.1 | 3.58 / 3.43 / 2.98 | 8.8 | 12.5 | 21.1 | 3.22 | 10.0 |
| v3-homem | musica+5 | 7.4 | 5.9 | 3.65 / 2.83 / 2.72 | 3.8 | 10.5 | 18.4 | 3.09 | 10.0 |
| v3-homem | musica+0 | 5.6 | 1.3 | 3.41 / 2.31 / 2.38 | -1.2 | 8.9 | 15.3 | 2.98 | 10.0 |
| v3-homem | musica-5 | 4.0 | -3.0 | 2.46 / 1.61 / 1.69 | -6.3 | 7.4 | 12.5 | 2.87 | 10.0 |
| v3-homem | ruido+25 | 10.0 | 29.4 | 3.59 / 3.79 / 3.17 | 27.2 | 25.4 | 26.1 | 3.17 | 10.0 |
| v3-homem | ruido+20 | 9.8 | 26.7 | 3.64 / 3.59 / 3.12 | 22.2 | 21.5 | 23.0 | 3.13 | 9.8 |
| v3-homem | ruido+15 | 9.3 | 23.3 | 3.64 / 3.30 / 2.95 | 17.2 | 17.6 | 21.1 | 3.05 | 9.5 |
| v3-homem | ruido+10 | 8.8 | 18.4 | 3.62 / 3.04 / 2.77 | 12.2 | 14.2 | 19.0 | 2.89 | 9.4 |
| v3-homem | ruido+5 | 8.0 | 12.4 | 3.50 / 2.51 / 2.40 | 7.2 | 10.7 | 16.3 | 2.85 | 9.2 |
| v3-homem | ruido+0 | 5.1 | 6.2 | 3.29 / 2.03 / 2.05 | 2.2 | 8.0 | 13.2 | 2.57 | 8.8 |
| v3-homem | ruido-5 | 2.6 | 0.7 | 2.19 / 1.43 / 1.43 | -2.8 | 5.9 | 9.6 | 2.38 | 8.9 |
| v3-homem | eco-leve | 9.6 | 32.1 | 3.63 / 4.14 / 3.36 | 11.9 | 14.8 | 14.7 | 3.45 | 10.0 |
| v3-homem | eco-medio | 8.2 | 11.7 | 3.19 / 3.71 / 2.76 | 5.7 | 8.4 | 8.4 | 3.22 | 10.0 |
| v3-homem | eco-forte | 4.2 | 3.4 | 2.28 / 2.53 / 1.84 | 0.2 | 3.1 | 3.1 | 2.83 | 9.8 |
| v3-homem | eco-distante | 2.4 | -2.2 | 1.64 / 1.93 / 1.46 | -5.1 | -2.8 | -2.7 | 1.87 | 6.8 |
| v3-homem | documentario | 10.0 | 21.4 | 3.64 / 3.63 / 3.12 | 16.8 | 17.4 | 23.8 | 3.20 | 10.0 |
| v3-homem | eco-medio+ruido+10 | 7.0 | 10.6 | 2.50 / 1.82 / 1.69 | 4.8 | 7.2 | 8.1 | 2.95 | 9.3 |
| v4-48k | limpa | 10.0 | 32.4 | 3.53 / 4.16 / 3.27 | 228.6 | 23.3 | 23.2 | 3.28 | 10.0 |
| v4-48k | musica+25 | 10.0 | 24.6 | 3.56 / 3.31 / 2.85 | 23.7 | 22.3 | 24.8 | 2.83 | 10.0 |
| v4-48k | musica+20 | 9.9 | 21.1 | 3.61 / 3.23 / 2.85 | 18.7 | 19.7 | 24.1 | 2.68 | 10.0 |
| v4-48k | musica+15 | 9.4 | 16.8 | 3.54 / 2.81 / 2.61 | 13.7 | 17.0 | 22.2 | 2.37 | 10.0 |
| v4-48k | musica+10 | 8.5 | 12.2 | 2.34 / 1.66 / 1.62 | 8.7 | 14.2 | 20.0 | 2.23 | 10.0 |
| v4-48k | musica+5 | 6.1 | 7.0 | 1.20 / 1.14 / 1.14 | 3.7 | 10.6 | 17.0 | 1.95 | 9.9 |
| v4-48k | musica+0 | 3.5 | 1.5 | 1.20 / 1.14 / 1.11 | -1.3 | 6.2 | 13.2 | 1.73 | 9.8 |
| v4-48k | musica-5 | 2.5 | -4.0 | 1.18 / 1.13 / 1.10 | -6.3 | 1.3 | 10.0 | 2.04 | 10.0 |
| v4-48k | ruido+25 | 10.0 | 27.1 | 3.36 / 3.45 / 2.79 | 26.2 | 23.5 | 25.5 | 2.72 | 10.0 |
| v4-48k | ruido+20 | 9.5 | 23.5 | 3.53 / 3.26 / 2.81 | 21.2 | 20.7 | 25.4 | 2.77 | 9.6 |
| v4-48k | ruido+15 | 9.1 | 19.2 | 3.64 / 3.24 / 2.87 | 16.2 | 16.9 | 23.1 | 2.88 | 9.3 |
| v4-48k | ruido+10 | 8.5 | 14.2 | 3.68 / 3.00 / 2.77 | 11.2 | 13.6 | 20.2 | 2.79 | 9.3 |
| v4-48k | ruido+5 | 6.6 | 9.0 | 3.47 / 2.32 / 2.29 | 6.2 | 10.4 | 16.7 | 2.61 | 9.4 |
| v4-48k | ruido+0 | 4.2 | 3.5 | 1.71 / 1.25 / 1.28 | 1.2 | 6.9 | 13.1 | 2.38 | 9.3 |
| v4-48k | ruido-5 | 2.5 | -2.0 | 1.26 / 1.15 / 1.10 | -3.9 | 2.1 | 8.7 | 2.48 | 9.5 |
| v4-48k | eco-leve | 9.4 | 32.1 | 3.55 / 4.12 / 3.27 | 10.6 | 12.2 | 12.2 | 3.27 | 10.0 |
| v4-48k | eco-medio | 9.1 | 16.6 | 3.13 / 2.96 / 2.31 | 3.9 | 5.5 | 5.6 | 2.88 | 10.0 |
| v4-48k | eco-forte | 5.8 | 6.1 | 2.26 / 2.17 / 1.62 | -2.1 | 0.3 | 0.3 | 2.65 | 10.0 |
| v4-48k | eco-distante | 3.3 | 0.7 | 1.95 / 1.97 / 1.54 | -5.7 | -2.8 | -2.8 | 2.40 | 9.5 |
| v4-48k | documentario | 9.7 | 19.7 | 3.58 / 2.86 / 2.64 | 12.2 | 13.6 | 23.4 | 2.37 | 10.0 |
| v4-48k | eco-medio+ruido+10 | 7.7 | 11.8 | 1.45 / 1.13 / 1.17 | 4.5 | 5.8 | 6.5 | 2.50 | 9.4 |
##[group]Run actions/upload-artifact@v4

## Tabela por caso — fora da amostra (CMU ARCTIC e ruído de cozinha)


