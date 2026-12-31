import { describe, expect, it } from 'vitest';
import { PACE, PACE_KINDS, Pace, cueForEvents } from '../src/pace.ts';
import type { Ev } from '../src/sim/fight.ts';
import { FIGHTERS } from '../src/sim/moves.ts';

describe('time-scale controller', () => {
  it('covers every cue and keeps the existing hold durations and slow factors', () => {
    expect(PACE_KINDS).toEqual(['parry', 'clash', 'ultimate', 'counter', 'ko']);
    expect(PACE).toEqual({
      parry: { scale: 0.3, hold: 0.2, recover: 0.25 },
      clash: { scale: 0.25, hold: 0.3, recover: 0.35 },
      ultimate: { scale: 0.22, hold: 0.55, recover: 0.45 },
      counter: { scale: 0.45, hold: 0.12, recover: 0.25 },
      ko: { scale: 0.22, hold: 1.1, recover: 0.65 },
    });

    for (const kind of PACE_KINDS) {
      const cue = PACE[kind];
      expect(cue.scale).toBeGreaterThan(0);
      expect(cue.scale).toBeLessThan(1);
      expect(cue.hold).toBeGreaterThan(0);
      expect(cue.recover).toBeGreaterThan(0);
    }
    expect(PACE.parry.recover).toBeLessThanOrEqual(0.5);
    expect(PACE.clash.recover).toBeLessThanOrEqual(0.5);
    expect(PACE.ultimate.recover).toBeLessThanOrEqual(0.5);
    expect(PACE.counter.recover).toBeLessThanOrEqual(0.5);
    expect(PACE.ko.recover).toBeLessThanOrEqual(1.2);
  });

  it('holds the slow factor, then eases back to normal over exactly the recovery window', () => {
    const pace = new Pace();
    expect(pace.scale).toBe(1);
    expect(pace.active).toBe(false);

    pace.request('ultimate');
    expect(pace.scale).toBe(0.22);
    expect(pace.kind).toBe('ultimate');
    expect(pace.active).toBe(true);

    pace.update(0.3);
    expect(pace.scale).toBe(0.22);
    pace.update(0.25);
    expect(pace.scale).toBe(0.22);
    expect(pace.active).toBe(true);

    pace.update(0.225);
    expect(pace.scale).toBeCloseTo(0.61, 10);
    expect(pace.active).toBe(true);

    pace.update(0.225);
    expect(pace.scale).toBe(1);
    expect(pace.active).toBe(false);
    expect(pace.kind).toBeNull();
  });

  it('reaches the same scale at 30, 60, and 120 Hz', () => {
    for (const kind of PACE_KINDS) {
      const samples = ([30, 60, 120] as const).map((hz) => {
        const pace = new Pace();
        pace.request(kind);
        const values: number[] = [];
        for (let frame = 1; frame <= hz * 2; frame++) {
          pace.update(1 / hz);
          if (frame % (hz / 30) === 0) values.push(pace.scale);
        }
        return values;
      });
      const [at30, at60, at120] = samples;
      for (let i = 0; i < at30!.length; i++) {
        expect(at60![i], `${kind} 60 Hz frame ${i}`).toBeCloseTo(at30![i]!, 10);
        expect(at120![i], `${kind} 120 Hz frame ${i}`).toBeCloseTo(at30![i]!, 10);
      }
    }
  });

  it('settles within 0.5 s after the largest non-KO hold and 1.2 s after KO', () => {
    for (const kind of PACE_KINDS) {
      const pace = new Pace();
      const cue = PACE[kind];
      pace.request(kind);
      const step = 1 / 120;
      let elapsed = 0;
      while (elapsed + step <= cue.hold) { pace.update(step); elapsed += step; }
      if (elapsed < cue.hold) pace.update(cue.hold - elapsed);
      elapsed = cue.hold;
      expect(pace.scale, `${kind} still holding`).toBeCloseTo(cue.scale, 10);
      while (pace.active && elapsed < 5) { pace.update(step); elapsed += step; }
      const recovery = elapsed - cue.hold;
      expect(recovery).toBeLessThanOrEqual((kind === 'ko' ? 1.2 : 0.5) + step);
      expect(pace.scale).toBe(1);
    }
  });

  it('keeps a stronger cue from being shortened by a weaker one, and lets KO take over', () => {
    const pace = new Pace();
    pace.request('ultimate');
    pace.update(0.1);
    pace.request('parry');
    expect(pace.kind).toBe('ultimate');
    expect(pace.scale).toBe(0.22);

    pace.request('ko');
    expect(pace.kind).toBe('ko');
    pace.update(1);
    expect(pace.scale).toBe(0.22);
    expect(pace.active).toBe(true);
  });

  it('maps step events to cues with KO, parry, ultimate, clash, counter precedence', () => {
    const move = FIGHTERS.bhima.moves['light1']!;
    const hit = (who: number, dmg: number, counter = false): Ev => ({ t: 'hit', who, x: 0, y: 0, dmg, move, combo: 1, counter });
    const superEv: Ev = { t: 'super', who: 0, move };
    const parry: Ev = { t: 'parry', who: 1, x: 0, y: 0, move };
    const ko: Ev = { t: 'ko', who: 1 };
    const block: Ev = { t: 'block', who: 1, x: 0, y: 0, move };
    const swing: Ev = { t: 'swing', who: 0, move };

    expect(cueForEvents([])).toBeNull();
    expect(cueForEvents([swing, block])).toBeNull();
    expect(cueForEvents([hit(1, 50)])).toBeNull();
    expect(cueForEvents([hit(1, 50, true)])).toBe('counter');
    expect(cueForEvents([hit(1, 150)])).toBeNull();
    expect(cueForEvents([hit(1, 151)])).toBe('clash');
    expect(cueForEvents([hit(0, 40), hit(1, 50)])).toBe('clash');
    expect(cueForEvents([superEv])).toBe('ultimate');
    expect(cueForEvents([parry])).toBe('parry');
    expect(cueForEvents([ko])).toBe('ko');

    expect(cueForEvents([hit(1, 50, true), hit(1, 170)])).toBe('clash');
    expect(cueForEvents([hit(1, 170), superEv])).toBe('ultimate');
    expect(cueForEvents([superEv, parry])).toBe('parry');
    expect(cueForEvents([parry, ko])).toBe('ko');
  });

  it('does nothing when reduced motion is requested, and returns to normal on reset', () => {
    const reduced = new Pace({ reduced: true });
    reduced.request('ko');
    expect(reduced.scale).toBe(1);
    expect(reduced.active).toBe(false);
    reduced.update(0.5);
    expect(reduced.scale).toBe(1);

    const pace = new Pace();
    pace.request('ko');
    pace.update(0.2);
    pace.reset();
    expect(pace.scale).toBe(1);
    expect(pace.active).toBe(false);
    expect(pace.kind).toBeNull();
    pace.update(0.2);
    expect(pace.scale).toBe(1);
  });
});
