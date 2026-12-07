# Bancada do áudio (P14)
Mede a nota do áudio e o tratamento do app em misturas com gabarito. Critérios e resultado: `notas-dev/bancada-audio.md`.

- `rodar.sh PASTA ONNXRUNTIME.jar [HTDEMUCS.onnx]`: tudo (sem o modelo grande, só a nota e o DNSMOS). No Actions:
  `.github/workflows/bancada-audio.yml` (manual ou push em `voz-bancada*`), artefato `bancada-audio`.
- `gerar.py`: misturas (44,1 kHz estéreo) e voz limpa de cada uma, semente fixa.
- `Bancada.java`: `AnaliseAudio`, `SeparadorVoz`, `LimpezaVoz` e `MixadorVoz` do app, sem mudança.
- `dnsmos.py`: DNSMOS P.835, mesma conta do `dnsmos_local.py` oficial.
- `avaliar.py`: SI-SDR, Spearman e os critérios; `amostras.sh`: pares antes/depois em mp3.

Material (só o GitHub; nada fica no repositório):
- Vozes: LibriSpeech 5703-47212-0000, 198-209-0000, 3436-172162-0000 (CC BY 4.0, via librosa/data);
  `clean_freesound_33711.wav` do DeepFilterNet (Rikorose/DeepFilterNet, assets).
- Fundos: Kevin MacLeod "Vibe Ace" (CC BY 3.0), Brahms "Hungarian Dance 5" US Army Strings (domínio público),
  Admiral Bob "Choice" drum+bass (CC BY-NC), InspectorJ "Robin" (freesound), via librosa/data; ruído rosa e salas sintéticos.
- DNSMOS P.835: `DNSMOS/DNSMOS/sig_bak_ovr.onnx` de github.com/microsoft/DNS-Challenge (conteúdo CC BY 4.0, código MIT;
  Reddy, Gopal e Cutler, ICASSP 2022). SHA-256 conferido no `baixar.sh`.
