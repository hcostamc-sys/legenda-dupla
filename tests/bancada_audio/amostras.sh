#!/bin/sh
# Pares antes/depois (10 s, mp3) para ouvir no celular. Uso: sh amostras.sh CASOS MIX SAIDA
set -e
mkdir -p "$3"
n=0
for c in v1-homem_musica+0 v2-mulher_musica+5 v3-homem_musica-5 v1-homem_musica+10 v4-48k_ruido+5 \
         v2-mulher_eco-forte v1-homem_eco-distante v4-48k_eco-medio+ruido+10 v3-homem_documentario \
         e1-arctic-aew_cozinha+0 e2-arctic-axb_musica+5; do
  n=$((n + 1))
  [ -f "$1/$c.wav" ] || continue
  i=$(printf '%02d' $n)
  ffmpeg -v error -y -i "$1/$c.wav" -t 10 -c:a libmp3lame -b:a 160k "$3/$i-$c-antes.mp3"
  ffmpeg -v error -y -i "$2/$c.wav" -t 10 -c:a libmp3lame -b:a 160k "$3/$i-$c-depois.mp3"
done
ls "$3"
