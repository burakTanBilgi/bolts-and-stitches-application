// firefox.mjs: the same stills as shots.mjs, taken in headless Firefox, to see the page in a second browser engine.
//   node tools/firefox.mjs name 2.5 20.9 #caps @0.25     places as in shots.mjs (window widths, a spot's id, or @screens from the top)
// Options (environment): W, H the window (default 1440 x 900). Stills go to .shots/name_NN.png; script errors are printed.
// It speaks WebDriver BiDi over a WebSocket (Firefox has no Chromium debugging port). Run `npm run build` first.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { writeFileSync, mkdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const W = +process.env.W || 1440, H = +process.env.H || 900, PORT = 4397, BIDI = 9346;
const root = new URL('..', import.meta.url).pathname, dist = join(root, 'dist'), out = join(root, '.shots');
const [name = 'ff', ...places] = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.mp4': 'video/mp4', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' };

mkdirSync(join(out, 'ffprofile'), { recursive: true });
const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(req.url.split('?')[0]));
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(dist, path));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(PORT);

const firefox = spawn('/usr/bin/firefox', ['--headless', '--no-remote', '--remote-debugging-port=' + BIDI, '--profile', join(out, 'ffprofile'),
  '--window-size=' + W + ',' + H, 'about:blank'], { stdio: 'ignore' });

async function connect() {
  for (let i = 0; i < 120; i++) {
    try {
      const ws = new WebSocket(`ws://127.0.0.1:${BIDI}/session`);
      await new Promise((ok, fail) => { ws.addEventListener('open', ok); ws.addEventListener('error', fail); });
      return ws;
    } catch { await sleep(500); }
  }
  throw new Error('Firefox did not answer');
}

let ws, next = 1, failed = 0;
const waiting = new Map(), errors = [];
const send = (method, params = {}) => new Promise((ok, fail) => { const id = next++; waiting.set(id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });

try {
  ws = await connect();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'log.entryAdded' && m.params.level === 'error') errors.push(m.params.text);
    if (m.id && waiting.has(m.id)) { (m.type === 'error' ? waiting.get(m.id).fail : waiting.get(m.id).ok)(m.type === 'error' ? new Error(m.message) : m.result); waiting.delete(m.id); }
  });
  await send('session.new', { capabilities: {} });
  await send('session.subscribe', { events: ['log.entryAdded'] });
  const context = (await send('browsingContext.getTree')).contexts[0].context;
  const run = async js => (await send('script.evaluate', { expression: js, target: { context }, awaitPromise: true })).result.value;
  await send('browsingContext.setViewport', { context, viewport: { width: W, height: H } });
  await send('browsingContext.navigate', { context, url: `http://127.0.0.1:${PORT}/?still`, wait: 'complete' });
  await sleep(3000);
  console.log('Firefox ' + await run('navigator.userAgent.split("Firefox/")[1]') + ', window ' + await run('innerWidth+" x "+innerHeight'));
  let n = 0;
  for (const p of places) {
    if (p.startsWith('@')) await run(`window.scrollTo({top:${+p.slice(1)}*innerHeight+document.getElementById('ride').offsetTop,behavior:'instant'})`);
    else await run(`location.hash=${JSON.stringify(p.startsWith('#') ? p : '#x=' + p)}`);
    await sleep(1500);
    const file = join(out, `${name}_${String(n++).padStart(2, '0')}.png`);
    writeFileSync(file, Buffer.from((await send('browsingContext.captureScreenshot', { context })).data, 'base64'));
    console.log(p + ' -> ' + file);
  }
  console.log(errors.length ? 'SCRIPT ERRORS\n' + [...new Set(errors)].join('\n') : 'no script errors');
  failed = errors.length ? 1 : 0;
} catch (e) { console.error(e.message || e); failed = 1; }
finally { try { ws && ws.close(); } catch {} firefox.kill(); server.close(); process.exit(failed); }
