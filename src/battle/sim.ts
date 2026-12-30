import { facing8 } from '../render/projection';
import type { Ability } from '../data/types';
import {
  auraAttackSpeedMul,
  auraDamageMul,
  auraHealMul,
  auraRangeMul,
  auraSpeedMul,
  battleLoot,
  heroAbilities,
  heroIncoming,
  heroOutgoing,
  itemsLostOnDeath,
  kokayinaSpeed,
  playerArmor,
  resolveHeroId,
  resolveRelics,
  strikeDamage,
  yablakaHeal,
  KIND_ARMOR,
} from './effects';
import { CASTLE_FINALE_SECONDS, CASTLE_GATE_HP, CASTLE_HALL, CASTLE_HALL_HP, CASTLE_LADDER_X, CASTLE_WALL_Y, lootFor } from './maps';
import type { BattleConfig, BattleResult, BattleSquad, Formation, Side, UnitKind } from './types';
import type { HeroId, RelicId } from '../data/types';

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
  climb: number;
  ladderX: number;
  breached: boolean;
  knockX: number;
  knockY: number;
}

export interface ArrowShot {
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  damage: number;
  targetId: string;
}

export interface BattleFx {
  x: number;
  y: number;
  life: number;
  kind: 'dust' | 'flash' | 'spark' | 'debris' | 'fire' | 'smoke' | 'firework';
  vx?: number;
  vy?: number;
}

interface Order {
  x: number;
  y: number;
  target: string | null;
}

interface ReserveSquad {
  id: string;
  kind: UnitKind;
  soldiers: { id: string; hp: number; maxHp: number }[];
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

/** Stretch a first-try fight toward five minutes on Farms and eight at the Castle. */
export const BATTLE_PACE = {
  hp: 6.4,
  damage: 1,
  cooldown: 1.85,
  speed: 0.36,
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

function pacedHp(hp: number): number {
  return Math.max(1, Math.round(hp * BATTLE_PACE.hp));
}

export class BattleSim {
  readonly config: BattleConfig;
  readonly fighters: Fighter[] = [];
  readonly orders = new Map<string, Order>();
  readonly fx: BattleFx[] = [];
  readonly shots: ArrowShot[] = [];
  readonly marks: { x: number; y: number; life: number }[] = [];
  selected = '';
  selection: string[] = [];
  readonly reserves: ReserveSquad[] = [];
  deployGhost: { squadId: string; x: number; y: number } | null = null;
  paused = false;
  time = 0;
  result: BattleResult | null = null;
  /** Seconds until the first hero ability is ready. Kept for the battle HUD. */
  abilityReady = 0;
  readonly abilityCooldowns: number[] = [];
  readonly heroId: HeroId | null;
  readonly relics: RelicId[];
  gateHp = CASTLE_GATE_HP;
  gateMaxHp = CASTLE_GATE_HP;
  gateOpen = true;
  gateCollapsed = false;
  gateCollapse = 0;
  hallHp = CASTLE_HALL_HP;
  hallMaxHp = CASTLE_HALL_HP;
  finale = 0;
  finaleActive = false;
  shake = 0;
  private combatTime = 0;
  private rallyLeft = 0;
  private rallyMul = 1;
  private cryLeft = 0;
  private cryMul = 1;
  private rainLeft = 0;
  private rainTick = 0;
  private rainPower = 0;
  private rainX = 0;
  private rainY = 0;

  constructor(config: BattleConfig) {
    this.config = config;
    this.heroId = resolveHeroId(config.hero.id);
    this.relics = resolveRelics(config.items);
    this.abilityCooldowns = heroAbilities(this.heroId).map(() => 0);
    this.gateOpen = config.map.id !== 'hall';
    this.gateCollapsed = this.gateOpen;
    for (const squad of config.playerSquads) {
      this.reserves.push({
        id: squad.id,
        kind: squad.kind,
        soldiers: squad.soldiers.filter((soldier) => soldier.hp > 0).map((soldier) => ({ ...soldier })),
      });
    }
    if (config.hero.hp > 0) {
      this.reserves.push({
        id: 'hero',
        kind: 'hero',
        soldiers: [{ id: config.hero.id, hp: config.hero.hp, maxHp: config.hero.maxHp }],
      });
    }
    this.spawn(config.enemySquads, 'enemy', config.map.id === 'hall' ? 6.2 : 11);
    const stretch = this.hpStretch();
    for (const unit of this.fighters) {
      unit.hp = Math.max(1, Math.round(unit.hp * stretch));
      unit.maxHp = Math.max(1, Math.round(unit.maxHp * stretch));
    }
    this.selected = '';
    this.selection = [];
  }

  rosterIds(): string[] {
    const ids = this.config.playerSquads.map((squad) => squad.id);
    ids.push('hero');
    return ids;
  }

  playerSquadIds(): string[] {
    return this.rosterIds().filter((id) => this.aliveIn(id));
  }

  reserveCount(squadId: string): number {
    return this.reserves.find((squad) => squad.id === squadId)?.soldiers.length ?? 0;
  }

  heroOnField(): boolean {
    return this.fighters.some((unit) => unit.squadId === 'hero' && unit.alive);
  }

  inDeployZone(x: number, y: number): boolean {
    const map = this.config.map;
    return x >= 1.4 && x <= map.width - 1.4 && y >= map.height - 7.6 && y <= map.height - 1.1;
  }

  select(squadId: string): void {
    if (!this.rosterIds().includes(squadId)) return;
    this.selected = squadId;
    this.selection = this.aliveIn(squadId) ? [squadId] : [];
  }

  selectMany(squadIds: string[]): void {
    const ids = squadIds.filter((id) => this.aliveIn(id));
    this.selection = ids;
    this.selected = ids[0] ?? this.selected;
  }

  selectBox(x0: number, y0: number, x1: number, y1: number): void {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const ids = [...new Set(this.fighters
      .filter((unit) => unit.side === 'player' && unit.alive && unit.x >= minX && unit.x <= maxX && unit.y >= minY && unit.y <= maxY)
      .map((unit) => unit.squadId))];
    if (ids.length) this.selectMany(ids);
  }

  deploy(squadId: string, x: number, y: number): boolean {
    if (!this.inDeployZone(x, y)) return false;
    const reserve = this.reserves.find((squad) => squad.id === squadId);
    const live = this.fighters.filter((unit) => unit.squadId === squadId && unit.alive);
    if ((!reserve || !reserve.soldiers.length) && !live.length) return false;
    const dropX = Math.max(1.6, Math.min(this.config.map.width - 1.6, x));
    const dropY = Math.max(this.config.map.height - 7.4, Math.min(this.config.map.height - 1.3, y));
    if (reserve?.soldiers.length) {
      const slots = formationSlots(reserve.soldiers.length, formationOf(reserve.kind), 6);
      const midX = slots.reduce((sum, slot) => sum + slot.x, 0) / Math.max(1, slots.length);
      const midY = slots.reduce((sum, slot) => sum + slot.y, 0) / Math.max(1, slots.length);
      const stretch = this.hpStretch();
      reserve.soldiers.forEach((soldier, index) => {
        const slot = slots[index] ?? { x: 0, y: 0 };
        const hp = Math.max(1, Math.round(pacedHp(soldier.hp) * stretch));
        this.fighters.push({
          id: squadId === 'hero' ? 'hero' : `${squadId}:${soldier.id}`,
          squadId,
          soldierId: soldier.id,
          side: 'player',
          kind: reserve.kind,
          x: dropX + slot.x - midX,
          y: Math.min(this.config.map.height - 0.8, dropY + 1.15 + slot.y - midY),
          hp,
          maxHp: Math.max(1, Math.round(pacedHp(soldier.maxHp) * stretch)),
          facing: 6,
          cooldown: 0,
          alive: true,
          hurt: 0,
          moving: true,
          swing: 0,
          fade: 1,
          climb: 0,
          ladderX: 0,
          breached: false,
          knockX: 0,
          knockY: 0,
        });
      });
      reserve.soldiers = [];
      this.applyYablaka();
    }
    this.select(squadId);
    this.orders.set(squadId, { x: dropX, y: dropY, target: null });
    this.marks.push({ x: dropX, y: dropY, life: 1.1 });
    return true;
  }

  playerDeployed(): boolean {
    return this.fighters.some((unit) => unit.side === 'player' && unit.alive);
  }

  enemyHolding(): boolean {
    return !this.playerDeployed() || this.time < 20;
  }

  enemyAdvanceIn(): number {
    return Math.max(0, Math.ceil(20 - this.time));
  }

  deployAll(): void {
    const ids = this.rosterIds();
    ids.forEach((id, index) => {
      const lane = 15.6 + (index - (ids.length - 1) / 2) * 3.2;
      this.deploy(id, lane, id === 'hero' ? 20.4 : 19);
    });
  }

  orderMove(x: number, y: number): void {
    const ids = this.commandIds();
    if (!ids.length) return;
    for (const id of ids) this.orders.set(id, { x, y, target: null });
    this.marks.push({ x, y, life: 1.15 });
  }

  orderAttack(squadId: string): void {
    const ids = this.commandIds();
    if (!ids.length) return;
    const foe = this.fighters.find((unit) => (unit.id === squadId || unit.squadId === squadId) && unit.side === 'enemy' && unit.alive);
    if (!foe) return;
    for (const id of ids) this.orders.set(id, { x: foe.x, y: foe.y, target: foe.squadId });
    this.marks.push({ x: foe.x, y: foe.y, life: 0.9 });
  }

  hasCommand(): boolean {
    return this.commandIds().length > 0;
  }

  private commandIds(): string[] {
    if (this.selection.length) return this.selection.filter((id) => this.aliveIn(id));
    return this.selected && this.aliveIn(this.selected) ? [this.selected] : [];
  }

  private hpStretch(): number {
    return this.config.map.id === 'hall' ? 6.0 : 7.55;
  }

  castAbility(slot = 0): boolean {
    const hero = this.fighters.find((unit) => unit.squadId === 'hero' && unit.alive);
    const abilities = heroAbilities(this.heroId);
    if (!hero || this.result) return false;
    if (!abilities.length) return this.castFallback(hero);
    const ability = abilities[slot];
    if (!ability || (this.abilityCooldowns[slot] ?? 0) > 0) return false;
    this.abilityCooldowns[slot] = ability.cooldown;
    this.syncAbilityReady();
    this.applyAbility(hero, ability);
    this.fx.push({ x: hero.x, y: hero.y, life: 0.45, kind: 'flash' });
    for (const unit of this.fighters) {
      if (unit.side === 'player' && unit.alive) this.fx.push({ x: unit.x, y: unit.y, life: 0.35, kind: 'spark' });
    }
    return true;
  }

  tick(dt: number): void {
    if (this.paused || this.result) return;
    if (this.finaleActive) {
      this.tickFinale(dt);
      return;
    }
    this.time += dt;
    for (let i = 0; i < this.abilityCooldowns.length; i++) {
      this.abilityCooldowns[i] = Math.max(0, (this.abilityCooldowns[i] ?? 0) - dt);
    }
    this.abilityReady = Math.max(0, this.abilityReady - dt);
    this.syncAbilityReady();
    this.rallyLeft = Math.max(0, this.rallyLeft - dt);
    this.cryLeft = Math.max(0, this.cryLeft - dt);
    this.tickRain(dt);
    this.tickShots(dt);
    this.thinkEnemy();
    for (const squadId of [...this.orders.keys()]) this.steer(squadId, dt);
    for (const unit of this.fighters) {
      if (!unit.alive) {
        unit.fade = Math.max(0, unit.fade - dt * 0.38);
        this.slideKnock(unit, dt);
        continue;
      }
      this.tickClimb(unit, dt);
      unit.cooldown = Math.max(0, unit.cooldown - dt);
      unit.hurt = Math.max(0, unit.hurt - dt);
      unit.swing = Math.max(0, unit.swing - dt);
      this.slideKnock(unit, dt);
      this.act(unit);
    }
    if (this.gateCollapse > 0) this.gateCollapse = Math.max(0, this.gateCollapse - dt);
    for (const fx of this.fx) {
      fx.life -= dt;
      if (fx.kind === 'debris') {
        fx.x += (fx.vx ?? 0) * dt;
        fx.y += (fx.vy ?? 0) * dt;
        fx.vy = (fx.vy ?? 0) + 2.4 * dt;
      }
    }
    for (const mark of this.marks) mark.life -= dt;
    this.fx.splice(0, this.fx.length, ...this.fx.filter((fx) => fx.life > 0));
    this.marks.splice(0, this.marks.length, ...this.marks.filter((mark) => mark.life > 0));
    const enemyLeft = this.fighters.some((unit) => unit.side === 'enemy' && unit.alive);
    const playerLeft = this.fighters.some((unit) => unit.side === 'player' && unit.alive)
      || this.reserves.some((squad) => squad.soldiers.length > 0);
    if (!playerLeft) this.result = this.buildResult(false);
    else if (this.config.map.id === 'hall' && (this.hallHp <= 0 || !enemyLeft)) this.beginFinale();
    else if (!enemyLeft) this.result = this.buildResult(true);
  }

  private spawn(squads: BattleSquad[], side: Side, originY: number): void {
    squads.forEach((squad, squadIndex) => {
      const slots = formationSlots(squad.soldiers.length, formationOf(squad.kind, squad.formation), side === 'player' ? 6 : 2);
      const midX = slots.reduce((sum, slot) => sum + slot.x, 0) / Math.max(1, slots.length);
      const midY = slots.reduce((sum, slot) => sum + slot.y, 0) / Math.max(1, slots.length);
      const lane = 15.6 + (squadIndex - (squads.length - 1) / 2) * 3.4;
      squad.soldiers.forEach((soldier, index) => {
        const slot = slots[index] ?? { x: 0, y: 0 };
        this.fighters.push({
          id: `${squad.id}:${soldier.id}`,
          squadId: squad.id,
          soldierId: soldier.id,
          side,
          kind: squad.kind,
          x: lane + slot.x - midX,
          y: originY + slot.y - midY,
          hp: pacedHp(soldier.hp),
          maxHp: pacedHp(soldier.maxHp),
          facing: side === 'player' ? 6 : 2,
          cooldown: 0,
          alive: soldier.hp > 0,
          hurt: 0,
          moving: false,
          swing: 0,
          fade: 1,
          climb: 0,
          ladderX: 0,
          breached: false,
          knockX: 0,
          knockY: 0,
        });
      });
      if (side === 'enemy') this.orders.delete(squad.id);
    });
  }

  private aliveIn(squadId: string): boolean {
    return this.fighters.some((unit) => unit.squadId === squadId && unit.alive);
  }

  private siegeClosed(): boolean {
    return this.config.map.id === 'hall' && !this.gateOpen;
  }

  private nearestLadder(x: number): number {
    return CASTLE_LADDER_X.reduce((best, ladder) => (Math.abs(ladder - x) < Math.abs(best - x) ? ladder : best), CASTLE_LADDER_X[0]);
  }

  private thinkEnemy(): void {
    const enemyIds = [...new Set(this.fighters.filter((unit) => unit.side === 'enemy' && unit.alive).map((unit) => unit.squadId))];
    if (this.enemyHolding()) {
      for (const squadId of enemyIds) this.orders.delete(squadId);
      for (const unit of this.fighters) {
        if (unit.side === 'enemy') unit.moving = false;
      }
      return;
    }
    const line = this.config.map.id === 'hall' ? 7.5 : 18.7;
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
      if (best) this.orders.set(squadId, { x: best.x, y: best.y, target: best.id });
      else this.orders.set(squadId, { x: cx, y: line, target: null });
    }
  }

  private steer(squadId: string, dt: number): void {
    const order = this.orders.get(squadId);
    const members = this.fighters.filter((unit) => unit.squadId === squadId && unit.alive && unit.climb <= 0);
    if (!order || !members.length) return;
    const cx = members.reduce((sum, unit) => sum + unit.x, 0) / members.length;
    const cy = members.reduce((sum, unit) => sum + unit.y, 0) / members.length;
    let tx = order.x;
    let ty = order.y;
    if (order.target) {
      const foe = this.fighters.find((unit) => (unit.id === order.target || unit.squadId === order.target) && unit.alive);
      if (!foe) return;
      tx = foe.x;
      ty = foe.y;
    }
    const crossingGate = this.config.map.id === 'hall' && this.gateOpen
      && ((cy > CASTLE_WALL_Y + 0.35) !== (ty > CASTLE_WALL_Y + 0.35));
    if (crossingGate) {
      tx = 15.5;
      ty = cy > CASTLE_WALL_Y ? CASTLE_WALL_Y - 1.15 : CASTLE_WALL_Y + 1.25;
    } else if (this.siegeClosed() && members[0].side === 'enemy' && ty > CASTLE_WALL_Y) {
      tx = 15.5;
      ty = CASTLE_WALL_Y - 0.7;
    }
    if (this.siegeClosed() && members[0].side === 'player' && members[0].kind === 'pawn') {
      this.steerLadders(members, dt);
      return;
    }
    const dx = tx - cx;
    const dy = ty - cy;
    const dist = Math.hypot(dx, dy);
    if (!order.target && dist <= 0.28) {
      this.orders.delete(squadId);
      for (const unit of members) unit.moving = false;
      return;
    }
    const facing = facing8(dx, dy, members[0].facing);
    const slots = formationSlots(members.length, formationOf(members[0].kind), facing);
    const speed = Math.min(...members.map((unit) => this.moveSpeed(unit)));
    const hold = order.target ? Math.min(...members.map((unit) => STATS[unit.kind].range)) * 0.72 : 0.3;
    const step = dist > hold ? Math.min(dist - hold, speed * dt) : 0;
    const nx = dist > 0 ? cx + (dx / dist) * step : cx;
    const ny = dist > 0 ? cy + (dy / dist) * step : cy;
    const advanceX = nx - cx;
    const advanceY = ny - cy;
    members.forEach((unit, index) => {
      unit.x += advanceX;
      unit.y += advanceY;
      const slot = slots[index] ?? { x: 0, y: 0 };
      const mx = nx + slot.x - unit.x;
      const my = ny + slot.y - unit.y;
      const md = Math.hypot(mx, my);
      unit.moving = step > 0.01 || md > 0.04;
      if (md > 0.02) {
        const walk = Math.min(md, this.moveSpeed(unit) * dt * 0.45);
        unit.x += (mx / md) * walk;
        unit.y += (my / md) * walk;
      }
      if (step > 0.01) unit.facing = facing;
      if (unit.moving && Math.floor(this.time * 6 + unit.x) !== Math.floor((this.time - dt) * 6 + unit.x)) {
        this.fx.push({ x: unit.x, y: unit.y + 0.25, life: unit.kind === 'lancer' || unit.kind === 'hero' ? 0.55 : 0.38, kind: 'dust' });
      }
      if (crossingGate && Math.abs(unit.y - CASTLE_WALL_Y) < 1.2) {
        unit.x = Math.max(14.95, Math.min(16.05, unit.x));
      }
      this.bump(unit);
    });
  }

  private steerLadders(members: Fighter[], dt: number): void {
    members.forEach((unit, index) => {
      if (unit.breached || unit.y < CASTLE_WALL_Y - 0.1) {
        const foe = this.nearestFoe(unit.x, unit.y);
        if (!foe) return;
        const dx = foe.x - unit.x;
        const dy = foe.y - unit.y;
        const dist = Math.hypot(dx, dy);
        const hold = STATS[unit.kind].range * 0.72;
        if (dist > hold) {
          const step = Math.min(dist - hold, this.moveSpeed(unit) * dt);
          unit.x += (dx / dist) * step;
          unit.y += (dy / dist) * step;
          unit.facing = facing8(dx, dy, unit.facing);
          unit.moving = true;
        } else unit.moving = false;
        this.bump(unit);
        return;
      }
      const ladder = CASTLE_LADDER_X[index % CASTLE_LADDER_X.length];
      const busy = this.fighters.some((other) => other.alive && other.climb > 0 && Math.abs(other.ladderX - ladder) < 0.2);
      const goalY = busy ? 9.55 : 9.15;
      const dx = ladder - unit.x;
      const dy = goalY - unit.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.12) {
        const step = Math.min(dist, this.moveSpeed(unit) * dt);
        unit.x += (dx / dist) * step;
        unit.y += (dy / dist) * step;
        unit.facing = facing8(dx, dy, unit.facing);
        unit.moving = true;
      } else unit.moving = false;
      this.bump(unit);
    });
  }

  private nearestFoe(x: number, y: number): Fighter | null {
    let best: Fighter | null = null;
    let bestDist = Infinity;
    for (const unit of this.fighters) {
      if (unit.side !== 'enemy' || !unit.alive) continue;
      const dist = Math.hypot(unit.x - x, unit.y - y);
      if (dist < bestDist) {
        best = unit;
        bestDist = dist;
      }
    }
    return best;
  }

  private tickClimb(unit: Fighter, dt: number): void {
    if (!this.siegeClosed() || unit.side !== 'player') {
      unit.climb = 0;
      return;
    }
    if (unit.climb > 0) {
      unit.climb = Math.min(1, unit.climb + dt / 2.6);
      unit.x = unit.ladderX;
      unit.y = 8.75 - unit.climb * 1.7;
      unit.facing = 6;
      unit.moving = true;
      if (unit.climb >= 1) {
        unit.climb = 0;
        unit.breached = true;
        unit.y = 6.55;
        unit.x = unit.ladderX;
      }
      return;
    }
    if (unit.breached || unit.kind !== 'pawn') return;
    const ladder = this.nearestLadder(unit.x);
    const taken = this.fighters.some((other) => other.id !== unit.id && other.alive && other.climb > 0 && Math.abs(other.ladderX - ladder) < 0.2);
    if (!taken && Math.abs(unit.x - ladder) < 0.55 && unit.y > CASTLE_WALL_Y + 0.2 && unit.y < CASTLE_WALL_Y + 1.55) {
      unit.climb = 0.02;
      unit.ladderX = ladder;
    }
  }

  private bump(unit: Fighter): void {
    if (unit.climb > 0) return;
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
      const radius = block.kind === 'wall' || block.kind === 'tower' ? 0.62 : block.kind === 'fence' ? 0.45 : block.kind === 'hall' ? 1.15 : 0.85;
      if (dist < radius) {
        const push = dist < 0.05 ? 1 : (radius - dist) / Math.max(dist, 0.05);
        unit.x += (dx || 0.1) * push;
        unit.y += dy * push;
      }
    }
    if (this.siegeClosed()) {
      if (unit.side === 'player' && !unit.breached && unit.y < CASTLE_WALL_Y + 0.55) unit.y = CASTLE_WALL_Y + 0.55;
      if (unit.side === 'player' && unit.breached && unit.y > CASTLE_WALL_Y - 0.35) unit.y = CASTLE_WALL_Y - 0.35;
      if (unit.side === 'enemy' && unit.y > CASTLE_WALL_Y - 0.45) unit.y = CASTLE_WALL_Y - 0.45;
    }
    if (this.config.map.id === 'hall' && this.gateOpen && Math.abs(unit.y - CASTLE_WALL_Y) < 0.85) {
      const besideGate = unit.x < 14.7 || unit.x > 16.3;
      if (besideGate) unit.x += unit.x < 15.5 ? 0.08 : -0.08;
    }
    unit.x = Math.max(0.6, Math.min(this.config.map.width - 0.6, unit.x));
    unit.y = Math.max(0.6, Math.min(this.config.map.height - 0.6, unit.y));
  }

  private act(unit: Fighter): void {
    if (unit.climb > 0) return;
    if (unit.kind === 'monk' && unit.cooldown <= 0) {
      const ally = this.fighters
        .filter((other) => other.side === unit.side && other.alive && other.hp < other.maxHp && Math.hypot(other.x - unit.x, other.y - unit.y) <= STATS.monk.range)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (ally) {
        const heal = 8 * (unit.side === 'player' ? auraHealMul(this.heroId, this.heroAlive()) : 1);
        ally.hp = Math.min(ally.maxHp, ally.hp + heal);
        unit.cooldown = this.attackCooldown(unit);
        this.fx.push({ x: ally.x, y: ally.y, life: 0.3, kind: 'dust' });
      }
    }
    if (this.siegeClosed() && unit.side === 'player' && unit.kind !== 'archer' && unit.kind !== 'monk') {
      const gateDist = Math.hypot(unit.x - 15.5, unit.y - CASTLE_WALL_Y);
      if (gateDist < 2.55 && unit.cooldown <= 0) {
        this.hitGate(unit);
        return;
      }
    }
    if (this.config.map.id === 'hall' && unit.side === 'player' && this.hallHp > 0 && unit.kind !== 'monk') {
      const hallDist = Math.hypot(unit.x - CASTLE_HALL.x, unit.y - CASTLE_HALL.y);
      const foeNear = this.fighters.some((foe) => foe.side === 'enemy' && foe.alive && Math.hypot(foe.x - unit.x, foe.y - unit.y) <= this.attackRange(unit));
      if (!foeNear && hallDist <= this.attackRange(unit) + 0.35 && unit.cooldown <= 0) {
        this.hitHall(unit);
        return;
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
    if (!target || unit.cooldown > 0 || best > this.attackRange(unit)) return;
    if (this.siegeClosed() && unit.kind !== 'archer' && unit.kind !== 'monk') {
      const crossed = (unit.side === 'player' && target.y < CASTLE_WALL_Y) || (unit.side === 'enemy' && target.y > CASTLE_WALL_Y);
      if (crossed) return;
    }
    if (unit.kind === 'archer' && best < 1.5) return;
    unit.facing = facing8(target.x - unit.x, target.y - unit.y, unit.facing);
    const charge = unit.kind === 'lancer' && best > 0.9 ? 1.35 : 1;
    unit.cooldown = this.attackCooldown(unit);
    unit.swing = unit.kind === 'lancer' ? 0.3 : 0.26;
    if (unit.kind === 'archer') {
      this.shots.push({
        x: unit.x,
        y: unit.y,
        sx: unit.x,
        sy: unit.y,
        tx: target.x,
        ty: target.y,
        t: 0,
        dur: Math.max(0.28, best * 0.16),
        damage: this.outgoing(unit) * charge,
        targetId: target.id,
      });
      return;
    }
    this.hurt(target, this.outgoing(unit) * charge, unit);
    this.fx.push({ x: target.x, y: target.y, life: 0.18, kind: 'spark' });
    if (unit.kind === 'lancer' && charge > 1) {
      this.fx.push({ x: target.x, y: target.y + 0.15, life: 0.38, kind: 'dust' });
      this.fx.push({ x: (unit.x + target.x) / 2, y: (unit.y + target.y) / 2, life: 0.22, kind: 'flash' });
    }
  }

  private hitHall(unit: Fighter): void {
    unit.facing = facing8(CASTLE_HALL.x - unit.x, CASTLE_HALL.y - unit.y, unit.facing);
    unit.cooldown = this.attackCooldown(unit);
    unit.swing = 0.22;
    this.hallHp = Math.max(0, this.hallHp - Math.max(3, this.outgoing(unit) * 0.85));
    this.fx.push({ x: CASTLE_HALL.x, y: CASTLE_HALL.y, life: 0.22, kind: 'flash' });
    this.fx.push({ x: CASTLE_HALL.x, y: CASTLE_HALL.y + 0.2, life: 0.4, kind: 'fire' });
    if (unit.kind === 'archer') {
      this.shots.push({
        x: unit.x,
        y: unit.y,
        sx: unit.x,
        sy: unit.y,
        tx: CASTLE_HALL.x,
        ty: CASTLE_HALL.y,
        t: 0,
        dur: Math.max(0.28, Math.hypot(unit.x - CASTLE_HALL.x, unit.y - CASTLE_HALL.y) * 0.16),
        damage: 0,
        targetId: 'hall',
      });
    }
  }

  private beginFinale(): void {
    if (this.finaleActive || this.result) return;
    this.finaleActive = true;
    this.finale = 0;
    this.combatTime = this.time;
    this.hallHp = 0;
    this.shake = 0.35;
    for (let i = 0; i < 8; i++) {
      this.fx.push({
        x: CASTLE_HALL.x + (i % 4) * 0.18 - 0.3,
        y: CASTLE_HALL.y - 0.2,
        life: 1.4,
        kind: 'fire',
      });
    }
  }

  private tickFinale(dt: number): void {
    this.finale += dt;
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 0.55);
    if (this.fx.length < 96 && Math.floor(this.finale * 8) !== Math.floor((this.finale - dt) * 8)) {
      this.fx.push({
        x: CASTLE_HALL.x + ((this.finale * 7) % 1.2) - 0.6,
        y: CASTLE_HALL.y - 0.15,
        life: 0.9,
        kind: this.finale < 2.3 ? 'fire' : 'smoke',
      });
    }
    if (this.finale >= 2.35 && this.finale - dt < 2.35) {
      this.shake = 1;
      for (let i = 0; i < 14; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        this.fx.push({
          x: CASTLE_HALL.x + side * (0.15 + (i % 5) * 0.16),
          y: CASTLE_HALL.y - 0.1,
          life: 1.15,
          kind: 'debris',
          vx: side * (0.5 + (i % 4) * 0.28),
          vy: -1.1 - (i % 3) * 0.4,
        });
        this.fx.push({
          x: CASTLE_HALL.x + side * 0.3,
          y: CASTLE_HALL.y + 0.2,
          life: 1.2,
          kind: 'smoke',
        });
      }
      this.fx.push({ x: CASTLE_HALL.x, y: CASTLE_HALL.y, life: 0.45, kind: 'flash' });
    }
    if (this.finale >= 3.15 && this.fx.length < 96 && Math.floor(this.finale * 5) !== Math.floor((this.finale - dt) * 5)) {
      const burstX = 12.2 + ((Math.floor(this.finale * 5) * 3) % 7);
      const burstY = 1.4 + (Math.floor(this.finale * 3) % 3) * 0.35;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        this.fx.push({
          x: burstX,
          y: burstY,
          life: 1.05,
          kind: 'firework',
          vx: Math.cos(ang) * 2.1,
          vy: Math.sin(ang) * 1.4 - 0.55,
        });
      }
    }
    for (const fx of this.fx) {
      fx.life -= dt;
      if (fx.kind === 'debris' || fx.kind === 'firework') {
        fx.x += (fx.vx ?? 0) * dt;
        fx.y += (fx.vy ?? 0) * dt;
        fx.vy = (fx.vy ?? 0) + (fx.kind === 'firework' ? 1.1 : 2.4) * dt;
      }
    }
    this.fx.splice(0, this.fx.length, ...this.fx.filter((fx) => fx.life > 0));
    if (this.finale >= CASTLE_FINALE_SECONDS) {
      this.shake = 0;
      this.result = this.buildResult(true);
      this.result.duration = this.combatTime;
    }
  }

  private hitGate(unit: Fighter): void {
    unit.facing = 6;
    unit.cooldown = this.attackCooldown(unit);
    unit.swing = 0.22;
    this.gateHp = Math.max(0, this.gateHp - Math.max(2, this.outgoing(unit) * 0.72));
    this.fx.push({ x: 15.5, y: CASTLE_WALL_Y + 0.2, life: 0.22, kind: 'flash' });
    this.fx.push({ x: 15.5 + (unit.x - 15.5) * 0.2, y: CASTLE_WALL_Y + 0.4, life: 0.35, kind: 'dust' });
    if (!this.gateCollapsed && this.gateHp <= this.gateMaxHp * 0.35) this.collapseGate(false);
    if (this.gateHp <= 0 && !this.gateOpen) {
      this.gateOpen = true;
      this.collapseGate(true);
      for (const squadId of this.playerSquadIds()) this.orders.delete(squadId);
    }
  }

  private collapseGate(finalBreak: boolean): void {
    this.gateCollapsed = true;
    this.gateCollapse = finalBreak ? 1.8 : 1.35;
    const count = finalBreak ? 16 : 10;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.fx.push({
        x: 15.5 + side * (0.2 + (i % 5) * 0.18),
        y: CASTLE_WALL_Y - 0.2 - (i % 3) * 0.15,
        life: 0.9 + (i % 4) * 0.12,
        kind: 'debris',
        vx: side * (0.4 + (i % 4) * 0.25),
        vy: -0.8 - (i % 3) * 0.35,
      });
      this.fx.push({
        x: 15.5 + side * (0.3 + (i % 4) * 0.2),
        y: CASTLE_WALL_Y + 0.45,
        life: 0.7,
        kind: 'dust',
      });
    }
  }

  private tickShots(dt: number): void {
    for (const shot of this.shots) {
      shot.t += dt;
      const u = Math.min(1, shot.t / shot.dur);
      shot.x = shot.sx + (shot.tx - shot.sx) * u;
      shot.y = shot.sy + (shot.ty - shot.sy) * u;
      if (shot.t < shot.dur) continue;
      const target = this.fighters.find((unit) => unit.id === shot.targetId && unit.alive);
      if (shot.targetId === 'hall') continue;
      if (target) this.hurt(target, shot.damage);
    }
    this.shots.splice(0, this.shots.length, ...this.shots.filter((shot) => shot.t < shot.dur));
  }

  private buildResult(won: boolean): BattleResult {
    const lostSoldiers: string[] = [];
    const survivors: BattleSquad[] = this.config.playerSquads.map((squad) => {
      const soldiers = squad.soldiers.flatMap((soldier) => {
        const fighter = this.fighters.find((unit) => unit.soldierId === soldier.id && unit.squadId === squad.id);
        const waiting = this.reserves.find((item) => item.id === squad.id)?.soldiers.some((item) => item.id === soldier.id);
        if (waiting) return [{ ...soldier }];
        if (!fighter || !fighter.alive) {
          lostSoldiers.push(soldier.id);
          return [];
        }
        return [{ ...soldier, hp: fighter.hp }];
      });
      return { ...squad, soldiers };
    }).filter((squad) => squad.soldiers.length > 0);
    const hero = this.fighters.find((unit) => unit.squadId === 'hero');
    const heroWaiting = this.reserveCount('hero') > 0;
    const heroDown = !heroWaiting && !hero?.alive;
    if (heroDown) lostSoldiers.push(this.config.hero.id);
    return {
      districtId: this.config.districtId,
      won,
      survivors,
      lostSoldiers,
      lootGold: battleLoot(lootFor(this.config.districtId), this.relics, won),
      itemsLost: itemsLostOnDeath(this.config.items, !heroDown),
      duration: this.time,
      heroFallen: heroDown,
    };
  }

  private heroAlive(): boolean {
    return this.fighters.some((unit) => unit.squadId === 'hero' && unit.alive);
  }

  private applyYablaka(): void {
    if (!this.relics.includes('yablaka')) return;
    for (const unit of this.fighters) {
      if (unit.side !== 'player' || !unit.alive) continue;
      unit.hp = yablakaHeal(unit.hp, unit.maxHp, this.relics);
    }
  }

  private syncAbilityReady(): void {
    if (this.abilityCooldowns.length) this.abilityReady = this.abilityCooldowns[0] ?? 0;
  }

  private castFallback(hero: Fighter): boolean {
    if (this.abilityReady > 0) return false;
    this.abilityReady = 8;
    for (const foe of this.fighters) {
      if (foe.side !== 'enemy' || !foe.alive) continue;
      if (Math.hypot(foe.x - hero.x, foe.y - hero.y) > 3.2) continue;
      this.hurt(foe, 18);
    }
    return true;
  }

  private applyAbility(hero: Fighter, ability: Ability): void {
    if (ability.kind === 'rally') {
      this.rallyMul = ability.power;
      this.rallyLeft = ability.duration;
      return;
    }
    if (ability.kind === 'heal') {
      const wounded = this.fighters
        .filter((unit) => unit.side === 'player' && unit.alive && unit.hp < unit.maxHp)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (!wounded) return;
      const squad = this.fighters.filter((unit) => unit.squadId === wounded.squadId && unit.alive);
      for (const unit of squad) {
        unit.hp = Math.min(unit.maxHp, unit.hp + unit.maxHp * ability.power);
        this.fx.push({ x: unit.x, y: unit.y, life: 0.3, kind: 'dust' });
      }
      return;
    }
    if (ability.kind === 'warCry') {
      this.cryMul = ability.power;
      this.cryLeft = ability.duration;
      return;
    }
    if (ability.kind === 'charge') {
      for (const foe of this.fighters) {
        if (foe.side !== 'enemy' || !foe.alive) continue;
        if (Math.hypot(foe.x - hero.x, foe.y - hero.y) > 3.4) continue;
        this.hurt(foe, this.outgoing(hero) * ability.power);
        const dx = foe.x - hero.x;
        const dy = foe.y - hero.y;
        const dist = Math.hypot(dx, dy) || 1;
        foe.x += (dx / dist) * 1.1;
        foe.y += (dy / dist) * 1.1;
      }
      return;
    }
    const focus = this.fighters
      .filter((unit) => unit.side === 'enemy' && unit.alive)
      .sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y))[0];
    this.rainX = focus?.x ?? hero.x;
    this.rainY = focus?.y ?? hero.y;
    this.rainPower = ability.power;
    this.rainLeft = ability.duration;
    this.rainTick = 0;
  }

  private tickRain(dt: number): void {
    if (this.rainLeft <= 0) return;
    this.rainLeft = Math.max(0, this.rainLeft - dt);
    this.rainTick -= dt;
    if (this.rainTick > 0) return;
    this.rainTick = 0.4;
    for (const foe of this.fighters) {
      if (foe.side !== 'enemy' || !foe.alive) continue;
      if (Math.hypot(foe.x - this.rainX, foe.y - this.rainY) > 2.6) continue;
      this.hurt(foe, this.rainPower / 4);
    }
  }

  private outgoing(unit: Fighter): number {
    let damage = STATS[unit.kind].damage * BATTLE_PACE.damage;
    if (unit.side === 'player') {
      damage *= auraDamageMul(this.heroId, this.heroAlive());
      if (this.rallyLeft > 0) damage *= this.rallyMul;
      if (unit.kind === 'hero') damage = heroOutgoing(damage, this.relics);
    }
    return damage;
  }

  private hurt(target: Fighter, raw: number, source?: Fighter): void {
    const armor = target.side === 'player'
      ? playerArmor(target.kind, this.heroId, this.relics, this.heroAlive())
      : KIND_ARMOR[target.kind];
    let damage = strikeDamage(raw, armor);
    if (target.kind === 'hero') damage = heroIncoming(damage, this.relics);
    target.hp -= damage;
    const heavy = !!source && (source.kind === 'lancer' || source.kind === 'hero' || source.kind === 'boss');
    target.hurt = heavy ? 0.34 : 0.24;
    if (source) {
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const len = Math.hypot(dx, dy) || 1;
      const force = heavy ? 0.72 : 0.22;
      target.knockX = (dx / len) * force;
      target.knockY = (dy / len) * force;
    }
    this.fx.push({ x: target.x, y: target.y, life: 0.32, kind: 'flash' });
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.fade = 1;
      if (source) {
        target.knockX *= 1.35;
        target.knockY *= 1.35;
      }
    }
  }

  private slideKnock(unit: Fighter, dt: number): void {
    if (Math.abs(unit.knockX) < 0.01 && Math.abs(unit.knockY) < 0.01) {
      unit.knockX = 0;
      unit.knockY = 0;
      return;
    }
    unit.x = Math.max(0.4, Math.min(this.config.map.width - 0.4, unit.x + unit.knockX * dt * 5.2));
    unit.y = Math.max(0.4, Math.min(this.config.map.height - 0.4, unit.y + unit.knockY * dt * 5.2));
    const damp = Math.max(0, 1 - dt * 7.5);
    unit.knockX *= damp;
    unit.knockY *= damp;
  }

  private moveSpeed(unit: Fighter): number {
    if (unit.side === 'enemy') {
      const engaged = this.fighters.some((other) => other.side === 'player' && other.alive && Math.hypot(other.x - unit.x, other.y - unit.y) < 3.4);
      let speed = engaged ? STATS[unit.kind].speed * 0.72 : 0.34;
      if (this.cryLeft > 0) speed *= this.cryMul;
      return speed;
    }
    let speed = STATS[unit.kind].speed * 0.92;
    speed *= auraSpeedMul(this.heroId, this.heroAlive());
    return speed;
  }

  private attackRange(unit: Fighter): number {
    const range = STATS[unit.kind].range;
    if (unit.side === 'player') return range * auraRangeMul(this.heroId, this.heroAlive());
    return range;
  }

  private attackCooldown(unit: Fighter): number {
    let speed = 1;
    if (unit.side === 'player') {
      speed *= auraAttackSpeedMul(this.heroId, this.heroAlive());
      speed *= kokayinaSpeed(this.time, this.relics);
    }
    return (STATS[unit.kind].cooldown * BATTLE_PACE.cooldown) / Math.max(0.2, speed);
  }
}
