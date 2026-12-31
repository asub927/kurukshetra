import { describe, expect, it } from 'vitest';
import type { Art } from '../src/render/art.ts';
import { FighterView } from '../src/render/fighter.ts';
import { Fight } from '../src/sim/fight.ts';

const art = {} as Art;

function setup() {
  const g = new Fight();
  while (g.phase === 'intro') g.step(0, 0);
  const f = g.p[0];
  const view = new FighterView(art, 'bhima');
  view.mark(f);
  return { g, f, view };
}

describe('fighter view reaction clock', () => {
  it('shows a reaction on the first frozen frame before any pose time passes', () => {
    const hit = setup(), control = setup();
    hit.view.impact(1, 1, -1);
    hit.view.update(hit.f, 0, 0, 0, 1, hit.g.phase, hit.g.phaseF, true);
    control.view.update(control.f, 0, 0, 0, 1, control.g.phase, control.g.phaseF, true);
    const a = hit.view.currentPose!, b = control.view.currentPose!;
    expect(a).not.toBeNull();
    expect(a.dx).toBeLessThan(b.dx - 0.01);
    expect(a.rot).toBeLessThan(b.rot);
    expect(a.sy).toBeLessThan(b.sy);
  });

  it('holds the combat pose while frozen even if cosmetic time and phase counters move', () => {
    const { g, f, view } = setup();
    view.impact(1, 1, -1);
    view.flash = 1;
    view.update(f, 1 / 60, 0, 2, 1, g.phase, g.phaseF, true);
    const first = { ...view.currentPose! }, flash = view.flash;
    view.update(f, 0.2, 0, 2, 1, g.phase, g.phaseF + 3, true);
    expect(view.currentPose).toEqual(first);
    expect(view.flash).toBeLessThan(flash);
  });

  it('settles the reaction only when the caller advances combat-pose time', () => {
    const { g, f, view } = setup();
    view.impact(1, 1, -1);
    view.update(f, 0, 0, 0, 1, g.phase, g.phaseF, true);
    const before = { ...view.currentPose! };
    view.advanceReaction(0.05);
    view.update(f, 0, 0, 0, 1, g.phase, g.phaseF, true);
    const after = { ...view.currentPose! };
    expect(Math.abs(before.dx - after.dx)).toBeGreaterThan(0.001);
    view.advanceReaction(1);
    view.update(f, 0, 0, 0, 1, g.phase, g.phaseF, true);
    const settled = { ...view.currentPose! };
    expect(Math.abs(settled.dx - before.dx)).toBeGreaterThan(0.01);
  });

  it('clears a reaction when the fighter view is reset for a new round', () => {
    const { g, f, view } = setup();
    view.impact(1, 1, -1);
    view.reset();
    view.mark(f);
    view.update(f, 0, 0, 0, 1, g.phase, g.phaseF, false);
    const withReaction = setup();
    withReaction.view.impact(1, 1, -1);
    withReaction.view.update(withReaction.f, 0, 0, 0, 1, withReaction.g.phase, withReaction.g.phaseF, false);
    expect(view.currentPose!.dx).toBeGreaterThan(withReaction.view.currentPose!.dx + 0.01);
  });
});
