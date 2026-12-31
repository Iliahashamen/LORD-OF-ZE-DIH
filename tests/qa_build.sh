#!/bin/bash
# Usage: tests/qa_build.sh <dir>   Copies the project to <dir>, adds the test probe and builds <dir>/build/site there. Never ship that build.
set -e
src="$(cd "$(dirname "$0")/.." && pwd)"; dst="$1"; mkdir -p "$dst"
rm -rf "$dst"/assets "$dst"/ui "$dst"/view "$dst"/sim "$dst"/.godot/exported
(cd "$src" && tar cf - --exclude=./.godot --exclude=./build --exclude=./.git .) | tar xf - -C "$dst"
cp "$src/tests/qa_probe.gd" "$dst/autoload/qa_probe.gd"
mv "$dst/ui/dev/fit_check.gd" "$dst/autoload/fit_check.gd"; rm -f "$dst"/ui/dev/*.uid "$dst"/ui/dev/shots.* "$dst"/ui/dev/input_check.*
sed -i 's|^Audio="\*res://autoload/audio.gd"|&\nProbe="*res://autoload/qa_probe.gd"|' "$dst/project.godot"
bash "$dst/web/package.sh" "test build" "test build" | tail -1
