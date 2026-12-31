import { describe, expect, it } from 'vitest';
import atlas from '../public/art/atlas.json';
import {
  HEADS, HEAD_IDS, NEW_IDS, NEW_PLATES, PLATE_IDS, REUSED, REUSED_IDS,
  STORY_SHOTS, STORY_SHOT_BY_PLACE, SUPPORT_IDS, SUPPORT_PLATES, TIMING,
} from '../src/render/cast.ts';
import { SUPPORT } from '../src/render/story-poses.ts';
import { SPEECH, SPEAKERS, isSpoken, speechLevel, type SpokenLine } from '../src/audio/speech.ts';
import type { Line } from '../src/audio/sound.ts';
import cineSrc from '../src/cine.ts?raw';
import crowdSrc from '../src/render/crowd.ts?raw';
import mainSrc from '../src/main.ts?raw';
import platesSrc from '../src/render/plates.ts?raw';

describe('story cast registry', () => {
  it('keeps the fight drawing model sheet and walk cycles intact: 23 reused plates', () => {
    expect(REUSED).toHaveLength(23);
    expect(REUSED_IDS.size).toBe(23);
    for (const id of REUSED) expect(atlas).toHaveProperty(id);
  });

  it('adds 21 derived plates, 38 support plates, and 4 heads without id collisions', () => {
    expect(NEW_PLATES).toHaveLength(21);
    expect(NEW_IDS.size).toBe(21);
    expect(SUPPORT_IDS).toHaveLength(38);
    expect(SUPPORT_PLATES).toHaveLength(38);
    expect(HEADS).toHaveLength(4);
    expect(HEAD_IDS.size).toBe(4);
    expect(PLATE_IDS.size).toBe(86);
    for (const id of NEW_IDS) {
      expect(REUSED_IDS.has(id)).toBe(false);
      expect(HEAD_IDS.has(id)).toBe(false);
    }
    for (const id of SUPPORT_IDS) expect(PLATE_IDS.has(id)).toBe(true);
    for (const id of HEAD_IDS) expect(REUSED_IDS.has(id)).toBe(false);
  });

  it('traces every new plate back to an existing fight drawing', () => {
    for (const plate of NEW_PLATES) {
      expect(plate.source).toBeTruthy();
      expect(atlas).toHaveProperty(plate.source!);
      expect(REUSED_IDS.has(plate.source!) || plate.source === 'dury_rising').toBe(true);
    }
  });

  it('bakes every support plate from its own rig pose spec', () => {
    for (const plate of SUPPORT_PLATES) {
      const spec = SUPPORT[plate.id];
      expect(spec).toBeTruthy();
      expect(spec!.who).toBe(plate.who);
      expect(plate.source).toBe(`rig:${plate.who}`);
      expect(plate.kind).toBe('support');
    }
    const speakers = Object.entries(SUPPORT).filter(([, s]) => s.speech).map(([id]) => id);
    expect(speakers).toEqual([
      'yudhi_call_point', 'yudhi_call_command', 'yudhi_scorn', 'yudhi_rebuke_point', 'yudhi_rebuke_command',
      'balarama_accuse', 'balarama_rage',
    ]);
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
    for (const p of [...NEW_PLATES, ...SUPPORT_PLATES, ...HEADS]) {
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

describe('all twenty drawn story shots', () => {
  it('locks the world timings', () => {
    expect(TIMING).toEqual({ intro: 59.4, kept: 58.8, whatif: 10.9 });
    const sum = (kind: string) => STORY_SHOTS.filter((s) => s.kind === kind).reduce((a, s) => a + s.len, 0);
    expect(sum('intro')).toBeCloseTo(TIMING.intro, 6);
    expect(sum('bhima')).toBeCloseTo(TIMING.kept, 6);
    expect(sum('dury')).toBeCloseTo(TIMING.whatif, 6);
  });

  it('maps all twenty shots to the same places and indices as the shipped timeline', () => {
    expect(STORY_SHOTS).toHaveLength(20);
    expect(STORY_SHOTS.map((s) => s.id)).toEqual([
      'I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I8', 'I9',
      'K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9',
      'W1', 'W2',
    ]);
    expect(Object.keys(STORY_SHOT_BY_PLACE)).toHaveLength(20);
    for (const s of STORY_SHOTS) {
      expect(STORY_SHOT_BY_PLACE[`${s.kind}:${s.index}`]).toBe(s.id);
    }
    for (const kind of ['intro', 'bhima', 'dury'] as const) {
      const list = STORY_SHOTS.filter((s) => s.kind === kind);
      list.forEach((s, i) => expect(s.index).toBe(i));
    }
  });

  it('keeps shot lengths, cue order, and cue windows valid', () => {
    const lens: Record<string, number> = {
      I1: 9, I2: 8.6, I3: 6.6, I4: 3.1, I5: 4.3, I6: 7, I7: 7, I8: 7.2, I9: 6.6,
      K1: 3.3, K2: 1.7, K3: 3.4, K4: 10, K5: 7.4, K6: 3, K7: 7.4, K8: 12.2, K9: 10.4,
      W1: 2.3, W2: 8.6,
    };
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

  it('references only registered plates and heads, with at least one plate per shot', () => {
    for (const s of STORY_SHOTS) {
      expect(s.plates.length).toBeGreaterThan(0);
      for (const id of s.plates) expect(PLATE_IDS.has(id)).toBe(true);
      for (const id of s.heads ?? []) expect(HEAD_IDS.has(id)).toBe(true);
    }
  });

  it('uses the lake and same-field stage only where the drawings allow it', () => {
    for (const s of STORY_SHOTS) {
      const place = s.id === 'I1' || s.id === 'I3' ? 'under'
        : s.id === 'I2' || s.id === 'I4' || s.id === 'I5' || s.id === 'I6' ? 'lake' : 'sama';
      expect(s.place).toBe(place);
    }
  });
});

describe('speech envelopes', () => {
  it('covers every spoken line in the story and nobody else', () => {
    const lines = Object.keys(SPEECH) as SpokenLine[];
    expect(lines.sort()).toEqual(['balarama', 'e_foot', 'e_heaven', 'e_sign', 'o_call', 'o_dare', 'o_rest']);
    expect(Object.keys(SPEAKERS).sort()).toEqual(lines.sort());
    for (const narration of ['o_lake', 'o_rise', 'o_rama', 'o_field', 'o_vow', 'signal', 'broken', 'held', 'e_flowers', 'whatif'] as Line[]) {
      expect(isSpoken(narration)).toBe(false);
    }
    for (const line of lines) {
      expect(isSpoken(line)).toBe(true);
      expect(['dury', 'yudhishthira', 'balarama']).toContain(SPEAKERS[line]);
    }
    expect(SPEAKERS.o_call).toBe('yudhishthira');
    expect(SPEAKERS.o_rest).toBe('dury');
    expect(SPEAKERS.o_dare).toBe('dury');
    expect(SPEAKERS.e_foot).toBe('yudhishthira');
    expect(SPEAKERS.balarama).toBe('balarama');
    expect(SPEAKERS.e_sign).toBe('dury');
    expect(SPEAKERS.e_heaven).toBe('dury');
  });

  it('reads discrete closed, small, and wide levels on a 50 ms grid', () => {
    const expectLen: Record<SpokenLine, number> = {
      o_call: 159, o_rest: 117, o_dare: 136, e_foot: 113, balarama: 51, e_sign: 94, e_heaven: 130,
    };
    for (const [line, len] of Object.entries(expectLen) as [SpokenLine, number][]) {
      expect(SPEECH[line].length).toBe(len);
      expect(SPEECH[line]).toMatch(/^[.+#]+$/);
    }
    expect(speechLevel('e_sign', -1)).toBe(0);
    expect(speechLevel('e_sign', 0)).toBe(2);
    expect(speechLevel('e_sign', 0.65)).toBe(0);
    expect(speechLevel('e_heaven', 0.25)).toBe(2);
    expect(speechLevel('e_heaven', 0.6)).toBe(1);
    expect(speechLevel('e_heaven', 3)).toBe(2);
    expect(speechLevel('e_sign', 99)).toBe(0);
  });
});

describe('no live jointed cast in the story', () => {
  const runtime = [cineSrc, crowdSrc, mainSrc];
  it('keeps Puppet only for offline support-plate baking', () => {
    expect(platesSrc).toContain("from './puppet.ts'");
    for (const text of runtime) expect(text).not.toMatch(/from '.*puppet\.ts'/);
  });
  it('removes runtime face drawing and live mouth speech from the story', () => {
    for (const text of runtime) {
      expect(text).not.toMatch(/from '.*face\.ts'/);
      expect(text).not.toContain('.speak(');
      expect(text).not.toMatch(/\bdress\(|\bslap\(/);
    }
  });
  it('selects mouths only from the speech module and never for narration', () => {
    const cine = cineSrc;
    expect(cine).toContain("from './audio/speech.ts'");
    expect(cine).toContain('isSpoken(k)');
    expect(cine).toContain('speechLevel(q.line, t)');
    expect(cine).not.toContain("from './render/crowd.ts'");
  });
});
