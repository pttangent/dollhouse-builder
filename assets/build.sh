#!/bin/sh
# All the things that are not made yet, twenty per Blender, one Blender at a time.
cd "$(dirname "$0")/.."; N=$(python3 -c "import sys;sys.path.insert(0,'assets');import things;print(len(things.T))")
for i in $(seq 1 16); do [ "$(ls .work/meta | wc -l)" -ge "$N" ] && break; nice /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P assets/build.py -- 0 1 2>&1 | grep "##" >> .work/build.log; done; echo finished >> .work/build.log
