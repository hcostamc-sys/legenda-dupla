#!/bin/sh
# P15: guarda a voz limpa e o fundo separados de cada caso (FLAC) num .tar, para medir outra mixagem fora do Actions
# (Bancada misturar) sem rodar de novo o modelo grande. Uso: sh estemas.sh TRATADO SAIDA.tar
set -e
T=$1; mkdir -p "$T/flac/limpa" "$T/flac/fundo"
for d in limpa fundo; do
  for f in "$T/$d"/*.wav; do
    ffmpeg -v error -y -i "$f" -c:a flac "$T/flac/$d/$(basename "$f" .wav).flac"
  done
done
tar -cf "$2" -C "$T/flac" limpa fundo
ls -l "$2"
