// shots.mjs: serves the built page (dist/) and takes stills of it in headless Chromium at an exact window size.
//   node tools/shots.mjs name 0.5 2 3.5       the whole screen with the train at these places (window widths along the line)
//   node tools/shots.mjs name @0 @0.8 @1.2    the whole screen at these scroll positions (screens from the top: street and descent)
//   node tools/shots.mjs name #lab            at a spot's id
//   node tools/shots.mjs name spots [a] [b]   at every spot (or spots a to b), each centred in the part of the window that can be seen
// Options (environment): W, H the window (default 1280 x 860); GLASS=1 only the car window; LIVE=1 with glide and motion
// (default is ?still: no glide, so a still is exact); Q=shut adds to the address (here: every eye closed, to check the lids). Stills go to .shots/name_NN.png. Run `npm run build` first.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { writeFileSync, mkdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const W = +process.env.W || 1280, H = +process.env.H || 860, PORT = 4399, CDP = 9344;
const root = new URL('..', import.meta.url).pathname, dist = join(root, 'dist'), out = join(root, '.shots');
const [name = 'shot', ...places] = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.mp4': 'video/mp4', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' };

mkdirSync(out, { recursive: true });
const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(req.url.split('?')[0]));
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(dist, path));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(PORT);

const chrome = spawn('/snap/bin/chromium', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-port=' + CDP, '--user-data-dir=' + join(out, 'profile'), '--window-size=' + W + ',' + H, 'about:blank'], { stdio: 'ignore' });

async function connect() {
  for (let i = 0; i < 80; i++) {
    try {
      const tab = (await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json()).find(t => t.type === 'page');
      if (tab) return tab.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('browser did not answer');
}

let ws, next = 1;
const waiting = new Map();
const send = (method, params = {}) => new Promise((ok, fail) => { const id = next++; waiting.set(id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });
const run = async js => (await send('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true })).result.value;

try {
  ws = new WebSocket(await connect());
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { (m.error ? waiting.get(m.id).fail : waiting.get(m.id).ok)(m.error || m.result); waiting.delete(m.id); } });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  const base = `http://127.0.0.1:${PORT}/?${[process.env.LIVE ? '' : 'still', process.env.Q || ''].filter(Boolean).join('&')}`;
  await send('Page.navigate', { url: base });
  await sleep(2500);
  const errors = await run(`(window.__errs||[]).join('\\n')`);
  let n = 0;
  if (places[0] === 'spots') {
    const all = JSON.parse(await run(`JSON.stringify([...document.querySelectorAll('.spot')].map(s=>{const w=document.getElementById('world'),g=document.getElementById('glass');return (+s.dataset.from+parseFloat(s.style.getPropertyValue('--span'))/2-parseFloat(w.style.getPropertyValue('--pv'))/g.clientWidth).toFixed(3)}))`));
    const a = +(places[1] ?? 0), b = +(places[2] ?? all.length - 1);
    places.length = 0; places.push(...all.slice(a, b + 1)); n = a;
  }
  for (const p of places) {
    if (p.startsWith('@')) await run(`window.scrollTo({top:${+p.slice(1)}*innerHeight+document.getElementById('ride').offsetTop,behavior:'instant'})`);
    else await run(`location.hash=${JSON.stringify(p.startsWith('#') ? p : '#x=' + p)}`);
    await sleep(process.env.LIVE ? 2600 : 900);
    let clip;
    if (process.env.GLASS) {
      const g = JSON.parse(await run(`(()=>{const r=document.getElementById('glass').getBoundingClientRect();return JSON.stringify({x:Math.max(0,r.left),y:r.top,w:Math.min(innerWidth,r.right)-Math.max(0,r.left),h:r.height})})()`));
      clip = { x: g.x, y: g.y + (await run('scrollY')), width: g.w, height: g.h, scale: 1 };
    }
    const png = (await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) })).data;
    const file = join(out, `${name}_${String(n++).padStart(2, '0')}.png`);
    writeFileSync(file, Buffer.from(png, 'base64'));
    console.log(p, '->', file, await run(`JSON.stringify({x:+document.getElementById('world').style.getPropertyValue('--x'),lamp:document.getElementById('car').style.getPropertyValue('--lamp')})`));
  }
  if (errors) console.log('page errors:\n' + errors);
} catch (e) { console.error('failed:', e.message || e); process.exitCode = 1; }
finally { chrome.kill(); server.close(); }
