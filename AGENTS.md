# My Advent of AI Slop 2026

One repository for all days of [Advent of AI Slop](https://advent-of-slop.quesma.com) (1 to 24 December 2026), one
folder per day: `day_01` to `day_24`, always two digits. The person says what to build; this file says where and
how.

## Layout

- `day_NN/`: the app for day NN. Work only inside the folder of the day you were asked about.
- `vite_starter_pack/`: the starting point for a day, Vite and TypeScript with pnpm. Do not change it; copy it:
  `cp -r vite_starter_pack day_NN`.
- `.github/`: the workflow that publishes every day. Do not change it.

## Building a day

What the app does and how it looks is free: any library, any framework, any style. A day copied from the starter:

- `pnpm install`, `pnpm dev` (http://localhost:5173/), `pnpm build` (typecheck and build to `dist/`; must pass
  before a push). Run them inside `day_NN/`.
- Keep in `index.html`: `<title>`, the description and the `og:` tags, rewritten for what was built, and
  `<advent-badge>` with the script that loads `src/badge.ts` (the link back to the day's door; it reads the day
  from the folder name).
- Replace `public/preview.png` with a 1200 by 630 screenshot of the finished page. It is the picture on the list of
  days and when the link is shared.

A day does not have to use the starter. The workflow builds each folder by the first rule that applies:

1. `build.sh` in the folder: run with bash inside it; it must leave `dist/index.html`.
2. `package.json` in the folder: `pnpm install --frozen-lockfile` and `pnpm build`; it must leave `dist/index.html`.
3. Otherwise the folder is published as it is, and needs an `index.html`.

`VITE_SITE_URL` holds the day's published address during the build. Pages are served from
`https://<login>.github.io/advent-of-slop-2026/day_NN/`, so links and file paths are relative (`./`), never
starting with `/`. There is no server: everything runs in the browser, and anything in the page, API keys included,
is public.

## Publishing

Push to `main`. The "Publish" workflow builds the days whose folder changed (the others come from its cache) and
publishes all of them, plus a list of days at the root. If any day fails to build, nothing is published and the run
says which day; the previous version stays live.

To be listed on the calendar, the repository is public, named `advent-of-slop-2026`, and belongs to the person's
own account, not an organization. The person presses Submit on the day's page there.
