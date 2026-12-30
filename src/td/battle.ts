import { pathLength, pointOnPath, type BattleMap, type Point } from './path';

export type Faction = 'humans' | 'orcs';
export type TowerLine = 'ranged' | 'barracks' | 'magic' | 'artillery';
export type CreepKind = 'infantry' | 'runner' | 'brute' | 'siege' | 'flyer' | 'boss';
export type Priority = 'first' | 'strong' | 'close';

export interface Soldier {
  id: number;
  rank: number;
  alive: boolean;
}

export interface Tower {
  id: number;
  line: TowerLine;
  level: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  priority: Priority;
  soldiers: number[];
  rally: Point;
}

export interface Creep {
  id: number;
  kind: CreepKind;
  hp: number;
  maxHp: number;
  dist: number;
  speed: number;
  reward: number;
  flying: boolean;
  siege: boolean;
}

export interface Shot {
  x: number;
  y: number;
  tx: number;
  ty: number;
  life: number;
}

const LINE_COST: Record<TowerLine, number> = { ranged: 70, barracks: 90, magic: 100, artillery: 120 };
const LINE_RANGE: Record<TowerLine, number> = { ranged: 150, barracks: 70, magic: 140, artillery: 190 };
const LINE_DAMAGE: Record<TowerLine, number> = { ranged: 9, barracks: 6, magic: 14, artillery: 22 };

export function towerCost(line: TowerLine): number {
  return LINE_COST[line];
}

export class Battle {
  readonly map: BattleMap;
  readonly faction: Faction;
  gold: number;
  lives = 20;
  towers: Tower[] = [];
  creeps: Creep[] = [];
  shots: Shot[] = [];
  soldiers: Soldier[];
  wave = 0;
  spawnLeft = 0;
  spawnQueue: CreepKind[] = [];
  between = 4;
  time = 0;
  result: 'win' | 'lose' | null = null;
  hero = { x: 0, y: 0, hp: 220, maxHp: 220, cooldown: 0 };
  private nextId = 1;
  private pathLen: number;

  constructor(map: BattleMap, faction: Faction, gold: number, soldiers: Soldier[]) {
    this.map = map;
    this.faction = faction;
    this.gold = gold;
    this.soldiers = soldiers.map((soldier) => ({ ...soldier }));
    this.pathLen = pathLength(map.path);
    this.hero.x = map.entrance.x + 40;
    this.hero.y = map.entrance.y;
  }

  freeSoldiers(): Soldier[] {
    const used = new Set(this.towers.flatMap((tower) => tower.soldiers));
    return this.soldiers.filter((soldier) => soldier.alive && !used.has(soldier.id));
  }

  place(line: TowerLine, x: number, y: number): boolean {
    const need = line === 'barracks' ? 3 : 1;
    const free = this.freeSoldiers();
    if (free.length < need || this.gold < LINE_COST[line]) return false;
    this.gold -= LINE_COST[line];
    const hp = 180 + (line === 'barracks' ? 40 : 0);
    this.towers.push({
      id: this.nextId++,
      line,
      level: 1,
      x,
      y,
      hp,
      maxHp: hp,
      cooldown: 0,
      priority: 'first',
      soldiers: free.slice(0, need).map((soldier) => soldier.id),
      rally: { x, y: y + 36 },
    });
    return true;
  }

  upgrade(id: number): boolean {
    const tower = this.towers.find((item) => item.id === id);
    if (!tower || tower.level >= 3 || this.gold < 60) return false;
    this.gold -= 60;
    tower.level += 1;
    tower.maxHp += 40;
    tower.hp = tower.maxHp;
    return true;
  }

  sell(id: number): boolean {
    const index = this.towers.findIndex((item) => item.id === id);
    if (index < 0) return false;
    const tower = this.towers[index];
    this.gold += Math.round((LINE_COST[tower.line] + (tower.level - 1) * 60) * 0.7);
    this.towers.splice(index, 1);
    return true;
  }

  recruit(): boolean {
    if (this.gold < 40) return false;
    this.gold -= 40;
    this.soldiers.push({ id: this.nextId++, rank: 1, alive: true });
    return true;
  }

  callWave(): void {
    if (this.spawnQueue.length || this.wave >= this.map.waves || this.result) return;
    if (this.between > 0) this.gold += 12;
    this.between = 0;
    this.beginWave();
  }

  tick(dt: number): void {
    if (this.result) return;
    this.time += dt;
    if (!this.spawnQueue.length && this.creeps.length === 0) {
      if (this.wave >= this.map.waves) {
        this.result = 'win';
        return;
      }
      this.between -= dt;
      if (this.between <= 0) this.beginWave();
    }
    this.spawnLeft -= dt;
    if (this.spawnQueue.length && this.spawnLeft <= 0) {
      this.spawn(this.spawnQueue.shift()!);
      this.spawnLeft = 0.55;
    }
    for (const creep of this.creeps) {
      creep.dist += creep.speed * dt;
      if (creep.siege) this.siegeHit(creep, dt);
      if (creep.dist >= this.pathLen) {
        creep.hp = 0;
        this.lives -= creep.kind === 'boss' ? 3 : 1;
      }
    }
    this.shoot(dt);
    this.heroTick(dt);
    this.creeps = this.creeps.filter((creep) => creep.hp > 0);
    for (const tower of [...this.towers]) {
      if (tower.hp > 0) continue;
      for (const id of tower.soldiers) {
        const soldier = this.soldiers.find((item) => item.id === id);
        if (soldier) soldier.alive = false;
      }
      this.towers = this.towers.filter((item) => item.id !== tower.id);
    }
    if (this.lives <= 0) this.result = 'lose';
    for (const shot of this.shots) shot.life -= dt;
    this.shots = this.shots.filter((shot) => shot.life > 0);
  }

  private beginWave(): void {
    this.wave += 1;
    const count = 4 + this.wave;
    this.spawnQueue = [];
    for (let i = 0; i < count; i++) {
      if (this.wave >= 4 && i % 4 === 0) this.spawnQueue.push('runner');
      else if (this.wave >= 6 && i % 5 === 0) this.spawnQueue.push('brute');
      else if (this.wave >= 7 && i % 6 === 0) this.spawnQueue.push('flyer');
      else if (this.wave >= 8 && i % 7 === 0) this.spawnQueue.push('siege');
      else this.spawnQueue.push('infantry');
    }
    if (this.wave === this.map.waves) this.spawnQueue.push('boss');
    this.spawnLeft = 0.2;
  }

  private spawn(kind: CreepKind): void {
    const hp = kind === 'boss' ? 420 : kind === 'brute' || kind === 'siege' ? 90 : kind === 'runner' ? 28 : 40;
    this.creeps.push({
      id: this.nextId++,
      kind,
      hp: hp + this.wave * 6,
      maxHp: hp + this.wave * 6,
      dist: 0,
      speed: kind === 'runner' ? 78 : kind === 'boss' ? 28 : kind === 'flyer' ? 62 : 42,
      reward: kind === 'boss' ? 40 : kind === 'brute' ? 12 : 6,
      flying: kind === 'flyer',
      siege: kind === 'siege' || kind === 'brute' || kind === 'boss',
    });
  }

  private siegeHit(creep: Creep, dt: number): void {
    const at = pointOnPath(this.map.path, creep.dist);
    const tower = this.towers.find((item) => Math.hypot(item.x - at.x, item.y - at.y) < 70);
    if (tower) tower.hp -= (creep.kind === 'boss' ? 18 : 8) * dt;
  }

  private shoot(dt: number): void {
    for (const tower of this.towers) {
      tower.cooldown = Math.max(0, tower.cooldown - dt);
      if (tower.cooldown > 0) continue;
      const target = this.pick(tower);
      if (!target) continue;
      const damage = LINE_DAMAGE[tower.line] * (1 + (tower.level - 1) * 0.45) * (tower.line === 'magic' ? 1.15 : 1);
      if (tower.line === 'artillery') {
        const at = pointOnPath(this.map.path, target.dist);
        for (const creep of this.creeps) {
          const pos = pointOnPath(this.map.path, creep.dist);
          if (Math.hypot(pos.x - at.x, pos.y - at.y) < 48) this.hurt(creep, damage * 0.7);
        }
      } else this.hurt(target, damage);
      const pos = pointOnPath(this.map.path, target.dist);
      this.shots.push({ x: tower.x, y: tower.y, tx: pos.x, ty: pos.y, life: 0.12 });
      tower.cooldown = tower.line === 'artillery' ? 1.3 : 0.7;
    }
  }

  private pick(tower: Tower): Creep | null {
    const range = LINE_RANGE[tower.line] + (tower.level - 1) * 12;
    const options = this.creeps.filter((creep) => {
      if (creep.hp <= 0) return false;
      if (tower.line === 'barracks' && creep.flying) return false;
      const pos = pointOnPath(this.map.path, creep.dist);
      return Math.hypot(pos.x - tower.x, pos.y - tower.y) <= range;
    });
    if (!options.length) return null;
    if (tower.priority === 'strong') return options.sort((a, b) => b.hp - a.hp)[0];
    if (tower.priority === 'close') {
      return options.sort((a, b) => {
        const pa = pointOnPath(this.map.path, a.dist);
        const pb = pointOnPath(this.map.path, b.dist);
        return Math.hypot(pa.x - tower.x, pa.y - tower.y) - Math.hypot(pb.x - tower.x, pb.y - tower.y);
      })[0];
    }
    return options.sort((a, b) => b.dist - a.dist)[0];
  }

  private hurt(creep: Creep, damage: number): void {
    creep.hp -= damage;
    if (creep.hp <= 0) this.gold += creep.reward;
  }

  private heroTick(dt: number): void {
    this.hero.cooldown = Math.max(0, this.hero.cooldown - dt);
    if (this.hero.hp <= 0) {
      this.hero.hp = 0;
      return;
    }
    const target = this.creeps.find((creep) => {
      const pos = pointOnPath(this.map.path, creep.dist);
      return Math.hypot(pos.x - this.hero.x, pos.y - this.hero.y) < 46;
    });
    if (target && this.hero.cooldown <= 0) {
      this.hurt(target, 16);
      this.hero.cooldown = 0.6;
    }
  }
}
