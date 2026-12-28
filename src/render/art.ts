/** Loads the drawings. Sizes are in metres, `ax` is the foot anchor as a share of the width, `m` the mace head relative to the feet. */
import type { Rig } from './puppet.ts';
export interface Entry { w: number; h: number; ax: number; m?: [number, number] }
export type Pic = ImageBitmap | HTMLCanvasElement;

export const FACES = { bhima: './art/face_bhima.webp', duryodhana: './art/face_duryodhana.webp' };

export class Art {
  readonly atlas: Record<string, Entry>;
  readonly rig: Rig;
  private pics = new Map<string, Pic>();
  private tints = new Map<string, Pic>();
  private soft = new Map<string, Pic>();
  private constructor(atlas: Record<string, Entry>, rig: Rig) { this.atlas = atlas; this.rig = rig; }

  static async load(small: boolean, progress: (share: number) => void): Promise<Art> {
    const json = async (n: string): Promise<unknown> => { const r = await fetch(`./art/${n}.json`); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.json(); }, [atlas, rig] = await Promise.all([json('atlas'), json('rig')]);
    const art = new Art(atlas as Record<string, Entry>, rig as Rig), parts = Object.entries(art.rig).flatMap(([who, m]) => Object.keys(m).map((p) => `rig_${who}_${p}`));
    const names = [...Object.keys(art.atlas), ...parts, 'far', 'sama', 'under', 'p_title']; let done = 0;
    const one = async (n: string) => {
      const q = await fetch(`./art/${small ? 'lo' : 'hi'}/${n}.webp`); if (!q.ok) throw new Error(`${n}: ${q.status}`);
      art.pics.set(n, await createImageBitmap(await q.blob())); progress(Math.min(1, ++done / names.length));
    };
    const all = async (list: string[], lanes: number) => { const queue = [...list]; await Promise.all(Array.from({ length: lanes }, async () => { for (let n = queue.shift(); n; n = queue.shift()) await one(n); })); };
    await all(names, 8);
    return art;
  }
  pic(n: string): Pic { const p = this.pics.get(n); if (!p) throw new Error(`missing drawing ${n}`); return p; }
  entry(n: string): Entry { const e = this.atlas[n]; if (!e) throw new Error(`missing entry ${n}`); return e; }
  has(n: string): boolean { return n in this.atlas; }

  /** A figure's part. The hazed copy is smaller and washed with evening light, for figures standing far back. */
  part(n: string, haze: boolean): Pic {
    if (!haze) return this.pic(n); const hit = this.soft.get(n); if (hit) return hit; const p = this.pic(n), c = document.createElement('canvas'), k = Math.min(1, (n.includes('body') ? 560 : n.includes('head') ? 190 : 250) / p.height); c.width = Math.ceil(p.width * k); c.height = Math.ceil(p.height * k);
    const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(p, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(243,162,127,.26)'; x.fillRect(0, 0, c.width, c.height); this.soft.set(n, c); return c;
  }
  /** One flat colour in the shape of the drawing, kept for the few most recent poses. */
  tint(n: string, colour: string): Pic {
    const k = n + colour, hit = this.tints.get(k); if (hit) { this.tints.delete(k); this.tints.set(k, hit); return hit; }
    const p = this.pic(n), c = document.createElement('canvas'); c.width = Math.ceil(p.width / 2); c.height = Math.ceil(p.height / 2);
    const x = c.getContext('2d')!; x.drawImage(p, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-in'; x.fillStyle = colour; x.fillRect(0, 0, c.width, c.height);
    this.tints.set(k, c); if (this.tints.size > 40) this.tints.delete(this.tints.keys().next().value!); return c;
  }
}
