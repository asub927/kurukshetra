import type { Ev } from './sim/fight.ts';

export type PaceKind = 'parry' | 'clash' | 'ultimate' | 'counter' | 'ko';

export interface PaceCue {
  /** Slowest simulation time scale for this cue. */
  scale: number;
  /** Real seconds held at `scale`. */
  hold: number;
  /** Real seconds to ease back to 1 after the hold. */
  recover: number;
}

/**
 * Starting values preserve the old slow-motion strengths and hold times from the duel:
 * super 0.55 s at 0.22, heavy hit 0.30 s at 0.25, parry 0.20 s at 0.30, KO 1.10 s at 0.22.
 * Recovery is the new smooth tail. No balance or hit-stop value lives here.
 */
export const PACE: Record<PaceKind, PaceCue> = {
  parry: { scale: 0.3, hold: 0.2, recover: 0.25 },
  clash: { scale: 0.25, hold: 0.3, recover: 0.35 },
  ultimate: { scale: 0.22, hold: 0.55, recover: 0.45 },
  counter: { scale: 0.45, hold: 0.12, recover: 0.25 },
  ko: { scale: 0.22, hold: 1.1, recover: 0.65 },
};

export const PACE_KINDS = Object.keys(PACE) as PaceKind[];
const ease = (u: number): number => u * u * (3 - 2 * u);

/**
 * Pick one cue for the events emitted by a single fixed combat step.
 * Precedence: KO, parry, ultimate, clash, counter. Two hits in one step are a clash.
 */
export function cueForEvents(events: readonly Ev[]): PaceKind | null {
  let ko = false, parry = false, ultimate = false, clash = false, counter = false, hits = 0;
  for (const e of events) {
    if (e.t === 'ko') ko = true;
    else if (e.t === 'parry') parry = true;
    else if (e.t === 'super') ultimate = true;
    else if (e.t === 'hit') {
      hits++;
      if (e.dmg > 150) clash = true;
      if (e.counter) counter = true;
    }
  }
  if (ko) return 'ko';
  if (parry) return 'parry';
  if (ultimate) return 'ultimate';
  if (clash || hits > 1) return 'clash';
  if (counter) return 'counter';
  return null;
}

export interface PaceOptions {
  reduced?: boolean;
}

/** A pure real-time controller for presentation slow motion. It never changes combat state. */
export class Pace {
  scale = 1;
  kind: PaceKind | null = null;
  private holdLeft = 0;
  private recoverLeft = 0;
  private recoverTotal = 0;
  private from = 1;
  private readonly reduced: boolean;

  constructor(options: PaceOptions = {}) {
    this.reduced = !!options.reduced;
  }

  get active(): boolean {
    return this.holdLeft > 1e-12 || this.recoverLeft > 1e-12;
  }

  reset(): void {
    this.scale = 1;
    this.kind = null;
    this.holdLeft = 0;
    this.recoverLeft = 0;
    this.recoverTotal = 0;
    this.from = 1;
  }

  /** Ask for a cue. A weaker overlapping cue cannot shorten one already in progress. */
  request(kind: PaceKind): void {
    if (this.reduced) return;
    const cue = PACE[kind];
    const stronger = this.kind === null
      || cue.scale < this.scale - 1e-9
      || (Math.abs(cue.scale - this.scale) <= 1e-9 && cue.hold >= this.holdLeft)
      || kind === 'ko';
    if (!stronger) return;
    this.kind = kind;
    this.scale = cue.scale;
    this.from = cue.scale;
    this.holdLeft = cue.hold;
    this.recoverLeft = cue.recover;
    this.recoverTotal = cue.recover;
  }

  /** Advance by real seconds and return the current time scale. */
  update(dt: number): number {
    if (this.reduced) return 1;
    if (!(dt > 0)) return this.scale;
    let left = dt;

    if (this.holdLeft > 0) {
      const used = Math.min(left, this.holdLeft);
      this.holdLeft -= used;
      left -= used;
      if (this.kind) this.scale = PACE[this.kind].scale;
      if (this.holdLeft > 1e-12) return this.scale;
      this.holdLeft = 0;
      this.from = this.scale;
    }

    if (left > 0 && this.recoverLeft > 0) {
      const used = Math.min(left, this.recoverLeft);
      this.recoverLeft -= used;
      const u = 1 - this.recoverLeft / this.recoverTotal;
      this.scale = this.from + (1 - this.from) * ease(Math.min(1, Math.max(0, u)));
      if (this.recoverLeft <= 1e-12) {
        this.recoverLeft = 0;
        this.scale = 1;
        this.kind = null;
      }
    }
    return this.scale;
  }
}
