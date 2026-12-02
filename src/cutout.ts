// Cutting a drawn fish out of a photograph, in the browser, with no model and no server.
//
// Paper is boring: it is one colour with speckles. So flood-fill from the edges of the picture over pixels
// close to that colour, keep what is left, drop the speckles, and soften the edge by a pixel. Tapping the
// preview re-seeds the fill from the colour under the finger, which is how you fix a shadow or a hand.

export type CutoutResult = {
  canvas: HTMLCanvasElement;
  /** Percentage of the picture that was kept, for the status line. */
  kept: number;
  /** A warning worth showing: the cut looks wrong in the obvious ways. */
  warning: string | null;
  /** True when the middle of the subject was paper, so it could be hollowed out. */
  hollowable: boolean;
};

export type CutOptions = {
  tolerance: number;
  /** A pixel to start the fill from instead of the border colour. */
  seed?: { x: number; y: number };
  /** Also cut the paper enclosed by an outline, so a drawn fish is not a sticker. */
  hollow?: boolean;
};

export const CUT_MAX = 560;

function borderSample(data: Uint8ClampedArray, w: number, h: number): [number, number, number] {
  // Median of the border pixels: a shadow or a hand across one edge should not decide the colour of paper.
  const px: number[][] = [];
  const add = (x: number, y: number): void => {
    const i = (y * w + x) * 4;
    px.push([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]);
  };
  for (let x = 0; x < w; x += 1) {
    add(x, 0);
    add(x, h - 1);
  }
  for (let y = 0; y < h; y += 1) {
    add(0, y);
    add(w - 1, y);
  }
  if (px.length === 0) return [240, 240, 240];
  const mid = (pick: (p: number[]) => number): number => {
    const sorted = px.map(pick).sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 240;
  };
  return [mid((p) => p[0] ?? 0), mid((p) => p[1] ?? 0), mid((p) => p[2] ?? 0)];
}

/** Flood-fill the background away. See CutOptions for the seed and hollowing. */
export function cutout(source: HTMLCanvasElement, options: CutOptions): CutoutResult | null {
  const { tolerance, seed, hollow = true } = options;
  const scale = Math.min(1, CUT_MAX / Math.max(source.width, source.height));
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx === null) return null;
  ctx.drawImage(source, 0, 0, w, h);

  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;

  let bg: [number, number, number];
  const seeds: number[] = [];
  if (seed !== undefined) {
    const sx = Math.min(w - 1, Math.max(0, Math.round(seed.x * (w / source.width))));
    const sy = Math.min(h - 1, Math.max(0, Math.round(seed.y * (h / source.height))));
    const i = (sy * w + sx) * 4;
    bg = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
    seeds.push(sy * w + sx);
  } else {
    bg = borderSample(data, w, h);
    for (let x = 0; x < w; x += 1) {
      seeds.push(x, (h - 1) * w + x);
    }
    for (let y = 0; y < h; y += 1) {
      seeds.push(y * w, y * w + w - 1);
    }
  }

  const [br, bgn, bb] = bg;
  const tol2 = tolerance * tolerance * 3;
  const isBg = (idx: number): boolean => {
    const i = idx * 4;
    const dr = (data[i] ?? 0) - br;
    const dg = (data[i + 1] ?? 0) - bgn;
    const db = (data[i + 2] ?? 0) - bb;
    return dr * dr + dg * dg + db * db <= tol2;
  };

  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (const s of seeds) {
    if (seen[s] === 1 || !isBg(s)) continue;
    seen[s] = 1;
    stack.push(s);
  }
  while (stack.length > 0) {
    const idx = stack.pop();
    if (idx === undefined) continue;
    const x = idx % w;
    const y = (idx / w) | 0;
    if (x > 0 && seen[idx - 1] !== 1 && isBg(idx - 1)) {
      seen[idx - 1] = 1;
      stack.push(idx - 1);
    }
    if (x < w - 1 && seen[idx + 1] !== 1 && isBg(idx + 1)) {
      seen[idx + 1] = 1;
      stack.push(idx + 1);
    }
    if (y > 0 && seen[idx - w] !== 1 && isBg(idx - w)) {
      seen[idx - w] = 1;
      stack.push(idx - w);
    }
    if (y < h - 1 && seen[idx + w] !== 1 && isBg(idx + w)) {
      seen[idx + w] = 1;
      stack.push(idx + w);
    }
  }

  // Keep the pieces worth keeping: drop speckles smaller than a fraction of the biggest one.
  const sizes: number[] = [];
  const ids = new Int32Array(w * h).fill(-1);
  let id = 0;
  for (let start = 0; start < w * h; start += 1) {
    // Background pixels are already marked by the flood fill; these are the pieces that survived it.
    if (seen[start] !== 0) continue;
    const queue = [start];
    seen[start] = 1;
    ids[start] = id;
    let n = 0;
    while (queue.length > 0) {
      const idx = queue.pop();
      if (idx === undefined) continue;
      n += 1;
      const x = idx % w;
      const y = (idx / w) | 0;
      for (const nb of [x > 0 ? idx - 1 : -1, x < w - 1 ? idx + 1 : -1, y > 0 ? idx - w : -1, y < h - 1 ? idx + w : -1]) {
        if (nb < 0 || seen[nb] !== 0) continue;
        seen[nb] = 1;
        ids[nb] = id;
        queue.push(nb);
      }
    }
    sizes.push(n);
    id += 1;
  }
  const biggest = Math.max(0, ...sizes);
  const floor = Math.max(24, biggest * 0.012);

  // Paper the outline trapped: the colour of the background, but cut off from it by ink. Cutting it turns an
  // outline drawing into a fish instead of a sticker; a subject that happens to be paper-coloured and enclosed
  // is indistinguishable from that, so it goes too — hence the Hollow switch.
  let trapped = 0;
  if (hollow) {
    for (let i = 0; i < w * h; i += 1) {
      if ((ids[i] ?? -1) >= 0 && isBg(i)) trapped += 1;
    }
  }
  const hollowable = trapped > w * h * 0.004;
  const cut = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const piece = ids[i] ?? -1;
    const subject = piece >= 0 && (sizes[piece] ?? 0) >= floor;
    cut[i] = subject && !(hollowable && isBg(i)) ? 1 : 0;
  }

  let keptPixels = 0;
  for (let i = 0; i < w * h; i += 1) {
    const idx = i * 4;
    data[idx + 3] = cut[i] === 1 ? 255 : 0;
    if (cut[i] === 1) keptPixels += 1;
    else {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
    }
  }

  // One pass of alpha smoothing, so the cut is not a hard staircase.
  const alpha = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i += 1) alpha[i] = data[i * 4 + 3] ?? 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let sum = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          sum += alpha[yy * w + xx] ?? 0;
          n += 1;
        }
      }
      data[(y * w + x) * 4 + 3] = Math.round(sum / Math.max(1, n));
    }
  }

  ctx.putImageData(image, 0, 0);

  const kept = (keptPixels / (w * h)) * 100;
  let warning: string | null = null;
  if (kept < 1.5) warning = 'Almost everything was cut away — lower the tolerance, or tap the paper.';
  else if (kept > 92) warning = 'Nothing was cut away — raise the tolerance, or tap the paper.';
  else if (kept > 75) warning = 'Most of the picture is kept; it may be too busy for a fish.';

  return { canvas, kept, warning, hollowable };
}
