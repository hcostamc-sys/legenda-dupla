#!/bin/sh
# Bancada do áudio (P14), do começo ao fim. Uso, na raiz do projeto:
#   sh tests/bancada_audio/rodar.sh PASTA ONNXRUNTIME.jar [HTDEMUCS.onnx] [extra]
# extra: só as vozes e o ruído de fora da amostra (validação), em PASTA/saida e PASTA/tratado do mesmo jeito.
# Com SO_AMOSTRAS="caso1 caso2" (nomes sem .wav): só trata esses casos e grava os pares em PASTA/amostras.
# Sem o modelo grande (HT-Demucs, 316 MB, só no Actions) mede só a nota do app e o DNSMOS.
# Resultado: PASTA/saida/resultado.md e resultado.json; com o modelo, também PASTA/tratado/ e PASTA/amostras/.
set -e
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
B="$RAIZ/tests/bancada_audio"
P=$1; JAR=$2; HT=$3; EXTRA=$4
DFN3="$RAIZ/android/app/src/main/assets/dfn3"
mkdir -p "$P"
P=$(cd "$P" && pwd)
sh "$B/baixar.sh" "$P/material"
python3 -I "$B/gerar.py" "$P/material" "$P/saida" $EXTRA
sh "$B/compilar.sh" "$JAR" "$P/classes"
J="java -Xmx6g -Dfile.encoding=UTF-8 -cp $P/classes:$JAR Bancada"
if [ -n "$SO_AMOSTRAS" ]; then
  $J tratar "$HT" "$DFN3" 12 "$P/tratado" $(for c in $SO_AMOSTRAS; do echo "$P/saida/casos/$c.wav"; done)
  sh "$B/amostras.sh" "$P/saida/casos" "$P/tratado/mix" "$P/amostras" $SO_AMOSTRAS
  exit 0
fi
CASOS=$(ls "$P"/saida/casos/*.wav)
$J nota "$DFN3" "$P/saida/nota_original.csv" $CASOS
python3 -I "$B/dnsmos.py" "$P/material/sig_bak_ovr.onnx" "$P/saida/dnsmos_original.csv" $CASOS
if [ -n "$HT" ]; then
  $J tratar "$HT" "$DFN3" 12 "$P/tratado" $CASOS
  sh "$B/estemas.sh" "$P/tratado" "$P/tratado/estemas$EXTRA.tar"
  python3 -I "$B/dnsmos.py" "$P/material/sig_bak_ovr.onnx" "$P/tratado/dnsmos_tratado.csv" "$P"/tratado/mix/*.wav
  $J nota "$DFN3" "$P/tratado/nota_tratado.csv" "$P"/tratado/mix/*.wav
  python3 -I "$B/avaliar.py" "$P/saida" "$P/tratado"
  sh "$B/amostras.sh" "$P/saida/casos" "$P/tratado/mix" "$P/amostras"
else
  python3 -I "$B/avaliar.py" "$P/saida"
fi
