import { describe, expect, it } from 'vitest';
import { DIRS, LEVELS } from '../src/core/levels';
import { CHASE_SECONDS, Sim } from '../src/core/sim';
import { botInput, idle, play } from '../src/core/bot';

describe('fases', () => {
  it('são 10, com chefe ao fim das fases 3, 6, 9 e 10', () => {
    expect(LEVELS).toHaveLength(10);
    expect(LEVELS.flatMap((l, i) => (l.boss ? [i + 1] : []))).toEqual([3, 6, 9, 10]);
    expect(LEVELS[0].tutorial).toBe(true);
  });

  it('ficam mais rápidas e densas a cada fase', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      expect(LEVELS[i].speed).toBeGreaterThan(LEVELS[i - 1].speed);
      expect(LEVELS[i].gap).toBeLessThan(LEVELS[i - 1].gap);
    }
  });

  it.each(LEVELS.map((l, i) => [i + 1, l.name]))('fase %i (%s) pode ser vencida', (n) => {
    const sim = new Sim(Number(n) - 1);
    play(sim, botInput, 300);
    expect(sim.status).toBe('won');
    expect(sim.kills).toBeGreaterThan(0);
    if (sim.boss) expect(sim.boss.hp).toBe(0);
  });

  it.each(LEVELS.map((l, i) => [i + 1, l.name]))('fase %i (%s): corredores próximos não se cruzam', (n) => {
    const { segments } = new Sim(Number(n) - 1).plan;
    for (let i = 0; i < segments.length; i++) {
      const cells = new Map<string, number>();
      for (const seg of segments.slice(i, i + 4)) {
        for (let d = 1; d <= Math.min(seg.len, 30); d++) {
          const key = `${seg.x + DIRS[seg.dir][0] * d},${seg.y + DIRS[seg.dir][1] * d}`;
          expect(cells.has(key)).toBe(false);
          cells.set(key, d);
        }
      }
    }
  });
});

describe('perseguição', () => {
  /** Corre sem agir até o primeiro esbarrão. */
  const stumbled = (): Sim => {
    const sim = new Sim(1);
    while (sim.chase === 0 && sim.status === 'running') sim.step(1 / 60, idle());
    return sim;
  };

  it('o primeiro esbarrão deixa o monstro perto por 10 segundos e ele se afasta', () => {
    const sim = stumbled();
    expect(sim.status).toBe('running');
    expect(sim.chase).toBeCloseTo(CHASE_SECONDS, 1);
    play(sim, botInput, 9.8);
    expect(sim.chase).toBeGreaterThan(0);
    play(sim, botInput, 0.4);
    expect(sim.chase).toBe(0);
    expect(sim.status).toBe('running');
  });

  it('o segundo esbarrão dentro dos 10 segundos encerra a corrida', () => {
    const sim = stumbled();
    play(sim, idle, 10);
    expect(sim.status).toBe('caught');
  });

  it('não virar na esquina conta como choque na parede', () => {
    const sim = new Sim(1);
    play(sim, (s) => {
      const input = botInput(s);
      input.left = input.right = false;
      return input;
    }, 60);
    expect(sim.events.some((e) => e.type === 'stumble' && e.cause === 'wall')).toBe(true);
    expect(sim.status).toBe('caught');
  });
});

describe('gestos', () => {
  /** Leva a corrida até perto da primeira esquina, sem virar. */
  const nearCorner = (seconds: number): Sim => {
    const sim = new Sim(1);
    const { segment } = sim;
    while (segment.s0 + segment.len - sim.s > sim.def.speed * seconds) {
      const input = botInput(sim);
      input.left = input.right = false;
      sim.step(1 / 60, input);
    }
    return sim;
  };

  it('deslizar pouco antes da janela da esquina ainda faz a curva', () => {
    const sim = nearCorner(1.1);
    sim.swipeSide(sim.segment.turn as -1 | 1);
    play(sim, idle, 1.3);
    expect(sim.segIndex).toBe(1);
    expect(sim.chase).toBe(0);
  });

  it('deslizar para o lado errado não faz a curva', () => {
    const sim = nearCorner(0.6);
    sim.swipeSide(-sim.segment.turn as -1 | 1);
    play(sim, idle, 0.9);
    expect(sim.events.some((e) => e.type === 'stumble' && e.cause === 'wall')).toBe(true);
  });

  it('arrastar leva o personagem para o lado e respeita a parede', () => {
    const sim = new Sim(1);
    sim.dragSide(0.2);
    play(sim, idle, 0.3);
    expect(sim.lat).toBeCloseTo(0.2, 2);
    sim.dragSide(5);
    play(sim, idle, 0.4);
    expect(sim.lat).toBeCloseTo(0.3, 2);
  });
});
