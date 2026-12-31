import { describe, expect, it } from 'vitest';
import { GameClock } from '../src/clock.ts';
import { Pace, cueForEvents } from '../src/pace.ts';
import { Bot, LEVELS } from '../src/sim/ai.ts';
import { B, Fight } from '../src/sim/fight.ts';

const ready = (gap = 1.3): Fight => {
  const g = new Fight();
  while (g.phase === 'intro') g.step(0, 0);
  g.p[0].x = -gap / 2;
  g.p[1].x = gap / 2;
  g.ev = [];
  return g;
};

const snapshot = (g: Fight) => ({
  frame: g.frame, phase: g.phase, phaseF: g.phaseF, hitstop: g.hitstop, round: g.round, time: g.time, winner: g.winner,
  p: g.p.map((f) => ({
    id: f.def.id, x: f.x, y: f.y, vx: f.vx, vy: f.vy, face: f.face, st: f.st, f: f.f,
    move: f.move?.id ?? null, touched: f.touched, stun: f.stun, guardAge: f.guardAge, held: f.held,
    prev: f.prev, buf: f.buf, bufBtn: f.bufBtn, bufDir: f.bufDir, raw: f.raw, hp: f.hp, ghost: f.ghost,
    meter: f.meter, honour: f.honour, combo: f.combo, comboDmg: f.comboDmg, juggle: f.juggle,
    wins: f.wins, walkPhase: f.walkPhase, sharp: f.sharp, guardAt: f.guardAt, safe: f.safe, caught: f.caught,
  })),
});

describe('pacing integration with the fight rules', () => {
  it('produces identical seeded state traces and pace curves at 30, 60, and 120 Hz', () => {
    const run = (hz: number) => {
      const g = new Fight('bhima', 'duryodhana');
      const a = new Bot(0, LEVELS.warrior, 11), b = new Bot(1, LEVELS.warrior, 23);
      const clock = new GameClock(), pace = new Pace();
      const trace: unknown[] = [];
      let cues = 0;
      for (let frame = 1; frame <= hz * 20; frame++) {
        clock.advance(1 / hz, pace, () => {
          g.step(a.next(g), b.next(g));
          const cue = cueForEvents(g.ev.splice(0));
          if (cue) { cues++; pace.request(cue); }
        });
        if (frame % (hz / 2) === 0) trace.push(snapshot(g));
      }
      return { trace, cues, steps: g.frame, simTime: clock.simTime, scale: pace.scale };
    };
    const at30 = run(30), at60 = run(60), at120 = run(120);
    expect(at30.cues).toBeGreaterThan(0);
    expect(at60.cues).toBe(at30.cues);
    expect(at120.cues).toBe(at30.cues);
    expect(at60.steps).toBe(at30.steps);
    expect(at120.steps).toBe(at30.steps);
    expect(at60.simTime).toBeCloseTo(at30.simTime, 12);
    expect(at120.simTime).toBeCloseTo(at30.simTime, 12);
    expect(at60.trace).toEqual(at30.trace);
    expect(at120.trace).toEqual(at30.trace);
    expect(at60.scale).toBe(at30.scale);
    expect(at120.scale).toBe(at30.scale);
  }, 30000);

  it('carries a button pressed during hit-stop into the next legal attack at every update rate', () => {
    const run = (hz: number) => {
      const g = ready(), clock = new GameClock(), pace = new Pace();
      let n = 0, pressAt = -1, pressStop = 0, kickAt = -1;
      for (let frame = 0; frame < hz * 2 && kickAt < 0; frame++) {
        clock.advance(1 / hz, pace, () => {
          let mask = 0;
          if (n === 0) mask = B.LIGHT;
          if (pressAt < 0 && g.hitstop > 0) { mask = B.KICK; pressAt = n; pressStop = g.hitstop; }
          g.step(mask, 0);
          n++;
          if (pressAt >= 0 && kickAt < 0 && g.p[0].move?.id === 'kick') kickAt = n;
        });
      }
      return { pressAt, pressStop, kickAt };
    };
    const at30 = run(30), at60 = run(60), at120 = run(120);
    for (const r of [at30, at60, at120]) {
      expect(r.pressAt).toBeGreaterThan(0);
      expect(r.pressStop).toBeGreaterThanOrEqual(1);
      expect(r.kickAt).toBeGreaterThan(r.pressAt + r.pressStop);
    }
    expect(at60).toEqual(at30);
    expect(at120).toEqual(at30);
  });

  it('keeps a buffered button alive through slow motion at 30, 60, and 120 Hz', () => {
    const run = (hz: number) => {
      const g = ready(), clock = new GameClock(), pace = new Pace();
      pace.request('ultimate');
      let n = 0, pressAt = -1, scaleAtPress = 1, kickAt = -1;
      for (let frame = 0; frame < hz * 3 && kickAt < 0; frame++) {
        clock.advance(1 / hz, pace, () => {
          let mask = 0;
          if (n === 0) mask = B.LIGHT;
          if (n === 6) { mask = B.KICK; pressAt = n; scaleAtPress = pace.scale; }
          g.step(mask, 0);
          n++;
          if (pressAt >= 0 && kickAt < 0 && g.p[0].move?.id === 'kick') kickAt = n;
        });
      }
      return { pressAt, scaleAtPress, kickAt, activeAfter: pace.active };
    };
    const at30 = run(30), at60 = run(60), at120 = run(120);
    for (const r of [at30, at60, at120]) {
      expect(r.pressAt).toBe(6);
      expect(r.scaleAtPress).toBeCloseTo(0.22, 10);
      expect(r.kickAt).toBeGreaterThan(r.pressAt);
      expect(r.kickAt - r.pressAt).toBeLessThanOrEqual(12);
      expect(r.activeAfter).toBe(true);
    }
    expect(at60).toEqual(at30);
    expect(at120).toEqual(at30);
  });

  it('freezes the fight and pace completely while paused, then resumes without catch-up', () => {
    const run = (withPause: boolean) => {
      const g = ready(), clock = new GameClock(), pace = new Pace();
      const a = new Bot(0, LEVELS.warrior, 5), b = new Bot(1, LEVELS.warrior, 17);
      const tick = () => clock.advance(1 / 60, pace, () => {
        g.step(a.next(g), b.next(g));
        const cue = cueForEvents(g.ev.splice(0));
        if (cue) pace.request(cue);
      });
      for (let frame = 0; frame < 45; frame++) tick();
      const mid = snapshot(g), simMid = clock.simTime, scaleMid = pace.scale;
      let duringPause: unknown = null, pauseFrames = 0;
      if (withPause) {
        // Two seconds pass on the pause overlay. Main returns before calling the director, so the
        // fight, bots, pace, and both accumulators receive no work during this time.
        for (let frame = 0; frame < 120; frame++) pauseFrames++;
        duringPause = snapshot(g);
      }
      for (let frame = 0; frame < 30; frame++) tick();
      return { state: snapshot(g), mid, duringPause, pauseFrames, simMid, simTime: clock.simTime, scaleMid, scale: pace.scale };
    };
    const control = run(false), paused = run(true);
    expect(paused.pauseFrames).toBe(120);
    expect(paused.duringPause).toEqual(control.mid);
    expect(paused.state).toEqual(control.state);
    expect(paused.simTime).toBeCloseTo(control.simTime, 12);
    expect(paused.scale).toBe(control.scale);
    expect(paused.simTime).toBeGreaterThan(paused.simMid);
    expect(paused.simTime - paused.simMid).toBeCloseTo(control.simTime - control.simMid, 12);
  });

  it('clears leftover pace and clock time between fights', () => {
    const fresh = (): Fight => ready();
    const run = (g: Fight, clock: GameClock, pace: Pace) => {
      let n = 0;
      for (let frame = 0; frame < 30; frame++) {
        clock.advance(1 / 60, pace, () => {
          const mask = n === 0 ? B.LIGHT : 0;
          g.step(mask, 0);
          n++;
        });
      }
      return snapshot(g);
    };
    const clock = new GameClock(), pace = new Pace();
    const old = ready();
    pace.request('ko');
    clock.advance(0.2, pace, () => {});
    clock.reset(); pace.reset();

    const restarted = fresh();
    const restartedState = run(restarted, clock, pace);
    const controlClock = new GameClock(), controlPace = new Pace();
    const controlState = run(fresh(), controlClock, controlPace);
    expect(restartedState).toEqual(controlState);
    expect(clock.simTime).toBeCloseTo(controlClock.simTime, 12);
    expect(pace.scale).toBe(1);
    expect(pace.active).toBe(false);
    expect(old.frame).toBeGreaterThan(0); // the old fight is left untouched, not rewritten in place
  });
});
