import './ui/style.css';
import * as THREE from 'three';
import { Actor } from './render/actor.ts';
import { Stage } from './render/stage.ts';
import { Post } from './render/post.ts';
import { Fx, Trail } from './render/fx.ts';
import { pending, tex } from './render/materials.ts';
import { AnimLibrary, type AnimJson } from './anim/animator.ts';
import type { CharJson } from './render/character.ts';
import { Cam, Cine, type World } from './cine.ts';
import { B, DT, Fight, type Ev } from './sim/fight.ts';
import { FIGHTERS, type FighterId } from './sim/moves.ts';
import { Bot, LEVELS } from './sim/ai.ts';
import { Sound } from './audio/sound.ts';
import { DEV, Hud, Menu, pane } from './ui/hud.ts';
import { Input, touchPads } from './ui/input.ts';

type Mode = 'load' | 'title' | 'choose' | 'moves' | 'credits' | 'intro' | 'fight' | 'cine' | 'end' | 'pause';
const Q = new URLSearchParams(location.search), $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!, ui = $('#ui');
const load = document.createElement('div'); load.id = 'load'; load.innerHTML = '<h1>Kurukshetra</h1><div class="bar"><i></i></div><p>Gathering the warriors</p>'; ui.append(load);
let got = 0; const WANT = 9; const tick = () => { got++; load.querySelector<HTMLElement>('i')!.style.transform = `scaleX(${got / WANT})`; };
const json = async <T,>(n: string): Promise<T> => { const r = await fetch(`./data/${n}.json`); if (!r.ok) throw new Error(`${n}: ${r.status}`); const j = (await r.json()) as T; tick(); return j; };

async function boot(): Promise<void> {
  const canvas = $<HTMLCanvasElement>('#c'), r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
  const crowdNames = ['krishna', 'arjuna', 'yudhishthira', 'balarama'];
  const [env, anim, bj, dj, ...cj] = await Promise.all([json<{ w: number; h: number; data: string }>('env'), json<AnimJson>('anim'), json<CharJson>('bhima'), json<CharJson>('duryodhana'), ...crowdNames.map((n) => json<CharJson>(n))]);
  const scene = new THREE.Scene(), stage = new Stage(r, scene, env), lib = new AnimLibrary(anim), fx = new Fx(scene), sound = new Sound(), camera = new THREE.PerspectiveCamera(33, 1, 0.05, 260), cam = new Cam(camera), post = new Post(8, 8, Q.has('fast') ? 0 : 4), hud = new Hud(ui), input = new Input();
  const bhima = new Actor(bj, lib, scene, true), dury = new Actor(dj, lib, scene, true), crowd = new Map(crowdNames.map((n, i) => [n, new Actor(cj[i]!, lib, scene, false)])); for (const a of crowd.values()) for (const m of a.ch.meshes) m.castShadow = m.name === 'skin' || m.name === 'cloth'; tick();
  plough(crowd.get('balarama')!); feather(crowd.get('krishna')!); const trails = [new Trail(scene), new Trail(scene)], u = post.out.uniforms as Record<string, THREE.IUniform>;
  const world: World = { bhima, dury, crowd, fx, stage, sound, cam, caption: (s, w) => hud.caption(s, w), post: { white: u['white']!, sat: u['sat']!, rad: u['rad']!, dark: u['dark']! } };
  const actorOf = (id: FighterId) => (id === 'bhima' ? bhima : dury);

  let mode: Mode = 'load', g = new Fight(), bot: Bot | null = null, demo: Bot | null = null, two = false, level: keyof typeof LEVELS = 'warrior', blood = true, mine: FighterId = 'bhima', cine: Cine | null = null, acc = 0, clock = 0, slow = 0, slowK = 1, zoom = 0, zoomX = 0, zoomY = 0, titleT = 0, scale = 1, manual = false, paused: Mode = 'fight', resultWinner = 0, prevHp = [1000, 1000];
  let faces: Record<string, string> = {};

  // ---------- menus
  const blip = () => sound.ui(); const go = (m: Mode) => { mode = m; title.hidden = m !== 'title'; choose.hidden = m !== 'choose'; moves.hidden = m !== 'moves'; credits.hidden = m !== 'credits'; end.hidden = m !== 'end'; pauseP.hidden = m !== 'pause'; hud.show(m === 'fight' || m === 'pause'); hud.letterbox(m === 'intro' || m === 'cine'); pads.hidden = !(coarse && m === 'fight'); input.clear(); if (m !== 'cine' && m !== 'intro') { u['dark']!.value = 0; u['sat']!.value = 1; } if (m === 'title') { hud.quiet(); hud.caption(''); sound.intensity = 0.12; } };
  const title = document.createElement('div'); title.id = 'title'; title.innerHTML = '<h1>Kurukshetra<br>The Last Duel</h1><p class="sub">Eighteen days of war end here, by a lake at dusk. Bhima and Duryodhana, mace against mace.</p><div class="menu"></div>'; ui.append(title);
  const names = { novice: 'Novice', warrior: 'Warrior', legend: 'Legend' } as const, order = ['novice', 'warrior', 'legend'] as const; let back: Mode = 'title';
  const mTitle = new Menu(title.querySelector('.menu')!, [{ label: 'Fight the computer', act: () => { two = false; sound.start(); sound.ui(true); go('choose'); } }, { label: 'Two players', act: () => { two = true; sound.start(); sound.ui(true); mine = 'bhima'; begin(true); } }, { label: 'Difficulty', note: () => names[level], act: () => { level = order[(order.indexOf(level) + 1) % 3]!; blip(); } }, { label: 'Moves', act: () => { back = 'title'; blip(); go('moves'); } }, { label: 'Sound', note: () => (sound.muted ? 'Off' : 'On'), act: () => sound.mute(!sound.muted) }, { label: 'Blood', note: () => (blood ? 'On' : 'Off'), act: () => { blood = !blood; blip(); } }, { label: 'Credits', act: () => { blip(); go('credits'); } }], blip);
  const choose = pane('choose', '<h2>Whose side do you take?</h2><div class="two"></div>');
  const mChoose = new Menu(choose.querySelector('.two')!, [{ label: `<span class="dev" lang="sa">${DEV['bhima']}</span><b>Bhima</b><p>The stronger arm. Slower, and every blow lands harder. He carries a vow.</p>`, act: () => pick('bhima') }, { label: `<span class="dev" lang="sa">${DEV['duryodhana']}</span><b>Duryodhana</b><p>The finer mace. Faster feet, quicker hands, and thirteen years of practice.</p>`, act: () => pick('duryodhana') }], () => { blip(); });
  const row = (n: string, d: string, k: string) => `<div><p>${n}<span>${d}</span></p><p>${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')}</p></div>`;
  const moves = pane('moves', `<h2>Moves</h2><p class="law">Mace law forbids any blow below the navel. Strike the thighs and you gain fury and heavy damage, but you lose honour. Each honour lost makes every hit on you hurt 12% more for the rest of the match.</p><div class="moves">${row('Move, jump, crouch', 'Player two: arrow keys', 'A D W S')}${row('Guard', 'Tap just before a blow lands to parry it', 'Space')}${row('Light, up to three in a row', 'Player two: comma', 'J')}${row('Splitting blow', 'Player two: full stop', 'K')}${row('Wheeling mace', 'Knocks down', 'Forward K')}${row('Earth to sky', 'Launches. Follow it with a charge', 'Back K')}${row('Forbidden blow', 'Only a crouching guard stops it. Costs honour', 'S K')}${row('Rising strike', 'Quick, from a crouch', 'S J')}${row('Lion kick', 'Makes room. Player two: slash', 'L')}${row('Leaping smash', 'Must be guarded standing', 'W K')}${row('Wrestler’s hold', 'Beats a guard', 'Space J')}${row('Charge', 'A third of your fury. Player two: quote', 'U')}${row('Fury of Vayu, Kaushika Leap', 'Full fury', 'S U')}${row('Finish', 'When the loser sways after round two', 'S U')}</div><p class="foot">A gamepad works too: X light, Y heavy, A kick, right trigger guard, B fury. Player two guards with right Shift.</p><div class="menu"></div>`);
  const mMoves = new Menu(moves.querySelector('.menu')!, [{ label: 'Back', act: () => { blip(); go(back); } }], blip);
  const credits = pane('credits', '<h2>Credits</h2><p class="law">Story after the Gada-yuddha Parva of the Mahabharata, Shalya Parva.</p><p class="foot">Motion: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.<br>Bodies: MakeHuman core assets, CC0. Ground textures and sky light: Poly Haven, CC0.<br>Backdrop, brocade and ornament art made with an image model. Narration made with a speech model.<br>Type: Rozha One and Mukta, SIL Open Font License. Built with three.js.</p><div class="menu"></div>');
  const mCredits = new Menu(credits.querySelector('.menu')!, [{ label: 'Back', act: () => { blip(); go('title'); } }], blip);
  const end = pane('end', '<h2></h2><p></p><div class="menu"></div>'); const mEnd = new Menu(end.querySelector('.menu')!, [{ label: 'Fight again', act: () => { sound.ui(true); begin(false); } }, { label: 'Main menu', act: () => { blip(); go('title'); } }], blip);
  const pauseP = pane('pause', '<h2>Paused</h2><div class="menu"></div>'); const mPause = new Menu(pauseP.querySelector('.menu')!, [{ label: 'Resume', act: () => { sound.suspend(false); go(paused); } }, { label: 'Moves', act: () => { back = 'pause'; go('moves'); } }, { label: 'Sound', note: () => (sound.muted ? 'Off' : 'On'), act: () => sound.mute(!sound.muted) }, { label: 'Main menu', act: () => { sound.suspend(false); go('title'); } }], blip);
  ui.append(choose, moves, credits, end, pauseP); const coarse = matchMedia('(pointer: coarse)').matches, pads = touchPads(ui, input); { const b = document.createElement('button'); b.className = 'p'; b.textContent = 'Pause'; b.addEventListener('click', () => nav('Escape')); pads.append(b); }
  const menuFor = (): Menu | null => (({ title: mTitle, choose: mChoose, moves: mMoves, credits: mCredits, end: mEnd, pause: mPause }) as Partial<Record<Mode, Menu>>)[mode] ?? null;
  const pick = (f: FighterId) => { mine = f; sound.ui(true); begin(true); };
  const nav = (k: string): boolean => {
    const m = menuFor(); if (m) { if (['ArrowUp', 'KeyW', 'ArrowLeft', 'KeyA'].includes(k)) m.select(m.i - 1); else if (['ArrowDown', 'KeyS', 'ArrowRight', 'KeyD'].includes(k)) m.select(m.i + 1); else if (['Enter', 'Space', 'KeyJ'].includes(k)) m.go(); else if (k === 'Escape') { if (mode === 'pause') mPause.select(0), mPause.go(); else if (mode === 'moves') go(back); else if (mode !== 'title') go('title'); } return true; }
    if ((mode === 'intro' || mode === 'cine') && ['Enter', 'Escape', 'Space'].includes(k)) { cine?.end(); return true; }
    if (mode === 'fight' && k === 'Escape') { paused = 'fight'; sound.suspend(true); go('pause'); return true; } if (k === 'KeyM') { sound.mute(!sound.muted); return true; } if (k === 'F2') { perf.hidden = !perf.hidden; return true; } return false;
  };
  input.onKey = nav; input.onPad = (k) => { if (menuFor() || ((mode === 'intro' || mode === 'cine') && k === 'Enter')) nav(k); }; hud.skip.addEventListener('click', () => cine?.end());
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'fight' && !manual) { paused = 'fight'; sound.suspend(true); go('pause'); } });

  // ---------- flow
  function begin(intro: boolean): void { sound.start(); bhima.thrown = dury.thrown = null; bhima.grip = 1; bhima.broken = dury.broken = 0; if (intro && !Q.has('nointro')) { cine = new Cine(world, 'intro'); go('intro'); sound.intensity = 0.2; } else startFight(); }
  function startFight(): void {
    cine = null; const seed = (Math.random() * 1e9) | 0; g = two ? new Fight() : new Fight(mine, mine === 'bhima' ? 'duryodhana' : 'bhima'); bot = two ? null : new Bot(1, LEVELS[level], Q.has('seed') ? Number(Q.get('seed')) : seed); demo = Q.has('demo') ? new Bot(0, LEVELS.legend, 5) : null; input.solo = !two;
    for (const a of [bhima, dury]) { a.snap(); a.thrown = null; a.broken = 0; a.yaw = 0; a.lift = 0; a.grip = 1; a.extra = null; } hud.names(g, faces); go('fight'); acc = 0; slow = 0; prevHp = [1000, 1000]; cam.set(0, 1.35, 6.1, 0, 1.12, 0, 33);
  }
  function finale(w: number): void { resultWinner = w; const id = g.p[w]!.def.id; hud.quiet(); if (g.phase === 'cine') { cine = new Cine(world, id === 'bhima' ? 'bhima' : 'dury'); go('cine'); sound.intensity = 0.15; } }
  function results(finished: boolean): void {
    const f = g.p[resultWinner]!, id = f.def.id; end.querySelector('h2')!.textContent = `${id === 'bhima' ? 'Bhima' : 'Duryodhana'} wins`;
    end.querySelector('p')!.textContent = id === 'bhima' ? (finished ? 'So the epic tells it. The blow that ended the war was also the blow that mace law forbade, and Balarama never forgave it.' : 'The king falls, but his thigh is whole. The vow made in the dice hall is still waiting.') : 'The epic ends another way. In this telling the vow is broken, and Hastinapura keeps its king.'; mEnd.select(0); go('end'); sound.intensity = 0.12;
  }

  function onEvent(e: Ev): void {
    const big = 'move' in e && e.move.big;
    switch (e.t) {
      case 'swing': sound.whoosh(!!big); if (e.move.id === 'rush') { fx.dust(g.p[e.who]!.x, 10, 1); hud.note(e.who, 'Charge'); } break;
      case 'super': sound.conch(1.1, 0.3); sound.whoosh(true); hud.note(e.who, e.move.name); actorOf(g.p[e.who]!.def.id).mats.u.uGlow.value = 1.6; slow = 0.42; slowK = 0.28; zoom = 1; zoomX = g.p[e.who]!.x; zoomY = 1.55; stage.gust.value = 0.8; break;
      case 'forbidden': hud.note(e.who, 'Honour lost', true); sound.deny(); break;
      case 'hit': {
        const p = Math.min(1.5, e.dmg / 130), a = actorOf(g.p[e.who]!.def.id), dir = g.p[1 - e.who]!.face; sound.hit(p, e.move.forbidden); if (e.dmg > 90) sound.clang(0.35);
        fx.sparks(e.x, e.y, dir, Math.round(8 + p * 24)); if (blood && e.dmg > 45) fx.blood(e.x, e.y, dir, Math.round(4 + p * 12)); cam.shake(0.18 + p * 0.38); a.jolt(3.4 + p * 4.5, 1, (Math.random() < 0.5 ? -1 : 1) * 0.7); hud.combo(1 - e.who, e.combo, g.p[1 - e.who]!.comboDmg); if (e.counter) hud.note(1 - e.who, 'Counter'); if (e.dmg > 150) { slow = 0.32; slowK = 0.25; zoom = 1; zoomX = e.x; zoomY = e.y; u['white']!.value = 0.25; } stage.gust.value = Math.max(stage.gust.value, p * 0.5); break; }
      case 'block': sound.clang(0.8); fx.sparks(e.x, e.y, -g.p[e.who]!.face, 16); cam.shake(0.16); actorOf(g.p[e.who]!.def.id).jolt(2, 1, 0.2); break;
      case 'parry': sound.clang(1.2, true); fx.sparks(e.x, e.y, g.p[e.who]!.face, 46, true); fx.emit('ring', e.x, e.y, 0.2, { s: 0.1, grow: 5, life: 0.3, r: 0.7, gC: 0.85, b: 1 }); cam.shake(0.35); hud.note(e.who, 'Parry'); slow = 0.2; slowK = 0.3; break;
      case 'jump': fx.dust(e.x, 7, 0.7); sound.step(); break; case 'land': fx.dust(e.x, 9, 0.8); sound.thud(0.4); cam.shake(0.1); break; case 'fall': fx.slam(e.x, 0.7); sound.thud(0.9); cam.shake(0.38); break; case 'step': sound.step(); fx.dust(e.x, 2, 0.4); break;
      case 'ko': slow = 1.1; slowK = 0.22; zoom = 1.2; zoomX = g.p[e.who]!.x; zoomY = 1.2; u['white']!.value = 0.5; stage.flash.value = 1; sound.rumble(); if (g.phase !== 'finish') hud.shout('Down', '', 1.6); break;
      case 'round': hud.shout(g.p[0].wins + g.p[1].wins >= 2 ? 'Last round' : `Round ${['one', 'two', 'three', 'four', 'five'][e.n - 1] ?? e.n}`, e.n === 1 ? 'Best of three' : '', 1.45); sound.conch(1.5, 0.32); hud.combo(0, 0, 0); hud.combo(1, 0, 0); bhima.snap(); dury.snap(); break;
      case 'fight': hud.shout('Fight', '', 0.75); sound.thud(1.2); break; case 'timeup': hud.shout('Time', '', 1.1); break;
      case 'finish': { const id = g.p[e.winner]!.def.id, human = e.winner === 0 || two; hud.shout(id === 'bhima' ? 'Keep the vow' : 'End the war', human ? (coarse ? 'Down and Fury' : e.winner === 0 ? 'S and U together' : 'Down and quote together') : '', 5.6); sound.conch(2.4, 0.3); break; }
      case 'nometer': if (e.who === 0 || two) { hud.note(e.who, 'Not enough fury', true); sound.deny(); } break; case 'match': finale(e.winner); break; case 'throw': sound.thud(0.6); break;
    }
  }

  // ---------- frame
  const step = () => { const [a, b] = input.masks(); const was = g.ev.length; g.step(demo ? demo.next(g) : a, bot ? bot.next(g) : b); const evs = g.ev.splice(0); void was; for (const e of evs) onEvent(e); };
  const v0 = new THREE.Vector3(), v1 = new THREE.Vector3();
  function advance(dt: number): void {
    clock += dt; let td = dt;
    if (mode === 'title' || mode === 'load' || mode === 'choose' || mode === 'credits' || (mode === 'moves' && back === 'title')) titleShot(dt);
    else if ((mode === 'intro' || mode === 'cine') && cine) { td = dt * cine.update(dt, clock); if (cine.done) { if (mode === 'intro') startFight(); else results(true); } }
    else if (mode === 'fight' || mode === 'end') {
      if (slow > 0) { slow -= dt; td = dt * slowK; } if (mode === 'fight') { acc = Math.min(acc + td, 0.1); while (acc >= DT && mode === 'fight') { acc -= DT; step(); } if (mode === 'fight' && g.phase === 'over' && g.phaseF > 110) results(false); }
      if (mode === 'fight' || (mode === 'end' && !cine)) { const lead = g.hitstop > 0 ? 0 : acc / DT, ad = g.hitstop > 0 ? 0 : td; for (const f of g.p) { const a = actorOf(f.def.id); a.follow(f, ad, clock, lead); a.mats.u.uGlow.value = Math.max(f.meter >= 100 ? 0.16 + 0.08 * Math.sin(clock * 5) : 0, a.mats.u.uGlow.value * Math.exp(-dt * 2.6)); const m = f.st === 'attack' ? f.move! : null, on = m ? Math.max(0, 1 - Math.max(0, Math.abs(f.f - m.startup - 1) - 3) / 6) : 0; const tr = trails[f.i]!; tr.col.value.set(m?.forbidden ? '#ff2a12' : m?.id === 'super' || m?.id === 'rush' ? '#ff9a2a' : '#e8c79a').multiplyScalar(m?.big ? 1.5 : 0.75); if (ad > 0) tr.push(a.headA, a.headB, on); }
        crowdIdle(td); fightCam(dt); sound.intensity = g.phase === 'fight' ? 0.5 + 0.5 * (1 - Math.min(g.p[0].hp, g.p[1].hp) / 1000) : 0.35; hud.update(g); prevHp = [g.p[0].hp, g.p[1].hp]; }
    } else if (mode === 'pause' || mode === 'moves') td = 0;
    if (mode !== 'pause' && !(mode === 'moves' && back === 'pause')) { stage.update(td, cam.look.x * 0.6); fx.update(td, cam.look.x); cam.apply(dt); u['white']!.value *= Math.exp(-dt * 9); u['ab']!.value = cam.trauma ** 2 * 0.011; u['rad']!.value += (((zoom > 0.2 && mode === 'fight') ? 0.9 : 0) - u['rad']!.value) * Math.min(1, dt * 9); u['warm']!.value += ((mode === 'fight' && Math.min(g.p[0].hp, g.p[1].hp) < 250 ? 0.35 : 0) - u['warm']!.value) * dt * 2; }
    sound.tick(); void prevHp;
  }
  const crowdCine = new Cine(world, 'intro'); crowdCine.t = 1e9; const crowdIdle = (dt: number) => crowdCine.crowdIdle(dt, clock);
  function fightCam(dt: number): void {
    const [p, q] = g.p, mid = (p.x + q.x) / 2, gap = Math.abs(p.x - q.x), top = Math.max(p.y, q.y); zoom = Math.max(0, zoom - dt * 1.5); const z = Math.min(1, zoom);
    v0.set(mid * 0.86, 1.32 + top * 0.18, 5.15 + Math.max(0, gap - 1.7) * 0.82 + top * 0.3); v1.set(mid * 0.92, 1.14 + top * 0.3, 0); if (z > 0) { v0.lerp(new THREE.Vector3(zoomX - 0.35, zoomY - 0.35, 3.1), z * 0.72); v1.lerp(new THREE.Vector3(zoomX, zoomY - 0.12, 0), z * 0.72); }
    if (mode === 'end') v0.set(mid + 0.6, 0.9, 3.8); const k = 1 - Math.exp(-dt * (z > 0 ? 13 : 6)); cam.pos.lerp(v0, k); cam.look.lerp(v1, k); cam.fov += (33 - cam.fov) * k; cam.roll = 0;
  }
  function titleShot(dt: number): void {
    titleT += dt; bhima.face = 1; dury.face = -1; const cy = mode === 'choose'; bhima.play({ clip: 'idle', frame: clock * 20, blend: 12, key: 'ti' }, dt); dury.play({ clip: 'idleD', frame: clock * 12, blend: 12, key: 'ti' }, dt); bhima.finish(dt, clock, -1.15, 0); dury.finish(dt, clock, 1.2, 0); crowdIdle(dt); bhima.mats.u.uHurt.value = dury.mats.u.uHurt.value = 0;
    const s = Math.sin(titleT * 0.16), t = cy ? { p: [mChoose.i ? 1.5 : -1.45, 1.35, 3.3], l: [mChoose.i ? 0.55 : -0.5, 1.35, 0] } : { p: [-1.3 + s * 0.35, 0.95, 4.35], l: [-0.95 + s * 0.12, 1.28, 0] }; const k = titleT < 0.1 ? 1 : 1 - Math.exp(-dt * 3.2); cam.pos.lerp(v0.fromArray(t.p), k); cam.look.lerp(v1.fromArray(t.l), k); cam.fov = 36;
  }

  // ---------- portraits, rendered from the real models
  function portraits(): void {
    const n = 220, p2 = new Post(n, n, 4), pc = new THREE.PerspectiveCamera(24, 1, 0.05, 90), out = document.createElement('canvas'); out.width = out.height = n; const cx = out.getContext('2d')!; const size = r.getSize(new THREE.Vector2()), pr = r.getPixelRatio(); r.setPixelRatio(1); r.setSize(n, n, false);
    for (const c of crowd.values()) c.group.visible = false;
    for (const a of [bhima, dury]) { const o = a === bhima ? dury : bhima; o.group.visible = false; o.cloth!.visible = false; a.face = 1; a.yaw = -0.95; for (let i = 0; i < 40; i++) { a.play({ clip: 'stand', frame: 8, blend: 1, key: 'po' }, 1 / 60); a.finish(1 / 60, 0, 0, 0); } const e = a.rig.pos('head', new THREE.Vector3()).applyMatrix4(a.ch.root.matrixWorld); const tall = a === dury ? 0.14 : 0.055; pc.position.set(e.x + 0.12, e.y + 0.05, e.z + (a === dury ? 1.4 : 1.2)); pc.lookAt(e.x, e.y + tall, e.z); p2.render(r, scene, pc, 0); cx.drawImage(canvas, 0, 0); faces[a.name] = out.toDataURL('image/jpeg', 0.88); a.yaw = 0; a.snap(); o.group.visible = true; o.cloth!.visible = true; }
    for (const c of crowd.values()) c.group.visible = true; r.setPixelRatio(pr); r.setSize(size.x, size.y, false);
  }

  const perf = document.createElement('div'); perf.id = 'perf'; perf.hidden = !Q.has('perf'); ui.append(perf); const ft: number[] = []; let sinceScale = 0;
  function resize(): void { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, 1.5) * scale * (Q.has('fast') ? 0.6 : 1); r.setPixelRatio(pr); r.setSize(w, h, false); post.size(Math.max(2, Math.round(w * pr)), Math.max(2, Math.round(h * pr))); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize);
  const draw = (dt: number) => { r.info.reset(); post.render(r, scene, camera, dt); };
  let last = performance.now();
  function frame(now: number): void {
    requestAnimationFrame(frame); if (manual) return; const ms = Math.min(100, now - last); last = now; input.poll(); advance(Math.min(ms / 1000, 0.05)); draw(ms / 1000);
    ft.push(ms); if (ft.length > 60) ft.shift(); sinceScale += ms; if (sinceScale > 1500 && ft.length === 60 && !document.hidden) { const m = [...ft].sort((a, b) => a - b)[30]!; if (m > 21 && scale > 0.55) { scale = Math.max(0.55, scale - 0.12); resize(); sinceScale = 0; } else if (m < 13 && scale < 1) { scale = Math.min(1, scale + 0.06); resize(); sinceScale = 0; } }
    if (!perf.hidden) { const s = [...ft].sort((a, b) => a - b); perf.textContent = `median ${s[30]?.toFixed(1)} ms  worst ${s.at(-1)?.toFixed(1)} ms\ndraw calls ${r.info.render.calls}  triangles ${(r.info.render.triangles / 1000).toFixed(0)}k\nscale ${scale.toFixed(2)}  ${r.domElement.width}x${r.domElement.height}`; }
  }
  // ---------- hooks for automated tests
  const w = window as unknown as Record<string, unknown>;
  w['render_game_to_text'] = () => JSON.stringify({ note: 'x in metres, right positive; y up; frames at 60 Hz', mode, phase: g.phase, round: g.round, time: Math.ceil(g.time), cineT: cine ? +cine.t.toFixed(2) : null, fighters: g.p.map((f) => ({ id: f.def.id, x: +f.x.toFixed(2), y: +f.y.toFixed(2), face: f.face, state: f.st, move: f.move?.id ?? null, f: f.f, hp: f.hp, fury: Math.round(f.meter), honour: f.honour, wins: f.wins })) });
  w['advanceTime'] = (ms: number, render = true) => { manual = true; const n = Math.max(1, Math.round(ms / (1000 / 60))); for (let i = 0; i < n; i++) advance(1 / 60); if (render) draw(1 / 60); };
  w['__faces'] = () => faces; w['resumeTime'] = () => { manual = false; last = performance.now(); }; w['__g'] = () => g; w['__info'] = () => ({ calls: r.info.render.calls, tris: r.info.render.triangles, programs: r.info.programs?.length });

  while (pending > 0) await new Promise((q) => setTimeout(q, 60)); void tex; resize(); portraits(); resize(); go('title'); titleShot(0.016); await r.compileAsync(scene, camera); advance(1 / 60); draw(1 / 60); sound.preload(); load.remove(); last = performance.now(); w['ready'] = true; if (Q.has('hold')) manual = true; requestAnimationFrame(frame); void B; void FIGHTERS;
}

/** Balarama's plough, carried in the right hand. */
function plough(a: Actor): void {
  const h = a.ch.bone('hand_r'), g = new THREE.Group(), gold = a.mats.get('gold'), wood = new THREE.MeshStandardMaterial({ color: '#3d2415', roughness: 0.7 }), add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const n = geo.getAttribute('position').count; if (!geo.getAttribute('aov')) geo.setAttribute('aov', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); const q = new THREE.Mesh(geo, m); q.castShadow = true; g.add(q); return q; };
  add(new THREE.CylinderGeometry(0.02, 0.024, 1.5, 10), wood); const c = new THREE.CatmullRomCurve3([[0, 0.72, 0], [0, 0.9, 0.08], [0, 0.94, 0.3], [0, 0.78, 0.5], [0, 0.5, 0.6]].map((p) => new THREE.Vector3(...(p as [number, number, number])))); add(new THREE.TubeGeometry(c, 24, 0.034, 10), gold); const s = add(new THREE.ConeGeometry(0.09, 0.34, 4), gold); s.position.set(0, 0.38, 0.62); s.rotation.set(Math.PI - 0.2, 0, 0); s.scale.z = 0.35; for (const y of [-0.7, -0.2, 0.3, 0.68]) { const t = add(new THREE.TorusGeometry(0.027, 0.01, 8, 18), gold); t.position.y = y; t.rotation.x = Math.PI / 2; }
  g.position.copy(a.ch.rest.get('weapon') ?? a.ch.tail.get('hand_r')!).sub(a.ch.rest.get('hand_r')!); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().fromArray(a.ch.json.grip.across)); h.add(g); a.grip = 1;
}
/** Krishna's peacock feather. */
function feather(a: Actor): void {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d')!; const el = (r: number, s: number, col: string, y = 74) => { x.fillStyle = col; x.beginPath(); x.ellipse(64, y, r, r * s, 0, 0, 6.3); x.fill(); };
  x.lineWidth = 1.6; for (let i = 0; i < 90; i++) { const y = 246 - i * 2.2, l = 14 + Math.min(1, i / 55) * 44; x.strokeStyle = i % 3 ? '#4d7a2a' : '#8b8a34'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(64, y); x.quadraticCurveTo(64 + s * l * 0.6, y - 12, 64 + s * l, y - 34); x.stroke(); } }
  x.strokeStyle = '#d8c58a'; x.lineWidth = 3; x.beginPath(); x.moveTo(64, 256); x.lineTo(64, 80); x.stroke(); el(44, 1.25, '#3f7d35'); el(35, 1.25, '#b0852c'); el(26, 1.2, '#1490a0'); el(15, 1.15, '#141f6e', 82);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.PlaneGeometry(0.13, 0.27, 1, 6); g.translate(0, 0.13, 0); const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setZ(i, -(p.getY(i) ** 2) * 0.9);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.5, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12 })); m.position.set(0.05, 0.24, 0.05); m.rotation.set(0.05, 0.25, -0.28); a.ch.bone('head').add(m);
}
boot().catch((e: unknown) => { console.error(e); load.querySelector('p')!.textContent = 'The game could not start. Your browser needs WebGL 2. Please reload to try again.'; });
