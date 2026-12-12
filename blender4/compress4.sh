#!/bin/bash
# b3-chars: KTX2 for new in-house + squared fabric textures (2048x2048 so every mip is a multiple of 4), and character GLB compression.
export PATH=/workspace/tools/ktx/KTX-Software-4.4.2-Linux-x86_64/bin:$PATH LD_LIBRARY_PATH=/workspace/tools/ktx/KTX-Software-4.4.2-Linux-x86_64/lib
P=/workspace/projects/if-i-could-die; W=$P/wt-chars; T=$P/assets-src/raw/tex4
cd $T
[ -n "$SKIP_TEX" ] || for f in engraved_steel_*.png poly_wool_herringbone_*.png quatrefoil_jacquard_fabric_*.png rough_linen_*.png; do b="${f%.png}"
 case "$b" in
  *_diffuse) ktx create --format R8G8B8_SRGB --assign-tf srgb --encode basis-lz --qlevel 255 --generate-mipmap "$f" "$W/tex3/$b.ktx2" ;;
  *_nor_gl) ktx create --format R8G8B8_UNORM --assign-tf linear --encode uastc --uastc-quality 2 --zstd 18 --generate-mipmap "$f" "$W/tex3/$b.ktx2" ;;
  *) ktx create --format R8G8B8_UNORM --assign-tf linear --encode basis-lz --qlevel 255 --generate-mipmap "$f" "$W/tex3/$b.ktx2" ;; esac || echo "FAIL $b"
done
cp $T/strands.png $W/tex3/strands.png
I=$P/assets-src/raw/chars4; O=$W/models/chars; X=/tmp/cc4; mkdir -p $O $X
G="npx --prefix /workspace/tools/gltfx gltf-transform"; cd /workspace/tools/gltfx
for f in ${ONLY:-$I/*.glb}; do n=$(basename $f)
  ( $G dedup $f $X/a_$n --materials false >/dev/null 2>&1 && $G uastc $X/a_$n $X/b_$n --slots "normalTexture" --level 2 --zstd 18 >/dev/null 2>&1 && $G etc1s $X/b_$n $X/c_$n --slots "{baseColorTexture,occlusionTexture,metallicRoughnessTexture}" --quality 255 >/dev/null 2>&1 && $G meshopt $X/c_$n $O/$n --level high --quantize-position 16 --quantize-normal 10 >/dev/null 2>&1 && echo "$n $(stat -c %s $f) -> $(stat -c %s $O/$n)" || echo "$n FAIL" )
done
echo ALLDONE
