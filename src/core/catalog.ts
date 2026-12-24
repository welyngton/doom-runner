/** Dados de balanceamento: armas, monstros e chefes. */

export type WeaponId = 'pistol' | 'shotgun' | 'chaingun' | 'plasma' | 'rocket' | 'cannon';

export interface WeaponDef {
  name: string;
  damage: number;
  /** Segundos entre disparos. */
  cooldown: number;
  shotSpeed: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: { name: 'PISTOLA', damage: 1, cooldown: 0.28, shotSpeed: 26 },
  shotgun: { name: 'ESCOPETA', damage: 3, cooldown: 0.48, shotSpeed: 26 },
  chaingun: { name: 'METRALHADORA', damage: 1.5, cooldown: 0.11, shotSpeed: 28 },
  plasma: { name: 'RIFLE DE PLASMA', damage: 2.5, cooldown: 0.12, shotSpeed: 22 },
  rocket: { name: 'LANÇA-FOGUETES', damage: 14, cooldown: 0.5, shotSpeed: 17 },
  cannon: { name: 'CANHÃO INFERNAL', damage: 9, cooldown: 0.2, shotSpeed: 24 },
};

export const weaponDps = (id: WeaponId): number => WEAPONS[id].damage / WEAPONS[id].cooldown;

export type MonsterId = 'zombie' | 'imp' | 'brute' | 'skull' | 'orb' | 'baron';

export interface MonsterDef {
  hp: number;
  /** Velocidade própria, em células por segundo, na direção do jogador. */
  speed: number;
  /** Altura da base: monstros voadores podem ser evitados abaixando. */
  z: number;
  /** Altura do sprite no mundo. */
  height: number;
  shoots: boolean;
  score: number;
}

export const MONSTERS: Record<MonsterId, MonsterDef> = {
  zombie: { hp: 1, speed: 0.4, z: 0, height: 0.56, shoots: false, score: 100 },
  imp: { hp: 2, speed: 0.5, z: 0, height: 0.58, shoots: true, score: 200 },
  brute: { hp: 5, speed: 1.3, z: 0, height: 0.55, shoots: false, score: 350 },
  skull: { hp: 1.5, speed: 1.8, z: 0.4, height: 0.34, shoots: false, score: 250 },
  orb: { hp: 9, speed: 0.5, z: 0.34, height: 0.52, shoots: true, score: 500 },
  baron: { hp: 20, speed: 0.6, z: 0, height: 0.74, shoots: true, score: 900 },
};

export type BossId = 'butcher' | 'tyrant' | 'widow' | 'overlord';
export type BossAttack = 'low' | 'high' | 'ball' | 'summon';

export interface BossDef {
  name: string;
  hp: number;
  height: number;
  z: number;
  /** Segundos entre ataques, com vida cheia e quase sem vida. */
  period: [number, number];
  /** Segundos de aviso, com o golpe armado, antes de cada ataque. */
  windup: number;
  /** Velocidade com que os projéteis se aproximam do jogador. */
  closing: number;
  pattern: BossAttack[];
}

export const BOSSES: Record<BossId, BossDef> = {
  butcher: {
    name: 'O AÇOUGUEIRO', hp: 70, height: 0.92, z: 0, period: [3.3, 2.7], windup: 0.65, closing: 3.1,
    pattern: ['low', 'low', 'high', 'low', 'high'],
  },
  tyrant: {
    name: 'TIRANO DE FERRO', hp: 370, height: 0.98, z: 0, period: [2.2, 1.5], windup: 0.42, closing: 4.3,
    pattern: ['low', 'high', 'ball', 'high', 'low', 'ball'],
  },
  widow: {
    name: 'VIÚVA DE CROMO', hp: 540, height: 0.86, z: 0, period: [1.9, 1.25], windup: 0.42, closing: 4.8,
    pattern: ['high', 'ball', 'low', 'summon', 'low', 'high', 'ball'],
  },
  overlord: {
    name: 'SENHOR DO ABISMO', hp: 1150, height: 1.08, z: 0, period: [1.7, 1.1], windup: 0.42, closing: 5.2,
    pattern: ['low', 'high', 'low', 'ball', 'summon', 'high', 'low', 'high', 'ball', 'summon'],
  },
};
