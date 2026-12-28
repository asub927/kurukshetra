import * as THREE from 'three';
import { Character, decodeB64 } from './render/character.ts';
import { CharMaterials, pending } from './render/materials.ts';
const q = new URLSearchParams(location.search);
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight, false); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
const s = new THREE.Scene(); s.background = new THREE.Color('#2a2430');
const env = await (await fetch('./data/env.json')).json(); const e = decodeB64(env.data);
const f = new Float32Array(env.w * env.h * 4); for (let i = 0; i < env.w * env.h; i++) { const k = 2 ** (e[i * 4 + 3]! - 128) / 255; for (let j = 0; j < 3; j++) f[i * 4 + j] = e[i * 4 + j]! * k; f[i * 4 + 3] = 1; }
const et = new THREE.DataTexture(f, env.w, env.h, THREE.RGBAFormat, THREE.FloatType); et.mapping = THREE.EquirectangularReflectionMapping; et.flipY = true; et.magFilter = et.minFilter = THREE.LinearFilter; et.needsUpdate = true;
s.environment = new THREE.PMREMGenerator(r).fromEquirectangular(et).texture; s.environmentIntensity = 0.7;
const sun = new THREE.DirectionalLight('#ffb27a', 4); sun.position.set(3, 3.5, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -2.5; sun.shadow.camera.right = 2.5; sun.shadow.camera.top = 2.5; sun.shadow.camera.bottom = -2.5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; s.add(sun);
const names = (q.get('c') ?? 'bhima').split(',');
let first: Character | null = null;
for (let i = 0; i < names.length; i++) {
  const m = new CharMaterials(names[i]!); const c = new Character(await (await fetch(`./data/${names[i]}.json`)).json(), m); first ??= c;
  c.root.position.x = (i - (names.length - 1) / 2) * 1.35; c.root.rotation.y = Number(q.get('ry') ?? 0); c.setGrip(1, 1); s.add(c.root);
}
const cam = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 30), innerWidth / innerHeight, 0.05, 50);
const [cx, cy, cz, ty] = (q.get('cam') ?? '0,1.1,5,1.0').split(',').map(Number); cam.position.set(cx!, cy!, cz!); cam.lookAt(Number(q.get('tx') ?? 0), ty!, 0);
const wait = () => { if (pending > 0) { setTimeout(wait, 100); return; } r.render(s, cam); (window as unknown as { ready: boolean }).ready = true; }; wait();
