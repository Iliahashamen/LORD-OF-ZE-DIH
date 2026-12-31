# LORD OF ZE DIH

A free real-time strategy game made for friends, in the spirit of Tzar and The Battle for Middle-earth II.
This demo has the island map and the first two towns: **RIZHON** (boss MONACH) and **NEW AMSTERDAM** (boss JOHN BLACK).

Built with Godot 4.8 (GDScript). English and Russian.

- **Play:** open `project.godot` in Godot 4.8 and press F5. Every push to `main` puts the web version on GitHub Pages.
- **Learn:** Single Player, then Tutorial. "How to play" is also in the pause menu.
- **Test:** `godot --headless --path . --import`, then `godot --headless --path . -s tests/run_tests.gd`
- **Bots:** `godot --headless --path . -s tests/bot.gd -- good normal 30 1`
- **Web build:** `bash web/package.sh "now" "what changed"`, result in `build/site`

| Folder | What is in it |
|---|---|
| `sim/` | Rules, balance (`defs.gd`) and the map. No drawing. |
| `view/`, `fx/` | Battlefield, camera, input, effects |
| `ui/`, `data/tr.csv` | Menus, HUD, tutorial, all texts |
| `intro/` | The prologue |
| `tools/`, `tests/`, `docs/` | Art build scripts, tests, contract and QA log |

Artists and licences: [CREDITS.md](CREDITS.md).
