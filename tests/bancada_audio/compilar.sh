#!/bin/sh
# Compila a bancada com as classes da voz do app (sem Android). Uso: sh compilar.sh ONNXRUNTIME.jar SAIDA
# onnxruntime 1.20.0 (mesma versão do app): https://repo1.maven.org/maven2/com/microsoft/onnxruntime/onnxruntime/1.20.0/onnxruntime-1.20.0.jar
set -e
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
P="$RAIZ/android/app/src/main/java/io/github/hcostamcsys/legendadupla/voz"
mkdir -p "$2"
javac -encoding UTF-8 -cp "$1" -d "$2" "$P/ModeloSeparacao.java" "$P/ModeloOnnx.java" "$P/SeparadorVoz.java" \
  "$P/MixadorVoz.java" "$P/Reamostrador.java" "$P/Fft.java" "$P/ModeloLimpeza.java" "$P/ModeloDfn3.java" \
  "$P/LimpadorVoz.java" "$P/Dereverberador.java" "$P/LimpezaVoz.java" "$P/AnaliseAudio.java" "$RAIZ/tests/bancada_audio/Bancada.java"
