import { MONSTERS, weaponDps, type BossId, type MonsterId, type WeaponId } from './catalog';
import { Rng } from './rng';

export type ObstacleType = 'low' | 'high';

export type WallTex =
  | 'concrete' | 'brick' | 'wood' | 'stone' | 'metal' | 'tech' | 'marble' | 'flesh' | 'redrock' | 'castle';
export type FloorTex = 'tiles' | 'planks' | 'dirt' | 'grass' | 'cobble' | 'grate' | 'lava' | 'bone' | 'ash';
export type SkyId = 'mountains' | 'dusk' | 'hell';

/** Trecho de cenário. Sem teto, o trecho é a céu aberto. */
export interface Section {
  wall: WallTex;
  /** Parede alternativa sorteada de vez em quando. */
  accent: WallTex;
  floor: FloorTex;
  ceil: FloorTex | WallTex | null;
  /** Altura das paredes; em locais fechados é sempre 1. */
  height: number;
}

export interface LevelDef {
  name: string;
  subtitle: string;
  speed: number;
  /** Comprimento do percurso, em células, antes do chefe ou da saída. */
  length: number;
  /** Segundos entre um desafio e outro. */
  gap: number;
  /** Tamanho mínimo e máximo dos corredores, em segundos de corrida. */
  corridor: [number, number];
  monsters: MonsterId[];
  /** Chance de um desafio ser um monstro. */
  monsterRate: number;
  weapon: WeaponId;
  pickup?: WeaponId;
  boss?: BossId;
  sky: SkyId;
  fog: number;
  sections: Section[];
  tutorial?: boolean;
}

const s = (wall: WallTex, accent: WallTex, floor: FloorTex, ceil: Section['ceil'], height = 1): Section =>
  ({ wall, accent, floor, ceil, height });

export const LEVELS: LevelDef[] = [
  {
    name: 'HANGAR', subtitle: 'APRENDA A CORRER', speed: 2.8, length: 150, gap: 2.4, corridor: [6, 8],
    monsters: ['zombie'], monsterRate: 0.35, weapon: 'pistol', sky: 'mountains', fog: 0x08080a, tutorial: true,
    sections: [s('concrete', 'tech', 'tiles', 'grate'), s('concrete', 'metal', 'tiles', 'tiles')],
  },
  {
    name: 'ARMAZÉM', subtitle: 'CHEIRO DE PÓLVORA', speed: 3.1, length: 175, gap: 2.1, corridor: [5, 8],
    monsters: ['zombie', 'zombie', 'imp'], monsterRate: 0.4, weapon: 'pistol', pickup: 'shotgun', sky: 'mountains', fog: 0x0a0704,
    sections: [s('wood', 'metal', 'planks', 'planks'), s('wood', 'brick', 'cobble', 'planks')],
  },
  {
    name: 'PÁTIO TÓXICO', subtitle: 'O AÇOUGUEIRO ESPERA', speed: 3.4, length: 185, gap: 1.95, corridor: [5, 7.5],
    monsters: ['zombie', 'imp', 'brute'], monsterRate: 0.42, weapon: 'shotgun', boss: 'butcher', sky: 'mountains', fog: 0x3a3c3e,
    sections: [s('concrete', 'brick', 'grass', null, 1.05), s('brick', 'concrete', 'dirt', null, 0.95), s('concrete', 'tech', 'grass', null, 1.05)],
  },
  {
    name: 'MINAS', subtitle: 'ESCURO E APERTADO', speed: 3.65, length: 220, gap: 1.8, corridor: [4.2, 7],
    monsters: ['zombie', 'imp', 'skull', 'brute'], monsterRate: 0.44, weapon: 'shotgun', pickup: 'chaingun', sky: 'dusk', fog: 0x050403,
    sections: [s('stone', 'wood', 'dirt', 'dirt'), s('wood', 'stone', 'dirt', 'cobble'), s('stone', 'brick', 'cobble', 'cobble')],
  },
  {
    name: 'FUNDIÇÃO', subtitle: 'METAL DERRETIDO', speed: 3.9, length: 245, gap: 1.68, corridor: [4, 6.5],
    monsters: ['imp', 'skull', 'brute', 'orb'], monsterRate: 0.45, weapon: 'chaingun', sky: 'dusk', fog: 0x1a0803,
    sections: [s('metal', 'tech', 'grate', 'metal'), s('tech', 'metal', 'lava', 'grate'), s('metal', 'brick', 'grate', 'grate')],
  },
  {
    name: 'FORTALEZA', subtitle: 'O TIRANO GUARDA O PORTÃO', speed: 4.1, length: 260, gap: 1.58, corridor: [4, 6.2],
    monsters: ['imp', 'brute', 'orb', 'skull'], monsterRate: 0.46, weapon: 'chaingun', pickup: 'plasma', boss: 'tyrant', sky: 'dusk', fog: 0x2a1206,
    sections: [s('castle', 'stone', 'grass', null, 1.05), s('stone', 'castle', 'cobble', 'planks'), s('castle', 'brick', 'dirt', null, 0.95)],
  },
  {
    name: 'CATACUMBAS', subtitle: 'AS PAREDES RESPIRAM', speed: 4.35, length: 290, gap: 1.48, corridor: [3.6, 6],
    monsters: ['imp', 'brute', 'skull', 'orb', 'baron'], monsterRate: 0.47, weapon: 'plasma', sky: 'hell', fog: 0x030a04,
    sections: [s('marble', 'flesh', 'cobble', 'stone'), s('flesh', 'marble', 'bone', 'marble'), s('marble', 'stone', 'bone', 'cobble')],
  },
  {
    name: 'CÂNION RUBRO', subtitle: 'NADA CRESCE AQUI', speed: 4.6, length: 315, gap: 1.38, corridor: [3.5, 5.8],
    monsters: ['brute', 'skull', 'orb', 'baron', 'imp'], monsterRate: 0.48, weapon: 'plasma', pickup: 'rocket', sky: 'hell', fog: 0x3a0c04,
    sections: [s('redrock', 'stone', 'ash', null, 1.05), s('redrock', 'castle', 'dirt', null, 0.92), s('castle', 'redrock', 'cobble', 'dirt')],
  },
  {
    name: 'TEMPLO DE CROMO', subtitle: 'A TEIA DA VIÚVA', speed: 4.8, length: 335, gap: 1.3, corridor: [3.4, 5.5],
    monsters: ['orb', 'skull', 'baron', 'brute', 'imp'], monsterRate: 0.5, weapon: 'rocket', boss: 'widow', sky: 'hell', fog: 0x06080e,
    sections: [s('tech', 'marble', 'grate', 'metal'), s('marble', 'tech', 'tiles', 'grate'), s('metal', 'flesh', 'lava', 'metal')],
  },
  {
    name: 'TRONO DO ABISMO', subtitle: 'ACABE COM ISSO', speed: 5.05, length: 370, gap: 1.22, corridor: [3.3, 5.2],
    monsters: ['baron', 'orb', 'skull', 'brute', 'imp'], monsterRate: 0.52, weapon: 'rocket', pickup: 'cannon', boss: 'overlord', sky: 'hell', fog: 0x220402,
    sections: [s('castle', 'flesh', 'lava', null, 1.05), s('flesh', 'marble', 'bone', 'flesh'), s('redrock', 'flesh', 'ash', null, 0.95), s('castle', 'flesh', 'bone', 'redrock')],
  },
];

/** 0 = norte, 1 = leste, 2 = sul, 3 = oeste. */
export const DIRS: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Corredor reto. Termina numa esquina (turn -1 esquerda, 1 direita) ou segue sem fim (turn 0). */
export interface Segment {
  x: number;
  y: number;
  dir: number;
  s0: number;
  len: number;
  turn: -1 | 0 | 1;
}

export interface ObstacleSpawn { s: number; type: ObstacleType; skin: number }
export interface MonsterSpawn { s: number; kind: MonsterId; lat: number }
export interface PickupSpawn { s: number; lat: number; z: number; weapon?: WeaponId }

export interface LevelPlan {
  segments: Segment[];
  obstacles: ObstacleSpawn[];
  monsters: MonsterSpawn[];
  pickups: PickupSpawn[];
  /** Posição da saída, ou do chefe quando a fase tem um. */
  end: number;
}

/** Vida útil de tiro necessária para derrubar um monstro com a arma dada. */
const timeToKill = (kind: MonsterId, weapon: WeaponId): number => MONSTERS[kind].hp / weaponDps(weapon) + 0.25;

type Challenge = ObstacleType | 'monster';

export function buildLevel(def: LevelDef, seed: number): LevelPlan {
  const rng = new Rng(seed * 7919 + 17);
  const plan: LevelPlan = { segments: [], obstacles: [], monsters: [], pickups: [], end: 0 };
  // No tutorial os primeiros desafios aparecem um de cada vez, em ordem didática.
  const script: Challenge[] = def.tutorial ? ['low', 'low', 'high', 'high', 'low', 'monster', 'monster', 'high', 'monster'] : [];
  let weapon = def.weapon;
  let pickupAt = def.pickup ? def.length * (def.boss ? 0.45 : 0.35) : Infinity;
  let x = 0, y = 0, dir = 0, s0 = 0;
  let lastTurns = 0;
  let previous: Challenge | null = null;

  while (true) {
    const last = s0 >= def.length;
    const len = last ? 1e6 : Math.round(rng.range(...def.corridor) * def.speed);
    // Nunca três curvas seguidas para o mesmo lado: o percurso não pode cruzar a si mesmo.
    let turn: -1 | 0 | 1 = 0;
    if (!last) {
      turn = rng.next() < 0.5 ? -1 : 1;
      if (Math.abs(lastTurns) >= 2 && Math.sign(lastTurns) === turn) turn = -turn as -1 | 1;
      lastTurns = Math.sign(lastTurns) === turn ? lastTurns + turn : turn;
    }
    plan.segments.push({ x, y, dir, s0, len, turn });
    if (last) break;

    const first = s0 === 0;
    const end = s0 + len - def.speed * 1.15;
    let at = s0 + def.speed * (first ? 2.6 : 1.1);
    if (s0 + len * 0.4 >= pickupAt && def.pickup) {
      plan.pickups.push({ s: at, lat: 0, z: 0.12, weapon: def.pickup });
      weapon = def.pickup;
      pickupAt = Infinity;
      at += def.speed * 0.8;
    }

    while (at < end) {
      const type: Challenge = script.shift()
        ?? (rng.next() < def.monsterRate ? 'monster' : rng.next() < 0.55 ? 'low' : 'high');
      if (type === 'monster') {
        // Tempo para virar a esquina, enxergar o monstro e derrubá-lo antes do contato.
        const place = (k: MonsterId): number => {
          const ttk = timeToKill(k, weapon);
          const wait = previous ? Math.max(0, ttk + (previous === 'high' ? 0.9 : 0.5) - def.gap) : 0;
          return Math.max(at + wait * def.speed, s0 + def.speed * (ttk + 0.9));
        };
        let kind = rng.pick(def.monsters);
        if (place(kind) >= end) kind = def.monsters[0];
        at = place(kind);
        if (at >= end) break;
        plan.monsters.push({ s: at, kind, lat: rng.range(-0.12, 0.12) });
      } else {
        plan.obstacles.push({ s: at, type, skin: rng.int(0, 2) });
        if (type === 'low' && rng.next() < 0.6) plan.pickups.push({ s: at, lat: 0, z: 0.5 });
      }
      previous = type;
      const gap = def.speed * def.gap * rng.range(0.92, 1.3);
      // Fileira de almas entre dois desafios, para dar função ao passo lateral.
      if (gap > def.speed * 1.15 && at + gap < end && rng.next() < 0.75) {
        const lat = rng.pick([-0.25, 0, 0.25]);
        for (let i = 0; i < 3; i++) plan.pickups.push({ s: at + gap * 0.38 + i * 0.45, lat, z: 0.16 });
      }
      at += gap;
    }
    previous = null;
    x += DIRS[dir][0] * len;
    y += DIRS[dir][1] * len;
    dir = (dir + turn + 4) % 4;
    s0 += len;
  }

  const final = plan.segments[plan.segments.length - 1];
  plan.end = final.s0 + (def.boss ? 11 : 9);
  return plan;
}
