import * as THREE from 'three';
import type { Character } from './character.ts';

export interface StripSpec { anchors: { bone: string; p: [number, number, number] }[]; cols: number; rows: number; len: number; flare?: number; out: [number, number, number] }
interface Col { bone: THREE.Bone; r: number; a: THREE.Vector3; b?: THREE.Bone }

/** Verlet cloth strips pinned to bones. Simulated in world space so mirroring and root motion come for free. */
export class Cloth {
  private strips: { s: StripSpec; P: Float32Array; Q: Float32Array; rest: number; restX: number[]; geo: THREE.BufferGeometry; pins: { b: THREE.Bone; v: THREE.Vector3; t: number; b2: THREE.Bone; v2: THREE.Vector3 }[]; mesh: THREE.Mesh }[] = [];
  private cols: Col[] = []; private hair: { b: THREE.Bone; dir: THREE.Vector3; len: number; p: THREE.Vector3; o: THREE.Vector3 }[] = []; private ch: Character; private first = true;
  readonly wind = new THREE.Vector3();
  constructor(ch: Character, scene: THREE.Scene, mat: THREE.Material, specs: StripSpec[]) {
    this.ch = ch; const rest = (n: string) => ch.rest.get(n)!;
    for (const s of specs) {
      const n = s.cols * s.rows, geo = new THREE.BufferGeometry(), uv = new Float32Array(n * 2), ao = new Float32Array(n).fill(0.95), ix: number[] = [];
      for (let j = 0; j < s.rows; j++) for (let i = 0; i < s.cols; i++) { uv[(j * s.cols + i) * 2] = i / (s.cols - 1); uv[(j * s.cols + i) * 2 + 1] = 1 - j / (s.rows - 1); }
      for (let j = 0; j < s.rows - 1; j++) for (let i = 0; i < s.cols - 1; i++) { const a = j * s.cols + i; ix.push(a, a + s.cols, a + 1, a + 1, a + s.cols, a + s.cols + 1); }
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aov', new THREE.BufferAttribute(ao, 1)); geo.setIndex(ix);
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
      const pins = Array.from({ length: s.cols }, (_, i) => { const u = (i / (s.cols - 1)) * (s.anchors.length - 1), k = Math.min(s.anchors.length - 2, Math.floor(u)), A = s.anchors[k]!, B = s.anchors[k + 1]!; return { b: ch.bone(A.bone), v: new THREE.Vector3(...A.p).sub(rest(A.bone)), t: u - k, b2: ch.bone(B.bone), v2: new THREE.Vector3(...B.p).sub(rest(B.bone)) }; });
      this.strips.push({ s, P: new Float32Array(n * 3), Q: new Float32Array(n * 3), rest: s.len / (s.rows - 1), restX: [], geo, pins, mesh });
    }
    const cap = (a: string, b: string, r: number) => this.cols.push({ bone: ch.bone(a), b: ch.bone(b), r, a: new THREE.Vector3() });
    cap('pelvis', 'spine_02', 0.15); cap('spine_02', 'neck_01', 0.155); for (const s of ['l', 'r']) { cap(`thigh_${s}`, `calf_${s}`, 0.105); cap(`calf_${s}`, `foot_${s}`, 0.08); cap(`upperarm_${s}`, `lowerarm_${s}`, 0.075); }
    for (const n of ['hair1', 'hair2', 'hair3']) if (ch.byName.has(n)) { const d = ch.tail.get(n)!.clone().sub(rest(n)); this.hair.push({ b: ch.bone(n), len: Math.max(0.05, d.length()), dir: d.normalize(), p: new THREE.Vector3(), o: new THREE.Vector3() }); }
  }
  set visible(v: boolean) { for (const s of this.strips) s.mesh.visible = v; }
  reset(): void { this.first = true; }
  private static A = new THREE.Vector3(); private static Bv = new THREE.Vector3(); private static C = new THREE.Vector3();

  update(dt: number, t: number): void {
    if (dt <= 0) { this.write(); return; }
    const root = this.ch.root; root.updateWorldMatrix(true, true); dt = Math.min(dt, 1 / 30); const N = 2, h = dt / N;
    const segs = this.cols.map((c) => ({ a: new THREE.Vector3().setFromMatrixPosition(c.bone.matrixWorld), b: new THREE.Vector3().setFromMatrixPosition(c.b!.matrixWorld), r: c.r }));
    const wx = this.wind.x + 0.8 + Math.sin(t * 1.3) * 0.7 + Math.sin(t * 3.7) * 0.35, wz = this.wind.z + Math.sin(t * 2.1) * 0.5; this.wind.multiplyScalar(Math.exp(-dt * 4));
    for (const k of this.strips) {
      const { P, Q, s } = k, C = s.cols, R = s.rows, pin: number[] = [];
      for (let i = 0; i < C; i++) { const p = k.pins[i]!, a = Cloth.A.copy(p.v).applyMatrix4(p.b.matrixWorld), b = Cloth.Bv.copy(p.v2).applyMatrix4(p.b2.matrixWorld); a.lerp(b, p.t); pin.push(a.x, a.y, a.z); }
      if (!k.restX.length || this.first) { const w = Math.hypot(pin[(C - 1) * 3]! - pin[0]!, pin[(C - 1) * 3 + 1]! - pin[1]!, pin[(C - 1) * 3 + 2]! - pin[2]!); k.restX = Array.from({ length: R }, (_, j) => (w * (1 + (s.flare ?? 0) * (j / (R - 1)))) / (C - 1));
        const o = Cloth.C.set(...s.out).transformDirection(root.matrixWorld); for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const n = (j * C + i) * 3; Q[n] = P[n] = pin[i * 3]! + o.x * 0.05 * Math.min(1, j); Q[n + 1] = P[n + 1] = pin[i * 3 + 1]! - k.rest * j; Q[n + 2] = P[n + 2] = pin[i * 3 + 2]! + o.z * 0.05 * Math.min(1, j); } }
      // teleports carry the cloth along
      const jx = pin[0]! - P[0]!, jy = pin[1]! - P[1]!, jz = pin[2]! - P[2]!; if (jx * jx + jy * jy + jz * jz > 0.25) for (let n = 0; n < P.length; n += 3) { P[n]! += jx; Q[n]! += jx; P[n + 1]! += jy; Q[n + 1]! += jy; P[n + 2]! += jz; Q[n + 2]! += jz; }
      for (let it = 0; it < N; it++) {
        for (let j = 1; j < R; j++) for (let i = 0; i < C; i++) { const n = (j * C + i) * 3, f = j / R; for (let a = 0; a < 3; a++) { const v = Math.max(-0.12, Math.min(0.12, (P[n + a]! - Q[n + a]!) * 0.982)); Q[n + a] = P[n + a]!; P[n + a]! += v + (a === 1 ? -9.2 : a === 0 ? wx * f * 1.5 + Math.sin(t * 5 + j * 0.8 + i) * 0.7 : wz * f) * h * h; } }
        for (let i = 0; i < C * 3; i++) P[i] = pin[i]!;
        for (let q = 0; q < 5; q++) {
          for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const n = j * C + i; if (j + 1 < R) this.link(P, n, n + C, k.rest, j === 0); if (i + 1 < C && j > 0) this.link(P, n, n + 1, k.restX[j]!, false); if (j + 2 < R) this.link(P, n, n + 2 * C, k.rest * 2, j === 0, 0.25); }
          for (let j = 1; j < R; j++) for (let i = 0; i < C; i++) { const n = (j * C + i) * 3; for (const c of segs) { const ax = c.b.x - c.a.x, ay = c.b.y - c.a.y, az = c.b.z - c.a.z, px = P[n]! - c.a.x, py = P[n + 1]! - c.a.y, pz = P[n + 2]! - c.a.z, u = Math.max(0, Math.min(1, (px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az))), dx = px - ax * u, dy = py - ay * u, dz = pz - az * u, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < c.r && d > 1e-5) { const m = (c.r - d) / d; P[n]! += dx * m; P[n + 1]! += dy * m; P[n + 2]! += dz * m; } } if (P[n + 1]! < 0.02) { P[n + 1] = 0.02; Q[n] = P[n]!; Q[n + 2] = P[n + 2]!; } }
        }
      }
    }
    this.hairStep(dt, wx, wz); this.first = false; this.write();
  }
  private link(P: Float32Array, a: number, b: number, rest: number, pinA: boolean, st = 1): void {
    a *= 3; b *= 3; const dx = P[b]! - P[a]!, dy = P[b + 1]! - P[a + 1]!, dz = P[b + 2]! - P[a + 2]!, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, m = ((d - rest) / d) * st, k = pinA ? 0 : 0.5, l = pinA ? 1 : 0.5;
    P[a]! += dx * m * k; P[a + 1]! += dy * m * k; P[a + 2]! += dz * m * k; P[b]! -= dx * m * l; P[b + 1]! -= dy * m * l; P[b + 2]! -= dz * m * l;
  }
  private hairStep(dt: number, wx: number, wz: number): void {
    const root = this.ch.root, inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), A = Cloth.A, D = Cloth.Bv, q = new THREE.Quaternion(), pq = new THREE.Quaternion(), qi = new THREE.Quaternion();
    // keep hair off the back: a sphere behind the upper spine
    const nk = new THREE.Vector3().setFromMatrixPosition(this.ch.bone('spine_03').matrixWorld);
    for (const h of this.hair) {
      h.b.quaternion.identity(); h.b.updateWorldMatrix(true, false); A.setFromMatrixPosition(h.b.matrixWorld); D.copy(h.dir).multiplyScalar(h.len).applyMatrix4(h.b.matrixWorld);
      if (this.first || h.p.distanceToSquared(A) > 1) { h.p.copy(D); h.o.copy(D); }
      const vx = (h.p.x - h.o.x) * 0.9, vy = (h.p.y - h.o.y) * 0.9, vz = (h.p.z - h.o.z) * 0.9; h.o.copy(h.p); h.p.x += vx + wx * dt * dt * 1.6; h.p.y += vy - 9 * dt * dt; h.p.z += vz + wz * dt * dt; h.p.lerp(D, 1 - Math.exp(-dt * 7));
      const c = h.p.clone().sub(nk), d = c.length(); if (d < 0.17) h.p.copy(nk).addScaledVector(c, 0.17 / (d || 1));
      const w = h.p.clone().sub(A).setLength(h.len); h.p.copy(A).add(w);
      // direction in character space, then into the parent bone's frame
      const l = h.p.clone().applyMatrix4(inv).sub(A.applyMatrix4(inv)).normalize(); pq.identity(); let o: THREE.Object3D | null = h.b.parent; while (o && o !== root) { pq.premultiply(o.quaternion); o = o.parent; }
      l.applyQuaternion(qi.copy(pq).invert()); q.setFromUnitVectors(h.dir, l); h.b.quaternion.copy(q);
    }
  }
  private write(): void { for (const k of this.strips) { const a = k.geo.getAttribute('position') as THREE.BufferAttribute; (a.array as Float32Array).set(k.P); a.needsUpdate = true; k.geo.computeVertexNormals(); } }
}
