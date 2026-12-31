import { describe, expect, it } from 'vitest';
import { ImpactReaction } from '../src/render/reaction.ts';

const neutral = (r: ImpactReaction) => {
  const p = r.pose();
  return Math.max(Math.abs(p.dx), Math.abs(p.dy), Math.abs(p.rot), Math.abs(p.sx - 1), Math.abs(p.sy - 1));
};

describe('damped impact reaction', () => {
  it('reacts immediately with all four body regions before any time advances', () => {
    const r = new ImpactReaction();
    expect(neutral(r)).toBe(0);
    r.impact(1, 1, -1);
    const d = r.deflection;
    for (const part of ['head', 'chest', 'arm', 'weapon'] as const) {
      expect(Math.abs(d[part]), `${part} reacts at t=0`).toBeGreaterThan(0.5);
    }
    const p = r.pose();
    expect(p.dx).toBeLessThan(0);
    expect(p.rot).toBeLessThan(0);
    expect(p.sy).toBeLessThan(1);
    expect(neutral(r)).toBeGreaterThan(0.01);
  });

  it('holds the exact same pose through a frozen frame and ignores non-positive time', () => {
    const r = new ImpactReaction();
    r.impact(1, 1, -1);
    const before = r.pose();
    const values = { ...r.deflection };
    r.update(0);
    r.update(-1);
    expect(r.pose()).toEqual(before);
    expect(r.deflection).toEqual(values);
  });

  it('scales with force and mirrors with local direction', () => {
    const light = new ImpactReaction(), heavy = new ImpactReaction(), back = new ImpactReaction();
    light.impact(1, 0.4, -1);
    heavy.impact(1, 1.4, -1);
    back.impact(1, 1, 1);
    expect(Math.abs(heavy.pose().dx)).toBeGreaterThan(Math.abs(light.pose().dx) * 2);
    expect(back.pose().dx).toBeGreaterThan(0);
    expect(back.pose().rot).toBeGreaterThan(0);
    expect(back.pose().dx).toBeCloseTo(-heavy.pose().dx / 1.4, 10);

    const none = new ImpactReaction();
    none.impact(1, 0, -1);
    expect(neutral(none)).toBe(0);
  });

  it('gives each body part its own damped response and settles inside 0.8 seconds', () => {
    const r = new ImpactReaction();
    r.impact(1, 1.2, -1);
    r.update(0.05);
    const d = r.deflection;
    const values = [Math.abs(d.head), Math.abs(d.chest), Math.abs(d.arm), Math.abs(d.weapon)];
    expect(new Set(values.map((v) => v.toFixed(5))).size).toBe(4);
    expect(Math.max(...values)).toBeLessThan(1.2 + 1e-9);

    const settle = new ImpactReaction();
    settle.impact(1, 1.2, -1);
    let t = 0;
    const step = 1 / 120;
    while (t < 2 && Object.values(settle.deflection).some((v) => Math.abs(v) > 0.005)) {
      settle.update(step);
      t += step;
    }
    expect(t).toBeLessThanOrEqual(0.8);
    expect(neutral(settle)).toBeLessThan(0.01);
  });

  it('produces the same deflection at 30, 60, and 120 Hz', () => {
    const at = ([30, 60, 120] as const).map((hz) => {
      const r = new ImpactReaction();
      r.impact(1, 1, -1);
      const sample: number[] = [];
      for (let frame = 1; frame <= hz; frame++) {
        r.update(1 / hz);
        if (frame % (hz / 15) === 0) sample.push(r.deflection.weapon, r.deflection.head);
      }
      return sample;
    });
    const [a, b, c] = at;
    for (let i = 0; i < a!.length; i++) {
      expect(b![i], `60 Hz sample ${i}`).toBeCloseTo(a![i]!, 9);
      expect(c![i], `120 Hz sample ${i}`).toBeCloseTo(a![i]!, 9);
    }
  });

  it('can stack a second hit and clears everything on reset', () => {
    const r = new ImpactReaction();
    r.impact(1, 0.5, 1);
    const one = r.deflection.head;
    r.impact(1, 0.5, 1);
    expect(Math.abs(r.deflection.head)).toBeGreaterThan(Math.abs(one));
    r.reset();
    expect(r.deflection).toEqual({ head: 0, chest: 0, arm: 0, weapon: 0 });
    expect(r.pose()).toEqual({ dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 });
  });
});
