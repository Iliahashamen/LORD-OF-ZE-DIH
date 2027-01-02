# QA log: player experience (web build)

How it was tested: `tests/qa_build.sh <dir>` makes a private test build with a probe (`tests/qa_probe.gd`, never shipped), `tests/web_shot.mjs` plays it in Chrome with real mouse, key, wheel and touch events. Software renderer, Chrome only: no real Mac trackpad and no real iPhone was available.

## Holes found and fixed
| Hole | Fix |
|---|---|
| The project draws with the nearest-neighbour filter (`default_texture_filter=3`), so sprites and portraits had pixel steps | `UiTheme.get_theme()` switches the root viewport to linear + mipmaps |
| Portraits were 20 px heads blown up | New set in `assets/ui/portraits`, enlarged from the unit's own frame with Real-ESRGAN (`ui/dev/gen_portraits.py`), shown head to waist |
| Opening view cut the camp off | Camera frames camp house and the strip in front of it, centred between the real HUD bars at any size |
| Margins were fixed numbers: 16 px of void under the map, wrong centre on phones | HUD reports its bars through `margins()`; clamp and focus use them; the shake is clamped too |
| Cmd + letter on a Mac never reports the key release: the camera ran away. Same when the window lost focus with a key down | Pan keys are tracked by events, cleared on Cmd, Ctrl, blur and dialogs |
| Two fingers on a trackpad zoomed | `view/web_bridge.gd`: two fingers pan, pinch zooms, a wheel notch is one zoom step, tiny noise is ignored. Works over the field only; lists still scroll |
| Pinch noise added up across gestures | 4 % dead zone per gesture, then smooth zoom |
| Ctrl+1..5 is taken by browser tabs | Shift+1..5 also stores a group; a squad belongs to one group |
| Ctrl+click release could stick | Release is paired with its own press |
| Browser shortcuts with Cmd/Ctrl/Alt could trigger orders | Ignored |
| Tutorial waited for its own order of steps, "move" was never detected | Steps check what the player has done; done steps turn green and move on |
| "Click empty ground" in the tutorial could not work by touch | Uses the Builder button, which glows; separate texts for fingers |
| No way to cancel or confirm a placement by touch | Tick and cross in the placement hint |
| Tooltips stuck on phones | Close after 3 s and when placing |
| Tapping a waiting card dropped the selection and did nothing | Hint on click, double click deploys, allowed area is outlined while dragging |
| The area ring for building was an ellipse, the rule is a circle | Drawn as it is checked |
| Deploy All put second rows behind the camp house | Rows go outward, camera moves only if the place is out of view |
| No pointer to the next goal | Gold edge arrow with the district name (click to go there) and a pulse on the minimap |
| Left click on your own unfinished house gave a move order; orc houses could not be inspected | Shows its info; the builder still helps |
| Hold and stop gave no feedback; no cursors | Ring + sound; hand over yours, sword over orcs |
| Fire did not come back after loading and never stopped after repair | The view follows building health |
| "Orcs are asleep" shown during a counter-attack, odds shown during the finale | Hidden |
| Victory panel covered the new hall the moment it stood | Opens 2.4 s later |
| Battle music came back over the victory panel | Victory theme plays until the panel is closed, then calm |
| Phone held upright | "Turn your phone sideways" card, the game waits |
| Notch and home bar could cover the HUD | HUD keeps to the safe area |
| Tab closed or phone locked lost up to a minute | Autosave when the page is hidden |
| Health bars of a fully healthy army hid the soldiers | Squad soldiers show bars only when hurt |
| Pause caption over toasts | Moved down |
| Buildings recomputed their sprite every frame | Only when tier or progress changes |
| Bosses soft and jagged up close | MONACH and JOHN BLACK redrawn at 2x (`tools/make_monach.py`) |
| Melted canals of NEW AMSTERDAM still showed cracked ice, like lightning | Calm water where `thaw` is set |
| Ground, houses and trees flickered and looked jagged when zoomed out | Mipmaps for them |
| Minimap was snow white in green and sooty towns | Coloured like the town |
| Chimney smoke could not be seen on dark ground | Bigger and lighter puffs |
| ILAM DVESTI: a weak player could not win on normal in 45 minutes | 6900 health, weaker steam, two squads fewer at the hall: 31 to 36 minutes |
| Clicking an enemy squad did nothing, so its portrait was never seen | With nothing selected it shows picture, health and numbers |
| The range of archers ran under the buttons | Four numbers use a smaller size |
| On a full HD screen everything in the field was stretched 1.5 times | All sprites and ground redrawn at 2x (`tools/hd.py`), sharp up to full HD |
| Battle pictures doubled the download | The menu starts with 22 MB; 29 MB of battle pictures (`more*.bin`) load behind it, a bar shows the rest |

## Checked and fine
Every HUD, menu, tree, save/load and settings button; box, shift and double click; right click move and attack; F, H, X, R, B, Y, Space, F5, F9, Esc chain; queue, cancel, upgrade, demolish; minimap click and drag; 2x; clicks and wheel never leak through the HUD; F5 does not reload. 10 s of mouse movement: zero camera drift. Saves from Farms, Market, broken gate and won town restore gate, flags and buildings. The text checker found no clipped, wrapped or off-screen caption in EN and RU at 844x390, 1280x720 and 1440x900; at 1920x1080 it ran out of time near the end with none found so far; 2560x1440 was checked by eye only.

## Performance (software renderer, 1280x720)
Empty field 80 ms, 331 units 129 ms per frame. Pixel filling dominates (ground shader about 45 ms); scripts take about 1 ms per frame plus 2.2 ms per simulation tick. No real GPU was measured.

## New direction (2026-12-31): RIZHON for orcs, NEW AMSTERDAM for goblins
Design with every hole that was found and how it was filled: https://claude.ai/artifact/4HxXZcYCD7GpqHp8mPsKgb
| Found | Done |
|---|---|
| Gear learned in RIZHON was locked again in NEW AMSTERDAM until its hall fell | Gear has `of`: the town it comes from, known in every later town |
| Winning NEW AMSTERDAM announced orc gear | Announces goblin stew and powder |
| Goblin houses said "Orc, health 100%" | Named after their owners |
| Nobody could tell that the war yard is new | Message at the start and a NEW mark on its button until it is built |
| Battle pictures were loaded for every enemy in the game | `Defs.foes(town)`: only those who live in the town |
| Five drawings of old villagers were still in the download | Removed (sources stay in `tools/src`) |

Computer players in NEW AMSTERDAM: weak on casual won in 20.4 min, good on casual 23.7, normal 28.6, hard 35.6.

## Crash report after 5 minutes of play (31 December)
- Not reproduced: 10 minutes of battle in each of the first two cities, and `tests/soak.mjs` (a computer player plus random clicks), in Chrome with a software renderer. Memory stays level. No real Windows graphics card was available.
- Changed anyway: a battle holds about 380 MB of pictures instead of 500 MB (`tools/trim_workers.py`; soldiers of later cities are not loaded), and the dark map no longer makes a new texture twice a second.
- If the graphics or the engine stop, `web/index.html` shows a card with the reason and a way back to the saved battle. The same line is shown on the next start if the page died without a word.

## Arc menus, treasures, new faction looks (31 December, evening)
| Found | Done |
|---|---|
| A moved building had no health left and stood in flames when finished | Keeps its strength while it is taken down and is whole again when built; tested |
| The cancel button joined the arc after a click, so every picture jumped under the pointer | Cancel sits beside the plate under the building |
| Arc and text boxes covered the tutorial card | Both keep clear of it |
| A first-time player had two teachers: the goal at the top and the card | The goal line waits until the tutorial is over |
| The first treasure was announced in the middle of the lesson on scouting | First treasure after 90 s |
| The pointer of the lesson was off screen when the player had scrolled away | An arrow at the edge shows which way to look |
| "Health 3%" on a site under construction | "Building 3%" |
| About 30 Russian lines were stiff or ambiguous | Rewritten |
| Unused pictures, sounds, sources and developer scenes | Deleted; the first download went from 15 to 12 MB, the pictures of the first two cities from 29.6 to 24.1 MB |

Three downloads: `game*.bin` (menu), `more*.bin` (cities 1 and 2, preset "Battle"), `last*.bin` (city 3, preset "Later", fetched last).
Computer players: RIZHON good on normal 21.3 and 23.0 min, weak on casual 14.0; NEW AMSTERDAM good on normal 30.5 and 31.6, weak on casual 19.7.
The stuck pixels in the snow were never reproduced; dark specks painted into the old snow picture are the likely cause, and the new picture has none.

## Every small function and animation, 1 January 2027
Scripts: `tests/anim_check.py` (pictures of all characters), `tests/parade.gd` (every effect and building in the running game, parts `fx`, `build`, `units`), `tests/all_buttons.mjs` (every button and key by mouse, parts `menus`, `army`, `city`).

| Found | Fixed |
|---|---|
| Farmer, lumberjack and digger were hidden while their house rose and never came back | They show as soon as they work |
| Scorch marks stayed in the snow forever | They fade after 35 to 50 s |
| Footmen, pikemen and wargs have one standing picture: statues | They breathe |
| The island map named places nobody had found | Only how many are left |
| A rising building was drawn too dark (the picture was multiplied with itself in the shader) | Right colours |
| The tip of the Build button covered the second row of the menu | No tip while the menu is open |

## Polishing RIZHON and NEW AMSTERDAM, 1 January 2027, evening
New: prologue at 2560 x 1440 with painted figures; ground textures with height; trees and rocks as 3D renders; Flatten land (`Defs.FLAT`, `Sim.flat`, `Battle._sync_flat`).

| Found | Fixed |
|---|---|
| Trees of the last town stayed when the next town was loaded | The sheet belongs to the town |
| The caption covered the fallen DYSON in picture 3 | He lies higher |
| The Russian caption of the Build button touched its picture | Same room on both sides |
| The fire around BOMBOKLAT broke into single dots with the new textures | Soft veins again |

Rules 3303 passed; every button in the menus, with the army and on every building passed; tutorial in English and Russian passed; computer players won RIZHON (good, normal) in 20.0 and NEW AMSTERDAM (weak, casual) in 18.0 min.

## The story of ilia, 1 January 2027, night
Four story parts in `intro/intro.gd` (`TALES`): before RIZHON, after MONACH, on the road to NEW AMSTERDAM, after YEEV REYS. Pictures: `intro/dev/scenes.py`, `props.py`, `cast.py`; the last four lie in `assets/hd/story`. ILLYOS is a skeleton now, his potion explains the building magic. JOHN BLACK is YEEV REYS (unit id still `john`). BOMBOKLAT keeps its orcs and cyborgs until the elves are built.
`tests/campaign_flow.mjs` plays the whole way through all three towns with the story parts: passed.

## Story pictures again, 1 January 2027, evening
27 pictures, one sentence each. `tests/campaign_flow.mjs` played all of them: passed. Rules 3311 passed. `tests/smooth_flow.mjs` (new): at 65 percent of the pixels the battle ran twice as fast with the software renderer (8 instead of 4 pictures per second), buttons and clicks stay in place. English, Russian and the phone view of the story were looked at.

## Faces, added lore and sharper buttons, 1 January 2027, night
All faces and poses painted again with FLUX.2 klein (`intro/dev/paint_flux.py`), 41 pictures in 6 parts; `horse` and `lapa` are only in the menu of ilia's own build. `tests/lore_flow.mjs`: passed. Yellow is brighter (`UiTheme.GOLD`), the outline is solid, pictures on side buttons keep 15 units from the edge (`FitButton.EDGE`).
One style, same night: every face in the look of the old portraits (no photo look), DYSON with fair skin and blue eyes in all pictures and in his portrait (`plain()` and `skin()` in `intro/dev/cast.py` keep him light in every light), dwarfs and horses without copies, LAPA UCHI burned outside before the human hall, "Oh my goodiness!" at the saucer.

## 2 January 2027, 13:50
- Story up to YEEV REYS painted again in oil, 31 pictures, two of them new (`road_3`, `amsterdam_2b`). `lore_flow.mjs` 28 ok, `campaign_flow.mjs` 25 ok, unit tests 3309 checks, 0 failed.
- Player limit `Defs.MOST` = 350, enemies have none. ilia's PC lagged at about 572 men. `tests/crowd.gd`: 576 men 4.3 to 2.8 ms per tick, 1042 men 16.0 to 6.6 ms. Not measured on a real graphics card.
- Minimap corners are filled (`tools/map_corners.py`), frames match the land (`tools/map_frames.py`).

## 2 January 2027, 15:00
- All 43 story pictures in oil. Old cut-and-paste picture scripts removed (they are in the history).
- New checks: `shots.gd` sets `words` (found Save and Load windows without a title, one toast at 10 px) and `siege`; `tests/gate.gd`: 72 men at a closed gate stood 0.38 deep in each other, now 0.20, the gate falls as fast as before.
- Road edges in `view/ground.gdshader` are ragged, with trodden snow beside them.
- Unit tests 3313 checks, 0 failed. `lore_flow.mjs` 28 ok, `campaign_flow.mjs` 25 ok.
