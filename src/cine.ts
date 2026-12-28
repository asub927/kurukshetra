import * as THREE from 'three';
import type { Actor } from './render/actor.ts';
import type { Fx } from './render/fx.ts';
import type { Stage } from './render/stage.ts';
import type { Sound, Line } from './audio/sound.ts';

export interface World { bhima: Actor; dury: Actor; crowd: Map<string, Actor>; fx: Fx; stage: Stage; sound: Sound; cam: Cam; caption: (s: string, who?: string) => void; post: { white: THREE.IUniform; sat: THREE.IUniform; rad: THREE.IUniform; dark: THREE.IUniform } }
export class Cam {
  readonly cam: THREE.PerspectiveCamera; readonly pos = new THREE.Vector3(0, 1.4, 6); readonly look = new THREE.Vector3(0, 1.1, 0); fov = 33; trauma = 0; roll = 0; private t = 0;
  constructor(c: THREE.PerspectiveCamera) { this.cam = c; }
  shake(x: number): void { this.trauma = Math.min(1, this.trauma + x); }
  set(px: number, py: number, pz: number, lx: number, ly: number, lz: number, fov: number): void { this.pos.set(px, py, pz); this.look.set(lx, ly, lz); this.fov = fov; }
  apply(dt: number): void {
    this.t += dt; this.trauma = Math.max(0, this.trauma - dt * 1.7); const s = this.trauma ** 2, n = (a: number) => Math.sin(this.t * 31 + a * 7) * 0.5 + Math.sin(this.t * 53 + a * 13) * 0.3 + Math.sin(this.t * 17 + a) * 0.2, c = this.cam;
    c.position.copy(this.pos); c.position.x += n(1) * s * 0.17; c.position.y = Math.max(0.12, c.position.y + n(2) * s * 0.14); c.lookAt(this.look.x + n(3) * s * 0.07, this.look.y + n(4) * s * 0.07, this.look.z); c.rotateZ(this.roll + n(5) * s * 0.035);
    // portrait screens keep both fighters in view by widening the lens
    const a = c.aspect, f = a < 1.5 ? 2 * Math.atan(Math.tan((this.fov * Math.PI) / 360) * Math.min(2.1, 1.5 / a)) * (180 / Math.PI) : this.fov; if (Math.abs(c.fov - f) > 0.01) { c.fov = f; c.updateProjectionMatrix(); }
  }
}
const cl = (x: number) => Math.max(0, Math.min(1, x)), sm = (a: number, b: number, t: number) => { const x = cl((t - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where the onlookers stand while the duel runs. */
export const POSTS: Record<string, { x: number; z: number; yaw: number }> = { krishna: { x: -1.75, z: -3.5, yaw: -1.35 }, arjuna: { x: -2.65, z: -3.35, yaw: -1.2 }, yudhishthira: { x: 0.35, z: -3.75, yaw: -1.6 }, balarama: { x: 2.35, z: -3.45, yaw: -1.95 } };

export class Cine {
  t = 0; done = false; private fired = new Set<string>(); private w: World; readonly kind: 'intro' | 'bhima' | 'dury'; readonly len: number;
  constructor(w: World, kind: 'intro' | 'bhima' | 'dury') { this.w = w; this.kind = kind; this.len = kind === 'intro' ? 13.4 : kind === 'bhima' ? 17 : 12.5; w.bhima.snap(); w.dury.snap(); for (const a of [w.bhima, w.dury]) { a.thrown = null; a.broken = 0; a.yaw = 0; a.lift = 0; a.extra = null; } }
  private at(id: string, t: number, f: () => void): void { if (this.t >= t && !this.fired.has(id)) { this.fired.add(id); f(); } }
  private line(id: string, t: number, l: Line, text: string, who = ''): void { this.at(id, t, () => { this.w.sound.say(l); this.w.caption(text, who); }); }
  private hush(id: string, t: number): void { this.at(id, t, () => this.w.caption('')); }
  end(): void { const { w } = this; w.caption(''); w.sound.hush(); w.post.sat.value = 1; w.post.rad.value = 0; w.post.dark.value = 0; for (const a of [w.bhima, w.dury]) { a.extra = null; } for (const [n, a] of w.crowd) { a.extra = null; a.lift = 0; void n; } this.done = true; }
  /** Advances the scene; returns the time scale so effects slow down with it. */
  update(dt: number, clock: number): number {
    let k = 1; if (this.kind === 'bhima' && this.t > 3.75 && this.t < 4.55) k = 0.3; if (this.kind === 'dury' && this.t > 2.0 && this.t < 2.75) k = 0.3;
    this.t += dt * k; if (this.kind === 'intro') this.intro(dt, clock); else if (this.kind === 'bhima') this.vow(dt * k, clock); else this.whatIf(dt * k, clock);
    if (this.t >= this.len) this.end(); return k;
  }
  private crowd(dt: number, t: number, skip: string[] = []): void { for (const [n, a] of this.w.crowd) if (!skip.includes(n)) { const p = POSTS[n]!; a.face = 1; a.yaw = p.yaw; if (!a.extra) a.extra = (r) => { r.add('upperarm_l', 0, 0, -0.13); r.add('upperarm_r', 0, 0, 0.13); r.add('head', 0, Math.sin(t * 0.31 + a.time) * 0.22, 0); }; a.floor = this.w.stage.heightAt(p.x, p.z); a.play({ clip: 'stand', frame: (t + a.time * 3) * 15, blend: 10, key: 's' }, dt); a.finish(dt, t, p.x, this.w.stage.heightAt(p.x, p.z), p.z); } }
  crowdIdle(dt: number, t: number): void { this.crowd(dt, t); }

  private intro(dt: number, t: number): void {
    const { bhima: b, dury: d, cam: c, post: p } = this.w, T = this.t; this.crowd(dt, t); b.face = 1; d.face = -1;
    p.dark.value = Math.max(1 - sm(0, 1.1, T), sm(6.55, 6.75, T) * (1 - sm(6.75, 7.1, T)), sm(13.1, 13.4, T) * 0.0);
    this.line('a', 0.5, 'intro1', 'On the eighteenth day, the armies are gone. One king is left, risen from the waters of the lake.'); this.line('b', 7.0, 'intro2', 'Bhima has come to keep a vow. To break the thigh that Duryodhana once bared to Draupadi.'); this.at('c', 0.2, () => this.w.sound.conch(3, 0.28));
    d.play({ clip: 'idleD', frame: t * 12, blend: 8, key: 'i' }, dt); b.play({ clip: 'idle', frame: t * 20, blend: 8, key: 'i' }, dt);
    const dx = mix(2.9, 1.5, sm(9.5, 13, T)), bx = mix(-2.9, -1.5, sm(9.5, 13, T)); if (T > 9.5 && T < 13) { d.play({ clip: 'walk', frame: (T - 9.5) * 24, blend: 10, key: 'w' }, dt); b.play({ clip: 'walk', frame: (T - 9.5) * 24 + 11, blend: 10, key: 'w' }, dt); }
    b.finish(dt, t, bx, 0); d.finish(dt, t, dx, 0);
    if (T < 3.4) { const u = T / 3.4; c.set(mix(-5.5, -3.4, u), 0.75, mix(4.6, 3.9, u), mix(1.2, 1.9, u), 1.35, -3, 34); }
    else if (T < 6.75) { const u = sm(3.4, 6.75, T); c.set(mix(1.75, 1.95, u), mix(1.05, 1.62, u), mix(1.75, 1.45, u), 2.82, mix(1.1, 1.66, u), 0, 30); }
    else if (T < 10) { const u = sm(6.75, 10, T); c.set(mix(-1.55, -1.85, u), mix(1.25, 1.74, u), mix(2.0, 1.4, u), -2.8, mix(1.15, 1.74, u), 0, 30); }
    else { const u = sm(10, 13.3, T); c.set(mix(-2.2, 0, u), mix(0.55, 1.35, u), mix(5.2, 6.1, u), 0, mix(1.25, 1.12, u), 0, mix(38, 33, u)); }
  }

  private vow(dt: number, t: number): void {
    const { bhima: b, dury: d, cam: c, post: p, fx, sound: s, stage } = this.w, T = this.t; b.face = 1; d.face = -1; const kr = this.w.crowd.get('krishna'), ar = this.w.crowd.get('arjuna'), ba = this.w.crowd.get('balarama');
    const own = T > 9.4 ? ['krishna', 'balarama'] : ['arjuna']; this.crowd(dt, t, own); p.sat.value = mix(1, 0.55, sm(3.3, 3.9, T) * (1 - sm(4.6, 5.2, T)));
    const bx = -1.55; let dx = 1.55, dy = 0;
    // 1. Arjuna's signal
    if (ar && T <= 9.4) { const q = POSTS['arjuna']!, sl = (a: number) => sm(a - 0.42, a - 0.12, T) * (1 - sm(a - 0.1, a, T)), up = Math.max(sl(1.05), sl(1.75)); ar.extra = (r) => { r.add('upperarm_l', -0.75 * up - 0.16, 0, 0.12 * up - 0.16); r.add('lowerarm_l', -0.95 * up - 0.18, 0, 0); r.add('upperarm_r', 0, 0, 0.13); r.add('head', 0.12, 0, 0); }; ar.play({ clip: 'stand', frame: 10, blend: 1, key: 's' }, dt); ar.yaw = -1.0; ar.finish(dt, t, q.x, stage.heightAt(q.x, q.z), q.z); }
    this.at('s1', 1.03, () => { s.hit(0.05); c.shake(0.12); }); this.at('s2', 1.73, () => { s.hit(0.12); c.shake(0.16); }); this.line('l1', 0.15, 'signal', 'Arjuna strikes his own thigh. Bhima remembers.');
    // 2. the leap, 3. the throw
    const LEAP = 2.7, HIT = 4.35, LAND = 5.25;
    if (T > LEAP && T < HIT) { const u = (T - LEAP) / (HIT - LEAP); dy = 1.5 * (1 - (1 - u) ** 2); dx = mix(2.0, 1.0, u); } else if (T <= LEAP) dx = 2.0; else if (T < LAND) { const u = (T - HIT) / (LAND - HIT); dy = 1.5 * (1 - u * u); dx = mix(1.0, 1.45, u); } else dx = 1.45;
    if (T < LEAP) d.play({ clip: 'crouch', frame: 5, blend: 9, key: 'c' }, dt); else if (T < HIT) d.play({ clip: 'heavy', frame: mix(3, 17, cl((T - LEAP) / 1.3)), blend: 8, key: 'h' }, dt); else if (T < LAND) d.play({ clip: 'fall', frame: mix(6, 20, (T - HIT) / (LAND - HIT)), blend: 7, key: 'f' }, dt); else if (T < 7.2) d.play({ clip: 'fall', frame: 20 + Math.min(17, (T - LAND) * 34), blend: 3, key: 'f2' }, dt); else d.play({ clip: 'propped', frame: t * 9, blend: 28, key: 'p' }, dt);
    if (T > HIT) d.broken = Math.min(1, d.broken + dt * 9);
    const REL = 3.72; if (T < 2.6) b.play({ clip: 'hunch', frame: 3, blend: 1, key: 'n' }, dt); else if (T < 5.9) b.play({ clip: 'thigh', frame: T < REL ? mix(2, 17, sm(2.6, REL, T) ** 1.6) : mix(17, 30, sm(REL, 5.4, T)), blend: 10, key: 't' }, dt); else b.play({ clip: 'stand', frame: 30 + t * 8, blend: 26, key: 'st' }, dt);
    if (T < 2.6) b.play({ clip: 'idle', frame: t * 16, blend: 1, key: 'i' }, dt);
    if (T > REL && T < 30) { const u = cl((T - REL) / (HIT - REL)); const tx = 1.0 - 0.05, ty = 1.5 + 0.72; if (T <= HIT) b.thrown = { p: new THREE.Vector3(mix(bx + 0.75, tx, u), mix(1.05, ty, u) + Math.sin(u * 3.14) * 0.12, 0.12), a: -u * 9.5 }; else { const v = T - HIT, y = Math.max(0.12, ty + 1.6 * v - 4.9 * v * v); b.thrown = { p: new THREE.Vector3(Math.max(-0.35, tx - 1.25 * Math.min(v, 1.05)), y, mix(0.12, 0.75, cl(v))), a: y > 0.13 ? -9.5 - v * 6 : -12.6 }; } b.grip = 0.35; }
    d.finish(dt, t, dx, dy, 0); b.finish(dt, t, T > 6 ? mix(bx, 0.25, sm(6.2, 8.4, T)) : bx, 0, T > 6 ? mix(0, -0.35, sm(6.2, 8.4, T)) : 0); if (T > 6.2 && T < 8.4) b.play({ clip: 'walk', frame: (T - 6.2) * 26, blend: 14, key: 'w' }, 0);
    this.at('lp', LEAP, () => { s.whoosh(true); fx.dust(2, 14, 1); }); this.at('rel', REL, () => { s.whoosh(true); s.conch(1.6, 0.2); }); this.at('hit', HIT, () => { s.hit(1.6, true); s.clang(1); fx.sparks(0.95, 2.2, 1, 60); fx.blood(0.95, 2.2, 1, 26); p.white.value = 0.75; c.shake(1); stage.flash.value = 1.6; }); this.at('land', LAND, () => { s.thud(1.4); s.rumble(); fx.slam(1.45, 1.6); c.shake(0.9); stage.gust.value = 1; stage.flash.value = 1.2; });
    this.line('l2', 6.4, 'broken', 'The vow is kept. The law is broken.'); this.hush('h1', 3.1); this.hush('h2', 9.3);
    // 4. Balarama's wrath
    if (ba && T > 9.4) { const run = sm(11.6, 13.4, T), q = POSTS['balarama']!, x = mix(q.x, 1.55, run), z = mix(q.z, -1.75, run), up = sm(9.4, 9.9, T); ba.extra = (r) => { r.add('upperarm_r', -2.35 * up, 0, -0.35 * up); r.add('lowerarm_r', -0.5 * up, 0, 0); r.add('upperarm_l', -0.7 * up, 0, 0.35); r.add('lowerarm_l', -0.8 * up, 0, 0); }; ba.yaw = mix(-1.5, -2.6, sm(11.4, 11.9, T)); if (run > 0.02 && run < 0.98) ba.play({ clip: 'walk', frame: (T - 11.6) * 52, blend: 8, key: 'w' }, dt); else ba.play({ clip: 'stand', frame: 20 + t * 14, blend: 9, key: 's' }, dt); ba.finish(dt, t, x, stage.heightAt(x, z), z);
      if (kr) { const o = POSTS['krishna']!, r2 = sm(11.7, 13.3, T), kx = mix(o.x, 0.78, r2), kz = mix(o.z, -1.75, r2), h = sm(13.0, 13.6, T); kr.extra = (r) => { r.add('upperarm_l', -1.25 * h, 0.2 * h, -0.15 * h); r.add('upperarm_r', -1.2 * h, -0.2 * h, 0.15 * h); r.add('lowerarm_l', -0.25 * h, 0, 0); r.add('lowerarm_r', -0.25 * h, 0, 0); }; kr.yaw = mix(-1.35, 0, sm(11.6, 12, T)); if (r2 > 0.02 && r2 < 0.98) kr.play({ clip: 'walk', frame: (T - 11.7) * 50, blend: 8, key: 'w' }, dt); else kr.play({ clip: 'stand', frame: t * 14, blend: 9, key: 's' }, dt); kr.finish(dt, t, kx, stage.heightAt(kx, kz), kz); } }
    this.line('l3', 9.6, 'balarama', '“No limb below the navel should be struck!”', 'Balarama'); this.at('bm', 9.55, () => c.shake(0.25)); this.line('l4', 12.6, 'held', 'Balarama takes up his plough. Krishna holds him back.');
    // cameras
    if (T < 2.35) { const u = T / 2.35; c.set(mix(-1.35, -1.6, u), 1.3, mix(-0.75, -1.0, u), -2.6, 1.22, -3.35, 38); }
    else if (T < REL) { const u = sm(2.35, REL, T); c.set(mix(-2.9, -2.3, u), 0.5, mix(3.1, 2.7, u), mix(0.4, 0.55, u), mix(1.15, 1.75, u), 0, 42); }
    else if (T < HIT + 0.16) { const u = sm(REL, HIT, T); c.set(mix(-0.9, 0.1, u), mix(0.9, 1.3, u), mix(4.4, 3.9, u), mix(-0.1, 0.75, u), mix(1.75, 2.3, u), 0, 41); }
    else if (T < 6.1) { const u = sm(HIT, 6, T); c.set(mix(0.2, -0.1, u), 0.6, mix(4.3, 4.7, u), 0.75, mix(1.3, 0.75, sm(HIT, LAND, T)), 0, 36); }
    else if (T < 9.4) { const u = sm(6.1, 9.4, T); c.set(mix(2.75, 2.45, u), mix(0.42, 0.55, u), mix(1.75, 2.0, u), mix(0.85, 0.8, u), mix(0.7, 0.98, u), -0.1, 44); }
    else if (T < 11.6) { const u = sm(9.4, 11.6, T); c.set(mix(2.0, 2.1, u), 1.3, mix(-1.35, -1.75, u), 2.33, 1.62, -3.45, 36); }
    else { const u = sm(11.6, 16, T); c.set(mix(3.1, 2.6, u), mix(0.95, 1.35, u), mix(2.5, 3.2, u), 0.95, mix(1.05, 0.95, u), -1.0, 40); }
    p.dark.value = Math.max(sm(16.2, 17, T) * 0.55, sm(2.27, 2.35, T) * (1 - sm(2.35, 2.5, T)));
  }

  private whatIf(dt: number, t: number): void {
    const { bhima: b, dury: d, cam: c, post: p, fx, sound: s, stage } = this.w, T = this.t; this.crowd(dt, t); b.face = 1; d.face = -1; const HIT = 2.72; let dx = 2.5, dy = 0;
    if (T > 1.0 && T < HIT) { const u = (T - 1) / (HIT - 1); dy = 2.5 * Math.sin(Math.min(1, u * 1.02) * Math.PI) ** 0.9; dx = mix(2.5, 0.1, u); } else if (T >= HIT) dx = 0.1;
    if (T < 1) d.play({ clip: 'crouch', frame: 6, blend: 12, key: 'c' }, dt); else if (T < 4.3) d.play({ clip: 'heavy', frame: T < HIT ? mix(4, 26, ((T - 1) / (HIT - 1)) ** 2.4) : mix(26, 33, sm(HIT, 3.6, T)), blend: 9, key: 'h' }, dt); else d.play({ clip: 'victory', frame: Math.min(36, (T - 4.3) * 20), blend: 22, key: 'v' }, dt);
    if (T < HIT) b.play({ clip: 'hunch', frame: t * 12, blend: 8, key: 'd' }, dt); else b.play({ clip: 'fall', frame: mix(5, 37, sm(HIT, HIT + 0.95, T)), blend: 4, key: 'f' }, dt);
    d.mats.u.uGlow.value = sm(1, 2, T) * (1 - sm(HIT, HIT + 0.6, T)) * 0.6; b.finish(dt, t, mix(-1.25, -1.75, sm(HIT, 3.4, T)), 0, 0); d.finish(dt, t, dx, dy, 0); p.sat.value = mix(1, 0.6, sm(1.8, 2.2, T) * (1 - sm(2.8, 3.2, T)));
    this.at('g', 0.1, () => s.conch(1.4, 0.25)); this.at('l', 1, () => { s.whoosh(true); fx.slam(2.5, 0.8); }); this.at('h', HIT, () => { s.hit(1.7, true); s.clang(1); s.rumble(); fx.sparks(-0.95, 1.5, -1, 60); fx.blood(-1.1, 1.5, -1, 20); fx.slam(-1, 1.7); p.white.value = 0.8; stage.flash.value = 1.8; stage.gust.value = 1; c.shake(1); });
    this.line('n', 5.2, 'whatif', 'The tale could have turned here. The king stands, and the vow dies with the son of the Wind.');
    if (T < 1) c.set(mix(0.6, 0.8, T), 0.6, 2.6, 2.0, 1.1, 0, 38); else if (T < HIT) { const u = sm(1, HIT, T); c.set(mix(-2.6, -2.9, u), mix(0.55, 0.75, u), mix(3.2, 3.4, u), mix(0.8, -0.3, u), mix(2.15, 1.95, u), 0, 56); } else if (T < 4.4) c.set(-0.6, 0.55, 4.6, -0.6, 1, 0, 36); else { const u = sm(4.4, 11, T); c.set(mix(-1.7, -1.1, u), mix(0.45, 0.9, u), mix(2.7, 2.3, u), 0.05, mix(1.2, 1.55, u), 0, 40); }
    p.dark.value = sm(11.6, 12.5, T) * 0.55;
  }
}
