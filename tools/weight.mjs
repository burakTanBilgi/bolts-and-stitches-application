// weight.mjs: how heavy is a visit? Serves the built page (dist/), opens it in headless Chromium and adds up what the
// browser asks for: on landing (before any scroll), and by the end of the whole ride. Prints both, and the heaviest files.
// Sizes are the files' sizes on disk. The real server compresses text (HTML, CSS, JS, SVG), so those travel smaller;
// pictures, films and fonts travel as they are. Run `npm run build` first.
//   node tools/weight.mjs            W, H in the environment set the window (default 1440 x 900); LIST=1 names every file on landing
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const W = +process.env.W || 1440, H = +process.env.H || 900, PORT = 4397, CDP = 9346;
const root = new URL('..', import.meta.url).pathname, dist = join(root, 'dist'), out = join(root, '.shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.mp4': 'video/mp4', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' };
const MB = n => (n / 1048576).toFixed(2) + ' MB', KB = n => Math.round(n / 1024) + ' KB';

mkdirSync(out, { recursive: true });
const asked = new Map();                                   // path -> size; a file asked for twice (a film in parts) counts once
const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(req.url.split('?')[0]));
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(dist, path));
    asked.set(path, body.length);
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { asked.set(path + ' (missing)', 0); res.writeHead(404); res.end('not found'); }
}).listen(PORT);

const chrome = spawn('/snap/bin/chromium', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-port=' + CDP, '--user-data-dir=' + join(out, 'profile-weight-' + process.pid), '--window-size=' + W + ',' + H, 'about:blank'], { stdio: 'ignore' });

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

const sum = () => [...asked.values()].reduce((a, b) => a + b, 0);
const kinds = () => {
  const by = {};
  for (const [path, size] of asked) { const k = extname(path).slice(1) || 'other'; by[k] = (by[k] || 0) + size; }
  return Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${KB(n)}`).join(', ');
};

let code = 0;
try {
  const ws = new WebSocket(await connect());
  await new Promise(r => ws.addEventListener('open', r));
  let next = 1;
  const waiting = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m.result); waiting.delete(m.id); } });
  const send = (method, params = {}) => new Promise(ok => { const id = next++; waiting.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
  const run = async js => (await send('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true })).result.value;

  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await sleep(6000);
  const landing = new Map(asked);
  console.log(`window ${W} x ${H}`);
  console.log(`on landing, before any scroll: ${landing.size} files, ${MB(sum())}   (${kinds()})`);

  if (process.env.LIST) for (const [p, size] of [...landing].sort((a, b) => b[1] - a[1])) console.log(`  ${KB(size).padStart(8)}  ${p}`);
  const tall = await run(`document.documentElement.scrollHeight - innerHeight`);
  for (let i = 1; i <= 120; i++) { await run(`window.scrollTo({top:${tall}*${i}/120,behavior:'instant'})`); await sleep(420); }
  await sleep(3000);
  console.log(`by the end of the whole ride:  ${asked.size} files, ${MB(sum())}   (${kinds()})`);
  console.log('heaviest on landing: ' + [...landing].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p, n]) => `${p} ${KB(n)}`).join(', '));
  console.log('heaviest of all:     ' + [...asked].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p, n]) => `${p} ${KB(n)}`).join(', '));
  const missing = [...asked.keys()].filter(p => p.endsWith('(missing)'));
  if (missing.length) { console.log('MISSING: ' + missing.join(', ')); code = 1; }
} catch (e) {
  console.log('could not measure: ' + e.message); code = 1;
} finally {
  chrome.kill(); server.close();
}
process.exit(code);
