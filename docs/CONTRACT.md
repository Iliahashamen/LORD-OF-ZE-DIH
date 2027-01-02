# Build contract (who owns what, and the interfaces between them)

Engine: Godot 4.8 GDScript, typed. Binary: `godot`. Handoff package (read-only data): /home/user/handoff/handoff
Design: handoff/claude/GAME_DESIGN_DOCUMENT.md and handoff/requirements/OWNER_VISION_DEC30_2025.md. Data: `sim/defs.gd`.

RIZHON is ONE continuous RTS map (3200x4600), Tzar style: Dyson's camp in the south, Farms, Market, walled Town Hall in the north.

## Ownership (edit only your folders)
| Owner | Folders |
|---|---|
| lead | sim/ view/ web/ autoload/bus.gd autoload/game.gd project.godot tests/ |
| art | tools/ assets/units assets/buildings assets/terrain assets/fx assets/portraits, CREDITS.md |
| ui | ui/ data/ assets/ui assets/fonts |
| story-audio | intro/ fx/ autoload/audio.gd assets/audio |

No git commits by agents: the lead commits. Never run `godot --import` in /home/user/lozd while others work: copy with `rsync -a --exclude .godot --exclude build /home/user/lozd/ /tmp/<you>/lozd/` and run there. Never `pkill`/`killall`; stop only PIDs you started.

## Assets (art)
- `assets/units/<sprite>.png` + `.json` for every `sprite` in Defs.UNITS. JSON: `{"cell":[w,h],"foot":[x,y],"anims":{"idle":{"row":0,"n":8,"fps":8,"loop":true},...}}`.
  Sheet layout: columns = frames, rows = `row + dir`, dir order `e,se,s,sw,w,nw,n,ne` (0..7, clockwise from east in screen space). `foot` = ground contact pixel within the cell.
  Anims required: idle, walk, attack, death; optional: hit, work, carry. Combatants must have all four. Max sheet side 4096.
- `assets/units/projectile.png`+json for the catapult bolt; arrows are drawn by the view.
- `assets/buildings/<sprite>.png` + one `assets/buildings/buildings.json`: `{"house":{"foot":[x,y]}, ...}`; `foot` = the pixel that sits at the building's base point (center of its footprint). Every `sprite` in Defs.BUILDINGS, plus `rubble` , `wall`, `walltower`, `gate_broken`, `scaffold`, `flag_human`, `flag_orc`, `bridge`.
  Tier 2/3 variants optional as `<sprite>_2.png`, `<sprite>_3.png` (same foot rules, own json entry).
- `assets/terrain/`: seamless tiles `snow.png`, `dirt.png`, `rock.png`, `ice.png`, `field.png`(static winter wheat) 512x512; decor sprites in `decor.png` + `decor.json` `{"pine_a":{"rect":[x,y,w,h],"foot":[x,y],"kind":"tree|rock|bush|prop"},...}`.
- Look: muted, realistic, wintry, linear filtered, crisp, Reiner's Tilesets only (no Wesnoth). Snow lies on roofs, trees, walls.

## Events for fx and audio
`Bus.fx(kind,pos,data)` kinds from the sim: `hit`, `dust`, `explosion`(data.scale), `stone_debris`, `firework`(data.color), `burn_start`(data.id,data.w,data.h), `burn_stop`(data.id), `heal`, `roar`, `levelup`, `build_dust`, `splash`.
`fx/fx_layer.gd` (Node2D, story-audio) is added by the battle scene above units, connects to Bus.fx itself and must pool/limit nodes.
`Bus.sfx(name,pos)` names: click, hover, select, order, attack_order, sword, club, arrow, arrow_hit, catapult, impact, body_fall, build, build_done, trained, gold, gem, collapse, explosion, firework, horn(under attack; synth, not a voice), roar(synth), level_up, capture, error, heal, panel.
`Audio.music(name)` names: menu, intro, calm, battle, boss, victory, defeat. `Audio.set_listener(pos: Vector2, half_size: Vector2)` is called by the camera to fade off-screen sounds.

## Battle scene API used by the HUD (view/battle.gd, always reachable as Game.battle)
HUD scene: `ui/hud.tscn` (CanvasLayer), instanced by the battle scene. HUD polls state every 0.1 s; it never changes the sim directly.
Read: `battle.sim` fields: `res`(dict) `pop` `pop_cap` `income`(dict per 10 s) `tick` `state`("play","finale","won","lost") `xp` `level` `points` `tree`(dict node->true) `gear`(dict) `items`(dict name->charges) `captured`(Array of district ids) `stage`(dict district->int) `hold_left`(float) `reserves`(Array[int] squad ids waiting for deployment) `grace`(float seconds before orcs may act) `roar_cd`(float) `boss_hp`(0..1, -1 while asleep) `gate_hp`(0..1) `hall_hp`(0..1)
`sim.squads[id]` -> object: `id` `kind` `team` `units`(alive array) `size0` `xp` `rank`(0..3) `order` ; `sim.squad_hp(id)` -> 0..1
`sim.buildings[id]` -> object: `id` `kind` `team` `pos` `tier`(0-based) `hp` `max_hp` `progress`(0..1 while building) `queue`(Array of unit kinds) `train_t`(0..1) `worker_name`
`sim.can_afford(cost: Dictionary) -> bool`, `sim.build_block(kind) -> String` ("" ok, else tr key), `sim.train_block(bid, kind) -> String`, `sim.unit_cost(kind) -> Dictionary`, `sim.upgrade_cost(bid) -> Dictionary` ({} at max), `sim.tree_block(node) -> String`, `sim.gear_block(id) -> String`, `sim.prod(bid) -> Dictionary` (per 10 s now), `sim.objective() -> Array` [tr_key, args], `sim.power_hint(district) -> String` (tr key)
Selection: `battle.sel`(Array[int] squad ids), `battle.sel_building`(int, -1 none).
Act: `battle.start_placement(kind)`, `battle.cancel_mode()`, `battle.mode`("", "place", "attack_move"), `battle.set_attack_move()`, `battle.hold()`, `battle.stop()`, `battle.roar()`, `battle.use_item(name)`, `battle.select_squads(ids)`, `battle.select_army()`, `battle.select_building(id)`, `battle.train(bid, kind)`, `battle.cancel_train(bid)`, `battle.upgrade(bid)`, `battle.demolish(bid)`, `battle.learn(node)`, `battle.buy_gear(id)`, `battle.deploy(squad_id, screen_pos)`, `battle.deploy_all()`, `battle.focus(world_pos)`, `battle.focus_squad(id)`, `battle.toggle_pause()`, `battle.paused`, `battle.set_speed(1.0|2.0)`, `battle.speed`
Minimap: `battle.minimap_tex`(Texture2D of the terrain), `battle.view_rect() -> Rect2` in world px. HUD draws dots from `sim.units` (`u.pos`,`u.team`) and `sim.buildings`.
HUD must provide: `is_over_ui(screen_pos: Vector2) -> bool`, and mouse_filter STOP on its panels so clicks never leak to the world; empty areas IGNORE.
Mouse, touch and keyboard world input, selection rings, box select and placement ghost belong to the lead (view/).

## Text
All text through `tr("key")`, keys in `data/tr.csv` (`keys,en,ru`). Names of units `u_<kind>`, buildings `b_<kind>`, descriptions `u_<kind>_d`, `b_<kind>_d`, districts `d_<id>`, tree `t_<node>` + `_d`, gear `g_<id>` + `_d`.
Keys the sim emits: err_gold err_food err_wood err_stone err_gems err_pop err_locked err_place err_territory err_max err_queue err_points err_tier err_owned err_smithy; toast_captured(1 district) toast_counter toast_raid toast_boss toast_gate toast_trained(1 unit) toast_built(1 building) toast_level(1 n) toast_saved toast_loaded toast_dyson_down toast_dyson_up; obj_build obj_army obj_farms obj_hold(1 seconds) obj_market obj_gate obj_boss obj_hall obj_won; hint_weak hint_even hint_strong.
Args are inserted with `%s`; an arg starting with `@` is a key to translate. Proper names (DYSON BELL, RIZHON, MONACH, YABLAKA...) stay in Latin CAPS in both languages.

## Towns with their own people
`Defs.TOWNS[t]`: `folk` (who works in the resource buildings, see `WorkerView.LOOK`), `skins` (enemy building kind to picture), `ai` (lists that replace `ORC_AI`), `tech` (what the enemy invents with spare gold, `Sim.tech(id)`), `places` (what lies off the road), `rev` (raise it when the map changes: older saves of the town start fresh), `far` (longer pause between raids).
Units and buildings with `from` open in that town of the campaign and stay open. Units: `shot` is what flies (`arrow` `spear` `bomb` `scrap` `bolt`), `engine` marks slow machines.
Goblins are made by `tools/cyborg/goblins.py` (MegaGlest megapack bodies) and `tools/cyborg/gob_houses.py` (solids only). Trees, bushes, rocks and mushrooms are made by `tools/cyborg/trees.py` (sheets `decor` under snow and `decor_thaw`, three times the shown size), the ground textures by `tools/land.py` (height in alpha), the story pictures by `intro/dev/story_flux.py` (see below).

## Story pictures, since 1 January 2027, evening
One sentence per picture, two at most, 1 to 4 people (the arrival at RIZHON has all 12 men), and the picture alone tells it. Every picture is one flat WebP (1920x1080): `intro/art/intro_NN.webp` in the first download, `assets/hd/story/*.pic` in the second. Since 2 January 2027 each picture is painted whole, in the look of an old oil painting (ilia: "more old, oil like painted for example how you painted the women"), by FLUX.2 klein 4B (Docker Hub `ai/flux.2-klein`, tag `4b-safetensors`):
1. `intro/dev/sheets/R_*.webp` hold the people, houses and the brush (`R_style`), so everybody looks the same in every scene. Turn them into PNG first.
2. `intro/dev/story_flux.py <sheets> <out> <jobs.json> name[:seed]` writes the jobs (the text of each scene is in it), `intro/dev/paint_flux.py` paints them, about 2 minutes each. `name~drawing` paints over a finished drawing instead.
3. `intro/dev/finish.py` enlarges, paints hard outlines over, adds brush strokes, canvas, varnish, and burns the words into the wand (`amsterdam_2b`).
Look at every picture: count arms, legs and men; orcs, goblins and MONACH stay green. DYSON always has fair skin and blue eyes, also in `assets/ui/portraits/dyson.png`. No faces like photos, no copied or flipped people, LAPA UCHI burns outside. The parts `horse` and `lapa` belong to the elves' town that is not built: their pictures lie in the third download and only the menu shows them (`Game.lore()`, `LORE=1`).
`view/smooth.gd` keeps slow computers fluid: under 38 pictures per second the browser draws 80, then 65 percent of the pixels, and goes back if that did not help.
`web/package.sh` also writes `build/lord-of-ze-dih-itch.zip` for itch.io (HTML project, index.html on top).
The menu button "Story of ZE DIH" opens every story part. `Game.lore()` says which parts it offers; only a build made with `LORE=1 bash web/package.sh ...` (ilia's live window) has it, never the public page or the zip. Later it will return the parts the player has seen. Test: `tests/lore_flow.mjs`.
