// check.mjs: opens the built page (dist/) in headless Chromium as a visitor would (with glide and motion) and tries it:
// rides the whole line, clicks what can be clicked, looks at a small window. Prints one line for each check, PASS or FAIL
// with what it saw, and leaves with code 1 if anything failed. Run `npm run build` first.
//   node tools/check.mjs            W, H in the environment set the window (default 1440 x 900)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const W = +process.env.W || 1440, H = +process.env.H || 900, PORT = 4398, CDP = 9345;
const root = new URL('..', import.meta.url).pathname, dist = join(root, 'dist'), out = join(root, '.shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.mp4': 'video/mp4', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' };

mkdirSync(out, { recursive: true });
const missing = [], asked = [];
const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(req.url.split('?')[0]));
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(dist, path));
    asked.push(path);
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { missing.push(path); res.writeHead(404); res.end('not found'); }
}).listen(PORT);

const chrome = spawn('/snap/bin/chromium', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-port=' + CDP, '--user-data-dir=' + join(out, 'profile-check'), '--window-size=' + W + ',' + H, 'about:blank'], { stdio: 'ignore' });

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

let ws, next = 1, failed = 0;
const waiting = new Map(), errors = [];
const send = (method, params = {}) => new Promise((ok, fail) => { const id = next++; waiting.set(id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });
const run = async js => (await send('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true })).result.value;
const say = (ok, what, saw = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${saw === '' ? '' : '   [' + saw + ']'}`); };
const state = async () => JSON.parse(await run(`JSON.stringify({x:+document.getElementById('world').style.getPropertyValue('--x'),lamp:+document.getElementById('car').style.getPropertyValue('--lamp')})`));
const goto = async (hash, wait = 2600) => { await run(`location.hash=${JSON.stringify(hash)}`); await sleep(wait); };
/* a real click (mouse down and up at a point), so that anything lying over the thing is found out */
const clickOn = async selector => {
  const at = JSON.parse(await run(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return 'null';const r=e.getBoundingClientRect();
    const x=r.left+r.width/2,y=r.top+r.height/2,top=document.elementFromPoint(x,y);
    return JSON.stringify({x,y,seen:r.width>0&&x>0&&x<innerWidth&&y>0&&y<innerHeight,hit:!!top&&(e===top||e.contains(top))})})()`));
  if (!at || !at.seen) return { ok: false, why: at ? 'not on screen' : 'not in the page' };
  if (!at.hit) return { ok: false, why: 'something lies over it' };
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
  await sleep(500);
  return { ok: true };
};

try {
  ws = new WebSocket(await connect());
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { (m.error ? waiting.get(m.id).fail : waiting.get(m.id).ok)(m.error || m.result); waiting.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await sleep(3000);

  // 1. the page starts dark on the street
  const start = await state();
  say(start.x === 0 && start.lamp < 0.05, 'starts at the head of the line with the car lamp off', `x ${start.x}, lamp ${start.lamp}`);

  // 1b. on landing only the street, the car and the head of the line are fetched: nothing of what lies further on
  const early = asked.filter(p => /^\/(film|vid)\/|\/img\/(windsurf|train_|work_|ad_|sit_|laptop)|capmug\.js|\.woff2$/.test(p));
  say(early.length === 0, 'on landing nothing of the far line is fetched', `${asked.length} files` + (early.length ? ', among them ' + early.slice(0, 5).join(' ') : ''));

  // 2. the whole ride: the train only ever goes forward and reaches the end; the lamp comes on
  const tall = await run(`document.documentElement.scrollHeight - innerHeight`);
  const xs = [];
  for (let i = 1; i <= 48; i++) { await run(`window.scrollTo({top:${tall}*${i}/48,behavior:'instant'})`); await sleep(260); xs.push((await state()).x); }
  await sleep(2600);
  const end = await state();
  const length = await run(`Math.max(...[...document.querySelectorAll('.spot')].map(s=>+s.dataset.from+parseFloat(s.style.getPropertyValue('--span'))))`);
  say(xs.every((x, i) => i === 0 || x >= xs[i - 1] - 1e-6), 'the train never goes backwards while scrolling down');
  say(end.x > length - 1.6, 'the ride reaches the end of the line', `at ${end.x.toFixed(2)} of ${length.toFixed(2)} window widths`);
  say(end.lamp > 0.9, 'the car lamp is on by the end', `lamp ${end.lamp}`);

  // 3. the glide: after a jump the train is still moving, then it settles
  await run(`window.scrollTo({top:${tall}*0.3,behavior:'instant'})`); await sleep(2800);
  await run(`window.scrollTo({top:${tall}*0.36,behavior:'instant'})`);
  await sleep(120); const g1 = (await state()).x; await sleep(500); const g2 = (await state()).x; await sleep(2500); const g3 = (await state()).x; await sleep(400); const g4 = (await state()).x;
  say(g2 > g1 + 0.01, 'the train glides to where the scroll put it (does not jump)', `${g1.toFixed(2)} -> ${g2.toFixed(2)} -> ${g3.toFixed(2)}`);
  say(Math.abs(g4 - g3) < 0.002, 'and comes to rest', `${g3.toFixed(3)} then ${g4.toFixed(3)}`);

  // 4. the cap mug can be used through the window
  await goto('#caps');
  const before = await run(`document.querySelector('#capmug') ? document.querySelector('#capmug').textContent : ''`);
  const add = await clickOn('#capmug .capmug-add');
  const after = await run(`document.querySelector('#capmug').textContent`);
  say(add.ok && after !== before, 'a click on the cap mug\'s "+" button adds a cap', add.ok ? '' : add.why);

  // 5. a screen opens large and closes again. The first screen on the line is brought to the middle of the window first:
  //    at a spot's rest it can stand half behind the car wall, and then a click rightly does not reach it.
  const box = `(()=>{const b=document.querySelector('.bigview');return !!b&&!b.hidden&&b.childElementCount>0})()`;
  await goto('#x=2.5');
  for (let i = 0; i < 4; i++) {
    const off = await run(`(()=>{const e=document.querySelector('[data-big]').getBoundingClientRect(),g=document.getElementById('glass').getBoundingClientRect();
      const mid=(Math.max(0,g.left)+Math.min(innerWidth,g.right))/2;return (e.left+e.width/2-mid)/g.width})()`);
    if (Math.abs(off) < 0.04) break;
    await goto('#x=' + ((await state()).x + off / 0.9).toFixed(3));
  }
  const tap = await clickOn('[data-big]');
  say(tap.ok && await run(box), 'a click on a screen opens it large', tap.ok ? '' : tap.why);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(300);
  say(!(await run(box)), 'Escape closes it');

  // 6. the other train moves by itself: its place is read twice while our own train stands still
  const where = `(()=>{const ts=[...document.querySelectorAll('.train')].map(t=>t.getBoundingClientRect()).filter(r=>r.width>0);return ts.length?ts[0].left:null})()`;
  let t1 = null, t2 = null;
  for (const x of [5.6, 10.2, 37.1, 50.7]) {          // the ends of platforms, where the other train stands
    await goto('#x=' + x, 3200);
    t1 = await run(where); await sleep(2500); t2 = await run(where);
    if (t1 !== null && Math.abs(t2 - t1) > 3) break;
  }
  say(t1 !== null && Math.abs(t2 - t1) > 3, 'the other train moves by itself at a station', t1 === null ? 'no train on screen' : `${Math.round(t1)} px, 2.5 s later ${Math.round(t2)} px`);

  // 6b. the passengers live: over 24 s the fish's drawing changes (a page turns or a foot taps) and both pairs of eyes
  //     blink more than once, at intervals that are not all the same
  await run(`(()=>{window.__seen={frames:new Set(),blinks:[...document.querySelectorAll('.eyelid')].map(()=>[])};
    const lids=[...document.querySelectorAll('.eyelid')],img=document.getElementById('reader'),t0=performance.now();
    lids.forEach((l,i)=>new MutationObserver(()=>{if(l.classList.contains('shut'))window.__seen.blinks[i].push(Math.round(performance.now()-t0))}).observe(l,{attributes:true,attributeFilter:['class']}));
    new MutationObserver(()=>window.__seen.frames.add(img.getAttribute('src'))).observe(img,{attributes:true,attributeFilter:['src']});})()`);
  await sleep(24000);
  const life = JSON.parse(await run(`JSON.stringify({frames:[...window.__seen.frames],blinks:window.__seen.blinks})`));
  say(life.frames.length >= 2, 'the fish moves (a page turns or a foot taps)', life.frames.map(f => f.split('/').pop()).join(' '));
  const gaps = life.blinks.map(b => b.slice(1).map((t, i) => t - b[i]));
  say(life.blinks.length >= 8 && life.blinks.every(b => b.length >= 2) && gaps.every(g => new Set(g.map(v => Math.round(v / 200))).size > 1 || g.length === 1),
    'the two passengers and the three awake on the benches blink, at changing intervals', gaps.map(g => g.join(', ') + ' ms').join(' | '));

  // 6b1. every character has a blinking rhythm of its own (Tan, 19:49: at different intervals): no two faces share one
  const rhythms = JSON.parse(await run(`JSON.stringify([...new Set([...document.querySelectorAll('.eyelid')].map(l=>l.parentElement))].map(f=>[...f.children].find(c=>c.classList.contains('eyelid')).dataset.blink||''))`));
  say(rhythms.length >= 5 && rhythms.every(r => r) && new Set(rhythms).size === rhythms.length, 'each character blinks in a rhythm of its own', rhythms.join(' | '));

  // 6b2. those on the benches, one at each station, live: at its bench the drawn height of each changes by itself, a
  //      little (it breathes: more than a fifth of a pixel, less than `most` of its height), it is whole inside the
  //      window when the train rests there, and who has an act (Tan, 19:49: who sits shows a movement) is seen in it
  //      within 15 s, with the act's own drawing loaded and shown, and comes back out of it
  for (const [who, x, most] of [['dog', 17.598, 0.03], ['cat', 37.098, 0.03], ['frog', 48.9, 0.03], ['bear', 56.248, 0.045]]) {
    await goto('#x=' + x, 3200);
    const b = JSON.parse(await run(`(async()=>{const e=document.querySelector('.sitter.${who}'),g=document.querySelector('.glass');if(!e||!g)return 'null';
      const hs=[],has=!!e.dataset.act;let acted=0,drawn=0,back=false;
      for(let i=0;i<100;i++){hs.push(e.getBoundingClientRect().height);
        if(e.classList.contains('act')){acted++;if(getComputedStyle(e).backgroundImage.includes(e.dataset.act.split(',')[0]))drawn++}else if(acted)back=true;
        if(i>=40&&(!has||back))break;await new Promise(r=>setTimeout(r,150))}
      const r=e.getBoundingClientRect(),w=g.getBoundingClientRect();
      return JSON.stringify({min:Math.min(...hs),max:Math.max(...hs),inside:r.left>=w.left&&r.right<=w.right&&r.top>=w.top,shown:r.width>0,has,acted,drawn,back,secs:hs.length*0.15})})()`));
    const d = b ? b.max - b.min : 0;
    say(!!b && b.shown && b.inside && d > 0.2 && d < b.max * most, `the ${who} on the bench breathes and is whole in the window`,
      b ? `height ${b.min.toFixed(1)} to ${b.max.toFixed(1)} px over ${b.secs.toFixed(0)} s${b.inside ? '' : ', NOT inside the window'}` : 'not found');
    if (b && b.has) say(b.acted > 0 && b.drawn === b.acted && b.back, `the ${who} does something by itself, in a drawing of its own`,
      `seen in its act ${b.acted} times in ${b.secs.toFixed(0)} s, its act drawing shown ${b.drawn} of them${b.back ? '' : ', did NOT come back'}`);
  }

  // 6c. every word on a panel is on its panel. A panel is a board, an ad or a poster (.face). A word that hangs out of
  //     it, or that a clipping panel has cut away, is a fault: on 21 Dec a class name used twice pushed the three ads'
  //     text out of sight, and nothing else noticed. Rects are compared with each other, so no scrolling is needed.
  const stray = JSON.parse(await run(`(()=>{const bad=[];let panels=0,words=0;
    const off=[...document.querySelectorAll('.off')]; off.forEach(e=>e.classList.remove('off'));   // far parts of the line are switched off: on for the measuring, in this one step
    for(const face of document.querySelectorAll('.face')){
      const f=face.getBoundingClientRect(); if(f.width<2||f.height<2) continue; panels++;
      for(const el of face.querySelectorAll('*')){
        if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())) continue;
        if(el.closest('.unseen,[aria-hidden="true"]')) continue;
        const r=el.getBoundingClientRect(); if(r.width*r.height===0) continue; words++;
        const w=Math.max(0,Math.min(r.right,f.right)-Math.max(r.left,f.left)),h=Math.max(0,Math.min(r.bottom,f.bottom)-Math.max(r.top,f.top));
        if(w*h<0.98*r.width*r.height) bad.push((face.closest('[id]')||{}).id+': "'+el.textContent.trim().slice(0,28)+'" '+Math.round(100*w*h/(r.width*r.height))+'% on it');
      }}
    off.forEach(e=>e.classList.add('off'));
    return JSON.stringify({panels,words,bad});})()`));
  say(stray.panels > 10 && stray.bad.length === 0, `${stray.words} pieces of text on ${stray.panels} panels, all of them on their panel`, stray.bad.slice(0, 6).join(' | '));

  // 7. links: every one goes somewhere outside or to a place in the page
  const links = JSON.parse(await run(`JSON.stringify([...new Set([...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')))])`));
  const odd = links.filter(h => !/^https:\/\//.test(h) && !(h.startsWith('#') && h.length > 1));
  say(odd.length === 0, `${links.length} different links, all https or a place in the page`, odd.join(' '));
  console.log('LINKS ' + links.filter(h => h.startsWith('https://')).join(' '));

  // 8. a small window gets the note, not a broken ride
  await send('Emulation.setDeviceMetricsOverride', { width: 420, height: 860, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await sleep(2500);
  const small = JSON.parse(await run(`JSON.stringify({note:getComputedStyle(document.querySelector('.small')).display,ride:Math.round(document.getElementById('ride').getBoundingClientRect().height),text:document.querySelector('.small').innerText.trim().slice(0,44)})`));
  say(small.note !== 'none' && small.ride === 0, 'a phone-sized window shows the note and folds the ride away', `note ${small.note}, ride ${small.ride} px high: "${small.text}"`);

  say(errors.length === 0, 'no script errors on the page', errors.slice(0, 4).join(' | '));
  say(missing.length === 0, 'no missing files', [...new Set(missing)].slice(0, 6).join(' '));
} catch (e) { console.error('failed:', e.message || e); failed++; }
finally { chrome.kill(); server.close(); }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exitCode = failed ? 1 : 0;
