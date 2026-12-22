/* The light. Two things, driven from one place so they always agree:

   1. The car's own lamp. It is off when we land (everything is black), comes up over the first stretch of the ride,
      and flickers now and then. It is written to --lamp on the car; the styles do the rest.

   2. The light outside the window: a small map (a quarter of the window's size, so it is soft for free) laid over
      the window and multiplied with the picture. It is dark in the tunnels and bright at the stations. In a tunnel the
      car's lamp spills a warm patch on the wall next to us. On top of that, every thing that gives light adds its own.
      A thing gives light when it carries data-light:
        lamp    lamps above a board: a warm cone over the board
        screen  a screen: itself at full brightness, plus a glow around it in the colour of what it shows
                (data-tint, or taken from its video while it plays)
        glow    a small round light
      data-power says how strong it is (0 to 1). */
import { view, onPlace, type Spot } from './ride';

const SCALE = 4;                               // the map is this many times smaller than the window
const DARK = [24, 28, 52], LIT = [226, 220, 206], WARM = [255, 214, 160];
const MOUTH = 0.7;                             // the station's light reaches this far (in w) into a tunnel's mouth
const WAKE_FROM = 0.04, WAKE_TO = 0.85;        // the lamp comes up between these two places (in w) at the start of the line

type Box = { x: number; y: number; w: number; h: number };
type Light = { el: HTMLElement; kind: string; power: number; tint: number[]; layer: HTMLElement; f: number; spot: Spot; box: Box | null; video: HTMLVideoElement | null };

const car = document.querySelector('#car') as HTMLElement, glass = document.querySelector('#glass') as HTMLElement;
const canvas = document.querySelector('#light') as HTMLCanvasElement, ctx = canvas.getContext('2d')!;
const lights: Light[] = [];
let base = 0, dip = 1, frame = 0;

const rgba = (c: number[], a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
const hex = (s: string) => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));

function gather() {
  const spots = new Map<Element, Spot>();
  for (const sec of view.sections) for (const s of sec.spots) spots.set(s.el, s);
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-light]'))) {
    const layer = el.closest('.layer') as HTMLElement | null, spot = layer && spots.get(layer.parentElement!);
    if (!layer || !spot) continue;
    lights.push({
      el, kind: el.dataset.light!, power: parseFloat(el.dataset.power || '0.8'), tint: hex(el.dataset.tint || '#FFDEAA'),
      layer, f: parseFloat(getComputedStyle(layer).getPropertyValue('--f')) || 1, spot, box: null, video: el.querySelector('video'),
    });
  }
}

/* where a light sits inside its layer: measured once while it is shown, then its place on the screen is plain arithmetic */
function boxOf(l: Light): Box | null {
  if (l.box) return l.box;
  const r = l.el.getBoundingClientRect(), L = l.layer.getBoundingClientRect(), G = glass.getBoundingClientRect();
  if (!r.width) return null;
  const box = { x: r.left - L.left, y: r.top - G.top, w: r.width, h: r.height };
  if (arrived(l.el)) l.box = box;           // a picture still on its way may change the size: measure again next time
  return box;
}
const arrived = (el: HTMLElement) => (el instanceof HTMLImageElement ? [el] : Array.from(el.querySelectorAll('img'))).every(i => i.complete);
function forget() { for (const l of lights) l.box = null; }

function oval(cx: number, cy: number, rx: number, ry: number, colour: number[], power: number, hold = 0.4) {
  if (power <= 0.004) return;
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, rgba(colour, power)); g.addColorStop(hold, rgba(colour, power * 0.86)); g.addColorStop(1, rgba(colour, 0));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1, 0, 6.2832); ctx.fill();
  ctx.restore();
}

function paint() {
  frame = 0;
  const { x, gw, gh } = view, cw = Math.max(2, Math.ceil(gw / SCALE)), ch = Math.max(2, Math.ceil(gh / SCALE)), k = cw / gw;
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  const lamp = base * dip, n = view.sections.length;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = rgba(LIT, 1);
  ctx.fillRect(0, 0, cw, ch);
  view.sections.forEach((sec, i) => {
    if (!sec.dark || !sec.on) return;
    const a = (sec.from - x) * gw * k, b = (sec.from + sec.len - x) * gw * k, soft = MOUTH * gw * k;
    const from = i === 0 ? a - 1 : a, to = i === n - 1 ? b + 1 : b, g = ctx.createLinearGradient(from, 0, to, 0), len = to - from;
    g.addColorStop(0, rgba(DARK, i === 0 ? 1 : 0));
    g.addColorStop(Math.min(0.5, soft / len), rgba(DARK, 1));
    g.addColorStop(Math.max(0.5, 1 - soft / len), rgba(DARK, 1));
    g.addColorStop(1, rgba(DARK, i === n - 1 ? 1 : 0));
    ctx.fillStyle = g;
    ctx.fillRect(from, 0, len, ch);
    ctx.save();                                              // the car's lamp on the tunnel wall beside us
    ctx.beginPath(); ctx.rect(a, 0, b - a, ch); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    oval(view.pv * k, ch * 0.52, gw * 0.62 * k, ch * 0.95, WARM, 0.46 * lamp, 0.35);
    ctx.restore();
  });
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    if (!l.spot.on) continue;
    const box = boxOf(l);
    if (!box) continue;
    const X = (view.pv * (1 - l.f) + (l.spot.from - x) * l.f * gw + box.x) * k, Y = box.y * k, W = box.w * k, H = box.h * k;
    if (X > cw + W || X + W < -W) continue;
    if (l.kind === 'lamp') oval(X + W / 2, Y + H * 0.42, W * 0.74, H * 1.05, l.tint, l.power, 0.6);
    else if (l.kind === 'screen') {
      oval(X + W / 2, Y + H / 2, W * 1.9, H * 0.95, l.tint, l.power * 0.6, 0.3);
      ctx.fillStyle = '#fff';
      ctx.fillRect(X - 1, Y - 1, W + 2, H + 2);
    } else oval(X + W / 2, Y + H / 2, W, H, l.tint, l.power, 0.3);
  }
}
export function relight() { if (!frame) frame = requestAnimationFrame(paint); }

/* ---- the lamp ---- */
function setLamp() {
  car.style.setProperty('--lamp', (base * dip).toFixed(3));
  relight();
}
function flicker(steps: number[], ms: number) {
  steps.forEach((v, i) => setTimeout(() => { dip = v; setLamp(); }, i * ms));
}
function now(): void {
  if (base > 0.95 && !view.calm) flicker([0.72, 1, 0.84, 1], 70);
  setTimeout(now, 7000 + Math.random() * 11000);
}

/* ---- the colour of what a screen shows: its video, shrunk to a few pixels and averaged ---- */
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
probe.canvas.width = probe.canvas.height = 6;
function sample() {
  let changed = false;
  for (const l of lights) {
    if (!l.video || !l.spot.on || l.video.readyState < 2 || l.video.paused) continue;
    try {
      probe.drawImage(l.video, 0, 0, 6, 6);
      const d = probe.getImageData(0, 0, 6, 6).data, c = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) { c[0] += d[i]; c[1] += d[i + 1]; c[2] += d[i + 2]; }
      const top = Math.max(c[0], c[1], c[2], 1);
      l.tint = c.map(v => 110 + 145 * v / top);            // keep the colour, lift the brightness: a screen's glow is never muddy
      changed = true;
    } catch { l.video = null; }
  }
  if (changed) relight();
}

export function startLight() {
  gather();
  onPlace(() => {
    const t = Math.max(0, Math.min(1, (view.x - WAKE_FROM) / (WAKE_TO - WAKE_FROM))), was = base;
    base = view.calm ? (view.x > 0 ? 1 : 0) : t * t * (3 - 2 * t);
    if (was < 0.2 && base >= 0.2 && !view.calm) flicker([0.35, 1, 0.5, 1, 0.8, 1], 80);   // it catches as it comes on
    setLamp();
  });
  window.addEventListener('resize', forget);
  window.addEventListener('load', () => { forget(); relight(); });
  document.fonts?.ready.then(() => { forget(); relight(); });
  setTimeout(now, 9000);
  setInterval(sample, 600);
}
