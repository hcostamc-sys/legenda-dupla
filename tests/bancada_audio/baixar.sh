#!/bin/sh
# Baixa o material da bancada do áudio (P14) para a pasta dada (padrão: bancada-material).
# Tudo do GitHub (o ambiente do Claude não alcança Hugging Face, Wikimedia nem OpenSLR). Licenças: ver LEIAME.md.
set -e
D=${1:-bancada-material}
mkdir -p "$D"
L=https://raw.githubusercontent.com/librosa/data/main/audio
for p in 5703-47212-0000 3436-172162-0000 198-209-0000 Kevin_MacLeod_-_Vibe_Ace \
  'Hungarian_Dance_number_5_-_Allegro_in_F_sharp_minor_(string_orchestra)' admiralbob77_-_Choice_-_Drum-bass \
  456440__inspectorj__bird-whistling-robin-single-13; do
  [ -s "$D/$p.hq.ogg" ] || curl -sSfL --retry 3 -o "$D/$p.hq.ogg" "$L/$p.hq.ogg"
done
[ -s "$D/clean_freesound_33711.wav" ] || curl -sSfL --retry 3 -o "$D/clean_freesound_33711.wav" \
  https://raw.githubusercontent.com/Rikorose/DeepFilterNet/main/assets/clean_freesound_33711.wav
# Validação fora da amostra (vozes e ruído que não entraram em nenhuma calibração): CMU ARCTIC e ruído de cozinha
# (Speech Commands), do repositório do pyroomacoustics
R=https://raw.githubusercontent.com/LCAV/pyroomacoustics/master/examples/input_samples
for p in cmu_arctic_us_aew_a0001 cmu_arctic_us_aew_a0002 cmu_arctic_us_aew_a0003 cmu_arctic_us_axb_a0004 \
  cmu_arctic_us_axb_a0005 cmu_arctic_us_axb_a0006 doing_the_dishes; do
  [ -s "$D/$p.wav" ] || curl -sSfL --retry 3 -o "$D/$p.wav" "$R/$p.wav"
done
# DNSMOS P.835 (Microsoft, CC BY 4.0): só o modelo SIG/BAK/OVRL
[ -s "$D/sig_bak_ovr.onnx" ] || curl -sSfL --retry 3 -o "$D/sig_bak_ovr.onnx" \
  https://raw.githubusercontent.com/microsoft/DNS-Challenge/master/DNSMOS/DNSMOS/sig_bak_ovr.onnx
echo "269fbebdb513aa23cddfbb593542ecc540284a91849ac50516870e1ac78f6edd  $D/sig_bak_ovr.onnx" | sha256sum -c -
ls -l "$D"
