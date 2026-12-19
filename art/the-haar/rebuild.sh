#!/bin/bash
# full geometry -> blend -> uv fix -> repack -> export -> bake chain
set -e
cd /tmp/claude-0/s/893759136029/scratchpad/kj
PY="../bpyenv/bin/python -I"
$PY kj_blend.py 2>&1 | grep -E "tris|LO|Error" || true
$PY uv_redo.py 2>&1 | grep -E "round|final|fill|Error" || true
cp out/haar_uv2.blend out/haar.blend
$PY repack.py 2>&1 | grep -E "fill|Error" || true
$PY uv_check_ov.py 2>&1 | tail -n 2 || true
$PY export_lo.py 2>&1 | tail -n 1
$PY bake.py -- 4096 2>&1 | grep -E "done|exit|Error" || true
echo REBUILD-DONE
