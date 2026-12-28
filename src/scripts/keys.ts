/* The arrow keys. → and ↓ ride on to the next thing to read or look at (Tan, 28 Dec); ← and ↑ ride back to the one before
   (Claude's addition, so that a key pressed once too often can be taken back).

   A thing is anything set in a spot: a board, a screen, a sprayed line, a note. line.css places them, so they are the
   children of a spot's layers. A stop shows the next thing whole, in the middle of what can be seen of the window, and
   with it as many of its neighbours as fit in the window whole at the same time (near and far things slide at
   different speeds, so what fits is worked out for the stop itself).
   Only the spots near the train are laid out, so a thing can be measured only then: every press measures what is laid
   out and remembers it. Where nothing is known ahead the ride goes on most of a window and keeps looking on the way:
   as soon as the next thing is laid out, the ride is sent on to it, and until then it is sent on again and again, up
   to the end of the line (so no press ends in an empty stretch of wall). The visitor's own hand ends that at once:
   a turn of the wheel, a touch, the scroll bar, another key.
   The hedgehog at the window is part of the car's drawing and hides what is low behind its head. A stop that would put
   a screen's caption there is moved a little to the side, as long as everything still fits.
   Before the line there is one stop, the street. The car just after the way down is no stop: it is dark there, and a
   press that ended in the dark was confusing (Tan, 28 Dec). The first press rides from the street to the first board.

   The keys only move the scroll. The ride follows it as it follows the wheel (ride.ts). */
import { view, scrollFor, onPlace, LID, DESCENT } from './ride';

const STEP = 0.8;       // window widths: how far a press goes where no thing is known
const SAME = 0.06;      // window widths: nearer than this to a stop counts as being at it
const EDGE = 0.012;     // window widths: the room a thing keeps to the window's edge to count as whole in it
const PACE_MS = 420;    // a key held down rides on at this pace
const SOON = 0.3;       // window widths: this near to the end of a step with nothing found, the ride is sent on
const HEAD = { from: 0.411, to: 0.497, top: 0.81 };   // the hedgehog's head in the car's drawing, as parts of the glass's width and height
const ON_THE_WAY_MS = 900;   // a second press this soon counts from where the first one is going

type Low = { off: number; half: number };               // a caption low on a thing: its middle from the thing's middle, and half its width, in px
type Thing = { at: number; f: number; half: number; low?: Low };   // where its middle is in the window's middle (on the line), how fast its layer slides, half its width in px
const known = new Map<Element, Thing>();                // each thing measured so far
let asked = { x: 0, at: -1e9 }, last = 0;
let seen = { mid: 0, room: 0 };                         // the middle of what can be seen of the window (px), and half its width
let head = { from: 0, to: 0 };                          // the hedgehog's head, in px from that middle

function measure() {
  const g = document.getElementById('glass')!.getBoundingClientRect();
  const left = Math.max(0, g.left), right = Math.min(window.innerWidth, g.right);
  seen = { mid: (left + right) / 2, room: (right - left) / 2 - EDGE * view.gw };
  head = { from: g.left + HEAD.from * g.width - seen.mid, to: g.left + HEAD.to * g.width - seen.mid };
  const low = g.top + HEAD.top * g.height;                 // what reaches under this line can lie behind the head
  const words = document.createRange();
  document.querySelectorAll<HTMLElement>('.spot:not(.off) > .layer > *:not([aria-hidden="true"])').forEach(thing => {
    const r = thing.getBoundingClientRect();
    if (!r.width) return;
    const f = parseFloat(getComputedStyle(thing.parentElement!).getPropertyValue('--f')) || 1;
    const it: Thing = { at: view.x + (r.left + r.width / 2 - seen.mid) / (f * view.gw), f, half: r.width / 2 };
    const cap = thing.querySelector('.cap');
    if (cap) {
      words.selectNodeContents(cap);                        // the words themselves, not the strip they are centred in
      const c = words.getBoundingClientRect();
      if (c.width && c.bottom > low) it.low = { off: (c.left + c.right) / 2 - (r.left + r.width / 2), half: c.width / 2 };
    }
    known.set(thing, it);
  });
}

/* how far these things reach to the left and to the right of the window's middle (px) when the train is at x.
   At place x a thing's middle is (at - x) * f window widths from the window's middle. */
function reach(things: Thing[], x: number): [number, number] {
  return [Math.min(...things.map(t => (t.at - x) * t.f * view.gw - t.half)), Math.max(...things.map(t => (t.at - x) * t.f * view.gw + t.half))];
}
const whole = (things: Thing[], x: number) => { const [from, to] = reach(things, x); return -from <= seen.room && to <= seen.room; };

/* Where the train must be for these things to lie in the middle of the window together, and whether they are all whole
   in it there. */
function together(things: Thing[]): { x: number; fit: boolean } {
  let x = (things[0].at + things[things.length - 1].at) / 2;
  const [from, to] = reach(things, x);                    // how the group lies there; then it is centred
  x += (from + to) / 2 / (view.gw * things.reduce((sum, t) => sum + t.f, 0) / things.length);
  return { x, fit: whole(things, x) };
}

/* The same place, moved aside if a low caption of one of the things would lie behind the hedgehog's head: the smallest
   move, to either side, that frees every caption and keeps all the things whole in the window. If there is none, the
   place stays. */
function clear(things: Thing[], x: number): number {
  const caps = things.filter(t => t.low);
  const span = (t: Thing, at: number) => { const c = (t.at - at) * t.f * view.gw + t.low!.off; return [c - t.low!.half, c + t.low!.half]; };
  const behind = (at: number) => caps.some(t => { const [a, b] = span(t, at); return a < head.to && b > head.from; });
  if (!behind(x)) return x;
  const tries: number[] = [];
  for (const t of caps) {
    const [a, b] = span(t, x);
    tries.push(x - (head.to - a + 2) / (t.f * view.gw));    // the things move right until this caption begins after the head
    tries.push(x + (b - head.from + 2) / (t.f * view.gw));  // or left until it ends before the head
  }
  const good = tries.filter(at => !behind(at) && whole(things, at)).sort((p, q) => Math.abs(p - x) - Math.abs(q - x));
  return good.length ? good[0] : x;
}

/* the stops known now, in line order: the street, then the things, each with the neighbours that fit beside it */
function stops(street: number): number[] {
  const all = [...known.values()].filter(t => t.at > SAME).sort((a, b) => a.at - b.at);
  const out = [street];
  for (let i = 0; i < all.length;) {
    let j = i, first = i;
    while (j + 1 < all.length && together(all.slice(i, j + 2)).fit) j++;               // the new things that fit together
    while (first > 0 && together(all.slice(first - 1, j + 1)).fit) first--;            // and what is before them, if it still fits
    const group = all.slice(first, j + 1);
    out.push(Math.min(clear(group, together(group).x), view.length - 1));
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

/* on the way with nothing known ahead: look again a few times a second (the timer is for a train that stands: with no
   glide the picture jumps, and nothing else would call this again) */
let again = 0;
function look() {
  if (!seeking) return;
  const now = performance.now();
  if (now - seeking.looked < 120) return;
  seeking.looked = now;
  clearTimeout(again);
  again = window.setTimeout(look, 160);
  const per = scrollFor(1) - scrollFor(0), street = -(LID + DESCENT) * window.innerHeight / per;
  const stop = nextStop(seeking.from, seeking.dir, street);
  if (stop !== undefined) { seeking = null; if (Math.abs(stop - asked.x) > 0.02) ride(stop); return; }
  if (Math.abs(view.x - asked.x) > SOON) return;                        // still on the way through this step
  const end = seeking.dir > 0 ? view.length - 1 : street;               // nothing showed up: on through the empty stretch
  if (Math.abs(asked.x - end) < 0.01) { if (Math.abs(view.x - end) < 0.01) seeking = null; }   // unless this is where the line ends
  else ride(Math.max(street, Math.min(view.length - 1, asked.x + seeking.dir * STEP)));
}

export function startKeys() {
  window.addEventListener('resize', () => known.clear());              // the stops are counted in the window's own sizes
  onPlace(look);
  const hand = () => { seeking = null; };                              // the visitor scrolls: a ride sent on through an empty stretch lets go
  for (const sign of ['wheel', 'touchstart', 'mousedown']) window.addEventListener(sign, hand, { passive: true });
  document.addEventListener('keydown', e => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!dir || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) { hand(); return; }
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
