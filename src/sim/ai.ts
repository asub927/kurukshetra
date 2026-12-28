import { B, type Fight, type Fighter } from './fight.ts';
import { total } from './moves.ts';

export interface Level { react: number; guard: number; parry: number; punish: number; aggro: number; combo: number; forbid: number; /** chance to break a grab, and how fast it learns a repeated blow */ escape: number; learn: number }
export const LEVELS: Record<'novice' | 'warrior' | 'legend', Level> = {
  novice: { react: 26, guard: 0.3, parry: 0.02, punish: 0.25, aggro: 0.45, combo: 0.3, forbid: 0.03, escape: 0.15, learn: 0.02 },
  warrior: { react: 17, guard: 0.58, parry: 0.1, punish: 0.6, aggro: 0.68, combo: 0.65, forbid: 0.05, escape: 0.5, learn: 0.08 },
  legend: { react: 11, guard: 0.82, parry: 0.24, punish: 0.9, aggro: 0.85, combo: 0.9, forbid: 0.07, escape: 0.8, learn: 0.12 },
};

/** Plays through the same button mask as a person, with a human reaction delay. It never reads the player's input. */
export class Bot {
  private plan: number[] = []; private seed: number; private seen: Fighter['move'] = null; private seenAt = -99; private answered = true; private wait = 0; private last = ''; private streak = 0; private grip = false; private seenF = 0; private leap = false; private replied = false;
  readonly lv: Level; readonly me: number;
  constructor(me: number, lv: Level, seed = 7) { this.me = me; this.lv = lv; this.seed = seed; }
  private rnd(): number { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  private press(btn: number, dir = 0, hold = 3): void { this.plan.push(dir, ...Array<number>(hold).fill(dir | btn), 0); }
  private dash(dir: number): void { this.plan.push(0, dir, dir, 0, 0, dir, dir, 0); }
  private hold(mask: number, n: number): void { for (let i = 0; i < n; i++) this.plan.push(mask); }

  next(g: Fight): number {
    const me = g.p[this.me]!, op = g.p[1 - this.me]!, L = this.lv;
    if (g.phase === 'finish' && g.winner === this.me) { if (g.phaseF === 100) this.press(B.SPECIAL, B.D); return this.plan.shift() ?? 0; }
    if (g.phase !== 'fight') { this.plan.length = 0; return 0; }
    const F = me.face > 0 ? B.R : B.L, K = me.face > 0 ? B.L : B.R, gap = Math.abs(op.x - me.x);
    if (g.clinch) { // held: break free, once the grab has been visible long enough
      if (g.clinch.by === this.me) return 0; if (g.clinch.f === 0 || !this.grip && g.clinch.f < 3) { this.grip = true; this.answered = this.rnd() >= L.escape; }
      return !this.answered && g.clinch.f >= 7 && g.frame - this.seenAt >= L.react ? (g.clinch.f % 2 ? B.GUARD : B.GUARD | B.LIGHT) : B.GUARD;
    }
    this.grip = false;
    if (op.st === 'attack' && (op.move !== this.seen || op.f < this.seenF)) { const id = op.move!.id.replace(/\d$/, ''); // the three light blows count as one habit
      this.streak = id === this.last ? this.streak + 1 : 0; this.last = id; this.seen = op.move; this.seenAt = g.frame; this.answered = false; } else if (op.st !== 'attack') { this.seen = null; }
    this.seenF = op.st === 'attack' ? op.f : 0; const wary = Math.min(0.35, this.streak * L.learn);
    // Meet a leap with the rising strike.
    if (op.st !== 'jump') this.leap = false; else if (!this.leap && op.f >= L.react && op.vy < 1 && gap < 2.1) { this.leap = true; if (this.rnd() < L.guard * 0.7 && me.st !== 'attack') { this.plan.length = 0; this.press(B.LIGHT, B.D); } }
    // Defend once the attack has been visible for the reaction time.
    if (this.seen && !this.answered && g.frame - this.seenAt >= L.react * 0.55 && op.f < (op.move?.startup ?? 0) + 3 && gap < 2.6 && me.st !== 'attack') {
      if (this.seen.throws) { // guard is no use here: strike, leap or slip away
        this.answered = true; if (this.rnd() < L.guard) { const q = this.rnd(); this.plan.length = 0; if (q < 0.4) this.press(B.LIGHT); else if (q < 0.7) this.hold(K | B.U, 10); else this.dash(K); }
        return this.plan.shift() ?? 0;
      }
      this.answered = true; const r = this.rnd() - wary, low = this.seen.guard === 'crouch' && this.rnd() < L.guard ? B.D : 0, left = (op.move?.startup ?? 0) - op.f;
      if (r < L.parry && left > 1) { this.plan.length = 0; this.hold(low, Math.max(0, left - 5)); this.hold(B.GUARD | low, 9); } else if (r < L.guard) { this.plan.length = 0; this.hold(B.GUARD | low, 20 + Math.round(this.rnd() * 10)); }
    }
    // Follow a clean hit with a combo.
    if (me.st === 'attack' && me.touched && op.st !== 'block' && !this.plan.length && this.rnd() < L.combo * 0.35) {
      const id = me.move!.id; if (id === 'light1' || id === 'light2') this.press(B.LIGHT); else if (me.meter >= 100) this.press(B.SPECIAL, B.D); else if (me.meter >= 33 && (id === 'launch' || id === 'heavy')) this.press(B.SPECIAL); else if (id === 'crouch') this.press(B.HEAVY, K);
    }
    // A blocked blow leaves the attacker slow: answer with the quickest one.
    if (me.st === 'block' && op.st === 'attack' && op.touched && op.f > op.move!.startup + op.move!.active + 2 && gap < 1.75 && !this.replied) { this.replied = true; if (this.rnd() < L.punish + wary) { this.plan.length = 0; for (let i = me.stun - me.f - 1; i > 0; i--) this.plan.push(B.GUARD); this.press(B.LIGHT); } }
    if (me.st !== 'block') this.replied = false;
    if (this.plan.length) return this.plan.shift()!;
    if (me.st !== 'stand' && me.st !== 'walk' && me.st !== 'dash' && me.st !== 'crouch') return 0;
    if (this.wait > 0) { this.wait--; return gap > 2.6 ? F : 0; }
    // Punish a missed swing.
    if (op.st === 'attack' && op.move && op.f > op.move.startup + op.move.active && total(op.move) - op.f > 12 && gap < 2.1 && this.rnd() < L.punish * 0.4) { this.press(B.HEAVY, this.rnd() < 0.5 ? K : 0); return this.plan.shift()!; }
    if ((op.st === 'parried') && gap < 2.4) { if (gap > 1.5) return F; this.press(me.meter >= 100 ? B.SPECIAL : B.HEAVY, me.meter >= 100 ? B.D : K); return this.plan.shift()!; }
    if (op.st === 'down' || op.st === 'rise') { if (gap < 1.7) return K; return gap > 2.3 ? F : 0; }
    // Someone who keeps throwing the same quick blow is waited for behind a guard, then answered.
    if (this.last === 'light' && this.streak > 2 && gap < 1.9 && this.rnd() < wary) { this.hold(B.GUARD, 16 + Math.round(this.rnd() * 10)); return this.plan.shift()!; }
    const r = this.rnd();
    if (gap > 2.9) { if (r < 0.02 * L.aggro && me.meter >= 33) this.press(B.SPECIAL); else if (r < 0.14) { this.hold(F | B.U, 13); this.hold(0, 9); this.press(B.HEAVY); } else if (r < 0.14 + 0.3 * L.aggro) this.dash(F); else this.hold(r < 0.86 ? F : 0, 10 + Math.round(this.rnd() * 12)); }
    else if (gap > 1.75) {
      if (r < 0.07) { this.hold(F | B.U, 13); this.hold(F, 7); this.press(B.HEAVY); } else if (r < 0.36 * L.aggro) this.press(B.HEAVY, this.rnd() < 0.45 ? F : 0); else if (r < 0.7) this.hold(F, 6 + Math.round(this.rnd() * 8)); else if (r < 0.85) this.hold(K, 8 + Math.round(this.rnd() * 12)); else if (r < 0.9 && me.meter >= 33) this.press(B.SPECIAL); else this.wait = 8 + Math.round(this.rnd() * 14);
    } else {
      const guarding = op.st === 'block' || !!(op.st === 'stand' && op.guardAge < 90 && op.guardAge > 14);
      if (r > L.aggro) { const q = this.rnd(); if (q < 0.22) this.dash(K); else if (q < 0.5) this.hold(K, 10 + Math.round(this.rnd() * 14)); else this.hold(B.GUARD, 14 + Math.round(this.rnd() * 16)); }
      else { const s = this.rnd();
        if (guarding && s < 0.45) this.plan.push(B.GUARD, B.GUARD | B.LIGHT, B.GUARD | B.LIGHT, 0);
        else if (s < L.forbid + (me.hp < 300 ? 0.07 : 0) && me.honour > 0) this.press(B.HEAVY, B.D);
        else if (me.meter >= 100 && s < 0.5) this.press(B.SPECIAL, B.D);
        else if (s < 0.58) this.press(B.LIGHT); else if (s < 0.7) this.press(B.LIGHT, B.D); else if (s < 0.8) this.press(B.KICK); else if (s < 0.89) this.press(B.HEAVY, K); else if (s < 0.95) this.press(B.HEAVY); else this.plan.push(B.GUARD, B.GUARD | B.LIGHT, B.GUARD | B.LIGHT, 0); }
      this.wait = Math.round((1 - L.aggro) * 26 * this.rnd());
    }
    return this.plan.shift() ?? 0;
  }
}
