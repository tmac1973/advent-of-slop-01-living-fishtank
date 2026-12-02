# Living Fishtank — Advent of AI Slop, day 1

> Create an animated fishtank, to which you can add fishes from your drawings.

**Play with it: <https://tmac1973.github.io/advent-of-slop-01-living-fishtank/>**

Draw a fish on the screen, or photograph one on paper, and it swims off into the tank. Fish you release stay
there tomorrow (they live in `localStorage`), you can name them, startle them, and empty the tank. Click the
water to drop food and they will chase it down.

Everything runs in your browser: no server, no accounts, no keys, nothing uploaded.

## How it works

- **Doodle pad** (`src/main.ts` + `src/fish.ts`). A fish is stored as vector layers — strokes, fills, eyes,
  erases — not as a bitmap, so it can be re-baked at any size and saved in a few hundred bytes. Shapes to start
  from, a brush, a multiply "detail" brush, an eye tool and an eraser.
- **From a photo** (`src/cutout.ts`). Paper is boring, so the app flood-fills inwards from the border over
  pixels close to the border's median colour, drops speckles smaller than a fraction of the largest piece, and
  softens the edge. An outline drawing traps paper inside itself, which would come out as a sticker, so the
  trapped colour is cut too — with a Hollow switch for a solidly coloured subject. Tapping the preview re-seeds
  the fill from the colour under your finger, which is how you rescue a shadow or a hand in shot.
- **What makes it a fish** (`analyse`/`hasTail` in `src/fish.ts`). The trimmed silhouette is measured column by
  column. A tall first column, or a peak that pinches before swelling again, is a tail; the fish then swims in
  a wave, head held straight, tail swung wide. Something with no tail at all — a blob, a potato — gets a
  translucent fin grown for it, so nothing swims like a plankton. Eye marks blink now and then.
- **The tank** (`src/tank.ts`). One canvas: gradient water, drifting light shafts, a caustic surface, swaying
  plants, gravel, bubbles from two vents, and fish that wander, get hungry, avoid walls and each other.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```

Built from the [Advent of AI Slop template](https://github.com/QuesmaOrg/advent-of-slop-template); pushing to
`main` publishes it with GitHub Actions.
