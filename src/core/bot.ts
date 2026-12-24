import { Sim, type Input } from './sim';

export const idle = (): Input => ({ left: false, right: false, up: false, down: false, fire: false });

/** Joga a fase como um bom jogador: reage só ao que está visível no corredor atual. */
export function botInput(sim: Sim): Input {
  const input = idle();
  input.fire = true;
  const seg = sim.segment;
  if (seg.turn !== 0 && seg.s0 + seg.len - sim.s < 1.5) {
    input.left = seg.turn < 0;
    input.right = seg.turn > 0;
  }
  const v = sim.speed;
  const o = sim.obstacles.find((it) => !it.hit && !it.cleared);
  if (o) {
    const t = (o.s - sim.s) / v;
    if (o.type === 'low' && t < 0.3 && !sim.airborne) input.up = true;
    if (o.type === 'high' && t < 0.3 && t > -0.1) input.down = true;
  }
  for (const f of sim.fireballs) {
    const t = (f.s - sim.s) / f.closing;
    if (t < 0 || t > 0.28) continue;
    if (f.type === 'low') input.up = !sim.airborne;
    else input.down = true;
  }
  for (const m of sim.monsters) {
    if (m.dead === 0 && m.def.z > 0.33 && Math.abs(m.s - sim.s) < 1.2) input.down = true;
  }
  return input;
}

export function play(sim: Sim, choose: (sim: Sim) => Input, seconds: number, dt = 1 / 60): void {
  for (let t = 0; t < seconds && sim.status === 'running'; t += dt) sim.step(dt, choose(sim));
}
