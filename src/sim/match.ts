import {
  BUILDING_COST,
  BUILDING_HP,
  BUILDING_LOOT,
  BUILDING_RADIUS,
  CRYSTAL_PERIOD,
  CRYSTAL_SLOTS,
  DIFFICULTY,
  GATHER_PERIOD,
  HERO_MAX_LEVEL,
  HERO_RECRUIT_GEMS,
  HERO_REVIVE_GEMS,
  HOUSE_CAP,
  LUMBERJACKS_PER_MILL,
  CHOP_TIME,
  TIMBER_GOLD,
  SQUAD_MAX_LEVEL,
  CATAPULT_DAMAGE,
  CATAPULT_RANGE,
  CATAPULT_COOLDOWN,
  MAP_CELLS,
  MAX_CAP,
  MINE_GOLD,
  MINE_LEVEL_MULT,
  MINE_SLOTS,
  MINE_UPGRADE_COST,
  BURN_DPS,
  BURN_TIME,
  FIRE_ARROW_DPS,
  FIRE_ARROW_BURN,
  FLING_GRAVITY,
  GEM_INCOME_PERIOD,
  TIMELINE_PERIOD,
  POWERS,
  ECO_MAX_LEVEL,
  HIGH_GROUND_DELTA,
  HIGH_GROUND_RANGE,
  RIZHON_RADIUS,
  SAWMILL_LEVEL_MULT,
  SAWMILL_UPGRADE_COST,
  TOWNHALL_CAPTURE_CAP,
  START_BUILDERS,
  START_GEMS,
  START_GOLD,
  TICK,
  TOWER_COOLDOWN,
  TOWER_DAMAGE,
  TOWER_RANGE,
  TOWNHALL_CAP,
  TOWNHALL_INCOME,
  UNIT_STATS,
  UPGRADE_COST,
  counterMultiplier,
  xpForLevel,
} from '../data/balance';
import type { BuildingKind, FactionId, ItemId, PowerId, TeamId, UnitKind, UpgradeId } from '../data/ids';
import { itemById } from '../data/items';
import { generateValley, heightAt, isWalkableTerrain, terrainAt, worldToCell, type ValleyMap } from '../data/map';
import { NavGrid } from './path';
import { Pool } from './pool';
import { Rng } from './rng';
import { SpatialHash } from './spatial';
import type {
  Building,
  Command,
  GameEvent,
  MatchConfig,
  MatchStats,
  PlayerState,
  Projectile,
  Unit,
} from './types';

const BUILDABLE: BuildingKind[] = ['house', 'sawmill', 'barracks', 'archery', 'heavy', 'tower'];
const FORTRESS_BUILD: BuildingKind[] = ['tower', 'wall', 'gate', 'catapult'];
const FREE_BUILD: BuildingKind[] = ['wall', 'gate', 'tower', 'house', 'sawmill', 'barracks', 'archery', 'heavy', 'catapult'];

export class Match {
  readonly config: MatchConfig;
  readonly map: ValleyMap;
  readonly nav: NavGrid;
  readonly rng: Rng;
  players: [PlayerState, PlayerState];
  buildings: Building[] = [];
  units: Unit[] = [];
  projectiles: Projectile[] = [];
  events: GameEvent[] = [];
  stats: MatchStats;
  time = 0;
  winner: TeamId | null = null;
  fogVisible: Uint8Array;
  fogExplored: Uint8Array;
  treesChanged = 0;
  private gemClock = 0;
  private timelineClock = 0;
  private reveals: { team: TeamId; x: number; z: number; radius: number; until: number }[] = [];
  private nextId = 1;
  private gatherClock = 0;
  private crystalClock = 0;
  private attackAlert = [0, 0];
  private aiClock = 0;
  private aiWaveAt: number;
  private aiWave = 0;
  private hash = new SpatialHash<Unit>(6);
  private nearby: Unit[] = [];
  private shots = new Pool<Projectile>(
    () => ({ id: 0, team: 0, x: 0, z: 0, y: 0, sx: 0, sz: 0, tx: 0, tz: 0, targetId: 0, damage: 0, speed: 0, kind: 'arrow', attackerKind: 'archer', fire: false }),
    (shot) => { shot.speed = 0; },
    24,
  );
  capturedHall: [boolean, boolean] = [false, false];

  constructor(config: MatchConfig) {
    this.config = config;
    this.map = generateValley();
    this.nav = new NavGrid(this.map);
    this.rng = new Rng(config.seed ?? 7);
    this.fogVisible = new Uint8Array(MAP_CELLS * MAP_CELLS);
    this.fogExplored = new Uint8Array(MAP_CELLS * MAP_CELLS);
    this.players = [
      { team: 0, faction: config.playerFaction, gold: START_GOLD, gems: START_GEMS, upgrades: [], items: [], heroId: null, heroDead: false, isAI: false, powerCd: { volley: 0, heal: 0, reveal: 0, summon: 0 } },
      { team: 1, faction: config.enemyFaction, gold: START_GOLD, gems: START_GEMS, upgrades: [], items: [], heroId: null, heroDead: false, isAI: true, powerCd: { volley: 0, heal: 0, reveal: 0, summon: 0 } },
    ];
    this.stats = {
      time: 0,
      goldGathered: [0, 0],
      gemsGathered: [0, 0],
      unitsTrained: [0, 0],
      buildingsLost: [0, 0],
      kills: [0, 0],
      timeline: [],
    };
    this.sampleTimeline();
    this.aiWaveAt = DIFFICULTY[config.difficulty].gracePeriod;
    this.spawnStart();
    this.updateFog();
    this.stats.timeline = [];
    this.sampleTimeline();
  }

  building(id: number): Building | undefined {
    return this.buildings.find((b) => b.id === id && b.alive);
  }
  unit(id: number): Unit | undefined {
    return this.units.find((u) => u.id === id && u.alive);
  }

  unitCap(team: TeamId): number {
    const houses = this.buildings.filter((b) => b.alive && b.team === team && b.kind === 'house' && b.progress >= 1).length;
    const th = this.buildings.some((b) => b.alive && b.team === team && b.kind === 'townhall' && b.progress >= 1);
    return Math.min(MAX_CAP, (th ? TOWNHALL_CAP : 0) + houses * HOUSE_CAP + (this.capturedHall[team] ? TOWNHALL_CAPTURE_CAP : 0));
  }

  unitUsed(team: TeamId): number {
    return this.units.filter((u) => u.alive && u.team === team && !u.npc).reduce((sum, u) => sum + (u.command || UNIT_STATS[u.faction][u.kind].cap), 0);
  }

  queuedCap(team: TeamId): number {
    let n = 0;
    for (const b of this.buildings) {
      if (!b.alive || b.team !== team) continue;
      for (const q of b.queue) {
        if (q.unit) n += UNIT_STATS[this.players[team].faction][q.unit].cap;
      }
    }
    return n;
  }

  issue(team: TeamId, cmd: Command): boolean {
    if (this.winner !== null) return false;
    const player = this.players[team];
    switch (cmd.type) {
      case 'move':
      case 'attackMove':
        return this.orderMove(team, cmd.ids ?? [], cmd.x ?? 0, cmd.z ?? 0, cmd.type === 'attackMove');
      case 'attack':
        return this.orderAttack(team, cmd.ids ?? [], cmd.targetId ?? 0);
      case 'gather':
        return this.orderGather(team, cmd.ids ?? [], cmd.targetId ?? 0);
      case 'stop':
        for (const id of this.expandSquad(team, cmd.ids ?? [])) {
          const u = this.unit(id);
          if (u && u.team === team && !u.npc) {
            u.order = { kind: 'idle', x: u.x, z: u.z, targetId: null };
            u.path = [];
            u.gatherId = null;
          }
        }
        return true;
      case 'build':
        if (cmd.plotId) return this.orderBuild(team, cmd.ids ?? [], cmd.building ?? 'house', cmd.plotId);
        return this.orderFreeBuild(team, cmd.ids ?? [], cmd.building ?? 'wall', cmd.x ?? 0, cmd.z ?? 0);
      case 'train':
        return this.orderTrain(team, cmd.buildingId ?? 0, cmd.unit ?? 'builder');
      case 'upgrade':
        return this.orderUpgrade(team, cmd.buildingId ?? 0, cmd.upgrade ?? 'fireSwords');
      case 'upgradeMine':
        return this.orderMineUpgrade(team, cmd.buildingId ?? 0);
      case 'stance':
        return this.toggleStance(team);
      case 'rally': {
        const b = this.building(cmd.buildingId ?? 0);
        if (!b || b.team !== team) return false;
        b.rallyX = cmd.x ?? b.x;
        b.rallyZ = cmd.z ?? b.z;
        return true;
      }
      case 'recruitHero':
        return this.recruitHero(team);
      case 'buyItem':
        return this.buyItem(team, cmd.item ?? 'yablaka');
      case 'useItem':
        return this.useItem(team, cmd.item ?? 'yablaka');
      case 'ability':
        return this.castAbility(team, cmd.slot ?? 0, cmd.x, cmd.z, cmd.targetId);
      case 'power':
        return this.castPower(team, cmd.power ?? 'volley', cmd.x, cmd.z);
      default:
        return false;
    }
    void player;
  }

  tick(dt = TICK): void {
    if (this.winner !== null) return;
    this.time += dt;
    this.stats.time = this.time;
    this.attackAlert[0] = Math.max(0, this.attackAlert[0] - dt);
    this.attackAlert[1] = Math.max(0, this.attackAlert[1] - dt);
    this.gatherClock += dt;
    this.crystalClock += dt;
    this.gemClock += dt;
    this.timelineClock += dt;
    this.aiClock += dt;
    for (const player of this.players) {
      for (const power of Object.keys(player.powerCd) as PowerId[]) {
        player.powerCd[power] = Math.max(0, player.powerCd[power] - dt);
      }
    }

    this.rebuildHash();
    this.tickConstruction(dt);
    this.tickQueues(dt);
    this.tickEconomy();
    this.tickLumberjacks(dt);
    this.tickUnits(dt);
    this.tickTowers(dt);
    this.tickProjectiles(dt);
    this.tickBuffs(dt);
    this.tickFling(dt);
    this.separate();
    this.refreshBuildingStates();

    const think = DIFFICULTY[this.config.difficulty].think;
    if (this.aiClock >= think) {
      this.aiClock = 0;
      this.thinkAI();
    }

    this.updateFog();
    if (this.timelineClock >= TIMELINE_PERIOD) {
      this.timelineClock = 0;
      this.sampleTimeline();
    }
    this.checkEnd();
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  canPlacePlot(team: TeamId, plotId: number, kind: BuildingKind): boolean {
    const plot = this.map.plots.find((p) => p.id === plotId);
    if (!plot || plot.team !== team) return false;
    if (plot.role === 'fortress' ? !FORTRESS_BUILD.includes(kind) : !BUILDABLE.includes(kind)) return false;
    if (this.buildings.some((b) => b.alive && b.plotId === plotId)) return false;
    const cost = BUILDING_COST[kind as Exclude<BuildingKind, 'mine' | 'crystal'>];
    if (!cost || this.players[team].gold < cost.gold) return false;
    if (kind === 'sawmill' && !this.nearForest(plot.x, plot.z)) return false;
    return true;
  }

  canFreePlace(team: TeamId, kind: BuildingKind, x: number, z: number): boolean {
    if (!FREE_BUILD.includes(kind)) return false;
    const cost = BUILDING_COST[kind as Exclude<BuildingKind, 'mine' | 'crystal'>];
    if (!cost || this.players[team].gold < cost.gold) return false;
    if (!isWalkableTerrain(terrainAt(this.map, x, z))) return false;
    const radius = BUILDING_RADIUS[kind];
    if (this.buildings.some((b) => b.alive && Math.hypot(b.x - x, b.z - z) < radius + BUILDING_RADIUS[b.kind] * 0.7)) return false;
    const nearHome = this.buildings.some((b) => b.alive && b.team === team && Math.hypot(b.x - x, b.z - z) < 26);
    if (!nearHome) return false;
    if (kind === 'sawmill' && !this.nearForest(x, z)) return false;
    return true;
  }

  squadIds(id: number): number[] {
    const unit = this.unit(id);
    if (!unit || unit.npc || unit.kind === 'builder' || unit.kind === 'hero') return unit ? [unit.id] : [];
    return this.units.filter((u) => u.alive && u.team === unit.team && u.squadId === unit.squadId).map((u) => u.id);
  }

  serialize(): string {
    return JSON.stringify({
      v: 1,
      config: this.config,
      time: this.time,
      winner: this.winner,
      nextId: this.nextId,
      players: this.players,
      buildings: this.buildings,
      units: this.units,
      stats: this.stats,
      aiWaveAt: this.aiWaveAt,
      aiWave: this.aiWave,
      fogExplored: Array.from(this.fogExplored),
      trees: this.map.trees.map((tree) => tree.alive),
      capturedHall: this.capturedHall,
    });
  }

  static deserialize(raw: string): Match {
    const data = JSON.parse(raw) as {
      config: MatchConfig;
      time: number;
      winner: TeamId | null;
      nextId: number;
      players: [PlayerState, PlayerState];
      buildings: Building[];
      units: Unit[];
      stats: MatchStats;
      aiWaveAt: number;
      aiWave: number;
      fogExplored: number[];
      trees?: boolean[];
      capturedHall?: [boolean, boolean];
    };
    const match = new Match(data.config);
    match.buildings = data.buildings;
    match.units = data.units;
    match.players = data.players;
    match.time = data.time;
    match.winner = data.winner;
    match.nextId = data.nextId;
    match.stats = data.stats;
    match.aiWaveAt = data.aiWaveAt;
    match.aiWave = data.aiWave;
    match.fogExplored = Uint8Array.from(data.fogExplored);
    for (const unit of match.units) {
      unit.squadId ??= unit.id;
      unit.stance ??= 'melee';
      unit.stanceCd ??= 0;
      unit.burn ??= 0;
      unit.soften ??= 0;
      unit.command ??= UNIT_STATS[unit.faction][unit.kind].cap;
      unit.bannerBearer ??= false;
      unit.armorTier ??= 1;
      unit.formSlot ??= 0;
      unit.npc ??= false;
      unit.chopId ??= null;
      unit.carrying ??= false;
      unit.chopLeft ??= 0;
      unit.repath ??= 0;
      unit.flingVx ??= 0;
      unit.flingVz ??= 0;
      unit.airborne ??= 0;
      unit.flingY ??= 0;
      unit.beast ??= false;
    }
    for (const player of match.players) {
      player.powerCd ??= { volley: 0, heal: 0, reveal: 0, summon: 0 };
    }
    match.stats.timeline ??= [];
    if (data.trees) {
      for (let i = 0; i < match.map.trees.length; i++) match.map.trees[i].alive = data.trees[i] !== false;
    }
    if (data.capturedHall) match.capturedHall = data.capturedHall;
    for (const building of match.buildings) {
      building.burn ??= 0;
      building.state ??= building.alive ? (building.progress < 1 ? 'scaffolding' : 'active') : 'destroyed';
      building.lastHitTeam ??= -1;
    }
    match.nav.blocked.fill(0);
    match.nav.gates.fill(0);
    for (let i = 0; i < match.map.cells.length; i++) {
      if (!isWalkableTerrain(match.map.cells[i])) match.nav.blocked[i] = 1;
    }
    for (const b of match.buildings) {
      if (!b.alive) continue;
      if (b.kind === 'gate' && b.team >= 0) match.nav.stampGate(b.x, b.z, BUILDING_RADIUS[b.kind], b.team);
      else match.nav.stamp(b.x, b.z, BUILDING_RADIUS[b.kind] * 0.85, 1);
    }
    match.projectiles = [];
    match.updateFog();
    return match;
  }

  private spawnStart(): void {
    for (const node of this.map.nodes) {
      const building = this.addBuilding(-1, node.kind, node.x, node.z, 1, null);
      if (node.kind === 'mine') {
        const toPlayer = Math.hypot(node.x - this.map.playerTown.x, node.z - this.map.playerTown.z);
        const toEnemy = Math.hypot(node.x - this.map.enemyTown.x, node.z - this.map.enemyTown.z);
        if (Math.min(toPlayer, toEnemy) < 42) building.team = toPlayer < toEnemy ? 0 : 1;
      }
    }
    this.foundTown(0, this.map.playerTown.x, this.map.playerTown.z);
    this.foundTown(1, this.map.enemyTown.x, this.map.enemyTown.z);
  }

  private foundTown(team: TeamId, x: number, z: number): void {
    this.addBuilding(team, 'townhall', x, z, 1, null);
    for (let i = 0; i < START_BUILDERS; i++) {
      this.spawnUnit(team, 'builder', x + 3.2 + i * 1.6, z + 3.4);
    }
  }

  private addBuilding(team: TeamId | -1, kind: BuildingKind, x: number, z: number, progress: number, plotId: number | null): Building {
    const hp = BUILDING_HP[kind];
    const b: Building = {
      id: this.nextId++,
      team,
      kind,
      x,
      z,
      hp: progress >= 1 ? hp : Math.max(40, hp * 0.15),
      maxHp: hp,
      progress,
      queue: [],
      rallyX: x,
      rallyZ: z + 5,
      workers: [],
      plotId,
      cooldown: 0,
      alive: true,
      level: 1,
      burn: 0,
      state: progress >= 1 ? 'active' : 'placing',
      lastHitTeam: -1,
    };
    this.buildings.push(b);
    if (kind === 'gate' && team >= 0) this.nav.stampGate(x, z, BUILDING_RADIUS[kind], team);
    else this.nav.stamp(x, z, BUILDING_RADIUS[kind] * 0.85, 1);
    return b;
  }

  spawnUnit(team: TeamId, kind: UnitKind, x: number, z: number, squadId?: number): Unit {
    const faction = this.players[team].faction;
    const stats = UNIT_STATS[faction][kind];
    const spot = this.nav.nearestWalkable(x + (this.nextId % 5) * 0.7, z + (this.nextId % 3) * 0.6, team);
    const u: Unit = {
      id: this.nextId++,
      team,
      faction,
      kind,
      x: spot.x,
      z: spot.z,
      px: spot.x,
      pz: spot.z,
      hp: stats.hp,
      maxHp: stats.hp,
      order: { kind: 'idle', x: spot.x, z: spot.z, targetId: null },
      path: [],
      pathI: 0,
      cooldown: 0,
      gatherId: null,
      level: 1,
      xp: 0,
      abilityCd: [0, 0],
      rallyBuff: 0,
      slow: 0,
      alive: true,
      facing: 0,
      squadId: 0,
      stance: 'melee',
      stanceCd: 0,
      burn: 0,
      soften: 0,
      flingVx: 0,
      flingVz: 0,
      airborne: 0,
      flingY: 0,
      beast: false,
      command: UNIT_STATS[faction][kind].cap,
      bannerBearer: false,
      armorTier: 1,
      formSlot: 0,
      npc: false,
      chopId: null,
      carrying: false,
      chopLeft: 0,
      repath: 0,
    };
    u.squadId = squadId ?? u.id;
    this.units.push(u);
    if (kind === 'hero') {
      u.maxHp = stats.hp;
      u.hp = stats.hp;
      this.players[team].heroId = u.id;
      this.players[team].heroDead = false;
    }
    return u;
  }

  spawnHorde(team: TeamId, kind: UnitKind, x: number, z: number): Unit[] {
    const stats = UNIT_STATS[this.players[team].faction][kind];
    const count = kind === 'builder' || kind === 'hero' ? 1 : Math.max(1, stats.members);
    const squad: Unit[] = [];
    let squadId = 0;
    for (let i = 0; i < count; i++) {
      const member = this.spawnUnit(team, kind, x + (i % 4) * 1.15, z + Math.floor(i / 4) * 1.15, squadId || undefined);
      if (!squadId) squadId = member.id;
      member.squadId = squadId;
      member.formSlot = i;
      member.command = count === 1 ? stats.cap : 1;
      if (count > 1) {
        const share = stats.hp / count;
        member.maxHp = Math.max(12, Math.round(share * (i === 0 ? 1.18 : 1)));
        member.hp = member.maxHp;
        member.bannerBearer = i === 0;
        member.armorTier = 1;
      }
      squad.push(member);
    }
    return squad;
  }

  private expandSquad(team: TeamId, ids: number[]): number[] {
    const out = new Set<number>();
    for (const id of ids) {
      const unit = this.unit(id);
      if (!unit || unit.team !== team) continue;
      for (const member of this.squadIds(id)) out.add(member);
    }
    return [...out];
  }

  private formationOffset(u: Unit, facing: number): { x: number; z: number } {
    const cols = 4;
    const col = u.formSlot % cols;
    const row = Math.floor(u.formSlot / cols);
    const lx = (col - 1.5) * 1.35;
    const lz = -row * 1.35;
    const c = Math.cos(facing);
    const s = Math.sin(facing);
    return { x: lx * c - lz * s, z: lx * s + lz * c };
  }

  private orderMove(team: TeamId, ids: number[], x: number, z: number, attackMove: boolean): boolean {
    let any = false;
    const members = this.expandSquad(team, ids).map((id) => this.unit(id)).filter((u): u is Unit => !!u && u.team === team && !u.npc);
    const groups = new Map<number, Unit[]>();
    for (const unit of members) {
      const list = groups.get(unit.squadId) ?? [];
      list.push(unit);
      groups.set(unit.squadId, list);
    }
    for (const group of groups.values()) {
      const leader = group.find((u) => u.bannerBearer) ?? group[0];
      const facing = Math.atan2(x - leader.x, z - leader.z);
      const path = this.nav.findPath(leader.x, leader.z, x, z, team);
      for (const u of group) {
        const slot = this.formationOffset(u, facing);
        const dest = this.nav.nearestWalkable(x + slot.x, z + slot.z, team);
        u.gatherId = null;
        u.order = { kind: attackMove ? 'attackMove' : 'move', x: dest.x, z: dest.z, targetId: null };
        u.path = path.map((point) => ({ x: point.x, z: point.z }));
        if (u.path.length) u.path[u.path.length - 1] = dest;
        else u.path = [dest];
        u.pathI = 0;
        any = true;
      }
    }
    return any;
  }

  private orderAttack(team: TeamId, ids: number[], targetId: number): boolean {
    const target = this.unit(targetId) ?? this.building(targetId);
    if (!target) return false;
    let any = false;
    for (const id of this.expandSquad(team, ids)) {
      const u = this.unit(id);
      if (!u || u.team !== team || u.kind === 'builder' || u.npc) continue;
      u.order = { kind: 'attack', x: target.x, z: target.z, targetId };
      u.path = this.nav.findPath(u.x, u.z, target.x, target.z, team);
      u.pathI = 0;
      any = true;
    }
    return any;
  }

  private orderGather(team: TeamId, ids: number[], targetId: number): boolean {
    const node = this.building(targetId);
    if (!node || (node.kind !== 'mine' && node.kind !== 'sawmill' && node.kind !== 'crystal')) return false;
    if (node.kind === 'sawmill' && node.team !== team) return false;
    if (node.kind === 'mine' && node.team >= 0 && node.team !== team) return false;
    if (node.progress < 1) return false;
    let any = false;
    for (const id of ids) {
      const u = this.unit(id);
      if (!u || u.team !== team || u.kind !== 'builder' || u.npc) continue;
      u.gatherId = targetId;
      u.order = { kind: 'gather', x: node.x, z: node.z, targetId };
      u.path = this.nav.findPath(u.x, u.z, node.x, node.z, team);
      u.pathI = 0;
      any = true;
    }
    return any;
  }

  private orderBuild(team: TeamId, ids: number[], kind: BuildingKind, plotId: number): boolean {
    if (!this.canPlacePlot(team, plotId, kind)) return false;
    const plot = this.map.plots.find((p) => p.id === plotId)!;
    const builders = ids.map((id) => this.unit(id)).filter((u): u is Unit => !!u && u.team === team && u.kind === 'builder' && !u.npc);
    if (!builders.length) return false;
    const cost = BUILDING_COST[kind as Exclude<BuildingKind, 'mine' | 'crystal'>];
    this.players[team].gold -= cost.gold;
    const b = this.addBuilding(team, kind, plot.x, plot.z, 0, plotId);
    this.events.push({ type: 'placed', id: b.id });
    for (const builder of builders) {
      builder.gatherId = null;
      builder.order = { kind: 'build', x: plot.x, z: plot.z, targetId: b.id, buildingKind: kind, plotId };
      builder.path = this.nav.findPath(builder.x, builder.z, plot.x, plot.z, team);
      builder.pathI = 0;
    }
    return true;
  }

  private orderFreeBuild(team: TeamId, ids: number[], kind: BuildingKind, x: number, z: number): boolean {
    const snapX = Math.round(x / 2.4) * 2.4;
    const snapZ = Math.round(z / 2.4) * 2.4;
    if (!this.canFreePlace(team, kind, snapX, snapZ)) return false;
    const builders = ids.map((id) => this.unit(id)).filter((u): u is Unit => !!u && u.team === team && u.kind === 'builder' && !u.npc);
    if (!builders.length) return false;
    const cost = BUILDING_COST[kind as Exclude<BuildingKind, 'mine' | 'crystal'>];
    this.players[team].gold -= cost.gold;
    const b = this.addBuilding(team, kind, snapX, snapZ, 0, null);
    this.events.push({ type: 'placed', id: b.id });
    for (const builder of builders) {
      builder.gatherId = null;
      builder.order = { kind: 'build', x: snapX, z: snapZ, targetId: b.id, buildingKind: kind };
      builder.path = this.nav.findPath(builder.x, builder.z, snapX, snapZ, team);
      builder.pathI = 0;
    }
    return true;
  }

  private orderTrain(team: TeamId, buildingId: number, unit: UnitKind): boolean {
    const b = this.building(buildingId);
    if (!b || b.team !== team || b.progress < 1) return false;
    const faction = this.players[team].faction;
    const stats = UNIT_STATS[faction][unit];
    if (unit === 'hero') return false;
    if (stats.trainAt !== b.kind) return false;
    if (b.queue.length >= 5) return false;
    if (this.players[team].gold < stats.cost.gold) return false;
    if (this.unitUsed(team) + this.queuedCap(team) + stats.cap > this.unitCap(team)) {
      this.events.push({ type: 'notify', key: 'notify.cap' });
      return false;
    }
    this.players[team].gold -= stats.cost.gold;
    b.queue.push({ unit, left: stats.cost.time, total: stats.cost.time });
    return true;
  }

  private orderMineUpgrade(team: TeamId, buildingId: number): boolean {
    const mine = this.building(buildingId);
    if (!mine || (mine.kind !== 'mine' && mine.kind !== 'sawmill') || mine.team !== team || mine.level >= ECO_MAX_LEVEL) return false;
    if (mine.queue.some((q) => q.upgrade)) return false;
    const cost = (mine.kind === 'mine' ? MINE_UPGRADE_COST : SAWMILL_UPGRADE_COST)[mine.level];
    if (this.players[team].gold < cost) return false;
    this.players[team].gold -= cost;
    mine.queue.push({ left: 10, total: 10 });
    return true;
  }

  private orderUpgrade(team: TeamId, buildingId: number, upgrade: UpgradeId): boolean {
    const b = this.building(buildingId);
    if (!b || b.team !== team || b.progress < 1) return false;
    if (upgrade === 'fireSwords' && b.kind !== 'barracks') return false;
    if (upgrade === 'fireArrows' && b.kind !== 'archery') return false;
    if (this.players[team].upgrades.includes(upgrade)) return false;
    if (b.queue.some((q) => q.upgrade === upgrade)) return false;
    const cost = UPGRADE_COST[upgrade];
    if (this.players[team].gold < cost.gold) return false;
    this.players[team].gold -= cost.gold;
    b.queue.push({ upgrade, left: cost.time, total: cost.time });
    return true;
  }

  private recruitHero(team: TeamId): boolean {
    const player = this.players[team];
    const th = this.buildings.find((b) => b.alive && b.team === team && b.kind === 'townhall' && b.progress >= 1);
    if (!th) return false;
    if (player.heroId && this.unit(player.heroId)) return false;
    const cost = player.heroDead ? HERO_REVIVE_GEMS : HERO_RECRUIT_GEMS;
    if (player.gems < cost) return false;
    player.gems -= cost;
    const hero = this.spawnUnit(team, 'hero', th.x + 2.5, th.z + 4);
    this.applyHeroItems(hero);
    this.events.push({ type: 'trained', team, kind: 'hero' });
    this.events.push({ type: 'notify', key: player.heroDead ? 'notify.heroRevived' : 'notify.heroReady' });
    return true;
  }

  private buyItem(team: TeamId, item: ItemId): boolean {
    const def = itemById(item);
    if (!def.available) return false;
    const player = this.players[team];
    if (player.gems < def.gems) return false;
    if (!def.consumable && player.items.includes(item)) return false;
    player.gems -= def.gems;
    player.items.push(item);
    const hero = player.heroId ? this.unit(player.heroId) : undefined;
    if (hero) this.applyHeroItems(hero);
    this.events.push({ type: 'notify', key: 'notify.itemBought' });
    return true;
  }

  private useItem(team: TeamId, item: ItemId): boolean {
    const def = itemById(item);
    if (!def.consumable) return false;
    const player = this.players[team];
    const idx = player.items.indexOf(item);
    if (idx < 0) return false;
    const hero = player.heroId ? this.unit(player.heroId) : undefined;
    if (!hero) return false;
    player.items.splice(idx, 1);
    hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * (def.heal ?? 0));
    this.events.push({ type: 'notify', key: 'notify.itemUsed' });
    return true;
  }

  private castAbility(team: TeamId, slot: 0 | 1, x?: number, z?: number, targetId?: number): boolean {
    const player = this.players[team];
    const hero = player.heroId ? this.unit(player.heroId) : undefined;
    if (!hero || hero.abilityCd[slot] > 0) return false;
    if (player.faction === 'humans') {
      if (slot === 0) {
        for (const u of this.units) {
          if (!u.alive || u.team !== team) continue;
          if (dist(u, hero) < 12) u.rallyBuff = 6;
        }
        hero.abilityCd[0] = 18;
        this.events.push({ type: 'notify', key: 'notify.rally' });
      } else {
        const cx = x ?? hero.x;
        const cz = z ?? hero.z;
        this.aoe(team, hero, cx, cz, 5.5, 46 + hero.level * 4);
        hero.abilityCd[1] = 12;
      }
    } else if (slot === 0) {
      for (const u of this.units) {
        if (!u.alive || u.team === team) continue;
        if (dist(u, hero) < 11) u.slow = 5;
      }
      hero.abilityCd[0] = 16;
      this.events.push({ type: 'notify', key: 'notify.howl' });
    } else {
      const target = (targetId ? this.unit(targetId) ?? this.building(targetId) : null) ?? this.nearestEnemy(hero, 4.5);
      if (!target) return false;
      this.hurt(target, 70 + hero.level * 6, hero);
      this.aoe(team, hero, target.x, target.z, 3.2, 28);
      hero.abilityCd[1] = 10;
    }
    return true;
  }

  private tickConstruction(dt: number): void {
    for (const b of this.buildings) {
      if (!b.alive || b.progress >= 1 || b.team < 0) continue;
      const builders = this.units.filter((u) => u.alive && u.order.kind === 'build' && u.order.targetId === b.id && dist(u, b) < 5.5);
      if (!builders.length) continue;
      const time = BUILDING_COST[b.kind as Exclude<BuildingKind, 'mine' | 'crystal'>]?.time ?? 10;
      b.state = 'scaffolding';
      b.progress = Math.min(1, b.progress + (dt / time) * Math.min(2, builders.length));
      b.hp = Math.min(b.maxHp, b.maxHp * (0.15 + 0.85 * b.progress));
      if (b.progress >= 1) {
        b.hp = b.maxHp;
        this.events.push({ type: 'built', id: b.id, x: b.x, z: b.z });
        if (b.kind === 'sawmill') this.spawnLumberjacks(b);
        for (const builder of builders) {
          builder.order = { kind: 'idle', x: builder.x, z: builder.z, targetId: null };
        }
      }
    }
  }

  private tickQueues(dt: number): void {
    for (const b of this.buildings) {
      if (!b.alive || b.team < 0 || b.progress < 1 || !b.queue.length) continue;
      const job = b.queue[0];
      job.left -= dt;
      if (job.left > 0) continue;
      b.queue.shift();
      const team = b.team as TeamId;
      if (job.unit) {
        this.spawnHorde(team, job.unit, b.rallyX, b.rallyZ);
        this.stats.unitsTrained[team] += 1;
        this.events.push({ type: 'trained', team, kind: job.unit });
      } else if (job.upgrade) {
        this.players[team].upgrades.push(job.upgrade);
        this.events.push({ type: 'notify', key: job.upgrade === 'fireSwords' ? 'notify.fireSwords' : 'notify.fireArrows' });
      } else if (b.kind === 'mine' || b.kind === 'sawmill') {
        b.level = Math.min(ECO_MAX_LEVEL, b.level + 1);
        this.events.push({ type: 'notify', key: 'notify.mineUpgraded' });
      }
    }
  }

  private tickEconomy(): void {
    const income = (team: TeamId) => (this.players[team].isAI ? DIFFICULTY[this.config.difficulty].income : 1);
    if (this.gatherClock >= GATHER_PERIOD) {
      this.gatherClock = 0;
      for (const team of [0, 1] as TeamId[]) {
        const hall = this.buildings.find((b) => b.alive && b.team === team && b.kind === 'townhall' && b.progress >= 1);
        if (!hall) continue;
        const stipend = Math.max(1, Math.round(TOWNHALL_INCOME * income(team)));
        this.players[team].gold += stipend;
        this.stats.goldGathered[team] += stipend;
        this.events.push({ type: 'gold', team, amount: stipend, x: hall.x, z: hall.z });
      }
      for (const node of this.buildings) {
        if (!node.alive || node.progress < 1) continue;
        if (node.kind !== 'mine') continue;
        const slots = MINE_SLOTS;
        const assigned = this.units.filter((u) => u.alive && u.kind === 'builder' && !u.npc && u.gatherId === node.id && dist(u, node) < 6);
        node.workers = assigned.slice(0, slots).map((u) => u.id);
        if (!assigned.length) continue;
        const team = assigned[0].team;
        if (node.team >= 0 && node.team !== team) continue;
        node.team = team;
        const per = MINE_GOLD * (MINE_LEVEL_MULT[node.level] ?? 1);
        const amount = Math.round(Math.min(slots, assigned.length) * per * income(team));
        this.players[team].gold += amount;
        this.stats.goldGathered[team] += amount;
        this.events.push({ type: 'gold', team, amount, x: node.x, z: node.z });
      }
    }
    if (this.crystalClock >= CRYSTAL_PERIOD) {
      this.crystalClock = 0;
      for (const node of this.buildings) {
        if (!node.alive || node.kind !== 'crystal') continue;
        const assigned = this.units.filter((u) => u.alive && u.kind === 'builder' && !u.npc && u.gatherId === node.id && dist(u, node) < 6);
        if (!assigned.length) continue;
        const team = assigned[0].team;
        const amount = Math.min(CRYSTAL_SLOTS, assigned.length);
        this.players[team].gems += amount;
        this.stats.gemsGathered[team] += amount;
        this.events.push({ type: 'gem', team, amount, x: node.x, z: node.z });
      }
    }
    if (this.gemClock >= GEM_INCOME_PERIOD) {
      this.gemClock = 0;
      const hall = this.buildings.find((b) => b.alive && b.team === 0 && b.kind === 'townhall');
      if (hall) {
        this.players[0].gems += 1;
        this.stats.gemsGathered[0] += 1;
        this.events.push({ type: 'gem', team: 0, amount: 1, x: hall.x, z: hall.z });
      }
    }
  }

  powersHud(team: TeamId): { id: PowerId; gems: number; cooldown: number; left: number }[] {
    return (Object.keys(POWERS) as PowerId[]).map((id) => ({
      id,
      gems: POWERS[id].gems,
      cooldown: POWERS[id].cooldown,
      left: this.players[team].powerCd[id],
    }));
  }

  private sampleTimeline(): void {
    this.stats.timeline.push({
      t: this.time,
      gold: [this.stats.goldGathered[0], this.stats.goldGathered[1]],
      gems: [this.stats.gemsGathered[0], this.stats.gemsGathered[1]],
      army: [this.unitUsed(0), this.unitUsed(1)],
      kills: [this.stats.kills[0], this.stats.kills[1]],
    });
    if (this.stats.timeline.length > 360) this.stats.timeline.shift();
  }

  private castPower(team: TeamId, power: PowerId, x?: number, z?: number): boolean {
    const player = this.players[team];
    const def = POWERS[power];
    if (!def || player.powerCd[power] > 0 || player.gems < def.gems) return false;
    const hall = this.buildings.find((b) => b.alive && b.team === team && b.kind === 'townhall');
    const cx = x ?? hall?.x ?? 0;
    const cz = z ?? hall?.z ?? 0;
    player.gems -= def.gems;
    player.powerCd[power] = def.cooldown;
    if (power === 'volley') {
      for (const unit of this.units) {
        if (!unit.alive || unit.team === team) continue;
        if (Math.hypot(unit.x - cx, unit.z - cz) <= def.radius) this.hurt(unit, 28, { team, kind: 'archer', faction: player.faction, soften: 0 } as Unit);
      }
      this.events.push({ type: 'hit', x: cx, z: cz, amount: 28, fire: false });
    } else if (power === 'heal') {
      for (const unit of this.units) {
        if (!unit.alive || unit.team !== team) continue;
        if (Math.hypot(unit.x - cx, unit.z - cz) <= def.radius) unit.hp = Math.min(unit.maxHp, unit.hp + 46);
      }
    } else if (power === 'reveal') {
      this.reveals.push({ team, x: cx, z: cz, radius: def.radius, until: this.time + 8 });
      this.updateFog();
    } else {
      const beast = this.spawnUnit(team, 'heavy', cx, cz);
      beast.beast = true;
      beast.command = 0;
      beast.maxHp = Math.round(beast.maxHp * 2.4);
      beast.hp = beast.maxHp;
      beast.bannerBearer = true;
    }
    this.events.push({ type: 'power', team, power, x: cx, z: cz });
    this.events.push({ type: 'notify', key: `notify.power.${power}` });
    return true;
  }

  private tickUnits(dt: number): void {
    for (const u of this.units) {
      if (!u.alive) continue;
      u.px = u.x;
      u.pz = u.z;
      u.cooldown = Math.max(0, u.cooldown - dt);
      u.abilityCd[0] = Math.max(0, u.abilityCd[0] - dt);
      u.abilityCd[1] = Math.max(0, u.abilityCd[1] - dt);
      u.repath = Math.max(0, u.repath - dt);
      if (u.npc) continue;
      if (u.airborne > 0) continue;

      if (u.order.kind === 'attack' || u.order.kind === 'attackMove') {
        const focus = u.order.targetId ? this.unit(u.order.targetId) ?? this.building(u.order.targetId) : null;
        const prey = focus && this.isEnemy(u.team, focus) ? focus : this.nearestEnemy(u, u.order.kind === 'attackMove' ? this.sight(u) : this.sight(u) * 0.72);
        if (prey) {
          this.fight(u, prey, dt);
          continue;
        }
        if (u.order.kind === 'attack' && !focus) {
          const next = this.nearestEnemy(u, 28) ?? this.buildings.find((b) => b.alive && b.kind === 'townhall' && b.team !== u.team) ?? null;
          if (next) {
            u.order = { kind: 'attack', x: next.x, z: next.z, targetId: next.id };
            u.path = this.nav.findPath(u.x, u.z, next.x, next.z, u.team);
            u.pathI = 0;
          } else {
            u.order = { kind: 'idle', x: u.x, z: u.z, targetId: null };
          }
        }
      }

      if (u.order.kind === 'gather' && u.gatherId) {
        const node = this.building(u.gatherId);
        if (!node) {
          u.gatherId = null;
          u.order = { kind: 'idle', x: u.x, z: u.z, targetId: null };
        } else if (dist(u, node) > 4.2) {
          this.follow(u, dt);
        }
        continue;
      }

      if (u.order.kind === 'build' && u.order.targetId) {
        const site = this.building(u.order.targetId);
        if (!site || site.progress >= 1) {
          u.order = { kind: 'idle', x: u.x, z: u.z, targetId: null };
        } else if (dist(u, site) > 4.4) {
          this.follow(u, dt);
        }
        continue;
      }

      if (u.order.kind === 'move' || u.order.kind === 'attackMove') this.follow(u, dt);
      else if (u.kind !== 'builder') {
        const prey = this.nearestEnemy(u, this.sight(u) * 0.55);
        if (prey) this.fight(u, prey, dt);
      }
    }
  }

  private fight(u: Unit, prey: Unit | Building, dt: number): void {
    const stats = UNIT_STATS[u.faction][u.kind];
    const ranged = stats.range > 4 || (u.kind === 'hero' && u.stance === 'ranged');
    let reach = ranged ? Math.max(stats.range, u.kind === 'hero' ? 9 : stats.range) : stats.range;
    if (heightAt(this.map, u.x, u.z) > heightAt(this.map, prey.x, prey.z) + HIGH_GROUND_DELTA) reach *= HIGH_GROUND_RANGE;
    const range = reach + (isBuilding(prey) ? BUILDING_RADIUS[prey.kind] + 0.8 : 0.6);
    if (dist(u, prey) > range) {
      const dest = u.path[u.path.length - 1];
      const stale = !u.path.length || !dest || distPoint(dest, prey) > 2.4;
      const arrived = u.pathI >= u.path.length;
      if ((stale || arrived) && u.repath <= 0) {
        u.path = this.nav.findPath(u.x, u.z, prey.x, prey.z, u.team);
        u.pathI = 0;
        u.repath = 0.35;
      }
      this.follow(u, dt);
      return;
    }
    u.facing = Math.atan2(prey.x - u.x, prey.z - u.z);
    if (u.cooldown > 0) return;
    const fire = this.hasFire(u);
    let dmg = stats.damage * (1 + (u.level - 1) * 0.08) * (u.beast ? 1.8 : 1);
    if (u.command === 1 && stats.members > 1) dmg /= stats.members;
    if (u.bannerBearer) dmg *= 1.12;
    if (u.rallyBuff > 0) dmg *= 1.3;
    dmg *= this.itemDamage(u);
    if (!isBuilding(prey) && 'kind' in prey) dmg *= counterMultiplier(u.kind, prey.kind);
    if (u.kind === 'hero') dmg *= 1;
    const cd = stats.cooldown / this.itemAttackSpeed(u);
    u.cooldown = cd;
    if (ranged) {
      this.launch(u.team, u.x, u.z, 1.6, prey, dmg, 28, fire ? 'fire' : 'arrow', u.kind, fire);
      this.events.push({ type: 'shot', x: u.x, z: u.z, kind: fire ? 'fire' : 'arrow' });
    } else {
      this.hurt(prey, dmg, u);
      if (fire) this.ignite(prey);
      if (u.kind === 'heavy') this.knockback(u, prey);
      if (u.kind === 'hero' && this.players[u.team].items.includes('braceletOfSoften') && !isBuilding(prey)) prey.soften = 4;
      this.events.push({ type: 'shot', x: prey.x, z: prey.z, kind: 'sword' });
      this.events.push({ type: 'hit', x: prey.x, z: prey.z, amount: dmg, fire });
    }
  }

  private tickTowers(dt: number): void {
    for (const b of this.buildings) {
      if (!b.alive || (b.kind !== 'tower' && b.kind !== 'catapult') || b.progress < 1 || b.team < 0) continue;
      b.cooldown = Math.max(0, b.cooldown - dt);
      if (b.cooldown > 0) continue;
      const catapult = b.kind === 'catapult';
      let towerRange = catapult ? CATAPULT_RANGE : TOWER_RANGE;
      if (heightAt(this.map, b.x, b.z) > 1.6) towerRange *= HIGH_GROUND_RANGE;
      const prey = this.nearestEnemyTo(b.team as TeamId, b.x, b.z, towerRange);
      if (!prey) continue;
      b.cooldown = catapult ? CATAPULT_COOLDOWN : TOWER_COOLDOWN;
      const towerDamage = (catapult ? CATAPULT_DAMAGE : TOWER_DAMAGE) * ('order' in prey ? counterMultiplier('tower', prey.kind) : 1);
      this.launch(b.team as TeamId, b.x, b.z, catapult ? 3.2 : 4.2, prey, towerDamage, catapult ? 22 : 32, 'tower', 'tower', catapult);
      this.events.push({ type: 'shot', x: b.x, z: b.z, kind: catapult ? 'fire' : 'tower' });
    }
  }

  private tickProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      const target = this.unit(p.targetId) ?? this.building(p.targetId);
      if (target) {
        p.tx = target.x;
        p.tz = target.z;
      }
      const dx = p.tx - p.x;
      const dz = p.tz - p.z;
      const d = Math.hypot(dx, dz) || 1;
      const step = p.speed * dt;
      const span = Math.hypot(p.tx - p.sx, p.tz - p.sz) || 1;
      if (d <= step + 0.4) {
        if (target) {
          const attacker = { team: p.team, kind: p.attackerKind === 'tower' ? 'archer' : p.attackerKind, faction: this.players[p.team].faction, soften: 0 } as Unit;
          this.hurt(target, p.damage, attacker);
          if (p.fire) this.ignite(target, p.attackerKind === 'archer');
          if (p.kind === 'tower' && p.fire) this.flingAround(p.tx, p.tz, p.team, 3.4, 7.5);
          this.events.push({ type: 'hit', x: p.tx, z: p.tz, amount: p.damage, fire: p.fire });
        }
        p.speed = -1;
      } else {
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
        const flown = Math.hypot(p.x - p.sx, p.z - p.sz);
        const t = Math.max(0, Math.min(1, flown / span));
        p.y = 1.4 + Math.sin(t * Math.PI) * (p.kind === 'tower' ? 3.4 : 2.2);
      }
    }
    const live: Projectile[] = [];
    for (const p of this.projectiles) {
      if (p.speed > 0) live.push(p);
      else this.shots.release(p);
    }
    this.projectiles = live;
  }

  private tickBuffs(dt: number): void {
    for (const u of this.units) {
      if (!u.alive) continue;
      u.rallyBuff = Math.max(0, u.rallyBuff - dt);
      u.slow = Math.max(0, u.slow - dt);
      u.stanceCd = Math.max(0, u.stanceCd - dt);
      u.soften = Math.max(0, u.soften - dt);
      if (u.burn > 0) {
        u.burn = Math.max(0, u.burn - dt);
        u.hp -= (u.burn > BURN_TIME ? FIRE_ARROW_DPS : BURN_DPS) * dt;
        if (u.hp <= 0) {
          u.alive = false;
          u.hp = 0;
          this.events.push({ type: 'death', id: u.id, x: u.x, z: u.z, building: false });
        }
      }
    }
    for (const b of this.buildings) {
      if (!b.alive || b.burn <= 0) continue;
      b.burn = Math.max(0, b.burn - dt);
      b.hp -= (b.burn > BURN_TIME ? FIRE_ARROW_DPS : BURN_DPS) * 0.6 * dt;
      if (b.hp <= 0) this.destroyBuilding(b, b.lastHitTeam);
    }
  }

  private follow(u: Unit, dt: number): void {
    if (u.pathI >= u.path.length) {
      if (u.order.kind === 'move' || u.order.kind === 'attackMove') {
        u.order = { kind: 'idle', x: u.x, z: u.z, targetId: null };
      }
      return;
    }
    const goal = u.path[u.pathI];
    const dx = goal.x - u.x;
    const dz = goal.z - u.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.45) {
      u.pathI += 1;
      return;
    }
    const stats = UNIT_STATS[u.faction][u.kind];
    let speed = stats.speed;
    if (u.slow > 0) speed *= 0.62;
    let sx = dx / d;
    let sz = dz / d;
    this.hash.query(u.x, u.z, 2.4, this.nearby);
    let sepX = 0;
    let sepZ = 0;
    let cohX = 0;
    let cohZ = 0;
    let aliX = 0;
    let aliZ = 0;
    let mates = 0;
    for (const other of this.nearby) {
      if (other.id === u.id || !other.alive) continue;
      const ox = u.x - other.x;
      const oz = u.z - other.z;
      const od = Math.hypot(ox, oz) || 0.05;
      if (od < 1.35) {
        sepX += ox / od;
        sepZ += oz / od;
      }
      if (other.squadId === u.squadId) {
        cohX += other.x;
        cohZ += other.z;
        aliX += Math.sin(other.facing);
        aliZ += Math.cos(other.facing);
        mates += 1;
      }
    }
    if (mates) {
      cohX = cohX / mates - u.x;
      cohZ = cohZ / mates - u.z;
    }
    sx += sepX * 0.55 + cohX * 0.04 + aliX * 0.05;
    sz += sepZ * 0.55 + cohZ * 0.04 + aliZ * 0.05;
    const sl = Math.hypot(sx, sz) || 1;
    const step = Math.min(d, speed * dt);
    const nx = u.x + (sx / sl) * step;
    const nz = u.z + (sz / sl) * step;
    const cell = worldToCell(nx, nz);
    if (this.nav.walkable(cell.cx, cell.cz, u.team)) {
      u.x = nx;
      u.z = nz;
    } else {
      u.x += (dx / d) * step;
      u.z += (dz / d) * step;
    }
    u.facing = Math.atan2(sx, sz);
  }

  private separate(): void {
    for (const a of this.units) {
      if (!a.alive) continue;
      this.hash.query(a.x, a.z, 1.6, this.nearby);
      for (const b of this.nearby) {
        if (b.id <= a.id || !b.alive) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const min = a.kind === 'hero' || b.kind === 'hero' ? 1.5 : 1.15;
        if (d < min) {
          const push = (min - Math.max(d, 0.02)) * 0.42;
          const nx = d > 0.001 ? dx / d : 0.7;
          const nz = d > 0.001 ? dz / d : 0.3;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
        }
      }
    }
  }

  private hurt(target: Unit | Building, amount: number, attacker: Unit): void {
    if (!target.alive) return;
    let dmg = amount;
    if (attacker.soften > 0) dmg *= 0.75;
    if (!isBuilding(target)) {
      dmg *= this.itemArmor(target);
      if (target.slow > 0 && attacker.faction === 'orcs') dmg *= 1.2;
    } else {
      dmg *= target.kind === 'wall' || target.kind === 'gate' ? 0.85 : 0.78;
    }
    target.hp -= dmg;
    if (isBuilding(target) && (attacker.team === 0 || attacker.team === 1)) target.lastHitTeam = attacker.team;
    if (target.team === 0 || target.team === 1) {
      const team = target.team as TeamId;
      if (this.attackAlert[team] <= 0 && team === 0) {
        this.events.push({ type: 'underAttack', team });
        this.attackAlert[team] = 12;
      } else if (team === 1) {
        this.attackAlert[team] = 8;
      }
    }
    if (target.hp > 0) {
      if (isBuilding(target)) target.state = target.hp / target.maxHp < 0.45 ? 'burning' : target.state;
      return;
    }
    target.alive = false;
    target.hp = 0;
    if (isBuilding(target)) {
      this.destroyBuilding(target, attacker.team);
    } else {
      this.events.push({ type: 'death', id: target.id, x: target.x, z: target.z, building: false });
      this.stats.kills[attacker.team] += 1;
      this.grantXp(attacker, target.kind === 'hero' ? 40 : 12);
      if (target.bannerBearer) {
        const heir = this.units.find((u) => u.alive && u.squadId === target.squadId && u.id !== target.id);
        if (heir) heir.bannerBearer = true;
      }
      if (target.kind === 'hero') {
        this.players[target.team].heroDead = true;
        this.players[target.team].heroId = null;
        this.events.push({ type: 'notify', key: 'notify.heroFell' });
      }
    }
  }

  private dropItem(team: TeamId): void {
    const pool: ItemId[] = ['ringOfJu', 'megaBihSword', 'yablaka', 'braceletOfSoften'];
    const item = pool[this.rng.int(0, pool.length - 1)];
    if (!this.players[team].items.includes(item) || item === 'yablaka') {
      this.players[team].items.push(item);
      const hero = this.players[team].heroId ? this.unit(this.players[team].heroId!) : undefined;
      if (hero) this.applyHeroItems(hero);
      this.events.push({ type: 'notify', key: 'notify.itemDrop' });
    }
  }

  private grantXp(attacker: Unit, amount: number): void {
    if (attacker.kind !== 'hero' && attacker.kind !== 'builder' && !attacker.npc) this.grantSquadXp(attacker, amount);
    const hero = this.players[attacker.team].heroId ? this.unit(this.players[attacker.team].heroId!) : undefined;
    const receiver = attacker.kind === 'hero' ? attacker : hero && dist(hero, attacker) < 16 ? hero : null;
    if (!receiver) return;
    receiver.xp += amount;
    this.events.push({ type: 'xp', team: receiver.team, amount, x: receiver.x, z: receiver.z });
    while (receiver.level < HERO_MAX_LEVEL && receiver.xp >= xpForLevel(receiver.level)) {
      receiver.xp -= xpForLevel(receiver.level);
      receiver.level += 1;
      receiver.maxHp += 40;
      receiver.hp = Math.min(receiver.maxHp, receiver.hp + 80);
      this.events.push({ type: 'levelup', id: receiver.id, x: receiver.x, z: receiver.z, level: receiver.level });
    }
  }

  private aoe(team: TeamId, hero: Unit, x: number, z: number, radius: number, damage: number): void {
    for (const u of this.units) {
      if (!u.alive || u.team === team) continue;
      if (Math.hypot(u.x - x, u.z - z) <= radius) this.hurt(u, damage, hero);
    }
    for (const b of this.buildings) {
      if (!b.alive || b.team === team || b.team < 0) continue;
      if (Math.hypot(b.x - x, b.z - z) <= radius + 1) this.hurt(b, damage * 0.7, hero);
    }
    this.events.push({ type: 'hit', x, z, amount: damage, fire: true });
  }

  private applyHeroItems(hero: Unit): void {
    const base = UNIT_STATS[hero.faction].hero.hp + (hero.level - 1) * 40;
    hero.maxHp = base;
    hero.hp = Math.min(hero.hp, hero.maxHp);
  }

  private itemDamage(u: Unit): number {
    if (u.kind !== 'hero') return 1;
    let m = 1;
    for (const id of this.players[u.team].items) m += itemById(id).damage ?? 0;
    if (u.faction === 'humans' && this.players[u.team].upgrades.includes('fireSwords')) m += 0.1;
    return m;
  }

  private itemAttackSpeed(u: Unit): number {
    if (u.kind !== 'hero') return 1;
    let m = 1;
    for (const id of this.players[u.team].items) m += itemById(id).attackSpeed ?? 0;
    return m;
  }

  private itemArmor(u: Unit): number {
    if (u.kind !== 'hero') return 1;
    let reduce = 0;
    for (const id of this.players[u.team].items) reduce += itemById(id).armor ?? 0;
    return Math.max(0.5, 1 - reduce);
  }

  private hasFire(u: Unit): boolean {
    const ups = this.players[u.team].upgrades;
    if (u.kind === 'archer') return ups.includes('fireArrows');
    if (u.kind === 'infantry' || u.kind === 'heavy') return ups.includes('fireSwords');
    return false;
  }

  private sight(u: Unit): number {
    return UNIT_STATS[u.faction][u.kind].sight;
  }

  private nearestEnemy(u: Unit, range: number): Unit | Building | null {
    return this.nearestEnemyTo(u.team, u.x, u.z, range);
  }

  private nearestEnemyTo(team: TeamId, x: number, z: number, range: number): Unit | Building | null {
    let best: Unit | Building | null = null;
    let bestD = range;
    this.hash.query(x, z, range, this.nearby);
    for (const other of this.nearby) {
      if (!other.alive || other.team === team) continue;
      const d = Math.hypot(other.x - x, other.z - z);
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    for (const b of this.buildings) {
      if (!b.alive || b.team === team || b.team < 0) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  private isEnemy(team: TeamId, target: Unit | Building): boolean {
    return target.alive && target.team !== team && target.team !== -1;
  }

  private spawnLumberjacks(mill: Building): void {
    if (mill.team !== 0 && mill.team !== 1) return;
    const have = this.units.filter((u) => u.alive && u.npc && u.gatherId === mill.id).length;
    for (let i = have; i < LUMBERJACKS_PER_MILL; i++) {
      const jack = this.spawnUnit(mill.team, 'builder', mill.x + 2.2 + i, mill.z + 2.4);
      jack.npc = true;
      jack.command = 0;
      jack.gatherId = mill.id;
      jack.squadId = jack.id;
    }
  }

  private tickLumberjacks(dt: number): void {
    for (const mill of this.buildings) {
      if (mill.alive && mill.kind === 'sawmill' && mill.progress >= 1 && mill.team >= 0) this.spawnLumberjacks(mill);
    }
    for (const jack of this.units) {
      if (!jack.alive || !jack.npc) continue;
      jack.px = jack.x;
      jack.pz = jack.z;
      jack.repath = Math.max(0, jack.repath - dt);
      const mill = jack.gatherId ? this.building(jack.gatherId) : undefined;
      if (!mill || mill.kind !== 'sawmill' || mill.team !== jack.team) {
        jack.alive = false;
        continue;
      }
      if (jack.carrying) {
        if (dist(jack, mill) > 3.6) {
          jack.order = { kind: 'move', x: mill.x, z: mill.z, targetId: mill.id };
          if ((!jack.path.length || jack.pathI >= jack.path.length) && jack.repath <= 0) {
            jack.path = this.nav.findPath(jack.x, jack.z, mill.x, mill.z, jack.team);
            jack.pathI = 0;
            jack.repath = 0.4;
          }
          this.follow(jack, dt);
        } else {
          const amount = Math.max(1, Math.round(TIMBER_GOLD * (SAWMILL_LEVEL_MULT[mill.level] ?? 1) * (this.players[jack.team].isAI ? DIFFICULTY[this.config.difficulty].income : 1)));
          this.players[jack.team].gold += amount;
          this.stats.goldGathered[jack.team] += amount;
          this.events.push({ type: 'gold', team: jack.team, amount, x: mill.x, z: mill.z });
          jack.carrying = false;
          jack.chopId = null;
          jack.order = { kind: 'idle', x: jack.x, z: jack.z, targetId: null };
        }
        continue;
      }
      let tree = jack.chopId !== null ? this.map.trees[jack.chopId] : undefined;
      if (!tree || !tree.alive) {
        let best = -1;
        let bestD = 34;
        for (let i = 0; i < this.map.trees.length; i++) {
          const candidate = this.map.trees[i];
          if (!candidate.alive) continue;
          const d = Math.hypot(candidate.x - mill.x, candidate.z - mill.z);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        jack.chopId = best >= 0 ? best : null;
        tree = best >= 0 ? this.map.trees[best] : undefined;
        jack.chopLeft = CHOP_TIME;
        jack.path = [];
      }
      if (!tree) {
        jack.order = { kind: 'idle', x: jack.x, z: jack.z, targetId: null };
        continue;
      }
      if (Math.hypot(jack.x - tree.x, jack.z - tree.z) > 1.7) {
        jack.order = { kind: 'move', x: tree.x, z: tree.z, targetId: null };
        if ((!jack.path.length || jack.pathI >= jack.path.length || Math.hypot(jack.path[jack.path.length - 1].x - tree.x, jack.path[jack.path.length - 1].z - tree.z) > 2) && jack.repath <= 0) {
          jack.path = this.nav.findPath(jack.x, jack.z, tree.x, tree.z, jack.team);
          jack.pathI = 0;
          jack.repath = 0.4;
        }
        this.follow(jack, dt);
      } else {
        jack.facing = Math.atan2(tree.x - jack.x, tree.z - jack.z);
        jack.chopLeft -= dt;
        if (jack.chopLeft <= 0) {
          tree.alive = false;
          this.treesChanged += 1;
          jack.carrying = true;
          jack.path = [];
        }
      }
    }
  }

  private grantSquadXp(attacker: Unit, amount: number): void {
    const mates = this.units.filter((u) => u.alive && u.squadId === attacker.squadId && u.team === attacker.team);
    for (const mate of mates) {
      mate.xp += amount;
      while (mate.level < SQUAD_MAX_LEVEL && mate.xp >= xpForLevel(mate.level)) {
        mate.xp -= xpForLevel(mate.level);
        mate.level += 1;
        mate.armorTier = mate.level;
        mate.maxHp = Math.round(mate.maxHp * 1.08);
        mate.hp = Math.min(mate.maxHp, mate.hp + Math.round(mate.maxHp * 0.2));
        this.events.push({ type: 'levelup', id: mate.id, x: mate.x, z: mate.z, level: mate.level });
      }
    }
  }

  private nearForest(x: number, z: number): boolean {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      if (terrainAt(this.map, x + Math.cos(a) * 8, z + Math.sin(a) * 8) === 'forest') return true;
    }
    return terrainAt(this.map, x, z) === 'forest';
  }

  updateFog(): void {
    this.fogVisible.fill(0);
    const reveal = (x: number, z: number, radius: number) => {
      const c = worldToCell(x, z);
      const r = Math.ceil(radius / 2.4);
      for (let cz = c.cz - r; cz <= c.cz + r; cz++) {
        for (let cx = c.cx - r; cx <= c.cx + r; cx++) {
          if (cx < 0 || cz < 0 || cx >= MAP_CELLS || cz >= MAP_CELLS) continue;
          const wx = (cx + 0.5) * 2.4;
          const wz = (cz + 0.5) * 2.4;
          if ((wx - x) ** 2 + (wz - z) ** 2 <= radius * radius) {
            const i = cz * MAP_CELLS + cx;
            this.fogVisible[i] = 1;
            this.fogExplored[i] = 1;
          }
        }
      }
    };
    for (const spot of this.reveals) {
      if (spot.team === 0 && spot.until > this.time) reveal(spot.x, spot.z, spot.radius);
    }
    this.reveals = this.reveals.filter((spot) => spot.until > this.time);
    for (const u of this.units) if (u.alive && u.team === 0) reveal(u.x, u.z, this.sight(u));
    for (const b of this.buildings) {
      if (!b.alive || b.team !== 0) continue;
      const radius = b.kind === 'tower' || b.kind === 'catapult' ? 16 : 12;
      reveal(b.x, b.z, radius);
    }
  }

  visibleToPlayer(x: number, z: number): boolean {
    const c = worldToCell(x, z);
    return this.fogVisible[c.cz * MAP_CELLS + c.cx] === 1;
  }

  exploredToPlayer(x: number, z: number): boolean {
    const c = worldToCell(x, z);
    return this.fogExplored[c.cz * MAP_CELLS + c.cx] === 1;
  }

  fogAt(x: number, z: number): 'hidden' | 'explored' | 'visible' {
    if (this.visibleToPlayer(x, z)) return 'visible';
    if (this.exploredToPlayer(x, z)) return 'explored';
    return 'hidden';
  }

  treeAlive(index: number): boolean {
    return this.map.trees[index]?.alive === true;
  }

  private checkEnd(): void {
    const playerTH = this.buildings.find((b) => b.team === 0 && b.kind === 'townhall');
    const enemyTH = this.buildings.find((b) => b.team === 1 && b.kind === 'townhall');
    if (enemyTH && !enemyTH.alive) {
      this.winner = 0;
      this.events.push({ type: 'end', winner: 0 });
    } else if (playerTH && !playerTH.alive) {
      this.winner = 1;
      this.events.push({ type: 'end', winner: 1 });
    }
  }

  private thinkAI(): void {
    const team: TeamId = 1;
    const player = this.players[team];
    const builders = this.units.filter((u) => u.alive && u.team === team && u.kind === 'builder' && !u.npc);
    const army = this.units.filter((u) => u.alive && u.team === team && u.kind !== 'builder' && u.kind !== 'hero');
    const hero = player.heroId ? this.unit(player.heroId) : undefined;
    const th = this.buildings.find((b) => b.alive && b.team === team && b.kind === 'townhall');
    if (!th) return;

    const idleBuilders = builders.filter((b) => b.order.kind === 'idle' || (b.gatherId && !this.building(b.gatherId)));
    const mines = this.buildings.filter((b) => b.alive && b.kind === 'mine' && (b.team < 0 || b.team === team));
    mines.sort((a, b) => dist(a, th) - dist(b, th));
    for (const builder of idleBuilders) {
      const crystal = this.buildings.find((b) => b.alive && b.kind === 'crystal' && this.units.filter((u) => u.gatherId === b.id).length < 1 && dist(b, th) < 46);
      const mine = mines.find((m) => this.units.filter((u) => u.alive && u.gatherId === m.id && u.team === team).length < MINE_SLOTS);
      const target = (player.gems < 8 && crystal) || mine;
      if (target) this.orderGather(team, [builder.id], target.id);
    }

    const has = (kind: BuildingKind) => this.buildings.some((b) => b.alive && b.team === team && b.kind === kind);
    const buildingNow = this.buildings.some((b) => b.alive && b.team === team && b.progress < 1);
    const freeBuilders = builders.filter((b) => b.order.kind !== 'build');
    const tryBuild = (kind: BuildingKind) => {
      if (buildingNow || has(kind) && kind !== 'house' && kind !== 'tower') return false;
      if (kind === 'house' && this.buildings.filter((b) => b.alive && b.team === team && b.kind === 'house').length >= 5) return false;
      if (kind === 'tower' && this.buildings.filter((b) => b.alive && b.team === team && b.kind === 'tower').length >= 2) return false;
      const plot = this.map.plots.find((p) => p.team === team && this.canPlacePlot(team, p.id, kind));
      if (!plot || !freeBuilders.length) return false;
      return this.orderBuild(team, freeBuilders.slice(0, 2).map((b) => b.id), kind, plot.id);
    };

    if (!has('sawmill')) tryBuild('sawmill');
    else if (!has('house')) tryBuild('house');
    else if (!has('barracks')) tryBuild('barracks');
    else if (!has('tower')) tryBuild('tower');
    else if (this.unitUsed(team) + this.queuedCap(team) + 8 > this.unitCap(team)) tryBuild('house');
    else if (!has('archery')) tryBuild('archery');
    else if (!has('heavy') && this.time > 70) tryBuild('heavy');
    else if (this.config.difficulty !== 'easy' && this.buildings.filter((b) => b.alive && b.team === team && b.kind === 'tower').length < 2) tryBuild('tower');

    const trainFrom = (kind: BuildingKind, unit: UnitKind) => {
      const b = this.buildings.find((x) => x.alive && x.team === team && x.kind === kind && x.progress >= 1 && x.queue.length < 2);
      if (b) this.orderTrain(team, b.id, unit);
    };
    if (builders.length < 5) trainFrom('townhall', 'builder');
    const squadsOf = (kind: UnitKind) => new Set(army.filter((u) => u.kind === kind).map((u) => u.squadId)).size;
    if (squadsOf('infantry') < 2 + this.aiWave) trainFrom('barracks', 'infantry');
    if (this.time > 80 && squadsOf('archer') < 2) trainFrom('archery', 'archer');
    if (this.time > 140 && squadsOf('heavy') < 1) trainFrom('heavy', 'heavy');
    if (this.time > 160 && this.buildings.filter((b) => b.alive && b.team === team && b.kind === 'wall').length < 4 + this.aiWave) {
      const spot = this.nav.nearestWalkable(th.x - 8, th.z + 6, team);
      const buildersNow = builders.filter((b) => b.order.kind !== 'build');
      if (buildersNow[0]) this.orderFreeBuild(team, [buildersNow[0].id], 'wall', spot.x, spot.z);
    }

    const barracks = this.buildings.find((b) => b.alive && b.team === team && b.kind === 'barracks' && b.progress >= 1);
    const ownMine = this.buildings.find((b) => b.alive && (b.kind === 'mine' || b.kind === 'sawmill') && b.team === team && b.level < ECO_MAX_LEVEL && player.gold > 220);
    if (ownMine && this.time > 90) this.orderMineUpgrade(team, ownMine.id);
    if (barracks && !player.upgrades.includes('fireSwords') && player.gold > 180) this.orderUpgrade(team, barracks.id, 'fireSwords');
    const archery = this.buildings.find((b) => b.alive && b.team === team && b.kind === 'archery' && b.progress >= 1);
    if (archery && !player.upgrades.includes('fireArrows') && player.gold > 200) this.orderUpgrade(team, archery.id, 'fireArrows');

    if (!hero && player.gems >= (player.heroDead ? HERO_REVIVE_GEMS : HERO_RECRUIT_GEMS)) this.recruitHero(team);
    if (hero && player.gems >= 5 && !player.items.includes('megaBihSword')) this.buyItem(team, 'megaBihSword');
    if (hero && hero.hp < hero.maxHp * 0.45 && player.items.includes('yablaka')) this.useItem(team, 'yablaka');
    if (hero && hero.abilityCd[0] <= 0) this.castAbility(team, 0);
    if (hero && hero.abilityCd[1] <= 0) {
      const prey = this.nearestEnemy(hero, 8);
      if (prey) this.castAbility(team, 1, prey.x, prey.z, prey.id);
    }

    const need = DIFFICULTY[this.config.difficulty].armyNeed + Math.floor(this.aiWave / 2);
    const threatened = this.units.some((u) => u.alive && u.team === 0 && dist(u, th) < 22);
    const inGrace = this.time < DIFFICULTY[this.config.difficulty].gracePeriod;
    if (threatened) {
      const foes = this.units.filter((u) => u.alive && u.team === 0 && dist(u, th) < 26);
      if (foes[0]) this.orderAttack(team, army.concat(hero ? [hero] : []).map((u) => u.id), foes[0].id);
    } else if (inGrace) {
      for (const u of army) {
        if (u.order.kind === 'attack' || u.order.kind === 'attackMove') {
          u.order = { kind: 'idle', x: u.x, z: u.z, targetId: null };
          u.path = [];
        }
      }
    } else if (army.some((u) => u.order.kind === 'attack')) {
      const idleArmy = army.filter((u) => u.order.kind === 'idle');
      const target = this.pickRaidTarget();
      if (target && idleArmy.length) this.orderAttack(team, idleArmy.map((u) => u.id), target.id);
    } else if (this.time >= this.aiWaveAt && new Set(army.map((u) => u.squadId)).size >= need) {
      const target = this.pickRaidTarget();
      const squad = army.concat(hero ? [hero] : []);
      if (target) this.orderAttack(team, squad.map((u) => u.id), target.id);
      this.aiWave += 1;
      this.aiWaveAt = this.time + DIFFICULTY[this.config.difficulty].waveGap;
      this.events.push({ type: 'notify', key: 'notify.wave' });
    }

    void heightAt;
  }

  private pickRaidTarget(): Building | null {
    const grace = this.time < DIFFICULTY[this.config.difficulty].gracePeriod;
    const enemy = this.buildings.filter((b) => b.alive && b.team === 0 && !(grace && (b.kind === 'mine' || b.kind === 'sawmill' || b.kind === 'crystal')));
    const order: BuildingKind[] = this.aiWave >= 3
      ? ['townhall', 'barracks', 'archery', 'heavy', 'tower', 'sawmill', 'house']
      : ['tower', 'sawmill', 'barracks', 'house', 'archery', 'townhall'];
    for (const kind of order) {
      const found = enemy.find((b) => b.kind === kind);
      if (found) return found;
    }
    return enemy[0] ?? null;
  }

  graceLeft(): number {
    return Math.max(0, DIFFICULTY[this.config.difficulty].gracePeriod - this.time);
  }

  heroHud(team: TeamId): { hp: number; maxHp: number; level: number; xp: number; abilityCd: [number, number]; stance: 'melee' | 'ranged'; stanceCd: number } | null {
    const id = this.players[team].heroId;
    const hero = id ? this.unit(id) : undefined;
    if (!hero) return null;
    return { hp: hero.hp, maxHp: hero.maxHp, level: hero.level, xp: hero.xp, abilityCd: [...hero.abilityCd], stance: hero.stance, stanceCd: hero.stanceCd };
  }

  private toggleStance(team: TeamId): boolean {
    const hero = this.players[team].heroId ? this.unit(this.players[team].heroId!) : undefined;
    if (!hero || hero.stanceCd > 0) return false;
    hero.stance = hero.stance === 'melee' ? 'ranged' : 'melee';
    hero.stanceCd = 6;
    return true;
  }

  private rebuildHash(): void {
    this.hash.clear();
    for (const unit of this.units) if (unit.alive) this.hash.insert(unit);
  }

  private launch(team: TeamId, x: number, z: number, y: number, prey: Unit | Building, damage: number, speed: number, kind: Projectile['kind'], attackerKind: Projectile['attackerKind'], fire: boolean): void {
    const shot = this.shots.acquire();
    shot.id = this.nextId++;
    shot.team = team;
    shot.x = x;
    shot.z = z;
    shot.y = y;
    shot.sx = x;
    shot.sz = z;
    shot.tx = prey.x;
    shot.tz = prey.z;
    shot.targetId = prey.id;
    shot.damage = damage;
    shot.speed = speed;
    shot.kind = kind;
    shot.attackerKind = attackerKind;
    shot.fire = fire;
    this.projectiles.push(shot);
  }

  private ignite(target: Unit | Building, fireArrow = false): void {
    target.burn = fireArrow ? FIRE_ARROW_BURN : BURN_TIME;
    if (isBuilding(target) && target.alive) target.state = 'burning';
  }

  private knockback(attacker: Unit, prey: Unit | Building): void {
    if (isBuilding(prey)) return;
    const charging = attacker.order.kind === 'attack' || attacker.order.kind === 'attackMove' || Math.hypot(attacker.x - attacker.px, attacker.z - attacker.pz) > 0.08;
    const troll = attacker.faction === 'orcs';
    const force = troll ? 9.2 : charging ? 8.4 : 5.6;
    this.fling(prey, prey.x - attacker.x, prey.z - attacker.z, force);
  }

  private flingAround(x: number, z: number, team: TeamId, radius: number, force: number): void {
    for (const unit of this.units) {
      if (!unit.alive || unit.team === team) continue;
      let dx = unit.x - x;
      let dz = unit.z - z;
      if (Math.hypot(dx, dz) <= radius) {
        if (Math.hypot(dx, dz) < 0.25) {
          dx = 1;
          dz = 0.35;
        }
        this.fling(unit, dx, dz, force);
      }
    }
  }

  private fling(prey: Unit, dx: number, dz: number, force: number): void {
    const d = Math.hypot(dx, dz) || 1;
    prey.flingVx = (dx / d) * force;
    prey.flingVz = (dz / d) * force;
    prey.airborne = Math.max(prey.airborne, 0.42);
    prey.flingY = Math.max(prey.flingY, 0.35);
    prey.path = [];
    prey.pathI = 0;
    this.events.push({ type: 'fling', id: prey.id, x: prey.x, z: prey.z, force });
  }

  private tickFling(dt: number): void {
    for (const unit of this.units) {
      if (!unit.alive || unit.airborne <= 0) {
        unit.flingY = 0;
        continue;
      }
      unit.airborne = Math.max(0, unit.airborne - dt);
      unit.flingY = Math.max(0, unit.flingY + FLING_GRAVITY * 0.08 * dt - FLING_GRAVITY * (0.42 - unit.airborne) * dt);
      const nx = unit.x + unit.flingVx * dt;
      const nz = unit.z + unit.flingVz * dt;
      const cell = worldToCell(nx, nz);
      if (this.nav.walkable(cell.cx, cell.cz, unit.team)) {
        unit.x = nx;
        unit.z = nz;
      }
      unit.flingVx *= 0.86;
      unit.flingVz *= 0.86;
      if (unit.airborne <= 0) {
        unit.flingVx = 0;
        unit.flingVz = 0;
        unit.flingY = 0;
      }
    }
  }

  private destroyBuilding(target: Building, attackerTeam: TeamId | -1): void {
    target.alive = false;
    target.hp = 0;
    target.state = 'destroyed';
    if (target.kind === 'townhall' && (attackerTeam === 0 || attackerTeam === 1)) this.capturedHall[attackerTeam] = true;
    this.nav.stamp(target.x, target.z, BUILDING_RADIUS[target.kind] * 0.85, 0);
    this.events.push({ type: 'death', id: target.id, x: target.x, z: target.z, building: true });
    if (target.team === 0 || target.team === 1) this.stats.buildingsLost[target.team] += 1;
    const loot = BUILDING_LOOT[target.kind];
    if (attackerTeam === 0 || attackerTeam === 1) {
      this.players[attackerTeam].gold += loot.gold;
      this.players[attackerTeam].gems += loot.gems;
      if (loot.gold) this.events.push({ type: 'gold', team: attackerTeam, amount: loot.gold, x: target.x, z: target.z });
      if (loot.gems) this.events.push({ type: 'gem', team: attackerTeam, amount: loot.gems, x: target.x, z: target.z });
      if (loot.gems && this.rng.next() < 0.35) this.dropItem(attackerTeam);
    }
    for (const u of this.units) {
      if (u.gatherId === target.id) u.gatherId = null;
    }
  }

  private refreshBuildingStates(): void {
    for (const b of this.buildings) {
      if (!b.alive) {
        b.state = 'destroyed';
        continue;
      }
      if (b.progress < 1) b.state = b.progress <= 0 ? 'placing' : 'scaffolding';
      else if (b.burn > 0 || b.hp / b.maxHp < 0.45) b.state = 'burning';
      else b.state = 'active';
    }
  }
}

function dist(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
function distPoint(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
function isBuilding(target: Unit | Building): target is Building {
  return (target as Building).progress !== undefined && (target as Unit).order === undefined;
}

export function otherFaction(faction: FactionId): FactionId {
  return faction === 'humans' ? 'orcs' : 'humans';
}
