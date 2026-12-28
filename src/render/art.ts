/** Loads the drawings. Sizes are in metres, `ax` is the foot anchor as a share of the width, `m` the mace head relative to the feet. */
export interface Entry { w: number; h: number; ax: number; m?: [number, number] }
export type Pic = ImageBitmap | HTMLCanvasElement;

export const PANELS = ['title', 'lake', 'hall', 'vow', 'signal', 'blow', 'fallen', 'balarama', 'whatif'] as const;
export type PanelId = (typeof PANELS)[number];
export const FACES = { bhima: './art/face_bhima.webp', duryodhana: './art/face_duryodhana.webp' };

export class Art {
  readonly atlas: Record<string, Entry>;
  rest: Promise<void> = Promise.resolve();
  private pics = new Map<string, Pic>();
  private tints = new Map<string, Pic>();
  private constructor(atlas: Record<string, Entry>) { this.atlas = atlas; }

  static async load(small: boolean, progress: (share: number) => void): Promise<Art> {
    const r = await fetch('./art/atlas.json'); if (!r.ok) throw new Error(`atlas: ${r.status}`);
    const art = new Art((await r.json()) as Record<string, Entry>);
    const names = [...Object.keys(art.atlas), 'far', 'p_title'], later = PANELS.filter((p) => p !== 'title').map((p) => `p_${p}`); let done = 0;
    const one = async (n: string) => {
      const q = await fetch(`./art/${small ? 'lo' : 'hi'}/${n}.webp`); if (!q.ok) throw new Error(`${n}: ${q.status}`);
      art.pics.set(n, await createImageBitmap(await q.blob())); progress(Math.min(1, ++done / names.length));
    };
    const all = async (list: string[], lanes: number) => { const queue = [...list]; await Promise.all(Array.from({ length: lanes }, async () => { for (let n = queue.shift(); n; n = queue.shift()) await one(n); })); };
    await all(names, 8);
    // story panels arrive while the title is on screen
    art.rest = all(later, 2).catch((e: unknown) => console.warn('story panel not loaded', e)); return art;
  }
  pic(n: string): Pic { const p = this.pics.get(n); if (!p) throw new Error(`missing drawing ${n}`); return p; }
  maybe(n: string): Pic | undefined { return this.pics.get(n); }
  entry(n: string): Entry { const e = this.atlas[n]; if (!e) throw new Error(`missing entry ${n}`); return e; }
  has(n: string): boolean { return n in this.atlas; }

  /** One flat colour in the shape of the drawing, kept for the few most recent poses. */
  tint(n: string, colour: string): Pic {
    const k = n + colour, hit = this.tints.get(k); if (hit) { this.tints.delete(k); this.tints.set(k, hit); return hit; }
    const p = this.pic(n), c = document.createElement('canvas'); c.width = Math.ceil(p.width / 2); c.height = Math.ceil(p.height / 2);
    const x = c.getContext('2d')!; x.drawImage(p, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-in'; x.fillStyle = colour; x.fillRect(0, 0, c.width, c.height);
    this.tints.set(k, c); if (this.tints.size > 40) this.tints.delete(this.tints.keys().next().value!); return c;
  }
}
