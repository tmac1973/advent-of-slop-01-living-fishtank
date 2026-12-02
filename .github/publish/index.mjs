// Writes <site folder>/index.html: a card for every day_NN in the site folder, with the og:title and og:image of
// that day's index.html. Run by build-days.sh: node index.mjs <site address> <site folder>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [site, out] = process.argv.slice(2);
if (site === undefined || out === undefined) throw new Error('Usage: node index.mjs <site address> <site folder>');

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
const decode = (text) => text.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, name) => entities[name]);
const escape = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// The content of the first <meta> with each property or name.
const metaOf = (html) => {
  const found = new Map();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes = new Map();
    for (const [, name, double, single] of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attributes.set(name.toLowerCase(), decode(double ?? single));
    }
    const key = attributes.get('property') ?? attributes.get('name');
    const content = attributes.get('content');
    if (key !== undefined && content !== undefined && !found.has(key)) found.set(key, content);
  }
  return found;
};

const titleOf = (html) => {
  const match = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
  return match === null ? undefined : decode(match[1]).trim() || undefined;
};

const card = (day) => {
  const number = Number(day.slice('day_'.length));
  const page = `${site}/${day}/`;
  const html = readFileSync(join(out, day, 'index.html'), 'utf8');
  const meta = metaOf(html);
  const title = meta.get('og:title') ?? titleOf(html) ?? `Day ${number}`;
  const image = meta.get('og:image');
  let picture = `<span class="none">${number}</span>`;
  if (image !== undefined) {
    if (!URL.canParse(image, page)) throw new Error(`${day}: og:image is not an address: ${image}`);
    picture = `<img src="${escape(new URL(image, page).href)}" alt="" loading="lazy">`;
  }
  return `<li><a href="./${day}/">${picture}<span class="day">Day ${number}</span><span class="title">${escape(title)}</span></a></li>`;
};

const login = new URL(site).hostname.split('.')[0];
const days = readdirSync(out)
  .filter((name) => /^day_\d{2}$/.test(name))
  .sort();

writeFileSync(
  join(out, 'index.html'),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(login)}'s Advent of AI Slop 2026</title>
<style>
  body { margin: 0; padding: 2rem 1rem 4rem; background: #0f3b2d; color: #f6ecd6; font: 1rem/1.4 system-ui, sans-serif; }
  main { max-width: 72rem; margin: 0 auto; }
  h1 { margin: 0 0 0.25rem; font-size: 2rem; }
  p { margin: 0 0 2rem; }
  a { color: inherit; }
  ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); gap: 1.25rem; margin: 0; padding: 0; list-style: none; }
  li a { display: flex; flex-direction: column; height: 100%; overflow: hidden; border-radius: 0.5rem; background: #f6ecd6; color: #0f3b2d; text-decoration: none; }
  li a:hover { outline: 3px solid #b8232f; }
  img, .none { display: block; width: 100%; aspect-ratio: 1200 / 630; object-fit: cover; background: #b8232f; }
  .none { display: grid; place-items: center; color: #f6ecd6; font-size: 3rem; font-weight: 700; }
  .day { padding: 0.75rem 1rem 0; font-size: 0.8125rem; font-weight: 700; text-transform: uppercase; color: #b8232f; }
  .title { padding: 0.25rem 1rem 1rem; font-weight: 600; }
</style>
</head>
<body>
<main>
<h1>${escape(login)}'s Advent of AI Slop 2026</h1>
<p>One small app a day, made for <a href="https://advent-of-slop.quesma.com/">Advent of AI Slop</a>.</p>
<ul>
${days.map(card).join('\n')}
</ul>
</main>
</body>
</html>
`,
);
console.info(`index.html lists ${days.length} days`);
