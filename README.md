# LORD OF ZE DIH

A free real-time strategy game made for friends, in the spirit of Tzar and The Battle for Middle-earth II.
This demo has the island map and the first three towns: **RIZHON** (boss MONACH), **NEW AMSTERDAM** (boss JOHN BLACK) and **BOMBOKLAT** (orcs and cyborgs, boss ILAM DVESTI).

Built with Godot 4.8 (GDScript). English and Russian.

- **Play:** open `project.godot` in Godot 4.8 and press F5. Every push to `main` puts the web version on GitHub Pages.
- **Learn:** Single Player, then Tutorial. "How to play" is also in the pause menu.
- **Test:** `godot --headless --path . --import`, then `godot --headless --path . -s tests/run_tests.gd`
- **Bots:** `godot --headless --path . -s tests/bot.gd -- good normal 30 1`
- **Web build:** `bash web/package.sh "now" "what changed"`, result in `build/site`. Battle pictures of the first two cities are a second download (`more*.bin`, export preset "Battle") that the page fetches while the menu runs, those of the third city come last (`last*.bin`, preset "Later")

| Folder | What is in it |
|---|---|
| `sim/` | Rules, balance (`defs.gd`) and the map. No drawing. |
| `view/`, `fx/` | Battlefield, camera, input, effects |
| `ui/`, `data/tr.csv` | Menus, HUD, tutorial, all texts |
| `intro/` | The prologue |
| `assets/hd/` | Battle pictures: WebP files ending in `.pic`, made by `tools/hd.py` from the 1x art in `tools/src` |
| `tools/`, `tests/`, `docs/` | Art build scripts, tests, contract and QA log |

Artists and licences: [CREDITS.md](CREDITS.md).
