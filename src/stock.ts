// A few fish drawn in advance, so nobody meets an empty tank.
//
// These are ordinary doodles — the same vector layers the pad makes — so they can be netted, renamed and
// re-baked like anything else. They are only released on a tank's first visit; after that the tank remembers
// for itself. Each is built from one skeleton, so they read as a shoal of the same species in different coats.

import { PAD_H, PAD_W, type Layer, type Path } from './fish';

const CX = PAD_W / 2;
const CY = PAD_H / 2;

/** The body: a lens, fat behind the head and thinning to the tail. */
function body(rx: number, ry: number): Path {
  const pts: number[][] = [];
  const n = 64;
  for (let i = 0; i <= n; i += 1) {
    const t = (i / n) * Math.PI * 2;
    pts.push([CX + Math.cos(t) * rx, CY + Math.sin(t) * ry * (1 - 0.22 * Math.cos(t))]);
  }
  return { pts, mode: 'fill', closed: true };
}

/** A tail fan whose root sits at the left edge of the body: two blades notched in the middle. */
function tail(x: number, y: number, len: number, h: number): Path {
  return {
    pts: [
      [x, y - h * 0.12],
      [x - len, y - h],
      [x - len * 0.58, y],
      [x - len, y + h],
      [x, y + h * 0.12],
    ],
    mode: 'fill',
    closed: true,
  };
}

/** A triangular fin: a wide base along the body, rising (or falling) to a tip that leans back. */
function fin(x: number, y: number, base: number, h: number, dir = -1): Path {
  return {
    pts: [
      [x, y],
      [x - base, y],
      [x - base * 0.75, y + h * dir],
      [x - base * 0.15, y + h * 0.25 * dir],
    ],
    mode: 'fill',
    closed: true,
  };
}

function paint(path: Path, color: string, clip?: Path): Layer {
  return { kind: 'body', color, width: 0, alpha: 1, paths: [path], clip };
}

function outline(path: Path, color: string, width: number): Layer {
  return { kind: 'body', color, width, alpha: 1, paths: [{ ...path, mode: 'stroke' }] };
}

/** Strokes across the body, each as tall as the body is at that x, and kept inside it. */
function bars(rx: number, ry: number, color: string, width: number, clip: Path): Layer {
  const lines: number[][][] = [];
  for (let u = -0.6; u <= 0.5; u += 0.29) {
    const half = ry * (1 - 0.22 * u) * 0.82;
    lines.push([
      [CX + rx * u, CY - half],
      [CX + rx * u - half * 0.25, CY + half],
    ]);
  }
  return {
    kind: 'detail',
    color,
    width,
    alpha: 0.45,
    clip,
    paths: lines.map((pts) => ({ pts, mode: 'stroke' as const, closed: false })),
  };
}

/** Spots, kept inside the body. */
function spots(at: number[][], color: string, r: number, clip: Path): Layer {
  return {
    kind: 'detail',
    color,
    width: r * 2,
    alpha: 0.4,
    clip,
    paths: at.map(([x = 0, y = 0]) => ({ pts: [[x, y - r * 0.2], [x, y + r * 0.2]], mode: 'stroke' as const, closed: false })),
  };
}

function eye(x: number, y: number, size = 12): Layer {
  return { kind: 'eye', color: '#f7fff8', width: size, alpha: 1, paths: [{ pts: [[x, y]], mode: 'stroke', closed: false }] };
}

export type Stock = { name: string; layers: Layer[] };

type Coat = {
  name: string;
  /** Body length and depth. */
  rx: number;
  ry: number;
  color: string;
  edge: string;
  finColor: string;
  pattern?: 'bars' | 'spots' | 'none';
  patternColor?: string;
  /** A second dorsal fin, for the longer ones. */
  tall?: boolean;
};

function fishFrom(coat: Coat): Stock {
  const { rx, ry } = coat;
  const b = body(rx, ry);
  const root = CX - rx;
  const layers: Layer[] = [
    // Fins first, so the body overlaps their roots and they look attached.
    paint(tail(root + 4, CY, rx * 0.55, ry * 1.05), coat.finColor),
    // Dorsal along the top, pelvic below: both with a base wide enough to read as attached.
    paint(fin(CX + rx * 0.16, CY - ry * 0.74, rx * 0.5, ry * 0.6), coat.finColor),
    paint(fin(CX - rx * 0.06, CY + ry * 0.62, rx * 0.36, ry * 0.42, 1), coat.finColor),
    paint(b, coat.color),
    outline(b, coat.edge, 4),
  ];

  if (coat.pattern === 'bars') {
    layers.push(bars(rx, ry, coat.patternColor ?? coat.edge, Math.max(8, ry * 0.16), b));
  }
  if (coat.pattern === 'spots') {
    const at: number[][] = [];
    for (const [fx = 0, fy = 0] of [
      [-0.45, -0.3],
      [-0.1, 0.25],
      [0.25, -0.25],
      [0.5, 0.2],
      [-0.25, 0.4],
    ]) {
      at.push([CX + rx * fx, CY + ry * fy]);
    }
    layers.push(spots(at, coat.patternColor ?? coat.edge, ry * 0.16, b));
  }

  // The mouth: a short stroke near the front.
  layers.push({
    kind: 'detail',
    color: coat.edge,
    width: 5,
    alpha: 0.7,
    paths: [
      {
        pts: [
          [CX + rx * 0.86, CY + ry * 0.1],
          [CX + rx * 0.7, CY + ry * 0.34],
        ],
        mode: 'stroke',
        closed: false,
      },
    ],
  });

  layers.push(eye(CX + rx * 0.58, CY - ry * 0.28, Math.max(8, ry * 0.14)));

  return { name: coat.name, layers };
}

export function stockFish(): Stock[] {
  return [
    fishFrom({ name: 'Goldie', rx: 150, ry: 104, color: '#ffd23f', edge: '#c98a12', finColor: '#ffb454', pattern: 'none' }),
    fishFrom({ name: 'Blue', rx: 190, ry: 82, color: '#4cc9f0', edge: '#1d6f9e', finColor: '#2b8fd6', pattern: 'bars', patternColor: '#1d5f9e' }),
    fishFrom({ name: 'Pesto', rx: 128, ry: 128, color: '#7ae582', edge: '#2f8f45', finColor: '#4cbf63', pattern: 'spots', patternColor: '#2f8f45' }),
    fishFrom({ name: 'Rosie', rx: 168, ry: 96, color: '#ff8fab', edge: '#c9406e', finColor: '#ff5f8d', pattern: 'bars', patternColor: '#c9406e' }),
  ];
}
