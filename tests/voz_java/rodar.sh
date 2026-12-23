#!/bin/sh
# Testes do núcleo Java da "voz mais clara" (separação em trechos, mixagem e limpeza da voz), sem Android.
# Uso, na raiz do projeto: sh tests/voz_java/rodar.sh
set -e
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
PASTA="$RAIZ/android/app/src/main/java/io/github/hcostamcsys/legendadupla/voz"
SAIDA=$(mktemp -d)
javac -encoding UTF-8 -d "$SAIDA" \
  "$PASTA/ModeloSeparacao.java" "$PASTA/SeparadorVoz.java" "$PASTA/MixadorVoz.java" "$PASTA/Reamostrador.java" \
  "$PASTA/Fft.java" "$PASTA/ModeloLimpeza.java" "$PASTA/LimpadorVoz.java" "$PASTA/Dereverberador.java" "$PASTA/LimpezaVoz.java" "$PASTA/AnaliseAudio.java" \
  "$RAIZ/tests/voz_java/TesteVoz.java"
java -cp "$SAIDA" TesteVoz
rm -rf "$SAIDA"
# P17: partes puras dos comentários do vídeo
SAIDA=$(mktemp -d)
javac -encoding UTF-8 -d "$SAIDA" "$PASTA/ComentariosTexto.java" "$PASTA/ComentariosOrdem.java" "$PASTA/ComentariosConta.java" "$RAIZ/tests/voz_java/TesteComentarios.java"
java -cp "$SAIDA" TesteComentarios "$RAIZ/tests/voz_java"
rm -rf "$SAIDA"
# P30: canal do vídeo e inscrição (usa o leitor de JSON e os exemplos do teste dos comentários)
SAIDA=$(mktemp -d)
javac -encoding UTF-8 -d "$SAIDA" "$PASTA/ComentariosTexto.java" "$PASTA/ComentariosOrdem.java" "$PASTA/ComentariosConta.java" "$PASTA/CanalTexto.java" \
  "$RAIZ/tests/voz_java/TesteComentarios.java" "$RAIZ/tests/voz_java/TesteCanal.java"
java -cp "$SAIDA" TesteCanal "$RAIZ/tests/voz_java"
rm -rf "$SAIDA"
