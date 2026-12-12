#!/bin/bash
# Build all 12 characters (4 at a time) then compress to build-app models/chars4
B=/workspace/tools/blender/blender-4.2.3-linux-x64/blender; P=/workspace/projects/if-i-could-die; O=$P/assets-src/raw/chars4; mkdir -p $O /tmp/c4
ls_="human_m human_f elf_m elf_f dwarf_m dwarf_f orc_m orc_f tiefling_m tiefling_f dragon_m dragon_f"
echo $ls_ | tr ' ' '\n' | xargs -P 4 -I{} sh -c 'k={}; r=${k%_*}; s=${k#*_}; timeout 1200 '$B' --background --factory-startup --python '$P'/wt-chars/blender4/build_chars4.py -- $r $s '$O'/$k.glb > /tmp/c4/$k.log 2>&1; echo "$k $(grep -h TRIS /tmp/c4/$k.log)"'
echo BUILT
