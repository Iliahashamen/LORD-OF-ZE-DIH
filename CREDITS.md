# CREDITS: LORD OF ZE DIH, RIZHON demo

A free game made for friends. Thank you to everyone below. Sources and licences come from the handoff package's `assets/CREDITS.md`.

## Art

| Artist | Used for | Licence | Source |
|---|---|---|---|
| **Reiner "Tiles" Prokein (Reiner's Tilesets)** | All units (barbarian king, blue and green archer, blue knight, soldier, swordstan, swordstan shield, axestan, monk, farmer, builder, lumberjack, dark dwarf, Harry the orc, ogre, grey wolf, ice troll), spear catapult, all buildings (castle main building, barracks, foresters lodge, smithy, stone hut, stable, simple hut, half-timbered house, farmhouse, sawmill, mine, quarry, market place), castle wall, towers, gatehouse, wooden fence, trees, rocks and bridge, stone heaps, covered wagon, logs, town props, grain, earth, stone debris | Free for commercial and non-commercial use, modification allowed; do not redistribute the raw packs on resource sites | https://www.reinerstilesets.de/graphics/lizenz/ |
| ohyhei | Smoke sheet (smoke, dust, and the puffs inside the explosion) | CC0 1.0 | https://opengameart.org/content/smoke-sprite-sheet |
| jellyfizh | Fireworks sheet | CC0 1.0 | https://opengameart.org/content/fireworks-effect-spritesheet |

**Story pictures:** the expressions, poses and new characters (the pink horse, LAPA UCHI on his knees, the dwarfs) were painted with FLUX.2 klein 4B (Black Forest Labs, Apache 2.0, https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) after the Wesnoth portraits, see `intro/dev/paint_flux.py`. ILLYOS, the dead knight, the castle window and some things were painted with Stable Diffusion XL base 1.0 (Stability AI, CreativeML Open RAIL++-M, https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0) over our own sketches, see `intro/dev/paint_ai.py`.

Figures in the prologue and the portraits were enlarged from Reiner's sprites with Real-ESRGAN (Xintao Wang and others, BSD-3-Clause, https://github.com/xinntao/Real-ESRGAN).

**Unit portraits:** The Battle for Wesnoth project, GPL-2.0-or-later, https://www.wesnoth.org, taken from the Ubuntu package `wesnoth-1.16-data`; cropped, lightened and partly recoloured in `tools/make_faces.py`. Artists: LordBob (Emilien Rotival): archer, pikeman, swordsman, shield bearer, knight, farmer, orcs, MONACH. Kitty (Kathrin Polikeit): builder, healer. thespaceinvader (Philip Barber): DYSON, axeman, lumberjack, miner. JustinOperable (Justin Nichols): ogre. Troll and wolf: Wesnoth portrait artists. The licence text is in `LICENSES/GPL-2.0.txt`. Cyborg portraits: Wesnoth portrait artists (halberdier, heavy infantry, cavalier, drake warden, iron mauler), with fire added.

**Cyborgs (units and buildings of BOMBOKLAT):** 3D models and textures of the *tech* faction of MegaGlest data 3.13.0, Copyright 2001-2011 The Glest Team (http://glest.org), partial Copyright 2010-2011 The MegaGlest Team (https://megaglest.org), CC BY-SA 3.0, taken from the Ubuntu package `megaglest-data`. Changed: parts combined, chimneys, boilers, furnaces and steam added, rendered to sprite sheets by `tools/cyborg/`. The resulting pictures (`assets/units/c_*.png`, `assets/units/ilam.png`, `assets/buildings/cy_*.png`, `assets/ui/icons/b_cy_*.png`) are also under CC BY-SA 3.0. The licence text is in `LICENSES/CC-BY-SA-3.0.txt`.

Made for this game in `tools/build_assets.py`: snow on every sprite, seamless snow and ice tiles, fire and healing effects, banners, archery target, weapon rack, orc stakes, scaffold, catapult bolt, the footman's spear, synthesized falls and the catapult collapse, portrait medallions. Reiner's sprites were keyed, muted, recoloured, scaled and combined.

## Audio

Audio offered by the handoff package. Tracks marked CC BY 4.0 require this credit whenever they are used.

| Artist | Work | Licence | Source |
|---|---|---|---|
| Will Carpenter | "Castle Town" | CC0 1.0 | https://opengameart.org/content/castle-town |
| RandomMind | "Medieval: Battle", "Medieval Victory Theme" | CC0 1.0 | https://opengameart.org/content/medieval-battle , https://opengameart.org/content/medieval-victory-theme |
| Wolfgang_ (Theodore Kerr) | "Battle Theme" | CC0 1.0 | https://opengameart.org/content/battle-theme-0 |
| **Migfus20** | "Battle Orchestra Music" | **CC BY 4.0** | https://opengameart.org/content/battle-orchestra-music |
| **elyvilon** | "Medieval Fantasy Ambient Music (Nimueh's Gift)", tracks 04, 07, 11, 12 | **CC BY 4.0** | https://opengameart.org/content/medieval-fantasy-ambient-music-nimuehs-gift |
| Reiner "Tiles" Prokein | Sound effects | Reiner's Tilesets terms | https://www.reinerstilesets.de/graphics/lizenz/ |
| medicinestorm | Weapon impacts | CC0 1.0 | https://opengameart.org/content/medieval-sound-effects-weapon-impacts |
| rubberduck | 25 CC0 bang / firework SFX | CC0 1.0 | https://opengameart.org/content/25-cc0-bang-firework-sfx |
| TinyWorlds | Explosion sound | CC0 1.0 | https://opengameart.org/content/explosion-0 |
| Previous LORD OF ZE DIH build | Procedural music and sound effects | CC0 | https://github.com/Iliahashamen/LORD-OF-ZE-DIH |

## Fonts and interface

| Author | Work | Licence | Source |
|---|---|---|---|
| Old Standard TT authors | Text font (Latin and Cyrillic) | SIL OFL 1.1 | https://fonts.google.com/specimen/Old+Standard+TT |
| The Cormorant Project Authors | Cormorant SC display font | SIL OFL 1.1 | https://github.com/CatharsisFonts/Cormorant |
| Previous LORD OF ZE DIH build | Muted stone and parchment interface pieces, derived partly from Reiner's Tilesets | Reiner's Tilesets terms for art | https://github.com/Iliahashamen/LORD-OF-ZE-DIH |

## Reference only

ReTzar (and Tzar) was looked at only as a reference for mood and winter colours. No ReTzar or Tzar file, sprite or sound is in this game.
