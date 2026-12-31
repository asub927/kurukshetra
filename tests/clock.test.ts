import { describe, expect, it } from 'vitest';
import { GameClock, MAX_CATCHUP_TICKS, MAX_FRAME_STEPS, TICK } from '../src/clock.ts';
import { Pace, type PaceKind } from '../src/pace.ts';
import { DT } from '../src/sim/fight.ts';

describe('fixed-step director clock', () => {
  it('runs the same 120 Hz director ticks and 60 Hz simulation steps at 30, 60, and 120 Hz for one real second', () => {
    for (const hz of [30, 60, 120]) {
      const clock = new GameClock(), pace = new Pace();
      let ticks = 0, steps = 0;
      for (let frame = 0; frame < hz; frame++) {
        const out = clock.advance(1 / hz, pace, () => {});
        ticks += out.ticks;
        steps += out.steps;
        expect(out.ticks).toBeLessThanOrEqual(4);
      }
      expect(ticks, `${hz} Hz ticks`).toBe(120);
      expect(steps, `${hz} Hz steps`).toBe(60);
      expect(clock.simTime, `${hz} Hz simulation time`).toBeCloseTo(1, 10);
      expect(clock.remainder, `${hz} Hz remainder`).toBeLessThan(1e-10);
    }
  });

  it('scales the fixed-step accumulator smoothly and matches simulated time across update rates', () => {
    const results = ([30, 60, 120] as const).map((hz) => {
      const clock = new GameClock(), pace = new Pace();
      pace.request('ultimate');
      let steps = 0, ticks = 0;
      const scales: number[] = [];
      for (let frame = 0; frame < hz * 2; frame++) {
        const out = clock.advance(1 / hz, pace, () => { steps++; });
        ticks += out.ticks;
        if ((frame + 1) % (hz / 30) === 0) scales.push(out.scale);
      }
      return { hz, steps, ticks, time: clock.simTime, scales, left: clock.remainder };
    });
    for (const r of results.slice(1)) {
      const base = results[0]!;
      expect(r.ticks, `${r.hz} Hz ticks`).toBe(base.ticks);
      expect(r.steps, `${r.hz} Hz steps`).toBe(base.steps);
      expect(r.time, `${r.hz} Hz simulated seconds`).toBeCloseTo(base.time, 12);
      expect(r.left, `${r.hz} Hz remainder`).toBeCloseTo(base.left, 10);
      r.scales.forEach((s, i) => expect(s, `${r.hz} Hz scale ${i}`).toBeCloseTo(base.scales[i]!, 10));
    }
    expect(results[0]!.steps).toBeGreaterThan(10);
    expect(results[0]!.steps).toBeLessThan(120);
  });

  it('caps catch-up work after a long stall and drops the excess instead of building a spiral', () => {
    const clock = new GameClock(), pace = new Pace();
    let steps = 0;
    const out = clock.advance(10, pace, () => { steps++; });
    expect(out.ticks).toBe(MAX_CATCHUP_TICKS);
    expect(out.steps).toBe(steps);
    expect(steps).toBeGreaterThan(0);
    expect(steps).toBeLessThanOrEqual(MAX_FRAME_STEPS);
    expect(clock.remainder).toBeLessThanOrEqual(1);

    const next = clock.advance(TICK, pace, () => { steps++; });
    expect(next.ticks).toBe(1);
    expect(next.steps).toBeLessThanOrEqual(1);
  });

  it('can stop mid-finish callback, clears leftover work, and resets cleanly', () => {
    const clock = new GameClock(), pace = new Pace();
    let calls = 0;
    const out = clock.advance(1 / 60, pace, () => {
      calls++;
      return false;
    });
    expect(calls).toBe(1);
    expect(out.steps).toBe(1);
    expect(clock.remainder).toBe(0);

    const quiet = clock.advance(TICK, pace, () => { calls++; });
    expect(quiet.steps).toBe(0);
    expect(calls).toBe(1);

    clock.advance(1 / 60, pace, () => { calls++; });
    clock.reset();
    expect(clock.remainder).toBe(0);
    expect(clock.simTime).toBe(0);
  });

  it('keeps the scale at one and emits no hidden skips when reduced motion is on', () => {
    const clock = new GameClock(), pace = new Pace({ reduced: true });
    const cues: PaceKind[] = ['parry', 'clash', 'ultimate', 'counter', 'ko'];
    let steps = 0;
    for (let frame = 0; frame < 60; frame++) {
      if (frame % 12 === 0) pace.request(cues[(frame / 12) % cues.length]!);
      clock.advance(1 / 60, pace, () => { steps++; });
    }
    expect(steps).toBe(60);
    expect(clock.simTime).toBeCloseTo(1, 10);
    expect(clock.scale).toBe(1);
  });

  it('does not leak a carry between runs after reset', () => {
    const clock = new GameClock(), pace = new Pace();
    clock.advance(TICK / 2, pace, () => {});
    expect(clock.remainder).toBe(0);
    const first = clock.advance(TICK / 2, pace, () => {});
    expect(first.ticks).toBe(1);
    clock.reset();
    const after = clock.advance(TICK / 2, pace, () => {});
    expect(after.ticks).toBe(0);
    const rest = clock.advance(TICK / 2, pace, () => {});
    expect(rest.ticks).toBe(1);
    expect(DT).toBeCloseTo(TICK * 2, 12);
  });
});
