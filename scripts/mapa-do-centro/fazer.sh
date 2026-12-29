#!/bin/sh
# Monta a maquete, filma as duas vistas e deixa em prontos/ os arquivos do site. Pode parar e rodar de novo: os quadros prontos ficam.
# Uso: BLENDER=/caminho/do/blender.exe sh fazer.sh
set -e
B="${BLENDER:-blender}"; P=$(cygpath -m "$(pwd)" 2>/dev/null || pwd); mkdir -p prontos
[ -f cidade.blend ] || "$B" -b --python-exit-code 3 -P montar.py -- "$P"
filma() { "$B" -b "$P/cidade.blend" --python-exit-code 3 -P filmar.py -- "$1" "$2" 16 "$P/quadros-$1" 0 600 1 "$P"; }
filma larga 2560
filma alta 1080

# Cada quadro do site = a imagem caprichada da cidade vazia + (o quadro - a cidade vazia no mesmo capricho do quadro). Onde quase
# nada mudou, vale só a imagem caprichada: por isso o fundo não treme e o arquivo fica pequeno.
# Em cima de quem anda vale o quadro puro: sem isso, a diferença do chão aparece como pontinhos no teto dos ônibus.
# A cor vai marcada como bt709: sem isso o navegador lê o filme num tom diferente do da imagem.
COR="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -movflags +faststart -an"
SOMA="[0]format=gbrp,split=3[a][a2][a3];[1]format=gbrp,split[b][b2];[2]format=gbrp,split[c][c2];[a][b][c]mix=inputs=3:weights='1 -1 1':scale=1:duration=first[s];[a2][b2]blend=all_mode=difference:shortest=1,format=gray,split[d1][d2];[d1]lutyuv=y='min(val*12,255)',gblur=sigma=4,lutyuv=y='clip((val-16)*7,0,255)',format=gbrp[m];[d2]lutyuv=y='if(gt(val,9),255,0)',gblur=sigma=3,lutyuv=y='clip((val-40)*4,0,255)',gblur=sigma=1,format=gbrp[f];[s][a3][f]maskedmerge[s2];[c2][s2][m]maskedmerge"
junta() {   # pasta, tamanho, quantos quadros, saída e o que vier depois vai para o ffmpeg
  D="$1"; T="$2"; N="$3"; S="$4"; shift 4
  ffmpeg -v error -y -framerate 60 -i "$D/q%04d.png" -loop 1 -framerate 60 -i "$D/placa.png" -loop 1 -framerate 60 -i "$D/placa-boa.png" \
    -frames:v "$N" -filter_complex "$SOMA,scale=$T:flags=lanczos$FIM[v]" -map "[v]" "$@" "$S"
}
FIM=":out_color_matrix=bt709:out_range=tv,format=yuv420p"
junta quadros-larga 2560:1536 600 prontos/mapa-fina.mp4 -c:v libsvtav1 -preset 6 -crf 42 -g 600 -svtav1-params tune=0 $COR
junta quadros-larga 1920:1152 600 prontos/mapa.mp4 -c:v libx264 -preset slow -crf 23 -g 600 -bf 3 -x264-params aq-mode=3 $COR
junta quadros-alta 1080:-2 600 prontos/mapa-celular.mp4 -c:v libx264 -preset slow -crf 24 -g 600 -bf 3 -x264-params aq-mode=3 $COR
# as imagens paradas são o primeiro quadro, já somado: o filme entra por cima sem salto
FIM=""
junta quadros-larga 2560:1536 1 prontos/mapa.webp -c:v libwebp -quality 82
junta quadros-larga 1440:-1 1 prontos/mapa-media.webp -c:v libwebp -quality 82
junta quadros-alta 1080:-1 1 prontos/mapa-celular.webp -c:v libwebp -quality 80

# o recorte dos telhados contra o vinho: opaco onde a página pinta de vinho, com a borda macia e a cidade comida em 1 ponto
recorta() {   # vista, largura, altura e saída
  "$B" -b "$P/cidade.blend" --python-exit-code 3 -P telhados.py -- "$1" "$P/telhados-$1.pgm"
  ffmpeg -v error -y -f lavfi -i "color=0x7A1620:s=$2x$3" -i "telhados-$1.pgm" -filter_complex "[0]format=gbrap[v];[1]format=gray,pad=$2:$3:0:0:white,negate,gblur=sigma=1.3,lutyuv=y='clip((val-46)*2.4,0,255)'[a];[v][a]alphamerge" -frames:v 1 -c:v libwebp -lossless 1 "$4"
}
recorta larga 2560 1536 prontos/mapa-telhados.webp
recorta alta 1080 1230 prontos/mapa-telhados-celular.webp
ls -la prontos
