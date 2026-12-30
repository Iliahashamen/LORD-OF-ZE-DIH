import { describe, expect, it } from 'vitest';
import { Battle, type TowerLine } from '../src/td/battle';
import { battleTier, equipItem, freshCampaign, MARCH, recruitInTown, spotUnlocked, townConquered, townUnlocked, TOWN_TARGETS, type ConquestSave } from '../src/td/campaign';
import { placeCheck, pointOnPath, type BattleMap } from '../src/td/path';

const levelFiles = import.meta.glob('../src/td/levels/*.json', { eager: true }) as Record<string, { default: BattleMap }>;

const BUILD: TowerLine[] = ['ranged', 'magic', 'artillery', 'ranged', 'magic', 'artillery'];

function mapFor(battleId: string): BattleMap {
  const entry = levelFiles[`../src/td/levels/${battleId}.json`];
  if (!entry) throw new Error(`missing battle map ${battleId}`);
  return entry.default;
}

function pads(map: BattleMap): { x: number; y: number }[] {
  const found: { x: number; y: number }[] = [];
  for (let y = 40; y < map.height - 40; y += 28) {
    for (let x = 40; x < map.width - 40; x += 28) {
      if (placeCheck(map, x, y, found).ok) found.push({ x, y });
    }
  }
  return found;
}

function playRaid(save: ConquestSave, battleId: string): Battle {
  const map = mapFor(battleId);
  const battle = new Battle(map, save.faction, save.gold, save.gems, save.soldiers, save.equipped, battleTier(battleId), 'normal');
  const spots = pads(map);
  let built = 0;
  for (let step = 0; step < 24000 && !battle.result; step++) {
    while (built < spots.length && built < BUILD.length && battle.place(BUILD[built], spots[built].x, spots[built].y)) built += 1;
    for (const tower of battle.towers) {
      if (tower.level < 3 && battle.gold >= 60) battle.upgrade(tower.id);
    }
    if (battle.freeSoldiers().length === 0 && battle.gold >= 40) battle.recruit();
    if (battle.between > 0 && battle.towers.length >= 2) battle.callWave();
    const lead = [...battle.creeps].sort((a, b) => b.dist - a.dist)[0];
    if (lead) {
      const pos = pointOnPath(map.path, lead.dist);
      battle.moveHero(pos.x, pos.y);
      if ((lead.kind === 'boss' || lead.kind === 'tyrant') && battle.gems > 0) battle.castPower('rain', pos.x, pos.y);
      if (battle.hero.ability <= 0) battle.castAbility();
    }
    battle.tick(0.05);
  }
  return battle;
}

function settle(save: ConquestSave, battleId: string, battle: Battle): void {
  save.gold = Math.floor(battle.gold);
  save.gems = battle.gems;
  save.soldiers = battle.soldiers.filter((soldier) => soldier.alive);
  if (save.soldiers.length === 0) save.soldiers = [{ id: 1, rank: 1, alive: true }];
  if (battle.result === 'win' && !save.owned.includes(battleId)) save.owned.push(battleId);
}

describe('demo playthrough', () => {
  it('wins Rizhon and Telka Bib on Normal with a steady tower line', () => {
    const save = freshCampaign('humans');
    save.difficulty = 'normal';
    expect(equipItem(save, 'ring')).toBe(true);

    for (const town of ['rizhon', 'telka'] as const) {
      expect(townUnlocked(save, town)).toBe(true);
      const chain = TOWN_TARGETS[town];
      expect(chain.at(-1)?.endsWith('hall')).toBe(true);
      for (let index = 0; index < chain.length; index++) {
        const battleId = chain[index];
        expect(spotUnlocked(save, town, battleId)).toBe(true);
        if (index + 1 < chain.length) expect(spotUnlocked(save, town, chain[index + 1])).toBe(false);
        while (save.soldiers.length < 6 && recruitInTown(save)) {
          /* keep a small reserve before the next raid */
        }
        const battle = playRaid(save, battleId);
        expect(battle.wave).toBe(10);
        expect(battle.result, `${battleId} ended ${battle.result} on wave ${battle.wave} with ${battle.lives} lives`).toBe('win');
        settle(save, battleId, battle);
      }
      expect(townConquered(save, town)).toBe(true);
    }

    expect(townUnlocked(save, 'telka')).toBe(true);
    expect(save.owned).toEqual([...TOWN_TARGETS.rizhon, ...TOWN_TARGETS.telka]);
    expect(MARCH[0]).toBe('rizhon');
    expect(MARCH[1]).toBe('telka');
  }, 120_000);
});
