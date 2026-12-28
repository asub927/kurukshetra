import * as THREE from 'three';
import { Character, decodeB64 } from '../render/character.ts';

interface ClipJson { n: number; hit: number | null; two: number; back: number; loop: number; root: number[]; hip: number[]; q: string }
export interface AnimJson { bones: string[]; fps: number; clips: Record<string, ClipJson> }
export interface Clip { name: string; n: number; hit: number; two: number; back: number; loop: number; root: number[]; hip: number[]; q: Int16Array }

export class AnimLibrary {
  readonly bones: string[]; readonly clips = new Map<string, Clip>();
  constructor(j: AnimJson) {
    this.bones = j.bones;
    for (const [name, c] of Object.entries(j.clips)) this.clips.set(name, { name, n: c.n, hit: c.hit ?? 0, two: c.two, back: c.back, loop: c.loop, root: c.root, hip: c.hip, q: new Int16Array(decodeB64(c.q).buffer) });
  }
  get(n: string): Clip { const c = this.clips.get(n); if (!c) throw new Error(`No clip ${n}`); return c; }
}

export class Pose {
  readonly q: Float32Array; readonly hip = new Float32Array(3); two = 0; back = 0.15;
  constructor(n: number) { this.q = new Float32Array(n * 4); }
  copy(p: Pose): void { this.q.set(p.q); this.hip.set(p.hip); this.two = p.two; this.back = p.back; }
}

/** Wraps a frame number into a clip. Loop 1 plays back and forth, loop 2 is a true cycle. */
export function wrapFrame(c: Clip, f: number): number {
  const m = c.n - 1;
  if (c.loop === 2) return ((f % m) + m) % m;
  if (c.loop === 1) { const t = ((f % (2 * m)) + 2 * m) % (2 * m), k = t > m ? 2 * m - t : t; return m * (0.5 - 0.5 * Math.cos((Math.PI * k) / m)) * 0.35 + k * 0.65; }
  return Math.min(m, Math.max(0, f));
}

export function samplePose(c: Clip, frame: number, out: Pose): void {
  const f = wrapFrame(c, frame), i = Math.min(c.n - 2, Math.floor(f)), t = f - i, nb = out.q.length / 4;
  for (let b = 0; b < nb; b++) {
    const a = (i * nb + b) * 4, d = a + nb * 4, o = b * 4; let dot = 0, len = 0;
    for (let k = 0; k < 4; k++) dot += c.q[a + k]! * c.q[d + k]!;
    const s = dot < 0 ? -1 : 1;
    for (let k = 0; k < 4; k++) { const v = c.q[a + k]! * (1 - t) + c.q[d + k]! * t * s; out.q[o + k] = v; len += v * v; }
    len = 1 / Math.sqrt(len || 1); for (let k = 0; k < 4; k++) out.q[o + k]! *= len;
  }
  for (let k = 0; k < 3; k++) out.hip[k] = c.hip[i * 3 + k]! * (1 - t) + c.hip[(i + 1) * 3 + k]! * t;
  out.two = c.two; out.back = c.back;
}

export function blendPose(a: Pose, b: Pose, w: number, out: Pose): void {
  const n = a.q.length;
  for (let o = 0; o < n; o += 4) {
    let dot = 0, len = 0; for (let k = 0; k < 4; k++) dot += a.q[o + k]! * b.q[o + k]!;
    const s = dot < 0 ? -1 : 1;
    for (let k = 0; k < 4; k++) { const v = a.q[o + k]! * (1 - w) + b.q[o + k]! * w * s; out.q[o + k] = v; len += v * v; }
    len = 1 / Math.sqrt(len || 1); for (let k = 0; k < 4; k++) out.q[o + k]! *= len;
  }
  for (let k = 0; k < 3; k++) out.hip[k] = a.hip[k]! * (1 - w) + b.hip[k]! * w;
  out.two = a.two * (1 - w) + b.two * w; out.back = a.back * (1 - w) + b.back * w;
}

const V = () => new THREE.Vector3(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), v6 = V(), tgt = V();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();

/** World-free pose application plus additive lean, look-at and hand IK. All maths stay in the character's own space. */
export class Rig {
  readonly ch: Character; private readonly list: THREE.Bone[]; private readonly hipY: number;
  readonly palmL: THREE.Vector3; private readonly across: THREE.Vector3;
  private readonly m = new Map<string, { q: THREE.Quaternion; p: THREE.Vector3 }>();
  constructor(ch: Character, lib: AnimLibrary) {
    this.ch = ch; this.list = lib.bones.map((b) => ch.bone(b)); this.hipY = ch.rest.get('pelvis')!.y;
    this.palmL = ch.rest.get('weapon')!.clone(); this.palmL.x *= -1; this.palmL.sub(ch.rest.get('hand_l')!);
    this.across = new THREE.Vector3().fromArray(ch.json.grip.across);
  }
  apply(p: Pose): void {
    this.list.forEach((b, i) => b.quaternion.fromArray(p.q, i * 4));
    this.list[0]!.position.set(p.hip[0]! * this.hipY, p.hip[1]! * this.hipY, p.hip[2]! * this.hipY);
  }
  /** Adds a rotation, given in character space axes, on top of a bone. */
  add(bone: string, x: number, y: number, z: number): void {
    const b = this.ch.bone(bone); this.world(b.parent as THREE.Bone, q1); q2.setFromEuler(new THREE.Euler(x, y, z));
    q3.copy(q1).invert().multiply(q2).multiply(q1); b.quaternion.premultiply(q3);
  }
  private world(b: THREE.Object3D, q: THREE.Quaternion, p?: THREE.Vector3): void {
    let e = this.m.get(b.name); if (!e) { e = { q: new THREE.Quaternion(), p: V() }; this.m.set(b.name, e); }
    q.identity(); if (p) p.set(0, 0, 0);
    let o: THREE.Object3D | null = b;
    while (o && o !== this.ch.root) { q.premultiply(o.quaternion); if (p) p.applyQuaternion(o.quaternion).add(o.position); o = o.parent; }
  }
  pos(bone: string, out: THREE.Vector3): THREE.Vector3 { this.world(this.ch.bone(bone), q1, out); return out; }
  /** Puts the left palm on the haft, `back` metres behind the right hand. */
  leftHandToHaft(w: number, back: number): void {
    if (w < 0.02) return; const c = this.ch, up = c.bone('upperarm_l'), lo = c.bone('lowerarm_l'), ha = c.bone('hand_l'), wp = c.bone('weapon');
    this.world(wp, q1, tgt); v1.copy(this.across).applyQuaternion(q1); tgt.addScaledVector(v1, -back);
    // hand orientation: align the palm's grip axis with the haft, whichever way round is closer
    this.world(ha, q2, v2); v3.copy(this.across); v3.x *= -1; v3.applyQuaternion(q2); if (v3.dot(v1) < 0) v1.negate();
    q3.setFromUnitVectors(v3, v1).multiply(q2); q2.slerp(q3, w * 0.9);
    const handQ = q2.clone(); v4.copy(this.palmL).applyQuaternion(handQ); tgt.sub(v4); tgt.lerp(v2, 1 - w);
    const A = v5, B = v6; this.world(up, q1, A); this.world(lo, q1, B);
    const l1 = A.distanceTo(B), l2 = B.distanceTo(v2), d = v3.copy(tgt).sub(A), dl = Math.min(l1 + l2 - 0.004, Math.max(Math.abs(l1 - l2) + 0.01, d.length())); d.normalize();
    const a = (l1 * l1 - l2 * l2 + dl * dl) / (2 * dl), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const pole = v4.copy(B).sub(A); pole.addScaledVector(d, -pole.dot(d)); if (pole.lengthSq() < 1e-6) pole.set(0, -1, 0); pole.normalize();
    const E = v1.copy(A).addScaledVector(d, a).addScaledVector(pole, h), T = v2.clone(); T.copy(A).addScaledVector(d, dl);
    this.aim(up, B.clone().sub(A), E.clone().sub(A)); this.world(lo, q1, B); this.world(ha, q1, v2);
    this.aim(lo, v2.clone().sub(B), T.sub(B)); this.world(lo, q1); ha.quaternion.copy(q1.invert()).multiply(handQ);
  }
  private aim(b: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3): void {
    q3.setFromUnitVectors(from.normalize(), to.normalize()); this.world(b, q1); this.world(b.parent!, q2);
    b.quaternion.copy(q2.invert()).multiply(q3).multiply(q1);
  }
}
