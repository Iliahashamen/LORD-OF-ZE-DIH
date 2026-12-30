# Tower defense conquest asset contract

The visuals pass draws art into `public/assets/td/`. The game loads `public/assets/td/manifest.json`. A missing key is allowed: the game draws a clean vector placeholder and keeps playing.

Paths in the manifest are relative to `public/assets/td/`.

## Manifest

```json
{
  "version": 1,
  "sprites": {
    "tower.humans.ranged.1": { "file": "towers/humans-ranged-1.png", "w": 96, "h": 112, "anchor": [0.5, 0.86] }
  },
  "sheets": {
    "unit.orcs.brute.walk": { "file": "units/orcs-brute-walk.png", "frameW": 64, "frameH": 64, "frames": 6, "fps": 10, "anchor": [0.5, 0.82] }
  }
}
```

- `anchor` is the ground point, as a fraction of width and height. Default `[0.5, 0.85]`.
- Sheets are horizontal strips, left to right, no padding. A sheet may set `columns` when the frames wrap onto more than one row.
- Draw with nearest-neighbour sampling and integer scale. Do not pre-blur or filter the pixels.
- PNG with alpha. First load of the whole game stays under about 15 MB.
- Painted maps are full-bleed. Roads are painted into battle backgrounds. Logic reads JSON, not pixels.
- A battle, town, or world map may be a Tiled JSON file listed under `tilemaps`. Orthogonal maps only. Tile layers draw in file order. Flip flags on tile ids are honored.
- Battle logic reads a Tiled object layer named `road` or `path`. The first polyline is the creep road, in map pixels. Entrance and exit are its first and last points.
- No-build areas come from a layer named `nobuild`, either rectangles on an object layer or non-empty tiles on a tile layer. A layer named `water` works the same way.
- The world map uses tilemap key `map.world` for close zoom. Far zoom draws tilemap key `map.world.overview` when it is listed, otherwise the image key `map.world.overview`.
- Town maps draw tilemap key `map.town.<town>` or `map.town.<town>.bg` when that file is listed.
- Tile layer `data` may be a GID array, a CSV string, or base64. Infinite maps may ship `chunks`. Image layers draw in file order with the tile layers.
- If the manifest omits a map, the game also tries `maps/world.json`, `maps/world-overview.png`, `maps/town-<town>.json`, and `maps/<town>-<spot>.json`.
- Until those files land, Rizhon battles use a snow fallback, Telka Bib battles use a forest fallback, and the world map paints snow, forest, desert, beach, then the island of Bomboklat from top to bottom.
- Tileset images may be relative to the Tiled JSON file.
- A map may also ship layers. The renderer draws them in this order: `bg`, `water`, `grass`, units and towers, `clouds`, `birds`, `smoke`, then `fg` over the units. Missing layers are skipped.

```json
"maps": {
  "map.battle.rizhon.gate": {
    "bg": "maps/rizhon-gate-bg.png",
    "water": "maps/rizhon-gate-water.png",
    "grass": "maps/rizhon-gate-grass.png",
    "clouds": "maps/rizhon-gate-clouds.png",
    "birds": "maps/rizhon-gate-birds.png",
    "smoke": "maps/rizhon-gate-smoke.png",
    "fg": "maps/rizhon-gate-fg.png"
  }
}
```

## World, town, and battle maps

| Key | Size | What it shows |
| --- | --- | --- |
| `map.world.bg` | 3200x2000 | One pannable world. Towns: Rizhon, Telka Bib, Bomboklat, Bat Yah, New Amsterdam. Yorkinshtak is a far locked region. |
| `map.town.rizhon.bg` | 1600x900 | Human home town. Spots: Farms, Market, Barracks, Town Hall. |
| `map.town.telka.bg` | 1600x900 | Telka Bib. Spots: Farms, Market, Barracks, Town Hall. |
| `map.town.bomboklat.bg` | 1600x900 | Orc home town. Spots: Gate, Market, Castle. |
| `map.town.batyah.bg` | 1600x900 | Bat Yah, visible and locked in the demo. |
| `map.town.amsterdam.bg` | 1600x900 | New Amsterdam, visible and locked in the demo. |
| `map.battle.rizhon.farms.bg` | 1600x900 | Road painted in. |
| `map.battle.rizhon.market.bg` | 1600x900 | |
| `map.battle.rizhon.barracks.bg` | 1600x900 | |
| `map.battle.rizhon.hall.bg` | 1600x900 | Town Hall boss raid. |
| `map.battle.telka.farms.bg` | 1600x900 | |
| `map.battle.telka.market.bg` | 1600x900 | |
| `map.battle.telka.barracks.bg` | 1600x900 | |
| `map.battle.telka.hall.bg` | 1600x900 | Town Hall boss raid. |
| `map.battle.bomboklat.gate.bg` | 1600x900 | |
| `map.battle.bomboklat.market.bg` | 1600x900 | |
| `map.battle.bomboklat.castle.bg` | 1600x900 | |
| `banner.humans` `banner.orcs` `banner.neutral` | 48x64 | Town and spot owner flags. |
| `ui.spot.gate` `ui.spot.market` `ui.spot.mine` `ui.spot.temple` `ui.spot.castle` | 64x64 | District markers. |

World JSON: `src/td/world.json`. Town JSON: `src/td/towns/*.json`. Battle JSON: `src/td/levels/*.json`.

## Sprite keys

Faction is `humans` or `orcs`. Tower line is `ranged`, `barracks`, `magic`, or `artillery`. Level is `1`, `2`, `3`, or `4`.

| Key | Frames | Size | Notes |
| --- | --- | --- | --- |
| `tower.{faction}.{line}.{1-4}` | 1 | 96x112 | Level 4 is the branch art. |
| `tower.{faction}.barracks.soldier` | 1 | 48x48 | Soldier sent onto the road. |
| `unit.roster.humans` `unit.roster.orcs` | 1 | 48x48 | Persistent soldier portrait. |
| `unit.{faction}.infantry.walk` | 6 | 64x64 | |
| `unit.{faction}.runner.walk` | 6 | 56x56 | |
| `unit.{faction}.brute.walk` | 6 | 72x72 | Can attack towers. |
| `unit.{faction}.siege.walk` | 6 | 80x72 | Attacks towers. |
| `unit.{faction}.flyer.walk` | 6 | 64x64 | Ignores barracks. |
| `unit.{faction}.boss.walk` | 8 | 112x112 | Wave 10 mini-boss. |
| `hero.humans.kingpupsik.idle` | 4 | 80x80 | |
| `hero.humans.kingpupsik.walk` | 6 | 80x80 | |
| `hero.humans.kingpupsik.attack` | 5 | 80x80 | |
| `hero.orcs.zazibazazi.idle` | 4 | 80x80 | |
| `hero.orcs.zazibazazi.walk` | 6 | 80x80 | |
| `hero.orcs.zazibazazi.attack` | 5 | 80x80 | |
| `proj.arrow` | 1 | 24x8 | |
| `proj.spear` | 1 | 28x8 | |
| `proj.magic` | 1 | 20x20 | |
| `proj.boulder` | 1 | 22x22 | |
| `fx.explosion` | 6 | 64x64 | |
| `fx.hit` | 4 | 32x32 | |
| `fx.heal` | 4 | 48x48 | |
| `ui.icon.{faction}.{line}` | 1 | 64x64 | |
| `ui.star` | 1 | 48x48 | Veterancy and victory stars. |
| `mine.1` `mine.2` `mine.3` | 1 | 80x72 | |

Wave preview icons reuse `unit.{faction}.{kind}.walk` frame 0.

## World JSON

```json
{
  "width": 3200,
  "height": 2000,
  "background": "map.world.bg",
  "towns": [
    { "id": "rizhon", "x": 620, "y": 1180, "locked": false },
    { "id": "telka", "x": 1500, "y": 980, "locked": false },
    { "id": "bomboklat", "x": 2480, "y": 760, "locked": false },
    { "id": "batyah", "x": 1980, "y": 1420, "locked": true },
    { "id": "amsterdam", "x": 980, "y": 520, "locked": true },
    { "id": "yorkinshtak", "x": 2920, "y": 240, "locked": true }
  ]
}
```

## Town JSON

```json
{
  "id": "rizhon",
  "background": "map.town.rizhon.bg",
  "width": 1600,
  "height": 900,
  "spots": [
    { "id": "farms", "x": 280, "y": 560, "battle": "rizhon-farms" },
    { "id": "market", "x": 700, "y": 430, "battle": "rizhon-market" },
    { "id": "barracks", "x": 980, "y": 340, "battle": "rizhon-barracks" },
    { "id": "hall", "x": 1260, "y": 250, "battle": "rizhon-hall" }
  ]
}
```

## Battle JSON

Coordinates are background pixels, origin top-left, on the 1600x900 map.

```json
{
  "id": "telka-gate",
  "town": "telka",
  "spot": "gate",
  "background": "map.battle.telka.gate.bg",
  "width": 1600,
  "height": 900,
  "path": [[40, 450], [320, 450], [320, 220], [900, 220], [900, 640], [1500, 640]],
  "roadWidth": 54,
  "buildMargin": 72,
  "noBuild": [{ "x": 700, "y": 40, "w": 180, "h": 120 }],
  "water": [{ "x": 0, "y": 760, "w": 400, "h": 140 }],
  "mine": { "x": 1180, "y": 300 },
  "entrance": { "x": 40, "y": 450 },
  "exit": { "x": 1500, "y": 640 },
  "waves": 10
}
```

Placement rules:

- Tower center must be within `buildMargin` of the road polyline and farther than `roadWidth / 2` from the centerline.
- Footprint radius 22 must not overlap another tower, the mine, `noBuild`, or `water`.
- Enemies walk from `entrance` to `exit`.
- The hero walks on the road and within `buildMargin` of it.
- A tower needs a soldier from the roster. A barracks tower needs 3.

The march runs top to bottom: Rizhon, Telka Bib, Bat Yah, New Amsterdam, Bomboklat. Demo play stops after Telka Bib. Rizhon targets are Farms, Market, Town Hall. Telka Bib targets are Farms, Market, Barracks, Town Hall. The next town unlocks only after the previous Town Hall falls.

## Placeholder rule

If a key or file is missing, draw a shaded placeholder with terrain, trees, and silhouettes. Do not draw bare dots, circles, or a blank box.
