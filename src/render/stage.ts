import * as THREE from 'three';
import { decodeB64 } from './character.ts';
import { tex } from './materials.ts';

export const SHORE = -4.6, WATER_Y = -0.22, BACK_Z = -70, BACK_W = 150, BACK_H = BACK_W * 0.5625, HORIZON = 0.383, EYE = 1.35;
const NOISE = /* glsl */`
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n2(p);p=p*2.03+17.1;a*=.5;}return s;}`;
export const NOISE_GLSL = NOISE;

function rng(seed: number): () => number { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export class Stage {
  readonly group = new THREE.Group(); readonly key: THREE.DirectionalLight; readonly rim: THREE.DirectionalLight; readonly fires: { light: THREE.PointLight; mesh: THREE.Mesh; base: number }[] = [];
  readonly time = { value: 0 }; readonly gust = { value: 0 }; readonly flash = { value: 0 }; readonly env: THREE.Texture;

  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, envJson: { w: number; h: number; data: string }) {
    const e = decodeB64(envJson.data), f = new Float32Array(envJson.w * envJson.h * 4);
    for (let i = 0; i < envJson.w * envJson.h; i++) { const k = 2 ** (e[i * 4 + 3]! - 128) / 255; for (let j = 0; j < 3; j++) f[i * 4 + j] = Math.min(40, e[i * 4 + j]! * k); f[i * 4 + 3] = 1; }
    const et = new THREE.DataTexture(f, envJson.w, envJson.h, THREE.RGBAFormat, THREE.FloatType); et.mapping = THREE.EquirectangularReflectionMapping; et.flipY = true; et.magFilter = et.minFilter = THREE.LinearFilter; et.needsUpdate = true;
    const pm = new THREE.PMREMGenerator(r); this.env = pm.fromEquirectangular(et).texture; pm.dispose(); et.dispose();
    scene.environment = this.env; scene.environmentIntensity = 0.55; scene.environmentRotation.set(0, Math.PI * 0.75, 0);
    scene.fog = new THREE.FogExp2('#3a2529', 0.012); scene.background = new THREE.Color('#1a1418');
    this.key = new THREE.DirectionalLight('#ffc391', 3.1); this.key.position.set(-3.4, 5.2, 5.2); this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.bias = -0.0005; this.key.shadow.normalBias = 0.014; this.key.shadow.radius = 3;
    const c = this.key.shadow.camera; c.left = -5; c.right = 5; c.top = 3.6; c.bottom = -3.2; c.near = 1; c.far = 16;
    this.rim = new THREE.DirectionalLight('#ff6a2c', 4.2); this.rim.position.set(4, 2.4, -8);
    const cool = new THREE.DirectionalLight('#5a78b0', 1.0); cool.position.set(-6, 3.5, -5);
    this.group.add(this.key, this.key.target, this.rim, cool, new THREE.HemisphereLight('#7a7f9a', '#3a2218', 0.55)); scene.add(this.group);
    this.sky(); this.water(); this.ground(); this.reeds(); this.props(); this.fire(-4.7, -2.6); this.fire(4.9, -2.75); this.haze();
  }

  private sky(): void {
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: tex('backdrop.jpg', true, false) }, time: this.time, flash: this.flash }, depthWrite: false, vertexShader: 'varying vec2 v; void main(){v=vec2(uv.x,uv.y*1.8);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D t; uniform float time,flash; varying vec2 v; ${NOISE} void main(){ vec2 u=v; u.x=1.-abs(mod(u.x,2.)-1.); u.x=clamp(u.x,.003,.997); u.y=min(u.y,1.994-u.y); float up=smoothstep(.42,.7,u.y); u+=up*(vec2(fbm(v*5.+time*.012),fbm(v*5.+9.-time*.01))-.47)*.02; vec3 c=texture2D(t,u).rgb; float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,1.12); c+=c*smoothstep(.35,1.,c.r)*1.7; c+=vec3(.55,.62,.9)*flash*(.25+fbm(v*6.))*smoothstep(.38,.9,v.y); gl_FragColor=vec4(c*1.15,1.);}` });
    const g = new THREE.PlaneGeometry(1, BACK_H * 1.8, 120, 1), p = g.getAttribute('position'), uv = g.getAttribute('uv'), R = -BACK_Z; for (let i = 0; i < p.count; i++) { const a = p.getX(i) * 5.8; p.setX(i, R * Math.sin(a)); p.setZ(i, -R * Math.cos(a)); uv.setX(i, 0.5 + (a * R) / BACK_W); }
    const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.position.set(0, EYE + BACK_H * (0.9 - HORIZON), 0); s.renderOrder = -10; this.group.add(s);
  }

  /** The lake reflects the painted sky by intersecting each mirrored ray with the backdrop plane. */
  private water(): void {
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: tex('backdrop.jpg', true, false) }, time: this.time, flash: this.flash }, vertexShader: 'varying vec3 w; void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `uniform sampler2D t; uniform float time,flash; varying vec3 w; ${NOISE}
      void main(){ vec3 V=normalize(w-cameraPosition); float far=clamp((-w.z-4.)/50.,0.,1.); vec2 q=w.xz*vec2(.9,2.2);
        float e=.12; float a=fbm(q+time*vec2(.12,.25)),b=fbm(q+vec2(e,0.)+time*vec2(.12,.25)),c=fbm(q+vec2(0.,e)+time*vec2(.12,.25));
        float rp=mix(.16,.05,far); vec3 N=normalize(vec3((a-b)/e*rp,1.,(a-c)/e*rp)); vec3 R=reflect(V,N); R.y=abs(R.y)+.004; float k=(${BACK_Z.toFixed(1)}-w.z)/min(R.z,-.05); vec3 h=w+R*k;
        vec2 u=vec2(h.x/${BACK_W.toFixed(1)}+.5,(h.y-${EYE})/${BACK_H.toFixed(2)}+${HORIZON}); u.x=1.-abs(mod(u.x,2.)-1.); vec3 s=texture2D(t,clamp(u,vec2(.002),vec2(.998))).rgb; s+=s*smoothstep(.35,1.,s.r)*1.5+vec3(.3,.35,.5)*flash*.4;
        float fr=.1+.9*pow(1.-clamp(-V.y*1.0,0.,1.),4.); vec3 deep=vec3(.018,.022,.03); vec3 col=mix(deep,s,clamp(fr,0.,1.)*.95);
        float edge=smoothstep(2.2,0.,-(w.z-(${SHORE.toFixed(1)}))-.1+fbm(w.xz*1.4)*.7); float foam=smoothstep(.62,.7,fbm(vec2(w.x*2.2,w.z*5.-time*.35)))*edge; col=mix(col,vec3(.36,.27,.23),foam*.35); col=mix(col,vec3(.05,.035,.028),edge*.55);
        col+=vec3(1.,.45,.16)*pow(max(0.,1.-abs(h.x-23.)/9.),3.)*smoothstep(.52,.75,a+.12*n2(q*6.+time))*.55*far; gl_FragColor=vec4(col,1.);}` });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(500, 68, 1, 1), m); g.rotation.x = -Math.PI / 2; g.position.set(0, WATER_Y, SHORE + 1.2 - 34); this.group.add(g);
  }

  heightAt(x: number, z: number): number {
    const arena = Math.max(0, 1 - Math.max(Math.abs(x) / 7.5, Math.abs(z) / 1.6) ** 4); const w = Math.sin(x * 0.9 + z) * 0.05 + Math.sin(x * 2.3 - z * 1.7) * 0.025 + Math.sin(z * 1.1 + 2) * 0.05;
    const edge = SHORE + Math.sin(x * 0.55) * 0.35 + Math.sin(x * 1.7) * 0.14, d = z - edge; const slope = d < 1.2 ? -((1.2 - d) ** 1.5) * 0.17 : 0; return w * (1 - arena) + slope + Math.max(0, z - 3) * -0.03;
  }
  private ground(): void {
    const g = new THREE.PlaneGeometry(36, 14, 150, 70); g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.5); const p = g.getAttribute('position') as THREE.BufferAttribute, uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { p.setY(i, this.heightAt(p.getX(i), p.getZ(i))); uv.setXY(i, p.getX(i) / 2.6, p.getZ(i) / 2.6); } g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ map: tex('ground_d.jpg', true), normalMap: tex('ground_n.jpg'), roughnessMap: tex('ground_r.jpg'), roughness: 1, envMapIntensity: 0.45 }); m.normalScale.set(1.3, 1.3);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tD: { value: tex('dirt_d.jpg', true) }, tDn: { value: tex('dirt_n.jpg') } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D tD,tDn; float gW,gM; ${NOISE}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          gM=smoothstep(.38,.62,fbm(vW.xz*.55)+.18-smoothstep(1.2,3.4,abs(vW.z+.1))*.25); vec3 dd=texture2D(tD,vMapUv*.83).rgb; diffuseColor.rgb=mix(diffuseColor.rgb,dd*1.05,gM);
          gW=smoothstep(${(SHORE + 2.3).toFixed(2)},${(SHORE + 0.5).toFixed(2)},vW.z+(fbm(vW.xz*1.3)-.5)*1.6); float pud=smoothstep(.66,.8,fbm(vW.xz*.8+40.))*(1.-smoothstep(3.,5.,vW.z)); gW=max(gW,pud*.6);
          diffuseColor.rgb*=mix(1.,.34,gW)*mix(.72,1.1,fbm(vW.xz*.35+7.)); diffuseColor.rgb*=vec3(.47,.43,.33);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(max(roughnessFactor,.62),.3,gW*.9);')
        .replace('#include <normal_fragment_maps>', 'vec3 mb=mix(texture2D(normalMap,vNormalMapUv).xyz,texture2D(tDn,vNormalMapUv*.83).xyz,gM)*2.-1.; mb.xy*=normalScale*mix(1.,.12,gW); normal=normalize(tbn*mb);');
    };
    const q = new THREE.Mesh(g, m); q.receiveShadow = true; this.group.add(q);
  }

  private wind(m: THREE.Material, amp: string): void {
    m.onBeforeCompile = (s) => { s.uniforms['time'] = this.time; s.uniforms['gust'] = this.gust; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time,gust;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 o_=vec3(0.); \n#ifdef USE_INSTANCING\n o_=instanceMatrix[3].xyz;\n#endif\n ${amp} }`); };
  }
  private reeds(): void {
    const R = rng(5), n = 1500, g = new THREE.PlaneGeometry(0.03, 1, 1, 5); g.translate(0, 0.5, 0); const p = g.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y * 0.85)); p.setZ(i, y * y * 0.18); } g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: '#6b6a36', side: THREE.DoubleSide, roughness: 0.75 }); this.wind(m, 'float w_=position.y*position.y; transformed.x+=w_*(sin(time*1.7+o_.x*1.3+o_.z)*.09+sin(time*4.1+o_.x*5.)*.025+gust*.25);');
    const im = new THREE.InstancedMesh(g, m, n), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const cl = Math.floor(R() * 13), cx = -13 + cl * 2.15 + Math.sin(cl * 7) * 0.8, x = cx + (R() + R() - 1) * 1.0, z = SHORE - 0.1 + (R() - 0.35) * 0.8 + Math.sin(cl * 3) * 0.2; o.position.set(x, Math.max(-0.5, this.heightAt(x, z)) - 0.03, z); o.rotation.set((R() - 0.5) * 0.3, R() * 6.28, (R() - 0.5) * 0.35); const h = 0.5 + R() * 0.95; o.scale.set(1 + R(), h, h); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHSL(0.12 + R() * 0.06, 0.35 + R() * 0.2, 0.16 + R() * 0.16)); }
    this.group.add(im);
    const gn = 2600, gg = g.clone(); gg.scale(0.5, 0.16, 0.6); const gi = new THREE.InstancedMesh(gg, m, gn);
    for (let i = 0; i < gn; i++) { const x = (R() - 0.5) * 26; let z = R() < 0.72 ? -1.7 - R() * 2.6 : 1.9 + R() * 2.4; z += Math.sin(x * 2) * 0.3; o.position.set(x, this.heightAt(x, z) - 0.01, z); o.rotation.set((R() - 0.5) * 0.8, R() * 6.28, (R() - 0.5) * 0.8); o.scale.setScalar(0.6 + R() * 1.1); o.updateMatrix(); gi.setMatrixAt(i, o.matrix); gi.setColorAt(i, c.setHSL(0.1 + R() * 0.07, 0.3 + R() * 0.2, 0.14 + R() * 0.14)); }
    gi.receiveShadow = true; this.group.add(gi);
  }

  private props(): void {
    const R = rng(11), wood = new THREE.MeshStandardMaterial({ color: '#4a2f1d', roughness: 0.8, normalMap: tex('dirt_n.jpg') }), iron = new THREE.MeshStandardMaterial({ color: '#7b7470', roughness: 0.42, metalness: 0.95 }), gold = new THREE.MeshStandardMaterial({ color: '#c08a38', roughness: 0.38, metalness: 1, normalMap: tex('orn_n.jpg') });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, par: THREE.Object3D, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); q.castShadow = q.receiveShadow = true; par.add(q); return q; };
    const at = (x: number, z: number, dy = 0): THREE.Group => { const g = new THREE.Group(); g.position.set(x, this.heightAt(x, z) + dy, z); this.group.add(g); return g; };
    const wheel = (x: number, z: number, r: number, rx: number, ry: number, rz: number, miss: number, dy: number) => { const g = at(x, z, dy); g.rotation.set(rx, ry, rz); add(new THREE.TorusGeometry(r, 0.055, 8, 40, Math.PI * 2 * (1 - miss)), wood, g); add(new THREE.TorusGeometry(r + 0.045, 0.018, 6, 40, Math.PI * 2 * (1 - miss)), iron, g); add(new THREE.CylinderGeometry(0.11, 0.13, 0.26, 14), gold, g, 0, 0, 0, Math.PI / 2);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; if (a > 6.283 * (1 - miss) && i % 2) continue; const l = a > 6.283 * (1 - miss) ? r * 0.45 : r; add(new THREE.CylinderGeometry(0.02, 0.03, l, 6), wood, g, (Math.cos(a) * l) / 2, (Math.sin(a) * l) / 2, 0, 0, 0, a - Math.PI / 2); } };
    wheel(-3.1, -3.35, 0.62, -0.25, 0.35, 0.4, 0.2, 0.42); wheel(3.0, -3.7, 0.62, -1.25, 0.2, 0, 0, 0.16); wheel(6.9, -2.6, 0.7, -0.15, -0.6, 1, 0.12, 0.5);
    // wrecked chariot
    const ch = at(6.4, -3.5, 0.28); ch.rotation.set(0.1, -0.5, -0.24); add(new THREE.BoxGeometry(1.35, 0.1, 0.95), wood, ch); add(new THREE.BoxGeometry(1.35, 0.62, 0.06), gold, ch, 0, 0.34, -0.46, -0.1); add(new THREE.BoxGeometry(0.06, 0.55, 0.95), gold, ch, -0.66, 0.3, 0, 0, 0, 0.12); add(new THREE.CylinderGeometry(0.04, 0.05, 2.3, 8), wood, ch, 1.6, -0.05, 0, 0, 0, 1.45);
    // spears, arrows and shields left from the eighteen days
    for (let i = 0; i < 34; i++) { const x = (R() - 0.5) * 21, z = R() < 0.8 ? -2.0 - R() * 2.2 : 2.6 + R() * 0.9; if (z > 0 && Math.abs(x) < 5) continue; const big = R() < 0.3, l = big ? 2.0 : 0.72, g = at(x, z, -0.1); g.rotation.set((R() - 0.5) * 0.7, R() * 6, (R() - 0.5) * 0.7); add(new THREE.CylinderGeometry(big ? 0.017 : 0.007, big ? 0.02 : 0.007, l, 6), wood, g, 0, l / 2, 0); if (big && R() < 0.6) add(new THREE.ConeGeometry(0.045, 0.3, 4), iron, g, 0, l + 0.12, 0); else if (!big) for (let k = 0; k < 3; k++) add(new THREE.PlaneGeometry(0.05, 0.15), new THREE.MeshStandardMaterial({ color: '#b9a78c', side: THREE.DoubleSide, roughness: 1 }), g, 0, l - 0.08, 0, 0, (k * Math.PI) / 3); }
    const sh = (x: number, z: number, rx: number, rz: number) => { const g = at(x, z, 0.12); g.rotation.set(rx, 0, rz); add(new THREE.SphereGeometry(0.62, 28, 8, 0, 6.283, 0, 0.62), gold, g, 0, -0.45, 0); add(new THREE.TorusGeometry(0.36, 0.02, 6, 30), iron, g, 0, 0.055, 0, Math.PI / 2); }; sh(-1.6, -3.1, 0.5, 0.2); sh(1.7, -2.75, 0.15, -0.3); sh(-6.5, -2.3, 0.7, 0.4);
    // rocks
    const rk = new THREE.IcosahedronGeometry(1, 3), rp = rk.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < rp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(rp, i), k = 1 + 0.22 * Math.sin(v.x * 4 + 1) * Math.cos(v.y * 5) + 0.12 * Math.sin(v.z * 9 + v.x * 6); rp.setXYZ(i, v.x * k, v.y * k * 0.62, v.z * k); } rk.computeVertexNormals();
    const rm = new THREE.MeshStandardMaterial({ map: tex('dirt_d.jpg', true), normalMap: tex('dirt_n.jpg'), color: '#77706c', roughness: 0.75 }); for (let i = 0; i < 26; i++) { const x = (R() - 0.5) * 24, z = SHORE + 0.2 + R() * 0.9, s = 0.08 + R() * R() * 0.42; const q = add(rk, rm, this.group, x, this.heightAt(x, z) + s * 0.1, z, R(), R() * 6, 0); q.scale.setScalar(s); }
    // war banners
    const ban = (x: number, z: number, col: string, h: number, lean: number, emblem: number) => { const g = at(x, z, -0.1); g.rotation.z = lean; add(new THREE.CylinderGeometry(0.028, 0.035, h, 8), wood, g, 0, h / 2, 0); add(new THREE.SphereGeometry(0.075, 12, 8), gold, g, 0, h + 0.05, 0);
      const pg = new THREE.PlaneGeometry(1.25, 0.8, 22, 10); pg.translate(0.64, 0, 0); const m = new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.75 });
      m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { time: this.time, gust: this.gust }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time,gust; varying vec2 vB; varying float vF;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvB=uv; float a_=uv.x; float ph=position.x*4.2-time*4.4+${emblem.toFixed(1)}; vF=sin(ph)*a_; transformed.z+=sin(ph)*.13*a_+sin(ph*.5+position.y*3.)*.1*a_; transformed.y-=a_*a_*(.32-gust*.2)+sin(ph*.7)*.03*a_;`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vB; varying float vF; ${NOISE}`).replace('#include <map_fragment>', `#include <map_fragment>\nfloat tr_=vB.x+.22*fbm(vec2(vB.y*9.,${emblem.toFixed(1)})); if(tr_>1.02||fbm(vB*vec2(7.,5.)+${emblem.toFixed(1)})>.74) discard; vec2 c_=(vB-vec2(.42,.5))*vec2(1.56,1.); float r_=length(c_); float em=smoothstep(.012,.0,abs(r_-.24))+smoothstep(.17,.16,r_)*step(.5,fract(atan(c_.y,c_.x)*${emblem > 1 ? '1.27' : '1.91'}))+smoothstep(.045,.035,abs(abs(vB.y-.5)-.43)); diffuseColor.rgb=mix(diffuseColor.rgb*(.7+.4*fbm(vB*14.))*(1.+vF*.45),vec3(.62,.38,.1),clamp(em,0.,1.)*.75);`); };
      const q = new THREE.Mesh(pg, m); q.position.y = h - 0.5; q.castShadow = false; g.add(q); };
    ban(-6.1, -3.2, '#8a2408', 3.5, 0.07, 0.4); ban(5.6, -3.9, '#3a0a3c', 3.3, -0.12, 2.2); ban(-9.4, -3.9, '#7d4a10', 3.0, -0.2, 0.9); ban(9.6, -3.3, '#2a1040', 3.4, 0.1, 3.1);
  }

  private fire(x: number, z: number): void {
    const g = new THREE.Group(); g.position.set(x, this.heightAt(x, z), z); const br = new THREE.MeshStandardMaterial({ color: '#6b4524', metalness: 1, roughness: 0.45, normalMap: tex('orn_n.jpg') });
    const pts = [[0.0, 0.78], [0.2, 0.8], [0.33, 0.92], [0.37, 1.04], [0.34, 1.04], [0.29, 0.95]].map(([a, b]) => new THREE.Vector2(a, b)); const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), br); bowl.castShadow = true; g.add(bowl);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283, l = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.9, 6), br); l.position.set(Math.cos(a) * 0.23, 0.42, Math.sin(a) * 0.23); l.rotation.set(-Math.sin(a) * -0.14, 0, Math.cos(a) * -0.14 * -1); g.add(l); }
    const coal = new THREE.Mesh(new THREE.CircleGeometry(0.31, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.3, 0.2) })); coal.rotation.x = -Math.PI / 2; coal.position.y = 0.98; g.add(coal);
    const m = new THREE.ShaderMaterial({ uniforms: { time: this.time, s: { value: x } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 v; void main(){v=uv;vec4 c=modelViewMatrix*vec4(0.,position.y,0.,1.);c.x+=position.x;gl_Position=projectionMatrix*c;}',
      fragmentShader: `uniform float time,s; varying vec2 v; ${NOISE} void main(){ vec2 p=vec2((v.x-.5)*2.,v.y); float t=time*1.5+s; p.x+=(fbm(vec2(p.x*1.6,p.y*2.6-t*1.7))-.47)*1.1*p.y; float n=fbm(vec2(p.x*3.,p.y*2.6-t*2.4)); float w=.62*(1.-p.y*.85); float f=smoothstep(w,.0,abs(p.x))*smoothstep(1.,.12,p.y+(n-.35)*.75)*smoothstep(0.,.07,v.y); f=pow(f,1.35)*(.55+n); vec3 c=mix(vec3(1.4,.12,.01),vec3(3.4,1.35,.25),smoothstep(.12,.6,f)); c=mix(c,vec3(5.,3.6,1.5),smoothstep(.55,1.1,f)); gl_FragColor=vec4(c*f*1.25,1.);}` });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.25), m); fl.position.y = 1.55; fl.geometry.translate(0, 0, 0); fl.frustumCulled = false; g.add(fl);
    const l = new THREE.PointLight('#ff7a2a', 14, 9, 1.8); l.position.set(0, 1.6, 0.35); g.add(l); this.group.add(g); this.fires.push({ light: l, mesh: fl, base: 14 });
  }

  private haze(): void {
    const mk = (y: number, z: number, h: number, a: number, sp: number) => { const m = new THREE.ShaderMaterial({ uniforms: { time: this.time }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float time; varying vec2 v; ${NOISE} void main(){ float n=fbm(vec2(v.x*14.+time*${sp.toFixed(3)},v.y*2.2)); float a=smoothstep(.0,.35,v.y)*smoothstep(1.,.3,v.y)*smoothstep(.3,.75,n)*${a.toFixed(2)}; gl_FragColor=vec4(mix(vec3(.30,.17,.14),vec3(.75,.32,.14),v.x*.7),a);}` }); const q = new THREE.Mesh(new THREE.PlaneGeometry(50, h), m); q.position.set(0, y, z); q.renderOrder = 1; this.group.add(q); };
    mk(0.45, -5.6, 1.5, 0.5, 0.1); mk(0.9, -14, 3, 0.55, 0.05); mk(0.12, -2.4, 0.7, 0.22, 0.16);
  }

  update(dt: number, focusX: number): void {
    this.time.value += dt; const t = this.time.value; this.gust.value = Math.max(0, this.gust.value - dt * 1.6); this.flash.value *= Math.exp(-dt * 7);
    this.fires.forEach((f, i) => { f.light.intensity = f.base * (0.82 + 0.13 * Math.sin(t * 11 + i * 3) + 0.09 * Math.sin(t * 23.7 + i) + 0.06 * Math.sin(t * 5.1)); });
    this.key.target.position.set(focusX, 0.8, 0); this.key.position.set(focusX - 3.4, 6, 5.2);
  }
}
