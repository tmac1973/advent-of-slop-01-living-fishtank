// Living Fishtank — day 1 of Advent of AI Slop.
//
// Draw a fish, or photograph one on paper, and it swims. The page is one canvas plus two dialogs; everything
// runs in the browser (no server, no keys), and the tank is kept in localStorage.

import {
  PALETTE,
  PAD_H,
  PAD_W,
  buildSprite,
  hashString,
  paintLayers,
  pickName,
  spriteFromBitmap,
  stencil,
  trimTo,
  inkBox,
  type Layer,
  type LayerKind,
  type Sprite,
} from './fish';
import { cutout } from './cutout';
import {
  drawBubbles,
  drawFish,
  drawFood,
  drawRipples,
  drawWater,
  makeFish,
  makeScenery,
  updateFish,
  type Bounds,
  type Bubble,
  type Fish,
  type Food,
  type Ripple,
} from './tank';
import { clearTank, load, loadBitmap, loadFile, save, type SavedFish } from './storage';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`Missing #${id} in index.html`);
  return el as T;
};

const must2d = (c: HTMLCanvasElement): CanvasRenderingContext2D => {
  const g = c.getContext('2d');
  if (g === null) throw new Error('2D canvas is not available');
  return g;
};

const canvas = $<HTMLCanvasElement>('tank');
const ctx = must2d(canvas);

const hint = $('hint');
const countEl = $('count');
const roster = $('roster');
const rosterList = $('roster-list');

const fish: Fish[] = [];
const food: Food[] = [];
const bubbles: Bubble[] = [];
const ripples: Ripple[] = [];
const scenery = makeScenery(20261201);

let bounds: Bounds = { w: 1, h: 1, top: 26, bottom: 1 };
let dpr = 1;
let time = 0;
let last = performance.now();
let bubbleTimer = 0;

function resize(): void {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  bounds = { w, h, top: Math.max(18, h * 0.04), bottom: h - Math.max(34, h * 0.09) };
}

window.addEventListener('resize', resize);
resize();

/* ------------------------------------------------------------------- loop */

function step(dt: number): void {
  time += dt;

  for (const f of fish) updateFish(f, dt, bounds, fish, food, 260);

  for (const f of food) {
    if (f.eaten) continue;
    f.y += f.vy * dt;
    f.x += Math.sin(time * 2 + f.y * 0.05) * 6 * dt;
    f.vy = Math.min(46, f.vy + 24 * dt);
    if (f.y > bounds.bottom - 4) {
      f.y = bounds.bottom - 4;
      f.vy = 0;
    }
  }
  for (let i = food.length - 1; i >= 0; i -= 1) if (food[i]?.eaten) food.splice(i, 1);

  bubbleTimer -= dt;
  if (bubbleTimer <= 0) {
    bubbleTimer = 0.5 + Math.random() * 0.9;
    const vent = scenery.vents[Math.floor(Math.random() * scenery.vents.length)] ?? 0.2;
    bubbles.push({ x: vent * bounds.w + (Math.random() - 0.5) * 16, y: bounds.bottom, r: 2 + Math.random() * 4, v: 26 + Math.random() * 30, wobble: Math.random() * 6 });
  }
  for (const b of bubbles) {
    b.y -= b.v * dt;
    b.x += Math.sin(time * 2 + b.wobble) * 8 * dt;
    b.r += 1.6 * dt;
  }
  for (let i = bubbles.length - 1; i >= 0; i -= 1) if ((bubbles[i]?.y ?? 0) < bounds.top) bubbles.splice(i, 1);

  for (const r of ripples) r.t += dt * 1.6;
  for (let i = ripples.length - 1; i >= 0; i -= 1) if ((ripples[i]?.t ?? 0) > 1) ripples.splice(i, 1);
}

function render(): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawWater(ctx, bounds, time, scenery);
  drawFood(ctx, food);

  // Fish furthest from the surface swim behind the plants.
  const back = fish.filter((f) => f.y > bounds.h * 0.62);
  const front = fish.filter((f) => f.y <= bounds.h * 0.62);
  for (const f of back) drawFish(ctx, f, time);
  for (const f of front) drawFish(ctx, f, time);

  drawBubbles(ctx, bubbles);
  drawRipples(ctx, ripples);
  drawSurface(ctx);
}

/** A little foreground: the front glass edge and a shadow under the gravel. */
function drawSurface(c: CanvasRenderingContext2D): void {
  c.save();
  const g = c.createLinearGradient(0, 0, 0, bounds.top + 10);
  g.addColorStop(0, 'rgba(180, 240, 255, 0.22)');
  g.addColorStop(1, 'rgba(180, 240, 255, 0)');
  c.fillStyle = g;
  c.fillRect(0, 0, bounds.w, bounds.top + 10);
  c.restore();
}

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  render();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

/* ---------------------------------------------------------------- feeding */

function dropFood(x: number, y: number): void {
  for (let i = 0; i < 5; i += 1) {
    food.push({
      x: x + (Math.random() - 0.5) * 26,
      y: y + (Math.random() - 0.5) * 10,
      vy: 10 + Math.random() * 20,
      size: 2 + Math.random() * 2.5,
      eaten: false,
    });
  }
  ripples.push({ x, y: Math.max(bounds.top + 4, y - 14), t: 0 });
  hideHint();
}

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  dropFood(e.clientX - rect.left, Math.min(bounds.bottom - 10, e.clientY - rect.top));
});

$('btn-feed').addEventListener('click', () => {
  for (let i = 0; i < 3; i += 1) dropFood(bounds.w * (0.25 + Math.random() * 0.5), bounds.top + 12);
});

let hintHidden = false;
function hideHint(): void {
  if (hintHidden) return;
  hintHidden = true;
  hint.classList.add('gone');
}

/* ------------------------------------------------------------ the roster */

function refreshCount(): void {
  countEl.textContent = String(fish.length);
}

function thumb(f: Fish): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 136;
  c.height = 88;
  const g = c.getContext('2d');
  if (g === null) return c;
  const k = Math.min(116 / f.sprite.w, 72 / f.sprite.h);
  const w = f.sprite.w * k;
  const h = f.sprite.h * k;
  g.drawImage(f.sprite.canvas, (136 - w) / 2, (88 - h) / 2, w, h);
  return c;
}

function whenLabel(at: number): string {
  const mins = Math.round((Date.now() - at) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

function renderRoster(): void {
  rosterList.replaceChildren();
  if (fish.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'The tank is empty. Draw something.';
    rosterList.append(li);
    return;
  }
  for (const f of fish) {
    const li = document.createElement('li');
    li.append(thumb(f));

    const who = document.createElement('div');
    who.className = 'who';
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'name';
    name.textContent = f.name;
    name.title = 'Click to rename';
    name.addEventListener('click', () => {
      name.setAttribute('contenteditable', 'true');
      name.focus();
      document.getSelection()?.selectAllChildren(name);
    });
    const commit = (): void => {
      name.removeAttribute('contenteditable');
      const v = name.textContent?.trim().slice(0, 28) ?? '';
      f.name = v.length > 0 ? v : f.name;
      name.textContent = f.name;
      persist();
    };
    name.addEventListener('blur', commit);
    name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        name.blur();
      }
      if (e.key === 'Escape') {
        name.textContent = f.name;
        name.blur();
      }
    });
    const when = document.createElement('span');
    when.className = 'when';
    when.textContent = `${f.source === 'photo' ? 'photo' : 'doodle'} · ${whenLabel(f.bornAt)}`;
    who.append(name, when);
    li.append(who);

    const actions = document.createElement('div');
    actions.className = 'actions';
    const poke = document.createElement('button');
    poke.type = 'button';
    poke.className = 'ghost';
    poke.textContent = '👋';
    poke.title = `Startle ${f.name}`;
    poke.addEventListener('click', () => {
      f.vx += (Math.random() - 0.5) * 260;
      f.vy -= 60 + Math.random() * 60;
      f.turn = 0.2;
      ripples.push({ x: f.x, y: f.y, t: 0 });
    });
    const bye = document.createElement('button');
    bye.type = 'button';
    bye.className = 'ghost danger';
    bye.textContent = '✕';
    bye.title = `Remove ${f.name}`;
    bye.addEventListener('click', () => {
      const i = fish.indexOf(f);
      if (i >= 0) fish.splice(i, 1);
      renderRoster();
      refreshCount();
      persist();
    });
    actions.append(poke, bye);
    li.append(actions);
    rosterList.append(li);
  }
}

$('btn-roster').addEventListener('click', (e) => {
  const open = roster.hidden;
  roster.hidden = !open;
  (e.currentTarget as HTMLElement).setAttribute('aria-expanded', String(open));
  if (open) renderRoster();
});

$('btn-close-roster').addEventListener('click', () => {
  roster.hidden = true;
  $('btn-roster').setAttribute('aria-expanded', 'false');
});

$('btn-empty').addEventListener('click', () => {
  fish.length = 0;
  clearTank();
  renderRoster();
  refreshCount();
});

function persist(): void {
  save(fish);
  refreshCount();
}

/* --------------------------------------------------------------- dialogs */

function openSheet(sheet: HTMLElement): void {
  sheet.hidden = false;
}

function closeSheet(sheet: HTMLElement): void {
  sheet.hidden = true;
}

const doodleSheet = $('doodle-sheet');
const doodleStatus = $('doodle-status');
const photoSheet = $('photo-sheet');

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!doodleSheet.hidden) closeSheet(doodleSheet);
  else if (!photoSheet.hidden) closeSheet(photoSheet);
  else if (!roster.hidden) $('btn-close-roster').click();
});

/* ------------------------------------------------------------- the doodle */

const pad = $<HTMLCanvasElement>('pad');
const pctx = must2d(pad);

type Tool = 'brush' | 'detail' | 'eye' | 'erase';

const padState = {
  layers: [] as Layer[],
  undo: [] as Layer[][],
  tool: 'brush' as Tool,
  color: PALETTE[0] ?? '#ff6b35',
  size: 16,
  stencil: 'none',
  drawing: false,
  current: null as Layer | null,
  shapeLayer: null as Layer | null,
};

function padRedraw(): void {
  pctx.clearRect(0, 0, pad.width, pad.height);
  paintLayers(pctx, padState.layers);
}

function padPush(): void {
  padState.undo.push(padState.layers.map((l) => ({ ...l, paths: l.paths.map((p) => ({ ...p, pts: p.pts.map((q) => [...q]) })) })));
  if (padState.undo.length > 40) padState.undo.shift();
}

const padPoint = (e: PointerEvent): number[] => {
  const rect = pad.getBoundingClientRect();
  return [((e.clientX - rect.left) / rect.width) * pad.width, ((e.clientY - rect.top) / rect.height) * pad.height];
};

pad.addEventListener('pointerdown', (e) => {
  pad.setPointerCapture(e.pointerId);
  padPush();
  const p = padPoint(e);
  if (padState.tool === 'eye') {
    padState.layers.push({ kind: 'eye', color: '#f7fff8', width: Math.max(6, padState.size * 0.6), alpha: 1, paths: [{ pts: [p], mode: 'stroke', closed: false }] });
    padRedraw();
    return;
  }
  // 'brush' paints a body layer; 'detail' keeps its own kind (multiply); eyes returned above.
  const kind: LayerKind = padState.tool === 'brush' ? 'body' : padState.tool;
  const layer: Layer = {
    kind,
    color: padState.color,
    width: padState.tool === 'erase' ? padState.size * 2 : padState.tool === 'detail' ? Math.max(2, padState.size * 0.35) : padState.size,
    alpha: padState.tool === 'detail' ? 0.55 : 1,
    paths: [{ pts: [p], mode: 'stroke', closed: false }],
  };
  padState.layers.push(layer);
  padState.current = layer;
  padState.drawing = true;
  padRedraw();
});

pad.addEventListener('pointermove', (e) => {
  if (!padState.drawing || padState.current === null) return;
  const path = padState.current.paths[0];
  const p = padPoint(e);
  const lastPt = path?.pts[path.pts.length - 1];
  if (lastPt !== undefined && Math.hypot(p[0]! - lastPt[0]!, p[1]! - lastPt[1]!) < 2) return;
  path?.pts.push(p);
  padRedraw();
});

const endStroke = (): void => {
  padState.drawing = false;
  padState.current = null;
};

pad.addEventListener('pointerup', endStroke);
pad.addEventListener('pointercancel', endStroke);

function setPressed(container: HTMLElement, attr: string, value: string): void {
  for (const b of container.querySelectorAll<HTMLElement>(`[data-${attr}]`)) {
    b.setAttribute('aria-pressed', b.dataset[attr] === value ? 'true' : 'false');
  }
}

const toolGroup = document.querySelector<HTMLElement>('[aria-label="Tools"]');
if (toolGroup !== null) {
  toolGroup.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tool]');
    if (b === null) return;
    padState.tool = (b.dataset.tool ?? 'brush') as Tool;
    setPressed(toolGroup, 'tool', padState.tool);
  });
}

const shapeGroup = document.querySelector<HTMLElement>('[aria-label="Shapes"]');
if (shapeGroup !== null) {
  shapeGroup.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-stencil]');
    if (b === null) return;
    const kind = b.dataset.stencil ?? 'none';
    padPush();
    padState.stencil = kind;
    setPressed(shapeGroup, 'stencil', kind);
    // The shape is a layer of its own, so choosing another replaces it and the eraser can cut it.
    if (padState.shapeLayer !== null) padState.layers = padState.layers.filter((l) => l !== padState.shapeLayer);
    padState.shapeLayer = null;
    if (kind !== 'none') {
      const layer: Layer = { kind: 'body', color: padState.color, width: 3, alpha: 1, paths: [stencil(kind)] };
      padState.layers.unshift(layer);
      padState.shapeLayer = layer;
    }
    padRedraw();
  });
}

const swatches = $('swatches');
for (const color of PALETTE) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'swatch';
  b.style.background = color;
  b.title = color;
  b.setAttribute('aria-label', `Colour ${color}`);
  b.setAttribute('aria-pressed', color === padState.color ? 'true' : 'false');
  b.addEventListener('click', () => {
    padState.color = color;
    for (const s of swatches.querySelectorAll<HTMLElement>('.swatch')) s.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-pressed', 'true');
    if (padState.stencil !== 'none') {
      const layer = padState.layers.find((l) => l === padState.shapeLayer);
      if (layer !== undefined) layer.color = color;
      padRedraw();
    }
  });
  swatches.append(b);
}

$('brush-size').addEventListener('input', (e) => {
  padState.size = Number((e.target as HTMLInputElement).value);
});

$('pad-undo').addEventListener('click', () => {
  const prev = padState.undo.pop();
  padState.layers = prev ?? [];
  padState.shapeLayer = padState.layers.find((l) => l.paths[0]?.closed === true) ?? null;
  padRedraw();
});

$('pad-clear').addEventListener('click', () => {
  padPush();
  padState.layers = [];
  padState.shapeLayer = null;
  padState.stencil = 'none';
  if (shapeGroup !== null) setPressed(shapeGroup, 'stencil', 'none');
  padRedraw();
});

function openDoodle(): void {
  doodleStatus.textContent = '';
  padState.layers = [];
  padState.undo = [];
  padState.shapeLayer = null;
  padState.stencil = 'none';
  if (shapeGroup !== null) setPressed(shapeGroup, 'stencil', 'none');
  padRedraw();
  openSheet(doodleSheet);
  $('doodle-release').focus();
}

$('btn-draw').addEventListener('click', openDoodle);
$('doodle-cancel').addEventListener('click', () => closeSheet(doodleSheet));

$('doodle-release').addEventListener('click', () => {
  const sprite = buildSprite(padState.layers);
  if (sprite === null) {
    doodleStatus.textContent = 'Nothing to release yet — draw a fish, or start from a shape.';
    doodleStatus.classList.add('bad');
    return;
  }
  doodleStatus.textContent = '';
  addFish(sprite, padState.layers, 'doodle');
  closeSheet(doodleSheet);
});

/* ------------------------------------------------------------- the photo */

const cutoutCanvas = $<HTMLCanvasElement>('cutout');
const cctx = must2d(cutoutCanvas);

const photo = {
  source: null as HTMLCanvasElement | null,
  seed: undefined as { x: number; y: number } | undefined,
  tolerance: 42,
  hollow: true,
  flip: false,
  result: null as HTMLCanvasElement | null,
};

const statusEl = $('cutout-status');
const releasePhoto = $<HTMLButtonElement>('photo-release');
const hollowChip = $<HTMLElement>('hollow');

function recompute(): void {
  if (photo.source === null) return;
  const res = cutout(photo.source, { tolerance: photo.tolerance, seed: photo.seed, hollow: photo.hollow });
  if (res === null) return;
  photo.result = res.canvas;
  cctx.setTransform(1, 0, 0, 1, 0, 0);
  cctx.clearRect(0, 0, cutoutCanvas.width, cutoutCanvas.height);
  const k = Math.min(cutoutCanvas.width / res.canvas.width, cutoutCanvas.height / res.canvas.height);
  const w = res.canvas.width * k;
  const h = res.canvas.height * k;
  cctx.drawImage(res.canvas, (cutoutCanvas.width - w) / 2, (cutoutCanvas.height - h) / 2, w, h);
  hollowChip.hidden = !res.hollowable;
  statusEl.textContent = `${Math.round(res.kept)}% kept.${res.warning === null ? '' : ` ${res.warning}`}`;
  statusEl.classList.toggle('bad', res.warning !== null);
  releasePhoto.disabled = res.kept < 1.5;
}

// The dialog first, the sheet only once there is something to show.
$('btn-photo').addEventListener('click', () => $('file').click());
$('btn-pick').addEventListener('click', () => $('file').click());

$('file').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file === undefined) return;
  const loaded = await loadFile(file);
  if (loaded === null) {
    statusEl.textContent = 'That picture could not be read. Try another one.';
    statusEl.classList.add('bad');
    openSheet(photoSheet);
    return;
  }
  photo.source = loaded.canvas;
  photo.seed = undefined;
  openSheet(photoSheet);
  recompute();
  releasePhoto.focus();
});

cutoutCanvas.addEventListener('pointerdown', (e) => {
  if (photo.source === null) return;
  const rect = cutoutCanvas.getBoundingClientRect();
  const k = Math.min(cutoutCanvas.width / photo.source.width, cutoutCanvas.height / photo.source.height);
  const ox = (cutoutCanvas.width - photo.source.width * k) / 2;
  const oy = (cutoutCanvas.height - photo.source.height * k) / 2;
  const x = ((e.clientX - rect.left) * (cutoutCanvas.width / rect.width) - ox) / k;
  const y = ((e.clientY - rect.top) * (cutoutCanvas.height / rect.height) - oy) / k;
  if (x < 0 || y < 0 || x > photo.source.width || y > photo.source.height) return;
  photo.seed = { x, y };
  recompute();
});

$('tolerance').addEventListener('input', (e) => {
  photo.tolerance = Number((e.target as HTMLInputElement).value);
  recompute();
});

$('flip').addEventListener('click', (e) => {
  photo.flip = !photo.flip;
  (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(photo.flip));
  (e.currentTarget as HTMLElement).textContent = photo.flip ? 'Head left' : 'Head right';
});

// "Hollow" cuts the paper trapped inside an outline; off keeps it, so a filled-in drawing stays filled.
hollowChip.addEventListener('click', () => {
  photo.hollow = !photo.hollow;
  hollowChip.setAttribute('aria-pressed', String(photo.hollow));
  recompute();
});

$('photo-cancel').addEventListener('click', () => closeSheet(photoSheet));

releasePhoto.addEventListener('click', () => {
  if (photo.result === null) return;
  const box = inkBox(photo.result);
  if (box === null) return;
  let canvas2 = trimTo(photo.result, box);
  if (canvas2 === null) return;
  if (photo.flip) {
    const flipped = document.createElement('canvas');
    flipped.width = canvas2.width;
    flipped.height = canvas2.height;
    const g = flipped.getContext('2d');
    if (g !== null) {
      g.translate(flipped.width, 0);
      g.scale(-1, 1);
      g.drawImage(canvas2, 0, 0);
      canvas2 = flipped;
    }
  }
  const sprite = spriteFromBitmap(canvas2, 360);
  if (sprite === null) return;
  addFish(sprite, [], 'photo');
  closeSheet(photoSheet);
});

/* ------------------------------------------------------------- adding one */

let counter = 0;

function addFish(sprite: Sprite, layers: Layer[], source: Fish['source']): void {
  counter += 1;
  const seed = hashString(`${Date.now()}-${counter}-${sprite.w}x${sprite.h}`);
  const taken = new Set(fish.map((f) => f.name));
  const f = makeFish(`f${Date.now().toString(36)}${counter}`, pickName(seed, taken), sprite, layers, seed, source, bounds);
  f.x = bounds.w * (0.35 + Math.random() * 0.3);
  f.y = bounds.top + 30;
  f.vx = 0;
  f.vy = 40;
  fish.push(f);
  ripples.push({ x: f.x, y: bounds.top + 6, t: 0 });
  for (let i = 0; i < 8; i += 1) {
    bubbles.push({ x: f.x + (Math.random() - 0.5) * 30, y: bounds.top + 20 + Math.random() * 20, r: 2 + Math.random() * 4, v: 40 + Math.random() * 40, wobble: Math.random() * 6 });
  }
  persist();
  if (!roster.hidden) renderRoster();
  hideHint();
}

/* ------------------------------------------------------------- from disk */

async function restore(): Promise<void> {
  const entries: SavedFish[] = load();
  for (const e of entries) {
    let sprite: Sprite | null = null;
    if (e.source === 'photo' && typeof e.png === 'string') {
      const img = await loadBitmap(e.png);
      if (img === null) continue;
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d');
      if (g === null) continue;
      g.drawImage(img, 0, 0);
      sprite = spriteFromBitmap(c, 360);
    } else if (Array.isArray(e.layers)) {
      sprite = buildSprite(e.layers);
    }
    if (sprite === null) continue;
    const f = makeFish(e.id, e.name, sprite, e.source === 'photo' ? [] : e.layers ?? [], e.seed >>> 0, e.source, bounds);
    fish.push(f);
  }
  refreshCount();
  if (fish.length > 0) {
    hint.textContent = 'Click the water to feed them.';
  }
}

void restore();

// The pad is a fixed logical size; CSS scales it. Keep the aspect ratio honest.
pad.width = PAD_W;
pad.height = PAD_H;
