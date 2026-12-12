#!/bin/bash
# Slim a ready-made hero GLB to the phone budget: weld + simplify (~260k tris), 2048 textures, KTX2 (ETC1S colour, UASTC normal/ORM), meshopt.
# Usage: slim_hero.sh in.glb out.glb [ratio]
export PATH=/workspace/tools/ktx/KTX-Software-4.4.2-Linux-x86_64/bin:$PATH LD_LIBRARY_PATH=/workspace/tools/ktx/KTX-Software-4.4.2-Linux-x86_64/lib
set -e; IN=$1; OUT=$2; R=$3; [ -z "$R" ] && R=0.25; T=/tmp/c4/hero_tmp; mkdir -p $T
G="npx --prefix /workspace/tools/gltfx gltf-transform"; cd /workspace/tools/gltfx
$G weld "$IN" $T/a.glb
if [ "$R" = "1" ]; then cp $T/a.glb $T/b.glb; else $G simplify $T/a.glb $T/b.glb --ratio $R --error 0.0008; fi
$G resize $T/b.glb $T/c.glb --width 2048 --height 2048
$G uastc $T/c.glb $T/d.glb --slots "{normalTexture,metallicRoughnessTexture}" --level 2 --zstd 18
$G etc1s $T/d.glb $T/e.glb --slots "{baseColorTexture,emissiveTexture}" --quality 255
$G meshopt $T/e.glb "$OUT" --level high
ls -la "$OUT"
