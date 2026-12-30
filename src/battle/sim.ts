import { facing8 } from '../render/projection';
import { lootFor } from './maps';
import type { BattleConfig, BattleResult, BattleSquad, Formation, Side, UnitKind } from './types';

export interface Fighter {
  id: string;
  squadId: string;
  soldierId: string;
  side: Side;
  kind: UnitKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  facing: number;
  cooldown: number;
  alive: boolean;
  hurt: number;
  moving: boolean;
  swing: number;
  fade: number;
}

interface Order {
  x: number;
  y: number;
  target: string | null;
}

const STATS: Record<UnitKind, { damage: number; range: number; speed: number; cooldown: number }> = {
  pawn: { damage: 5, range: 1.15, speed: 2.4, cooldown: 0.7 },
  warrior: { damage: 8, range: 1.2, speed: 2.1, cooldown: 0.75 },
  archer: { damage: 7, range: 4.2, speed: 2.2, cooldown: 0.9 },
  lancer: { damage: 11, range: 1.35, speed: 2.8, cooldown: 0.85 },
  monk: { damage: 3, range: 3.2, speed: 2, cooldown: 1 },
  hero: { damage: 14, range: 1.4, speed: 2.3, cooldown: 0.65 },
  boss: { damage: 16, range: 1.6, speed: 1.6, cooldown: 0.9 },
};

export function formationOf(kind: UnitKind, formation?: Formation): Formation {
  return formation ?? (kind === 'archer' || kind === 'monk' ? 'line' : 'block');
}

export function formationSlots(count: number, formation: Formation, facing: number): { x: number; y: number }[] {
  const cols = formation === 'line' ? Math.max(1, count) : Math.ceil(Math.sqrt(count));
  const angle = (facing * Math.PI) / 4;
  const fx = Math.cos(angle);
  const fy = Math.sin(angle);
  const slots: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    const col = formation === 'line' ? i - (count - 1) / 2 : (i % cols) - (cols - 1) / 2;
    const row = formation === 'line' ? 0 : Math.floor(i / cols);
    slots.push({ x: -fy * col * 0.7 - fx * row * 0.7, y: fx * col * 0.7 - fy * row * 0.7 });
  }
  return slots;
}

export class BattleSim {
  readonly config: BattleConfig;
  readonly fighters: Fighter[] = [];
  readonly orders = new Map<string, Order>();
  readonly fx: { x: number; y: number; life: number; kind: 'dust' | 'blood' }[] = [];
  readonly marks: { x: number; y: number; life: number }[] = [];
  selected = '';
  paused = false;
  time = 0;
  result: BattleResult | null = null;
  abilityReady = 0;

  constructor(config: BattleConfig) {
    this.config = config;
    this.spawn(config.playerSquads, 'player', 4);
    this.fighters.push({
      id: 'hero',
      squadId: 'hero',
      soldierId: config.hero.id,
      side: 'player',
      kind: 'hero',
      x: 3.2,
      y: 12,
      hp: config.hero.hp,
      maxHp: config.hero.maxHp,
      facing: 0,
      cooldown: 0,
      alive: config.hero.hp > 0,
      hurt: 0,
      moving: false,
      swing: 0,
      fade: 1,
    });
    this.orders.set('hero', { x: 8, y: 12, target: null });
    this.spawn(config.enemySquads, 'enemy', 26);
    this.selected = config.playerSquads[0]?.id ?? 'hero';
  }

  playerSquadIds(): string[] {
    const ids = this.config.playerSquads.map((squad) => squad.id).filter((id) => this.aliveIn(id));
    if (this.fighters.some((unit) => unit.squadId === 'hero' && unit.alive)) ids.push('hero');
    return ids;
  }

  select(squadId: string): void {
    if (this.playerSquadIds().includes(squadId)) this.selected = squadId;
  }

  orderMove(x: number, y: number): void {
    if (!this.selected) return;
    this.orders.set(this.selected, { x, y, target: null });
    this.marks.push({ x, y, life: 0.8 });
  }

  orderAttack(squadId: string): void {
    if (!this.selected) return;
    const foe = this.fighters.find((unit) => unit.squadId === squadId && unit.side === 'enemy' && unit.alive);
    if (!foe) return;
    this.orders.set(this.selected, { x: foe.x, y: foe.y, target: squadId });
  }

  castAbility(): void {
    const hero = this.fighters.find((unit) => unit.squadId === 'hero' && unit.alive);
    if (!hero || this.abilityReady > 0 || this.result) return;
    this.abilityReady = 8;
    for (const foe of this.fighters) {
      if (foe.side !== 'enemy' || !foe.alive) continue;
      if (Math.hypot(foe.x - hero.x, foe.y - hero.y) > 3.2) continue;
      foe.hp -= 18;
      foe.hurt = 0.25;
      this.fx.push({ x: foe.x, y: foe.y, life: 0.3, kind: 'blood' });
      if (foe.hp <= 0) {
        foe.hp = 0;
        foe.alive = false;
        foe.fade = 1;
      }
    }
  }

  tick(dt: number): void {
    if (this.paused || this.result) return;
    this.time += dt;
    this.abilityReady = Math.max(0, this.abilityReady - dt);
    this.thinkEnemy();
    for (const squadId of this.orders.keys()) this.steer(squadId, dt);
    for (const unit of this.fighters) {
      if (!unit.alive) {
        unit.fade = Math.max(0, unit.fade - dt * 1.6);
        continue;
      }
      unit.cooldown = Math.max(0, unit.cooldown - dt);
      unit.hurt = Math.max(0, unit.hurt - dt);
      unit.swing = Math.max(0, unit.swing - dt);
      this.act(unit);
    }
    for (const fx of this.fx) fx.life -= dt;
    for (const mark of this.marks) mark.life -= dt;
    this.fx.splice(0, this.fx.length, ...this.fx.filter((fx) => fx.life > 0));
    this.marks.splice(0, this.marks.length, ...this.marks.filter((mark) => mark.life > 0));
    const enemyLeft = this.fighters.some((unit) => unit.side === 'enemy' && unit.alive);
    const playerLeft = this.fighters.some((unit) => unit.side === 'player' && unit.alive);
    if (!enemyLeft || !playerLeft) this.result = this.buildResult(!enemyLeft && playerLeft);
  }

  private spawn(squads: BattleSquad[], side: Side, originX: number): void {
    squads.forEach((squad, squadIndex) => {
      const slots = formationSlots(squad.soldiers.length, formationOf(squad.kind, squad.formation), side === 'player' ? 0 : 4);
      squad.soldiers.forEach((soldier, index) => {
        const slot = slots[index] ?? { x: 0, y: 0 };
        this.fighters.push({
          id: `${squad.id}:${soldier.id}`,
          squadId: squad.id,
          soldierId: soldier.id,
          side,
          kind: squad.kind,
          x: originX + slot.x,
          y: 6 + squadIndex * 2.4 + slot.y,
          hp: soldier.hp,
          maxHp: soldier.maxHp,
          facing: side === 'player' ? 0 : 4,
          cooldown: 0,
          alive: soldier.hp > 0,
          hurt: 0,
          moving: false,
          swing: 0,
          fade: 1,
        });
      });
      this.orders.set(squad.id, { x: originX + (side === 'player' ? 5 : -5), y: 6 + squadIndex * 2.4, target: null });
    });
  }

  private aliveIn(squadId: string): boolean {
    return this.fighters.some((unit) => unit.squadId === squadId && unit.alive);
  }

  private thinkEnemy(): void {
    const enemyIds = [...new Set(this.fighters.filter((unit) => unit.side === 'enemy' && unit.alive).map((unit) => unit.squadId))];
    for (const squadId of enemyIds) {
      const members = this.fighters.filter((unit) => unit.squadId === squadId && unit.alive);
      const cx = members.reduce((sum, unit) => sum + unit.x, 0) / members.length;
      const cy = members.reduce((sum, unit) => sum + unit.y, 0) / members.length;
      let best: Fighter | null = null;
      let bestDist = Infinity;
      for (const unit of this.fighters) {
        if (unit.side !== 'player' || !unit.alive) continue;
        const dist = Math.hypot(unit.x - cx, unit.y - cy);
        if (dist < bestDist) {
          best = unit;
          bestDist = dist;
        }
      }
      if (best) this.orders.set(squadId, { x: best.x, y: best.y, target: best.squadId });
    }
  }

  private steer(squadId: string, dt: number): void {
    const order = this.orders.get(squadId);
    const members = this.fighters.filter((unit) => unit.squadId === squadId && unit.alive);
    if (!order || !members.length) return;
    const cx = members.reduce((sum, unit) => sum + unit.x, 0) / members.length;
    const cy = members.reduce((sum, unit) => sum + unit.y, 0) / members.length;
    let tx = order.x;
    let ty = order.y;
    if (order.target) {
      const foes = this.fighters.filter((unit) => unit.squadId === order.target && unit.alive);
      if (!foes.length) return;
      tx = foes.reduce((sum, unit) => sum + unit.x, 0) / foes.length;
      ty = foes.reduce((sum, unit) => sum + unit.y, 0) / foes.length;
    }
    const dx = tx - cx;
    const dy = ty - cy;
    const dist = Math.hypot(dx, dy);
    const facing = facing8(dx, dy, members[0].facing);
    const slots = formationSlots(members.length, formationOf(members[0].kind), facing);
    const speed = Math.min(...members.map((unit) => STATS[unit.kind].speed));
    const hold = order.target ? Math.min(...members.map((unit) => STATS[unit.kind].range)) * 0.72 : 0.3;
    const step = dist > hold ? Math.min(dist - hold, speed * dt) : 0;
    const nx = dist > 0 ? cx + (dx / dist) * step : cx;
    const ny = dist > 0 ? cy + (dy / dist) * step : cy;
    members.forEach((unit, index) => {
      const slot = slots[index] ?? { x: 0, y: 0 };
      const mx = nx + slot.x - unit.x;
      const my = ny + slot.y - unit.y;
      const md = Math.hypot(mx, my);
      unit.moving = md > 0.04;
      if (md > 0.02) {
        const walk = Math.min(md, STATS[unit.kind].speed * dt * 1.2);
        unit.x += (mx / md) * walk;
        unit.y += (my / md) * walk;
        unit.facing = facing8(mx, my, unit.facing);
      }
      this.bump(unit);
    });
  }

  private bump(unit: Fighter): void {
    for (const other of this.fighters) {
      if (other.id === unit.id || !other.alive) continue;
      const dx = unit.x - other.x;
      const dy = unit.y - other.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0 && dist < 0.42) {
        unit.x += (dx / dist) * 0.03;
        unit.y += (dy / dist) * 0.03;
      }
    }
    for (const block of this.config.map.obstacles) {
      if (block.kind === 'gate') continue;
      const dx = unit.x - block.x;
      const dy = unit.y - block.y;
      const dist = Math.hypot(dx, dy);
      const radius = block.kind === 'wall' ? 0.7 : 0.85;
      if (dist < radius) {
        const push = dist < 0.05 ? 1 : (radius - dist) / Math.max(dist, 0.05);
        unit.x += (dx || 0.1) * push;
        unit.y += dy * push;
      }
    }
    unit.x = Math.max(1, Math.min(this.config.map.width - 1, unit.x));
    unit.y = Math.max(1, Math.min(this.config.map.height - 1, unit.y));
  }

  private act(unit: Fighter): void {
    if (unit.kind === 'monk' && unit.cooldown <= 0) {
      const ally = this.fighters
        .filter((other) => other.side === unit.side && other.alive && other.hp < other.maxHp && Math.hypot(other.x - unit.x, other.y - unit.y) <= STATS.monk.range)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (ally) {
        ally.hp = Math.min(ally.maxHp, ally.hp + 8);
        unit.cooldown = STATS.monk.cooldown;
        this.fx.push({ x: ally.x, y: ally.y, life: 0.3, kind: 'dust' });
      }
    }
    let target: Fighter | null = null;
    let best = Infinity;
    for (const foe of this.fighters) {
      if (foe.side === unit.side || !foe.alive) continue;
      const dist = Math.hypot(foe.x - unit.x, foe.y - unit.y);
      if (dist < best) {
        best = dist;
        target = foe;
      }
    }
    if (!target || unit.cooldown > 0 || best > STATS[unit.kind].range) return;
    if (unit.kind === 'archer' && best < 1.5) return;
    unit.facing = facing8(target.x - unit.x, target.y - unit.y, unit.facing);
    const charge = unit.kind === 'lancer' && best > 0.9 ? 1.35 : 1;
    target.hp -= STATS[unit.kind].damage * charge;
    target.hurt = 0.2;
    unit.cooldown = STATS[unit.kind].cooldown;
    unit.swing = 0.22;
    this.fx.push({ x: target.x, y: target.y, life: 0.28, kind: 'blood' });
    this.fx.push({ x: target.x, y: target.y, life: 0.2, kind: 'dust' });
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.fade = 1;
    }
  }

  private buildResult(won: boolean): BattleResult {
    const lostSoldiers: string[] = [];
    const survivors: BattleSquad[] = this.config.playerSquads.map((squad) => {
      const soldiers = squad.soldiers.flatMap((soldier) => {
        const fighter = this.fighters.find((unit) => unit.soldierId === soldier.id && unit.squadId === squad.id);
        if (!fighter || !fighter.alive) {
          lostSoldiers.push(soldier.id);
          return [];
        }
        return [{ ...soldier, hp: fighter.hp }];
      });
      return { ...squad, soldiers };
    }).filter((squad) => squad.soldiers.length > 0);
    const hero = this.fighters.find((unit) => unit.squadId === 'hero');
    const heroDown = !hero?.alive;
    if (heroDown) lostSoldiers.push(this.config.hero.id);
    return {
      districtId: this.config.districtId,
      won,
      survivors,
      lostSoldiers,
      lootGold: won ? lootFor(this.config.districtId) : 0,
      itemsLost: heroDown ? [...this.config.items] : [],
    };
  }
}
