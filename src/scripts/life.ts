/* The small lives of the page. Each part does one thing:
     rollers  the ad boxes whose posters slide upward, one at a time
     films    a video plays only while it can be seen
     reader   the fish on the seat turns a page now and then, and taps a foot
     blinks   the passengers blink, each in its own time
     acts     those who sit on the platform benches do something now and then
     bigview  a screen's picture, film or clip opens large when clicked; Escape or a click closes it
     tried    the cap mug stops asking to be tried once it has been touched */
import { view } from './ride';

const ROLL_MS = 3200;                                    // a poster's turn on a reel, unless the reel says its own (data-ms)
const PAGE_MS = 130, PAGE_EVERY_MS = 11000, TAP_MS = 190, TAP_EVERY_MS = 4700;
const BLINK = { ms: 140, from: 1700, to: 7200, twice: 0.18 };   // a face without a rhythm of its own blinks like this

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
    }, Number(reel.dataset.ms) || ROLL_MS), k * 900);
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
   time (Tan: at changing intervals), and now and then a blink comes twice. Every character has a rhythm of its own
   (Tan, 19:49: the characters blink at different intervals): data-blink="from,to,ms,twice" on its first lid gives the
   shortest and the longest wait and how long the eyes stay shut, in ms, and how often a blink comes twice (0 to 1).
   ?shut in the address holds every eye closed: only for checking by eye that the lids lie on the eyes. */
function blinks() {
  const lids = document.querySelectorAll<HTMLElement>('.eyelid');
  if (location.search.includes('shut')) { lids.forEach(l => l.classList.add('shut')); return; }
  if (view.calm) return;
  // one face blinks as one: the lids that share a parent close together, each face in its own time
  const faces = new Map<Element | null, HTMLElement[]>();
  lids.forEach(lid => faces.set(lid.parentElement, [...(faces.get(lid.parentElement) ?? []), lid]));
  faces.forEach(face => {
    const own = (face[0].dataset.blink ?? '').split(',').map(Number);
    const [from, to, ms, twice] = [BLINK.from, BLINK.to, BLINK.ms, BLINK.twice].map((v, i) => Number.isFinite(own[i]) && face[0].dataset.blink ? own[i] : v);
    const blink = () => {
      face.forEach(lid => lid.classList.add('shut'));
      setTimeout(() => face.forEach(lid => lid.classList.remove('shut')), ms);
      setTimeout(blink, Math.random() < twice ? ms * 2.4 : from + Math.random() * (to - from));
    };
    setTimeout(blink, 500 + Math.random() * to);
  });
}

/* Those who sit on the benches do something (Tan, 19:49: who sits at a station shows a movement; one could listen to
   music). A sitter has a second drawing of itself in the act: checking a watch, nodding to a song, sipping coffee.
   data-act="picture,hold,from,to,times": the second drawing, how long it is held, the shortest and the longest wait to
   the next time (ms), and how many times in a row it comes (a nod comes in fours). The class .act shows it.
   ?act in the address holds everyone in the act: only for checking by eye that the two drawings lie on each other. */
function acts() {
  const held = location.search.includes('act');
  if (view.calm && !held) return;
  document.querySelectorAll<HTMLElement>('.sitter[data-act]').forEach(who => {
    const [picture, ...n] = who.dataset.act!.split(',');
    const [hold, from, to, times] = n.map(Number);
    who.style.setProperty('--act', `url(${picture})`);
    if (held) { who.classList.add('act'); return; }
    const wait = () => from + Math.random() * (to - from);
    let drawing: HTMLImageElement | undefined;
    const act = (left: number) => {
      if (!who.offsetParent) { setTimeout(() => act(times), wait()); return; }     // its part of the line is switched off
      if (!drawing) { drawing = new Image(); drawing.src = picture; }              // fetched when its station first shows
      if (!drawing.complete || !drawing.naturalWidth) { setTimeout(() => act(times), 400); return; }   // never swap to a drawing that is not there
      who.classList.add('act');
      setTimeout(() => {
        who.classList.remove('act');
        setTimeout(() => act(left > 1 ? left - 1 : times), left > 1 ? hold : wait());
      }, hold);
    };
    setTimeout(() => act(times), 1200 + Math.random() * from);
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
      const from = all[reel ? Number(reel.style.getPropertyValue('--turn')) || 0 : 0], img = document.createElement('img');
      img.src = from.dataset.full || from.src; img.alt = from.alt;
      node = img;
    }
    box.appendChild(node);
    box.hidden = false;
  });
}

/* The cap mug asks to be tried (its buttons rise, things.css) until it is first touched. */
function tried() {
  const mug = document.getElementById('capmug');
  mug?.addEventListener('pointerdown', () => mug.classList.add('used'), { once: true });
}

export function startLife() {
  rollers(); films(); bigview(); fitFilms(); reader(); blinks(); acts(); tried();
}
