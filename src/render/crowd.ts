/**
 * The four onlookers, now played by the same complete 2D plates as the story.
 * Reactions are baked pose swaps with a small whole-plate sway, never a live
 * jointed puppet.
 */
import type { Art } from './art.ts';
import { StoryStage } from './story.ts';

type C = CanvasRenderingContext2D;
export type Watcher = 'krishna' | 'arjuna' | 'yudhishthira' | 'balarama';
export type Sight = 'forbidden' | 'bhimaHit' | 'duryHit' | 'parry' | 'ko' | 'signal';
interface Seat { n: Watcher; x: number; flip: boolean }
const SEATS: Seat[] = [
  { n: 'arjuna', x: -2.0, flip: false },
  { n: 'krishna', x: -0.72, flip: false },
  { n: 'yudhishthira', x: 0.85, flip: true },
  { n: 'balarama', x: 2.05, flip: true },
];
interface Act { id: string; hold: number; beat?: boolean }

const REST: Record<Watcher, string> = {
  krishna: 'krishna_calm', arjuna: 'arjuna_calm', yudhishthira: 'yudhi_calm', balarama: 'balarama_stand',
};

export class Crowd {
  private stage: StoryStage;
  private queue: { t: number; n: Watcher; a: Act }[] = [];
  private act = new Map<Watcher, { a: Act; left: number; beat: number }>();
  private shown = new Map<Watcher, string>();
  private temper = 0; private worry = 0; private t = 0;

  constructor(art: Art) {
    this.stage = new StoryStage(art);
    for (const s of SEATS) {
      this.stage.show(REST[s.n], { x: s.x, y: 0, flip: s.flip, sway: 0.006, bob: 0.008 });
      this.shown.set(s.n, REST[s.n]);
    }
  }
  /** `fresh` also forgets the forbidden blows, for a new match. */
  calm(fresh = false): void { this.queue.length = 0; this.act.clear(); this.worry = 0; if (fresh) this.temper = 0; }
  private later(t: number, n: Watcher, a: Act): void { this.queue.push({ t: this.t + t, n, a }); }
  private queueAct(t: number, n: Watcher, id: string, hold: number, beat = false): void { this.later(t, n, { id, hold, beat }); }

  see(s: Sight): void {
    const L = (t: number, n: Watcher, id: string, hold: number, beat = false) => this.queueAct(t, n, id, hold, beat);
    if (s === 'forbidden') {
      L(0.12, 'balarama', this.temper > 1 ? 'balarama_rage' : this.temper ? 'balarama_accuse' : 'balarama_stand', 3); this.temper++;
      L(0.3, 'yudhishthira', 'yudhi_worry', 2.2); L(0.55, 'arjuna', 'arjuna_worry', 1.5); L(0.8, 'krishna', 'krishna_smile', 1.8);
    } else if (s === 'bhimaHit') {
      L(0.08, 'yudhishthira', 'yudhi_shock', 1.2); L(0.2, 'arjuna', 'arjuna_stern', 1.3); L(0.5, 'krishna', 'krishna_stern', 1.4); L(0.35, 'balarama', 'balarama_smile', 1.1);
    } else if (s === 'duryHit') {
      L(0.12, 'arjuna', 'arjuna_signal_raise', 1.1); L(0.3, 'yudhishthira', 'yudhi_worry', 1); L(0.4, 'krishna', 'krishna_smile', 1.3); L(0.2, 'balarama', 'balarama_worry', 1.1);
    } else if (s === 'parry') {
      L(0.15, 'balarama', 'balarama_smile', 1.2); L(0.25, 'arjuna', 'arjuna_shock', 0.7);
    } else if (s === 'ko') {
      L(0.1, 'yudhishthira', 'yudhi_grief', 3); L(0.2, 'arjuna', 'arjuna_shock', 1.6); L(0.4, 'balarama', 'balarama_stand', 2.4); L(0.9, 'krishna', 'krishna_calm', 2);
    } else {
      L(0, 'krishna', 'krishna_smile', 5); L(0.35, 'arjuna', 'arjuna_stern', 5, true); L(0.2, 'yudhishthira', 'yudhi_worry', 5); L(1.2, 'balarama', 'balarama_stand', 4);
    }
  }

  /** `ax`, `bx` are the fighters; `danger` runs from 0 to 1 as somebody nears defeat. */
  update(dt: number, _ax: number, _bx: number, danger: number): void {
    this.t += dt; this.worry += (danger - this.worry) * (1 - Math.exp(-dt));
    this.queue = this.queue.filter((q) => {
      if (q.t > this.t) return true;
      this.act.set(q.n, { a: q.a, left: q.a.hold, beat: 0 });
      return false;
    });
    for (const s of SEATS) {
      const m = this.act.get(s.n);
      if (m && (m.left -= dt) <= 0) this.act.delete(s.n);
      if (m?.a.beat) m.beat += dt;
      const rest: string = s.n === 'yudhishthira' ? (this.worry > 0.35 ? 'yudhi_worry' : REST.yudhishthira)
        : s.n === 'balarama' ? (this.temper > 1 ? 'balarama_accuse' : this.temper ? 'balarama_worry' : REST.balarama)
          : s.n === 'arjuna' ? (this.worry > 0.55 ? 'arjuna_stern' : REST.arjuna) : REST.krishna;
      let id = m?.a.id ?? rest;
      if (m?.a.beat) { const u = m.beat % 0.95; id = u > 0.38 && u < 0.62 ? 'arjuna_signal_slap' : 'arjuna_signal_raise'; }
      if (this.shown.get(s.n) !== id) { this.stage.show(id, { x: s.x, flip: s.flip }); this.shown.set(s.n, id); }
    }
    this.stage.update(dt);
  }

  draw(c: C, y: number, scale: number): void {
    c.save(); c.translate(0, -y); c.scale(scale, scale); this.stage.draw(c); c.restore();
  }
}
