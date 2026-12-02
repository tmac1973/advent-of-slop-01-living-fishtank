// The tank: water, plants, bubbles, food and the fish themselves.
//
// Each fish is one baked sprite plus a little geometry from fish.ts. The tail swing is honest about what the
// drawing gave us: ink that sits behind the body pivot is moved in strips (so a drawn tail bends), and when a
// drawing has no tail at all the tank grows a translucent one behind it, so nothing swims like a plankton.

import type { Layer, Sprite } from './fish';
import { mulberry32 } from './fish';

export type Fish = {
  id: string;
  name: string;
  sprite: Sprite;
  /** The vector doodle, when the fish was drawn here: what makes re-baking and saving possible. */
  layers: Layer[];
  /** How big it swims, relative to its baked size. */
  scale: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  turn: number;
  seed: number;
  source: FishSource;
  bornAt: number;
  /** Set while the net has it: the fish rises with the hoop and is gone when it leaves the water. */
  scooped?: number;
};

export type FishSource = 'doodle' | 'photo' | 'stock';

export type Food = { x: number; y: number; vy: number; size: number; eaten: boolean };
export type Bubble = { x: number; y: number; r: number; v: number; wobble: number };
export type Ripple = { x: number; y: number; t: number };

export type Bounds = { w: number; h: number; top: number; bottom: number };

const TAU = Math.PI * 2;
const rand = (rng: () => number, a: number, b: number): number => a + rng() * (b - a);

export function makeFish(
  id: string,
  name: string,
  sprite: Sprite,
  layers: Layer[],
  seed: number,
  source: Fish['source'],
  bounds: Bounds,
): Fish {
  const rng = mulberry32(seed);
  const scale = Math.max(0.55, Math.min(1.15, 150 / Math.max(sprite.body.w, sprite.body.h)));
  return {
    id,
    name,
    sprite,
    layers,
    scale,
    x: rand(rng, bounds.w * 0.25, bounds.w * 0.75),
    y: rand(rng, bounds.top + 40, bounds.bottom - 40),
    vx: rand(rng, -20, 20),
    vy: rand(rng, -6, 6),
    phase: rng() * TAU,
    speed: rand(rng, 26, 52),
    turn: rand(rng, 3, 9),
    seed,
    source,
    bornAt: Date.now(),
  };
}

/** Steer one fish for a step of `dt` seconds, against the others in `crowd`. */
export function updateFish(fish: Fish, dt: number, bounds: Bounds, crowd: Fish[], food: Food[], fishfood: number): void {
  const rng = mulberry32((fish.seed + Math.floor(fish.phase * 1000)) >>> 0);
  fish.turn -= dt;
  if (fish.turn <= 0) {
    fish.turn = rand(rng, 2.5, 7);
    const heading = Math.atan2(fish.vy, fish.vx) + rand(rng, -1.1, 1.1);
    const speed = rand(rng, 0.35, 1.15) * fish.speed;
    fish.vx = Math.cos(heading) * speed;
    fish.vy = Math.sin(heading) * speed * 0.5;
  }

  // Chase the nearest falling flake, if one is close enough to be worth the trip.
  let target: Food | null = null;
  let bestD = fishfood;
  for (const f of food) {
    if (f.eaten) continue;
    const d = Math.hypot(f.x - fish.x, f.y - fish.y);
    if (d < bestD) {
      bestD = d;
      target = f;
    }
  }
  if (target !== null) {
    const dx = target.x - fish.x;
    const dy = target.y - fish.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    const chase = d < 40 ? fish.speed * 2.1 : fish.speed * 1.5;
    fish.vx += ((dx / d) * chase - fish.vx) * Math.min(1, dt * 2.5);
    fish.vy += ((dy / d) * chase - fish.vy) * Math.min(1, dt * 2.5);
    if (d < 14) {
      target.eaten = true;
      fish.turn = rand(rng, 0.4, 1.4);
    }
  }

  // Crowding: nudge away from neighbours so a shoal does not pile into one fish-shaped knot.
  for (const other of crowd) {
    if (other === fish) continue;
    const dx = fish.x - other.x;
    const dy = fish.y - other.y;
    const d = Math.hypot(dx, dy);
    // Reach: about one body length, so fish hold apart rather than swimming through each other.
    const reach = Math.max(70, (fish.sprite.w * fish.scale + other.sprite.w * other.scale) * 0.42);
    if (d === 0 || d > reach) continue;
    const push = ((reach - d) / reach) * 130;
    fish.vx += (dx / d) * push * dt;
    fish.vy += (dy / d) * push * dt * 0.7;
  }

  // Gentle depth preference and wall avoidance.
  const midY = (bounds.top + bounds.bottom) / 2;
  fish.vy += ((midY - fish.y) / bounds.h) * 6 * dt;
  const margin = 70;
  if (fish.x < bounds.w * 0.1 + margin) fish.vx += 26 * dt;
  if (fish.x > bounds.w * 0.9 - margin) fish.vx -= 26 * dt;
  if (fish.y < bounds.top + margin * 0.6) fish.vy += 24 * dt;
  if (fish.y > bounds.bottom - margin * 0.5) fish.vy -= 30 * dt;

  const v = Math.hypot(fish.vx, fish.vy);
  const cap = fish.speed * 2.4;
  if (v > cap) {
    fish.vx = (fish.vx / v) * cap;
    fish.vy = (fish.vy / v) * cap;
  }

  fish.x += fish.vx * dt;
  fish.y += fish.vy * dt + Math.sin(fish.phase * 0.7) * 3 * dt;
  fish.x = Math.max(bounds.w * 0.04, Math.min(bounds.w * 0.96, fish.x));
  fish.y = Math.max(bounds.top + 12, Math.min(bounds.bottom - 12, fish.y));

  // Fins beat faster when the fish is working harder.
  fish.phase += dt * (3.2 + Math.hypot(fish.vx, fish.vy) / fish.speed);
}

/** Draw one fish: the whole sprite swims in a wave, head held straight, tail swung wide. */
export function drawFish(ctx: CanvasRenderingContext2D, fish: Fish, time: number): void {
  const { sprite, scale } = fish;
  const sw = sprite.w * scale;
  const sh = sprite.h * scale;
  const facingRight = fish.vx >= 0;
  const dir = facingRight ? 1 : -1;
  const effort = Math.min(1.6, 0.6 + Math.hypot(fish.vx, fish.vy) / fish.speed);
  const amp = 0.11 * Math.sin(fish.phase) * effort;
  const lean = Math.atan2(fish.vy, Math.abs(fish.vx) + 40) * 0.45 * dir;

  ctx.save();
  ctx.translate(fish.x, fish.y);
  // In the net a fish stops steering and flops: it keeps its facing and wiggles instead of swimming.
  ctx.rotate(fish.scooped === undefined ? lean : Math.sin(fish.scooped * 26) * 0.28 * dir);
  ctx.scale(dir, 1);
  ctx.translate(-sw / 2, -sh / 2);

  if (sprite.autoTail) {
    // Nothing on the left of the drawing that reads as a tail: grow one, so the fish does not swim like a
    // plankton. It sits behind the sprite and follows the wave.
    const len = sw * 0.3;
    const spread = sh * 0.5;
    const cy = sh / 2;
    const tip = amp * sh * 1.4;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = tintOf(sprite);
    ctx.beginPath();
    ctx.moveTo(sw * 0.06, cy);
    ctx.quadraticCurveTo(-len * 0.4, cy - spread * 0.55 + tip, -len * 0.15, cy - spread + tip * 1.6);
    ctx.quadraticCurveTo(-len * 0.05, cy + tip, -len * 0.15, cy + spread + tip * 1.6);
    ctx.quadraticCurveTo(-len * 0.4, cy + spread * 0.55 + tip, sw * 0.06, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // The wave: strips from the tail (no movement at the head) — one drawImage per strip.
  const strips = 10;
  for (let i = 0; i < strips; i += 1) {
    const sx = (i * sprite.w) / strips;
    const swSrc = sprite.w / strips + 1;
    const q = 1 - (i + 0.5) / strips;
    const dy = amp * q * q * sh * 1.5;
    const tilt = amp * q * 0.5;
    ctx.save();
    ctx.translate((sx / sprite.w) * sw, dy);
    ctx.rotate(tilt);
    ctx.drawImage(sprite.canvas, sx, 0, swSrc, sprite.h, 0, -sh * 0.02, swSrc * scale, sh * 1.04);
    ctx.restore();
  }

  // Eyes: a white blink over the ink the drawing marked.
  const blink = Math.sin(time * 0.7 + (fish.seed % 7)) > 0.985 ? 1 : 0;
  if (blink > 0) {
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#f7fff8';
    for (const eye of sprite.eyes) {
      ctx.beginPath();
      ctx.arc(eye.x * scale, eye.y * scale, Math.max(2, sh * 0.05), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

let tintCache: { sprite: Sprite; tint: string } | null = null;

/** The dominant colour of a sprite, for the tail the tank grows. Cached: it reads pixels. */
function tintOf(sprite: Sprite): string {
  if (tintCache !== null && tintCache.sprite === sprite) return tintCache.tint;
  const n = 48;
  const small = document.createElement('canvas');
  small.width = n;
  small.height = n;
  const ctx = small.getContext('2d', { willReadFrequently: true });
  let tint = '#9fd8e8';
  if (ctx !== null) {
    ctx.drawImage(sprite.canvas, 0, 0, n, n);
    const data = ctx.getImageData(0, 0, n, n).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let i = 0; i < n * n; i += 1) {
      if ((data[i * 4 + 3] ?? 0) < 60) continue;
      r += data[i * 4] ?? 0;
      g += data[i * 4 + 1] ?? 0;
      b += data[i * 4 + 2] ?? 0;
      count += 1;
    }
    if (count > 0) tint = `rgb(${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)})`;
  }
  tintCache = { sprite, tint };
  return tint;
}

/* ----------------------------------------------------------------- scenery */

type Plant = { x: number; h: number; lean: number; hue: number; blades: number; seed: number };
type Pebble = { x: number; y: number; r: number; tone: number };

export type Scenery = { plants: Plant[]; pebbles: Pebble[]; vents: number[] };

export function makeScenery(seed: number): Scenery {
  const rng = mulberry32(seed);
  const plants: Plant[] = [];
  for (let i = 0; i < 9; i += 1) {
    plants.push({
      x: rand(rng, 0.04, 0.96),
      h: rand(rng, 0.12, 0.42),
      lean: rand(rng, -0.5, 0.5),
      hue: rand(rng, 95, 175),
      blades: Math.floor(rand(rng, 3, 7)),
      seed: Math.floor(rng() * 1e6),
    });
  }
  const pebbles: Pebble[] = [];
  for (let i = 0; i < 26; i += 1) {
    pebbles.push({ x: rng(), y: rand(rng, 0.35, 0.95), r: rand(rng, 3, 11), tone: rand(rng, 0.5, 1) });
  }
  return { plants, pebbles, vents: [rand(rng, 0.08, 0.3), rand(rng, 0.7, 0.92)] };
}

export function drawWater(ctx: CanvasRenderingContext2D, bounds: Bounds, time: number, scenery: Scenery): void {
  const { w, h, top, bottom } = bounds;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0d5f74');
  sky.addColorStop(0.45, '#0a4658');
  sky.addColorStop(1, '#05202b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Light shafts from the surface.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i += 1) {
    const x = ((i + 0.5) / 5) * w + Math.sin(time * 0.13 + i) * w * 0.05;
    const wide = w * 0.1 + Math.sin(time * 0.2 + i * 2) * w * 0.03;
    const g = ctx.createLinearGradient(x, top, x + wide * 0.6, bottom);
    g.addColorStop(0, 'rgba(190, 240, 255, 0.16)');
    g.addColorStop(1, 'rgba(190, 240, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - wide / 2, top);
    ctx.lineTo(x + wide / 2, top);
    ctx.lineTo(x + wide * 1.6, bottom);
    ctx.lineTo(x + wide * 0.6, bottom);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Caustics on the surface.
  ctx.save();
  ctx.strokeStyle = 'rgba(215, 250, 255, 0.35)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 3; k += 1) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 12) {
      const y = top + 4 + k * 7 + Math.sin(x * 0.02 + time * (1.1 + k * 0.3)) * 3;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.globalAlpha = 0.5 - k * 0.14;
    ctx.stroke();
  }
  ctx.restore();

  // Gravel.
  const sand = ctx.createLinearGradient(0, bottom - 40, 0, h);
  sand.addColorStop(0, '#8a6b46');
  sand.addColorStop(1, '#4a3623');
  ctx.fillStyle = sand;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, bottom - 6);
  for (let x = 0; x <= w; x += 24) {
    ctx.lineTo(x, bottom - 6 + Math.sin(x * 0.01) * 5);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  for (const p of scenery.pebbles) {
    ctx.fillStyle = `rgba(${Math.round(150 * p.tone + 40)}, ${Math.round(130 * p.tone + 34)}, ${Math.round(110 * p.tone + 30)}, 0.9)`;
    ctx.beginPath();
    ctx.ellipse(p.x * w, bottom - 2 + p.y * 18, p.r, p.r * 0.7, 0, 0, TAU);
    ctx.fill();
  }

  // Plants, swaying.
  for (const plant of scenery.plants) {
    const rng = mulberry32(plant.seed);
    const baseX = plant.x * w;
    const baseY = bottom + 2;
    const height = plant.h * h;
    for (let b = 0; b < plant.blades; b += 1) {
      const sway = Math.sin(time * 0.6 + b + plant.seed) * 0.12 + plant.lean * 0.25;
      const lean = (rng() - 0.5) * 34 + sway * 40;
      const bladeH = height * (0.7 + rng() * 0.5);
      ctx.strokeStyle = `hsla(${Math.round(plant.hue)}, 55%, ${Math.round(24 + rng() * 14)}%, 0.85)`;
      ctx.lineWidth = 3 + rng() * 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(baseX + b * 4 - plant.blades * 2, baseY);
      ctx.quadraticCurveTo(baseX + lean * 0.6, baseY - bladeH * 0.6, baseX + lean, baseY - bladeH);
      ctx.stroke();
    }
  }

  // Vignette.
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(0, 12, 18, 0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

export function drawBubbles(ctx: CanvasRenderingContext2D, bubbles: Bubble[]): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(230, 252, 255, 0.55)';
  ctx.fillStyle = 'rgba(230, 252, 255, 0.12)';
  ctx.lineWidth = 1.2;
  for (const b of bubbles) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFood(ctx: CanvasRenderingContext2D, food: Food[]): void {
  ctx.save();
  ctx.fillStyle = '#c8813c';
  for (const f of food) {
    if (f.eaten) continue;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y, f.size, f.size * 0.7, f.x % 3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* --------------------------------------------------------------------- net */

export type Net = {
  /** Where the hoop is, in tank coordinates. */
  x: number;
  y: number;
  /** How far the handle reaches back, and at what angle it lies. */
  reach: number;
  angle: number;
  /** 0 when idle, up to 1 while it is scooping. */
  scoop: number;
  /** A fish is coming up in it. */
  holding: boolean;
};

export const NET_R = 42;

export function drawNet(c: CanvasRenderingContext2D, net: Net, time: number): void {
  const r = NET_R;
  // The net drifts gently when it is only waiting, and lunges when it scoops.
  const bob = net.scoop <= 0.001 ? Math.sin(time * 1.1) * 3 : 0;
  const depth = r * (net.holding ? 1.05 : 0.85);

  c.save();
  c.translate(net.x, net.y + bob);
  c.rotate(net.angle - net.scoop * 0.35);
  c.translate(-net.scoop * 10, 0);

  // Handle: up and back, out of the water.
  c.strokeStyle = '#b98c53';
  c.lineWidth = 8;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(r * 0.9, -r * 0.1);
  c.lineTo(r * 0.9 + net.reach * 0.78, -r * 0.1 - net.reach * 0.62);
  c.stroke();
  c.strokeStyle = '#8a6236';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(r * 0.9 + net.reach * 0.52, -r * 0.1 - net.reach * 0.41);
  c.lineTo(r * 0.9 + net.reach * 0.78, -r * 0.1 - net.reach * 0.62);
  c.stroke();

  // The bag, hanging below the hoop and bulging when it holds a fish.
  c.beginPath();
  c.moveTo(-r, 0);
  c.quadraticCurveTo(-r * 0.62, depth * 0.92, 0, depth);
  c.quadraticCurveTo(r * 0.62, depth * 0.92, r, 0);
  c.closePath();
  c.save();
  c.clip();
  c.fillStyle = 'rgba(226, 246, 250, 0.2)';
  c.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  c.strokeStyle = 'rgba(236, 252, 255, 0.55)';
  c.lineWidth = 1.3;
  for (let i = -5; i <= 5; i += 1) {
    c.beginPath();
    c.moveTo(i * (r / 4), -r * 0.5);
    c.lineTo(i * (r / 4) * 0.45, depth + r * 0.3);
    c.stroke();
  }
  for (let i = 0; i <= 5; i += 1) {
    const y = (i / 5) * depth;
    const half = r * (1 - (i / 5) * 0.55);
    c.beginPath();
    c.moveTo(-half, y);
    c.quadraticCurveTo(0, y + r * 0.16, half, y);
    c.stroke();
  }
  c.restore();
  c.strokeStyle = 'rgba(236, 252, 255, 0.5)';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(-r, 0);
  c.quadraticCurveTo(-r * 0.62, depth * 0.92, 0, depth);
  c.quadraticCurveTo(r * 0.62, depth * 0.92, r, 0);
  c.stroke();

  // Hoop.
  c.strokeStyle = '#eaf8fa';
  c.lineWidth = 4.5;
  c.beginPath();
  c.ellipse(0, 0, r, r * 0.42, 0, 0, TAU);
  c.stroke();
  c.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  c.lineWidth = 1.5;
  c.beginPath();
  c.ellipse(0, 0, r - 3, Math.max(2, r * 0.42 - 3), 0, 0, TAU);
  c.stroke();

  c.restore();
}

export function drawRipples(ctx: CanvasRenderingContext2D, ripples: Ripple[]): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(225, 250, 255, 0.5)';
  for (const r of ripples) {
    const t = r.t;
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.lineWidth = 2 * (1 - t) + 0.5;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, 6 + t * 90, (6 + t * 90) * 0.28, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}
