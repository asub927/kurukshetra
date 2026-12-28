import * as THREE from 'three';
import { Character, type CharJson } from './character.ts';
import { CharMaterials } from './materials.ts';
import { Cloth, type StripSpec } from './cloth.ts';
import { AnimLibrary, Pose, Rig, blendPose, samplePose, type Clip } from '../anim/animator.ts';
import type { Fighter } from '../sim/fight.ts';

export interface View { clip: string; frame: number; blend: number; key: string }
const UPPER = /spine|neck|head|clavicle|arm|hand|weapon/;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (x: number) => Math.max(0, Math.min(1, x)), ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };

/** One performer: skinned body, motion capture playback, cloth, hair and hit reactions. */
export class Actor {
  readonly group = new THREE.Group(); readonly ch: Character; readonly mats: CharMaterials; readonly rig: Rig; readonly cloth: Cloth | null = null; readonly name: string;
  private blobs: { m: THREE.Mesh; n: string; r: number; o: number }[] = []; /** ground height under the feet */ floor = 0;
  private lib: AnimLibrary; private cur: Pose; private from: Pose; private out: Pose; private tmp: Pose; private key = ''; private blendT = 1; private blendN = 1; private upper: boolean[];
  private hitV = 0; private hitP = 0; private hitTw = 0; private hitTwV = 0; private lastFace = 1; private turn = 0; face: 1 | -1 = 1; readonly headA = new THREE.Vector3(); readonly headB = new THREE.Vector3();
  /** cinematics may detach the mace: position and spin in world space */ thrown: { p: THREE.Vector3; a: number } | null = null;
  /** cinematics may bend the broken thighs */ broken = 0; yaw = 0; lift = 0; time = Math.random() * 10; grip = 1; thighSlap = 0; extra: ((r: Rig) => void) | null = null;

  constructor(json: CharJson, lib: AnimLibrary, scene: THREE.Scene, cloth: boolean) {
    this.name = json.name; this.lib = lib; this.mats = new CharMaterials(json.name); this.ch = new Character(json, this.mats); this.rig = new Rig(this.ch, lib);
    this.group.add(this.ch.root); for (const [n, r, o] of [['', 0.62, 0.55], ['foot_l', 0.21, 0.8], ['foot_r', 0.21, 0.8]] as const) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { o: { value: o } }, vertexShader: 'varying vec2 v; void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float o; varying vec2 v; void main(){float f=smoothstep(1.,0.,length(v));gl_FragColor=vec4(.012,.006,.008,f*f*o);}' })); m.scale.setScalar(r); m.renderOrder = 2; scene.add(m); this.blobs.push({ m, n, r, o }); } this.ch.root.rotation.y = Math.PI / 2; scene.add(this.group);
    const n = lib.bones.length; this.cur = new Pose(n); this.from = new Pose(n); this.out = new Pose(n); this.tmp = new Pose(n); this.upper = lib.bones.map((b) => UPPER.test(b));
    if (cloth) this.cloth = new Cloth(this.ch, scene, this.mats.get('drape'), this.specs());
  }
  private specs(): StripSpec[] {
    const w = this.ch.json.meta.dh.waist, hem = this.ch.json.meta.dh.hem, R = (n: string) => this.ch.rest.get(n)!, z = R('pelvis').z;
    const front: StripSpec = { anchors: [{ bone: 'pelvis', p: [0.075, w - 0.05, z + 0.17] }, { bone: 'pelvis', p: [0, w - 0.055, z + 0.185] }, { bone: 'pelvis', p: [-0.075, w - 0.05, z + 0.17] }], cols: 7, rows: 13, len: w - hem + 0.02, flare: 0.7, out: [0, 0, 1] };
    if (this.name === 'bhima') return [front, { anchors: [{ bone: 'pelvis', p: [0.19, w - 0.03, z + 0.03] }, { bone: 'pelvis', p: [0.17, w - 0.03, z - 0.06] }], cols: 4, rows: 12, len: 0.62, flare: 0.5, out: [1, 0, 0] }, { anchors: [{ bone: 'pelvis', p: [0.165, w - 0.02, z - 0.07] }, { bone: 'pelvis', p: [0.10, w - 0.02, z - 0.13] }], cols: 4, rows: 13, len: 0.74, flare: 0.5, out: [0.3, 0, -1] }];
    const s = R('upperarm_l'), nk = R('neck_01');
    return [front, { anchors: [{ bone: 'clavicle_l', p: [s.x - 0.03, s.y + 0.075, s.z - 0.03] }, { bone: 'spine_03', p: [s.x - 0.10, nk.y - 0.03, nk.z - 0.11] }, { bone: 'spine_03', p: [0, nk.y - 0.05, nk.z - 0.135] }, { bone: 'spine_03', p: [-(s.x - 0.10), nk.y - 0.03, nk.z - 0.11] }, { bone: 'clavicle_r', p: [-(s.x - 0.03), s.y + 0.075, s.z - 0.03] }], cols: 13, rows: 17, len: 1.22, flare: 0.75, out: [0, 0, -1] }];
  }

  /** `rate` is display time in seconds; hit stop passes zero. */
  play(v: View, dt: number): void {
    const c = this.lib.get(v.clip);
    if (v.key !== this.key) { this.from.copy(this.out); this.key = v.key; this.blendT = 0; this.blendN = Math.max(1, v.blend); }
    samplePose(c, v.frame, this.cur); this.blendT = Math.min(1, this.blendT + (dt * 60) / this.blendN); blendPose(this.from, this.cur, ease(this.blendT), this.out);
  }
  private mixUpper(clip: Clip, frame: number, w: number): void { samplePose(clip, frame, this.tmp); for (let b = 0; b < this.upper.length; b++) if (this.upper[b]) { const o = b * 4; let d = 0; for (let k = 0; k < 4; k++) d += this.out.q[o + k]! * this.tmp.q[o + k]!; const s = d < 0 ? -1 : 1; let l = 0; for (let k = 0; k < 4; k++) { this.out.q[o + k] = this.out.q[o + k]! * (1 - w) + this.tmp.q[o + k]! * w * s; l += this.out.q[o + k]! ** 2; } l = 1 / Math.sqrt(l); for (let k = 0; k < 4; k++) this.out.q[o + k]! *= l; } this.out.two = lerp(this.out.two, this.tmp.two, w); this.out.back = lerp(this.out.back, this.tmp.back, w); }

  snap(): void { this.key = ''; this.blendT = 1; this.cloth?.reset(); }
  jolt(power: number, dir: number, twist: number): void { this.hitV += power * dir; this.hitTwV += twist * power; }

  finish(dt: number, t: number, x: number, y: number, z = 0): void {
    if (this.face !== this.lastFace) { this.turn = 1; this.lastFace = this.face; } this.turn = Math.max(0, this.turn - dt * 6.5);
    const g = this.group; g.position.set(x, y + this.lift, z); g.scale.x = this.face; this.ch.root.rotation.y = Math.PI / 2 - ease(this.turn) * 1.5 + this.yaw; this.rig.apply(this.out);
    // spring reaction in the spine, on top of whatever is playing
    this.hitV += (-this.hitP * 190 - this.hitV * 15) * dt; this.hitP += this.hitV * dt; this.hitTwV += (-this.hitTw * 170 - this.hitTwV * 14) * dt; this.hitTw += this.hitTwV * dt; const h = Math.max(-0.5, Math.min(0.5, this.hitP)), tw = Math.max(-0.6, Math.min(0.6, this.hitTw));
    const br = Math.sin(t * 1.9 + this.time) * 0.012; this.rig.add('spine_02', -h * 0.55 + br, tw * 0.5, 0); this.rig.add('spine_03', -h * 0.4, tw * 0.45, 0); this.rig.add('head', -h * 0.8 - br, tw * 0.7, 0);
    if (this.broken > 0) { const b = this.broken; this.rig.add('thigh_l', -0.25 * b, 0, 0.12 * b); this.rig.add('calf_l', -0.9 * b, 0.4 * b, 0.75 * b); this.rig.add('calf_r', 0.45 * b, -0.5 * b, -0.85 * b); }
    this.extra?.(this.rig); this.ch.setGrip(lerp(0.3, 1, clamp(this.out.two)), this.grip);
    if (this.thrown) { const wp = this.ch.bone('weapon'), hd = wp.parent!; g.updateMatrixWorld(true); const m = new THREE.Matrix4().compose(this.thrown.p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, this.thrown.a)), new THREE.Vector3(1, 1, 1)).premultiply(new THREE.Matrix4().copy(hd.matrixWorld).invert()); const s = new THREE.Vector3(); m.decompose(wp.position, wp.quaternion, s); }
    else if (this.ch.byName.has('weapon')) { const wp = this.ch.bone('weapon'); wp.position.copy(this.ch.rest.get('weapon')!).sub(this.ch.rest.get('hand_r')!); if (this.ch.json.meta.weapon) this.rig.leftHandToHaft(clamp(this.out.two), this.out.back); }
    g.updateMatrixWorld(true); this.cloth?.update(dt, t);
    for (const b of this.blobs) { const e = b.n ? this.ch.bone(b.n).matrixWorld.elements : this.ch.bone('pelvis').matrixWorld.elements, up = Math.max(0, (b.n ? e[13]! - 0.09 : e[13]! - 0.8) - this.floor), k = Math.max(0, 1 - up * (b.n ? 3.5 : 0.55)); b.m.position.set(e[12]!, this.floor + (b.n ? 0.016 : 0.012), e[14]!); b.m.scale.setScalar(b.r * (1 + up * 0.8)); (b.m.material as THREE.ShaderMaterial).uniforms['o']!.value = b.o * k; b.m.visible = g.visible; }
    if (this.ch.json.meta.weapon) { const a = new THREE.Vector3().fromArray(this.ch.json.grip.across), m = this.ch.bone('weapon').matrixWorld; this.headA.copy(a).multiplyScalar(0.62).applyMatrix4(m); this.headB.copy(a).multiplyScalar(1.02).applyMatrix4(m); }
  }

  /** Maps a simulated fighter to a clip and frame. `lead` is the fraction of the next step, for display smoothing. */
  follow(f: Fighter, dt: number, t: number, lead: number): void {
    this.face = f.face; const lib = this.lib, k = f.f + lead; let v: View; const idle = this.name === 'bhima' ? 'idle' : 'idleD', it = (t + this.time) * (this.name === 'bhima' ? 24 : 14); let up = 0, y = f.y;
    switch (f.st) {
      case 'walk': { const c = lib.get('walk'); v = { clip: 'walk', frame: f.walkPhase * (c.n - 1), blend: 8, key: 'walk' }; up = 0.75; break; }
      case 'crouch': v = { clip: 'crouch', frame: it, blend: 6, key: 'crouch' }; break;
      case 'block': v = f.low ? { clip: 'crouch', frame: 6, blend: 3, key: 'bl' } : { clip: 'block', frame: 3 + Math.min(4, k * 0.5), blend: 3, key: 'bs' }; break;
      case 'jump': v = { clip: 'jump', frame: lerp(10, 33, clamp(k / 44)), blend: 5, key: 'jump' }; break;
      case 'attack': {
        const m = f.move!, c = lib.get(m.clip), h = c.hit, S = m.startup + 1; let fr: number; const pre = m.air ? h * 0.45 : 0;
        if (k <= S) { const u = clamp(k / S); fr = lerp(pre, h, u ** 1.35 * 0.75 + u ** 4 * 0.25); } else { const u = clamp((k - S) / (m.active + m.recovery)); fr = lerp(h, c.n - 1, 1 - (1 - u) ** 1.7); }
        v = { clip: m.clip, frame: fr, blend: Math.min(6, S * 0.5), key: `a${m.id}` }; break;
      }
      case 'hit': if (f.stun > 28) v = { clip: 'stagger', frame: lerp(4, 34, clamp(k / f.stun)), blend: 4, key: 'st' }; else v = { clip: idle, frame: it, blend: 5, key: 'hi' }; break;
      case 'parried': v = { clip: 'stagger', frame: lerp(0, 34, clamp(k / f.stun)), blend: 7, key: 'pa' }; break;
      case 'air': v = { clip: 'fall', frame: lerp(5, 19, clamp(k / 34)), blend: 5, key: 'air' }; y = f.y + 0.05; break;
      case 'down': v = { clip: 'fall', frame: 20 + Math.min(17, k * 0.7), blend: 4, key: 'dn' }; break;
      case 'rise': v = { clip: 'getup', frame: lerp(22, 96, ease(k / 38)), blend: 9, key: 'rs' }; break;
      case 'dizzy': v = { clip: 'hunch', frame: t * 13, blend: 14, key: 'dz' }; break;
      case 'win': v = { clip: 'victory', frame: Math.min(k * 0.36, 36), blend: 14, key: 'wn' }; break;
      default: v = f.held & 128 ? { clip: 'block', frame: 3, blend: 5, key: 'bs' } : { clip: idle, frame: it, blend: 9, key: 'id' };
    }
    this.play(v, dt); if (up) this.mixUpper(lib.get(idle), it, up * ease(this.blendT));
    this.mats.u.uHurt.value += (1 - f.hp / 1000 - this.mats.u.uHurt.value) * Math.min(1, dt * 4);
    this.finish(dt, t, f.x, y);
  }
}
