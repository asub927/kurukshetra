/**
 * Cast and shot registry for the drawn story figures. Nothing in this module
 * touches the DOM, so the plate inventory and the story timing lock can be
 * checked without booting the game.
 */
export type CastWho = 'bhima' | 'dury';
export type ShotId = 'I1' | 'I3' | 'I4' | 'I5' | 'K2' | 'W1';

export interface PlateSource {
  /** Logical size in world metres, copied from the fight atlas for reused art. */
  w: number;
  h: number;
  ax: number;
  /** Metres the bottom of the plate sits above the figure's feet. */
  base: number;
  /** Mouth anchor as a share of the plate, from the top left. */
  mouth: [number, number];
  /** Ground shadow radius in metres, when the plate is not a standing figure. */
  shadow?: [number, number];
}

export interface StoryPlate extends PlateSource {
  id: string;
  who: CastWho;
  kind: 'reuse' | 'new';
  /** Fight drawing this plate is cut from or built over. */
  source?: string;
}

export interface StoryHead extends PlateSource {
  id: string;
  who: CastWho;
  /** Body plate whose canvas, anchor, and baseline this head shares. */
  body: string;
}

export interface StoryShot {
  id: ShotId;
  kind: 'intro' | 'bhima' | 'dury';
  index: number;
  len: number;
  place: 'under' | 'lake' | 'sama';
  cues: number[];
  plates: string[];
  heads?: string[];
}

/** World timings locked before the redraw. */
export const TIMING = { intro: 59.4, kept: 58.8, whatif: 10.9 } as const;

/** Fight drawings kept as the story's model sheet: 10 Bhima and 9 Duryodhana. */
export const REUSED: string[] = [
  'bhima_calm', 'bhima_idle', 'bhima_windO', 'bhima_smash', 'bhima_face', 'bhima_belly', 'bhima_flung', 'bhima_down', 'bhima_roar', 'bhima_propped',
  'dury_proud', 'dury_calm', 'dury_windO', 'dury_smash', 'dury_roar', 'dury_face', 'dury_down', 'dury_propped', 'dury_parried',
];

const p = (id: string, who: CastWho, source: string, w: number, h: number, ax: number, base = 0, mouth: [number, number] = [0.5, 0.2], shadow?: [number, number]): StoryPlate => (
  { id, who, kind: 'new', source, w, h, ax, base, mouth, shadow }
);

/** New story plates cut from, redrawn over, or reframed from the fight drawings. */
export const NEW_PLATES: StoryPlate[] = [
  p('bhima_k2_worry', 'bhima', 'bhima_calm', 1.3358, 1.4706, 0.5573, 0.4412, [0.5, 0.16], [0.5, 0.07]),
  p('bhima_k2_shock', 'bhima', 'bhima_calm', 1.3358, 1.4706, 0.5573, 0.4412, [0.5, 0.16], [0.5, 0.07]),
  p('bhima_k2_rage', 'bhima', 'bhima_calm', 1.3358, 1.4706, 0.5573, 0.4412, [0.5, 0.16], [0.5, 0.07]),
  p('bhima_w1_hit', 'bhima', 'bhima_face', 2.018, 1.983, 0.3597, 0.0434, [0.25, 0.2], [0.55, 0.07]),
  p('bhima_w1_fall', 'bhima', 'bhima_down', 2.053, 0.8731, 0.4871, 0, [0.2, 0.28], [0.92, 0.075]),
  p('dury_i1_asleep', 'dury', 'dury_down', 2.1187, 0.7586, 0.5168, 0, [0.185, 0.28], [0.82, 0.065]),
  p('dury_i1_awake', 'dury', 'dury_down', 2.1187, 0.7586, 0.5168, 0, [0.185, 0.28], [0.82, 0.065]),
  p('dury_i3_propped', 'dury', 'dury_propped', 1.9953, 1.3015, 0.4363, 0, [0.315, 0.25], [0.72, 0.06]),
  p('dury_i3_rage', 'dury', 'dury_propped', 1.9953, 1.3015, 0.4363, 0, [0.315, 0.25], [0.72, 0.06]),
  p('dury_i4_break', 'dury', 'dury_rising', 1.29, 1.322, 0.5, 0, [0.5, 0.14], [0.48, 0.07]),
  p('dury_i4_stand', 'dury', 'dury_proud', 1.29, 2.06, 0.5, 0, [0.5, 0.1], [0.5, 0.07]),
  p('dury_i5_shore', 'dury', 'dury_face', 2.0, 2.5, 0.5, 0, [0.52, 0.14], [0.6, 0.075]),
  p('dury_i5_fury', 'dury', 'dury_windO', 2.0, 2.5, 0.5, 0, [0.54, 0.15], [0.6, 0.075]),
  p('dury_i5_rage', 'dury', 'dury_roar', 2.0, 2.5, 0.5, 0, [0.54, 0.15], [0.6, 0.075]),
];

/** Four pre-drawn expression heads, each aligned to its body plate. */
export const HEADS: StoryHead[] = [
  { id: 'bhima_k2_shock_head', who: 'bhima', body: 'bhima_k2_worry', w: 1.3358, h: 1.4706, ax: 0.5573, base: 0.4412, mouth: [0.5, 0.16] },
  { id: 'bhima_k2_rage_head', who: 'bhima', body: 'bhima_k2_worry', w: 1.3358, h: 1.4706, ax: 0.5573, base: 0.4412, mouth: [0.5, 0.16] },
  { id: 'dury_i1_awake_head', who: 'dury', body: 'dury_i1_asleep', w: 2.1187, h: 0.7586, ax: 0.5168, base: 0, mouth: [0.185, 0.28] },
  { id: 'dury_i3_rage_head', who: 'dury', body: 'dury_i3_propped', w: 1.9953, h: 1.3015, ax: 0.4363, base: 0, mouth: [0.315, 0.25] },
];

export const HEAD_IDS = new Set(HEADS.map((h) => h.id));
export const REUSED_IDS = new Set(REUSED);
export const NEW_IDS = new Set(NEW_PLATES.map((p) => p.id));
export const PLATE_IDS = new Set([...REUSED_IDS, ...NEW_IDS]);

/** The six shots replaced in PR 1. Every other story shot stays on the old path. */
export const STORY_SHOTS: StoryShot[] = [
  { id: 'I1', kind: 'intro', index: 0, len: 9, place: 'under', cues: [0.4, 6.6], plates: ['dury_i1_asleep', 'dury_i1_awake'], heads: ['dury_i1_awake_head'] },
  { id: 'I3', kind: 'intro', index: 2, len: 6.6, place: 'under', cues: [0.15, 0.45, 2.9, 5.6], plates: ['dury_i1_asleep', 'dury_i3_propped', 'dury_i3_rage'], heads: ['dury_i3_rage_head'] },
  { id: 'I4', kind: 'intro', index: 3, len: 3.1, place: 'lake', cues: [0.05, 0.35, 0.95], plates: ['dury_i4_break', 'dury_i4_stand'] },
  { id: 'I5', kind: 'intro', index: 4, len: 4.3, place: 'lake', cues: [0.5, 2.6], plates: ['dury_i5_shore', 'dury_i5_fury', 'dury_i5_rage'] },
  { id: 'K2', kind: 'bhima', index: 1, len: 1.7, place: 'sama', cues: [0.4, 0.95], plates: ['bhima_k2_worry', 'bhima_k2_shock', 'bhima_k2_rage'], heads: ['bhima_k2_shock_head', 'bhima_k2_rage_head'] },
  { id: 'W1', kind: 'dury', index: 0, len: 2.3, place: 'sama', cues: [0.35, 0.85, 1.02, 1.3, 1.7], plates: ['dury_windO', 'dury_smash', 'bhima_calm', 'bhima_w1_hit', 'bhima_w1_fall'] },
];

export const STORY_SHOT_BY_PLACE: Record<string, ShotId> = { 'intro:0': 'I1', 'intro:2': 'I3', 'intro:3': 'I4', 'intro:4': 'I5', 'bhima:1': 'K2', 'dury:0': 'W1' };
