#!/bin/sh
# b3-menu: build the menu scene in Blender, then compress (UASTC normals, ETC1S colour/ARM, meshopt geometry).
set -e
B=/workspace/tools/blender/blender-4.2.3-linux-x64/blender
P=/workspace/projects/if-i-could-die
WT=$P/wt-menu
export PATH=/workspace/tools/ktx/KTX-Software-4.4.2-Linux-x86_64/bin:$PATH LD_LIBRARY_PATH=/workspace/tools/ktx/KTX-Software-4.4.2-Linux-x86_64/lib
mkdir -p $P/assets-src/raw
timeout 2400 $B --background --factory-startup --python $WT/tools/blender/build_menu5.py -- $P/assets-src/raw/menu5_raw.glb > /tmp/menu5.log 2>&1 || { tail -30 /tmp/menu5.log; exit 1; }
mv $P/assets-src/raw/menu5-meta.json $WT/models/menu5-meta.json
G="npx --prefix /workspace/tools/gltfx gltf-transform"; Wd=/tmp/m5c; mkdir -p $Wd; cd /workspace/tools/gltfx
$G dedup $P/assets-src/raw/menu5_raw.glb $Wd/a.glb
$G uastc $Wd/a.glb $Wd/e1.glb --slots "normalTexture" --level 2 --zstd 18
$G etc1s $Wd/e1.glb $Wd/e2.glb --slots "{baseColorTexture,occlusionTexture,metallicRoughnessTexture}" --quality 255
$G meshopt $Wd/e2.glb $WT/models/menu5.glb --level high --quantize-position 16 --quantize-normal 10 --quantize-texcoord 14
ls -la $P/assets-src/raw/menu5_raw.glb $WT/models/menu5.glb
echo ALLDONE
