import { describe, expect, it } from 'vitest';
import { demoBattle } from '../src/battle/demo';
import { buildBattleConfig } from '../src/data/battleConfig';
import { defaultHeroId } from '../src/data/heroes';
import { demoContext, openSession, tryFight } from '../src/army-prep/state';
import { freshCampaign } from '../src/campaign/state';
import { armyPrepContext } from '../src/campaign/hooks';
import { facing8, tileToWorld, worldToTile } from '../src/render/projection';
import { battleMapFor } from '../src/battle/maps';
import { BattleSim, formationSlots } from '../src/battle/sim';

function pressAttack(sim: BattleSim): void {
  const foe = sim.fighters.find((unit) => unit.side === 'enemy' && unit.alive);
  if (!foe) return;
  for (const id of sim.playerSquadIds()) {
    sim.select(id);
    sim.orderAttack(foe.squadId);
  }
}

describe('top-down battle', () => {
  it('round-trips the square camera and keeps eight facings', () => {
    const view = tileToWorld(5, 2);
    const world = worldToTile(view.x, view.y);
    expect(view.x).toBe(5 * 48 + 24);
    expect(view.y).toBe(2 * 48 + 24);
    expect(world.x).toBeCloseTo(5);
    expect(world.y).toBeCloseTo(2);
    expect(facing8(1, 0)).toBe(0);
    expect(facing8(-1, 0)).toBe(4);
  });

  it('forms a line and a block', () => {
    expect(formationSlots(5, 'line', 0)).toHaveLength(5);
    expect(formationSlots(4, 'block', 2)).toHaveLength(4);
  });

  it('holds player squads until ordered and lets enemies advance slowly', () => {
    const sim = new BattleSim(demoBattle('farms'));
    expect(sim.fighters.some((unit) => unit.side === 'player')).toBe(false);
    const enemyStart = sim.fighters.filter((unit) => unit.side === 'enemy');
    const enemyY = enemyStart.reduce((sum, unit) => sum + unit.y, 0) / enemyStart.length;
    for (let i = 0; i < 90; i++) sim.tick(0.05);
    const held = sim.fighters.filter((unit) => unit.side === 'enemy' && unit.alive);
    const heldY = held.reduce((sum, unit) => sum + unit.y, 0) / held.length;
    expect(heldY).toBeCloseTo(enemyY, 1);
    sim.deployAll();
    const start = sim.fighters.filter((unit) => unit.side === 'player' && (unit.kind === 'warrior' || unit.kind === 'pawn'));
    const startY = start.reduce((sum, unit) => sum + unit.y, 0) / start.length;
    for (let i = 0; i < 90; i++) sim.tick(0.05);
    const stillHeld = sim.fighters.filter((unit) => unit.side === 'enemy' && unit.alive);
    expect(stillHeld.reduce((sum, unit) => sum + unit.y, 0) / stillHeld.length).toBeCloseTo(enemyY, 1);
    for (let i = 0; i < 320; i++) sim.tick(0.05);
    const later = sim.fighters.filter((unit) => unit.alive && unit.side === 'player' && (unit.kind === 'warrior' || unit.kind === 'pawn'));
    const laterY = later.reduce((sum, unit) => sum + unit.y, 0) / later.length;
    const enemyLater = sim.fighters.filter((unit) => unit.side === 'enemy' && unit.alive);
    const enemyLaterY = enemyLater.reduce((sum, unit) => sum + unit.y, 0) / enemyLater.length;
    expect(Math.abs(laterY - startY)).toBeLessThan(1.2);
    expect(enemyLaterY).toBeGreaterThan(enemyY + 0.6);
    expect(enemyLaterY).toBeLessThan(enemyY + 3.2);
  });

  it('ships a wall and gate on the Town Hall map', () => {
    const map = battleMapFor('hall');
    expect(map.obstacles.some((item) => item.kind === 'wall')).toBe(true);
    expect(map.obstacles.some((item) => item.kind === 'gate')).toBe(true);
    expect(map.obstacles.some((item) => item.kind === 'hall')).toBe(true);
    const wallYs = new Set(map.obstacles.filter((item) => item.kind === 'wall' || item.kind === 'tower' || item.kind === 'gate').map((item) => item.y));
    expect(wallYs.size).toBe(1);
    expect(map.obstacles.filter((item) => item.kind === 'gate').every((item) => item.x === 15 || item.x === 16)).toBe(true);
  });

  it('lets a first-time default army win Farms without extra orders', () => {
    const fight = tryFight(openSession('farms', demoContext('humans')));
    expect(fight.battle).toBeTruthy();
    const built = fight.battle!;
    const sim = new BattleSim({
      districtId: 'farms',
      playerSquads: built.playerSquads.map((squad) => ({ id: squad.id, kind: squad.kind, soldiers: squad.soldiers })),
      enemySquads: built.enemySquads.map((squad) => ({ id: squad.id, kind: squad.kind, soldiers: squad.soldiers })),
      hero: { id: 'king-pupsik', name: built.hero.name, hp: built.hero.hp, maxHp: built.hero.maxHp },
      items: [],
      map: battleMapFor('farms'),
    });
    sim.deployAll();
    for (let i = 0; i < 20000 && !sim.result; i++) {
      if (i % 16 === 0) pressAttack(sim);
      sim.tick(0.05);
    }
    expect(sim.result?.won).toBe(true);
    expect(sim.result?.duration).toBeLessThan(900);

    const campaign = freshCampaign('humans');
    const prep = tryFight(openSession('farms', armyPrepContext(campaign, 'humans')));
    expect(prep.loadout?.squads).toHaveLength(3);
    const campaignBattle = buildBattleConfig(prep.loadout!, 'humans');
    const campaignSim = new BattleSim({
      districtId: 'farms',
      playerSquads: campaignBattle.playerSquads.map((squad) => ({ id: squad.id, kind: squad.kind, soldiers: squad.soldiers })),
      enemySquads: campaignBattle.enemySquads.map((squad) => ({ id: squad.id, kind: squad.kind, soldiers: squad.soldiers })),
      hero: { id: 'king-pupsik', name: campaignBattle.hero.name, hp: campaignBattle.hero.hp, maxHp: campaignBattle.hero.maxHp },
      items: [],
      map: battleMapFor('farms'),
    });
    campaignSim.deployAll();
    for (let i = 0; i < 20000 && !campaignSim.result; i++) {
      if (i % 16 === 0) pressAttack(campaignSim);
      campaignSim.tick(0.05);
    }
    expect(campaignSim.result?.won).toBe(true);
    expect(campaignSim.result?.duration).toBeLessThan(900);
    expect(defaultHeroId('humans')).toBe('kingPupsik');
  }, 30000);

  it('lets a scripted army win Farms and reports the result contract', () => {
    const sim = new BattleSim(demoBattle('farms'));
    sim.deployAll();
    sim.select('p1');
    sim.orderAttack('e2');
    sim.select('p2');
    sim.orderAttack('e1');
    sim.select('hero');
    sim.orderAttack('e2');
    for (let i = 0; i < 9000 && !sim.result; i++) {
      if (i % 16 === 0) pressAttack(sim);
      sim.tick(0.05);
    }
    expect(sim.result?.won).toBe(true);
    expect(sim.result?.duration).toBeGreaterThan(210);
    expect(sim.result?.duration).toBeLessThan(420);
    expect(sim.result?.districtId).toBe('farms');
    expect(sim.result?.lootGold).toBe(30);
    expect(sim.result?.survivors.length).toBeGreaterThan(0);
    expect(Array.isArray(sim.result?.lostSoldiers)).toBe(true);
    expect(sim.result?.itemsLost).toEqual([]);
  });

  it('flies archer arrows and opens the Castle gate after enough hits', () => {
    const farms = new BattleSim(demoBattle('farms'));
    farms.deployAll();
    const archer = farms.fighters.find((unit) => unit.kind === 'archer' && unit.side === 'player')!;
    const foe = farms.fighters.find((unit) => unit.side === 'enemy')!;
    for (const unit of farms.fighters) {
      unit.x = 2;
      unit.y = 2;
      unit.cooldown = 9;
    }
    archer.x = 10;
    archer.y = 12;
    foe.x = 10;
    foe.y = 9.2;
    archer.cooldown = 0;
    farms.orders.clear();
    farms.tick(0.05);
    expect(farms.shots.length).toBeGreaterThan(0);
    const hp = foe.hp;
    for (let i = 0; i < 20; i++) farms.tick(0.05);
    expect(foe.hp).toBeLessThan(hp);

    const castle = new BattleSim(demoBattle('hall'));
    castle.deployAll();
    expect(castle.gateOpen).toBe(false);
    const bash = castle.fighters.find((unit) => unit.side === 'player' && unit.kind === 'warrior')!;
    bash.x = 15.5;
    bash.y = 9.1;
    bash.cooldown = 0;
    castle.gateHp = 2;
    castle.tick(0.05);
    expect(castle.gateOpen).toBe(true);
    expect(castle.gateCollapsed).toBe(true);
    expect(castle.fx.some((fx) => fx.kind === 'debris')).toBe(true);
  });

  it('collapses the castle gate once it drops to low HP', () => {
    const castle = new BattleSim(demoBattle('hall'));
    castle.deployAll();
    const bash = castle.fighters.find((unit) => unit.side === 'player' && unit.kind === 'warrior')!;
    bash.x = 15.5;
    bash.y = 9.1;
    bash.cooldown = 0;
    castle.gateHp = castle.gateMaxHp * 0.35 + 1;
    castle.tick(0.05);
    expect(castle.gateCollapsed).toBe(true);
    expect(castle.gateOpen).toBe(false);
    expect(castle.fx.some((fx) => fx.kind === 'debris' || fx.kind === 'dust')).toBe(true);
  });

  it('sends castle pawns up more than one ladder and keeps climbers inside', () => {
    const sim = new BattleSim(demoBattle('hall'));
    sim.deployAll();
    sim.select('p3');
    sim.orderMove(8, 9.2);
    sim.select('p1');
    sim.orderMove(15.5, 9.4);
    for (let i = 0; i < 900; i++) sim.tick(0.05);
    const pawns = sim.fighters.filter((unit) => unit.side === 'player' && unit.kind === 'pawn' && unit.alive);
    const ladders = new Set(pawns.map((unit) => Math.round(unit.ladderX || unit.x)));
    expect(ladders.size).toBeGreaterThan(1);
    const inside = pawns.filter((unit) => unit.breached || unit.y < 8);
    expect(inside.length).toBeGreaterThan(0);
    const melee = sim.fighters.filter((unit) => unit.side === 'player' && unit.alive && (unit.kind === 'warrior' || unit.kind === 'lancer' || unit.kind === 'hero'));
    const piled = melee.filter((unit) => Math.hypot(unit.x - 15.5, unit.y - 8) < 0.7);
    expect(piled.length).toBeLessThan(melee.length);
  });

  it('walks attackers through the open castle gate', () => {
    const sim = new BattleSim(demoBattle('hall'));
    sim.deployAll();
    sim.gateHp = 0;
    sim.gateOpen = true;
    for (const squadId of sim.playerSquadIds()) {
      sim.select(squadId);
      sim.orderMove(15.5, 6.4);
    }
    for (let i = 0; i < 700; i++) sim.tick(0.05);
    const crossed = sim.fighters.filter((unit) => unit.side === 'player' && unit.alive && unit.y < 7.6);
    expect(crossed.length).toBeGreaterThan(4);
  });

  it('burns and collapses the castle hall before the victory screen', () => {
    const sim = new BattleSim(demoBattle('hall'));
    sim.gateOpen = true;
    sim.gateCollapsed = true;
    for (const unit of sim.fighters) {
      if (unit.side === 'enemy') {
        unit.alive = false;
        unit.hp = 0;
        unit.fade = 0;
      }
    }
    sim.tick(0.05);
    expect(sim.finaleActive).toBe(true);
    expect(sim.result).toBeNull();
    expect(sim.fx.some((fx) => fx.kind === 'fire')).toBe(true);
    for (let i = 0; i < 50; i++) sim.tick(0.05);
    expect(sim.finale).toBeGreaterThan(2.3);
    expect(sim.fx.some((fx) => fx.kind === 'debris' || fx.kind === 'smoke')).toBe(true);
    for (let i = 0; i < 80 && !sim.result; i++) sim.tick(0.05);
    expect(sim.result?.won).toBe(true);
    expect(sim.fx.some((fx) => fx.kind === 'firework') || sim.finale >= 3.15).toBe(true);
  });

  it('lets soldiers destroy the castle hall and start the finale', () => {
    const sim = new BattleSim(demoBattle('hall'));
    sim.deployAll();
    sim.gateOpen = true;
    const bash = sim.fighters.find((unit) => unit.side === 'player' && unit.kind === 'warrior')!;
    bash.x = 15.5;
    bash.y = 4.1;
    bash.cooldown = 0;
    sim.hallHp = 2;
    for (const foe of sim.fighters) {
      if (foe.side === 'enemy') {
        foe.x = 2;
        foe.y = 2;
      }
    }
    sim.tick(0.05);
    expect(sim.hallHp).toBe(0);
    expect(sim.finaleActive).toBe(true);
    expect(sim.result).toBeNull();
  });

  it('lets a scripted army win the Castle in about eight minutes', () => {
    const sim = new BattleSim(demoBattle('hall'));
    sim.deployAll();
    for (let i = 0; i < 20000 && !sim.result; i++) {
      if (i % 16 === 0) pressAttack(sim);
      sim.tick(0.05);
    }
    expect(sim.result?.won).toBe(true);
    expect(sim.result?.duration).toBeGreaterThan(420);
    expect(sim.result?.duration).toBeLessThan(800);
    expect(sim.result?.lootGold).toBeGreaterThan(0);
    expect(sim.result?.lostSoldiers.length).toBeGreaterThanOrEqual(0);
  }, 20000);

  it('knocks a struck soldier back and drops a fallen body', () => {
    const sim = new BattleSim(demoBattle('farms'));
    sim.deployAll();
    const lancer = sim.fighters.find((unit) => unit.side === 'player' && unit.kind === 'lancer')!;
    const foe = sim.fighters.find((unit) => unit.side === 'enemy' && unit.alive)!;
    lancer.x = 12;
    lancer.y = 12;
    foe.x = 13.1;
    foe.y = 12;
    foe.hp = 1;
    lancer.cooldown = 0;
    for (const other of sim.fighters) {
      if (other.side === 'enemy' && other.id !== foe.id) {
        other.x = 2;
        other.y = 2;
      }
    }
    sim.orders.clear();
    const before = foe.x;
    sim.tick(0.05);
    expect(foe.alive).toBe(false);
    expect(foe.knockX).toBeGreaterThan(0);
    for (let i = 0; i < 8; i++) sim.tick(0.05);
    expect(foe.x).toBeGreaterThan(before);
    expect(foe.fade).toBeLessThan(1);
    expect(foe.fade).toBeGreaterThan(0.5);
  });

  it('does not advance the fight while paused', () => {
    const sim = new BattleSim(demoBattle('farms'));
    sim.paused = true;
    sim.tick(1);
    expect(sim.time).toBe(0);
  });
});
