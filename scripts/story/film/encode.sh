#!/bin/bash
# [film21] Encode the film: encode.sh <frames dir> <soundtrack.wav> <out.mp4> [half]
# With "half", only the even frames exist: they are played at 15 fps and blended up to 30 fps (a quick first cut).
set -e
F="$1"; A="$2"; O="$3"
if [ "$4" = "half" ]; then
  T=$(mktemp -d)
  i=0
  for f in $(ls "$F"/f*.jpg | sort); do n=$(basename "$f" .jpg); n=$((10#${n#f})); if [ $((n % 2)) -eq 0 ]; then ln -s "$f" "$T/$(printf '%05d' $i).jpg"; i=$((i + 1)); fi; done
  ffmpeg -v error -y -framerate 15 -i "$T/%05d.jpg" -i "$A" -vf "minterpolate=fps=30:mi_mode=blend,format=yuv420p" -c:v libx264 -preset slow -crf 17 -profile:v high -movflags +faststart -c:a aac -b:a 256k -t 150 "$O"
  rm -rf "$T"
else
  ffmpeg -v error -y -framerate 30 -i "$F/f%05d.jpg" -i "$A" -vf "format=yuv420p" -c:v libx264 -preset slow -crf 17 -profile:v high -movflags +faststart -c:a aac -b:a 256k -t 150 "$O"
fi
ffprobe -v error -show_entries format=duration -of csv=p=0 "$O"
