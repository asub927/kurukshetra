import { DT } from './sim/fight.ts';
import type { Pace } from './pace.ts';

/** Real seconds per director tick. Two ticks make one 60 Hz combat step at normal speed. */
export const TICK = 1 / 120;
/** Most real time one renderer frame may hand to the director. */
export const MAX_CATCHUP_TICKS = 6;
/** Hard ceiling on combat steps in one renderer frame. */
export const MAX_FRAME_STEPS = 4;
const EPS = 1e-12;

export interface ClockFrame {
  ticks: number;
  steps: number;
  scale: number;
  simTime: number;
  remainder: number;
}

/**
 * A fixed-step director clock independent of the renderer.
 *
 * Real time is consumed in 120 Hz ticks, so pace recovery and simulation catch-up are the same
 * at 30, 60, and 120 Hz rendering. Each tick asks the pace controller for a scale, adds that
 * scaled time to the 60 Hz combat accumulator, and runs fixed steps while one is due.
 */
export class GameClock {
  private realAcc = 0;
  private simAcc = 0;
  private lastScale = 1;
  simTime = 0;

  get scale(): number {
    return this.lastScale;
  }

  /** Fraction of the next fixed combat step already accumulated, for render interpolation. */
  get remainder(): number {
    return Math.min(1, Math.max(0, this.simAcc / DT));
  }

  reset(): void {
    this.realAcc = 0;
    this.simAcc = 0;
    this.lastScale = 1;
    this.simTime = 0;
  }

  /**
   * Advance by real seconds. `step` returns false when combat stops (pause, menu, or end);
   * leftover work is then dropped instead of replayed on resume.
   */
  advance(dt: number, pace: Pace, step: () => boolean | void): ClockFrame {
    if (!(dt > 0)) return this.snapshot(0, 0);
    const maxReal = MAX_CATCHUP_TICKS * TICK;
    this.realAcc = Math.min(maxReal, this.realAcc + dt);

    let ticks = 0, steps = 0, scale = this.lastScale, stopped = false;
    while (this.realAcc + EPS >= TICK && ticks < MAX_CATCHUP_TICKS) {
      this.realAcc = Math.max(0, this.realAcc - TICK);
      ticks++;
      scale = this.lastScale = pace.update(TICK);
      this.simAcc = Math.min(DT * MAX_FRAME_STEPS, this.simAcc + TICK * scale);

      while (this.simAcc + EPS >= DT && steps < MAX_FRAME_STEPS) {
        this.simAcc = Math.max(0, this.simAcc - DT);
        steps++;
        this.simTime += DT;
        if (step() === false) {
          stopped = true;
          break;
        }
      }
      if (stopped) break;
    }

    if (stopped) {
      this.realAcc = 0;
      this.simAcc = 0;
    }
    if (this.realAcc < EPS) this.realAcc = 0;
    if (this.simAcc < EPS) this.simAcc = 0;
    return this.snapshot(ticks, steps, scale);
  }

  private snapshot(ticks: number, steps: number, scale = this.lastScale): ClockFrame {
    return { ticks, steps, scale, simTime: this.simTime, remainder: this.remainder };
  }
}
