import * as THREE from 'three';
import { NOISE_GLSL } from './stage.ts';
const MAX = 900, enum0 = { spark: 0, dust: 1, blood: 2, ember: 3, ring: 4, flash: 5, chip: 6, splash: 7 } as const;
type Kind = keyof typeof enum0;
interface P { k: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; drag: number; s: number; grow: number; t: number; life: number; r: number; gC: number; b: number; rot: number; floor: boolean }

/** One instanced billboard batch draws every particle. */
export class Fx {
  private ps: P[] = []; readonly mesh: THREE.Mesh; private a: THREE.InstancedBufferAttribute; private bA: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; private v: THREE.InstancedBufferAttribute; private geo = new THREE.InstancedBufferGeometry(); private em = 0;
  constructor(scene: THREE.Scene) {
    const g = this.geo; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n: string) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; }; this.a = mk('a'); this.bA = mk('b'); this.c = mk('c'); this.v = mk('w');
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 a,b,c,w; varying vec2 v; varying vec4 vb,vc; void main(){ v=position.xy; vb=b; vc=c; vec4 p=viewMatrix*vec4(a.xyz,1.); float k=b.x; vec2 q=position.xy;
        if(k<.5||k==2.||k==7.){ vec2 d=(viewMatrix*vec4(w.xyz,0.)).xy; float l=length(d); d=l>.001?d/l:vec2(0.,1.); float st=1.+min(l*(k<.5?1.7:.5),k<.5?16.:4.); p.xy+=(d*q.y*st+vec2(-d.y,d.x)*q.x)*a.w; }
        else if(k==4.){ vec3 o=a.xyz+vec3(q.x,0.,-q.y)*a.w; p=viewMatrix*vec4(o,1.); }
        else { float s=sin(b.z),co=cos(b.z); p.xy+=mat2(co,s,-s,co)*q*a.w; }
        gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec2 v; varying vec4 vb,vc; ${NOISE_GLSL} void main(){ float r=length(v),k=floor(vb.x+.5),t=vb.y,s=vb.w; vec4 o;
        if(k<.5){ float f=smoothstep(1.,0.,abs(v.x))*smoothstep(1.,.1,abs(v.y)); o=vec4(vc.rgb*f*f*(1.-t)*9.,0.); }
        else if(k==1.){ float n=fbm(v*1.7+s*31.+t*.6); float f=smoothstep(1.,.15,r+(n-.45)*1.1)*(1.-t)*smoothstep(0.,.08,t); float al=f*vc.a; o=vec4(vc.rgb*(.65+.7*n+.25*v.y)*al,al); }
        else if(k==2.||k==7.){ float f=smoothstep(1.,.5,r)*smoothstep(1.,.7,t); o=vec4(vc.rgb*f+(k==7.?.35:.08)*smoothstep(.45,.0,length(v-vec2(-.2,.3)))*f,f*(k==7.?.45:.95)); }
        else if(k==3.){ float f=smoothstep(1.,0.,r); o=vec4(vc.rgb*f*f*6.*sin(3.14*min(1.,t*1.02))*(.6+.4*sin(t*60.+s*20.)),0.); }
        else if(k==4.){ float n=fbm(vec2(atan(v.y,v.x)*3.,s*9.)); float f=smoothstep(.16,0.,abs(r-.82+(n-.5)*.12))*(1.-t)*(1.-t)*(.5+n); o=vec4(vc.rgb*f*vc.a*1.4,f*vc.a); }
        else if(k==5.){ float an=atan(v.y,v.x)+s*6.; float ray=pow(abs(sin(an*3.5)*sin(an*5.+1.7)),6.)*smoothstep(1.,.1,r); float f=smoothstep(.42,0.,r)*1.5+ray*1.1; f*=pow(1.-t,2.); o=vec4(vc.rgb*f*4.5,0.); }
        else { float f=step(max(abs(v.x),abs(v.y)*1.6),.8)*smoothstep(1.,.8,t); o=vec4(vc.rgb*f*(.6+.4*v.y),f); }
        if(o.r+o.g+o.b+o.a<.002) discard; gl_FragColor=o; }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh);
  }
  emit(k: Kind, x: number, y: number, z: number, o: Partial<P>): void { if (this.ps.length >= MAX) this.ps.shift(); this.ps.push({ k: enum0[k], x, y, z, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, s: 0.05, grow: 0, t: 0, life: 0.5, r: 1, gC: 1, b: 1, rot: Math.random() * 6.28, floor: false, ...o }); }
  sparks(x: number, y: number, dir: number, n: number, blue = false): void {
    for (let i = 0; i < n; i++) { const a = (Math.random() - 0.5) * 2.3, s = 2 + Math.random() * 7; this.emit('spark', x, y, 0.25, { vx: Math.cos(a) * s * dir, vy: Math.sin(a) * s + 1.2, vz: (Math.random() - 0.3) * 3, g: 9, drag: 1.5, s: 0.006 + Math.random() * 0.007, life: 0.22 + Math.random() * 0.45, r: blue ? 0.6 : 1, gC: blue ? 0.8 : 0.55 + Math.random() * 0.2, b: blue ? 1 : 0.18, floor: true }); }
    this.emit('flash', x, y, 0.35, { s: 0.35 + n * 0.009, life: 0.12, r: 1, gC: blue ? 0.9 : 0.72, b: blue ? 1 : 0.38 });
  }
  dust(x: number, n: number, pw = 1, z = 0): void { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = (0.4 + Math.random() * 1.2) * pw; this.emit('dust', x + Math.cos(a) * 0.15, 0.06 + Math.random() * 0.1, z + Math.sin(a) * 0.1, { vx: Math.cos(a) * s, vy: 0.15 + Math.random() * 0.5 * pw, vz: Math.sin(a) * s * 0.6, drag: 2.2, s: 0.1 + Math.random() * 0.14 * pw, grow: 0.42 * pw, life: 0.7 + Math.random() * 0.9, r: 0.34, gC: 0.225, b: 0.16, gA: 1 } as Partial<P>); } }
  blood(x: number, y: number, dir: number, n: number): void { for (let i = 0; i < n; i++) { const a = (Math.random() - 0.4) * 1.8, s = 1 + Math.random() * 3.6; this.emit('blood', x, y, 0.15, { vx: Math.cos(a) * s * dir, vy: Math.sin(a) * s + 0.8, vz: (Math.random() - 0.4) * 1.5, g: 10, drag: 0.6, s: 0.008 + Math.random() * 0.016, life: 0.45 + Math.random() * 0.4, r: 0.17, gC: 0.006, b: 0.006 }); } }
  slam(x: number, pw: number): void { this.emit('ring', x, 0.05, 0, { s: 0.3, grow: 5.5 * pw, life: 0.55, r: 0.55, gC: 0.36, b: 0.24, drag: 2 }); this.dust(x, Math.round(22 * pw), 1.4 * pw); for (let i = 0; i < 12 * pw; i++) { const a = Math.random() * 6.28, s = 1 + Math.random() * 2.4; this.emit('chip', x, 0.05, 0, { vx: Math.cos(a) * s, vy: 2 + Math.random() * 3, vz: Math.sin(a) * s, g: 11, s: 0.012 + Math.random() * 0.025, life: 0.8, r: 0.1, gC: 0.065, b: 0.045, floor: true }); } }
  update(dt: number, camX: number): void {
    this.em += dt * 16; while (this.em > 1) { this.em--; const f = Math.random() < 0.4 ? (Math.random() < 0.5 ? -4.7 : 4.9) : null; this.emit('ember', f !== null ? f + (Math.random() - 0.5) * 0.4 : camX + (Math.random() - 0.5) * 11, f !== null ? 1.2 : Math.random() * 1.2, f !== null ? -2.7 : -3.4 + Math.random() * 5, { vx: 0.25 + Math.random() * 0.5, vy: 0.35 + Math.random() * 0.7, vz: (Math.random() - 0.5) * 0.3, s: 0.008 + Math.random() * 0.012, life: 2 + Math.random() * 2.5, r: 1, gC: 0.4, b: 0.08 }); }
    let n = 0; const A = this.a.array, B = this.bA.array, C = this.c.array, W = this.v.array;
    this.ps = this.ps.filter((p) => (p.t += dt / p.life) < 1);
    for (const p of this.ps) {
      p.vy -= p.g * dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; if (p.k === enum0.ember) { p.vx += Math.sin(p.t * 9 + p.rot) * dt * 0.7; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.floor && p.y < 0.02 && p.vy < 0) { p.y = 0.02; p.vy *= -0.4; p.vx *= 0.6; } p.s += p.grow * dt; if (p.k === enum0.ring || p.k === enum0.dust) p.grow *= Math.exp(-dt * 2.4);
      const o = n * 4; A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; A[o + 3] = p.s; B[o] = p.k; B[o + 1] = p.t; B[o + 2] = p.rot + (p.k === 1 ? p.t * 0.5 : 0); B[o + 3] = p.rot / 6.28; C[o] = p.r; C[o + 1] = p.gC; C[o + 2] = p.b; C[o + 3] = p.k === 1 ? 0.42 : 0.8; W[o] = p.vx; W[o + 1] = p.vy; W[o + 2] = p.vz; n++;
    }
    this.geo.instanceCount = n; for (const b of [this.a, this.bA, this.c, this.v]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; }
  }
}

/** Ribbon that follows the head of a mace. */
export class Trail {
  private pts: { a: THREE.Vector3; b: THREE.Vector3; w: number }[] = []; private geo = new THREE.BufferGeometry(); private N = 22; readonly col = { value: new THREE.Color('#ffb066') };
  constructor(scene: THREE.Scene) {
    const n = this.N; this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); this.geo.setAttribute('k', new THREE.BufferAttribute(new Float32Array(n * 4), 2)); const ix: number[] = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); this.geo.setIndex(ix);
    const m = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ uniforms: { c: this.col }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec2 k; varying vec2 v; void main(){v=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c; varying vec2 v; void main(){ float e=smoothstep(0.,.35,v.x)*smoothstep(1.,.75,v.x); float st=.45+.55*sin(v.x*46.+sin(v.x*17.)*2.); gl_FragColor=vec4(c*e*v.y*v.y*(.05+.55*smoothstep(.45,.9,v.x))*(.35+.65*st),1.);}' })); m.frustumCulled = false; m.renderOrder = 15; scene.add(m);
  }
  push(a: THREE.Vector3, b: THREE.Vector3, w: number): void { this.pts.unshift({ a: a.clone(), b: b.clone(), w }); if (this.pts.length > this.N) this.pts.pop(); const P = this.geo.getAttribute('position') as THREE.BufferAttribute, K = this.geo.getAttribute('k') as THREE.BufferAttribute; for (let i = 0; i < this.N; i++) { const p = this.pts[Math.min(i, this.pts.length - 1)]!, f = p.w * Math.max(0, 1 - i / (this.N - 1)) ** 1.6; P.setXYZ(i * 2, p.a.x, p.a.y, p.a.z); P.setXYZ(i * 2 + 1, p.b.x, p.b.y, p.b.z); K.setXY(i * 2, 0, f); K.setXY(i * 2 + 1, 1, f); } P.needsUpdate = K.needsUpdate = true; }
  clear(): void { this.pts.length = 0; }
}
