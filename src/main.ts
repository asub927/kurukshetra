import './ui/style.css';
import { Sound } from './audio/sound.ts';
import { Cine } from './cine.ts';
import { GameClock } from './clock.ts';
import { Pace, cueForEvents } from './pace.ts';
import { Art, FACES } from './render/art.ts';
import { Camera } from './render/camera.ts';
import { FighterView } from './render/fighter.ts';
import { dress, slap } from './render/crowd.ts';
import { Fx, rays } from './render/fx.ts';
import { Puppet } from './render/puppet.ts';
import { Stage } from './render/stage.ts';
import { Bot, LEVELS } from './sim/ai.ts';
import { DT, Fight, type Ev } from './sim/fight.ts';
import { setFeel } from './sim/feel.ts';
import type { FighterId } from './sim/moves.ts';
import { DEV, Hud, Menu, pane } from './ui/hud.ts';
import { Input, touchPads } from './ui/input.ts';

type Mode = 'load' | 'title' | 'choose' | 'moves' | 'credits' | 'intro' | 'fight' | 'cine' | 'end' | 'pause';
const Q = new URLSearchParams(location.search), $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!, ui = $('#ui');
if (Q.get('feel') === 'off') setFeel(false); // the old movement, for comparing side by side
const load = document.createElement('div'); load.id = 'load'; load.innerHTML = '<h1>Kurukshetra</h1><div class="bar"><i></i></div><p>Gathering the warriors</p>'; ui.append(load);

async function boot(): Promise<void> {
  const canvas = $<HTMLCanvasElement>('#c'), c = canvas.getContext('2d', { alpha: false })!, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = Q.has('lo') || Math.min(innerWidth, innerHeight) * Math.min(devicePixelRatio, 2) < 860;
  const [art] = await Promise.all([Art.load(small, (u) => { load.querySelector<HTMLElement>('i')!.style.transform = `scaleX(${u})`; }), document.fonts.load("40px 'Rozha One'", 'Kधड़ाम').catch(() => [])]);
  const cam = new Camera(), stage = new Stage(art), fx = new Fx(), sound = new Sound(), hud = new Hud(ui), input = new Input(); cam.still = still;
  const views: Record<FighterId, FighterView> = { bhima: new FighterView(art, 'bhima'), duryodhana: new FighterView(art, 'dury') };

  let mode: Mode = 'load', g = new Fight(), bot: Bot | null = null, demo: Bot | null = null, two = false, level: keyof typeof LEVELS = 'warrior', blood = true, mine: FighterId = 'bhima', cine: Cine | null = null;
  let clock = 0, combatClock = 0, framePoseDt = 0, zoom = 0, zoomX = 0, zoomY = 0, fury = 0, furyX = 0, furyCol = '#b3151b', stark = 0, signal = 0, manual = false, paused: Mode = 'fight', resultWinner = 0, front = 0, choosePick = 0, told = false; // the whole opening plays once a visit, then only the challenge
  const pace = new Pace({ reduced: still }), gameClock = new GameClock();
  const signaller = dress(new Puppet(art, 'arjuna', 2)), prompter = dress(new Puppet(art, 'krishna', 5));

  // ---------- menus
  const blip = () => sound.ui();
  const go = (m: Mode) => {
    mode = m; title.hidden = m !== 'title'; choose.hidden = m !== 'choose'; moves.hidden = m !== 'moves'; credits.hidden = m !== 'credits'; end.hidden = m !== 'end'; pauseP.hidden = m !== 'pause';
    hud.show(m === 'fight' || m === 'pause'); hud.letterbox(m === 'intro' || m === 'cine'); pads.hidden = !(coarse && m === 'fight'); input.clear(); g.forget(); if (m === 'title') { hud.quiet(); hud.caption(''); sound.intensity = 0.12; }
  };
  const title = document.createElement('div'); title.id = 'title'; title.innerHTML = '<h1>Kurukshetra<br>The Last Duel</h1><p class="sub">Eighteen days of war end here, on the sacred ground of Samantapanchaka. Bhima and Duryodhana, mace against mace.</p><div class="menu"></div>'; ui.append(title);
  const names = { novice: 'Novice', warrior: 'Warrior', legend: 'Legend' } as const, order = ['novice', 'warrior', 'legend'] as const; let back: Mode = 'title';
  const mTitle = new Menu(title.querySelector('.menu')!, [{ label: 'Fight the computer', act: () => { two = false; sound.start(); sound.ui(true); go('choose'); } }, { label: 'Two players', act: () => { two = true; sound.start(); sound.ui(true); mine = 'bhima'; begin(true); } }, { label: 'Difficulty', note: () => names[level], act: () => { level = order[(order.indexOf(level) + 1) % 3]!; blip(); } }, { label: 'Moves', act: () => { back = 'title'; blip(); go('moves'); } }, { label: 'Sound', note: () => (sound.muted ? 'Off' : 'On'), act: () => sound.mute(!sound.muted) }, { label: 'Blood', note: () => (blood ? 'On' : 'Off'), act: () => { blood = !blood; blip(); } }, { label: 'Credits', act: () => { blip(); go('credits'); } }], blip);
  const choose = pane('choose', '<h2>Whose side do you take?</h2><div class="two"></div>');
  const mChoose = new Menu(choose.querySelector('.two')!, [{ label: `<span class="dev" lang="sa">${DEV['bhima']}</span><b>Bhima</b><p>The stronger arm. Slower, and every blow lands harder. He carries a vow.</p>`, act: () => pick('bhima') }, { label: `<span class="dev" lang="sa">${DEV['duryodhana']}</span><b>Duryodhana</b><p>The finer mace. Faster feet, quicker hands, and thirteen years of practice.</p>`, act: () => pick('duryodhana') }], () => { blip(); });
  const row = (n: string, d: string, k: string) => `<div><p>${n}<span>${d}</span></p><p>${k.split(' ').map((x) => `<kbd>${x}</kbd>`).join('')}</p></div>`;
  const moves = pane('moves', `<h2>Moves</h2><p class="law">Mace law forbids any blow below the navel. Strike the thighs and you gain fury and heavy damage, but you lose honour. Each honour lost makes every hit on you hurt 12% more for the rest of the match.</p><div class="moves">${row('Move, jump, crouch', 'Player two: arrow keys', 'A D W S')}${row('Dash', 'Tap a direction twice. Strike, jump or guard out of it', 'D D')}${row('Hop or leap', 'Tap for a low hop, hold for a full leap', 'W')}${row('Guard', 'Tap just before a blow lands to parry it. Frantic tapping only blocks', 'Space')}${row('Light, up to three in a row', 'Player two: comma', 'J')}${row('Splitting blow', 'Player two: full stop', 'K')}${row('Wheeling mace', 'Knocks down', 'Forward K')}${row('Earth to sky', 'Launches. Follow it with a charge', 'Back K')}${row('Forbidden blow', 'Only a crouching guard stops it. Costs honour', 'S K')}${row('Rising strike', 'Beats a leaping attacker', 'S J')}${row('Lion kick', 'Makes room. Player two: slash', 'L')}${row('Leaping smash', 'Must be guarded standing', 'W K')}${row('Wrestler’s hold', 'Beats a guard, loses to a blow. Same buttons break free', 'Space J')}${row('Charge', 'A third of your fury. Player two: quote', 'U')}${row('Fury of Vayu, Kaushika Leap', 'Full fury', 'S U')}${row('Finish', 'When the loser sways after round two', 'S U')}</div><p class="foot">A gamepad works too: X light, Y heavy, A kick, right trigger guard, B fury. Player two guards with right Shift.</p><div class="menu"></div>`);
  const mMoves = new Menu(moves.querySelector('.menu')!, [{ label: 'Back', act: () => { blip(); go(back); } }], blip);
  const credits = pane('credits', '<h2>Credits</h2><p class="law">Story after the Shalya Parva of the Mahabharata, sections 30 to 34 and 55 to 61, in the Ganguli translation. Speeches are shortened from it.</p><p class="foot">Characters and places: original designs drawn with an image model in the spirit of classic Indian mythological comics. Story scenes, faces and the onlookers’ movement: played live in code. Not affiliated with any publisher.<br>Narration made with a speech model. Drums and effects are synthesised in the browser.<br>Type: Rozha One, Kalam and Mukta, SIL Open Font License.</p><div class="menu"></div>');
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
  function begin(intro: boolean): void { sound.start(); if (intro && !Q.has('nointro')) { play('intro'); go('intro'); sound.intensity = 0.2; } else startFight(); }
  function play(kind: 'intro' | 'bhima' | 'dury'): void { cine = new Cine(kind, art, sound, (s, w) => hud.caption(s, w), still, kind === 'intro' && told); if (kind === 'intro') told = true; }
  function startFight(): void {
    cine = null; const seed = (Math.random() * 1e9) | 0; g = two ? new Fight() : new Fight(mine, mine === 'bhima' ? 'duryodhana' : 'bhima'); bot = two ? null : new Bot(1, LEVELS[level], Q.has('seed') ? Number(Q.get('seed')) : seed); demo = Q.has('demo') ? new Bot(0, LEVELS.legend, 5) : null; input.solo = !two;
    for (const v of Object.values(views)) v.reset(); for (const f of g.p) views[f.def.id].mark(f); fx.clear(); stage.crowd?.calm(true); hud.names(g, FACES); go('fight'); signal = fury = stark = zoom = 0; gameClock.reset(); pace.reset(); combatClock = framePoseDt = 0; cam.snap(g.p[0].x, g.p[1].x);
  }
  function finale(w: number): void { resultWinner = w; hud.quiet(); if (g.phase === 'cine') { play(g.p[w]!.def.id === 'bhima' ? 'bhima' : 'dury'); go('cine'); sound.intensity = 0.15; } }
  function results(finished: boolean): void {
    const id = g.p[resultWinner]!.def.id; end.querySelector('h2')!.textContent = `${id === 'bhima' ? 'Bhima' : 'Duryodhana'} wins`;
    end.querySelector('p')!.textContent = id === 'bhima' ? (finished ? 'So the Shalya Parva tells it. The blow that ended the war was also the blow that mace law forbade. Balarama has left for Dwaraka, and he does not forgive it.' : 'The king falls, but his thigh is whole. The vow made in the dice hall is still waiting.') : 'This is a what if. In the epic Duryodhana falls here. In your telling the vow is broken, and Hastinapura keeps its king.'; mEnd.select(0); go('end'); sound.intensity = 0.12;
  }
  const lens = (x: number, y: number, z = 1) => { zoom = z; zoomX = x; zoomY = y; };

  function onEvent(e: Ev): void {
    const viewOf = (i: number) => views[g.p[i]!.def.id];
    switch (e.t) {
      case 'swing': front = e.who; sound.whoosh(!!e.move.big); if (e.move.id === 'rush') { fx.dust(g.p[e.who]!.x, 10, 1); hud.note(e.who, 'Charge'); viewOf(e.who).rim = 0.6; viewOf(e.who).rimCol = '#ff8a1f'; } break;
      case 'super': front = e.who; sound.conch(1.1, 0.3); sound.whoosh(true); hud.note(e.who, e.move.name); viewOf(e.who).rim = 1.2; viewOf(e.who).rimCol = '#ffd34d'; lens(g.p[e.who]!.x, 1.4, 1.1); fury = 0.62; furyX = g.p[e.who]!.x; furyCol = g.p[e.who]!.def.id === 'bhima' ? '#d9541a' : '#7a1f63'; break;
      case 'forbidden': front = e.who; hud.note(e.who, 'Honour lost', true); sound.deny(); viewOf(e.who).rim = 0.8; viewOf(e.who).rimCol = '#ff3b26'; stage.crowd?.see('forbidden'); break;
      case 'hit': {
        const p = Math.min(1.5, e.dmg / 130), dir = g.p[1 - e.who]!.face, bad = !!e.move.forbidden; sound.hit(p, bad); if (e.dmg > 90) sound.clang(0.35); viewOf(e.who).flash = 1; viewOf(e.who).impact(dir, p, g.p[e.who]!.face); front = 1 - e.who; const at = viewOf(1 - e.who).contact(g.p[1 - e.who]!, g.p[e.who]!.x, e.x, e.y);
        fx.burst(at[0], at[1], 0.55 + p * 0.62, bad ? '#ff4a2a' : '#ffc928', '#fffdf0', e.dmg > 150 ? 'धड़ाम!' : ''); fx.sparks(at[0], at[1], dir, Math.round(4 + p * 9)); if (blood && e.dmg > 45) fx.blood(at[0], at[1], dir, Math.round(3 + p * 9)); cam.shake(0.2 + p * 0.42);
        hud.combo(1 - e.who, e.combo, g.p[1 - e.who]!.comboDmg); if (e.counter) hud.note(1 - e.who, 'Counter'); if (e.dmg > 85 && !bad) stage.crowd?.see(g.p[e.who]!.def.id === 'bhima' ? 'bhimaHit' : 'duryHit'); if (e.dmg > 150) lens(e.x, e.y); break; }
      case 'block': sound.clang(0.8); viewOf(e.who).impact(g.p[1 - e.who]!.face, 0.35, g.p[e.who]!.face); fx.burst(e.x, e.y, 0.42, '#d9ecff', '#ffffff'); fx.sparks(e.x, e.y, -g.p[e.who]!.face, 7, '#ffe9a8'); cam.shake(0.18); break;
      case 'parry': sound.clang(1.2, true); front = e.who; viewOf(1 - e.who).impact(g.p[e.who]!.face, 0.7, g.p[1 - e.who]!.face); fx.ring(e.x, e.y); fx.burst(e.x, e.y, 0.7, '#7fe0ff', '#ffffff'); fx.sparks(e.x, e.y, g.p[e.who]!.face, 16, '#bdf3ff'); cam.shake(0.35); hud.note(e.who, 'Parry'); viewOf(e.who).rim = 0.5; viewOf(e.who).rimCol = '#a5ecff'; stage.crowd?.see('parry'); break;
      case 'jump': fx.dust(e.x, 5, 0.7); sound.step(); break; case 'land': viewOf(e.who).land(e.v); fx.dust(e.x, Math.round(3 + e.v * 0.6), 0.5 + e.v * 0.05); sound.thud(0.15 + e.v * 0.035); if (e.v > 6) cam.shake(0.1); break;
      case 'dash': fx.dust(e.x - e.dir * 0.3, 6, 0.6, -e.dir); sound.step(); sound.whoosh(false); break; case 'skid': fx.dust(e.x + e.dir * 0.2, 3, 0.45, e.dir); sound.step(); break; case 'fall': fx.slam(e.x, 0.8); sound.thud(0.9); cam.shake(0.4); break; case 'step': sound.step(); fx.dust(e.x, 1, 0.35); break;
      case 'ko': lens(g.p[e.who]!.x, 1.2, 1.4); stark = 0.16; sound.rumble(); stage.crowd?.see('ko'); if (g.phase !== 'finish') hud.shout('Down', '', 1.6, true); break;
      case 'round': hud.shout(g.p[0].wins + g.p[1].wins >= 2 ? 'Last round' : `Round ${['one', 'two', 'three', 'four', 'five'][e.n - 1] ?? e.n}`, e.n === 1 ? 'Best of three' : '', 1.45); sound.conch(1.5, 0.32); hud.combo(0, 0, 0); hud.combo(1, 0, 0); for (const f of g.p) { views[f.def.id].reset(); views[f.def.id].mark(f); } fx.clear(); stage.crowd?.calm(); break;
      case 'fight': hud.shout('Fight', '', 0.75); sound.thud(1.2); break; case 'timeup': hud.shout('Time', '', 1.1); break;
      case 'finish': { hud.note(0, ''); hud.note(1, ''); const id = g.p[e.winner]!.def.id, human = e.winner === 0 || two; hud.shout(id === 'bhima' ? 'Keep the vow' : 'End the war', human ? (coarse ? 'Down and Fury' : e.winner === 0 ? 'S and U together' : 'Down and quote together') : '', 5.6, true); if (id === 'bhima') signal = 5; sound.conch(2.4, 0.3); if (id === 'bhima') stage.crowd?.see('signal'); break; }
      case 'nometer': if (e.who === 0 || two) { hud.note(e.who, 'Not enough fury', true); sound.deny(); } break; case 'match': finale(e.winner); break; case 'throw': sound.thud(0.6); break;
      case 'grab': front = 1 - e.who; sound.thud(0.3); fx.dust(e.x, 4, 0.5); hud.note(e.who, 'Held'); break;
      case 'escape': sound.clang(0.7); fx.ring(e.x, e.y); cam.shake(0.2); hud.note(e.who, 'Broke free'); viewOf(e.who).rim = 0.4; viewOf(e.who).rimCol = '#a5ecff'; break;
    }
  }

  // ---------- frame
  const step = () => {
    const [a, b] = input.masks(); for (const f of g.p) views[f.def.id].mark(f);
    const awake = g.hitstop === 0;
    g.step(demo ? demo.next(g) : a, bot ? bot.next(g) : b);
    if (awake) { combatClock += DT; framePoseDt += DT; for (const v of Object.values(views)) v.advanceReaction(DT); }
    const events = g.ev.splice(0); const cue = cueForEvents(events); if (cue) pace.request(cue);
    for (const e of events) onEvent(e);
  };
  const backdrop = (): Mode => (mode === 'pause' || (mode === 'moves' && back === 'pause') ? 'fight' : mode === 'end' ? (cine ? 'cine' : 'fight') : mode);
  function advance(dt: number): void {
    clock += dt; sound.tick(); if (mode === 'pause' || (mode === 'moves' && back === 'pause')) return;
    if ((mode === 'intro' || mode === 'cine') && cine) { cine.update(dt); if (cine.done) { if (mode === 'intro') startFight(); else results(true); } return; }
    if (signal > 0) { const u = 5 - signal; prompter.eyes(0.9, 0).feel('smile').pose({ head: 0.05 }).update(dt); signaller.feel(u < 0.5 ? 'worry' : 'stern').eyes(u < 0.5 ? -0.9 : 0.9, 0.1).pose({ ...(u > 0.5 ? slap(u - 0.5) : {}), lean: 0.05 }, 2.2).update(dt); }
    if (mode === 'choose') { choosePick += ((mChoose.i ? 1 : -1) - choosePick) * (1 - Math.exp(-dt * 9)); return; }
    if (mode === 'end' && cine) { cine.idle(dt); return; }
    if (mode !== 'fight' && mode !== 'end') return;
    let poseDt = 0;
    if (mode === 'fight') {
      framePoseDt = 0;
      gameClock.advance(dt, pace, () => { if (mode !== 'fight') return false; step(); return mode === 'fight'; });
      poseDt = framePoseDt;
      if (mode === 'fight' && g.phase === 'over' && g.phaseF > 110) results(false);
    } else {
      poseDt = dt; combatClock += dt; for (const v of Object.values(views)) v.advanceReaction(dt);
    }
    const [p, q] = g.p, frozen = g.hitstop > 0; for (const f of g.p) views[f.def.id].update(f, dt, poseDt, combatClock, frozen ? 1 : gameClock.remainder, g.phase, g.phaseF, frozen);
    fury = Math.max(0, fury - dt); signal = Math.max(0, signal - dt); stark = Math.max(0, stark - dt); zoom = Math.max(0, zoom - dt * 1.6); stage.update(dt); stage.crowd?.update(dt, p.x, q.x, 1 - Math.min(p.hp, q.hp) / 1000); fx.update(dt); cam.follow(dt, p.x, q.x, Math.max(p.y, q.y), zoom, zoomX, zoomY); cam.tick(dt);
    sound.intensity = g.phase === 'fight' ? 0.5 + 0.5 * (1 - Math.min(p.hp, q.hp) / 1000) : 0.35; hud.update(g);
  }

  function drawFight(): void {
    const W = canvas.width, H = canvas.height, sx = (x: number) => W / 2 + (x - cam.x) * cam.s, order = front ? [g.p[0], g.p[1]] : [g.p[1], g.p[0]];
    if (stark > 0 && !still) { rays(c, W, H, sx(zoomX), H * 0.5, '#ffd23a', '#fff3b8', clock); cam.world(c); for (const f of order) views[f.def.id].silhouette(c, f, '#160e10'); return; }
    if (fury > 0 && !still) rays(c, W, H, sx(furyX), H * 0.52, furyCol, '#160e10', clock); else stage.back(c, cam);
    cam.world(c); for (const f of order) views[f.def.id].shadow(c); fx.under(c); fx.behind(c);
    for (const f of order) { const v = views[f.def.id], shiver = g.hitstop > 0 && f.st === 'hit' ? Math.sin(clock * 190) * 0.022 : 0; if (f.i === front) v.swoosh(c, f); v.draw(c, f, shiver, clock); if (f.i !== front) v.swoosh(c, f); }
    fx.over(c, cam.y + H / cam.s / 2 - 0.62); if (fury <= 0) stage.front(c, cam);
    if (signal > 0 && g.phase === 'finish') drawSignal(W, H);
  }
  /** Arjuna strikes his thigh to remind Bhima of the vow: a small comic panel laid over the page. */
  function drawSignal(W: number, H: number): void {
    const u = 5 - signal, k = still ? 1 : 1 - (1 - Math.min(1, u / 0.22)) ** 3, a = Math.min(1, signal / 0.25), tall = W < H, w = tall ? W * 0.56 : Math.min(W * 0.27, H * 0.46), h = w * 0.8, b = Math.max(3, w * 0.014);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = a; c.translate(W * 0.03 + w / 2 - (1 - k) * w * 1.3, H * (tall ? 0.15 : 0.19) + h / 2); c.rotate(-0.035); c.fillStyle = '#160e10'; c.fillRect(-w / 2 - b * 3 + b * 2, -h / 2 - b * 3 + b * 3, w + b * 6, h + b * 6); c.fillRect(-w / 2 - b * 3, -h / 2 - b * 3, w + b * 6, h + b * 6); c.fillStyle = '#f8ead0'; c.fillRect(-w / 2 - b * 2, -h / 2 - b * 2, w + b * 4, h + b * 4);
    c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip(); c.fillStyle = '#f2a08a'; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = '#f9d29a'; c.beginPath(); c.arc(w * 0.12, 0, h * 0.42, 0, 7); c.fill(); const m = h / 1.42; for (const [f, x] of [[prompter, -0.5], [signaller, 0.24]] as const) { c.save(); c.translate(x * m, h / 2 + 0.52 * m); c.scale(m, m); f.draw(c); c.restore(); } c.restore();
  }
  /** Title art, kept to the side that has room for the menu. */
  function drawTitle(): void {
    const W = canvas.width, H = canvas.height, p = art.pic('p_title'), tall = W / H < 1.1, k = Math.max(W / p.width, (tall ? H * 0.62 : H) / p.height) * (1.03 + (still ? 0 : Math.sin(clock * 0.22) * 0.02)), w = p.width * k, h = p.height * k, a = tall ? 0.71 : 1;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#1d3f42'; c.fillRect(0, 0, W, H); c.drawImage(p, tall ? Math.min(0, Math.max(W - w, W / 2 - w * a)) : (W - w) * 0.9, tall ? 0 : (H - h) * 0.35, w, h);
  }
  /** Two halves of a comic page, one per fighter; the chosen side grows. */
  function drawChoose(): void {
    const W = canvas.width, H = canvas.height, cut = W * (0.5 - choosePick * 0.07), lean = H * 0.09, base = H * (W / H < 1 ? 0.6 : 0.72);
    const half = (id: 'bhima' | 'dury', left: boolean) => {
      const on = left ? 0.5 - choosePick / 2 : 0.5 + choosePick / 2, x = left ? cut / 2 : (W + cut) / 2; c.save(); c.beginPath(); if (left) { c.moveTo(0, 0); c.lineTo(cut + lean, 0); c.lineTo(cut - lean, H); c.lineTo(0, H); } else { c.moveTo(cut + lean, 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(cut - lean, H); } c.closePath(); c.clip();
      rays(c, W, H, x, base - H * 0.3, left ? '#f2a52e' : '#8a3a86', left ? '#e2861c' : '#6f2a70', 0); const n = `${id}_${on > 0.5 ? 'roar' : left ? 'calm' : 'proud'}`, e = art.entry(n), s = Math.min(H * 0.275, W * (W < H ? 0.27 : 0.21)) * (0.88 + on * 0.2), br = 1 + Math.sin(clock * 2.6) * 0.007;
      c.translate(x, base); c.fillStyle = 'rgba(30,8,20,.5)'; c.beginPath(); c.ellipse(0, 0, s * 0.62, s * 0.07, 0, 0, 7); c.fill(); c.scale((left ? 1 : -1) * s, s * br); c.drawImage(art.pic(n), -e.w * e.ax, -e.h + 0.03, e.w, e.h); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = `rgba(28,8,22,${0.42 * (1 - on)})`; c.fillRect(0, 0, W, H); c.restore();
    };
    half('bhima', true); half('dury', false); c.setTransform(1, 0, 0, 1, 0, 0); c.strokeStyle = '#160e10'; c.lineWidth = H * 0.026; c.beginPath(); c.moveTo(cut + lean, 0); c.lineTo(cut - lean, H); c.stroke(); c.strokeStyle = '#f7ead0'; c.lineWidth = H * 0.013; c.stroke();
  }
  function draw(): void { c.imageSmoothingQuality = 'high'; const b = backdrop(); if ((b === 'intro' || b === 'cine') && cine) cine.draw(c, canvas.width, canvas.height); else if (b === 'fight') drawFight(); else if (b === 'choose') drawChoose(); else drawTitle(); }

  const perf = document.createElement('div'); perf.id = 'perf'; perf.hidden = !Q.has('perf'); ui.append(perf); const ft: number[] = []; let scale = 1, sinceScale = 0, climbs = 6; // sharpness drops when slow and climbs back a few times when it is smooth again
  function resize(): void { const pr = Math.min(devicePixelRatio, 2, 1600 / innerHeight + 0.4) * scale; canvas.width = Math.max(2, Math.round(innerWidth * pr)); canvas.height = Math.max(2, Math.round(innerHeight * pr)); const h = cam.h; cam.resize(canvas.width, canvas.height); cam.s *= canvas.height / h; }
  addEventListener('resize', () => { resize(); draw(); });
  let last = performance.now();
  function frame(now: number): void {
    requestAnimationFrame(frame); if (manual) return; const ms = Math.min(100, now - last); last = now; input.poll(); advance(Math.min(ms / 1000, 0.05)); draw();
    ft.push(ms); if (ft.length > 60) ft.shift(); sinceScale += ms;
    // drop the drawing size on slow machines rather than the frame rate
    if (sinceScale > 1500 && ft.length === 60 && !document.hidden) { const m = [...ft].sort((a, b) => a - b)[30]!; if (m > 21 && scale > 0.6) { scale = Math.max(0.6, scale - 0.14); resize(); draw(); sinceScale = 0; } else if (m < 18 && scale < 1 && climbs > 0 && sinceScale > 8000) { climbs--; scale = Math.min(1, scale + 0.14); resize(); draw(); sinceScale = 0; } }
    if (!perf.hidden) { const s = [...ft].sort((a, b) => a - b); perf.textContent = `median ${s[30]?.toFixed(1)} ms  worst ${s.at(-1)?.toFixed(1)} ms\n${canvas.width}x${canvas.height}  scale ${scale.toFixed(2)}`; }
  }
  // ---------- hooks for automated tests
  const w = window as unknown as Record<string, unknown>;
  w['render_game_to_text'] = () => JSON.stringify({ note: 'x in metres, right positive; y up; frames at 60 Hz', mode, phase: g.phase, round: g.round, time: Math.ceil(g.time), cineT: cine ? +cine.t.toFixed(2) : null, pace: { scale: +pace.scale.toFixed(3), kind: pace.kind, active: pace.active }, simTime: +gameClock.simTime.toFixed(3), fighters: g.p.map((f) => ({ id: f.def.id, x: +f.x.toFixed(2), y: +f.y.toFixed(2), face: f.face, state: f.st, move: f.move?.id ?? null, f: f.f, hp: f.hp, fury: Math.round(f.meter), honour: f.honour, wins: f.wins })) });
  w['advanceTime'] = (ms: number, render = true) => { manual = true; const n = Math.max(1, Math.round(ms / (1000 / 60))); for (let i = 0; i < n; i++) advance(1 / 60); if (render) draw(); };
  w['resumeTime'] = () => { manual = false; last = performance.now(); }; w['__g'] = () => g; w['__play'] = (k: 'intro' | 'bhima' | 'dury') => { sound.start(); resultWinner = 0; told = false; play(k); go(k === 'intro' ? 'intro' : 'cine'); };

  resize(); go('title'); draw(); sound.preload(); load.remove(); last = performance.now(); w['ready'] = true; if (Q.has('hold')) manual = true; requestAnimationFrame(frame);
}
boot().catch((e: unknown) => { console.error(e); load.querySelector('p')!.textContent = 'The game could not start. Please check your connection and reload to try again.'; });
