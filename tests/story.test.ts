import { describe, expect, it } from 'vitest';
import atlas from '../public/art/atlas.json';
import {
  HEADS, HEAD_IDS, NEW_IDS, NEW_PLATES, PLATE_IDS, REUSED, REUSED_IDS,
  STORY_SHOTS, STORY_SHOT_BY_PLACE, TIMING,
} from '../src/render/cast.ts';

describe('story cast registry', () => {
  it('keeps the fight drawing model sheet intact: 19 reused plates', () => {
    expect(REUSED).toHaveLength(19);
    expect(REUSED_IDS.size).toBe(19);
    for (const id of REUSED) expect(atlas).toHaveProperty(id);
  });

  it('adds 14 derived plates and 4 expression heads without id collisions', () => {
    expect(NEW_PLATES).toHaveLength(14);
    expect(NEW_IDS.size).toBe(14);
    expect(HEADS).toHaveLength(4);
    expect(HEAD_IDS.size).toBe(4);
    expect(PLATE_IDS.size).toBe(33);
    for (const id of NEW_IDS) {
      expect(REUSED_IDS.has(id)).toBe(false);
      expect(HEAD_IDS.has(id)).toBe(false);
    }
    for (const id of HEAD_IDS) expect(REUSED_IDS.has(id)).toBe(false);
  });

  it('traces every new plate back to an existing fight drawing', () => {
    for (const plate of NEW_PLATES) {
      expect(plate.source).toBeTruthy();
      expect(atlas).toHaveProperty(plate.source!);
      expect(REUSED_IDS.has(plate.source!) || plate.source === 'dury_rising').toBe(true);
    }
  });

  it('anchors every head overlay to its body plate with matching geometry', () => {
    for (const head of HEADS) {
      const body = NEW_PLATES.find((p) => p.id === head.body);
      expect(body).toBeDefined();
      expect(body!.who).toBe(head.who);
      expect([head.w, head.h, head.ax, head.base, head.mouth]).toEqual([body!.w, body!.h, body!.ax, body!.base, body!.mouth]);
    }
  });

  it('keeps every plate and head measurement positive and mouth anchors in range', () => {
    for (const p of [...NEW_PLATES, ...HEADS]) {
      expect(p.w).toBeGreaterThan(0);
      expect(p.h).toBeGreaterThan(0);
      expect(p.ax).toBeGreaterThanOrEqual(0);
      expect(p.ax).toBeLessThanOrEqual(1);
      expect(p.base).toBeGreaterThanOrEqual(0);
      expect(p.mouth[0]).toBeGreaterThanOrEqual(0);
      expect(p.mouth[0]).toBeLessThanOrEqual(1);
      expect(p.mouth[1]).toBeGreaterThanOrEqual(0);
      expect(p.mouth[1]).toBeLessThanOrEqual(1);
    }
  });
});

describe('six redrawn story shots', () => {
  it('locks the world timings', () => {
    expect(TIMING).toEqual({ intro: 59.4, kept: 58.8, whatif: 10.9 });
  });

  it('maps all six shots to the same places and indices as the shipped timeline', () => {
    expect(STORY_SHOTS.map((s) => [s.id, s.kind, s.index])).toEqual([
      ['I1', 'intro', 0], ['I3', 'intro', 2], ['I4', 'intro', 3],
      ['I5', 'intro', 4], ['K2', 'bhima', 1], ['W1', 'dury', 0],
    ]);
    expect(Object.keys(STORY_SHOT_BY_PLACE)).toHaveLength(6);
    for (const s of STORY_SHOTS) {
      expect(STORY_SHOT_BY_PLACE[`${s.kind}:${s.index}`]).toBe(s.id);
    }
  });

  it('keeps shot lengths, cue order, and cue windows valid', () => {
    const lens: Record<string, number> = { I1: 9, I3: 6.6, I4: 3.1, I5: 4.3, K2: 1.7, W1: 2.3 };
    for (const s of STORY_SHOTS) {
      expect(s.len).toBe(lens[s.id]);
      expect(s.cues.length).toBeGreaterThan(0);
      for (let i = 0; i < s.cues.length; i++) {
        expect(s.cues[i]).toBeGreaterThanOrEqual(0);
        expect(s.cues[i]).toBeLessThan(s.len);
        if (i > 0) expect(s.cues[i]).toBeGreaterThan(s.cues[i - 1]!);
      }
    }
  });

  it('references only registered plates and heads, with the pose swaps in order', () => {
    const expectedPlates: Record<string, string[]> = {
      I1: ['dury_i1_asleep', 'dury_i1_awake'],
      I3: ['dury_i1_asleep', 'dury_i3_propped', 'dury_i3_rage'],
      I4: ['dury_i4_break', 'dury_i4_stand'],
      I5: ['dury_i5_shore', 'dury_i5_fury', 'dury_i5_rage'],
      K2: ['bhima_k2_worry', 'bhima_k2_shock', 'bhima_k2_rage'],
      W1: ['dury_windO', 'dury_smash', 'bhima_calm', 'bhima_w1_hit', 'bhima_w1_fall'],
    };
    for (const s of STORY_SHOTS) {
      expect(s.plates).toEqual(expectedPlates[s.id]);
      for (const id of s.plates) expect(PLATE_IDS.has(id)).toBe(true);
      for (const id of s.heads ?? []) expect(HEAD_IDS.has(id)).toBe(true);
    }
  });

  it('uses the lake and same-field stage only where the drawings allow it', () => {
    for (const s of STORY_SHOTS) {
      const place = s.id === 'I1' || s.id === 'I3' ? 'under' : s.id === 'I4' || s.id === 'I5' ? 'lake' : 'sama';
      expect(s.place).toBe(place);
    }
  });
});
