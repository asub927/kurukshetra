/**
 * The drawn story stage. Holds the fight-art plates that stand in for the
 * jointed figures in the six redrawn story beats, and paints them in the same
 * metre-based world the camera already uses.
 */
import type { Art } from './art.ts';
import type { CastWho } from './cast.ts';
import type { SpeechLevel } from '../audio/speech.ts';
import { PlateBuilder, type BuiltPlate } from './plates.ts';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export interface ActorPlace {
  x: number;
  y: number;
  s: number;
  flip: boolean;
  head: string | null;
  vx: number;
  sway: number;
  bob: number;
}

export interface ActorOptions {
  x?: number;
  y?: number;
  s?: number;
  flip?: boolean;
  head?: string | null;
  vx?: number;
  sway?: number;
  bob?: number;
}

export interface StageDraw {
  shade?: boolean;
  /** Pixel origin and pixels per metre, for scenes that do not use cam.world (the lake bed). */
  ox?: number;
  oy?: number;
  unit?: number;
  only?: CastWho;
}

interface ActorState extends ActorPlace {
  id: string;
  plate: BuiltPlate;
  talk: SpeechLevel;
  t: number;
  phase: number;
}

const phaseFor = (who: CastWho): number => (who === 'bhima' ? 0.7 : 2.1);

export class StoryStage {
  readonly plates: PlateBuilder;
  private actors = new Map<CastWho, ActorState>();
  private order: CastWho[] = [];

  constructor(art: Art, plates = new PlateBuilder(art)) { this.plates = plates; }

  get active(): boolean { return this.actors.size > 0; }
  get(who: CastWho): ActorState | undefined { return this.actors.get(who); }
  get first(): ActorState | undefined { return this.actors.get(this.order[0]!); }

  /** Put a plate on stage, or move an existing one. Plates carry their own owner. */
  show(id: string, o: ActorOptions = {}): BuiltPlate {
    const plate = this.plates.any(id), who = plate.who, prev = this.actors.get(who);
    if (prev) {
      prev.id = id; prev.plate = plate;
      if (o.head !== undefined) prev.head = o.head;
      if (o.x !== undefined) prev.x = o.x;
      if (o.y !== undefined) prev.y = o.y;
      if (o.s !== undefined) prev.s = o.s;
      if (o.flip !== undefined) prev.flip = o.flip;
      if (o.vx !== undefined) prev.vx = o.vx;
      if (o.sway !== undefined) prev.sway = o.sway;
      if (o.bob !== undefined) prev.bob = o.bob;
    } else {
      this.actors.set(who, {
        id, plate, talk: 0, t: 0, phase: phaseFor(who),
        x: o.x ?? 0, y: o.y ?? 0, s: o.s ?? 1, flip: !!o.flip,
        head: o.head ?? null, vx: o.vx ?? 0, sway: o.sway ?? 0, bob: o.bob ?? 0,
      });
    }
    if (!prev) this.order.push(who);
    return plate;
  }

  /** Change the drawing without resetting where the figure stands. */
  swap(id: string, head: string | null = null): BuiltPlate {
    const plate = this.plates.any(id);
    this.show(id, { head });
    return plate;
  }

  /** Swap only the drawn mouth level; an actor keeps its place in the depth order. */
  setTalk(who: CastWho, level: SpeechLevel): void {
    const a = this.actors.get(who); if (a) a.talk = level;
  }

  set(who: CastWho, o: ActorOptions): void {
    const a = this.actors.get(who); if (!a) return;
    if (o.x !== undefined) a.x = o.x;
    if (o.y !== undefined) a.y = o.y;
    if (o.s !== undefined) a.s = o.s;
    if (o.flip !== undefined) a.flip = o.flip;
    if (o.vx !== undefined) a.vx = o.vx;
    if (o.sway !== undefined) a.sway = o.sway;
    if (o.bob !== undefined) a.bob = o.bob;
    if (o.head !== undefined) a.head = o.head;
  }

  hide(who?: CastWho): void {
    if (!who) { this.actors.clear(); this.order = []; return; }
    this.actors.delete(who); this.order = this.order.filter((w) => w !== who);
  }

  update(dt: number): void {
    for (const who of this.order) {
      const a = this.actors.get(who)!;
      a.t += dt;
      if (a.vx) a.x += a.vx * dt;
    }
  }

  /** Mouth anchor in pixel space for the chosen stage transform. */
  mouthAt(o: { ox?: number; oy?: number; unit?: number } = {}, who?: CastWho): [number, number] | null {
    const a = who ? this.actors.get(who) : this.first;
    if (!a) return null;
    const ox = o.ox ?? 0, oy = o.oy ?? 0, unit = o.unit ?? 1, p = a.plate;
    const mx = p.mouth[0] * p.w - p.ax * p.w;
    const my = p.base + p.h - p.mouth[1] * p.h;
    return [ox + unit * (a.x + (a.flip ? -1 : 1) * a.s * mx), oy - unit * (a.y + a.s * my)];
  }

  private paint(c: C, p: BuiltPlate, a: ActorPlace, wobble = 0, talk: SpeechLevel = 0): void {
    const shown = talk ? this.plates.talk(p.id, talk) : p;
    c.save();
    c.translate(a.x, -a.y);
    c.rotate(wobble);
    c.scale(a.flip ? -a.s : a.s, a.s);
    c.translate(-p.w * p.ax, -(p.base + p.h));
    c.drawImage(shown.pic, 0, 0, p.w, p.h);
    if (a.head) {
      const h = this.plates.any(a.head);
      c.drawImage(h.pic, 0, 0, p.w, p.h);
    }
    c.restore();
  }

  private shadow(c: C, p: BuiltPlate, a: ActorPlace): void {
    const [rx, ry] = p.shadow;
    c.fillStyle = 'rgba(70,22,30,.42)';
    c.beginPath(); c.ellipse(a.x, -a.y, rx * a.s, ry * a.s, 0, 0, TAU); c.fill();
  }

  /** Draw every plate in the stage, or one of them. */
  draw(c: C, o: StageDraw = {}): void {
    const ox = o.ox ?? 0, oy = o.oy ?? 0, unit = o.unit ?? 1;
    c.save();
    c.translate(ox, oy); c.scale(unit, unit);
    for (const who of this.order) {
      if (o.only && who !== o.only) continue;
      const a = this.actors.get(who)!;
      const wobble = a.sway ? Math.sin(a.t * 0.9 + a.phase) * a.sway : 0;
      const lift = a.bob ? Math.sin(a.t * 1.35 + a.phase) * a.bob : 0;
      const place: ActorPlace = { ...a, y: a.y + lift };
      if (o.shade) this.shadow(c, a.plate, place);
      this.paint(c, a.plate, place, wobble, a.talk);
    }
    c.restore();
  }

  /** Draw one plate at an explicit place, used by the water-break reveal and the finish inset. */
  drawAt(c: C, id: string | BuiltPlate, place: ActorPlace, wobble = 0, talk: SpeechLevel = 0): void {
    const p = typeof id === 'string' ? this.plates.any(id) : id;
    this.paint(c, p, place, wobble, talk);
  }
}
