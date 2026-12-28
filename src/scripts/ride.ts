/* The ride: where the train is, and what that puts outside the window.
     lay      reads the sections (tunnels, stations) and their spots from the page and gives each its place on the line
     measure  the sizes that change only when the window does
     place    moves the line for one position of the train and switches on only what can be seen
     draw     the whole picture for one scroll position: the lid, the way down, then place
     follow   the picture trails the scroll like something with weight: it starts softly and glides on after the hand stops
   The scroll itself is left to the browser: bar, keys, wheel and touch work as always.

   Units. Along the line everything is counted in window widths ("w": one width of the car's window glass).
   A section is as long as its spots together. A spot is one composition, --span wide.
   Each spot has layers at different distances; a layer with factor f slides f times as fast as the nearest one.
   The CSS does the sliding from two numbers this file sets: --x (how far we have ridden) and --from (where a thing starts). */

export const LID = 0.6, DESCENT = 0.9;   // screens of scroll for the lid, then for the way down
const GEAR = 1.6;                         // px the line moves for each px of scroll
const END = 0.35;                         // screens of scroll left after the last spot
const FOLLOW = 0.32;                      // seconds the picture trails the scroll (Tan: the harder you scroll the further it goes, and it glides on)
const SEEN = 0.985;                       // the glass up to the window frame's right edge (as a part of its width)
const CHILD = 0;                          // room kept free at the window's left end, as a part of the scene's width (none: the hedgehog kneels on its seat, only its head is in the window)
const FULL = 363, LEAST = 300;            // glass height in px: text has its normal smallest sizes from FULL up; under LEAST the car is not shown
const MARGIN_IN = 1.35, MARGIN_OUT = 0.35;   // how far ahead of the window a spot is switched on, and how far behind it is switched off

export type Spot = { el: HTMLElement; from: number; span: number; on: boolean };
export type Section = { el: HTMLElement; from: number; len: number; dark: boolean; on: boolean; spots: Spot[] };
export const view = {
  x: 0,               // the left edge of the window, in w from the start of the line
  speed: 0,
  gw: 1, gh: 1,       // the glass in px
  pv: 0,              // the point of the glass (px from its left) around which far things slide: the middle of what can be seen
  length: 0,
  sections: [] as Section[],
  calm: window.matchMedia('(prefers-reduced-motion: reduce)').matches || location.search.includes('still'),   // ?still: no glide, for stills
};
const watchers: Array<() => void> = [];
export function onPlace(f: () => void) { watchers.push(f); }

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const strip = $('#ride'), scene = $('#scene'), world = $('#world'), glass = $('#glass'), top = $('#top');

export function layLine() {
  let at = 0;
  for (const el of Array.from(world.children) as HTMLElement[]) {
    if (!el.matches('.tunnel,.station')) continue;
    const sec: Section = { el, from: at, len: 0, dark: el.matches('.tunnel'), on: !el.classList.contains('off'), spots: [] };
    for (const s of Array.from(el.querySelectorAll<HTMLElement>(':scope > .spot'))) {
      const span = parseFloat(s.style.getPropertyValue('--span')) || 1;
      s.style.setProperty('--from', at.toFixed(3));
      s.dataset.from = at.toFixed(3);              // read by the test tool
      sec.spots.push({ el: s, from: at, span, on: !s.classList.contains('off') });
      at += span;
    }
    sec.len = at - sec.from;
    el.style.setProperty('--from', sec.from.toFixed(3));
    el.style.setProperty('--len', sec.len.toFixed(3));
    view.sections.push(sec);
  }
  view.length = at;
}

let size = { vw: 0, vh: 0, top: 0 };
function measure() {
  const vw = window.innerWidth, vh = window.innerHeight, hole = $('.manhole'), rim = $('.rim');
  const x0 = hole.offsetLeft, y0 = hole.offsetTop;
  const far = Math.hypot(Math.max(x0, vw - x0), Math.max(y0, vh - y0));
  strip.style.setProperty('--k', (far / (rim.offsetWidth / 2.42 || 100) * 1.15).toFixed(2));   // how far the street must grow to clear the screen
  view.gw = glass.clientWidth; view.gh = glass.clientHeight;
  const hidden = Math.max(0, scene.offsetWidth * 0.94 - vw);                                     // the part of the window off the screen on the left
  scene.style.setProperty('--hid', hidden.toFixed(0) + 'px');
  const from = hidden + CHILD * scene.offsetWidth;                                               // the window is free from here on: left of it the child leans on the ledge
  view.pv = (from + SEEN * view.gw) / 2;
  world.style.setProperty('--pv', view.pv.toFixed(1) + 'px');
  world.style.setProperty('--ghn', String(view.gh));                                             // the window's height as a plain number, for things made in px (the cap mug)
  world.style.setProperty('--u', Math.min(1, view.gh / FULL).toFixed(3) + 'px');
  document.documentElement.classList.toggle('tight', view.gh < LEAST || SEEN * view.gw - from < LEAST * 1.5);   // too small for the car: the kind note instead
  strip.style.height = ((LID + DESCENT + END + 1) * vh + (view.length - 1) * view.gw / GEAR) + 'px';
  size = { vw, vh, top: strip.offsetTop };
}

/* where the train is for a scroll position (y: screens from the top of the ride) */
const toX = (y: number) => (y - LID - DESCENT) * size.vh * GEAR / view.gw;
export const scrollFor = (x: number) => size.top + (LID + DESCENT) * size.vh + x * view.gw / GEAR;   // used by links and by the test tool

/* A spot's pictures, films and videos carry their address in data-src, and a toy its script in data-script: they are
   fetched when the spot is first switched on, a good window's width before it can be seen, and not on landing. */
function bring(spot: HTMLElement) {
  spot.querySelectorAll<HTMLElement>('[data-src]').forEach(m => { m.setAttribute('src', m.dataset.src!); m.removeAttribute('data-src'); });
  spot.querySelectorAll<HTMLElement>('[data-script]').forEach(m => {
    const script = document.createElement('script');
    script.src = m.dataset.script!;
    m.removeAttribute('data-script');
    document.head.appendChild(script);
  });
}

let still = 0;
function place(x: number, speed: number) {
  view.x = x = clamp(x, 0, view.length - 1);
  view.speed = speed;
  world.style.setProperty('--x', x.toFixed(4));
  const mid = x + view.pv / view.gw;
  let out = 0;
  for (const sec of view.sections) {
    const on = x > sec.from - MARGIN_IN && x < sec.from + sec.len + MARGIN_OUT;
    if (on !== sec.on) { sec.on = on; sec.el.classList.toggle('off', !on); }
    for (const s of sec.spots) {
      const seen = x > s.from - MARGIN_IN && x < s.from + s.span + MARGIN_OUT;
      if (seen !== s.on) { s.on = seen; s.el.classList.toggle('off', !seen); if (seen) bring(s.el); }
    }
    if (!sec.dark) out = Math.max(out, clamp((mid - sec.from) / 0.5 + 0.5) * clamp((sec.from + sec.len - mid) / 0.5 + 0.5));   // 1 well inside a station, 0 in a tunnel
  }
  scene.style.setProperty('--out', out.toFixed(3));
  if (Math.abs(speed) > 0.08 && out < 0.5 && !view.calm) {       // the car rattles and the straps swing while it really moves through a tunnel
    scene.classList.add('riding');
    clearTimeout(still);
    still = window.setTimeout(() => scene.classList.remove('riding'), 260);
  }
  for (const f of watchers) f();
}

function draw(y: number, speed: number) {
  const t = clamp((y - LID) / DESCENT);
  strip.style.setProperty('--open', clamp(y / LID).toFixed(3));
  strip.style.setProperty('--z', (t * t * t).toFixed(4));
  top.classList.toggle('gone', t > 0.999);      // not >= 1: the sum of the two legs can be a hair under 1 in floating point
  top.classList.toggle('deep', t > 0.3);        // on the way down the street takes no clicks: its enlarged rim lies over the car
  top.classList.toggle('going', y > LID / 6);   // the words painted beside the manhole have faded: the button in them is out of reach
  place(toX(y), speed);
}

/* follow: a damped spring from what is shown to where the scroll is (the "smooth damp" of Game Programming Gems 4) */
let shown = 0, speed = 0, frame = 0, clock = 0;
const scrolled = () => (window.scrollY - size.top) / size.vh;
function follow(t: number) {
  const dt = Math.min(0.05, Math.max(0.001, (t - clock) / 1000)), goal = scrolled();
  clock = t;
  const w = 2 / FOLLOW, s = w * dt, k = 1 / (1 + s + 0.48 * s * s + 0.235 * s * s * s);
  const gap = shown - goal, push = (speed + w * gap) * dt;
  speed = (speed - w * push) * k;
  shown = goal + (gap + push) * k;
  if (Math.abs(shown - goal) < 0.0004 && Math.abs(speed) < 0.003) { shown = goal; speed = 0; frame = 0; }
  else frame = requestAnimationFrame(follow);
  draw(shown, speed);
}
function wake() {
  if (view.calm) { shown = scrolled(); draw(shown, 0); return; }
  if (!frame) { clock = performance.now() - 16; frame = requestAnimationFrame(follow); }
}

/* a link can name a place on the line: #lab (a spot's id) or #x=12.5 (window widths from the start) */
function fromHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (!h) return;
  const el = /^x=/.test(h) ? null : document.getElementById(h);
  const x = el?.dataset.from ? parseFloat(el.dataset.from) - 0.12 : parseFloat(h.slice(2));
  if (!isNaN(x)) window.scrollTo({ top: scrollFor(Math.max(0, x)), behavior: 'instant' as ScrollBehavior });
}

export function startRide() {
  measure();
  fromHash();
  window.addEventListener('hashchange', fromHash);
  shown = scrolled();
  draw(shown, 0);
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', () => {
    if (window.innerWidth === size.vw && window.innerHeight === size.vh) return;
    const x = view.x, riding = scrolled() > LID + DESCENT;
    measure();
    if (riding) window.scrollTo({ top: scrollFor(x), behavior: 'instant' as ScrollBehavior });   // the same place on the line in the new size
    shown = scrolled(); draw(shown, 0);
  });
}
