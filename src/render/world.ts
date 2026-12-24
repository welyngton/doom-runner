import type { WeaponId } from '../core/catalog';
import { DIRS, type Section, type Segment } from '../core/levels';
import { HIGH_BOTTOM, LOW_TOP, Sim, type Boss, type Monster } from '../core/sim';
import { pack, type Bitmap } from './pixels';
import { RUN_FRAMES, type FrameSet, type SpriteSet } from './sprites';
import { TEX, type TextureSet } from './textures';

const GRID = 128;
const MASK = GRID - 1;
const LEVELS_OF_LIGHT = 16;
const VIEW_DISTANCE = 20;
const CAMERA_BACK = 0.92;
/** Células percorridas em um ciclo completo da corrida (dois passos). */
const STRIDE = 1.7;
const CAMERA_HEIGHT = 0.8;

interface Billboard {
  x: number;
  y: number;
  z: number;
  height: number;
  bmp: Bitmap;
  /** Ignora a escuridão (fogo, tiros). */
  bright?: boolean;
  flip?: boolean;
  flash?: boolean;
  /** Desenha só parte dos pixels. */
  ghost?: boolean;
}

interface Slab {
  seg: Segment;
  s: number;
  depth: number;
  z0: number;
  z1: number;
  bmp: Bitmap;
  bright?: boolean;
  ghost?: boolean;
}

type Drawable = { t: number; board?: Billboard; slab?: Slab };

/**
 * Renderizador por software no estilo dos jogos de 1993: raios contra uma grade,
 * uma coluna de parede por raio, piso e teto por linha, sprites sempre de frente.
 */
export class WorldRenderer {
  pixels: Uint32Array<ArrayBuffer> = new Uint32Array(0);
  private w = 0;
  private h = 0;
  private zbuf = new Float32Array(0);
  private wallTop = new Int16Array(0);
  private wallBottom = new Int16Array(0);
  /** Zero é parede; senão, índice do cenário mais um. */
  private readonly cells = new Uint8Array(GRID * GRID);
  /** Direção de chegada e lado da curva, para a placa de seta. */
  private readonly signs = new Uint8Array(GRID * GRID);
  private readonly shaded = new Map<Bitmap, (Uint32Array | undefined)[]>();
  private fog = -1;
  private camX = 0;
  private camY = 0;
  private camZ = CAMERA_HEIGHT;
  private dirX = 0;
  private dirY = -1;
  private focal = 1;
  private horizon = 0;
  private flashLight = 0;
  /** Avanço do bote final, de 0 a 1. */
  private lunge = 0;

  constructor(private readonly tex: TextureSet, private readonly sprites: SpriteSet) {}

  resize(w: number, h: number, buffer: ArrayBuffer): void {
    this.w = w;
    this.h = h;
    this.pixels = new Uint32Array(buffer, 0, w * h);
    this.zbuf = new Float32Array(w);
    this.wallTop = new Int16Array(w);
    this.wallBottom = new Int16Array(w);
  }

  render(sim: Sim, clock: number, shake = 0): void {
    if (this.fog !== sim.def.fog) {
      this.fog = sim.def.fog;
      this.shaded.clear();
    }
    this.flashLight = sim.sinceShot < 0.07 ? 2 : 0;
    this.carve(sim);
    this.aim(sim, clock, shake);
    this.drawSky(sim);
    this.castWalls(sim);
    this.castFlats(sim);
    this.drawObjects(sim, clock);
    this.drawHunter(sim, clock);
  }

  /** Textura já misturada à neblina, em 16 níveis, calculada na primeira vez que aparece. */
  private shade(bmp: Bitmap, level: number): Uint32Array {
    const l = Math.max(0, Math.min(LEVELS_OF_LIGHT - 1, level | 0));
    if (l === 0) return bmp.data;
    let set = this.shaded.get(bmp);
    if (!set) this.shaded.set(bmp, (set = new Array<Uint32Array | undefined>(LEVELS_OF_LIGHT)));
    let out = set[l];
    if (!out) {
      out = new Uint32Array(bmp.data.length);
      const k = Math.min(1, (l / (LEVELS_OF_LIGHT - 1)) * 1.02), keep = 1 - k;
      const fr = ((this.fog >> 16) & 255) * k, fg = ((this.fog >> 8) & 255) * k, fb = (this.fog & 255) * k;
      for (let i = 0; i < out.length; i++) {
        const c = bmp.data[i];
        if (!c) continue;
        out[i] = 0xff000000 | (((c >>> 16) & 255) * keep + fb) << 16 | (((c >>> 8) & 255) * keep + fg) << 8 | ((c & 255) * keep + fr);
      }
      set[l] = out;
    }
    return out;
  }

  private light(t: number): number {
    return t * 0.95 - 0.8 - this.flashLight;
  }

  private sectionIndex(sim: Sim, segIndex: number): number {
    return segIndex === sim.plan.segments.length - 1 ? 0 : segIndex % sim.def.sections.length;
  }

  /** Escava na grade só o trecho do percurso em volta do jogador. */
  private carve(sim: Sim): void {
    this.cells.fill(0);
    this.signs.fill(0);
    const { segments } = sim.plan;
    for (let i = Math.max(0, sim.segIndex - 1); i < Math.min(segments.length, sim.segIndex + 4); i++) {
      const seg = segments[i];
      const [dx, dy] = DIRS[seg.dir];
      const from = i === 0 ? -5 : 1;
      const start = Math.max(from, Math.floor(sim.s - seg.s0) - 6);
      const end = Math.min(seg.len, Math.ceil(sim.s - seg.s0) + VIEW_DISTANCE + 4);
      const section = this.sectionIndex(sim, i) + 1;
      for (let d = start; d <= end; d++) {
        const c = ((seg.y + dy * d) & MASK) * GRID + ((seg.x + dx * d) & MASK);
        this.cells[c] = section;
        if (d === seg.len && seg.turn !== 0) this.signs[c] = 1 + seg.dir * 2 + (seg.turn > 0 ? 1 : 0);
      }
    }
  }

  private solid(x: number, y: number): boolean {
    return this.cells[(Math.floor(y) & MASK) * GRID + (Math.floor(x) & MASK)] === 0;
  }

  private aim(sim: Sim, clock: number, shake: number): void {
    this.dirX = Math.sin(sim.yaw);
    this.dirY = -Math.cos(sim.yaw);
    const player = sim.playerPosition();
    // A câmera acompanha só parte do passo lateral, e nunca atravessa paredes.
    const px = player.x + this.dirY * sim.lat * 0.45, py = player.y - this.dirX * sim.lat * 0.45;
    let back = 0;
    while (back < CAMERA_BACK && !this.solid(px - this.dirX * (back + 0.14), py - this.dirY * (back + 0.14))) back += 0.03;
    this.camX = px - this.dirX * back;
    this.camY = py - this.dirY * back;
    const bob = sim.airborne || sim.status !== 'running' ? 0 : Math.abs(Math.sin((sim.s / STRIDE) * Math.PI * 2)) * 0.012;
    this.camZ = CAMERA_HEIGHT + bob + sim.z * 0.22 - (sim.duck > 0 ? 0.05 : 0);
    this.focal = Math.min(this.w * 1.2, this.h * 0.9);
    const portrait = this.h > this.w * 1.15;
    this.horizon = Math.round(this.h * (portrait ? 0.32 : 0.31) + Math.sin(clock * 70) * shake * 5);
  }

  private drawSky(sim: Sim): void {
    const { w, h, pixels, horizon } = this;
    const sky = this.tex.skies[sim.def.sky];
    const scale = Math.max(0.6, (horizon + 8) / sky.h);
    const turn = (sim.yaw / (Math.PI * 2)) * sky.w * 2;
    for (let x = 0; x < w; x++) {
      const angle = Math.atan((x - w / 2) / this.focal);
      const sx = ((Math.floor(turn + (angle / Math.PI) * sky.w) % sky.w) + sky.w) % sky.w;
      for (let y = 0; y < Math.min(h, horizon + 2); y++) {
        const sy = Math.max(0, Math.min(sky.h - 1, Math.floor(sky.h - 1 - (horizon + 4 - y) / scale)));
        pixels[y * w + x] = sky.data[sy * sky.w + sx];
      }
    }
  }

  private castWalls(sim: Sim): void {
    const { w, h, pixels, camX, camY, camZ, dirX, dirY, focal, horizon, cells, signs } = this;
    const { sections } = sim.def;
    const planeX = -dirY, planeY = dirX;
    for (let x = 0; x < w; x++) {
      const k = (x + 0.5 - w / 2) / focal;
      const rx = dirX + planeX * k, ry = dirY + planeY * k;
      let mx = Math.floor(camX), my = Math.floor(camY);
      const stepX = rx < 0 ? -1 : 1, stepY = ry < 0 ? -1 : 1;
      const dX = Math.abs(1 / rx), dY = Math.abs(1 / ry);
      let tx = (rx < 0 ? camX - mx : mx + 1 - camX) * dX;
      let ty = (ry < 0 ? camY - my : my + 1 - camY) * dY;
      let t = 0, side = 0, from = (my & MASK) * GRID + (mx & MASK), found = false;
      while (t < VIEW_DISTANCE) {
        if (tx < ty) { t = tx; tx += dX; mx += stepX; side = 0; } else { t = ty; ty += dY; my += stepY; side = 1; }
        const c = (my & MASK) * GRID + (mx & MASK);
        if (cells[c] === 0) { found = true; break; }
        from = c;
      }
      const section = sections[Math.max(0, cells[from] - 1)];
      t = Math.max(0.05, t);
      this.zbuf[x] = t;
      const top = horizon - (section.height - camZ) * focal / t;
      const bottom = horizon + camZ * focal / t;
      const y0 = Math.max(0, Math.ceil(top)), y1 = Math.min(h, Math.ceil(bottom));
      this.wallTop[x] = y0;
      this.wallBottom[x] = Math.max(0, y1);
      if (!found) {
        const fog = pack(sim.def.fog);
        for (let y = y0; y < y1; y++) pixels[y * w + x] = fog;
        continue;
      }
      let u = side === 0 ? camY + ry * t : camX + rx * t;
      u -= Math.floor(u);
      if (side === 0 ? rx < 0 : ry > 0) u = 1 - u;
      const texture = this.wallTexture(section, mx, my, signs[from], side, stepX, stepY);
      const data = this.shade(texture, this.light(t) + side);
      const tu = Math.min(TEX - 1, Math.floor(u * TEX));
      const dv = (TEX * section.height) / (bottom - top);
      let v = (y0 - top + 0.5) * dv + TEX * (1 - section.height);
      for (let y = y0; y < y1; y++, v += dv) pixels[y * w + x] = data[(v & 63) * TEX + tu];
    }
  }

  private wallTexture(section: Section, mx: number, my: number, sign: number, side: number, stepX: number, stepY: number): Bitmap {
    if (sign) {
      const [dx, dy] = DIRS[(sign - 1) >> 1];
      if (side === 0 ? dx === stepX : dy === stepY) return (sign - 1) & 1 ? this.tex.arrows.right : this.tex.arrows.left;
    }
    const hash = (Math.imul(mx, 73856093) ^ Math.imul(my, 19349663)) >>> 0;
    return this.tex.walls[hash % 5 === 0 ? section.accent : section.wall];
  }

  private castFlats(sim: Sim): void {
    const { w, h, pixels, camX, camY, camZ, dirX, dirY, focal, horizon, cells, wallTop, wallBottom } = this;
    const { sections } = sim.def;
    const flat = (name: NonNullable<Section['ceil']>): Bitmap =>
      name in this.tex.floors ? this.tex.floors[name as Section['floor']] : this.tex.walls[name as Section['wall']];
    const floors = sections.map((s) => flat(s.floor));
    const ceils = sections.map((s) => (s.ceil ? flat(s.ceil) : null));
    const floorData: Uint32Array[] = [], ceilData: (Uint32Array | null)[] = [];

    for (let y = 0; y < h; y++) {
      const below = y >= horizon;
      const drop = below ? y + 0.5 - horizon : horizon - y - 0.5;
      const t = ((below ? camZ : 1 - camZ) * focal) / Math.max(0.5, drop);
      if (t > VIEW_DISTANCE + 2) continue;
      const level = this.light(t);
      if (below) floors.forEach((b, i) => { floorData[i] = this.shade(b, sections[i].floor === 'lava' ? level / 3 : level + 1); });
      else ceils.forEach((b, i) => { ceilData[i] = b && this.shade(b, level + 2); });
      const scale = t / focal;
      const sx = -dirY * scale, sy = dirX * scale;
      let wx = camX + dirX * t + sx * (0.5 - w / 2), wy = camY + dirY * t + sy * (0.5 - w / 2);
      const row = y * w;
      for (let x = 0; x < w; x++, wx += sx, wy += sy) {
        if (below ? y < wallBottom[x] : y >= wallTop[x]) continue;
        const cx = Math.floor(wx), cy = Math.floor(wy);
        const section = cells[(cy & MASK) * GRID + (cx & MASK)];
        if (section === 0) {
          // Fora do corredor só aparece por cima dos muros: ali fica o céu.
          if (below) pixels[row + x] = 0xff000000;
          continue;
        }
        const data = below ? floorData[section - 1] : ceilData[section - 1];
        if (data) pixels[row + x] = data[(((wy - cy) * TEX) | 0) * TEX + (((wx - cx) * TEX) | 0)];
      }
    }
  }

  private drawObjects(sim: Sim, clock: number): void {
    const list: Drawable[] = [];
    const board = (s: number, lat: number, b: Omit<Billboard, 'x' | 'y'>): void => {
      const p = Sim.place(sim.segmentAt(s), s, lat);
      this.queue(list, { ...b, ...p });
    };
    const slab = (s: number, item: Omit<Slab, 'seg' | 's'>): void => {
      const seg = sim.segmentAt(s);
      const p = Sim.place(seg, s, 0);
      const t = (p.x - this.camX) * this.dirX + (p.y - this.camY) * this.dirY;
      if (t > -0.3 && t < VIEW_DISTANCE) list.push({ t, slab: { ...item, seg, s } });
    };
    const { sprites, tex } = this;
    const visible = (s: number): boolean => s > sim.s - 2 && s < sim.s + VIEW_DISTANCE;

    for (const o of sim.obstacles) {
      if (!visible(o.s)) continue;
      const passed = o.s < sim.s - 0.05;
      if (o.type === 'low') slab(o.s, { depth: 0.24, z0: 0, z1: LOW_TOP, bmp: tex.low[o.skin], ghost: passed });
      else slab(o.s, { depth: 0.12, z0: HIGH_BOTTOM + 0.05, z1: 0.79, bmp: tex.high[o.skin], ghost: passed });
    }
    if (visible(sim.exitS)) slab(sim.exitS, { depth: 0, z0: 0, z1: 0.92, bmp: tex.portal, bright: true });

    for (const p of sim.pickups) {
      if (p.taken || !visible(p.s) || p.s < sim.s - 0.3) continue;
      const hover = Math.sin(clock * 4 + p.s) * 0.015;
      if (p.weapon) board(p.s, p.lat, { z: p.z + hover, height: 0.26, bmp: sprites.weapons[p.weapon], bright: true });
      else board(p.s, p.lat, { z: p.z - 0.06 + hover, height: 0.13, bmp: sprites.soul[Math.floor(clock * 8 + p.s) & 3], bright: true });
    }
    for (const m of sim.monsters) {
      if (visible(m.s)) board(m.s, m.lat, { ...this.monsterBoard(m, clock), ghost: m.spent && m.s < sim.s + 0.1 });
    }
    if (sim.boss && visible(sim.boss.s)) board(sim.boss.s, sim.boss.lat, this.bossBoard(sim.boss));
    for (const f of sim.fireballs) {
      const k = Math.floor(clock * 14) & 1;
      if (f.type === 'low') board(f.s, 0, { z: 0, height: 0.24, bmp: sprites.lowWave[k], bright: true });
      else if (f.type === 'high') board(f.s, 0, { z: 0.36, height: 0.36, bmp: sprites.highWave[k], bright: true });
      else board(f.s, f.lat, { z: f.z - 0.1, height: 0.2, bmp: sprites.fireball[k], bright: true });
    }
    for (const shot of sim.shots) {
      const size = shot.weapon === 'cannon' ? 0.16 : shot.weapon === 'shotgun' || shot.weapon === 'rocket' ? 0.12 : 0.07;
      board(shot.s, shot.lat, { z: shot.z - size / 2, height: size, bmp: sprites.shots[shot.weapon], bright: true });
    }
    for (const e of sim.effects) {
      const set = { blood: sprites.blood, spark: sprites.spark, boom: sprites.boom, soul: sprites.soulBurst }[e.kind];
      const frame = Math.floor((e.t / 0.34) * set.length);
      if (frame < set.length) board(e.s, e.lat, { z: e.z - e.size / 2, height: e.size, bmp: set[frame], bright: e.kind !== 'blood' });
    }
    this.queuePlayer(list, sim, clock);

    list.sort((a, b) => b.t - a.t);
    for (const item of list) {
      if (item.slab) this.drawSlab(item.slab);
      else if (item.board) this.drawBoard(item.board, item.t);
    }
  }

  private queue(list: Drawable[], b: Billboard): void {
    const t = (b.x - this.camX) * this.dirX + (b.y - this.camY) * this.dirY;
    if (t > 0.12 && t < VIEW_DISTANCE) list.push({ t, board: b });
  }

  private frame(set: FrameSet, dead: number, pain: number, attack: boolean, step: number, deathSpeed: number): Bitmap {
    if (dead > 0) return dead < 0.12 * deathSpeed ? set.die0 : dead < 0.26 * deathSpeed ? set.die1 : set.die2;
    if (pain > 0) return set.pain;
    if (attack) return set.attack;
    return Math.floor(step) % 2 ? set.walk1 : set.walk0;
  }

  private monsterBoard(m: Monster, clock: number): Omit<Billboard, 'x' | 'y'> {
    const flying = m.def.z > 0;
    const drop = m.dead > 0 ? Math.max(0, 1 - m.dead * 4) : 1;
    return {
      z: m.z * drop + (flying && !m.dead ? Math.sin(clock * 5 + m.t) * 0.02 : 0),
      height: m.def.height,
      bmp: this.frame(this.sprites.monsters[m.kind], m.dead, m.pain, m.attack > 0, m.t * (m.awake ? 5 : 1.5), 1),
      flash: m.pain > 0.09,
    };
  }

  private bossBoard(boss: Boss): Omit<Billboard, 'x' | 'y'> {
    return {
      z: boss.active && !boss.dead ? Math.abs(Math.sin(boss.t * 7)) * 0.02 : 0,
      height: boss.def.height,
      bmp: this.frame(this.sprites.bosses[boss.id], boss.dead > 1.4 ? boss.dead - 1.4 : 0, boss.dead > 0 ? 1 : 0, boss.windup > 0, boss.t * (boss.active ? 6 : 1.5), 2),
      // Pisca de vez em quando: armas rápidas deixariam o chefe branco o tempo todo.
      flash: boss.pain > 0.04 && Math.floor(boss.t * 24) % 5 === 0,
    };
  }

  private queuePlayer(list: Drawable[], sim: Sim, clock: number): void {
    const { sprites } = this;
    const p = sim.playerPosition();
    const run = sprites.player.run[Math.floor((sim.s / STRIDE) * RUN_FRAMES) % RUN_FRAMES];
    const pose = sim.airborne ? sprites.player.jump : sim.duck > 0 ? sprites.player.duck
      : sim.status !== 'running' ? sprites.player.stand : run;
    const blink = sim.invulnerable > 0 && sim.status === 'running' && Math.floor(clock * 16) % 2 === 0;
    this.shadow(p.x, p.y, sim.z);
    this.queue(list, { ...p, z: sim.z - 0.01, height: 0.55, bmp: pose, ghost: blink });

    if (sim.sinceShot < 0.07) {
      const id: WeaponId = sim.weapon;
      const size = id === 'cannon' || id === 'rocket' ? 0.34 : id === 'shotgun' ? 0.28 : 0.2;
      this.queue(list, {
        x: p.x + this.dirX * 0.12 - this.dirY * 0.07, y: p.y + this.dirY * 0.12 + this.dirX * 0.07,
        z: sim.z + (sim.duck > 0 ? 0.2 : 0.42) - size / 2, height: size, bmp: sprites.muzzle[id], bright: true,
      });
    }
  }

  /**
   * O perseguidor surge de baixo, no centro, debruçado sobre o jogador. Fica preso à tela e não
   * ao corredor: assim nunca é cortado pelas paredes nem pelas bordas.
   */
  private drawHunter(sim: Sim, clock: number): void {
    const caught = sim.status === 'caught';
    if (sim.menace < 0.03 && !caught) return;
    const { w, h } = this;
    const bmp = caught ? this.sprites.hunterMaw : this.sprites.hunter[Math.floor(clock * 6) & 1];
    if (caught) this.lunge = Math.min(1, this.lunge + 0.07);
    else this.lunge = 0;
    const width = Math.round(Math.min(w * 0.84, h * 0.56) * (caught ? 0.7 + this.lunge * 0.75 : 1));
    const height = Math.round((width * bmp.h) / bmp.w);
    const rise = caught ? 0.4 + this.lunge * 0.6 : sim.menace;
    const top = Math.round(h - height * rise + (caught ? 0 : Math.abs(Math.sin(clock * 9)) * h * 0.025));
    const left = Math.round((w - width) / 2);
    const data = this.shade(bmp, 0);
    for (let y = Math.max(0, top); y < Math.min(h, top + height); y++) {
      const row = Math.floor(((y - top) / height) * bmp.h) * bmp.w;
      for (let x = Math.max(0, left); x < Math.min(w, left + width); x++) {
        const c = data[row + Math.floor(((x - left) / width) * bmp.w)];
        if (c) this.pixels[y * w + x] = c;
      }
    }
  }

  private shadow(x: number, y: number, z: number): void {
    const t = (x - this.camX) * this.dirX + (y - this.camY) * this.dirY;
    if (t < 0.2) return;
    const lateral = (x - this.camX) * -this.dirY + (y - this.camY) * this.dirX;
    const cx = this.w / 2 + (lateral * this.focal) / t, cy = this.horizon + (this.camZ * this.focal) / t;
    const rx = ((0.13 - z * 0.08) * this.focal) / t, ry = rx * 0.32;
    for (let py = Math.max(0, Math.floor(cy - ry)); py < Math.min(this.h, cy + ry); py++) {
      for (let px = Math.max(0, Math.floor(cx - rx)); px < Math.min(this.w, cx + rx); px++) {
        if (((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 > 1) continue;
        const i = py * this.w + px;
        this.pixels[i] = 0xff000000 | ((this.pixels[i] >>> 1) & 0x7f7f7f);
      }
    }
  }

  private drawBoard(b: Billboard, t: number): void {
    const { w, h, pixels, zbuf } = this;
    const { bmp } = b;
    const lateral = (b.x - this.camX) * -this.dirY + (b.y - this.camY) * this.dirX;
    const size = (b.height * this.focal) / t;
    const width = (size * bmp.w) / bmp.h;
    const left = w / 2 + (lateral * this.focal) / t - width / 2;
    const bottom = this.horizon - ((b.z - this.camZ) * this.focal) / t;
    const top = bottom - size;
    const data = b.bright ? bmp.data : this.shade(bmp, this.light(t));
    const x0 = Math.max(0, Math.round(left)), x1 = Math.min(w, Math.round(left + width));
    const y0 = Math.max(0, Math.round(top)), y1 = Math.min(h, Math.round(bottom));
    for (let x = x0; x < x1; x++) {
      if (t > zbuf[x] + 0.05) continue;
      const u = Math.min(bmp.w - 1, Math.floor(((x + 0.5 - left) / width) * bmp.w));
      const step = bmp.h / size;
      let v = (y0 + 0.5 - top) * step;
      for (let y = y0; y < y1; y++, v += step) {
        const c = data[Math.min(bmp.h - 1, v | 0) * bmp.w + u];
        if (!c || (b.ghost && (x + y) % 2)) continue;
        pixels[y * w + x] = b.flash ? (c | 0xff404040) >>> 0 : c;
      }
    }
  }

  /** Barreira de parede a parede: face da frente e, se couber na vista, o tampo. */
  private drawSlab(o: Slab): void {
    const { w, h, pixels, zbuf, camX, camY, camZ, focal, horizon } = this;
    const [ax, ay] = DIRS[o.seg.dir];
    const p = Sim.place(o.seg, o.s, 0);
    const along = (p.x - camX) * ax + (p.y - camY) * ay;
    const facing = this.dirX * ax + this.dirY * ay >= 0 ? 1 : -1;
    for (let x = 0; x < w; x++) {
      const k = (x + 0.5 - w / 2) / focal;
      const rx = this.dirX - this.dirY * k, ry = this.dirY + this.dirX * k;
      const speed = rx * ax + ry * ay;
      if (Math.abs(speed) < 1e-4) continue;
      const near = (along - (facing * o.depth) / 2) / speed, far = (along + (facing * o.depth) / 2) / speed;
      if (far <= 0.05) continue;
      const u = (camX + rx * near - p.x) * -ay + (camY + ry * near - p.y) * ax + 0.5;
      if (near > 0.05 && near < zbuf[x] + 0.02 && u >= 0 && u < 1) {
        const top = horizon - ((o.z1 - camZ) * focal) / near, bottom = horizon - ((o.z0 - camZ) * focal) / near;
        const data = o.bright ? o.bmp.data : this.shade(o.bmp, this.light(near));
        const tu = Math.floor(u * TEX), step = TEX / (bottom - top);
        const y0 = Math.max(0, Math.ceil(top)), y1 = Math.min(h, Math.ceil(bottom));
        let v = (y0 - top) * step;
        for (let y = y0; y < y1; y++, v += step) {
          const c = data[Math.min(TEX - 1, v | 0) * TEX + tu];
          if (c && !(o.ghost && ((x + y * 2) & 3))) pixels[y * w + x] = c;
        }
      }
      if (o.depth === 0 || o.z1 >= camZ) continue;
      const u2 = (camX + rx * far - p.x) * -ay + (camY + ry * far - p.y) * ax + 0.5;
      if (u2 < 0 || u2 >= 1 || far > zbuf[x] + 0.02) continue;
      const rise = (camZ - o.z1) * focal;
      const y0 = Math.max(0, Math.ceil(horizon + rise / far)), y1 = Math.min(h, Math.ceil(horizon + rise / Math.max(0.05, near)));
      const data = this.shade(o.bmp, this.light(far) - 1);
      const tu = Math.floor(u2 * TEX);
      for (let y = y0; y < y1; y++) {
        const t = rise / (y + 0.5 - horizon);
        const v = Math.max(0, Math.min(1, (far - t) / Math.max(1e-3, far - near)));
        const c = data[((v * 22) | 0) * TEX + tu];
        if (c && !(o.ghost && ((x + y * 2) & 3))) pixels[y * w + x] = c;
      }
    }
  }

  /** Mistura a tela inteira com uma cor, para dano e transições. */
  tint(color: number, amount: number): void {
    if (amount <= 0.01) return;
    const { pixels } = this;
    const k = Math.min(256, Math.round(amount * 256)), keep = 256 - k;
    const c = pack(color);
    const b = ((c >>> 16) & 255) * k, g = ((c >>> 8) & 255) * k, r = (c & 255) * k;
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      pixels[i] = 0xff000000 | ((((p >>> 16) & 255) * keep + b) >> 8) << 16 | ((((p >>> 8) & 255) * keep + g) >> 8) << 8 | (((p & 255) * keep + r) >> 8);
    }
  }
}
