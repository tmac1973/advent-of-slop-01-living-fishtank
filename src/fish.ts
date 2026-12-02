// Fish: the vector doodle, the sprite baked from it, and the shape data the tank animates from it.
//
// A fish is stored as `Layer`s (strokes and fills in pad coordinates), never as a bitmap, so it can be
// re-baked at any size and survives a reload from localStorage. buildSprite() rasterises the layers, trims
// the result to its ink, splits it into connected pieces and works out where the body, the tail and the
// eyes are — that is what lets the tank bend a tail and blink an eye on a drawing it has never seen.

export type PathMode = 'fill' | 'stroke';

export type Path = {
  pts: number[][];
  mode: PathMode;
  closed: boolean;
};

export type LayerKind = 'body' | 'detail' | 'eye' | 'erase';

export type Layer = {
  kind: LayerKind;
  color: string;
  width: number;
  alpha: number;
  paths: Path[];
  /** Paint only inside this outline: keeps a pattern from spilling off the body. */
  clip?: Path;
  /** Set on the layer holding a starter shape, so undo can put the shape button back in charge of it. */
  shape?: string;
};

export type Point = { x: number; y: number };

export type Sprite = {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  /** Where the body sits inside the sprite, in sprite pixels: the fish is drawn centred on it. */
  body: { x: number; y: number; w: number; h: number };
  /** Pivot for the tail swing, in sprite pixels. */
  tailRoot: Point;
  /** True when the drawing had no separate tail, so the tank grows one. */
  autoTail: boolean;
  eyes: Point[];
};

export const PALETTE = [
  '#ff6b35',
  '#ffd23f',
  '#7ae582',
  '#4cc9f0',
  '#b892ff',
  '#ff8fab',
  '#ffffff',
  '#2b2d42',
];

export const NAMES = [
  'Bubbles',
  'Nemo II',
  'Sir Fins',
  'Guppy',
  'Biscuit',
  'Blub',
  'Captain Slop',
  'Mochi',
  'Pesto',
  'Zoomer',
  'Kevin',
  'Nimbus',
  'Pickles',
  'Wisp',
  'Balthazar',
  'Tiny',
  'Glurmo',
  'Finnegan',
  'Dorothy',
  'Aquagoblin',
];

/** A 2D context for a canvas whose pixels we are going to read back: it keeps them on the CPU. */
export function readCtx(c: HTMLCanvasElement): CanvasRenderingContext2D | null {
  return c.getContext('2d', { willReadFrequently: true });
}

export const PAD_W = 720;
export const PAD_H = 440;

/** Deterministic RNG, so a fish looks the same after a reload. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickName(seed: number, taken: Set<string>): string {
  const rng = mulberry32(seed);
  const free = NAMES.filter((n) => !taken.has(n));
  const pool = free.length > 0 ? free : NAMES;
  const base = pool[Math.floor(rng() * pool.length)] ?? 'Fish';
  return free.length > 0 ? base : `${base} ${String((rng() * 1000) | 0)}`;
}

/** A smooth path through its points: strokes get round joins, fills get curves. */
function trace(ctx: CanvasRenderingContext2D, path: Path): void {
  const p = path.pts;
  if (p.length === 0) return;
  ctx.beginPath();
  if (p.length < 3) {
    const a = p[0];
    const b = p[p.length - 1];
    if (a === undefined || b === undefined) return;
    ctx.moveTo(a[0] ?? 0, a[1] ?? 0);
    ctx.lineTo(b[0] ?? 0, b[1] ?? 0);
    return;
  }
  const first = p[0];
  if (first === undefined) return;
  ctx.moveTo(first[0] ?? 0, first[1] ?? 0);
  for (let i = 1; i < p.length - 1; i += 1) {
    const cur = p[i];
    const next = p[i + 1];
    if (cur === undefined || next === undefined) continue;
    const mx = ((cur[0] ?? 0) + (next[0] ?? 0)) / 2;
    const my = ((cur[1] ?? 0) + (next[1] ?? 0)) / 2;
    ctx.quadraticCurveTo(cur[0] ?? 0, cur[1] ?? 0, mx, my);
  }
  ctx.lineTo(p[p.length - 1]?.[0] ?? 0, p[p.length - 1]?.[1] ?? 0);
  if (path.closed) ctx.closePath();
}

/** Closed outline shapes to start a fish from, in pad coordinates (head to the right). */
export function stencil(kind: string): Path {
  const cx = PAD_W / 2;
  const cy = PAD_H / 2;
  const pts: number[][] = [];
  const n = 72;
  for (let i = 0; i <= n; i += 1) {
    const t = (i / n) * Math.PI * 2;
    let x = 0;
    let y = 0;
    if (kind === 'disc') {
      x = Math.cos(t) * 150;
      y = Math.sin(t) * 118;
    } else if (kind === 'torpedo') {
      x = Math.cos(t) * 195;
      y = Math.sin(t) * 82 * (1 - 0.25 * Math.cos(t));
    } else if (kind === 'egg') {
      x = Math.cos(t) * 120;
      y = Math.sin(t) * 140;
    } else if (kind === 'ribbon') {
      x = Math.cos(t) * 215;
      y = Math.sin(t * 2) * 66 + Math.sin(t) * 26;
    }
    pts.push([cx + x, cy + y]);
  }
  return { pts, mode: 'fill', closed: true };
}

type Box = { minX: number; minY: number; maxX: number; maxY: number };

const emptyBox = (): Box => ({ minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });

function addToBox(box: Box, x: number, y: number): void {
  box.minX = Math.min(box.minX, x);
  box.minY = Math.min(box.minY, y);
  box.maxX = Math.max(box.maxX, x);
  box.maxY = Math.max(box.maxY, y);
}

/**
 * Does this silhouette already have a tail? The ink is measured column by column: a fish narrows to a
 * peduncle before flaring out again, so the tail is what lies left of the biggest step up in height.
 * Something with no such step — a blob, a photo of a sock — gets a fin grown for it by the tank.
 */
function hasTail(canvas: HTMLCanvasElement): boolean {
  const sw = canvas.width;
  const sh = canvas.height;
  const reduced = Math.max(1, Math.round(Math.max(sw, sh) / 200));
  const mw = Math.max(1, Math.floor(sw / reduced));
  const mh = Math.max(1, Math.floor(sh / reduced));
  const small = document.createElement('canvas');
  small.width = mw;
  small.height = mh;
  const sctx = readCtx(small);
  if (sctx === null) return true;
  sctx.drawImage(canvas, 0, 0, mw, mh);
  const data = sctx.getImageData(0, 0, mw, mh).data;

  const extent: number[] = [];
  for (let x = 0; x < mw; x += 1) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let y = 0; y < mh; y += 1) {
      if ((data[(y * mw + x) * 4 + 3] ?? 0) > 24) {
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
    }
    extent.push(hi >= lo ? hi - lo + 1 : 0);
  }
  const tallest = Math.max(0, ...extent);
  if (tallest === 0) return true;

  let first = 0;
  while (first < mw && (extent[first] ?? 0) === 0) first += 1;

  // A drawn tail ends in a flat or fanned edge, so the ink is already tall in its very first column. A blob
  // or an ellipse tapers to a point there, and gets a fin grown for it instead.
  const edge = Math.max(0, ...extent.slice(first, first + 3));
  if (edge >= tallest * 0.35) return true;

  // Or a peak on the left that then pinches — the peduncle — before the body swells again.
  let leftMax = 0;
  for (let x = 0; x <= Math.floor(mw * 0.5); x += 1) {
    leftMax = Math.max(leftMax, extent[x] ?? 0);
    if (x < 2 || leftMax < tallest * 0.3) continue;
    const here = extent[x] ?? 0;
    if (here <= leftMax * 0.55 && (extent[Math.min(mw - 1, x + 2)] ?? 0) >= leftMax * 0.8) return true;
  }
  return false;
}

/** A sprite from an already-trimmed canvas: centred on itself, with a tail flag. */
function spriteOf(trimmed: HTMLCanvasElement, eyes: Point[]): Sprite {
  return {
    canvas: trimmed,
    w: trimmed.width,
    h: trimmed.height,
    body: { x: trimmed.width / 2, y: trimmed.height / 2, w: trimmed.width, h: trimmed.height },
    tailRoot: { x: trimmed.width * 0.18, y: trimmed.height / 2 },
    autoTail: !hasTail(trimmed),
    eyes,
  };
}

/** Rasterise layers, trim to ink, and find the eyes. Null when the drawing is empty. */
export function buildSprite(layers: Layer[], w = PAD_W, h = PAD_H): Sprite | null {
  const full = document.createElement('canvas');
  full.width = w;
  full.height = h;
  const ctx = readCtx(full);
  if (ctx === null) return null;
  paintLayers(ctx, layers);

  const box = inkBox(full);
  if (box === null) return null;
  const trimmed = trimTo(full, box);
  if (trimmed === null) return null;

  const ox = Math.max(0, Math.floor(box.minX) - 2);
  const oy = Math.max(0, Math.floor(box.minY) - 2);
  const eyes: Point[] = [];
  for (const layer of layers) {
    if (layer.kind !== 'eye') continue;
    for (const path of layer.paths) {
      const p = path.pts[0];
      if (p === undefined) continue;
      eyes.push({ x: (p[0] ?? 0) - ox, y: (p[1] ?? 0) - oy });
    }
  }

  return spriteOf(trimmed, eyes.slice(0, 2));
}

/** Copy the inked part of a canvas out, with a little air around it. */
export function trimTo(source: HTMLCanvasElement, box: Box): HTMLCanvasElement | null {
  const x0 = Math.max(0, Math.floor(box.minX) - 2);
  const y0 = Math.max(0, Math.floor(box.minY) - 2);
  const x1 = Math.min(source.width, Math.ceil(box.maxX) + 3);
  const y1 = Math.min(source.height, Math.ceil(box.maxY) + 3);
  const sw = x1 - x0;
  const sh = y1 - y0;
  if (sw < 6 || sh < 6) return null;
  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d');
  if (ctx === null) return null;
  ctx.drawImage(source, x0, y0, sw, sh, 0, 0, sw, sh);
  return canvas;
}

/** The ink box of a canvas, or null when it is fully transparent. */
export function inkBox(source: HTMLCanvasElement): Box | null {
  const ctx = readCtx(source);
  if (ctx === null) return null;
  const data = ctx.getImageData(0, 0, source.width, source.height).data;
  const box = emptyBox();
  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      if ((data[(y * source.width + x) * 4 + 3] ?? 0) > 20) addToBox(box, x, y);
    }
  }
  return Number.isFinite(box.minX) ? box : null;
}

export function paintLayers(ctx: CanvasRenderingContext2D, layers: Layer[]): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const layer of layers) {
    ctx.save();
    if (layer.clip !== undefined) {
      trace(ctx, layer.clip);
      ctx.clip();
    }
    if (layer.kind === 'erase') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = '#000';
      ctx.fillStyle = '#000';
      ctx.lineWidth = layer.width;
      for (const path of layer.paths) {
        trace(ctx, path);
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }
    ctx.globalAlpha = layer.alpha;
    ctx.globalCompositeOperation = layer.kind === 'detail' ? 'multiply' : 'source-over';
    ctx.strokeStyle = layer.color;
    ctx.fillStyle = layer.color;
    ctx.lineWidth = layer.width;
    for (const path of layer.paths) {
      if (layer.kind === 'eye') {
        // One dot per eye: white with a dark pupil, so the tank can blink it later.
        for (const p of path.pts) {
          const r = Math.max(4, layer.width);
          ctx.fillStyle = '#f7fff8';
          ctx.beginPath();
          ctx.arc(p[0] ?? 0, p[1] ?? 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#12212b';
          ctx.beginPath();
          ctx.arc(p[0] ?? 0, p[1] ?? 0, r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }
      trace(ctx, path);
      if (path.mode === 'fill' || path.closed) ctx.fill();
      if (path.mode === 'stroke' || !path.closed) ctx.stroke();
    }
    ctx.restore();
  }
}

/** A sprite straight from a picture, trimmed to its subject: the photo route. */
export function spriteFromBitmap(source: HTMLCanvasElement, maxDim = 360): Sprite | null {
  const scale = Math.min(1, maxDim / Math.max(source.width, source.height));
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = readCtx(canvas);
  if (ctx === null) return null;
  ctx.drawImage(source, 0, 0, w, h);
  const box = inkBox(canvas);
  if (box === null) return null;
  const trimmed = trimTo(canvas, box);
  if (trimmed === null) return null;
  return spriteOf(trimmed, []);
}
