#!/bin/bash
# usage: render_layers.sh OUTDIR PCT SAMPLES  - one Blender process per parallax layer (keeps RAM low on the shared box)
cd "$(dirname "$0")/../.."
B=/workspace/tools/blender/blender-4.2.3-linux-x64/blender
for L in L0 L1 L2 L3; do
  $B -b -P tools/blender/render_menu_layers.py -- "$1" "$2" "$3" $L > "$1/log-$L.txt" 2>&1 || echo "FAIL $L"
  grep -E "RENDERED|Traceback|Error" "$1/log-$L.txt" | tail -3
done
echo ALLDONE
