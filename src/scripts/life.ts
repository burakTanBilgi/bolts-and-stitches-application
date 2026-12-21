/* The small lives of the page. Each part does one thing:
     rollers  the ad boxes whose posters slide upward, one at a time
     films    a video plays only while it can be seen
     reader   the fish on the seat turns a page now and then, and taps a foot
     blinks   the passengers blink, each in its own time
     bigview  a screen's picture, film or clip opens large when clicked; Escape or a click closes it */
import { view } from './ride';

const ROLL_MS = 3200;
const PAGE_MS = 130, PAGE_EVERY_MS = 11000, TAP_MS = 190, TAP_EVERY_MS = 4700;
const BLINK_MS = 140, BLINK_FROM_MS = 1700, BLINK_TO_MS = 7200, BLINK_TWICE = 0.18;

/* The reel holds its posters one under the other; the last repeats the first, so the loop has no seam. */
function rollers() {
  document.querySelectorAll<HTMLElement>('.reel:not(.run)').forEach((reel, k) => {
    const n = reel.children.length;
    let turn = 0;
    reel.style.setProperty('--n', String(n));
    if (n < 2 || view.calm) return;
    setTimeout(() => setInterval(() => {
      if (turn === n - 1) {                                 // on the repeated first poster: jump back unseen, then go on
        reel.classList.add('jump'); reel.style.setProperty('--turn', '0'); turn = 0;
        reel.getBoundingClientRect(); reel.classList.remove('jump');
      }
      turn += 1;
      reel.style.setProperty('--turn', String(turn));
    }, ROLL_MS), k * 900);
  });
}

/* The reader on the seat by the door: five drawings of the same pose. Now and then a page is turned (lift, up, fall),
   and in between a foot taps. One thing at a time. */
function reader() {
  const img = document.querySelector<HTMLImageElement>('#reader');
  if (!img || view.calm) return;
  const frame = { rest: '/img/y0.webp', lift: '/img/y1.webp', up: '/img/y2.webp', fall: '/img/y3.webp', tap: '/img/yt.webp' };
  Object.values(frame).forEach(src => { new Image().src = src; });            // load all before they are needed
  let busy = false;
  const play = (names: (keyof typeof frame)[], ms: number) => {
    if (busy) return;
    busy = true;
    names.forEach((n, i) => setTimeout(() => { img.src = frame[n]; if (i === names.length - 1) busy = false; }, i * ms));
  };
  setInterval(() => play(['tap', 'rest', 'tap', 'rest'], TAP_MS), TAP_EVERY_MS);
  setInterval(() => play(['lift', 'up', 'fall', 'rest'], PAGE_MS), PAGE_EVERY_MS);
}

/* Blinking. Each pair of eyes has a lid (.eyelid) that shows for a moment. The wait to the next blink is drawn anew every
   time (Tan: at changing intervals), and now and then a blink comes twice. Each passenger keeps its own time.
   ?shut in the address holds every eye closed: only for checking by eye that the lids lie on the eyes. */
function blinks() {
  const lids = document.querySelectorAll<HTMLElement>('.eyelid');
  if (location.search.includes('shut')) { lids.forEach(l => l.classList.add('shut')); return; }
  if (view.calm) return;
  // one face blinks as one: the lids that share a parent close together, each face in its own time
  const faces = new Map<Element | null, HTMLElement[]>();
  lids.forEach(lid => faces.set(lid.parentElement, [...(faces.get(lid.parentElement) ?? []), lid]));
  faces.forEach(face => {
    const blink = () => {
      face.forEach(lid => lid.classList.add('shut'));
      setTimeout(() => face.forEach(lid => lid.classList.remove('shut')), BLINK_MS);
      const twice = Math.random() < BLINK_TWICE;
      setTimeout(blink, twice ? BLINK_MS * 2.4 : BLINK_FROM_MS + Math.random() * (BLINK_TO_MS - BLINK_FROM_MS));
    };
    setTimeout(blink, 800 + Math.random() * BLINK_TO_MS);
  });
}

/* The opening film is a small page of its own, 400 x 640: it is scaled to the screen that shows it. A screen has no
   size while its part of the line is switched off, so each screen is watched and the film fitted when it gets one. */
function fitFilms() {
  const fit = new ResizeObserver(list => list.forEach(e => {
    const film = e.target.querySelector('iframe');
    const h = e.contentRect.height;
    if (film && h) film.style.transform = `scale(${(h / 640).toFixed(4)}) translateX(-50%)`;
  }));
  document.querySelectorAll('.scr iframe').forEach(f => fit.observe(f.parentElement!));
}

function films() {
  const seen = new IntersectionObserver(list => {
    for (const e of list) {
      const v = e.target as HTMLVideoElement;
      if (e.isIntersecting) v.play().catch(() => {}); else v.pause();
    }
  });
  document.querySelectorAll('.world video').forEach(v => seen.observe(v));
}

function bigview() {
  const box = document.createElement('div');
  box.className = 'bigview';
  box.hidden = true;
  document.body.appendChild(box);
  const close = () => { box.hidden = true; box.textContent = ''; };
  box.addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  document.querySelector('#world')!.addEventListener('click', e => {
    const scr = (e.target as HTMLElement).closest<HTMLElement>('[data-big]');
    if (!scr) return;
    let node: HTMLElement;
    if (scr.dataset.big === 'film') {
      const from = scr.querySelector('iframe')!, frame = document.createElement('iframe');
      node = document.createElement('div');
      node.className = 'film';
      node.style.transform = `scale(${Math.min(innerHeight * 0.9 / 640, innerWidth * 0.9 / 400).toFixed(3)})`;
      frame.src = from.src; frame.title = from.title;
      node.appendChild(frame);
    } else if (scr.dataset.big === 'video') {
      const from = scr.querySelector('video')!, v = document.createElement('video');
      v.src = from.dataset.full || from.currentSrc || from.src;
      v.autoplay = v.loop = v.muted = v.controls = true;
      node = v;
    } else {
      const reel = scr.querySelector<HTMLElement>('.reel'), all = scr.querySelectorAll('img');
      const from = all[reel ? Number(reel.style.getPropertyValue('--at')) || 0 : 0], img = document.createElement('img');
      img.src = from.dataset.full || from.src; img.alt = from.alt;
      node = img;
    }
    box.appendChild(node);
    box.hidden = false;
  });
}

export function startLife() {
  rollers(); films(); bigview(); fitFilms(); reader(); blinks();
}
