# Living Fishtank — Advent of AI Slop, day 1

> Create an animated fishtank, to which you can add fishes from your drawings.

**Play with it: <https://tmac1973.github.io/advent-of-slop-01-living-fishtank/>**

Draw a fish on the screen, or photograph one on paper, and it swims off into the tank. A new tank comes with
one fish in it and four more in the **Stock fish** kit, so there is something alive to look at and a reason to
try the rest. Click the water to drop food and they chase it down; switch to the **net** and click a fish to
take it out. Fish you release stay there tomorrow (they live in `localStorage`), and you can name them or
startle them from the roster.

Everything runs in your browser: no server, no accounts, no keys, nothing uploaded.

## How it works

- **Doodle pad** (`src/main.ts` + `src/fish.ts`). A fish is stored as vector layers — strokes, fills, eyes,
  erases — not as a bitmap, so it can be re-baked at any size and saved in a few hundred bytes. Tools: a brush,
  a **curve** (drag an arc and it is fitted to one clean bend), a **blob** (draw around a shape, it comes back
  filled), a translucent **shade** for stripes, an eye tool and an eraser. Colour applies to what you draw
  next; a shape with nothing on top of it follows the swatch.
- **Stock fish** (`src/stock.ts`). Four fish built from one skeleton — body, tail, two fins, a pattern, an eye —
  using the same vector layers the pad makes, so they can be netted and renamed like anything else. One of them
  is released on a browser's first visit; the rest come from the **Stock fish** picker, which shows all four
  and drops in the one you click. Dropping the same one twice names it "Blue 2", "Blue 3", and so on.
- **From a photo** (`src/cutout.ts`). Paper is boring, so the app flood-fills inwards from the border over
  pixels close to the border's median colour, drops speckles smaller than a fraction of the largest piece, and
  softens the edge. An outline drawing traps paper inside itself, which would come out as a sticker, so the
  trapped colour is cut too — with a Hollow switch for a solidly coloured subject. Tapping the preview re-seeds
  the fill from the colour under your finger, which is how you rescue a shadow or a hand in shot.
- **Which way it swims** (`flipLayers` in `src/fish.ts`). The tank swims head-right and swings the tail at the
  left, so a drawing has to say which end is which. The pad has a **Head: Right / Left** switch, and picking
  Left mirrors the doodle as it is released — the flip is baked into the stored layers, so a saved fish
  re-bakes identically and nothing has to remember a flag. Every fish can also be turned head-to-tail later
  from the roster.
- **The swim itself.** The sprite is drawn in ten strips, each offset sideways by a wave that is zero at the
  head and widest at the tail, so a still drawing swims. Eye marks blink now and then.
- **The tank** (`src/tank.ts`). One canvas: gradient water, drifting light shafts, a caustic surface, swaying
  plants, gravel, bubbles from two vents, and fish that wander, get hungry, avoid walls and each other.
- **The net** (`drawNet` in `src/tank.ts`). A hoop, a mesh bag and a handle, drawn on the canvas and following
  the pointer. Click and it lunges; the nearest fish rides the hoop up to the surface, flops, and is gone.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```

Built from the [Advent of AI Slop template](https://github.com/QuesmaOrg/advent-of-slop-template); pushing to
`main` publishes it with GitHub Actions.
