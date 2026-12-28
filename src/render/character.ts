import * as THREE from 'three';
import type { CharMaterials } from './materials.ts';

interface PartJson { mat: string; n: number; i: number; pos: number; nor: number; uv: number; ji: number; wt: number; ao: number; idx: number }
export interface CharJson {
  name: string; height: number; lo: number[]; hi: number[];
  bones: [string, number, number, number, number][]; tails: number[][];
  grip: { across: number[]; palm: number[]; finger: number[] };
  parts: PartJson[]; data: string;
  meta: { dh: { waist: number; hem: number }; weapon: { head: number; r: number; tip: number } | null; eye: number[]; mouth: number[]; chin: number };
}

export function decodeB64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s), out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;

/** A skinned character. Every bone's rest orientation is identity, so world rotation equals pose delta. */
export class Character {
  readonly root = new THREE.Group();
  readonly bones: THREE.Bone[] = [];
  readonly byName = new Map<string, THREE.Bone>();
  readonly rest = new Map<string, THREE.Vector3>();
  readonly tail = new Map<string, THREE.Vector3>();
  readonly skeleton: THREE.Skeleton;
  readonly meshes: THREE.SkinnedMesh[] = [];
  readonly json: CharJson;
  private gripQ: { bone: THREE.Bone; q: THREE.Quaternion; side: 'l' | 'r' }[] = [];

  constructor(json: CharJson, mats: CharMaterials) {
    this.json = json;
    const inv: THREE.Matrix4[] = [];
    json.bones.forEach(([name, par, x, y, z], i) => {
      const b = new THREE.Bone(); b.name = name;
      const h = new THREE.Vector3(x, y, z);
      this.rest.set(name, h); this.tail.set(name, new THREE.Vector3().fromArray(json.tails[i]!));
      if (par >= 0) { const p = json.bones[par]!; b.position.set(x - p[2], y - p[3], z - p[4]); this.bones[par]!.add(b); }
      else { b.position.copy(h); this.root.add(b); }
      this.bones.push(b); this.byName.set(name, b);
      inv.push(new THREE.Matrix4().makeTranslation(-x, -y, -z));
    });
    this.skeleton = new THREE.Skeleton(this.bones, inv);
    const buf = decodeB64(json.data).buffer;
    const lo = json.lo, sz = json.hi.map((h, i) => h - lo[i]!);
    for (const p of json.parts) {
      const g = new THREE.BufferGeometry();
      const q = new Uint16Array(buf, p.pos, p.n * 3), pos = new Float32Array(p.n * 3);
      for (let i = 0; i < pos.length; i++) pos[i] = lo[i % 3]! + (q[i]! / 65535) * sz[i % 3]!;
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, p.nor, p.n * 4), 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, p.uv, p.n * 2), 2));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, p.ji, p.n * 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, p.wt, p.n * 4), 4, true));
      g.setAttribute('aov', new THREE.BufferAttribute(new Uint8Array(buf, p.ao, p.n), 1, true));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, p.idx, p.i), 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.2);
      const m = new THREE.SkinnedMesh(g, mats.get(p.mat));
      m.name = p.mat; m.frustumCulled = false;
      m.castShadow = !['lash', 'brow', 'eye', 'gem'].includes(p.mat); m.receiveShadow = !['lash', 'brow'].includes(p.mat);
      m.renderOrder = p.mat === 'lash' ? 3 : p.mat === 'brow' ? 2 : p.mat === 'beard' ? 2 : 0;
      m.bind(this.skeleton, new THREE.Matrix4());
      this.root.add(m); this.meshes.push(m);
    }
    this.buildGrip();
  }

  bone(n: string): THREE.Bone { return this.byName.get(n)!; }

  private buildGrip(): void {
    const across = new THREE.Vector3().fromArray(this.json.grip.across), palm = new THREE.Vector3().fromArray(this.json.grip.palm);
    for (const side of ['l', 'r'] as const) {
      const ax = across.clone(), pn = palm.clone();
      if (side === 'l') { ax.x *= -1; pn.x *= -1; }
      const fd = new THREE.Vector3().fromArray(this.json.grip.finger); if (side === 'l') fd.x *= -1;
      const sign = new THREE.Vector3().crossVectors(ax, fd).dot(pn) > 0 ? 1 : -1;
      FINGERS.forEach((f, k) => [0.75, 1.25, 0.8].forEach((a, i) => {
        const q = new THREE.Quaternion().setFromAxisAngle(ax, sign * a * (1 + k * 0.05));
        this.gripQ.push({ bone: this.bone(`${f}_0${i + 1}_${side}`), q, side });
      }));
      // thumb wraps over the fingers
      const th = this.tail.get(`thumb_02_${side}`)!.clone().sub(this.rest.get(`thumb_01_${side}`)!).normalize();
      const want = pn.clone().multiplyScalar(0.75).addScaledVector(fd, 0.75).addScaledVector(ax, 0.25).normalize();
      const q1 = new THREE.Quaternion().setFromUnitVectors(th, want), id = new THREE.Quaternion();
      this.gripQ.push({ bone: this.bone(`thumb_01_${side}`), q: id.clone().slerp(q1, 0.55), side });
      this.gripQ.push({ bone: this.bone(`thumb_02_${side}`), q: id.clone().slerp(q1, 0.35), side });
      this.gripQ.push({ bone: this.bone(`thumb_03_${side}`), q: id.clone().slerp(q1, 0.45), side });
    }
  }

  /** 0 = relaxed, 1 = closed on the haft */
  setGrip(l: number, r: number): void {
    for (const g of this.gripQ) g.bone.quaternion.identity().slerp(g.q, g.side === 'l' ? l : r);
  }
}
