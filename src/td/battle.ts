import { nearestOnPath, pathLength, placeCheck, pointOnPath, type BattleMap, type Point } from './path';

export type Faction = 'humans' | 'orcs';
export type TowerLine = 'ranged' | 'barracks' | 'magic' | 'artillery';
export type CreepKind = 'infantry' | 'runner' | 'brute' | 'siege' | 'flyer' | 'boss' | 'tyrant';
export type Priority = 'first' | 'strong' | 'close';
export type ItemId = 'ring' | 'bracelet' | 'yablaka' | 'sword' | 'kokayina' | 'kipa';
export type PowerId = 'rain' | 'reinforce';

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
  born: number;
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
  blocked: number;
  flash: number;
  tier: number;
  elite: boolean;
}

export interface Blocker {
  id: number;
  towerId: number;
  soldierId: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  temp: boolean;
}

export interface Shot {
  x: number;
  y: number;
  tx: number;
  ty: number;
  life: number;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
}

const LINE_COST: Record<TowerLine, number> = { ranged: 70, barracks: 90, magic: 100, artillery: 120 };
const LINE_RANGE: Record<TowerLine, number> = { ranged: 160, barracks: 140, magic: 150, artillery: 200 };
const LINE_DAMAGE: Record<TowerLine, number> = { ranged: 9, barracks: 6, magic: 14, artillery: 22 };

export const ITEMS: Record<Faction, ItemId[]> = {
  humans: ['ring', 'bracelet', 'yablaka'],
  orcs: ['sword', 'kokayina', 'kipa'],
};

export function towerCost(line: TowerLine): number {
  return LINE_COST[line];
}

export function wavePlan(wave: number, last: number, hall = false): CreepKind[] {
  const count = 4 + wave;
  const plan: CreepKind[] = [];
  for (let i = 0; i < count; i++) {
    if (wave >= 8 && i % 7 === 0) plan.push('siege');
    else if (wave >= 7 && i % 6 === 0) plan.push('flyer');
    else if (wave >= 6 && i % 5 === 0) plan.push('brute');
    else if (wave >= 4 && i % 4 === 0) plan.push('runner');
    else plan.push('infantry');
  }
  if (hall && wave === last) plan.push('tyrant');
  else if (wave === last || (hall && wave === 5)) plan.push('boss');
  return plan;
}

export class Battle {
  readonly map: BattleMap;
  readonly faction: Faction;
  gold: number;
  gems: number;
  lives = 20;
  towers: Tower[] = [];
  creeps: Creep[] = [];
  blockers: Blocker[] = [];
  shots: Shot[] = [];
  floats: FloatText[] = [];
  soldiers: Soldier[];
  items: ItemId[];
  wave = 0;
  spawnLeft = 0;
  spawnQueue: CreepKind[] = [];
  between = 5;
  time = 0;
  result: 'win' | 'lose' | null = null;
  hero = { x: 0, y: 0, tx: 0, ty: 0, hp: 220, maxHp: 220, cooldown: 0, respawn: 0, ability: 0 };
  rainCd = 0;
  reinforceCd = 0;
  shake = 0;
  private nextId = 1;
  private pathLen: number;
  readonly pace: number;
  readonly tier: number;
  readonly difficulty: 'easy' | 'normal';

  constructor(map: BattleMap, faction: Faction, gold: number, gems: number, soldiers: Soldier[], items: ItemId[], tier = 1, difficulty: 'easy' | 'normal' = 'normal') {
    this.map = map;
    this.faction = faction;
    this.gold = gold;
    this.gems = gems;
    this.soldiers = soldiers.map((soldier) => ({ ...soldier }));
    this.items = items.slice(0, 2);
    this.tier = tier;
    this.difficulty = difficulty;
    this.pathLen = pathLength(map.path);
    this.pace = Math.max(0.82, Math.min(1.22, 2300 / this.pathLen));
    this.hero.x = map.entrance.x + 40;
    this.hero.y = map.entrance.y;
    this.hero.tx = this.hero.x;
    this.hero.ty = this.hero.y;
    const top = Math.max(3, ...this.soldiers.map((soldier) => soldier.id));
    this.nextId = top + 1;
  }

  preview(): CreepKind[] {
    if (this.wave >= this.map.waves) return [];
    return wavePlan(this.wave + 1, this.map.waves, this.map.spot === 'hall');
  }

  freeSoldiers(): Soldier[] {
    const used = new Set([
      ...this.towers.flatMap((tower) => tower.soldiers),
      ...this.blockers.filter((blocker) => !blocker.temp).map((blocker) => blocker.soldierId),
    ]);
    return this.soldiers.filter((soldier) => soldier.alive && !used.has(soldier.id));
  }

  place(line: TowerLine, x: number, y: number): boolean {
    const need = line === 'barracks' ? 3 : 1;
    const free = this.freeSoldiers();
    if (free.length < need || this.gold < LINE_COST[line]) return false;
    if (!placeCheck(this.map, x, y, this.towers).ok) return false;
    this.gold -= LINE_COST[line];
    const hp = 180 + (line === 'barracks' ? 40 : 0);
    const tower: Tower = {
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
      rally: line === 'barracks' ? nearestOnPath(this.map.path, x, y) : { x, y: y + 36 },
      born: this.time,
    };
    this.towers.push(tower);
    if (line === 'barracks') this.spawnBlockers(tower, false);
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
    this.blockers = this.blockers.filter((blocker) => blocker.towerId !== tower.id || blocker.temp);
    this.towers.splice(index, 1);
    return true;
  }

  setRally(id: number, x: number, y: number): void {
    const tower = this.towers.find((item) => item.id === id);
    if (!tower || tower.line !== 'barracks') return;
    tower.rally = { x, y };
    for (const blocker of this.blockers) {
      if (blocker.towerId === id) {
        blocker.x = x;
        blocker.y = y;
      }
    }
  }

  recruit(): boolean {
    if (this.gold < 40) return false;
    this.gold -= 40;
    this.soldiers.push({ id: this.nextId++, rank: 1, alive: true });
    return true;
  }

  moveHero(x: number, y: number): void {
    this.hero.tx = x;
    this.hero.ty = y;
  }

  castAbility(): boolean {
    if (this.hero.respawn > 0 || this.hero.ability > 0) return false;
    this.hero.ability = 12;
    if (this.faction === 'humans') {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 70);
      for (const blocker of this.blockers) blocker.hp = Math.min(blocker.maxHp, blocker.hp + 30);
    } else {
      for (const creep of this.creeps) {
        const pos = pointOnPath(this.map.path, creep.dist);
        if (Math.hypot(pos.x - this.hero.x, pos.y - this.hero.y) < 90) this.hurt(creep, 46);
      }
    }
    this.shake = 0.18;
    return true;
  }

  castPower(power: PowerId, x: number, y: number): boolean {
    if (this.gems < 1) return false;
    if (power === 'rain' && this.rainCd > 0) return false;
    if (power === 'reinforce' && this.reinforceCd > 0) return false;
    this.gems -= 1;
    if (power === 'rain') {
      this.rainCd = 16;
      for (const creep of this.creeps) {
        const pos = pointOnPath(this.map.path, creep.dist);
        if (Math.hypot(pos.x - x, pos.y - y) < 110) this.hurt(creep, this.faction === 'orcs' ? 38 : 28);
      }
      this.shake = 0.22;
    } else {
      this.reinforceCd = 18;
      for (let i = 0; i < 2; i++) {
        this.blockers.push({
          id: this.nextId++,
          towerId: 0,
          soldierId: 0,
          x: x + i * 16,
          y,
          hp: 70,
          maxHp: 70,
          temp: true,
        });
      }
    }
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
    this.shake = Math.max(0, this.shake - dt);
    this.rainCd = Math.max(0, this.rainCd - dt);
    this.reinforceCd = Math.max(0, this.reinforceCd - dt);
    this.hero.ability = Math.max(0, this.hero.ability - dt);
    if (!this.spawnQueue.length && this.creeps.length === 0) {
      if (this.wave >= this.map.waves) {
        this.finishWin();
        return;
      }
      this.between -= dt;
      if (this.between <= 0) this.beginWave();
    }
    this.spawnLeft -= dt;
    if (this.spawnQueue.length && this.spawnLeft <= 0) {
      this.spawn(this.spawnQueue.shift()!);
      this.spawnLeft = 0.5;
    }
    this.moveBlockers(dt);
    for (const creep of this.creeps) {
      creep.flash = Math.max(0, creep.flash - dt);
      if (creep.blocked > 0) {
        creep.blocked -= dt;
        continue;
      }
      creep.dist += creep.speed * dt;
      if (creep.siege) this.siegeHit(creep, dt);
      this.fightBlockers(creep, dt);
      if (creep.dist >= this.pathLen) {
        creep.hp = 0;
        this.lives -= creep.kind === 'tyrant' ? 5 : creep.kind === 'boss' ? 3 : 1;
      }
    }
    this.shoot(dt);
    this.heroTick(dt);
    this.creeps = this.creeps.filter((creep) => creep.hp > 0);
    this.blockers = this.blockers.filter((blocker) => {
      if (blocker.hp > 0) return true;
      if (!blocker.temp) {
        const soldier = this.soldiers.find((item) => item.id === blocker.soldierId);
        if (soldier) soldier.alive = false;
      }
      return false;
    });
    for (const tower of [...this.towers]) {
      if (tower.hp > 0) continue;
      for (const id of tower.soldiers) {
        const soldier = this.soldiers.find((item) => item.id === id);
        if (soldier) soldier.alive = false;
      }
      this.blockers = this.blockers.filter((blocker) => blocker.towerId !== tower.id);
      this.towers = this.towers.filter((item) => item.id !== tower.id);
      this.shake = 0.25;
    }
    if (this.lives <= 0) this.result = 'lose';
    for (const shot of this.shots) shot.life -= dt;
    this.shots = this.shots.filter((shot) => shot.life > 0);
    for (const item of this.floats) item.life -= dt;
    this.floats = this.floats.filter((item) => item.life > 0);
  }

  private finishWin(): void {
    this.result = 'win';
    for (const soldier of this.soldiers) {
      if (soldier.alive) soldier.rank = Math.min(5, soldier.rank + 1);
    }
  }

  private beginWave(): void {
    this.wave += 1;
    this.spawnQueue = wavePlan(this.wave, this.map.waves, this.map.spot === 'hall');
    this.spawnLeft = 0.15;
  }

  private spawn(kind: CreepKind): void {
    const hp = kind === 'tyrant' ? 780 : kind === 'boss' ? 420 : kind === 'brute' || kind === 'siege' ? 96 : kind === 'runner' ? 28 : kind === 'flyer' ? 34 : 42;
    const hallBoss = this.map.spot === 'hall' && (kind === 'boss' || kind === 'tyrant') ? 1.2 : 1;
    const scale = (this.difficulty === 'easy' ? 0.82 : 1) * (1 + (this.tier - 1) * 0.12) * hallBoss;
    const elite = this.tier >= 3 && (kind === 'brute' || kind === 'boss' || this.wave >= 8);
    this.creeps.push({
      id: this.nextId++,
      kind,
      hp: Math.round((hp + this.wave * 7) * scale * (elite ? 1.25 : 1)),
      maxHp: Math.round((hp + this.wave * 7) * scale * (elite ? 1.25 : 1)),
      dist: 0,
      speed: kind === 'runner' ? 82 : kind === 'tyrant' ? 22 : kind === 'boss' ? 26 : kind === 'flyer' ? 64 : kind === 'siege' ? 30 : 42,
      reward: kind === 'tyrant' ? 80 : kind === 'boss' ? 46 : kind === 'siege' || kind === 'brute' ? 14 : 6,
      flying: kind === 'flyer',
      siege: kind === 'siege' || kind === 'brute' || kind === 'boss' || kind === 'tyrant',
      blocked: 0,
      flash: 0,
      tier: this.tier,
      elite,
    });
    this.creeps[this.creeps.length - 1].speed *= this.pace;
  }

  private spawnBlockers(tower: Tower, temp: boolean): void {
    for (const soldierId of tower.soldiers) {
      this.blockers.push({
        id: this.nextId++,
        towerId: tower.id,
        soldierId,
        x: tower.rally.x,
        y: tower.rally.y,
        hp: 80,
        maxHp: 80,
        temp,
      });
    }
  }

  private moveBlockers(dt: number): void {
    for (const blocker of this.blockers) {
      const tower = this.towers.find((item) => item.id === blocker.towerId);
      const goal = tower?.rally ?? { x: blocker.x, y: blocker.y };
      const dx = goal.x - blocker.x;
      const dy = goal.y - blocker.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        blocker.x += (dx / dist) * 70 * dt;
        blocker.y += (dy / dist) * 70 * dt;
      }
    }
  }

  private fightBlockers(creep: Creep, dt: number): void {
    if (creep.flying) return;
    const pos = pointOnPath(this.map.path, creep.dist);
    const blocker = this.blockers.find((item) => item.hp > 0 && Math.hypot(item.x - pos.x, item.y - pos.y) < 28);
    if (!blocker) return;
    creep.blocked = 0.05;
    blocker.hp -= (creep.kind === 'tyrant' ? 30 : creep.kind === 'boss' ? 22 : 10) * dt;
    creep.hp -= 8 * dt;
  }

  private siegeHit(creep: Creep, dt: number): void {
    const at = pointOnPath(this.map.path, creep.dist);
    const tower = this.towers.find((item) => Math.hypot(item.x - at.x, item.y - at.y) < 132);
    if (!tower) return;
    const resist = this.items.includes('bracelet') ? 0.7 : 1;
    tower.hp -= (creep.kind === 'tyrant' ? 28 : creep.kind === 'boss' ? 20 : creep.kind === 'siege' ? 14 : 8) * dt * resist;
  }

  private shoot(dt: number): void {
    for (const tower of this.towers) {
      tower.cooldown = Math.max(0, tower.cooldown - dt);
      if (tower.cooldown > 0) continue;
      const target = this.pick(tower);
      if (!target) continue;
      const rank = Math.max(1, ...tower.soldiers.map((id) => this.soldiers.find((soldier) => soldier.id === id)?.rank ?? 1));
      const itemBonus = (this.items.includes('ring') || this.items.includes('sword') ? 1.2 : 1) * (1 + (rank - 1) * 0.08);
      const damage = LINE_DAMAGE[tower.line] * (1 + (tower.level - 1) * 0.45) * (tower.line === 'magic' ? 1.15 : 1) * itemBonus;
      if (tower.line === 'artillery') {
        const at = pointOnPath(this.map.path, target.dist);
        for (const creep of this.creeps) {
          const pos = pointOnPath(this.map.path, creep.dist);
          if (Math.hypot(pos.x - at.x, pos.y - at.y) < 52) this.hurt(creep, damage * 0.75);
        }
      } else this.hurt(target, damage);
      if (tower.line === 'artillery') this.shake = Math.max(this.shake, 0.16);
      const pos = pointOnPath(this.map.path, target.dist);
      this.shots.push({ x: tower.x, y: tower.y, tx: pos.x, ty: pos.y, life: 0.12 });
      tower.cooldown = tower.line === 'artillery' ? 1.25 : 0.65;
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
    creep.flash = 0.12;
    if (creep.hp <= 0) {
      const bonus = this.items.includes('kipa') ? 2 : 0;
      this.gold += creep.reward + bonus;
      const pos = pointOnPath(this.map.path, creep.dist);
      this.floats.push({ x: pos.x, y: pos.y, text: `+${creep.reward + bonus}`, life: 0.7 });
    }
  }

  private heroTick(dt: number): void {
    if (this.hero.respawn > 0) {
      this.hero.respawn -= dt;
      if (this.hero.respawn <= 0) {
        this.hero.hp = this.hero.maxHp;
        this.hero.x = this.map.entrance.x + 40;
        this.hero.y = this.map.entrance.y;
      }
      return;
    }
    const speed = this.items.includes('kokayina') ? 150 : 110;
    const dx = this.hero.tx - this.hero.x;
    const dy = this.hero.ty - this.hero.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 2) {
      this.hero.x += (dx / dist) * speed * dt;
      this.hero.y += (dy / dist) * speed * dt;
    }
    this.hero.cooldown = Math.max(0, this.hero.cooldown - dt);
    const near = this.creeps.filter((creep) => {
      const pos = pointOnPath(this.map.path, creep.dist);
      return Math.hypot(pos.x - this.hero.x, pos.y - this.hero.y) < 42;
    });
    if (near.length) this.hero.hp -= (near[0].kind === 'tyrant' ? 22 : near[0].kind === 'boss' ? 16 : 7) * dt;
    if (this.items.includes('yablaka')) this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 4 * dt);
    if (this.hero.hp <= 0) {
      this.hero.hp = 0;
      this.hero.respawn = 8;
      return;
    }
    const target = near[0];
    if (target && this.hero.cooldown <= 0) {
      this.hurt(target, this.items.includes('sword') ? 26 : 16);
      this.hero.cooldown = 0.55;
    }
  }
}
