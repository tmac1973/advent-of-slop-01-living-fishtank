// Living Fishtank — day 1 of Advent of AI Slop.
//
// Draw a fish, or photograph one on paper, and it swims. The page is one canvas plus two dialogs; everything
// runs in the browser (no server, no keys), and the tank is kept in localStorage.

import {
  PALETTE,
  PAD_H,
  PAD_W,
  buildSprite,
  flipLayers,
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
  drawNet,
  drawRipples,
  drawWater,
  makeFish,
  makeScenery,
  updateFish,
  NET_R,
  type Bounds,
  type Bubble,
  type Fish,
  type FishSource,
  type Food,
  type Ripple,
} from './tank';
import { stockFish } from './stock';
import { clearTank, load, loadBitmap, loadFile, markTankSeen, save, seenTank, type SavedFish } from './storage';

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

  for (const f of fish) if (f.scooped === undefined) updateFish(f, dt, bounds, fish, food, 260);
  stepNet(dt);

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

  // Fish furthest from the surface swim behind the plants; one in the net is always in front.
  const back = fish.filter((f) => f.y > bounds.h * 0.62 && f.scooped === undefined);
  const front = fish.filter((f) => f.y <= bounds.h * 0.62 || f.scooped !== undefined);
  for (const f of back) drawFish(ctx, f, time);
  for (const f of front) drawFish(ctx, f, time);

  drawBubbles(ctx, bubbles);
  drawRipples(ctx, ripples);
  if (mode === 'net' && (net.visible || net.catch !== null)) {
    drawNet(ctx, { x: net.x, y: net.y, reach: 150, angle: -0.5, scoop: net.scoop, holding: net.holding }, time);
  }
  drawSurface(ctx, bounds.top, bounds.w);
}

/** A little foreground: the bright band just under the surface. */
function drawSurface(c: CanvasRenderingContext2D, top: number, w: number): void {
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

/* --------------------------------------------------------------------- net */

// The pointer is either a food tin or a net. As a net it follows the cursor, and a click scoops the nearest
// fish and lifts it out of the water.
type Mode = 'feed' | 'net';
let mode: Mode = 'feed';

const net = {
  x: 0,
  y: 0,
  visible: false,
  scoop: 0,
  holding: false,
  /** The fish coming up in the bag, and how far the lift has got. */
  catch: null as Fish | null,
  lift: 0,
};

const netBtn = $('btn-net');

function setMode(next: Mode): void {
  mode = next;
  netBtn.setAttribute('aria-pressed', String(next === 'net'));
  $('btn-feed').setAttribute('aria-pressed', 'false');
  canvas.classList.toggle('netting', next === 'net');
  if (next === 'net') {
    hint.textContent = 'Click a fish with the net to take it out.';
    hint.classList.remove('gone');
    hintHidden = false;
  }
}

function scoopAt(x: number, y: number): void {
  net.scoop = 1;
  let target: Fish | null = null;
  let best = NET_R * 1.4;
  for (const f of fish) {
    if (f.scooped !== undefined) continue;
    const d = Math.hypot(f.x - x, f.y - y);
    if (d < best) {
      best = d;
      target = f;
    }
  }
  if (target === null) {
    ripples.push({ x, y, t: 0 });
    return;
  }
  net.catch = target;
  net.holding = true;
  net.lift = 0;
  target.scooped = 0;
}

/** The lift: the fish rides the hoop up to the surface, then it is gone. */
function stepNet(dt: number): void {
  if (net.scoop > 0) net.scoop = Math.max(0, net.scoop - dt * 1.6);

  const caught = net.catch;
  if (caught === null) return;
  net.lift += dt * 1.5;
  const k = Math.min(1, net.lift);
  const surface = bounds.top - 6;
  // The hoop leads and the fish follows, so the pair rises together.
  net.y = net.y + (surface - 14 - net.y) * Math.min(1, dt * 4);
  caught.x = caught.x + (net.x - caught.x) * Math.min(1, dt * 6);
  caught.y = caught.y + (net.y - caught.y) * Math.min(1, dt * 6);
  caught.scooped = k;

  if (k >= 1) {
    const i = fish.indexOf(caught);
    if (i >= 0) fish.splice(i, 1);
    for (let n = 0; n < 10; n += 1) {
      bubbles.push({
        x: caught.x + (Math.random() - 0.5) * 40,
        y: surface + 10 + Math.random() * 20,
        r: 2 + Math.random() * 4,
        v: 30 + Math.random() * 40,
        wobble: Math.random() * 6,
      });
    }
    ripples.push({ x: caught.x, y: surface + 4, t: 0 });
    net.catch = null;
    net.holding = false;
    persist();
    if (!roster.hidden) renderRoster();
  }
}

netBtn.addEventListener('click', () => setMode(mode === 'net' ? 'feed' : 'net'));

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  net.x = e.clientX - rect.left;
  net.y = e.clientY - rect.top;
  net.visible = true;
});

canvas.addEventListener('pointerleave', () => {
  net.visible = false;
});

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = Math.min(bounds.bottom - 10, e.clientY - rect.top);
  if (mode === 'net') {
    net.x = x;
    net.y = y;
    net.visible = true;
    scoopAt(x, y);
    return;
  }
  dropFood(x, y);
});

$('btn-feed').addEventListener('click', () => {
  setMode('feed');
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

/**
 * Turn a fish head-to-tail. Doodles and stock fish are re-baked from their layers; a fish that came from a
 * photo has no layers, so its baked sprite is mirrored instead.
 */
function flipFish(f: Fish): void {
  if (f.layers.length > 0) {
    f.layers = flipLayers(f.layers);
    const sprite = buildSprite(f.layers);
    if (sprite !== null) f.sprite = sprite;
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = f.sprite.w;
  canvas.height = f.sprite.h;
  const g = canvas.getContext('2d');
  if (g === null) return;
  g.translate(canvas.width, 0);
  g.scale(-1, 1);
  g.drawImage(f.sprite.canvas, 0, 0);
  f.sprite = { canvas, w: canvas.width, h: canvas.height, eyes: f.sprite.eyes.map((e) => ({ x: canvas.width - e.x, y: e.y })) };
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
    when.textContent = `${SOURCE_LABEL[f.source] ?? f.source} · ${whenLabel(f.bornAt)}`;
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
    const turn = document.createElement('button');
    turn.type = 'button';
    turn.className = 'ghost';
    turn.textContent = '⇄';
    turn.title = `Turn ${f.name} head to tail`;
    turn.addEventListener('click', () => {
      flipFish(f);
      renderRoster();
      persist();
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
    actions.append(poke, turn, bye);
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
const stockSheet = $('stock-sheet');

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!doodleSheet.hidden) closeSheet(doodleSheet);
  else if (!photoSheet.hidden) closeSheet(photoSheet);
  else if (!stockSheet.hidden) closeSheet(stockSheet);
  else if (!roster.hidden) $('btn-close-roster').click();
});

/* ------------------------------------------------------------- the doodle */

const pad = $<HTMLCanvasElement>('pad');
const pctx = must2d(pad);

// Tool names as they appear in the UI. 'shade' is stored as layer kind 'detail', because that name is already
// in fish tanks saved by earlier visits; the UI calls it what it looks like.
type Tool = 'brush' | 'curve' | 'blob' | 'shade' | 'eye' | 'erase';

const padState = {
  layers: [] as Layer[],
  undo: [] as Layer[][],
  tool: 'brush' as Tool,
  color: PALETTE[0] ?? '#ff6b35',
  size: 16,
  stencil: '',
  drawing: false,
  current: null as Layer | null,
  shapeLayer: null as Layer | null,
  /** Which end the head is on: true when it was drawn at the left, so the doodle is mirrored. */
  flip: false,
  /** The curve being drawn: where you started, and the path you dragged. */
  pending: null as { a: number[]; b: number[]; path: number[][] } | null,
};

/**
 * A smooth curve through a dragged path: the point furthest from the straight line between the ends becomes
 * the control point, so an arc you draw by hand comes out as one clean bend, wobble removed.
 */
function fitCurve(path: number[][]): number[][] {
  const a = path[0];
  const b = path[path.length - 1];
  if (a === undefined || b === undefined || path.length < 3) return path;
  const ax = a[0] ?? 0;
  const ay = a[1] ?? 0;
  const bx = b[0] ?? 0;
  const by = b[1] ?? 0;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let worst = 0;
  let c = [(ax + bx) / 2, (ay + by) / 2];
  for (const p of path) {
    const px = p[0] ?? 0;
    const py = p[1] ?? 0;
    const t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
    const qx = ax + dx * Math.max(0, Math.min(1, t));
    const qy = ay + dy * Math.max(0, Math.min(1, t));
    const d = Math.hypot(px - qx, py - qy);
    if (d > worst) {
      worst = d;
      c = [px, py];
    }
  }
  // Push the control point out a little so the bend matches what was drawn rather than falling short.
  const mid = [(ax + bx) / 2, (ay + by) / 2];
  const ctrl = [mid[0]! + (c[0]! - mid[0]!) * 2, mid[1]! + (c[1]! - mid[1]!) * 2];
  return bezier([ax, ay], ctrl, [bx, by]);
}

/** Sample a quadratic Bézier into a polyline, so a curve is stored like any other stroke. */
function bezier(a: number[], c: number[], b: number[], n = 40): number[][] {
  const pts: number[][] = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const u = 1 - t;
    pts.push([
      u * u * (a[0] ?? 0) + 2 * u * t * (c[0] ?? 0) + t * t * (b[0] ?? 0),
      u * u * (a[1] ?? 0) + 2 * u * t * (c[1] ?? 0) + t * t * (b[1] ?? 0),
    ]);
  }
  return pts;
}

function padRedraw(): void {
  pctx.clearRect(0, 0, pad.width, pad.height);
  paintLayers(pctx, padState.layers);
  // The curve you are drawing, shown as it will come out.
  const p = padState.pending;
  if (p !== null) {
    const pts = fitCurve(p.path);
    pctx.save();
    pctx.strokeStyle = padState.color;
    pctx.lineWidth = padState.size;
    pctx.lineCap = 'round';
    pctx.globalAlpha = 0.65;
    pctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      const q = pts[i];
      if (i === 0) pctx.moveTo(q?.[0] ?? 0, q?.[1] ?? 0);
      else pctx.lineTo(q?.[0] ?? 0, q?.[1] ?? 0);
    }
    pctx.stroke();
    pctx.restore();
  }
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

  if (padState.tool === 'curve') {
    padState.pending = { a: p, b: p, path: [p] };
    padState.drawing = true;
    padRedraw();
    return;
  }

  // Blob: a loop drawn freehand, filled when you let go.
  const fillNow = padState.tool === 'blob';
  const kind: LayerKind =
    padState.tool === 'erase' ? 'erase' : padState.tool === 'shade' ? 'detail' : 'body';
  const layer: Layer = {
    kind,
    color: padState.color,
    width: padState.tool === 'erase' ? padState.size * 2 : padState.tool === 'shade' ? Math.max(4, padState.size) : padState.size,
    alpha: padState.tool === 'shade' ? 0.5 : 1,
    paths: [{ pts: [p], mode: fillNow ? 'fill' : 'stroke', closed: fillNow }],
  };
  padState.layers.push(layer);
  padState.current = layer;
  padState.drawing = true;
  padRedraw();
});

pad.addEventListener('pointermove', (e) => {
  if (!padState.drawing) return;
  const p = padPoint(e);

  const pending = padState.pending;
  if (pending !== null) {
    pending.b = p;
    const lastPt = pending.path[pending.path.length - 1];
    if (lastPt === undefined || Math.hypot(p[0]! - lastPt[0]!, p[1]! - lastPt[1]!) >= 3) pending.path.push(p);
    padRedraw();
    return;
  }

  const path = padState.current?.paths[0];
  const lastPt = path?.pts[path.pts.length - 1];
  if (lastPt !== undefined && Math.hypot(p[0]! - lastPt[0]!, p[1]! - lastPt[1]!) < 2) return;
  path?.pts.push(p);
  padRedraw();
});

const endStroke = (): void => {
  // Commit the curve that was just drawn, or close the blob that was just traced.
  const pending = padState.pending;
  if (pending !== null) {
    const a = pending.a[0] ?? 0;
    const ay = pending.a[1] ?? 0;
    const b = pending.b[0] ?? 0;
    const by = pending.b[1] ?? 0;
    if (Math.hypot(b - a, by - ay) > 6 || pending.path.length > 4) {
      padState.layers.push({
        kind: 'body',
        color: padState.color,
        width: padState.size,
        alpha: 1,
        paths: [{ pts: fitCurve(pending.path), mode: 'stroke', closed: false }],
      });
    }
    padState.pending = null;
  }
  const path = padState.current?.paths[0];
  if (path !== undefined && padState.tool === 'blob' && path.pts.length > 3) {
    path.closed = true;
    path.mode = 'fill';
  }
  padState.drawing = false;
  padState.current = null;
  padRedraw();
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
    const kind = b.dataset.stencil ?? '';
    // Clicking the shape that is already down takes it off again: that is how you get back to a blank pad.
    const on = kind !== padState.stencil || padState.shapeLayer === null;
    padPush();
    if (padState.shapeLayer !== null) padState.layers = padState.layers.filter((l) => l !== padState.shapeLayer);
    padState.shapeLayer = null;
    padState.stencil = on ? kind : '';
    setPressed(shapeGroup, 'stencil', on ? kind : '');
    if (on) {
      // The shape takes the colour that is picked now, and keeps it: a swatch never repaints what is drawn.
      const layer: Layer = { kind: 'body', color: padState.color, width: 3, alpha: 1, shape: kind, paths: [stencil(kind)] };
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
  b.title = `Use ${color} for what you draw next. What is already on the pad keeps its colour.`;
  b.setAttribute('aria-label', `Colour ${color}`);
  b.setAttribute('aria-pressed', color === padState.color ? 'true' : 'false');
  b.addEventListener('click', () => {
    padState.color = color;
    for (const s of swatches.querySelectorAll<HTMLElement>('.swatch')) s.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-pressed', 'true');
    // Nothing on the pad changes colour, the shape included: undo and place it again in the new colour.
  });
  swatches.append(b);
}

$('brush-size').addEventListener('input', (e) => {
  padState.size = Number((e.target as HTMLInputElement).value);
});

$('pad-undo').addEventListener('click', () => {
  const prev = padState.undo.pop();
  padState.layers = prev ?? [];
  // Whichever shape layer survived the undo is the one the buttons should point at.
  const shape = padState.layers.find((l) => l.shape !== undefined);
  padState.shapeLayer = shape ?? null;
  padState.stencil = shape?.shape ?? '';
  if (shapeGroup !== null) setPressed(shapeGroup, 'stencil', padState.stencil);
  padRedraw();
});

$('pad-clear').addEventListener('click', () => {
  padPush();
  padState.layers = [];
  padState.shapeLayer = null;
  padState.stencil = '';
  if (shapeGroup !== null) setPressed(shapeGroup, 'stencil', '');
  padRedraw();
});

function openDoodle(): void {
  doodleStatus.textContent = '';
  padState.flip = false;
  const facing = $('doodle-flip');
  facing.setAttribute('aria-pressed', 'false');
  facing.textContent = 'Right';
  padState.layers = [];
  padState.undo = [];
  padState.shapeLayer = null;
  padState.stencil = '';
  if (shapeGroup !== null) setPressed(shapeGroup, 'stencil', '');
  padRedraw();
  openSheet(doodleSheet);
  $('doodle-release').focus();
}

$('btn-draw').addEventListener('click', openDoodle);
$('doodle-cancel').addEventListener('click', () => closeSheet(doodleSheet));

// Which end the head is on. The tank swings the tail at the left, so "Left" mirrors the doodle on the way in
// rather than the fish swimming backwards.
$('doodle-flip').addEventListener('click', (e) => {
  padState.flip = !padState.flip;
  const b = e.currentTarget as HTMLElement;
  b.setAttribute('aria-pressed', String(padState.flip));
  b.textContent = padState.flip ? 'Left' : 'Right';
});

$('doodle-release').addEventListener('click', () => {
  const layers = padState.flip ? flipLayers(padState.layers) : padState.layers;
  const sprite = buildSprite(layers);
  if (sprite === null) {
    doodleStatus.textContent = 'Nothing to release yet — draw a fish, or start from a shape.';
    doodleStatus.classList.add('bad');
    return;
  }
  doodleStatus.textContent = '';
  addFish(sprite, layers, 'doodle');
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

/* ----------------------------------------------------------- stock fish */

const stockGrid = $('stock-grid');
let stockBuilt = false;

/** Fill the picker once: these sprites are the same ones the tank shows. */
function buildStockGrid(): void {
  if (stockBuilt) return;
  stockBuilt = true;
  for (const stock of stockFish()) {
    const sprite = buildSprite(stock.layers);
    if (sprite === null) continue;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'stock-card';
    card.title = `Drop in ${stock.name}.`;

    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 140;
    const g = c.getContext('2d');
    if (g !== null) {
      const k = Math.min(184 / sprite.w, 124 / sprite.h);
      g.drawImage(sprite.canvas, (200 - sprite.w * k) / 2, (140 - sprite.h * k) / 2, sprite.w * k, sprite.h * k);
    }
    const name = document.createElement('span');
    name.className = 'stock-name';
    name.textContent = stock.name;

    card.append(c, name);
    card.addEventListener('click', () => {
      addFish(sprite, stock.layers, 'stock', stock.name);
      closeSheet(stockSheet);
    });
    stockGrid.append(card);
  }
}

$('btn-stock').addEventListener('click', () => {
  buildStockGrid();
  openSheet(stockSheet);
});

$('stock-close').addEventListener('click', () => closeSheet(stockSheet));

/* ------------------------------------------------------------- adding one */

let counter = 0;

const SOURCE_LABEL: Record<FishSource, string> = { doodle: 'doodle', photo: 'photo', stock: 'stock' };

function addFish(sprite: Sprite, layers: Layer[], source: FishSource, name?: string): void {
  counter += 1;
  const seed = hashString(`${Date.now()}-${counter}-${sprite.w}x${sprite.h}`);
  const taken = new Set(fish.map((f) => f.name));
  let chosen = name ?? pickName(seed, taken);
  // Dropping the same stock fish twice should not give two fish one name.
  if (name !== undefined && taken.has(chosen)) {
    let n = 2;
    while (taken.has(`${chosen} ${n}`)) n += 1;
    chosen = `${chosen} ${n}`;
  }
  const f = makeFish(`f${Date.now().toString(36)}${counter}`, chosen, sprite, layers, seed, source, bounds);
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

  // A tank nobody has visited starts with a single fish, so there is something alive in it but room to wonder
  // where the rest come from. More arrive from the Stock fish button.
  if (entries.length === 0 && !seenTank()) {
    const [first] = stockFish();
    const sprite = first === undefined ? null : buildSprite(first.layers);
    if (first !== undefined && sprite !== null) {
      counter += 1;
      fish.push(makeFish(`s${counter}`, first.name, sprite, first.layers, hashString(first.name), 'stock', bounds));
    }
    markTankSeen();
    save(fish);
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
