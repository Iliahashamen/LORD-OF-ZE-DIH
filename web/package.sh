#!/bin/bash
# Usage: web/package.sh "<build time>" "change 1" "change 2" ...   Exports and packs build/site for hosting.
set -e
cd "$(dirname "$0")/.."
mkdir -p build/web; rm -rf build/site; mkdir -p build/site
godot --headless --path . --import >/tmp/lozd_import.log 2>&1 || true
godot --headless --path . --export-release Web build/web/index.html >/tmp/lozd_export.log 2>&1
godot --headless --path . --export-pack Battle build/web/battle.pck >/tmp/lozd_export2.log 2>&1
godot --headless --path . --export-pack Later build/web/later.pck >/tmp/lozd_export3.log 2>&1
! grep -E "SCRIPT ERROR|Parse Error" /tmp/lozd_import.log /tmp/lozd_export.log /tmp/lozd_export2.log /tmp/lozd_export3.log
cp build/web/index.js build/site/engine.js; cp build/web/index.wasm build/site/engine.wasm
cp build/web/index.audio.worklet.js build/site/engine.audio.worklet.js
cp build/web/index.audio.position.worklet.js build/site/engine.audio.position.worklet.js
split -b 12M -d -a 1 --additional-suffix=.bin build/web/index.pck build/site/game
split -b 12M -d -a 1 --additional-suffix=.bin build/web/battle.pck build/site/more      # battle pictures, fetched while the menu runs
split -b 12M -d -a 1 --additional-suffix=.bin build/web/later.pck build/site/last      # pictures of the third city, fetched after them
cp web/cover.jpg build/site/cover.jpg
python3 - "$@" <<'P'
import sys,json,os,glob,re
b={"when":sys.argv[1],"log":sys.argv[2:],"parts":sorted(os.path.basename(p) for p in glob.glob("build/site/game*.bin")),"more":sorted(os.path.basename(p) for p in glob.glob("build/site/more*.bin")),"mores":os.path.getsize("build/web/battle.pck"),"last":sorted(os.path.basename(p) for p in glob.glob("build/site/last*.bin")),"pck":os.path.getsize("build/web/index.pck"),"wasm":os.path.getsize("build/web/index.wasm")}
h=open("web/index.html").read()
h=re.sub(r"/\*BUILD\*/.*?/\*END\*/",lambda m:json.dumps(b).replace("<","\\u003c"),h,flags=re.S)
open("build/site/index.html","w").write(h)
P
ls -la build/site
# the same files as one zip for itch.io (kind of project: HTML, played in the browser)
rm -f build/lord-of-ze-dih-itch.zip; python3 -c "import shutil; shutil.make_archive('build/lord-of-ze-dih-itch','zip','build/site')"
# LORE=1: the build for ilia alone, its menu has a Lore button with the whole story. Never in the zip or on the public page.
if [ "$LORE" = 1 ]; then sed -i 's/const BUILD={/const BUILD={"lore": true, /' build/site/index.html; grep -q '"lore": true' build/site/index.html; fi
