import type { Fighter } from '../sim/fight.ts';
import { B } from '../sim/fight.ts';
import { total } from '../sim/moves.ts';

/** What to draw for one fighter: which key drawing and how it is pushed about. Offsets are metres, forward and up. */
export interface Pose { n: string; dx: number; dy: number; rot: number; sx: number; sy: number }
const P = (n: string, dx = 0, dy = 0, rot = 0, sy = 1): Pose => ({ n, dx, dy, rot, sx: 1 / Math.sqrt(sy), sy });
const cl = (v: number) => Math.max(0, Math.min(1, v)), out = (v: number) => 1 - (1 - cl(v)) ** 3;

/** Wind-up drawing, blow drawing. The swing between them is an inked stroke. */
export const KEYS: Record<string, [string, string]> = {
  light1: ['windS', 'thrust'], light2: ['windO', 'fall'], light3: ['windB', 'back'], crouch: ['windL', 'rising'], heavy: ['windO', 'smash'], swing: ['windB', 'side'],
  launch: ['windL', 'upper'], thigh: ['windL', 'thigh'], kick: ['idle', 'kick'], air: ['windA', 'air'], throw: ['grab', 'windB'], rush: ['rush', 'side'], super: ['windO', 'smash'],
};

export function poseOf(f: Fighter, t: number, phase: string, phaseF: number): Pose {
  const breath = 1 + Math.sin(t * (f.i ? 3.1 : 2.8) + f.i) * 0.009, duryo = f.def.id === 'duryodhana';
  if (f.caught) return P('belly', -0.34, 0, 0.03 * Math.sin(t * 40), 0.97);
  switch (f.st) {
    case 'stand':
      if (phase === 'intro' && phaseF < 62) return P(duryo ? 'proud' : 'calm', 0, 0, 0, breath);
      return f.held & B.GUARD && phase === 'fight' ? P('block', -0.03, 0, 0, breath) : P('idle', 0, 0, 0, breath);
    case 'walk': {
      const s = f.walkPhase * 2, step = Math.floor(s), u = s - step, odd = ((step % 2) + 2) % 2;
      return u < 0.3 ? P(odd ? 'walkA' : 'walkB', 0, -0.01, 0.012) : u < 0.58 ? P('idle', 0, 0, 0.02) : P('pass', 0, 0.02, 0.02);
    }
    case 'dash': return f.vx * f.face >= 0 && f.walkDir > 0 ? P('rush', 0.04, 0.02, 0.05, 0.96) : P('pass', -0.04, 0.05 * Math.sin(cl(f.f / 9) * Math.PI), -0.13, 0.97);
    case 'crouch': return f.held & B.GUARD ? P('blockLow') : f.f < 3 ? P('idle', 0, 0, 0, 0.88) : P('crouch', 0, 0, 0, breath);
    case 'jump': return f.f < 2 ? P('crouch', 0, 0, 0, 0.94) : P('jump', 0, 0.12, f.vx * f.face * 0.035 * (f.vy > 0 ? 1 : -1), 1 + Math.min(0.06, Math.abs(f.vy) * 0.01));
    case 'attack': {
      const m = f.move!, [w, h] = KEYS[m.id] ?? ['windS', 'thrust'], since = f.f - m.startup;
      if (since < -1) {
        const u = f.f / m.startup;
        if (m.id === 'super') {
          if (f.f < 6) return P('roar', 0, 0, 0, 1 + 0.05 * Math.sin(f.f * 1.6));
          return duryo ? P('windA', 0, Math.sin(cl((f.f - 5) / (m.startup - 5)) * Math.PI) * 0.95 + 0.1, -0.06) : P('windO', 0, 0.04, -0.09, 1.05);
        }
        if (m.id === 'rush') return P(w, 0, 0.02 * Math.abs(Math.sin(f.f)), 0.05, 0.98);
        if (m.id === 'throw' || m.id === 'kick') return P(w, 0.05 * u, 0, 0.03);
        return P(w, -0.09 * out(u * 1.6), 0, -0.05 * out(u * 1.4), 1 - 0.03 * Math.sin(u * 3));
      }
      if (m.throws && since < 3) return P(w, -0.2 * cl(since + 1), 0, 0.04);
      const hold = m.active + m.recovery * 0.62, u = cl(since / 5), over = Math.sin(u * Math.PI) * 0.05;
      if (since < hold || m.air) return P(h, 0.13 * out((since + 2) / 3) * (1 - cl((since - 6) / hold)) + over, 0, 0.045 * (1 - out(since / 9)), 1 - 0.07 * (1 - out((since + 1) / 6)));
      const back = cl((since - hold) / (total(m) - m.startup - hold)); return P(m.id === 'crouch' ? 'crouch' : 'idle', 0.05 * (1 - back), 0, 0, 0.95 + 0.05 * out(back * 2));
    }
    case 'hit': { const u = out(f.f / 7), v = cl((f.f - f.stun + 6) / 6); if (v > 0.5) return P('idle', 0, 0, -0.03 * (1 - v)); return P(f.react ? 'belly' : 'face', -0.1 * (1 - v), 0, (f.react ? 0.05 : -0.1) * (1 - u * 0.6), 0.95 + 0.05 * u); }
    case 'block': return P(f.low ? 'blockLow' : 'block', -0.07 * (1 - out(f.f / 9)), 0, -0.05 * (1 - out(f.f / 8)), 0.96 + 0.04 * out(f.f / 8));
    case 'air': return P('flung', 0, 0.12, Math.max(-0.75, Math.min(0.7, -f.vy * 0.1)));
    case 'down': return P('down', 0, 0, 0, 1 - 0.14 * Math.exp(-f.f / 3));
    case 'rise': return f.f < 15 ? P('propped', 0, 0, 0, 0.94 + 0.06 * out(f.f / 6)) : f.f < 31 ? P('rise', 0, 0, 0, 0.93 + 0.07 * out((f.f - 15) / 6)) : P('idle', 0, 0, 0, 0.92 + 0.08 * out((f.f - 31) / 5));
    case 'parried': return P('parried', -0.05, 0, -0.05 * out(f.f / 10), 1);
    case 'dizzy': return P('dizzy', Math.sin(t * 2.3) * 0.05, 0, Math.sin(t * 2.3) * 0.035, 1 + Math.sin(t * 4.6) * 0.008);
    case 'win': return P('win', 0, 0, 0, 0.94 + 0.06 * out(f.f / 9) + (breath - 1));
  }
}
