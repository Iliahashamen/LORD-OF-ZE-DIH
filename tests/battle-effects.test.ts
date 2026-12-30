import { describe, expect, it } from 'vitest';
import { demoBattle } from '../src/battle/demo';
import { BattleSim } from '../src/battle/sim';
import { battleLoot, resolveRelics } from '../src/battle/effects';
import type { BattleConfig, UnitKind } from '../src/battle/types';

function duel(items: string[], heroId: BattleConfig['hero']['id'] = 'king-pupsik'): BattleSim {
  const config = demoBattle('farms');
  config.hero = { ...config.hero, id: heroId, hp: 110, maxHp: 110 };
  config.items = items;
  config.playerSquads = [{
    id: 'p1',
    kind: 'warrior',
    soldiers: [{ id: 'p1-1', hp: 46, maxHp: 46 }],
  }];
  config.enemySquads = [{
    id: 'e1',
    kind: 'pawn',
    soldiers: [{ id: 'e1-1', hp: 80, maxHp: 80 }],
  }];
  const sim = new BattleSim(config);
  sim.deployAll();
  sim.orders.clear();
  const hero = sim.fighters.find((unit) => unit.kind === 'hero')!;
  const soldier = sim.fighters.find((unit) => unit.squadId === 'p1')!;
  const foe = sim.fighters.find((unit) => unit.side === 'enemy')!;
  hero.x = 10;
  hero.y = 10;
  soldier.x = 10;
  soldier.y = 11.2;
  foe.x = 10.7;
  foe.y = 10;
  return sim;
}

function hitOnce(sim: BattleSim, attackerKind: UnitKind, targetSide: 'player' | 'enemy'): number {
  const attacker = sim.fighters.find((unit) => unit.kind === attackerKind && (attackerKind === 'hero' || unit.side !== targetSide))!;
  const target = sim.fighters.find((unit) => unit.side === targetSide && unit.alive && unit !== attacker)!;
  const before = target.hp;
  attacker.cooldown = 0;
  for (const unit of sim.fighters) {
    if (unit !== attacker) unit.cooldown = 9;
  }
  sim.tick(0.05);
  return before - target.hp;
}

describe('hero abilities and relics in battle', () => {
  it('lets MEGA BIH SWORD raise the hero hit and BRACELET OF SOFTEN cut damage taken', () => {
    const bare = hitOnce(duel([]), 'hero', 'enemy');
    const armed = hitOnce(duel(['megaBihSword']), 'hero', 'enemy');
    expect(armed).toBeGreaterThan(bare);

    const open = duel([]);
    const guarded = duel(['braceletOfSoften']);
    const taken = (sim: BattleSim) => {
      const hero = sim.fighters.find((unit) => unit.kind === 'hero')!;
      const soldier = sim.fighters.find((unit) => unit.squadId === 'p1')!;
      const foe = sim.fighters.find((unit) => unit.side === 'enemy')!;
      soldier.x = 2;
      soldier.y = 2;
      foe.x = hero.x + 0.5;
      foe.y = hero.y;
      const before = hero.hp;
      foe.cooldown = 0;
      for (const unit of sim.fighters) {
        if (unit !== foe) unit.cooldown = 9;
      }
      sim.tick(0.05);
      return before - hero.hp;
    };
    const piled = (sim: BattleSim) => {
      let total = 0;
      for (let i = 0; i < 8; i++) total += taken(sim);
      return total;
    };
    const guardedHit = piled(guarded);
    const openHit = piled(open);
    expect(guardedHit).toBeGreaterThan(0);
    expect(guardedHit).toBeLessThan(openHit);
  });

  it('applies JACOBS KIPA armor and YABLAKA healing to the player line', () => {
    const bare = duel([]);
    const kipa = duel(['jacobsKipa']);
    const soldier = bare.fighters.find((unit) => unit.squadId === 'p1')!;
    const armored = kipa.fighters.find((unit) => unit.squadId === 'p1')!;
    const foe = bare.fighters.find((unit) => unit.side === 'enemy')!;
    const foeKipa = kipa.fighters.find((unit) => unit.side === 'enemy')!;
    foe.x = soldier.x + 0.5;
    foe.y = soldier.y;
    foeKipa.x = armored.x + 0.5;
    foeKipa.y = armored.y;
    const pawnHit = (sim: BattleSim) => {
      const soldier = sim.fighters.find((unit) => unit.squadId === 'p1')!;
      const hero = sim.fighters.find((unit) => unit.kind === 'hero')!;
      const enemy = sim.fighters.find((unit) => unit.side === 'enemy')!;
      hero.x = 2;
      hero.y = 2;
      enemy.x = soldier.x + 0.5;
      enemy.y = soldier.y;
      const before = soldier.hp;
      enemy.cooldown = 0;
      for (const unit of sim.fighters) {
        if (unit !== enemy) unit.cooldown = 9;
      }
      sim.tick(0.05);
      return before - soldier.hp;
    };
    const piledPawn = (sim: BattleSim) => {
      let total = 0;
      for (let i = 0; i < 8; i++) total += pawnHit(sim);
      return total;
    };
    const kipaHit = piledPawn(kipa);
    const bareHit = piledPawn(bare);
    expect(kipaHit).toBeGreaterThan(0);
    expect(kipaHit).toBeLessThan(bareHit);

    const config = demoBattle('farms');
    config.items = ['yablaka'];
    config.playerSquads = [{
      id: 'p1',
      kind: 'warrior',
      soldiers: [{ id: 'p1-1', hp: 20, maxHp: 46 }],
    }];
    const healed = new BattleSim(config);
    healed.deployAll();
    const unit = healed.fighters.find((fighter) => fighter.soldierId === 'p1-1')!;
    expect(unit.hp).toBeGreaterThan(Math.round(20 * 6.4 * 7.55));
    expect(unit.hp).toBeLessThanOrEqual(unit.maxHp);
  });

  it('rushes attack speed with KOKAYINA and then crashes', () => {
    const rush = duel(['kokayina']);
    const hero = rush.fighters.find((unit) => unit.kind === 'hero')!;
    hitOnce(rush, 'hero', 'enemy');
    const rushWait = hero.cooldown;

    const crash = duel(['kokayina']);
    crash.time = 9;
    const crashHero = crash.fighters.find((unit) => unit.kind === 'hero')!;
    hitOnce(crash, 'hero', 'enemy');
    expect(crashHero.cooldown).toBeGreaterThan(rushWait);
  });

  it('casts KING PUPSIK rally and heal, and ZAZI BAZAZI war cry', () => {
    const sim = duel([]);
    const soldier = sim.fighters.find((unit) => unit.squadId === 'p1')!;
    const foe = sim.fighters.find((unit) => unit.side === 'enemy')!;
    foe.x = soldier.x + 0.5;
    foe.y = soldier.y;
    const plain = hitOnce(sim, 'warrior', 'enemy');

    const rallied = duel([]);
    expect(rallied.castAbility(0)).toBe(true);
    const ralliedSoldier = rallied.fighters.find((unit) => unit.squadId === 'p1')!;
    const ralliedFoe = rallied.fighters.find((unit) => unit.side === 'enemy')!;
    ralliedFoe.x = ralliedSoldier.x + 0.5;
    ralliedFoe.y = ralliedSoldier.y;
    expect(hitOnce(rallied, 'warrior', 'enemy')).toBeGreaterThan(plain);

    const hurt = duel([]);
    const wounded = hurt.fighters.find((unit) => unit.squadId === 'p1')!;
    wounded.hp = 10;
    expect(hurt.castAbility(1)).toBe(true);
    expect(wounded.hp).toBeGreaterThan(10);

    const orc = duel([], 'zazi-bazazi');
    expect(orc.castAbility(0)).toBe(true);
    expect(orc.abilityCooldowns[0]).toBeGreaterThan(0);
  });

  it('drops equipped relics when the hero dies and pays RING OF JU loot on a win', () => {
    expect(resolveRelics(['ring', 'megaBihSword'])).toEqual(['ringOfJu', 'megaBihSword']);
    expect(battleLoot(24, ['ringOfJu'], true)).toBe(30);
    expect(battleLoot(24, ['ringOfJu'], false)).toBe(0);

    const config = demoBattle('farms');
    config.items = ['megaBihSword', 'braceletOfSoften'];
    config.enemySquads = [];
    const sim = new BattleSim(config);
    sim.deployAll();
    const hero = sim.fighters.find((unit) => unit.kind === 'hero')!;
    hero.hp = 0;
    hero.alive = false;
    sim.tick(0.05);
    expect(sim.result?.won).toBe(true);
    expect(sim.result?.itemsLost).toEqual(['megaBihSword', 'braceletOfSoften']);
    expect(sim.result?.lootGold).toBe(24);
  });
});
