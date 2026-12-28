/* The arrow keys. → and ↓ ride on to the next thing to read or look at (Tan, 28 Dec); ← and ↑ ride back to the one before
   (Claude's addition, so that a key pressed once too often can be taken back).

   A thing is anything set in a spot: a board, a screen, a sprayed line, a note. line.css places them, so they are the
   children of a spot's layers. A stop shows the next thing whole, in the middle of what can be seen of the window, and
   with it as many of its neighbours as fit in the window whole at the same time (near and far things slide at
   different speeds, so what fits is worked out for the stop itself).
   Only the spots near the train are laid out, so a thing can be measured only then: every press measures what is laid
   out and remembers it. Where nothing is known ahead the ride goes on most of a window and keeps looking on the way:
   as soon as the next thing is laid out, the ride is sent on to it (so no press ends in an empty stretch of wall).
   Before the line there are two stops: the street, and the car just after the way down.

   The keys only move the scroll. The ride follows it as it follows the wheel (ride.ts). */
import { view, scrollFor, onPlace, LID, DESCENT } from './ride';

const STEP = 0.8;       // window widths: how far a press goes where no thing is known
const SAME = 0.06;      // window widths: nearer than this to a stop counts as being at it
const EDGE = 0.012;     // window widths: the room a thing keeps to the window's edge to count as whole in it
const PACE_MS = 420;    // a key held down rides on at this pace
const ON_THE_WAY_MS = 900;   // a second press this soon counts from where the first one is going

type Thing = { at: number; f: number; half: number };   // where its middle is in the window's middle (on the line), how fast its layer slides, half its width in px
const known = new Map<Element, Thing>();                // each thing measured so far
let asked = { x: 0, at: -1e9 }, last = 0;
let seen = { mid: 0, room: 0 };                         // the middle of what can be seen of the window (px), and half its width

function measure() {
  const g = document.getElementById('glass')!.getBoundingClientRect();
  const left = Math.max(0, g.left), right = Math.min(window.innerWidth, g.right);
  seen = { mid: (left + right) / 2, room: (right - left) / 2 - EDGE * view.gw };
  document.querySelectorAll<HTMLElement>('.spot:not(.off) > .layer > *:not([aria-hidden="true"])').forEach(thing => {
    const r = thing.getBoundingClientRect();
    if (!r.width) return;
    const f = parseFloat(getComputedStyle(thing.parentElement!).getPropertyValue('--f')) || 1;
    known.set(thing, { at: view.x + (r.left + r.width / 2 - seen.mid) / (f * view.gw), f, half: r.width / 2 });
  });
}

/* Where the train must be for these things to lie in the middle of the window together, and whether they are all whole
   in it there. At place x a thing's middle is (at - x) * f window widths from the window's middle. */
function together(things: Thing[]): { x: number; fit: boolean } {
  let x = (things[0].at + things[things.length - 1].at) / 2;
  let from = 0, to = 0;
  for (let turn = 0; turn < 2; turn++) {                  // once to see how the group lies, once more with it centred
    from = Math.min(...things.map(t => (t.at - x) * t.f * view.gw - t.half));
    to = Math.max(...things.map(t => (t.at - x) * t.f * view.gw + t.half));
    if (turn === 0) x += (from + to) / 2 / (view.gw * things.reduce((sum, t) => sum + t.f, 0) / things.length);
  }
  return { x, fit: -from <= seen.room && to <= seen.room };
}

/* the stops known now, in line order: the street, the car, then the things, each with the neighbours that fit beside it */
function stops(street: number): number[] {
  const all = [...known.values()].filter(t => t.at > SAME).sort((a, b) => a.at - b.at);
  const out = [street, 0];
  for (let i = 0; i < all.length;) {
    let j = i, first = i;
    while (j + 1 < all.length && together(all.slice(i, j + 2)).fit) j++;               // the new things that fit together
    while (first > 0 && together(all.slice(first - 1, j + 1)).fit) first--;            // and what is before them, if it still fits
    out.push(Math.min(together(all.slice(first, j + 1)).x, view.length - 1));
    i = j + 1;
  }
  return out.sort((a, b) => a - b);
}

let seeking: { dir: 1 | -1; from: number; looked: number } | null = null;

function ride(x: number) {
  asked = { x, at: performance.now() };
  window.scrollTo({ top: scrollFor(0) + x * (scrollFor(1) - scrollFor(0)), behavior: view.calm ? 'instant' as ScrollBehavior : 'smooth' });
}

/* the next stop from `here` in direction `dir`, if one is known */
function nextStop(here: number, dir: 1 | -1, street: number): number | undefined {
  measure();
  const all = stops(street);
  return dir > 0 ? all.find(s => s > here + SAME) : [...all].reverse().find(s => s < here - SAME);
}

function go(dir: 1 | -1) {
  const zero = scrollFor(0), per = scrollFor(1) - zero;                 // the scroll position of the line's start, and px of scroll for one window
  const street = -(LID + DESCENT) * window.innerHeight / per;           // the street, counted on the line's scale
  const here = performance.now() - asked.at < ON_THE_WAY_MS ? asked.x : (window.scrollY - zero) / per;
  const stop = nextStop(here, dir, street);
  seeking = stop === undefined ? { dir, from: here, looked: 0 } : null;
  ride(Math.max(street, Math.min(view.length - 1, stop ?? here + dir * STEP)));
}

/* on the way with nothing known ahead: look again a few times a second */
function look() {
  if (!seeking) return;
  const now = performance.now();
  if (now - seeking.looked < 120) return;
  seeking.looked = now;
  const per = scrollFor(1) - scrollFor(0), street = -(LID + DESCENT) * window.innerHeight / per;
  const stop = nextStop(seeking.from, seeking.dir, street);
  if (stop !== undefined && Math.abs(stop - asked.x) > 0.02) { seeking = null; ride(stop); }
  else if (Math.abs(view.x - asked.x) < 0.01) seeking = null;           // arrived, and nothing showed up: this stretch is empty
}

export function startKeys() {
  window.addEventListener('resize', () => known.clear());              // the stops are counted in the window's own sizes
  onPlace(look);
  document.addEventListener('keydown', e => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!dir || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (document.documentElement.classList.contains('tight')) return;                         // the small-window note: nothing to ride
    if ((e.target as HTMLElement).closest?.('input,textarea,select,[contenteditable]')) return;
    if (document.querySelector('.bigview:not([hidden])')) return;                              // a picture is open large
    e.preventDefault();
    const now = performance.now();
    if (e.repeat && now - last < PACE_MS) return;
    last = now;
    go(dir);
  });
}
