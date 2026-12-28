import * as THREE from 'three';

const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
const cache = new Map<string, THREE.Texture>();
export let pending = 0;
export function tex(name: string, srgb = false, repeat = true): THREE.Texture {
  const key = name + srgb; let t = cache.get(key);
  if (!t) {
    pending++;
    t = loader.load(`./tex/${name}`, () => { pending--; }, undefined, () => { pending--; console.warn('texture failed', name); });
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8; cache.set(key, t);
  }
  return t;
}

export interface CharLook {
  skin: string; skinN?: string; skinTint?: string; brow: string;
  cloth: string; cloth2: string; border: string; zari: number; gold: string; gemA: string; gemB?: string; hair?: string; iron?: string;
}
export const LOOKS: Record<string, CharLook> = {
  bhima: { skin: 'skin_bhima.jpg', skinN: 'skin_bhima_n.jpg', brow: 'eyebrow009.png', cloth: '#b4470f', cloth2: '#6d2407', border: '#7a1408', zari: 0.25, gold: '#c98f3a', gemA: '#a80f0a' },
  duryodhana: { skin: 'skin_duryodhana.jpg', skinN: 'skin_duryodhana_n.jpg', brow: 'eyebrow002.png', cloth: '#5c0a2c', cloth2: '#2a0420', border: '#1f0a3a', zari: 1, gold: '#f0b64a', gemA: '#b00418' },
  krishna: { skin: 'skin_crowd.jpg', skinTint: '#3f6c96', brow: 'eyebrow002.png', cloth: '#d99a10', cloth2: '#a8660a', border: '#b0401a', zari: 1, gold: '#f0b64a', gemA: '#0a7a50' },
  arjuna: { skin: 'skin_crowd.jpg', skinTint: '#8a5a40', brow: 'eyebrow002.png', cloth: '#d8d2c0', cloth2: '#9a927e', border: '#234a8a', zari: 0.5, gold: '#e0a848', gemA: '#0a3ab0' },
  yudhishthira: { skin: 'skin_crowd.jpg', skinTint: '#b07c58', brow: 'eyebrow002.png', cloth: '#a87a30', cloth2: '#6a4818', border: '#6a1010', zari: 0.6, gold: '#e8b860', gemA: '#a01010' },
  balarama: { skin: 'skin_crowd.jpg', skinTint: '#d0a488', brow: 'eyebrow002.png', cloth: '#143a86', cloth2: '#0a1d4e', border: '#b88a20', zari: 1, gold: '#f0c060', gemA: '#3050c0' },
};

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
const COMMON = /* glsl */`
varying float vAo; varying vec3 vRest;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 o=vec2(37.,17.);
 #define H(a,b,c) h21(i.xy+vec2(a,b)+o*(i.z+c))
 return mix(mix(mix(H(0.,0.,0.),H(1.,0.,0.),f.x),mix(H(0.,1.,0.),H(1.,1.,0.),f.x),f.y),mix(mix(H(0.,0.,1.),H(1.,0.,1.),f.x),mix(H(0.,1.,1.),H(1.,1.,1.),f.x),f.y),f.z);}
uniform float uHurt, uDust, uGlow; uniform vec3 uGlowC; uniform float uRimK; uniform vec3 uRimC;`;

/** Shared shader additions: baked occlusion, rim light, power glow, grime and wounds. */
function patch(m: THREE.Material, u: Record<string, THREE.IUniform>, frag: { map?: string; rough?: string; normal?: string; light?: string; decl?: string } = {}): void {
  m.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aov; varying float vAo; varying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo=aov; vRest=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON + (frag.decl ?? ''))
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (frag.map ?? ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (frag.rough ?? ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (frag.normal ?? ''))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + (frag.light ?? ''))
      .replace('#include <aomap_fragment>', /* glsl */`
        float ao_ = mix(1.0, vAo, 0.92); reflectedLight.indirectDiffuse *= ao_*ao_; reflectedLight.indirectSpecular *= ao_*mix(.4,1.,vAo);
        reflectedLight.directDiffuse *= mix(0.55,1.0,smoothstep(.1,.75,vAo)); reflectedLight.directSpecular *= smoothstep(.05,.6,vAo);
        { vec3 V_=normalize(vViewPosition); float fr_=pow(1.-saturate(dot(V_,normal)),3.2); reflectedLight.directSpecular += uRimC*fr_*uRimK*vAo*(.35+.65*smoothstep(-.3,.8,normal.y)); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 V_=normalize(vViewPosition); float fr_=pow(1.-saturate(abs(dot(V_,normal))),2.); totalEmissiveRadiance += uGlowC*uGlow*(.05+fr_*1.6); }');
  };
  m.customProgramCacheKey = () => JSON.stringify(frag);
}

export class CharMaterials {
  readonly u = {
    uHurt: { value: 0 }, uDust: { value: 0.25 }, uGlow: { value: 0 }, uGlowC: { value: new THREE.Color('#ff7a1a') },
    uRimK: { value: 0.9 }, uRimC: { value: new THREE.Color('#ff9a55') },
  };
  private m = new Map<string, THREE.Material>();
  readonly look: CharLook;
  constructor(name: string) {
    const L = this.look = LOOKS[name]!; const u = this.u;
    const skin = new THREE.MeshPhysicalMaterial({
      map: tex(L.skin, true), color: L.skinTint ? new THREE.Color(L.skinTint).multiplyScalar(1.5) : new THREE.Color('#ffffff'), roughness: 0.5, metalness: 0,
      specularIntensity: 0.9, clearcoat: 0.18, clearcoatRoughness: 0.32,
    });
    if (L.skinN) { skin.normalMap = tex(L.skinN); skin.normalScale.set(0.75, 0.75); }
    patch(skin, u, {
      map: /* glsl */`
        float n1=vn(vRest*26.), n2=vn(vRest*75.), n3=vn(vRest*190.);
        float du=smoothstep(.35,.95,n1*.6+n2*.35+(1.-smoothstep(.0,1.1,vRest.y))*.5)*uDust;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.155,.10),du*.6);
        float w=smoothstep(1.02-uHurt*.42,1.08-uHurt*.42,n1*.62+n2*.38+.12*n3);
        float br=smoothstep(.95-uHurt*.42,1.12-uHurt*.42,n1*.7+n2*.3+.1);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.34,.36),br*step(.02,uHurt)*.8);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.008,.006),w*step(.02,uHurt)*.9);`,
      rough: /* glsl */`float sw=vn(vRest*140.)*.6+vn(vRest*48.)*.4; roughnessFactor=mix(.40,.62,smoothstep(.3,.7,sw)); roughnessFactor=mix(roughnessFactor,.9,du*.8); roughnessFactor=mix(roughnessFactor,.22,w*step(.02,uHurt));`,
      // Cheap subsurface: light bleeds red past the terminator.
      light: /* glsl */`
        #if NUM_DIR_LIGHTS > 0
        { vec3 l=directionalLights[0].direction; float nl=dot(normal,l); float wr=smoothstep(-.45,.35,nl)*(1.-smoothstep(.0,.55,nl)); reflectedLight.directDiffuse += directionalLights[0].color*diffuseColor.rgb*vec3(.26,.07,.035)*wr*.45; }
        #endif`,
    });
    this.m.set('skin', skin);
    this.m.set('eye', this.simple(new THREE.MeshPhysicalMaterial({ map: tex('eye.png', true), alphaTest: 0.5, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03, color: '#cdbfb6' })));
    const alpha = (t: string, col: string, cut: number, two = true) => {
      const a = new THREE.MeshStandardMaterial({ map: tex(t, true, false), color: col, roughness: 0.55, alphaTest: cut, side: two ? THREE.DoubleSide : THREE.FrontSide }); a.alphaToCoverage = true; patch(a, { ...u, uRimK: { value: 0.12 } }, { map: 'diffuseColor.rgb*=.75+.5*h21(vec2(floor(vMapUv.x*420.),1.));', rough: 'roughnessFactor=.42+.35*h21(vec2(floor(vMapUv.x*300.),7.));' }); return a;
    };
    this.m.set('brow', this.blend(L.brow)); this.m.set('lash', this.blend('eyelashes01.png'));
    this.m.set('hair', alpha('hair.png', L.hair ?? '#8a7468', 0.42)); this.m.set('beard', alpha('beard.png', '#4a3a32', 0.22)); (this.m.get('beard') as THREE.MeshStandardMaterial).envMapIntensity = 0.25;
    const gold = (c: string, rough: number, gem: boolean, cav = 0.85): THREE.Material => {
      const g = new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: rough, normalMap: tex('orn_n.jpg'), envMapIntensity: 1.25 }); g.normalScale.set(1.5, 1.5);
      patch(g, { ...u, tM: { value: tex('orn_m.jpg') }, uGem: { value: new THREE.Color(L.gemA) } }, {
        decl: 'uniform sampler2D tM; uniform vec3 uGem;',
        map: /* glsl */`vec3 om=texture2D(tM,vNormalMapUv).rgb; float cv=smoothstep(.12,.85,om.r); float wear=vn(vRest*34.); diffuseColor.rgb*=mix(${(1 - cav).toFixed(2)},1.08,cv)*mix(.72,1.06,wear); float gm=${gem ? 'om.g' : '0.'}; diffuseColor.rgb=mix(diffuseColor.rgb,uGem,gm);`,
        rough: /* glsl */`roughnessFactor=mix(roughnessFactor+.3,roughnessFactor,cv)+ (wear-.5)*.16; roughnessFactor=mix(roughnessFactor,.12,gm);`,
        normal: '',
      });
      const k = g.customProgramCacheKey(); g.customProgramCacheKey = () => k + gem + cav; return g;
    };
    this.m.set('gold', gold(L.gold, 0.3, true)); this.m.set('gold2', gold('#e8a838', 0.26, true)); this.m.set('iron', gold('#6d6660', 0.38, false, 0.9));
    this.m.set('gem', this.simple(new THREE.MeshPhysicalMaterial({ color: L.gemA, roughness: 0.08, metalness: 0.1, clearcoat: 1, emissive: L.gemA, emissiveIntensity: 0.25 })));
    this.m.set('pearl', this.simple(new THREE.MeshPhysicalMaterial({ color: '#efe2cc', roughness: 0.28, clearcoat: 0.8, sheen: 0.6, sheenColor: new THREE.Color('#ffd0e0') })));
    this.m.set('rudra', this.simple(new THREE.MeshStandardMaterial({ color: '#4a1d0c', roughness: 0.62 }), 'normal=normalize(normal+(vec3(vn(vRest*620.),vn(vRest*620.+9.),vn(vRest*620.+21.))-.5)*1.1);'));
    const leather = new THREE.MeshStandardMaterial({ color: '#4a2615', roughness: 0.62, normalMap: tex('orn_n.jpg') }); leather.normalScale.set(0.55, 0.55);
    patch(leather, { ...u, tM: { value: tex('orn_m.jpg') } }, { decl: 'uniform sampler2D tM;', map: 'float cv=texture2D(tM,vNormalMapUv).r; diffuseColor.rgb*=mix(.35,1.35,cv)*mix(.7,1.15,vn(vRest*60.));', rough: 'roughnessFactor=mix(.85,.45,cv);' });
    this.m.set('leather', leather);
    this.m.set('cloth', this.cloth(false)); this.m.set('drape', this.cloth(true));
  }
  private blend(t: string): THREE.Material { return this.simple(new THREE.MeshStandardMaterial({ map: tex(t, true, false), transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); }
  private simple(m: THREE.MeshStandardMaterial, normal = ''): THREE.Material { patch(m, this.u, { normal }); return m; }
  /** Silk: woven zari motif, gold border at the hem, soft sheen. v runs 0 at hem to 1 at waist. */
  private cloth(drape: boolean): THREE.Material {
    const L = this.look;
    const c = new THREE.MeshPhysicalMaterial({ color: L.cloth, roughness: 0.62, side: THREE.DoubleSide, sheen: 1, sheenRoughness: 0.38, sheenColor: new THREE.Color(L.cloth).lerp(new THREE.Color('#ffb070'), 0.35).multiplyScalar(0.55) });
    c.defines = { ...c.defines, USE_UV: '' };
    patch(c, { ...this.u, tB: { value: tex('brocade.jpg') }, tN: { value: tex('orn_n.jpg') }, tM: { value: tex('orn_m.jpg') }, uC2: { value: new THREE.Color(L.cloth2) }, uBd: { value: new THREE.Color(L.border) }, uZ: { value: L.zari }, uAu: { value: new THREE.Color(L.gold) } }, {
      decl: 'uniform sampler2D tB,tN,tM; uniform vec3 uC2,uBd,uAu; uniform float uZ;',
      map: /* glsl */`
        vec2 cu=vUv*vec2(${drape ? '1.0,1.5' : '1.3,2.9'}); float br=texture2D(tB,cu*.8).r*uZ;
        float bd=1.-smoothstep(.115,.12,vUv.y); vec2 bu=vec2(vUv.x*3.,1.-(.25+.295*(1.-clamp(vUv.y/.115,0.,1.)))); float bz=smoothstep(.42,.8,texture2D(tM,bu).r)*bd;
        float ln=smoothstep(.004,.0,abs(vUv.y-.128))+smoothstep(.004,.0,abs(vUv.y-.142)); br*=1.-bd;
        float wv=.86+.14*sin(vUv.x*900.)*sin(vUv.y*1200.);
        diffuseColor.rgb=mix(uC2,diffuseColor.rgb,smoothstep(.15,.95,vAo))*wv; diffuseColor.rgb=mix(diffuseColor.rgb,uBd,bd);
        float au=clamp(max(max(br*.62,bz),ln),0.,1.); diffuseColor.rgb=mix(diffuseColor.rgb,uAu,au);
        float du=smoothstep(.75,.0,vRest.y+vn(vRest*18.)*.35)*uDust; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.13,.085),du*.75);`,
      rough: 'roughnessFactor=mix(roughnessFactor,.36,au); metalnessFactor_=au*.85;',
      normal: '',
    });
    const f = c.onBeforeCompile;
    c.onBeforeCompile = (s, r) => { f.call(c, s, r); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float metalnessFactor_=0.;\n#include <roughnessmap_fragment>').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=metalnessFactor_;'); };
    const k = c.customProgramCacheKey(); c.customProgramCacheKey = () => k + drape;
    return c;
  }
  get(n: string): THREE.Material { return this.m.get(n) ?? this.m.get('gold')!; }
}
