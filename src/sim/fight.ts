import { FEEL, fr, jumpGravity, jumpLaunch } from './feel.ts';
import { FIGHTERS, total, type FighterDef, type FighterId, type Move } from './moves.ts';

export const DT = 1 / 60, ARENA = 5.4, MAX_HP = 1000, ROUND_TIME = 75, BUFFER = 7, PARRY = 8, BODY = 0.42;
/** Frames without touching guard before a press can parry again; frames a grab can be escaped; frames safe from grabs after being stunned. */
export const PARRY_REST = 30, GRAB_HOLD = 16, GRAB_SAFE = 6;
export const B = { L: 1, R: 2, U: 4, D: 8, LIGHT: 16, HEAVY: 32, KICK: 64, GUARD: 128, SPECIAL: 256 } as const;
const ACTIONS = [B.SPECIAL, B.HEAVY, B.KICK, B.LIGHT] as const;

export type State = 'stand' | 'walk' | 'dash' | 'crouch' | 'jump' | 'attack' | 'hit' | 'block' | 'air' | 'down' | 'rise' | 'parried' | 'dizzy' | 'win';
export type Phase = 'intro' | 'fight' | 'ko' | 'finish' | 'cine' | 'over';
export type Ev =
  | { t: 'swing' | 'super' | 'forbidden' | 'throw'; who: number; move: Move }
  | { t: 'hit'; who: number; x: number; y: number; dmg: number; move: Move; combo: number; counter: boolean }
  | { t: 'block' | 'parry'; who: number; x: number; y: number; move: Move }
  | { t: 'grab' | 'escape'; who: number; x: number; y: number }
  | { t: 'jump' | 'fall' | 'step'; who: number; x: number }
  | { t: 'land'; who: number; x: number; v: number }
  | { t: 'dash' | 'skid'; who: number; x: number; dir: number }
  | { t: 'ko'; who: number } | { t: 'round'; n: number } | { t: 'fight' } | { t: 'timeup' } | { t: 'finish'; winner: number } | { t: 'match'; winner: number }
  | { t: 'nometer'; who: number };

export interface Fighter {
  def: FighterDef; i: number; x: number; y: number; vx: number; vy: number; face: 1 | -1;
  st: State; f: number; move: Move | null; touched: boolean; stun: number; guardAge: number; low: boolean; walkDir: number; walkPhase: number;
  hp: number; ghost: number; meter: number; honour: number; combo: number; comboDmg: number; juggle: number; wins: number;
  held: number; prev: number; buf: number; bufBtn: number; bufDir: number; react: number; crouchT: number; armorUsed: boolean;
  /** Raw held buttons, last direction tapped and when, a dash waiting to start, and whether this jump was cut short. */
  raw: number; tapDir: number; tapAt: number; dashDir: number; dashBuf: number; dashAt: number; cut: boolean;
  /** When guard was last pressed, whether that press may parry, frames left safe from grabs, and whether a grab holds this fighter. */
  guardAt: number; sharp: boolean; safe: number; caught: boolean;
}

export class Fight {
  readonly p: [Fighter, Fighter]; phase: Phase = 'intro'; phaseF = 0; round = 1; time = ROUND_TIME; frame = 0; hitstop = 0; ev: Ev[] = []; winner = -1; finishLeft = 0;
  /** A grab that has landed and can still be escaped: who holds, and for how long. */
  clinch: { by: number; f: number } | null = null;
  constructor(a: FighterId = 'bhima', b: FighterId = 'duryodhana') { this.p = [this.make(FIGHTERS[a], 0), this.make(FIGHTERS[b], 1)]; this.reset(); }
  private make(def: FighterDef, i: number): Fighter {
    return { def, i, x: 0, y: 0, vx: 0, vy: 0, face: i ? -1 : 1, st: 'stand', f: 0, move: null, touched: false, stun: 0, guardAge: 99, low: false, walkDir: 0, walkPhase: 0, hp: MAX_HP, ghost: MAX_HP, meter: 0, honour: 3, combo: 0, comboDmg: 0, juggle: 0, wins: 0, held: 0, prev: 0, buf: 0, bufBtn: 0, bufDir: 0, react: 0, crouchT: 0, armorUsed: false, raw: 0, tapDir: 0, tapAt: -99, dashDir: 0, dashBuf: 0, dashAt: -99, cut: false, guardAt: -99, sharp: false, safe: 0, caught: false };
  }
  private reset(): void {
    for (const f of this.p) Object.assign(f, { x: f.i ? 1.5 : -1.5, y: 0, vx: 0, vy: 0, face: f.i ? -1 : 1, st: 'stand', f: 0, move: null, touched: false, stun: 0, hp: MAX_HP, ghost: MAX_HP, combo: 0, comboDmg: 0, juggle: 0, buf: 0, bufBtn: 0, crouchT: 0, guardAge: 99, guardAt: -99, sharp: false, safe: 0, caught: false }); this.forget(); this.clinch = null;
    this.time = ROUND_TIME; this.phase = 'intro'; this.phaseF = 0; this.hitstop = 0; this.ev.push({ t: 'round', n: this.round });
  }

  /** Drops waiting inputs, so nothing fires by itself after a pause or a new round. */
  forget(): void { for (const f of this.p) { f.buf = f.bufBtn = f.dashBuf = 0; f.tapDir = 0; f.tapAt = -99; } }

  /** Advances one 60 Hz frame. `a` and `b` are held-button masks. */
  step(a: number, b: number): void {
    this.frame++; const [p, q] = this.p;
    this.read(p, a); this.read(q, b);
    if (this.hitstop > 0) { this.hitstop--; return; }
    if (this.clinch) { this.hold(); return; }
    this.phaseF++;
    const live = this.phase === 'fight';
    for (const f of this.p) { if (f.buf > 0 && --f.buf === 0) f.bufBtn = 0; if (f.dashBuf > 0) f.dashBuf--; }
    if (this.phase === 'intro' && this.phaseF >= 100) { this.phase = 'fight'; this.phaseF = 0; this.ev.push({ t: 'fight' }); }
    if (live) { this.time -= DT; if (this.time <= 0) { this.time = 0; this.timeUp(); } }
    if (this.phase === 'ko' && this.phaseF === 150) this.nextRound();
    if (this.phase === 'finish') { this.finishLeft -= DT; if (this.finishLeft <= 0) this.end(false); }
    for (const f of this.p) this.update(f, this.p[1 - f.i]!);
    this.pushApart(p, q);
    if (this.phase === 'fight' || this.phase === 'finish') { const mp = p.move, mq = q.move, both = [this.contact(p, q), this.contact(q, p)], ha = both[0] && !(mp!.throws && both[1] && !mq!.throws), hb = both[1] && !(mq!.throws && both[0] && !mp!.throws); if (ha) this.resolve(p, q, mp!); if (hb && this.phase === 'fight') this.resolve(q, p, mq!); }
    for (const f of this.p) f.x = Math.max(-ARENA, Math.min(ARENA, f.x));
    for (const f of this.p) if (f.st === 'hit' || f.st === 'block' || f.st === 'down' || f.st === 'rise') f.safe = GRAB_SAFE; else if (f.safe > 0) f.safe--;
    for (const f of this.p) { const o = this.p[1 - f.i]!; if (f.st !== 'hit' && f.st !== 'air' && f.st !== 'down') { if (o.combo && f.st !== 'rise') { o.combo = 0; o.comboDmg = 0; } f.juggle = 0; f.ghost += (f.hp - f.ghost) * 0.08; } }
  }

  private read(f: Fighter, h: number): void {
    const both = B.L | B.R, raw = h;
    if ((h & both) === both) { // the newest direction wins; the older one returns when it is let go
      const fresh = h & ~f.raw & both; h &= ~both; if (FEEL.on.newest) h |= fresh === B.L || fresh === B.R ? fresh : f.held & both || B.R;
    }
    f.raw = raw; f.prev = f.held; f.held = h; const down = h & ~f.prev, size = FEEL.on.exits ? fr(FEEL.bufferMs) : BUFFER, tap = down & both;
    if (tap) {
      if (FEEL.on.dash && tap === f.tapDir && this.frame - f.tapAt <= fr(FEEL.doubleTapMs)) { f.dashDir = tap === B.R ? 1 : -1; f.dashBuf = 6; f.tapDir = 0; } else { f.tapDir = tap; f.tapAt = this.frame; }
    }
    for (const b of ACTIONS) if (down & b) { f.bufBtn = b; f.buf = size; f.bufDir = h & 15; break; }
    if (down & B.U && !f.bufBtn) { f.bufBtn = B.U; f.buf = size; f.bufDir = h & 15; }
    if (down & B.GUARD) { f.sharp = this.frame - f.guardAt >= PARRY_REST; f.guardAt = this.frame; }
    if (down & B.GUARD) f.guardAge = 0; else if (h & B.GUARD) f.guardAge++; else f.guardAge = 99;
  }
  /** The grip before a throw. The held fighter breaks it with a grab of their own. */
  private hold(): void {
    const c = this.clinch!, a = this.p[c.by]!, d = this.p[1 - c.by]!; c.f++;
    if (d.bufBtn === B.LIGHT && d.held & B.GUARD) { this.escape(a, d); return; }
    if (c.f >= GRAB_HOLD) { this.clinch = null; d.caught = false; this.resolve(a, d, a.move!, true); }
  }
  private escape(a: Fighter, d: Fighter): void {
    this.clinch = null; d.caught = false; this.ev.push({ t: 'escape', who: d.i, x: (a.x + d.x) / 2, y: 1.4 });
    for (const [f, o] of [[a, d], [d, a]] as const) { f.bufBtn = f.buf = 0; f.face = o.x >= f.x ? 1 : -1; this.set(f, 'block'); f.low = false; f.stun = 16; f.vx = -f.face * 4.2; }
  }
  private fwd(f: Fighter, dir: number): boolean { return !!(dir & (f.face > 0 ? B.R : B.L)); }
  private bwd(f: Fighter, dir: number): boolean { return !!(dir & (f.face > 0 ? B.L : B.R)); }
  private set(f: Fighter, st: State): void { f.st = st; f.f = 0; if (st !== 'attack') f.move = null; }

  private choose(f: Fighter): string | null {
    const b = f.bufBtn, d = f.bufDir | (f.held & 15), low = !!(d & B.D);
    if (!b) return null;
    if (b === B.LIGHT && f.held & B.GUARD) return 'throw';
    if (b === B.LIGHT) return low ? 'crouch' : 'light1';
    if (b === B.HEAVY) return low ? 'thigh' : this.bwd(f, d) ? 'launch' : this.fwd(f, d) ? 'swing' : 'heavy';
    if (b === B.KICK) return 'kick';
    if (b === B.SPECIAL) return low || f.meter >= 100 ? 'super' : 'rush';
    return null;
  }
  private start(f: Fighter, id: string): boolean {
    const mv = f.def.moves[id]!;
    if (this.phase === 'finish') return false; // the finisher is free; never let an early press be refused for lack of fury
    if (mv.cost > f.meter) { f.bufBtn = 0; this.ev.push({ t: 'nometer', who: f.i }); return false; }
    f.meter -= mv.cost; f.bufBtn = 0; f.buf = 0; f.move = mv; f.st = 'attack'; f.f = 0; f.touched = false; f.armorUsed = false; if (!mv.air) f.vx = FEEL.on.carry && f.vx * f.face > 0 ? f.vx * FEEL.attackCarry : 0;
    if (mv.forbidden) { f.honour = Math.max(0, f.honour - 1); this.ev.push({ t: 'forbidden', who: f.i, move: mv }); }
    this.ev.push({ t: id === 'super' ? 'super' : 'swing', who: f.i, move: mv }); return true;
  }

  private update(f: Fighter, o: Fighter): void {
    f.f++; const live = this.phase === 'fight' || (this.phase === 'finish' && f.i === this.winner);
    const free = f.st === 'stand' || f.st === 'walk' || f.st === 'crouch';
    if (free) {
      f.face = o.x >= f.x ? 1 : -1;
      f.crouchT += (((live && f.held & B.D) ? 1 : 0) - f.crouchT) * 0.35;
      if (!live) { if (f.st !== 'stand') this.set(f, 'stand'); f.vx = 0; return; }
      if (f.bufBtn === B.U) { this.jump(f); return; }
      if (f.dashBuf > 0 && this.frame - f.dashAt > fr(FEEL.dashMs + FEEL.dashRestMs) && !(f.held & (B.D | B.GUARD))) {
        f.dashBuf = 0; f.dashAt = this.frame; f.vx = f.dashDir * (f.dashDir === f.face ? f.def.walk * FEEL.walkScale * FEEL.dashScale : f.def.back * FEEL.walkScale * FEEL.backDashScale); f.walkDir = f.dashDir * f.face; this.set(f, 'dash'); this.ev.push({ t: 'dash', who: f.i, x: f.x, dir: f.dashDir }); return;
      }
      if (this.phase === 'finish' && this.phaseF > 40 && f.held & B.D && f.held & B.SPECIAL) { this.end(true); return; }
      const id = this.choose(f);
      if (id && this.phase === 'finish') { f.bufBtn = 0; if (id === 'super' || id === 'rush') this.end(true); return; }
      if (id && this.start(f, id)) return;
      const want: State = f.held & B.D ? 'crouch' : (f.held & (B.L | B.R)) && !(f.held & B.GUARD) ? 'walk' : 'stand';
      if (want !== f.st) this.set(f, want);
      if (want === 'walk') {
        const dir = f.held & B.R ? 1 : -1, sp = (dir === f.face ? f.def.walk : f.def.back) * (FEEL.on.ramp ? FEEL.walkScale : 1); if (FEEL.on.ramp) this.ramp(f, dir * sp, sp); else f.vx = dir * sp; f.x += f.vx * DT; f.walkDir = dir * f.face;
        const before = Math.floor(f.walkPhase * 2); f.walkPhase += (f.vx * f.face * DT) / 1.25; if (Math.floor(f.walkPhase * 2) !== before) this.ev.push({ t: 'step', who: f.i, x: f.x });
      } else if (FEEL.on.ramp) { this.ramp(f, 0, f.def.walk * FEEL.walkScale); f.x += f.vx * DT; } else f.vx = 0;
    } else if (f.st === 'dash') {
      const ahead = f.vx * f.face > 0; if (ahead && Math.abs(o.x - f.x) <= BODY * 2 + 0.03 && Math.abs(o.y - f.y) < 1.25) f.vx = 0; f.x += f.vx * DT;
      if (live && f.f >= fr(FEEL.dashCancelMs)) { if (f.bufBtn === B.U) { this.jump(f); return; } const id = this.phase === 'finish' ? null : this.choose(f); if (id && this.start(f, id)) return; if (f.held & B.GUARD) { f.vx *= 0.3; this.set(f, 'stand'); return; } }
      if (f.f >= fr(FEEL.dashMs) || !live) { f.vx *= FEEL.dashExitShare; this.set(f, 'stand'); }
    } else if (f.st === 'jump') {
      this.fly(f); if (f.bufBtn & (B.LIGHT | B.HEAVY | B.KICK) && live) { f.bufBtn = 0; this.start(f, 'air'); return; }
      if (f.y <= 0) this.land(f);
    } else if (f.st === 'attack') {
      const mv = f.move!;
      if (mv.air) { this.fly(f); if (f.y <= 0) { this.land(f); return; } }
      else {
        const gap = Math.abs(o.x - f.x); if (f.f <= mv.startup && gap > BODY * 2 + 0.15) f.x += (f.face * mv.lunge) / mv.startup;
        if (f.vx) { if (gap > BODY * 2 + 0.05) f.x += f.vx * DT; f.vx *= FEEL.attackDrag; if (Math.abs(f.vx) < 0.05) f.vx = 0; }
        if (f.touched && f.f > mv.startup + 1 && f.bufBtn) { let id = this.choose(f); if (id === 'light1') id = mv.id === 'light1' ? 'light2' : 'light3'; if (id && mv.into.includes(id)) { f.face = o.x >= f.x ? 1 : -1; this.start(f, id); return; } }
        // light blows let go early if you want to move; heavy ones keep you to your choice
        if (FEEL.on.exits && !mv.big && !mv.throws && f.f >= mv.startup + mv.active + mv.recovery * FEEL.exitAfterShare && (f.held & (B.L | B.R | B.GUARD) || f.dashBuf || f.bufBtn === B.U)) { this.set(f, 'stand'); return; }
        if (f.f >= total(mv)) this.set(f, 'stand');
      }
    } else if (f.st === 'hit' || f.st === 'block' || f.st === 'parried') {
      f.x += f.vx * DT; f.vx *= 0.86; if (f.f >= f.stun) this.set(f, 'stand');
    } else if (f.st === 'air') {
      this.gravity(f, 15.5); if (f.y <= 0) { this.set(f, 'down'); f.vy = 0; f.vx *= 0.35; this.ev.push({ t: 'fall', who: f.i, x: f.x }); }
    } else if (f.st === 'down') {
      f.x += f.vx * DT; f.vx *= 0.88; if (f.f >= 34 && f.hp > 0 && this.phase !== 'cine') this.set(f, 'rise');
    } else if (f.st === 'rise') { if (f.f >= 38) { f.face = o.x >= f.x ? 1 : -1; this.set(f, 'stand'); } }
  }
  /** Moves speed towards a target: quick to start, quicker to stop, quickest to turn. */
  private ramp(f: Fighter, want: number, top: number): void {
    const turning = want !== 0 && f.vx * want < 0; if (turning && Math.abs(f.vx) > top * 0.7) this.ev.push({ t: 'skid', who: f.i, x: f.x, dir: Math.sign(f.vx) });
    const over = want !== 0 && !turning && Math.abs(f.vx) > Math.abs(want), rate = (top / ((want === 0 || over ? FEEL.stopMs : FEEL.startMs) / 1000)) * (turning ? FEEL.turnBoost : 1) * DT, gap = want - f.vx;
    f.vx = Math.abs(gap) <= rate ? want : f.vx + Math.sign(gap) * rate;
  }
  private jump(f: Fighter): void {
    f.bufBtn = 0; f.buf = 0; f.cut = false; const d = f.held & B.R ? 1 : f.held & B.L ? -1 : 0, own = FEEL.on.carry && f.vx * d > 0 ? Math.min(FEEL.jumpSpeedMax, Math.abs(f.vx) * 0.85) : 0;
    f.vx = d * Math.max(FEEL.jumpSpeed, own); f.vy = FEEL.on.jump ? jumpLaunch() : 6.3; this.set(f, 'jump'); this.ev.push({ t: 'jump', who: f.i, x: f.x });
  }
  /** A tap hops, a hold leaps, the fall is faster than the rise, and you can still lean on it in the air. */
  private fly(f: Fighter): void {
    if (!FEEL.on.jump) { this.gravity(f, 17); return; }
    const up = !!(f.held & B.U), v0 = jumpLaunch(); let g = jumpGravity();
    if (f.st === 'jump') {
      if (!up && !f.cut && f.vy > 0 && f.f >= fr(FEEL.hopMinMs)) { f.cut = true; f.vy *= FEEL.hopCut; }
      const d = f.held & B.R ? 1 : f.held & B.L ? -1 : 0; if (d && f.vx * d < FEEL.jumpSpeed) f.vx = d * Math.min(FEEL.jumpSpeed, f.vx * d + FEEL.airAccel * DT);
    }
    if (Math.abs(f.vy) < v0 * FEEL.hangShare && up && !f.cut) g *= FEEL.hangGravity; else if (f.vy < 0) g *= FEEL.fallGravity;
    this.gravity(f, g);
  }
  private land(f: Fighter): void { const v = -f.vy; f.vy = 0; this.set(f, 'stand'); f.vx *= FEEL.on.carry ? 0.6 : 0; this.ev.push({ t: 'land', who: f.i, x: f.x, v }); }
  private gravity(f: Fighter, g: number): void { f.x += f.vx * DT; f.vy -= g * DT; f.y += f.vy * DT; if (f.y <= 0) f.y = 0; }

  private pushApart(a: Fighter, b: Fighter): void {
    const lim = (f: Fighter) => { f.x = Math.max(-ARENA, Math.min(ARENA, f.x)); };
    lim(a); lim(b); const flat = (f: Fighter) => f.st === 'down' || f.st === 'rise' && f.f < 20;
    if (flat(a) || flat(b) || Math.abs(a.y - b.y) > 1.25) return;
    const d = b.x - a.x, need = BODY * 2, over = need - Math.abs(d); if (over <= 0) return;
    const s = d === 0 ? a.face : Math.sign(d); a.x -= (s * over) / 2; b.x += (s * over) / 2; lim(a); lim(b);
    const left = need - Math.abs(b.x - a.x); if (left > 0) { if (Math.abs(a.x) >= ARENA) b.x += s * left; else a.x -= s * left; }
  }

  private contact(a: Fighter, d: Fighter): boolean {
    const mv = a.move; if (a.st !== 'attack' || !mv || a.touched || a.f <= mv.startup || a.f > mv.startup + mv.active) return false;
    if (d.st === 'down' || d.st === 'rise' || (mv.throws && (d.st === 'jump' || d.st === 'air' || d.st === 'hit' || d.st === 'block' || d.safe > 0 || d.y > 0.1))) return false;
    if (mv.air && d.move?.ducks && d.f >= d.move.ducks && d.f <= d.move.startup + d.move.active) return false;
    if (d.st === 'dash' && d.walkDir < 0 && d.f <= fr(FEEL.slipMs)) return false;
    const dx = (d.x - a.x) * a.face; if (dx < -0.35 || dx > mv.reach + BODY * 0.6) return false;
    const top = d.y + (d.st === 'crouch' ? 1.35 : d.st === 'air' ? 1.2 : 1.85), y0 = a.y + mv.y0, y1 = a.y + mv.y1;
    return y1 >= d.y && y0 <= top;
  }

  private resolve(a: Fighter, d: Fighter, mv: Move, gripped = false): void {
    if (mv.throws && !gripped) {
      if (this.clinch) { this.escape(d, a); return; } // both grabbed at once
      a.touched = true; d.caught = true; this.clinch = { by: a.i, f: 0 }; this.ev.push({ t: 'grab', who: d.i, x: (a.x + d.x) / 2, y: 1.4 });
      if (d.st === 'attack' && d.move?.throws) this.escape(a, d); return;
    }
    a.touched = true; const o = d, x = (a.x + d.x) / 2 + a.face * 0.2, y = mv.forbidden ? 0.75 : d.y + (d.st === 'crouch' ? 1.1 : 1.45);
    const canGuard = (d.st === 'stand' || d.st === 'walk' || d.st === 'crouch' || d.st === 'block') && !!(d.held & B.GUARD) && mv.guard !== 'none';
    const low = !!(d.held & B.D), right = mv.guard === 'any' || (mv.guard === 'crouch') === low;
    if (canGuard && right) {
      if (d.sharp && d.guardAge <= PARRY && d.st !== 'block') {
        d.guardAt = -99; this.set(a, 'parried'); a.stun = 42; a.vx = -a.face * 1.6; a.y = 0; d.meter = Math.min(100, d.meter + 15); this.set(d, 'stand'); this.hitstop = 6; this.ev.push({ t: 'parry', who: d.i, x, y, move: mv }); return;
      }
      this.set(d, 'block'); d.low = low; d.stun = mv.bstun; d.vx = a.face * mv.bpush * 9; d.hp = Math.max(1, d.hp - Math.round(mv.dmg * 0.08)); d.meter = Math.min(100, d.meter + 4); a.meter = Math.min(100, a.meter + mv.gain * 0.4);
      this.wall(a, d, mv.bpush); this.hitstop = Math.max(2, mv.stop - 2); this.ev.push({ t: 'block', who: d.i, x, y, move: mv }); return;
    }
    if (d.st === 'attack' && d.move?.armor && !d.armorUsed && !mv.throws && d.f <= d.move.startup && mv.id !== 'super') {
      d.armorUsed = true; d.hp = Math.max(1, d.hp - Math.round(mv.dmg * 0.5)); this.hitstop = 3; this.ev.push({ t: 'block', who: d.i, x, y, move: mv }); return;
    }
    const counter = d.st === 'attack' && d.f <= (d.move?.startup ?? 0) + (d.move?.active ?? 0);
    a.combo++; const scale = Math.max(0.35, 0.86 ** (a.combo - 1)) * (counter ? 1.2 : 1) * (1 + (3 - d.honour) * 0.12);
    const dmg = Math.round(mv.dmg * a.def.power * scale); a.comboDmg += dmg; d.hp = Math.max(0, d.hp - dmg);
    a.meter = Math.min(100, a.meter + mv.gain); d.meter = Math.min(100, d.meter + mv.gain * 0.5);
    this.hitstop = Math.min(6, mv.stop + (counter ? 1 : 0)); d.react = mv.forbidden ? 2 : mv.y1 < 1.2 ? 1 : 0;
    this.ev.push({ t: mv.throws ? 'throw' : 'hit', who: d.i, x, y, dmg, move: mv, combo: a.combo, counter } as Ev);
    if (mv.throws) this.ev.push({ t: 'hit', who: d.i, x, y, dmg, move: mv, combo: a.combo, counter });
    const airborne = d.st === 'air' || d.st === 'jump' || d.y > 0.05, ko = d.hp <= 0; let dir: number = a.face;
    if (mv.throws) { dir = -a.face; d.x = a.x + dir * 0.25; d.y = 0.7; }
    if (mv.launch || mv.knock || airborne || ko) {
      d.juggle++; const L = mv.launch ?? [2.2, 3.2], k = Math.max(0.35, 1 - (d.juggle - 1) * 0.22); this.set(o, 'air'); d.y = Math.max(d.y, 0.05); d.vx = dir * L[0]; d.vy = Math.max(airborne ? 3.4 : 2.8, L[1]) * k; d.face = dir > 0 ? -1 : 1;
    } else { this.set(d, 'hit'); d.stun = mv.stun; d.vx = a.face * mv.push * 9; d.face = a.face > 0 ? -1 : 1; this.wall(a, d, mv.push); }
    if (ko) this.ko(a, d);
  }
  private wall(a: Fighter, d: Fighter, push: number): void { if (Math.abs(d.x) > ARENA - 0.25 && !a.move?.air) a.x -= a.face * push * 0.8; }

  private ko(a: Fighter, d: Fighter): void {
    if (this.phase !== 'fight') return; a.wins++; this.winner = a.i; this.ev.push({ t: 'ko', who: d.i });
    if (a.wins >= 2) {
      // The last blow leaves the loser swaying: the vow is still to be kept.
      d.hp = 0; this.phase = 'finish'; this.phaseF = 0; this.finishLeft = 7; this.set(d, 'dizzy'); d.y = 0; d.vx = 0; d.vy = 0; d.face = a.face > 0 ? -1 : 1; this.ev.push({ t: 'finish', winner: a.i });
    } else { this.phase = 'ko'; this.phaseF = 0; }
  }
  private timeUp(): void {
    const [a, b] = this.p; this.ev.push({ t: 'timeup' }); if (a.hp === b.hp) { a.wins++; b.wins++; if (a.wins >= 2 && b.wins >= 2) { b.wins = 1; } this.winner = a.wins >= 2 ? 0 : -1; if (a.wins >= 2) { b.hp = 0; a.wins--; this.ko(a, b); return; } if (b.wins >= 2) { b.wins--; this.ko(b, a); return; } this.phase = 'ko'; this.phaseF = 0; return; }
    this.ko(a.hp > b.hp ? a : b, a.hp > b.hp ? b : a);
  }
  private nextRound(): void { this.round++; this.reset(); }
  private end(finished: boolean): void { this.phase = finished ? 'cine' : 'over'; this.phaseF = 0; this.ev.push({ t: 'match', winner: this.winner }); if (!finished) { const l = this.p[1 - this.winner]!; this.set(l, 'air'); l.vy = 2; l.vx = l.face * -1.2; l.y = 0.05; } this.set(this.p[this.winner]!, 'win'); }
}
