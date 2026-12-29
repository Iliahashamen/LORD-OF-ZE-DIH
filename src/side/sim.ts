import {
  BUILDING_COST,
  BUILDING_HP,
  BUILDING_LOOT,
  DIFFICULTY,
  UNIT_STATS,
  counterMultiplier,
  xpForLevel,
} from '../data/balance';
import type { BuildingKind, Difficulty, FactionId, ItemId, TeamId, UnitKind } from '../data/ids';
import { itemById } from '../data/items';
import { Rng } from '../sim/rng';
import {
  BURN_DPS,
  BURN_TIME,
  CRYSTAL_GEMS,
  CRYSTAL_PERIOD,
  ECO_MAX_LEVEL,
  ENEMY_TOWN_X,
  GATHER_PERIOD,
  HERO_MAX_LEVEL,
  HERO_RECRUIT_GEMS,
  HERO_REVIVE_GEMS,
  HOUSE_CAP,
  MAX_CAP,
  MINE_GOLD,
  MINE_LEVEL_MULT,
  MINE_UPGRADE_COST,
  PLAYER_TOWN_X,
  SAWMILL_GOLD,
  START_BUILDERS,
  START_GEMS,
  START_GOLD,
  STANCE_CD,
  TILE,
  TOWNHALL_CAP,
  TOWNHALL_INCOME,
} from './const';
import { NavGraph } from './path';
import { SideWorld, type Plot } from './world';

export type OrderKind = 'idle' | 'move' | 'attack' | 'build' | 'gather';

export interface SideBuilding {
  id: number;
  team: TeamId | -1;
  kind: BuildingKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  progress: number;
  level: number;
  queue: { unit?: UnitKind; left: number; total: number }[];
  rallyX: number;
  rallyY: number;
  plotId: number | null;
  cooldown: number;
  alive: boolean;
  burn: number;
  state: 'scaffolding' | 'active' | 'burning' | 'destroyed';
}

export interface SideUnit {
  id: number;
  team: TeamId;
  faction: FactionId;
  kind: UnitKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  order: OrderKind;
  tx: number;
  ty: number;
  targetId: number;
  path: { x: number; y: number }[];
  pathI: number;
  cooldown: number;
  facing: number;
  alive: boolean;
  squadId: number;
  stance: 'melee' | 'ranged';
  stanceCd: number;
  level: number;
  xp: number;
  burn: number;
  soften: number;
  anim: number;
  climbing: boolean;
  vx: number;
}

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  team: TeamId;
  fire: boolean;
  life: number;
  kind: UnitKind | 'tower';
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface SideEvent {
  type: string;
  x?: number;
  y?: number;
  team?: number;
  amount?: number;
  kind?: string;
  winner?: TeamId;
  key?: string;
}

export interface SidePlayer {
  team: TeamId;
  faction: FactionId;
  gold: number;
  gems: number;
  items: ItemId[];
  heroId: number | null;
  cap: number;
}

export interface SideConfig {
  playerFaction: FactionId;
  enemyFaction: FactionId;
  difficulty: Difficulty;
  seed: number;
}

const PLOT_BUILD: BuildingKind[] = ['house', 'sawmill', 'barracks', 'archery', 'heavy', 'tower', 'mine'];
const SQUAD_N: Record<UnitKind, number> = { builder: 1, infantry: 4, archer: 4, heavy: 3, hero: 1 };

export class SideMatch {
  readonly config: SideConfig;
  readonly world: SideWorld;
  nav: NavGraph;
  readonly rng: Rng;
  players: [SidePlayer, SidePlayer];
  buildings: SideBuilding[] = [];
  units: SideUnit[] = [];
  shots: Shot[] = [];
  floaters: Floater[] = [];
  events: SideEvent[] = [];
  time = 0;
  winner: TeamId | null = null;
  nextId = 1;
  nextSquad = 1;
  stats = { gold: 0, gems: 0, trained: 0, lost: 0, kills: 0 };
  private incomeT = 0;
  private aiT = 0;
  private underT = 0;
  private nextWave = 0;

  constructor(config: SideConfig) {
    this.config = config;
    this.rng = new Rng(config.seed || 1);
    this.world = new SideWorld(config.seed || 1);
    this.nav = new NavGraph(this.world);
    this.players = [
      { team: 0, faction: config.playerFaction, gold: START_GOLD, gems: START_GEMS, items: [], heroId: null, cap: TOWNHALL_CAP },
      { team: 1, faction: config.enemyFaction, gold: START_GOLD, gems: START_GEMS, items: [], heroId: null, cap: TOWNHALL_CAP },
    ];
    this.spawnTown(0, PLAYER_TOWN_X, config.playerFaction);
    this.spawnTown(1, ENEMY_TOWN_X, config.enemyFaction);
    this.placeNeutralMines();
    this.placeCrystals();
  }

  unit(id: number): SideUnit | undefined {
    return this.units.find((u) => u.id === id && u.alive);
  }

  building(id: number): SideBuilding | undefined {
    return this.buildings.find((b) => b.id === id && b.alive);
  }

  usedCap(team: TeamId): number {
    return this.units.filter((u) => u.alive && u.team === team && u.kind !== 'hero').reduce((n, u) => n + (u.kind === 'builder' ? 1 : u.kind === 'heavy' ? 2 : 2), 0);
  }

  tick(dt = 0.05): void {
    if (this.winner !== null) return;
    this.time += dt;
    this.incomeT += dt;
    this.aiT += dt;
    if (this.incomeT >= GATHER_PERIOD) {
      this.incomeT = 0;
      this.payIncome();
    }
    this.updateBuildings(dt);
    this.updateUnits(dt);
    this.updateShots(dt);
    this.updateBurns(dt);
    for (const f of this.floaters) f.life -= dt;
    this.floaters = this.floaters.filter((f) => f.life > 0);
    if (this.aiT >= DIFFICULTY[this.config.difficulty].think) {
      this.aiT = 0;
      this.thinkAi();
    }
    this.checkEnd();
  }

  issueMove(ids: number[], x: number, y: number): void {
    const live = ids.map((id) => this.unit(id)).filter((u): u is SideUnit => !!u && u.team === 0);
    live.forEach((u, i) => {
      const ox = (i - (live.length - 1) / 2) * 12;
      this.send(u, x + ox, y, 'move', 0);
    });
  }

  issueAttack(ids: number[], targetId: number): void {
    for (const id of ids) {
      const u = this.unit(id);
      if (!u || u.team !== 0) continue;
      u.order = 'attack';
      u.targetId = targetId;
    }
  }

  issueBuild(plotId: number, kind: BuildingKind): boolean {
    const plot = this.world.plots.find((p) => p.id === plotId);
    if (!plot || (plot.team !== 0 && plot.team !== -1)) return false;
    if (this.buildings.some((b) => b.alive && b.plotId === plotId)) return false;
    if (kind === 'sawmill' && !plot.nearTrees) {
      this.events.push({ type: 'notify', key: 'notify.sawmillTrees' });
      return false;
    }
    const cost = kind === 'mine' ? { gold: 80, time: 12 } : BUILDING_COST[kind as Exclude<BuildingKind, 'mine' | 'crystal'>];
    if (!cost || this.players[0].gold < cost.gold) {
      this.events.push({ type: 'notify', key: 'notify.noGold' });
      return false;
    }
    const builder = this.units.find((u) => u.alive && u.team === 0 && u.kind === 'builder' && (u.order === 'idle' || u.order === 'move'));
    if (!builder) {
      this.events.push({ type: 'notify', key: 'notify.needBuilders' });
      return false;
    }
    this.players[0].gold -= cost.gold;
    const b = this.addBuilding(0, kind, plot.x * TILE + 8, plot.y * TILE, plotId, cost.time);
    this.send(builder, b.x, b.y, 'build', b.id);
    this.events.push({ type: 'place', x: b.x, y: b.y });
    return true;
  }

  issueTrain(buildingId: number, kind: UnitKind): boolean {
    const b = this.building(buildingId);
    if (!b || b.team !== 0 || b.state !== 'active') return false;
    const stats = UNIT_STATS[this.players[0].faction][kind];
    if (stats.trainAt !== b.kind && !(kind === 'builder' && b.kind === 'townhall') && !(kind === 'hero' && b.kind === 'townhall')) return false;
    if (kind === 'hero') return this.recruitHero();
    if (this.usedCap(0) + SQUAD_N[kind] * 2 > this.players[0].cap) {
      this.events.push({ type: 'notify', key: 'notify.cap' });
      return false;
    }
    if (this.players[0].gold < stats.cost.gold) {
      this.events.push({ type: 'notify', key: 'notify.noGold' });
      return false;
    }
    this.players[0].gold -= stats.cost.gold;
    b.queue.push({ unit: kind, left: stats.cost.time, total: stats.cost.time });
    return true;
  }

  issueUpgradeMine(id: number): boolean {
    const b = this.building(id);
    if (!b || b.kind !== 'mine' || b.team !== 0 || b.level >= ECO_MAX_LEVEL) return false;
    const cost = MINE_UPGRADE_COST[b.level] ?? 999;
    if (this.players[0].gold < cost) return false;
    this.players[0].gold -= cost;
    b.level += 1;
    this.world.digMine(Math.floor(b.x / TILE), Math.floor(b.y / TILE), b.level);
    this.nav.rebuild();
    this.events.push({ type: 'notify', key: 'notify.mineUpgraded' });
    return true;
  }

  recruitHero(): boolean {
    const p = this.players[0];
    if (p.heroId && this.unit(p.heroId)) return false;
    const revive = p.heroId !== null;
    const cost = revive ? HERO_REVIVE_GEMS : HERO_RECRUIT_GEMS;
    if (p.gems < cost) return false;
    p.gems -= cost;
    const hall = this.buildings.find((b) => b.alive && b.team === 0 && b.kind === 'townhall')!;
    const hero = this.spawnUnit(0, p.faction, 'hero', hall.x + 20, hall.y);
    p.heroId = hero.id;
    this.events.push({ type: 'notify', key: revive ? 'notify.heroRevived' : 'notify.heroReady' });
    return true;
  }

  toggleStance(): void {
    const hero = this.players[0].heroId ? this.unit(this.players[0].heroId) : undefined;
    if (!hero || hero.stanceCd > 0) return;
    hero.stance = hero.stance === 'melee' ? 'ranged' : 'melee';
    hero.stanceCd = STANCE_CD;
  }

  buyItem(id: ItemId): boolean {
    const def = itemById(id);
    if (!def.available || this.players[0].gems < def.gems) return false;
    this.players[0].gems -= def.gems;
    if (id === 'yablaka') {
      const hero = this.players[0].heroId ? this.unit(this.players[0].heroId) : undefined;
      if (hero) hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * (def.heal ?? 0.4));
    } else if (!this.players[0].items.includes(id)) this.players[0].items.push(id);
    if (id === 'braceletOfSoften') {
      for (const u of this.units) if (u.alive && u.team === 1) u.soften = 18;
    }
    this.events.push({ type: 'notify', key: 'notify.itemBought' });
    return true;
  }

  setRally(buildingId: number, x: number, y: number): void {
    const b = this.building(buildingId);
    if (!b || b.team !== 0) return;
    b.rallyX = x;
    b.rallyY = y;
  }

  serialize(): string {
    return JSON.stringify({
      config: this.config,
      time: this.time,
      players: this.players,
      buildings: this.buildings,
      units: this.units,
      nextId: this.nextId,
      stats: this.stats,
      winner: this.winner,
    });
  }

  static deserialize(raw: string): SideMatch {
    const data = JSON.parse(raw) as {
      config: SideConfig;
      time: number;
      players: [SidePlayer, SidePlayer];
      buildings: SideBuilding[];
      units: SideUnit[];
      nextId: number;
      stats: SideMatch['stats'];
      winner: TeamId | null;
    };
    const match = new SideMatch(data.config);
    match.time = data.time;
    match.players = data.players;
    match.buildings = data.buildings;
    match.units = data.units;
    match.nextId = data.nextId;
    match.stats = data.stats;
    match.winner = data.winner;
    for (const b of match.buildings) {
      if (b.alive && b.kind === 'mine' && b.level > 0) {
        match.world.digMine(Math.floor(b.x / TILE), Math.floor(b.y / TILE), b.level);
      }
    }
    match.nav.rebuild();
    return match;
  }

  private spawnTown(team: TeamId, tx: number, faction: FactionId): void {
    const y = this.world.surfaceY(tx) * TILE;
    const x = tx * TILE + 8;
    const hall = this.addBuilding(team, 'townhall', x, y, null, 0, true);
    hall.maxHp = 5600;
    hall.hp = 5600;
    this.addBuilding(team, 'mine', (tx + (team === 0 ? 10 : -10)) * TILE + 8, this.world.surfaceY(tx + (team === 0 ? 10 : -10)) * TILE, null, 0, true);
    const mine = this.buildings[this.buildings.length - 1]!;
    mine.level = 1;
    this.world.digMine(Math.floor(mine.x / TILE), Math.floor(mine.y / TILE), 1);
    this.nav.rebuild();
    for (let i = 0; i < START_BUILDERS; i++) this.spawnUnit(team, faction, 'builder', x - 18 + i * 16, y);
    this.spawnSquad(team, faction, 'infantry', x + (team === 0 ? 36 : -36), y);
  }

  private placeNeutralMines(): void {
    for (const tx of [78, 162]) {
      const y = this.world.surfaceY(tx) * TILE;
      const b = this.addBuilding(-1, 'mine', tx * TILE + 8, y, null, 0, true);
      b.team = -1;
      b.level = 1;
    }
  }

  private placeCrystals(): void {
    for (const tx of [96, 144]) {
      const fy = this.world.floorY(tx, 60);
      this.addBuilding(-1, 'crystal', tx * TILE + 8, fy * TILE, null, 0, true);
    }
  }

  private addBuilding(team: TeamId | -1, kind: BuildingKind, x: number, y: number, plotId: number | null, buildTime: number, done = false): SideBuilding {
    const hp = BUILDING_HP[kind];
    const b: SideBuilding = {
      id: this.nextId++,
      team,
      kind,
      x,
      y,
      hp: done ? hp : Math.max(40, hp * 0.15),
      maxHp: hp,
      progress: done ? 1 : 0,
      level: 1,
      queue: [],
      rallyX: x + (team === 1 ? -40 : 40),
      rallyY: y,
      plotId,
      cooldown: 0,
      alive: true,
      burn: 0,
      state: done ? 'active' : 'scaffolding',
    };
    if (!done) b.progress = 0.02;
    void buildTime;
    this.buildings.push(b);
    return b;
  }

  private spawnUnit(team: TeamId, faction: FactionId, kind: UnitKind, x: number, y: number): SideUnit {
    const stats = UNIT_STATS[faction][kind];
    const u: SideUnit = {
      id: this.nextId++,
      team,
      faction,
      kind,
      x,
      y,
      hp: stats.hp / Math.max(1, SQUAD_N[kind] === 1 ? 1 : 1),
      maxHp: stats.hp,
      order: 'idle',
      tx: x,
      ty: y,
      targetId: 0,
      path: [],
      pathI: 0,
      cooldown: 0,
      facing: team === 0 ? 1 : -1,
      alive: true,
      squadId: this.nextSquad,
      stance: 'melee',
      stanceCd: 0,
      level: 1,
      xp: 0,
      burn: 0,
      soften: 0,
      anim: 0,
      climbing: false,
      vx: 0,
    };
    if (kind !== 'hero' && kind !== 'builder') u.hp = stats.hp * 0.35;
    u.maxHp = u.hp;
    this.units.push(u);
    return u;
  }

  private spawnSquad(team: TeamId, faction: FactionId, kind: UnitKind, x: number, y: number): void {
    const n = SQUAD_N[kind];
    const sid = this.nextSquad++;
    for (let i = 0; i < n; i++) {
      const u = this.spawnUnit(team, faction, kind, x + (i - (n - 1) / 2) * 12, y);
      u.squadId = sid;
    }
  }

  private send(u: SideUnit, x: number, y: number, order: OrderKind, targetId: number): void {
    u.order = order;
    u.tx = x;
    u.ty = y;
    u.targetId = targetId;
    u.path = this.nav.find(u.x, u.y, x, y, u.team, this.wallList());
    u.pathI = 0;
  }

  private wallList() {
    return this.buildings.filter((b) => b.alive && (b.kind === 'wall' || b.kind === 'gate')).map((b) => ({
      x: b.x, y: b.y, team: b.team === -1 ? 0 : b.team, gate: b.kind === 'gate', alive: b.alive,
    }));
  }

  private payIncome(): void {
    for (const team of [0, 1] as TeamId[]) {
      const p = this.players[team];
      const hall = this.buildings.find((b) => b.alive && b.team === team && b.kind === 'townhall' && b.state === 'active');
      if (hall) {
        p.gold += TOWNHALL_INCOME;
        if (team === 0) {
          this.stats.gold += TOWNHALL_INCOME;
          this.floaters.push({ x: hall.x, y: hall.y - 48, text: `+${TOWNHALL_INCOME}`, color: '#f0d27a', life: 1.1 });
          this.events.push({ type: 'gold', team, amount: TOWNHALL_INCOME, x: hall.x, y: hall.y });
        }
      }
      for (const b of this.buildings) {
        if (!b.alive || b.state !== 'active') continue;
        if (b.kind === 'mine' && (b.team === team || (b.team === -1 && this.builderNear(team, b)))) {
          if (b.team === -1) b.team = team;
          const amt = Math.round(MINE_GOLD * (MINE_LEVEL_MULT[b.level] ?? 1));
          p.gold += amt;
          if (team === 0) {
            this.stats.gold += amt;
            this.floaters.push({ x: b.x, y: b.y - 36, text: `+${amt}`, color: '#f0d27a', life: 1.1 });
            this.events.push({ type: 'gold', team, amount: amt, x: b.x, y: b.y });
          }
        }
        if (b.kind === 'sawmill' && b.team === team) {
          p.gold += SAWMILL_GOLD;
          if (team === 0) {
            this.stats.gold += SAWMILL_GOLD;
            this.floaters.push({ x: b.x, y: b.y - 36, text: `+${SAWMILL_GOLD}`, color: '#d8c07a', life: 1.1 });
          }
        }
      }
    }
    if (Math.floor(this.time) % CRYSTAL_PERIOD < GATHER_PERIOD) {
      for (const b of this.buildings) {
        if (!b.alive || b.kind !== 'crystal') continue;
        const team: TeamId | null = this.builderNear(0, b) ? 0 : this.builderNear(1, b) ? 1 : b.team === 0 || b.team === 1 ? b.team : null;
        if (team === null) continue;
        b.team = team;
        this.players[team].gems += CRYSTAL_GEMS;
        if (team === 0) {
          this.stats.gems += CRYSTAL_GEMS;
          this.floaters.push({ x: b.x, y: b.y - 28, text: `+${CRYSTAL_GEMS}`, color: '#d7a6ff', life: 1.2 });
          this.events.push({ type: 'gem', team, amount: CRYSTAL_GEMS, x: b.x, y: b.y });
        }
      }
    }
  }

  private builderNear(team: TeamId, b: SideBuilding): boolean {
    return this.units.some((u) => u.alive && u.team === team && u.kind === 'builder' && Math.hypot(u.x - b.x, u.y - b.y) < 48);
  }

  private updateBuildings(dt: number): void {
    for (const b of this.buildings) {
      if (!b.alive) continue;
      if (b.state === 'scaffolding') {
        const worker = this.units.find((u) => u.alive && u.kind === 'builder' && u.order === 'build' && u.targetId === b.id && Math.hypot(u.x - b.x, u.y - b.y) < 28);
        if (worker) {
          const time = b.kind === 'mine' ? 12 : (BUILDING_COST[b.kind as Exclude<BuildingKind, 'mine' | 'crystal'>]?.time ?? 10);
          b.progress = Math.min(1, b.progress + dt / time);
          b.hp = Math.min(b.maxHp, b.hp + dt * 20);
          worker.anim += dt * 8;
          if (b.progress >= 1) {
            b.state = 'active';
            b.hp = b.maxHp;
            if (b.kind === 'mine') {
              this.world.digMine(Math.floor(b.x / TILE), Math.floor(b.y / TILE), b.level);
              this.nav.rebuild();
            }
            if (b.kind === 'house') {
              const team = b.team === 1 ? 1 : 0;
              this.players[team].cap = Math.min(MAX_CAP, this.players[team].cap + HOUSE_CAP);
            }
            this.events.push({ type: 'built', x: b.x, y: b.y, team: b.team === -1 ? 0 : b.team });
          }
        }
      }
      if (b.queue.length && b.state === 'active') {
        const q = b.queue[0]!;
        q.left -= dt;
        if (q.left <= 0) {
          b.queue.shift();
          if (q.unit && b.team !== -1) {
            this.spawnSquad(b.team, this.players[b.team].faction, q.unit, b.rallyX, b.rallyY);
            if (b.team === 0) this.stats.trained += 1;
            this.events.push({ type: 'trained', team: b.team, kind: q.unit, x: b.x, y: b.y });
          }
        }
      }
      if (b.kind === 'tower' && b.state === 'active' && b.team !== -1) {
        b.cooldown -= dt;
        if (b.cooldown <= 0) {
          const foe = this.nearestFoe(b.x, b.y, b.team, 150);
          if (foe) {
            this.shoot(b.x, b.y - 36, foe.x, foe.y - 10, 16, b.team, false, 'tower');
            b.cooldown = 1.15;
          }
        }
      }
    }
  }

  private updateUnits(dt: number): void {
    for (const u of this.units) {
      if (!u.alive) continue;
      u.cooldown = Math.max(0, u.cooldown - dt);
      u.stanceCd = Math.max(0, u.stanceCd - dt);
      u.soften = Math.max(0, u.soften - dt);
      u.anim += dt * (u.order === 'idle' ? 3 : 8);
      if (u.burn > 0) {
        u.burn -= dt;
        u.hp -= BURN_DPS * dt * 0.35;
      }
      this.acquire(u);
      this.steer(u, dt);
      this.fight(u);
      if (u.hp <= 0) this.kill(u);
    }
  }

  private acquire(u: SideUnit): void {
    if (u.kind === 'builder') return;
    if (u.order === 'attack' && u.targetId) return;
    const range = u.kind === 'archer' || (u.kind === 'hero' && u.stance === 'ranged') ? 130 : 78;
    const foe = this.nearestFoe(u.x, u.y, u.team, range);
    if (foe) {
      u.order = 'attack';
      u.targetId = foe.id;
    } else if (u.order === 'attack') {
      const b = this.buildings.find((x) => x.alive && x.team !== u.team && x.team !== -1 && Math.hypot(x.x - u.x, x.y - u.y) < range + 20);
      if (b) u.targetId = b.id;
      else u.order = 'idle';
    }
  }

  private steer(u: SideUnit, dt: number): void {
    let tx = u.tx;
    let ty = u.ty;
    if ((u.order === 'build' || u.order === 'gather') && u.targetId) {
      const job = this.building(u.targetId);
      if (job) {
        tx = job.x;
        ty = job.y;
        u.tx = tx;
        u.ty = ty;
      }
    }
    if (u.order === 'attack' && u.targetId) {
      const foe = this.unit(u.targetId);
      const b = this.building(u.targetId);
      if (foe) {
        tx = foe.x;
        ty = foe.y;
      } else if (b) {
        tx = b.x;
        ty = b.y;
      }
      const dist = Math.hypot(tx - u.x, ty - u.y);
      const reach = u.kind === 'archer' || (u.kind === 'hero' && u.stance === 'ranged') ? 118 : 22;
      if (dist < reach) return;
      if (!u.path.length || u.pathI >= u.path.length || Math.hypot((u.path[u.path.length - 1]?.x ?? 0) - tx, (u.path[u.path.length - 1]?.y ?? 0) - ty) > 40) {
        u.path = this.nav.find(u.x, u.y, tx, ty, u.team, this.wallList());
        u.pathI = 0;
      }
    }
    if (u.order === 'move' || u.order === 'build' || u.order === 'gather' || u.order === 'attack') {
      if (u.pathI < u.path.length) {
        const n = u.path[u.pathI]!;
        tx = n.x;
        ty = n.y;
        if (Math.abs(n.x - u.x) < 8 && Math.abs(n.y - u.y) < 22) u.pathI += 1;
      }
      const stats = UNIT_STATS[u.faction][u.kind];
      const spd = stats.speed * 11;
      const dx = tx - u.x;
      const dy = ty - u.y;
      if (Math.abs(dx) > 1) {
        u.facing = dx > 0 ? 1 : -1;
        u.x += Math.sign(dx) * Math.min(Math.abs(dx), spd * dt);
        u.vx = Math.sign(dx) * spd;
      } else u.vx = 0;
      const tileX = Math.floor(u.x / TILE);
      const tileY = Math.floor((u.y - 2) / TILE);
      u.climbing = this.world.climb(tileX, tileY) || this.world.climb(tileX, tileY + 1);
      if (u.climbing) u.y += Math.sign(dy) * Math.min(Math.abs(dy), spd * 0.7 * dt);
      else {
        u.y += dy * Math.min(1, 8 * dt);
        this.snapGround(u);
      }
      if (u.order === 'move' && u.pathI >= u.path.length && Math.hypot(u.tx - u.x, u.ty - u.y) < 10) u.order = 'idle';
    } else this.snapGround(u);
  }

  private snapGround(u: SideUnit): void {
    const tx = Math.max(1, Math.min(238, Math.floor(u.x / TILE)));
    let ty = Math.floor((u.y - 1) / TILE);
    for (let i = 0; i < 10; i++) {
      if (this.world.standable(tx, ty) || this.world.climb(tx, ty)) {
        u.y = (ty + 1) * TILE;
        return;
      }
      ty += 1;
    }
    const sy = this.world.surfaceY(tx);
    if (u.y < sy * TILE) u.y = sy * TILE;
  }

  private fight(u: SideUnit): void {
    if (u.kind === 'builder' || u.cooldown > 0) return;
    if (u.order !== 'attack' || !u.targetId) return;
    const stats = UNIT_STATS[u.faction][u.kind];
    const ranged = u.kind === 'archer' || (u.kind === 'hero' && u.stance === 'ranged');
    const foe = this.unit(u.targetId);
    const bld = this.building(u.targetId);
    const tx = foe?.x ?? bld?.x;
    const ty = foe?.y ?? bld?.y;
    if (tx === undefined || ty === undefined) return;
    const dist = Math.hypot(tx - u.x, ty - u.y);
    if (ranged && dist < 130) {
      let dmg = stats.damage * (u.kind === 'hero' ? 1 + (u.level - 1) * 0.08 : 1);
      if (this.players[u.team].items.includes('megaBihSword') && u.kind === 'hero') dmg *= 1.35;
      this.shoot(u.x, u.y - 12, tx, ty - 10, dmg, u.team, false, u.kind);
      u.cooldown = stats.cooldown * (this.players[u.team].items.includes('ringOfJu') && u.kind === 'hero' ? 0.8 : 1);
      this.events.push({ type: 'shot', kind: 'arrow', x: u.x, y: u.y });
    } else if (!ranged && dist < 26) {
      let dmg = stats.damage;
      if (foe) dmg *= counterMultiplier(u.kind, foe.kind);
      if (foe && foe.soften > 0) dmg *= 1.25;
      if (u.kind === 'hero') dmg *= 1 + (u.level - 1) * 0.08;
      if (this.players[u.team].items.includes('megaBihSword') && u.kind === 'hero') dmg *= 1.35;
      if (foe) {
        foe.hp -= dmg;
        foe.x += u.facing * 6;
        this.events.push({ type: 'hit', x: foe.x, y: foe.y });
        if (u.kind === 'hero') {
          foe.hp -= 0;
          u.xp += 4;
          if (u.xp >= xpForLevel(u.level) && u.level < HERO_MAX_LEVEL) {
            u.level += 1;
            u.maxHp += 40;
            u.hp += 40;
            this.events.push({ type: 'levelup', x: u.x, y: u.y, team: u.team });
          }
        }
      } else if (bld) {
        bld.hp -= dmg * 0.38;
        this.events.push({ type: 'hit', x: bld.x, y: bld.y });
        if (bld.hp <= 0) this.wreck(bld);
      }
      u.cooldown = stats.cooldown;
      this.events.push({ type: 'shot', kind: 'sword', x: u.x, y: u.y });
    }
  }

  private shoot(x: number, y: number, tx: number, ty: number, damage: number, team: TeamId, fire: boolean, kind: UnitKind | 'tower'): void {
    const dx = tx - x;
    const dy = ty - y;
    const dist = Math.max(8, Math.hypot(dx, dy));
    const speed = 210;
    const t = dist / speed;
    this.shots.push({
      x, y,
      vx: dx / t,
      vy: dy / t - 40,
      damage, team, fire, life: t + 0.35, kind,
    });
  }

  private updateShots(dt: number): void {
    for (const s of this.shots) {
      s.life -= dt;
      s.vy += 90 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      for (const u of this.units) {
        if (!u.alive || u.team === s.team) continue;
        if (Math.hypot(u.x - s.x, u.y - 10 - s.y) < 12) {
          let dmg = s.damage * counterMultiplier(s.kind === 'tower' ? 'archer' : s.kind, u.kind);
          if (s.kind === 'tower') dmg = s.damage * counterMultiplier('tower', u.kind);
          if (u.soften > 0) dmg *= 1.25;
          u.hp -= dmg;
          if (s.fire) u.burn = BURN_TIME;
          s.life = 0;
          this.events.push({ type: 'hit', x: u.x, y: u.y });
          break;
        }
      }
      if (s.life > 0) {
        for (const b of this.buildings) {
          if (!b.alive || b.team === s.team) continue;
          if (Math.abs(b.x - s.x) < 16 && Math.abs(b.y - 20 - s.y) < 24) {
            b.hp -= s.damage * 0.4;
            s.life = 0;
            if (b.hp <= 0) this.wreck(b);
            break;
          }
        }
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }

  private updateBurns(dt: number): void {
    for (const b of this.buildings) {
      if (!b.alive || b.burn <= 0) continue;
      b.burn -= dt;
      b.hp -= BURN_DPS * dt;
      b.state = 'burning';
      if (b.hp <= 0) this.wreck(b);
    }
  }

  private nearestFoe(x: number, y: number, team: TeamId, range: number): SideUnit | null {
    let best: SideUnit | null = null;
    let bestD = range;
    for (const u of this.units) {
      if (!u.alive || u.team === team) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bestD) {
        bestD = d;
        best = u;
      }
    }
    return best;
  }

  private kill(u: SideUnit): void {
    u.alive = false;
    u.hp = 0;
    this.events.push({ type: 'death', x: u.x, y: u.y, team: u.team, kind: u.kind });
    if (u.team === 1) this.stats.kills += 1;
    if (u.kind === 'hero') this.events.push({ type: 'notify', key: 'notify.heroFell' });
  }

  private wreck(b: SideBuilding): void {
    b.alive = false;
    b.hp = 0;
    b.state = 'destroyed';
    const loot = BUILDING_LOOT[b.kind];
    const winner: TeamId = b.team === 0 ? 1 : 0;
    this.players[winner].gold += loot.gold;
    this.players[winner].gems += loot.gems;
    if (b.team === 0) this.stats.lost += 1;
    this.events.push({ type: 'death', x: b.x, y: b.y, kind: b.kind });
    if (b.kind === 'wall' || b.kind === 'gate') this.nav.rebuild();
  }

  private thinkAi(): void {
    const p = this.players[1];
    const grace = DIFFICULTY[this.config.difficulty].gracePeriod;
    const hall = this.buildings.find((b) => b.alive && b.team === 1 && b.kind === 'townhall');
    if (!hall) return;
    const idle = this.units.find((u) => u.alive && u.team === 1 && u.kind === 'builder' && u.order === 'idle');
    const free = this.world.plots.find((plot) => (plot.team === 1 || plot.team === -1) && !this.buildings.some((b) => b.alive && b.plotId === plot.id));
    if (idle && free && p.gold >= 50) {
      const kinds: BuildingKind[] = ['house', 'sawmill', 'barracks', 'archery', 'tower', 'heavy'];
      const kind = kinds[Math.floor(this.rng.next() * kinds.length)]!;
      if (kind !== 'sawmill' || free.nearTrees) {
        const cost = BUILDING_COST[kind as Exclude<BuildingKind, 'mine' | 'crystal'>];
        if (p.gold >= cost.gold) {
          p.gold -= cost.gold;
          const b = this.addBuilding(1, kind, free.x * TILE + 8, free.y * TILE, free.id, cost.time);
          this.send(idle, b.x, b.y, 'build', b.id);
        }
      }
    }
    for (const b of this.buildings) {
      if (!b.alive || b.team !== 1 || b.state !== 'active' || b.queue.length) continue;
      if (b.kind === 'barracks' && p.gold >= 50) {
        p.gold -= 50;
        b.queue.push({ unit: 'infantry', left: 11, total: 11 });
      } else if (b.kind === 'archery' && p.gold >= 55) {
        p.gold -= 55;
        b.queue.push({ unit: 'archer', left: 12, total: 12 });
      } else if (b.kind === 'heavy' && p.gold >= 90) {
        p.gold -= 90;
        b.queue.push({ unit: 'heavy', left: 16, total: 16 });
      } else if (b.kind === 'townhall' && p.gold >= 40 && this.units.filter((u) => u.alive && u.team === 1 && u.kind === 'builder').length < 4) {
        p.gold -= 40;
        b.queue.push({ unit: 'builder', left: 8, total: 8 });
      }
    }
    if (!p.heroId && p.gems >= HERO_RECRUIT_GEMS) {
      p.gems -= HERO_RECRUIT_GEMS;
      const hero = this.spawnUnit(1, p.faction, 'hero', hall.x - 20, hall.y);
      p.heroId = hero.id;
    }
    if (this.time < grace) return;
    if (this.time < this.nextWave) return;
    const army = this.units.filter((u) => u.alive && u.team === 1 && u.kind !== 'builder');
    if (army.length < DIFFICULTY[this.config.difficulty].armyNeed * 3) return;
    this.nextWave = this.time + Math.max(70, DIFFICULTY[this.config.difficulty].waveGap * 0.55);
    const mine = this.buildings.find((b) => b.alive && b.team === 0 && b.kind === 'mine');
    const playerHall = this.buildings.find((b) => b.alive && b.team === 0 && b.kind === 'townhall');
    const raid = this.time < grace + 160 && mine;
    const target = raid ? mine : playerHall;
    if (!target) return;
    const sendCount = raid ? Math.min(8, army.length) : Math.min(army.length, 10 + Math.floor((this.time - grace) / 90));
    for (const u of army.slice(0, sendCount)) {
      u.order = 'attack';
      u.targetId = target.id;
      this.send(u, target.x, target.y, 'attack', target.id);
    }
    this.events.push({ type: 'notify', key: 'notify.wave' });
    if (this.underT <= 0) {
      this.events.push({ type: 'underAttack' });
      this.underT = 12;
    }
    this.underT -= DIFFICULTY[this.config.difficulty].think;
  }

  private checkEnd(): void {
    const p = this.buildings.find((b) => b.team === 0 && b.kind === 'townhall');
    const e = this.buildings.find((b) => b.team === 1 && b.kind === 'townhall');
    if (e && !e.alive) {
      this.winner = 0;
      this.events.push({ type: 'end', winner: 0 });
    } else if (p && !p.alive) {
      this.winner = 1;
      this.events.push({ type: 'end', winner: 1 });
    }
  }

  drainEvents(): SideEvent[] {
    const ev = this.events;
    this.events = [];
    return ev;
  }

  plotAt(x: number, y: number): Plot | undefined {
    return this.world.plots.find((p) => Math.abs(p.x * TILE + 8 - x) < 20 && Math.abs(p.y * TILE - y) < 28);
  }

  placeWall(kind: 'wall' | 'gate' | 'tower', x: number, y: number): boolean {
    const cost = BUILDING_COST[kind];
    if (this.players[0].gold < cost.gold) return false;
    this.players[0].gold -= cost.gold;
    const b = this.addBuilding(0, kind, x, y, null, cost.time);
    const builder = this.units.find((u) => u.alive && u.team === 0 && u.kind === 'builder');
    if (builder) this.send(builder, b.x, b.y, 'build', b.id);
    return true;
  }
}

void PLOT_BUILD;
