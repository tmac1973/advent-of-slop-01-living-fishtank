// Saving the tank to localStorage. Layers are vectors, so a fish is a few hundred bytes and can be
// re-baked at any size; the picture route stores one trimmed PNG instead.

import type { Layer } from './fish';
import type { Fish, FishSource } from './tank';

const KEY = 'living-fishtank.v1';
/** Set once this browser has been shown the tank, so the stock fish are only ever released on a first visit. */
const SEEN_KEY = 'living-fishtank.seen';
const MAX_PHOTO_CHARS = 90_000;

export function seenTank(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== null;
  } catch {
    return true;
  }
}

export function markTankSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Nothing to remember.
  }
}

export type SavedFish = {
  id: string;
  name: string;
  seed: number;
  source: FishSource;
  bornAt: number;
  layers?: Layer[];
  png?: string;
};

export function save(fish: Fish[]): void {
  const entries: SavedFish[] = [];
  for (const f of fish) {
    const head = { id: f.id, name: f.name, seed: f.seed, source: f.source, bornAt: f.bornAt };
    if (f.source === 'photo') {
      // The picture route stores the baked sprite, already trimmed and capped, as one PNG.
      let png = f.sprite.canvas.toDataURL('image/png');
      if (png.length > MAX_PHOTO_CHARS) {
        // Too big to keep: re-bake it smaller rather than fill the browser's quota.
        const small = document.createElement('canvas');
        const k = Math.sqrt(MAX_PHOTO_CHARS / png.length);
        small.width = Math.max(16, Math.round(f.sprite.w * k));
        small.height = Math.max(16, Math.round(f.sprite.h * k));
        const ctx = small.getContext('2d');
        if (ctx === null) continue;
        ctx.drawImage(f.sprite.canvas, 0, 0, small.width, small.height);
        png = small.toDataURL('image/png');
      }
      entries.push({ ...head, png });
      continue;
    }
    entries.push({ ...head, layers: f.layers });
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // Quota or private mode: the tank still works, it just will not be here tomorrow.
  }
}

export function load(): SavedFish[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return [];
  }
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e): e is SavedFish => typeof e === 'object' && e !== null && 'id' in e && 'seed' in e);
  } catch {
    return [];
  }
}

export function clearTank(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

export function loadBitmap(png: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = (): void => resolve(img);
    img.onerror = (): void => resolve(null);
    img.src = png;
  });
}

export function loadFile(file: File): Promise<{ img: HTMLImageElement; canvas: HTMLCanvasElement } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = (): void => {
      const max = 900;
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = canvas.getContext('2d');
      URL.revokeObjectURL(url);
      if (ctx === null) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve({ img, canvas });
    };
    img.onerror = (): void => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}
