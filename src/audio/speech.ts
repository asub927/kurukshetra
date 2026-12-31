/**
 * Mouth envelopes for the recorded speeches, sampled every 50 ms. The strings
 * come from the loudness of each voice track, with the pauses left in.
 * `.` is closed, `+` a small opening, and `#` a wide one.
 */
import type { Line } from './sound.ts';
import type { CastWho } from '../render/cast.ts';

export const SPEECH = {
  o_call: '#########++++++########++++............###+++++++++++++++##########......####+++++++++++########............#####++++#####################################.....',
  o_rest: '......####################################++++..................+++++#######..............+++########+++########.....',
  o_dare: '...................###############+++++.......################............###....#######.............##############.....###+++##########',
  e_foot: '#########....#######...........#####++++#####.............################..............######################...',
  balarama: '...##############################++++++++++####....',
  e_sign: '############................################....##########+++..............##########+++++++++',
  e_heaven: '############++++++++++################.............#####+++###############+++....................#####............++++...+++++++++',
} as const;

export type SpokenLine = keyof typeof SPEECH;
export type SpeechLevel = 0 | 1 | 2;

/** Who speaks each recorded line. Narration is deliberately absent. */
export const SPEAKERS: Record<SpokenLine, CastWho> = {
  o_call: 'yudhishthira',
  o_rest: 'dury',
  o_dare: 'dury',
  e_foot: 'yudhishthira',
  balarama: 'balarama',
  e_sign: 'dury',
  e_heaven: 'dury',
};

export function isSpoken(line: Line): line is SpokenLine {
  return Object.prototype.hasOwnProperty.call(SPEECH, line);
}

export function speechLevel(line: SpokenLine, t: number): SpeechLevel {
  if (t < 0) return 0;
  const s = SPEECH[line];
  const f = Math.floor(t * 20);
  if (f >= s.length) return 0;
  const ch = s[f]!;
  return ch === '#' ? 2 : ch === '+' ? 1 : 0;
}
