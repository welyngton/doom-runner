import {
  BOSSES, MONSTERS, WEAPONS,
  type BossDef, type BossId, type MonsterDef, type MonsterId, type WeaponId,
} from './catalog';
import { buildLevel, DIRS, LEVELS, type LevelDef, type LevelPlan, type ObstacleType, type Segment } from './levels';

/** Segundos em que o perseguidor fica colado depois de um esbarrão. */
export const CHASE_SECONDS = 10;
export const LANE_LIMIT = 0.3;
export const LOW_TOP = 0.25;
export const HIGH_BOTTOM = 0.33;

const JUMP_SPEED = 3.25;
const GRAVITY = 10.4;
const DUCK_SECONDS = 0.62;
const LATERAL_SPEED = 1.7;
/** Velocidade máxima com que o personagem acompanha o dedo. */
const DRAG_SPEED = 3.2;
/** Um gesto para o lado feito pouco antes da esquina ainda vale para a curva. */
const SWIPE_MEMORY = 0.5;
const SHOT_RANGE = 11;
/** O quanto o jogador ainda pode passar do centro da esquina antes de bater na parede. */
const OVERRUN = 0.34;
const BOSS_DISTANCE = 2.8;

export interface Input {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  fire: boolean;
}

export interface Obstacle { s: number; type: ObstacleType; skin: number; hit: boolean; cleared: boolean }

export interface Monster {
  kind: MonsterId; def: MonsterDef; s: number; lat: number; z: number; hp: number;
  awake: boolean; t: number; pain: number; attack: number; cooldown: number; dead: number; spent: boolean;
}

export interface Boss {
  id: BossId; def: BossDef; s: number; lat: number; z: number; hp: number; t: number;
  active: boolean; pain: number; windup: number; cooldown: number; step: number; dead: number;
}

export interface Shot { s: number; lat: number; z: number; weapon: WeaponId; travelled: number; gone: boolean }
export interface Fireball { s: number; lat: number; z: number; type: 'low' | 'high' | 'ball'; closing: number; gone: boolean }
export interface Pickup { s: number; lat: number; z: number; weapon?: WeaponId; taken: boolean }
export interface Effect { s: number; lat: number; z: number; kind: 'blood' | 'spark' | 'boom' | 'soul'; t: number; size: number }

export type SimEvent =
  | { type: 'shoot'; weapon: WeaponId }
  | { type: 'jump' | 'duck' | 'turn' | 'soul' | 'pain' | 'fireball' | 'escape' | 'bossDead' | 'win' | 'caught' }
  | { type: 'stumble'; cause: 'wall' | 'obstacle' | 'monster' | 'fireball' }
  | { type: 'kill'; kind: MonsterId }
  | { type: 'boss'; name: string }
  | { type: 'weapon'; weapon: WeaponId };

export type Action = 'jump' | 'duck' | 'left' | 'right' | 'fire';
export type Status = 'running' | 'caught' | 'won';

export class Sim {
  readonly def: LevelDef;
  readonly plan: LevelPlan;
  readonly obstacles: Obstacle[];
  readonly boss: Boss | null = null;
  monsters: Monster[] = [];
  pickups: Pickup[] = [];
  shots: Shot[] = [];
  fireballs: Fireball[] = [];
  effects: Effect[] = [];
  events: SimEvent[] = [];

  status: Status = 'running';
  time = 0;
  /** Distância percorrida ao longo do caminho. */
  s = 0;
  lat = 0;
  z = 0;
  vz = 0;
  duck = 0;
  segIndex = 0;
  over = 0;
  /** Ângulo da câmera em radianos, já suavizado nas curvas. */
  yaw = 0;
  speed = 0;
  /** Contagem regressiva do perseguidor colado; em zero, o próximo esbarrão é perdoado. */
  chase = 0;
  /** Proximidade visual do perseguidor, de 0 (longe) a 1 (colado). */
  menace = 1;
  invulnerable = 0;
  weapon: WeaponId;
  cooldown = 0;
  sinceShot = 9;
  score = 0;
  kills = 0;
  souls = 0;
  exitS: number;
  /** Ação que o tutorial espera agora, com o tempo desacelerado. */
  prompt: Action | null = null;

  private queuedTurn: -1 | 0 | 1 = 0;
  private yawTarget = 0;
  private slowdown = 1;
  private previous: Input = { left: false, right: false, up: false, down: false, fire: false };
  private bufferedJump = 0;
  private swipe: { dir: -1 | 1; time: number } | null = null;
  private drag = 0;

  constructor(readonly levelIndex: number) {
    this.def = LEVELS[levelIndex];
    this.plan = buildLevel(this.def, levelIndex + 1);
    this.weapon = this.def.weapon;
    this.speed = this.def.speed;
    this.obstacles = this.plan.obstacles.map((o) => ({ ...o, hit: false, cleared: false }));
    this.pickups = this.plan.pickups.map((p) => ({ ...p, taken: false }));
    this.monsters = this.plan.monsters.map((m) => this.spawn(m.kind, m.s, m.lat));
    this.exitS = this.def.boss ? Infinity : this.plan.end;
    if (this.def.boss) {
      const def = BOSSES[this.def.boss];
      this.boss = {
        id: this.def.boss, def, s: this.plan.end, lat: 0, z: def.z, hp: def.hp, t: 0,
        active: false, pain: 0, windup: 0, cooldown: 1.6, step: 0, dead: 0,
      };
    }
  }

  get segment(): Segment {
    return this.plan.segments[this.segIndex];
  }

  get progress(): number {
    return Math.min(1, this.s / this.plan.end);
  }

  get airborne(): boolean {
    return this.z > 0 || this.vz > 0;
  }

  /** Posição no mundo de um ponto do corredor `seg`, com deslocamento lateral. */
  static place(seg: Segment, s: number, lat: number): { x: number; y: number } {
    const [dx, dy] = DIRS[seg.dir];
    const d = s - seg.s0;
    return { x: seg.x + 0.5 + dx * d - dy * lat, y: seg.y + 0.5 + dy * d + dx * lat };
  }

  segmentAt(s: number): Segment {
    let i = this.segIndex;
    const { segments } = this.plan;
    while (i > 0 && s < segments[i].s0) i--;
    while (i < segments.length - 1 && s >= segments[i].s0 + segments[i].len) i++;
    return segments[i];
  }

  playerPosition(): { x: number; y: number } {
    const seg = this.segment;
    const p = Sim.place(seg, this.s + this.over, 0);
    return { x: p.x + Math.cos(this.yaw) * this.lat, y: p.y + Math.sin(this.yaw) * this.lat };
  }

  /** Gesto para o lado: vira na próxima esquina, se ela estiver perto. */
  swipeSide(dir: -1 | 1): void {
    this.swipe = { dir, time: SWIPE_MEMORY };
  }

  /** Arrasto do dedo, em células: o personagem acompanha dentro do corredor. */
  dragSide(amount: number): void {
    this.drag = Math.max(-LANE_LIMIT * 2, Math.min(LANE_LIMIT * 2, this.drag + amount));
  }

  step(realDt: number, input: Input): void {
    if (this.status !== 'running') return;
    const pressed: Input = {
      left: input.left && !this.previous.left,
      right: input.right && !this.previous.right,
      up: input.up && !this.previous.up,
      down: input.down && !this.previous.down,
      fire: input.fire && !this.previous.fire,
    };
    this.previous = { ...input };

    this.prompt = this.def.tutorial ? this.findPrompt() : null;
    const dt = realDt * (this.prompt ? 0.22 : 1);
    this.time += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    if (this.chase > 0) {
      this.chase = Math.max(0, this.chase - dt);
      if (this.chase === 0) this.events.push({ type: 'escape' });
    }
    const near = this.chase > 0 || this.time < 1.6;
    this.menace += ((near ? 1 : 0) - this.menace) * (1 - Math.exp(-dt * (near ? 6 : 1.6)));
    this.slowdown = Math.min(1, this.slowdown + dt * 0.9);
    this.speed = this.def.speed * this.slowdown;

    this.moveVertical(dt, input, pressed, realDt);
    this.moveForward(dt, input, pressed);
    this.fire(dt, input);
    this.updateShots(dt);
    this.updateMonsters(dt);
    this.updateBoss(dt);
    this.updateFireballs(dt);
    this.collide();

    for (const e of this.effects) e.t += dt;
    this.effects = this.effects.filter((e) => e.t < 0.5);
    this.shots = this.shots.filter((shot) => !shot.gone);
    this.fireballs = this.fireballs.filter((f) => !f.gone);
    this.monsters = this.monsters.filter((m) => m.dead < 1.2 && m.s > this.s - 3);
    if (this.status === 'running' && this.s >= this.exitS) {
      this.status = 'won';
      this.events.push({ type: 'win' });
    }
  }

  private moveVertical(dt: number, input: Input, pressed: Input, realDt: number): void {
    this.bufferedJump = pressed.up ? 0.16 : Math.max(0, this.bufferedJump - realDt);
    if (this.airborne) {
      if (pressed.down) {
        this.vz = Math.min(this.vz, -4.5);
        this.duck = DUCK_SECONDS;
      }
      this.vz -= GRAVITY * dt;
      this.z += this.vz * dt;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
      }
      return;
    }
    if (this.bufferedJump > 0) {
      this.bufferedJump = 0;
      this.duck = 0;
      this.vz = JUMP_SPEED;
      this.events.push({ type: 'jump' });
    } else if (pressed.down) {
      this.duck = DUCK_SECONDS;
      this.events.push({ type: 'duck' });
    } else {
      this.duck = Math.max(input.down ? Math.min(this.duck, 0.1) : 0, this.duck - dt);
    }
  }

  private moveForward(dt: number, input: Input, pressed: Input): void {
    const seg = this.segment;
    const corner = seg.s0 + seg.len;
    const window = Math.max(1.7, this.def.speed * 0.8);
    const turning = seg.turn !== 0 && corner - this.s < window;
    if (this.swipe && (this.swipe.time -= dt) <= 0) this.swipe = null;
    if (turning) {
      this.drag = 0;
      if (this.swipe) this.queuedTurn = this.swipe.dir;
      this.swipe = null;
      if (pressed.left || (input.left && !input.right)) this.queuedTurn = -1;
      if (pressed.right || (input.right && !input.left)) this.queuedTurn = 1;
      this.lat *= Math.exp(-dt * 5);
    } else {
      this.queuedTurn = 0;
      const drag = Math.max(-DRAG_SPEED * dt, Math.min(DRAG_SPEED * dt, this.drag));
      this.drag -= drag;
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      this.lat = Math.max(-LANE_LIMIT, Math.min(LANE_LIMIT, this.lat + dir * LATERAL_SPEED * dt + drag));
    }

    const advance = this.speed * dt;
    if (seg.turn !== 0 && this.s + advance >= corner) {
      this.over += this.s + advance - corner;
      this.s = corner;
      if (this.queuedTurn === seg.turn) {
        this.turn();
      } else if (this.over >= OVERRUN) {
        this.turn();
        this.stumble('wall');
      }
    } else {
      this.s += advance;
    }
    this.yaw += (this.yawTarget - this.yaw) * (1 - Math.exp(-dt * 11));
  }

  private turn(): void {
    const { turn } = this.segment;
    this.segIndex++;
    this.s = this.segment.s0 + this.lat * turn;
    this.lat = -this.over * turn;
    this.over = 0;
    this.queuedTurn = 0;
    this.yawTarget += (turn * Math.PI) / 2;
    for (const shot of this.shots) shot.gone = true;
    this.events.push({ type: 'turn' });
  }

  private stumble(cause: 'wall' | 'obstacle' | 'monster' | 'fireball'): void {
    if (this.invulnerable > 0) return;
    if (this.chase > 0) {
      this.status = 'caught';
      this.events.push({ type: 'caught' });
      return;
    }
    this.chase = CHASE_SECONDS;
    this.invulnerable = 1.3;
    this.slowdown = 0.4;
    this.events.push({ type: 'stumble', cause });
  }

  private fire(dt: number, input: Input): void {
    this.cooldown -= dt;
    this.sinceShot += dt;
    if (!input.fire || this.cooldown > 0) return;
    this.cooldown = WEAPONS[this.weapon].cooldown;
    this.sinceShot = 0;
    this.shots.push({
      s: this.s + 0.25, lat: this.lat + 0.05, z: this.z + (this.duck > 0 ? 0.16 : 0.32),
      weapon: this.weapon, travelled: 0, gone: false,
    });
    this.events.push({ type: 'shoot', weapon: this.weapon });
  }

  private updateShots(dt: number): void {
    const seg = this.segment;
    const wall = seg.s0 + seg.len + 0.45;
    for (const shot of this.shots) {
      const advance = WEAPONS[shot.weapon].shotSpeed * dt;
      shot.travelled += advance;
      const next = shot.s + advance;
      const { damage } = WEAPONS[shot.weapon];
      const target = this.monsters
        .filter((m) => m.dead === 0 && !m.spent && m.s >= this.s - 0.1 && m.s <= next + 0.1 && m.s < wall)
        .sort((a, b) => a.s - b.s)[0];
      if (target) {
        shot.gone = true;
        this.hurt(target, damage);
      } else if (this.boss?.active && this.boss.dead === 0 && this.boss.s <= next + 0.2) {
        shot.gone = true;
        this.hurtBoss(this.boss, damage);
      } else if (seg.turn !== 0 && next >= wall) {
        shot.gone = true;
        this.effects.push({ s: wall - 0.02, lat: shot.lat, z: shot.z, kind: 'spark', t: 0, size: 0.2 });
      } else if (shot.travelled > SHOT_RANGE) {
        shot.gone = true;
      }
      // Os tiros convergem para o centro do corredor, onde ficam os alvos.
      shot.s = next;
      shot.lat *= Math.exp(-dt * 4);
    }
  }

  private hurt(m: Monster, damage: number): void {
    m.hp -= damage;
    m.pain = 0.14;
    this.effects.push({ s: m.s - 0.08, lat: m.lat, z: m.z + m.def.height * 0.55, kind: 'blood', t: 0, size: 0.24 });
    if (m.hp > 0) {
      this.events.push({ type: 'pain' });
      return;
    }
    m.dead = 0.001;
    this.kills++;
    this.score += m.def.score;
    if (this.weapon === 'rocket' || this.weapon === 'cannon') {
      this.effects.push({ s: m.s - 0.1, lat: m.lat, z: m.z + 0.3, kind: 'boom', t: 0, size: 0.6 });
    }
    this.events.push({ type: 'kill', kind: m.kind });
  }

  private hurtBoss(boss: Boss, damage: number): void {
    boss.hp -= damage;
    boss.pain = 0.08;
    this.effects.push({
      s: boss.s - 0.12, lat: boss.lat + (Math.random() - 0.5) * 0.3, z: boss.def.height * (0.4 + Math.random() * 0.35),
      kind: 'blood', t: 0, size: 0.26,
    });
    if (boss.hp > 0) return;
    boss.hp = 0;
    boss.dead = 0.001;
    this.score += 5000;
    this.fireballs = [];
    for (const m of this.monsters) if (m.dead === 0) m.dead = 0.001;
    this.exitS = this.s + this.def.speed * 4.2;
    this.events.push({ type: 'bossDead' });
  }

  private spawn(kind: MonsterId, s: number, lat: number): Monster {
    const def = MONSTERS[kind];
    return {
      kind, def, s, lat, z: def.z, hp: def.hp, awake: false, t: (s * 1.37) % 5, pain: 0, attack: 0,
      cooldown: 0.5, dead: 0, spent: false,
    };
  }

  private updateMonsters(dt: number): void {
    const seg = this.segment;
    for (const m of this.monsters) {
      if (m.dead > 0) {
        m.dead += dt;
        continue;
      }
      m.t += dt;
      m.pain = Math.max(0, m.pain - dt);
      m.attack = Math.max(0, m.attack - dt);
      const distance = m.s - this.s;
      m.awake ||= distance < 9 && m.s < seg.s0 + seg.len + 0.5;
      if (!m.awake) continue;
      if (m.pain === 0) m.s -= m.def.speed * dt;
      if (!m.def.shoots) continue;
      m.cooldown -= dt;
      const throwing = m.cooldown <= 0 && distance > this.def.speed * 0.9;
      // Só um projétil por vez, para o desvio ser sempre possível.
      if (throwing && this.fireballs.length === 0) {
        m.cooldown = 2.6;
        m.attack = 0.35;
        this.fireballs.push({
          s: m.s - 0.2, lat: this.lat, z: 0.36, type: 'ball', closing: this.def.speed + 1.6, gone: false,
        });
        this.events.push({ type: 'fireball' });
      }
    }
  }

  private updateBoss(dt: number): void {
    const boss = this.boss;
    if (!boss) return;
    boss.t += dt;
    boss.pain = Math.max(0, boss.pain - dt);
    if (boss.dead > 0) {
      const before = Math.floor(boss.dead * 6);
      boss.dead += dt;
      if (boss.dead < 1.6 && Math.floor(boss.dead * 6) > before) {
        this.effects.push({
          s: boss.s - 0.15, lat: boss.lat + (Math.random() - 0.5) * 0.6, z: Math.random() * boss.def.height,
          kind: 'boom', t: 0, size: 0.6,
        });
      }
      return;
    }
    if (!boss.active) {
      if (boss.s - this.s > BOSS_DISTANCE) return;
      boss.active = true;
      this.events.push({ type: 'boss', name: boss.def.name });
    }
    boss.s += (this.s + BOSS_DISTANCE - boss.s) * (1 - Math.exp(-dt * 8));
    boss.lat = Math.sin(boss.t * 1.3) * 0.1;

    const rage = 1 - boss.hp / boss.def.hp;
    if (boss.windup > 0) {
      boss.windup -= dt;
      if (boss.windup <= 0) this.bossAttack(boss);
      return;
    }
    boss.cooldown -= dt;
    if (boss.cooldown <= 0) {
      boss.windup = boss.def.windup;
      boss.cooldown = boss.def.period[0] + (boss.def.period[1] - boss.def.period[0]) * rage - boss.def.windup;
    }
  }

  /** Próximo ataque do chefe, também usado para telegrafar o golpe na tela. */
  static nextAttack(boss: Boss): BossDef['pattern'][number] {
    return boss.def.pattern[boss.step % boss.def.pattern.length];
  }

  private bossAttack(boss: Boss): void {
    const attack = Sim.nextAttack(boss);
    boss.step++;
    if (attack === 'summon') {
      const skull = this.spawn('skull', boss.s - 0.3, 0);
      skull.awake = true;
      this.monsters.push(skull);
      return;
    }
    this.fireballs.push({
      s: boss.s - 0.3, lat: attack === 'ball' ? this.lat : 0,
      z: attack === 'low' ? 0.09 : attack === 'high' ? 0.5 : 0.36,
      type: attack, closing: boss.def.closing, gone: false,
    });
    this.events.push({ type: 'fireball' });
  }

  private updateFireballs(dt: number): void {
    for (const f of this.fireballs) {
      f.s += (this.speed - f.closing) * dt;
      if (f.s < this.s - 1.2) f.gone = true;
    }
  }

  private collide(): void {
    const ducking = this.duck > 0 && this.z < 0.08;
    for (const o of this.obstacles) {
      if (o.hit || o.cleared) continue;
      const d = o.s - this.s;
      if (d > 0.16) break;
      if (d < -0.16) {
        o.cleared = true;
        this.score += 10;
      } else if (o.type === 'low' ? this.z < LOW_TOP - 0.05 : !ducking) {
        o.hit = true;
        this.stumble('obstacle');
      }
    }
    for (const m of this.monsters) {
      if (m.dead > 0 || m.spent || Math.abs(m.s - this.s) > 0.3) continue;
      if (m.def.z > HIGH_BOTTOM && ducking) continue;
      m.spent = true;
      this.stumble('monster');
    }
    for (const f of this.fireballs) {
      if (f.gone || Math.abs(f.s - this.s) > 0.14) continue;
      const hit = f.type === 'low' ? this.z < 0.17
        : f.type === 'high' ? !ducking
          : !ducking && this.z < 0.42 && Math.abs(f.lat - this.lat) < 0.17;
      if (!hit) continue;
      f.gone = true;
      this.effects.push({ s: this.s + 0.1, lat: this.lat, z: 0.35, kind: 'boom', t: 0, size: 0.45 });
      this.stumble('fireball');
    }
    for (const p of this.pickups) {
      if (p.taken || Math.abs(p.s - this.s) > 0.2) continue;
      if (p.weapon) {
        p.taken = true;
        this.weapon = p.weapon;
        this.cooldown = 0.2;
        this.events.push({ type: 'weapon', weapon: p.weapon });
      } else if (Math.abs(p.lat - this.lat) < 0.17 && Math.abs(p.z - 0.2 - this.z) < 0.28) {
        p.taken = true;
        this.souls++;
        this.score += 25;
        this.effects.push({ s: p.s + 0.1, lat: p.lat, z: p.z, kind: 'soul', t: 0, size: 0.2 });
        this.events.push({ type: 'soul' });
      }
    }
  }

  /** Próxima ação necessária e a distância até ela. */
  nextAction(): { action: Action; distance: number } | null {
    let best: { action: Action; distance: number } | null = null;
    const consider = (action: Action, distance: number): void => {
      if (distance > -0.1 && (!best || distance < best.distance)) best = { action, distance };
    };
    const seg = this.segment;
    const corner = seg.s0 + seg.len;
    if (seg.turn !== 0) consider(seg.turn < 0 ? 'left' : 'right', corner - this.s);
    const obstacle = this.obstacles.find((o) => !o.hit && !o.cleared);
    if (obstacle && obstacle.s < corner) consider(obstacle.type === 'low' ? 'jump' : 'duck', obstacle.s - this.s);
    for (const m of this.monsters) if (m.dead === 0 && !m.spent && m.awake) consider('fire', m.s - this.s);
    return best;
  }

  private findPrompt(): Action | null {
    const next = this.nextAction();
    if (!next) return null;
    const { action, distance } = next;
    const { speed } = this.def;
    switch (action) {
      case 'jump': return distance < speed * 0.36 && !this.airborne ? action : null;
      case 'duck': return distance < speed * 0.4 && this.duck <= 0 ? action : null;
      case 'fire': return distance < speed * 1.3 ? action : null;
      default: return distance < speed * 0.6 && this.queuedTurn !== this.segment.turn ? action : null;
    }
  }
}
