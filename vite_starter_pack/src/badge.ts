// <advent-badge>: the link in the top right corner, back to the door of the day this was made for. The day comes
// from the folder the page is published under, /day_NN/, so a copy of the starter needs no edit. Under `pnpm dev`
// there is no such folder, and the link goes to the calendar.
// It draws itself in a shadow root, so its styles and the page's never touch.
const site = 'https://advent-of-slop.quesma.com';

const css = `
  a {
    position: fixed;
    top: 0;
    right: 0;
    z-index: 2147483647;
    padding: 0.35rem 0.7rem;
    border-bottom-left-radius: 0.5rem;
    background: #b8232f;
    color: #f6ecd6;
    font: 700 0.8125rem/1.2 system-ui, sans-serif;
    text-decoration: none;
  }
  a:hover {
    background: #0f3b2d;
  }
`;

// The day of the folder in the address, or null when the page is not under /day_NN/.
const dayOfPath = (path: string): number | null => {
  const match = /\/day_(\d{2})\//.exec(path);
  if (match === null) return null;
  const day = Number(match[1]);
  if (day < 1 || day > 24) throw new Error(`<advent-badge>: day folders are day_01 to day_24, got ${path}`);
  return day;
};

class AdventBadge extends HTMLElement {
  connectedCallback(): void {
    const day = dayOfPath(location.pathname);
    const style = document.createElement('style');
    style.textContent = css;
    const link = document.createElement('a');
    link.href = day === null ? `${site}/` : `${site}/day/${day}/`;
    link.textContent = 'Advent of AI Slop';
    link.title = day === null ? 'Advent of AI Slop' : `Made for day ${day} of Advent of AI Slop`;
    this.attachShadow({ mode: 'open' }).append(style, link);
  }
}

customElements.define('advent-badge', AdventBadge);
