// train.mjs: watches the other train (the one on the far track at each station) over its whole cycle, as seen from many
// places along its station. It must never be seen standing anywhere but at its stop, and never be seen jumping.
// Why: until 28 Dec its run ended a fixed distance from its stop, inside what could still be seen from two to five
// windows before the stop: there it stood for up to 11 s and then leapt back to its start (Tan: "it teleports").
// How: in headless Chromium the built page (dist/) is taken to a place every half window through every station; at each
// place the train's animation is stepped through in 100 ms steps and its place on screen is read. What a tunnel wall
// covers does not count as seen. Prints one block for each station, and leaves with code 1 if anything was found.
//   node tools/train.mjs            W, H in the environment set the window (default 1440 x 900). About 4 minutes.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { serve } from './serve.mjs';
const W = +process.env.W || 1440, H = +process.env.H || 900, PORT = 4397, CDP = 9346;
const root = new URL('..', import.meta.url).pathname, dist = join(root, 'dist'), out = join(root, '.shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = serve(dist, PORT);
const chrome = spawn('/snap/bin/chromium', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=' + CDP, '--user-data-dir=' + join(out, 'profile-train'), '--window-size=' + W + ',' + H, 'about:blank'], { stdio: 'ignore' });
async function connect() {
  for (let i = 0; i < 80; i++) {
    try { const tab = (await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json()).find(t => t.type === 'page'); if (tab) return tab.webSocketDebuggerUrl; } catch {}
    await sleep(250);
  }
  throw new Error('browser did not answer');
}
let ws, next = 1; const waiting = new Map();
const send = (method, params = {}) => new Promise((ok, fail) => { const id = next++; waiting.set(id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });
const run = async js => { const r = await send('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const PROBE = `(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const glass = document.getElementById('glass'), world = document.getElementById('world');
  const xNow = () => +world.style.getPropertyValue('--x');
  const report = { gw: glass.clientWidth, gh: glass.clientHeight, vw: innerWidth, stations: [] };
  for (const st of document.querySelectorAll('.station')) {
    const S = +st.style.getPropertyValue('--from'), L = +st.style.getPropertyValue('--len');
    const rail = st.querySelector('.rail'), train = st.querySelector('.train');
    const stop = +rail.style.getPropertyValue('--stop');
    const row = { name: st.getAttribute('aria-label'), S, L, stop, places: 0, parked: [], jumps: [], cycle: 0, trainW: 0 };
    for (let x = S - 1.3; x <= S + L + 0.3; x += 0.5) {
      location.hash = '#x=' + x.toFixed(2);
      for (let i = 0; i < 80 && Math.abs(xNow() - x) > 0.002; i++) await sleep(50);
      await sleep(60);
      if (st.classList.contains('off')) continue;
      const anim = train.getAnimations()[0];
      if (!anim) { row.noAnim = true; continue; }
      anim.pause();
      const g = glass.getBoundingClientRect();
      let open = [[Math.max(0, g.left), Math.min(innerWidth, g.left + 0.985 * g.width)]];
      for (const rock of document.querySelectorAll('.tunnel:not(.off) > .rock')) {       // what a tunnel wall covers cannot be seen
        const r = rock.getBoundingClientRect(), nextOpen = [];
        for (const [a, b] of open) { if (r.right <= a || r.left >= b) { nextOpen.push([a, b]); continue; } if (r.left > a) nextOpen.push([a, r.left]); if (r.right < b) nextOpen.push([r.right, b]); }
        open = nextOpen;
      }
      const dur = anim.effect.getComputedTiming().duration;
      row.cycle = dur; row.places++;
      const at = t => { anim.currentTime = t; const r = train.getBoundingClientRect(); let vis = 0; for (const [a, b] of open) vis += Math.max(0, Math.min(b, r.right) - Math.max(a, r.left)); return { left: r.left, vis, T: r.left - rail.getBoundingClientRect().left, w: r.width }; };
      const STEP = 100, n = Math.floor(dur / STEP);
      let prev = at((n - 1) * STEP), parkedMs = 0, jump = null;
      row.trainW = prev.w;
      for (let i = 0; i < n; i++) {
        const now = at(i * STEP), moved = Math.abs(now.left - prev.left);
        if (now.vis > 2 && Math.abs(now.T) > 1 && moved < 0.5) parkedMs += STEP;
        if (moved > report.gw && (now.vis > 2 || prev.vis > 2) && !jump) jump = { t: i * STEP, from: Math.round(prev.left), to: Math.round(now.left), seenBefore: Math.round(prev.vis), seenAfter: Math.round(now.vis) };
        prev = now;
      }
      if (parkedMs) row.parked.push({ x: +x.toFixed(2), ms: parkedMs });
      if (jump) row.jumps.push({ x: +x.toFixed(2), ...jump });
      anim.play();
    }
    report.stations.push(row);
  }
  return JSON.stringify(report);
})()`;
try {
  ws = new WebSocket(await connect());
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { (m.error ? waiting.get(m.id).fail : waiting.get(m.id).ok)(m.error || m.result); waiting.delete(m.id); } });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}${process.env.PAGE || '/'}` });
  await sleep(2500);
  const rep = JSON.parse(await run(PROBE));
  console.log(`window ${W}x${H}: glass ${rep.gw}x${rep.gh} (ratio ${(rep.gw / rep.gh).toFixed(2)})`);
  for (const s of rep.stations) {
    console.log(`\n${s.name}: from ${s.S}, long ${s.L}, stop ${s.stop}; train ${(s.trainW / rep.gw).toFixed(2)} windows long; cycle ${s.cycle / 1000}s; ${s.places} places tried${s.noAnim ? ' (NO ANIMATION at some)' : ''}`);
    console.log(`  seen standing away from its stop: at ${s.parked.length} places` + (s.parked.length ? `, x ${s.parked[0].x} to ${s.parked.at(-1).x}, up to ${Math.max(...s.parked.map(p => p.ms)) / 1000}s` : ''));
    console.log(`  seen jumping: at ${s.jumps.length} places` + (s.jumps.length ? `, x ${s.jumps[0].x} to ${s.jumps.at(-1).x}; first: ${JSON.stringify(s.jumps[0])}` : ''));
  }
  const faults = rep.stations.reduce((n, s) => n + s.parked.length + s.jumps.length + (s.noAnim || !s.places ? 1 : 0), 0);
  console.log(faults ? `\n${faults} FAULTS` : '\nALL CLEAR');
  if (faults) process.exitCode = 1;
} catch (e) { console.error('failed:', e.message || e); process.exitCode = 1; }
finally { chrome.kill(); server.close(); }
