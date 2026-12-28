import * as THREE from 'three';
import { Character } from './render/character.ts';
import { CharMaterials, pending } from './render/materials.ts';
import { AnimLibrary, Pose, Rig, samplePose } from './anim/animator.ts';
const q = new URLSearchParams(location.search), names = (q.get('clip') ?? 'idle').split(','), n = Number(q.get('n') ?? 10);
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight, false); r.autoClear = false; r.toneMapping = THREE.ACESFilmicToneMapping;
const s = new THREE.Scene(); s.background = new THREE.Color('#4a4550'); s.add(new THREE.HemisphereLight('#ffe0c0', '#554', 2.2)); const sun = new THREE.DirectionalLight('#ffd0a0', 3); sun.position.set(-2, 4, 4); s.add(sun, new THREE.GridHelper(8, 16));
const who = q.get('c') ?? 'bhima', c = new Character(await (await fetch(`./data/${who}.json`)).json(), new CharMaterials(who));
const lib = new AnimLibrary(await (await fetch('./data/anim.json')).json()), rig = new Rig(c, lib), g = new THREE.Group(); g.add(c.root); c.root.rotation.y = Math.PI / 2; if (q.get('mir')) g.scale.x = -1; s.add(g);
const cols = n, W = innerWidth / cols, H = innerHeight / names.length, cam = new THREE.PerspectiveCamera(32, W / H, 0.05, 50); cam.position.set(0, 1.35, 6.0); cam.lookAt(0, 1.12, 0); r.setScissorTest(true); r.clear();
const wait = () => { if (pending > 0) { setTimeout(wait, 100); return; }
  names.forEach((nm, row) => { const cl = lib.get(nm), p = new Pose(lib.bones.length);
    for (let i = 0; i < n; i++) { const f = nm && cl.hit ? (i / (n - 1) < 0.5 ? (cl.hit * i) / Math.floor((n - 1) / 2) : cl.hit + ((cl.n - 1 - cl.hit) * (i - Math.floor((n - 1) / 2))) / (n - 1 - Math.floor((n - 1) / 2))) : (i / (n - 1)) * (cl.n - 1);
      samplePose({ ...cl, loop: 0 }, f, p); rig.apply(p); c.setGrip(1, 1); rig.leftHandToHaft(cl.two, cl.back); g.position.x = cl.root[Math.round(f)]! * g.scale.x;
      r.setViewport(i * W, innerHeight - (row + 1) * H, W, H); r.setScissor(i * W, innerHeight - (row + 1) * H, W, H); r.render(s, cam); } });
  (window as unknown as { ready: boolean }).ready = true; }; wait();
