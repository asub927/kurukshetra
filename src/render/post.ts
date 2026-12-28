import * as THREE from 'three';
const VS = 'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
const mat = (u: Record<string, THREE.IUniform>, f: string) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false });

/** Multisampled HDR scene, five-level bloom, then tone map and grade in one pass. */
export class Post {
  private rt: THREE.WebGLRenderTarget; private mips: THREE.WebGLRenderTarget[] = []; private mesh = new THREE.Mesh(tri); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private sc = new THREE.Scene();
  private down = mat({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, 'uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 v; vec3 s(vec2 o){vec3 c=min(texture2D(t,v+o*px).rgb,vec3(18.)); if(first>.5){float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.95,2.2,l);} return c;} void main(){vec3 c=s(vec2(0.))*.25+(s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.)))*.125+(s(vec2(2.,0.))+s(vec2(-2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.0625; gl_FragColor=vec4(c,1.);}');
  private up = mat({ t: { value: null }, px: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform vec2 px; varying vec2 v; void main(){vec3 c=vec3(0.); for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){float w=(i==0?2.:1.)*(j==0?2.:1.); c+=texture2D(t,v+vec2(float(i),float(j))*px*1.4).rgb*w;} gl_FragColor=vec4(c/16.*.8,1.);}');
  readonly out = mat({ t: { value: null }, b: { value: null }, time: { value: 0 }, ab: { value: 0 }, sat: { value: 1 }, white: { value: 0 }, dark: { value: 0 }, vig: { value: 1 }, warm: { value: 0 }, c: { value: new THREE.Vector2(0.5, 0.5) }, rad: { value: 0 } }, /* glsl */`
    uniform sampler2D t,b; uniform float time,ab,sat,white,dark,vig,warm,rad; uniform vec2 c; varying vec2 v;
    vec3 aces(vec3 x){ const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(o*x,0.,1.);}
    void main(){ vec2 d=v-.5; vec3 h; if(ab>.0005){ h=vec3(texture2D(t,v-d*ab).r,texture2D(t,v).g,texture2D(t,v+d*ab).b);} else h=texture2D(t,v).rgb;
      if(rad>.002){ vec3 s=h; for(int i=1;i<6;i++) s+=texture2D(t,mix(v,c,float(i)*rad*.012)).rgb; h=s/6.; }
      h+=texture2D(b,v).rgb*.34; float l=dot(h,vec3(.21,.72,.07)); h=mix(vec3(l),h,sat); h*=mix(vec3(1.),vec3(1.22,.9,.72),warm);
      h=aces(h*1.62); l=dot(h,vec3(.21,.72,.07)); h=mix(h,h*vec3(.86,.96,1.16),(1.-smoothstep(0.,.35,l))*.55); h=mix(h,h*vec3(1.06,1.,.92),smoothstep(.4,1.,l));
      h*=1.-vig*smoothstep(.28,.95,length(d*vec2(1.,.82)))*.72; h=pow(h,vec3(1./2.2)); h=mix(h,h*h*(3.-2.*h),.22);
      float g=fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5; h+=g*.022*(1.-l*.6); h=mix(h,vec3(1.,.93,.82),white); h*=1.-dark; gl_FragColor=vec4(h,1.);}`);
  constructor(w: number, h: number, samples: number) { this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }); for (let i = 0; i < 5; i++) this.mips.push(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })); this.sc.add(this.mesh); this.mesh.frustumCulled = false; this.size(w, h); }
  size(w: number, h: number): void { this.rt.setSize(w, h); this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); }
  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.mesh.material = m; r.setRenderTarget(to); r.render(this.sc, this.cam); }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, dt: number): void {
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); const ac = r.autoClear; r.autoClear = false;
    let src: THREE.WebGLRenderTarget = this.rt; this.mips.forEach((m, i) => { this.down.uniforms['t']!.value = src.texture; this.down.uniforms['px']!.value.set(1 / src.width, 1 / src.height); this.down.uniforms['first']!.value = i ? 0 : 1; this.pass(r, this.down, m); src = m; });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]!; this.up.uniforms['t']!.value = s.texture; this.up.uniforms['px']!.value.set(1 / s.width, 1 / s.height); this.pass(r, this.up, this.mips[i - 1]!); }
    const u = this.out.uniforms; u['t']!.value = this.rt.texture; u['b']!.value = this.mips[0]!.texture; u['time']!.value += dt; this.pass(r, this.out, null); r.autoClear = ac;
  }
}
