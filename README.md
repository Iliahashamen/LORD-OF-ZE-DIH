# LORD OF ZE DIH

Browser skirmish demo. Play: https://iliahashamen.github.io/LORD-OF-ZE-DIH/

`npm install` then `npm run dev`. Tests: `npm test`.

## How to play

1. Open the live link, press **Play**, and pick **Humans** or **Orcs**. The campaign opens in the town of **RIZHON**.
2. Click **Farm**, then click open grass to build. A ghost follows the cursor. Stay off wheat fields and other buildings.
3. Use the Camp panel to feed the squad, recruit soldiers, and buy items. Disabled buttons say why they cannot be used.
4. Press **Attack Farms**, pick your army, and fight. After a win, return to town, then press **Attack Castle**.
5. Drag to pan the town. Zoom with the mouse wheel or `+` / `-`. `Esc` cancels building placement.

The first visit shows a three-step hint. Use **Next** or **Skip**. Switch language with **EN** / **RU** on the main menu.

Farms and the Castle can also be opened with `?armyPrep=farms` and `?armyPrep=hall`.

## Art and credits

Battle sprites load from `public/assets/battle/manifest.json`. Change `root` to swap kits; keep the same relative files under that folder.

- Reiner's Tilesets by Reiner "Tiles" Prokein, https://www.reinerstilesets.de/. Battle units, walls, gatehouse, houses, wheat, ladders, banners, and RIZHON town art. Battle kit: `public/assets/battle/reiner/`. Town credits: `public/assets/campaign/CREDITS.md`.
- Battle and army portraits are muted crops of those Reiner unit sprites.
- Old Standard TT and Cormorant, SIL Open Font License 1.1. License texts live in `public/fonts/licenses/`.
- Three.js, MIT License, https://github.com/mrdoob/three.js

The in-game Credits screen repeats these notices. See `LICENSES` for the full third-party list.
