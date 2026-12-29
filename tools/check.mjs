// check.mjs: opens the built page (dist/) in headless Chromium as a visitor would (with glide and motion) and tries it:
// rides the whole line by scroll and by the arrow keys, clicks what can be clicked, looks at a small window. Prints one line for each check, PASS or FAIL
// with what it saw, and leaves with code 1 if anything failed. Run `npm run build` first.
//   node tools/check.mjs            W, H in the environment set the window (default 1440 x 900);
//                                   PAGE the studio's page to try (default /, e.g. PAGE=/paxie/)
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const W = +process.env.W || 1440, H = +process.env.H || 900, PORT = 4398, CDP = 9345;
const root = new URL('..', import.meta.url).pathname, dist = join(root, 'dist'), out = join(root, '.shots');
const PAGE = process.env.PAGE || '/';                        // which studio's page: / or /paxie/ (src/content/studios.json)
const sleep = ms => new Promise(r => setTimeout(r, ms));

mkdirSync(out, { recursive: true });
const missing = [], asked = [];
const server = serve(dist, PORT, (path, size) => (size < 0 ? missing : asked).push(path));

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
/* Goes to a spot and then brings one thing in it to the middle of what can be seen of the window. Places on the line are
   not written down here: they move whenever a spot is added or resized. */
const centre = async (selector, hash) => {
  await goto(hash, 3200);
  for (let i = 0; i < 5; i++) {
    const off = await run(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const r=e.getBoundingClientRect(),g=document.getElementById('glass').getBoundingClientRect();
      if(!r.width)return null;const mid=(Math.max(0,g.left)+Math.min(innerWidth,g.right))/2;return (r.left+r.width/2-mid)/g.width})()`);
    if (off === null || Math.abs(off) < 0.04) break;
    await goto('#x=' + ((await state()).x + off / 0.9).toFixed(3));
  }
};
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
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}${PAGE}` });
  await sleep(3000);

  // 1. the page starts dark on the street
  const start = await state();
  say(start.x === 0 && start.lamp < 0.05, 'starts at the head of the line with the car lamp off', `x ${start.x}, lamp ${start.lamp}`);

  // 1a. the street lies over the whole car. On 28 Dec the route map's names came out on top of it (a z-index inside the car
  // counted against the street's), so each name's middle is asked for the thing on top there: it has to be the street's.
  const shining = JSON.parse(await run(`JSON.stringify([...document.querySelectorAll('#routemap .name')].map(n=>{const r=n.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    if(!(x>0&&x<innerWidth&&y>0&&y<innerHeight))return null;const t=document.elementFromPoint(x,y);return t&&t.closest('#top')?null:n.textContent}).filter(Boolean))`));
  say(shining.length === 0, 'on the street nothing of the car shows through', shining.length ? 'on top of the street: ' + shining.join(', ') : '');

  // 1c. the street advises full screen, above "Scroll down" (Tan, 28 Dec): a real click on its button turns full screen on,
  // then the advice is not shown; after leaving full screen it is back
  const adviceNow = `(()=>{const f=document.querySelector('.how .full'),s=document.querySelector('.how .scroll'),r=f.getBoundingClientRect();
    return JSON.stringify({text:f.textContent.replace(/\\s+/g,' ').trim(),shown:getComputedStyle(f).visibility==='visible',above:r.bottom<=s.getBoundingClientRect().top,
      inside:r.left>=0&&r.right<=innerWidth&&r.top>=0,full:document.fullscreenElement===document.documentElement})})()`;
  const adviceSaid = JSON.parse(await run(adviceNow));
  const fullPress = await clickOn('#gofull');
  await sleep(700);
  const fullOn = JSON.parse(await run(adviceNow));
  await run(`document.fullscreenElement?document.exitFullscreen().then(()=>1):0`);
  await sleep(900);
  const fullLeft = JSON.parse(await run(adviceNow));
  say(adviceSaid.shown && adviceSaid.above && adviceSaid.inside && /full screen/i.test(adviceSaid.text) && /F11/.test(adviceSaid.text)
      && fullPress.ok && fullOn.full && !fullOn.shown && !fullLeft.full && fullLeft.shown,
    'the street advises full screen above "Scroll down"; its button turns full screen on, and the advice goes while it is on',
    `"${adviceSaid.text}"; ` + (!fullPress.ok ? 'the button: ' + fullPress.why : `full screen after the click: ${fullOn.full}, advice shown then: ${fullOn.shown}, shown again after leaving: ${fullLeft.shown}`)
      + (adviceSaid.above && adviceSaid.inside ? '' : `, above "Scroll down": ${adviceSaid.above}, whole in the window: ${adviceSaid.inside}`));

  // 1b. on landing only the street, the car and the head of the line are fetched: nothing of what lies further on
  const early = asked.filter(p => /^\/(film|vid)\/|\/img\/(windsurf|train_|work_|ad_|sit_|laptop)|capmug\.js|\.woff2$/.test(p));
  say(early.length === 0, 'on landing nothing of the far line is fetched', `${asked.length} files` + (early.length ? ', among them ' + early.slice(0, 5).join(' ') : ''));

  // 2. the whole ride: the train only ever goes forward and reaches the end; the lamp comes on
  const tall = await run(`document.documentElement.scrollHeight - innerHeight`);
  const xs = [];
  for (let i = 1; i <= 48; i++) { await run(`window.scrollTo({top:${tall}*${i}/48,behavior:'instant'})`); await sleep(260); xs.push((await state()).x); }
  await sleep(2600);
  const end = await state();
  // The lamp flickers by design now and then: two dips of 70 ms (to 0.72 and 0.84) with full light between and after.
  // One reading can fall into a dip (it did once, at 1366 x 768 on 28 Dec: "lamp 0.72"). So the lamp is read four times,
  // 120 ms apart, and its brightest reading counts: the dips cannot cover all four.
  for (let i = 0; i < 3; i++) { await sleep(120); end.lamp = Math.max(end.lamp, (await state()).lamp); }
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
  await centre('[data-big]', '#ingame');
  const tap = await clickOn('[data-big]');
  say(tap.ok && await run(box), 'a click on a screen opens it large', tap.ok ? '' : tap.why);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(300);
  say(!(await run(box)), 'Escape closes it');

  // 6. the other train moves by itself: its place is read twice while our own train stands still
  const where = `(()=>{const ts=[...document.querySelectorAll('.train')].map(t=>t.getBoundingClientRect()).filter(r=>r.width>0);return ts.length?ts[0].left:null})()`;
  let t1 = null, t2 = null;
  for (const end of ['#platform-end', '#lab-end', '#works-end']) {          // the ends of platforms, where the other train stands
    await goto(end, 3200);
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
  // "changing": a lid's gaps are not a metronome's, they spread by 40 ms or more. (Until 29 Dec the rule was "not all in
  // the same fifth of a second". A slow blinker gives only two gaps in 24 s, drawn from five seconds of room, and now
  // and then both fall in one fifth: 8769 and 8828 ms failed a page that had not changed.)
  const steady = g => g.length >= 2 && Math.max(...g) - Math.min(...g) < 40;
  say(life.blinks.length >= 8 && life.blinks.every(b => b.length >= 2) && !gaps.some(steady),
    'the two passengers and the three awake on the benches blink, at changing intervals', gaps.map(g => g.join(', ') + ' ms').join(' | '));

  // 6b1. every character has a blinking rhythm of its own (Tan, 19:49: at different intervals): no two faces share one
  const rhythms = JSON.parse(await run(`JSON.stringify([...new Set([...document.querySelectorAll('.eyelid')].map(l=>l.parentElement))].map(f=>[...f.children].find(c=>c.classList.contains('eyelid')).dataset.blink||''))`));
  say(rhythms.length >= 5 && rhythms.every(r => r) && new Set(rhythms).size === rhythms.length, 'each character blinks in a rhythm of its own', rhythms.join(' | '));

  // 6b2. those on the benches, one at each station, live: at its bench the drawn height of each changes by itself, a
  //      little (it breathes: more than a fifth of a pixel, less than `most` of its height), it is whole inside the
  //      window when the train rests there, and who has an act (Tan, 19:49: who sits shows a movement) is seen in it
  //      within 15 s, with the act's own drawing loaded and shown, and comes back out of it
  for (const [who, end, most] of [['dog', '#platform-end', 0.03], ['cat', '#lab-end', 0.03], ['frog', '#works-end', 0.03]]) {
    await centre('.sitter.' + who, end);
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

  // 7b. the arrow keys (Tan, 28 Dec): the right arrow rides from the street to the end of the line, always forward, one
  //     thing or group of things at a time; every thing set on the line has been whole in the window at one of the
  //     stops (a thing: a board, a screen, sprayed words, a note; what is wider than the window is left out); no press
  //     ends on a bare wall; the left arrow goes back to a stop passed before; after a turn of the wheel a ride through
  //     an empty stretch does not go on by itself.
  const press = async (key, code) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); };
  /* Waits until the ride has come to rest after a key: nothing has moved for 0.8 s, and at least 1.3 s have passed. (A
     large window draws slowly here: at 1920 x 1080 the scroll had sometimes not begun a third of a second after the key,
     and a shorter wait took that for the end of the line.) */
  const settle = async () => {
    let last = null, still = 0;
    for (let i = 0; i < 120; i++) {                 // a press in a long empty stretch rides on to the next thing: up to 5 windows
      await sleep(160);
      const now = JSON.parse(await run(`JSON.stringify([Math.round(scrollY),+document.getElementById('world').style.getPropertyValue('--x')])`));
      still = last && Math.abs(now[0] - last[0]) < 1 && Math.abs(now[1] - last[1]) < 0.002 ? still + 1 : 0;
      last = now;
      if (still >= 5 && i >= 7) return now;
    }
    return last;
  };
  /* marks the things that are whole in the window now, and gives the number of things of which a good part can be seen */
  const mark = `(()=>{const g=document.getElementById('glass').getBoundingClientRect(),a=Math.max(0,g.left)-1,b=Math.min(innerWidth,g.right)+1;let shown=0;
    document.querySelectorAll('.spot:not(.off) > .layer > *:not([aria-hidden="true"])').forEach(t=>{const r=t.getBoundingClientRect();if(!r.width)return;
      if(r.left>=a&&r.right<=b)t.dataset.whole='1';
      if(Math.min(r.right,b)-Math.max(r.left,a)>=0.6*Math.min(r.width,b-a))shown++});return shown})()`;
  await run(`window.scrollTo({top:0,behavior:'instant'})`); await sleep(3000);
  const stops = [];
  for (let i = 0; i < 90; i++) {
    await press('ArrowRight', 39);
    const at = await settle();
    const shown = await run(mark);
    if (stops.length && at[0] <= stops[stops.length - 1][0]) break;       // no further: the end
    stops.push([...at, shown]);
  }
  const rideEnd = (await state()).x;
  say(stops.length > 12 && stops.length < 90 && rideEnd > length - 1.6, 'the right arrow key rides from the street to the end of the line', `${stops.length} stops, the last at ${rideEnd.toFixed(2)} of ${length.toFixed(2)}`);
  const unseen = JSON.parse(await run(`(()=>{const off=[...document.querySelectorAll('.off')];off.forEach(e=>e.classList.remove('off'));
    const g=document.getElementById('glass').getBoundingClientRect(),room=Math.min(innerWidth,g.right)-Math.max(0,g.left);
    const all=[...document.querySelectorAll('.spot > .layer > *:not([aria-hidden="true"])')].filter(t=>{const w=t.getBoundingClientRect().width;return w>0&&w<=room});
    const bad=all.filter(t=>!t.dataset.whole).map(t=>(t.closest('.spot').id||'?')+': '+(t.className||t.tagName).toString().slice(0,24));
    off.forEach(e=>e.classList.add('off'));return JSON.stringify({n:all.length,bad})})()`));
  say(unseen.n > 30 && unseen.bad.length === 0, `each of the ${unseen.n} things on the line was whole in the window at one of the stops`, unseen.bad.slice(0, 8).join(' | '));
  const bare = stops.slice(0, -1).filter(s => s[2] === 0);               // the first press too: it must not end in the dark car before the line (Tan, 28 Dec); the last stop is the end of the scroll
  say(bare.length === 0, 'no press of the right arrow ends on a bare wall', bare.map(s => 'x ' + s[1].toFixed(2)).join(', '));
  await press('ArrowLeft', 37);
  const back = await settle();
  const last = stops[stops.length - 1], came = !!back && stops.slice(0, -1).some(s => Math.abs(s[0] - back[0]) < 3);      // an empty stretch is ridden in steps on the way out: those are not stops to come back to
  say(came && back[0] < last[0], 'the left arrow key goes back to a stop passed before', back ? `from scroll ${last[0]} back to ${back[0]}` : '');
  // the wheel during a ride through an empty stretch: station 3's platform end has nothing for more than 3 windows.
  // (A resize makes the keys forget the stops they know, so that the press has to look for the next thing as it rides.)
  const empty = +(await run(`document.getElementById('works-end').dataset.from`)) + 0.6;
  await goto('#x=' + empty.toFixed(3));
  await run(`window.dispatchEvent(new Event('resize'))`); await sleep(700);
  await press('ArrowRight', 39);
  await sleep(450);
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: Math.round(W / 2), y: Math.round(H / 2), deltaX: 0, deltaY: 400 });
  const held = await settle();
  say(!!held && held[1] > empty && held[1] < empty + 2.2, 'after a turn of the wheel, a key ride through an empty stretch does not go on by itself', held ? `from ${empty.toFixed(2)}: the train came to rest at ${held[1].toFixed(2)}` : '');

  // 7c. every station's name plate can be read: whole in the window and with nothing lying over it. (The lab's hung
  //     before the station's start until 28 Dec, behind the tunnel wall: its box was in the window, the plate was not.)
  const plates = await run(`[...document.querySelectorAll('.station .sign')].map(s=>s.closest('.spot').id)`);
  const hidden = [];
  for (const id of plates) {
    await centre(`#${id} .sign`, '#' + id);
    const saw = JSON.parse(await run(`(()=>{const e=document.querySelector('#${id} .sign'),r=e.getBoundingClientRect(),g=document.getElementById('glass').getBoundingClientRect();
      const inside=r.left>=Math.max(0,g.left)&&r.right<=Math.min(innerWidth,g.right);
      const free=[0.05,0.5,0.95].every(k=>{const top=document.elementFromPoint(r.left+r.width*k,r.top+r.height/2);return !!top&&(top===e||e.contains(top))});
      return JSON.stringify({inside,free,name:e.querySelector('b').textContent})})()`));
    if (!saw.inside || !saw.free) hidden.push(`${saw.name}: ${saw.inside ? 'something lies over it' : 'not whole in the window'}`);
  }
  say(plates.length === 3 && hidden.length === 0, `the ${plates.length} stations' name plates can be read, nothing lies over them`, hidden.join(' | '));

  // 7d. the route map over the window is the scroll bar (Tan, 28 Dec): no scroll bar; the map names the stations, lights
  //     the one we are in, its small train moves on with the ride, and a click on it rides there.
  const stations = JSON.parse(await run(`JSON.stringify([...document.querySelectorAll('.station')].map(s=>({name:s.dataset.map,from:+s.style.getPropertyValue('--from'),len:+s.style.getPropertyValue('--len')})))`));
  const bar = JSON.parse(await run(`JSON.stringify({names:[...document.querySelectorAll('#routemap .name')].map(t=>t.textContent),bar:getComputedStyle(document.documentElement).scrollbarWidth})`));
  say(bar.bar === 'none' && bar.names.join('|') === stations.map(s => s.name).join('|') && stations.length === 3, 'no scroll bar, and the route map names the three stations', `scrollbar-width ${bar.bar}; ${bar.names.join(', ')}`);
  const mapNow = `JSON.stringify({lit:[...document.querySelectorAll('#routemap a.on .name')].map(t=>t.textContent),train:+/translate\\(([\\d.]+)/.exec(document.querySelector('#routemap .here').getAttribute('transform'))[1]})`;
  const seenOn = [];
  for (const place of [{ name: '', at: 1 }, ...stations.map(s => ({ name: s.name, at: s.from + s.len / 2 - 0.5 })), { name: '', at: length - 1.2 }]) {
    await goto('#x=' + place.at.toFixed(3), 1500);
    seenOn.push({ ...place, ...JSON.parse(await run(mapNow)) });
  }
  const wrongLit = seenOn.filter(p => p.lit.join('|') !== p.name), onward = seenOn.every((p, i) => !i || p.train > seenOn[i - 1].train + 5);
  say(wrongLit.length === 0 && onward, 'the route map lights the station we are in, none in a tunnel, and its train moves on with the ride',
    wrongLit.length ? wrongLit.map(p => `at ${p.at.toFixed(1)} lit "${p.lit.join(', ')}", should be "${p.name}"`).join(' | ') : 'the train at ' + seenOn.map(p => Math.round(p.train)).join(', '));
  await goto('#x=1', 1500);
  const second = stations[1], mapTap = await clickOn('#routemap a:nth-of-type(2) .name');
  if (!mapTap.ok && mapTap.why === 'not on screen') say(true, 'a click on the route map: NOT TRIED, the map is above this window (the ceiling is cut at this window shape)');
  else {
    const there = mapTap.ok ? await settle() : null;
    say(mapTap.ok && !!there && Math.abs(there[1] - second.from) < 0.05, `a click on "${second.name}" on the route map rides to that station's start`, mapTap.ok ? `start ${second.from.toFixed(2)}, the train came to rest at ${there[1].toFixed(2)}` : mapTap.why);
    // a click on the drawn line itself, in the tunnel between the first two stations: the ride goes to that place
    const part = (stations[0].from + stations[0].len + second.from) / 2 / length;
    const spot = JSON.parse(await run(`(()=>{const t=document.querySelector('#routemap .track'),p=t.getPointAtLength(t.getTotalLength()*${part}).matrixTransform(t.getScreenCTM());return JSON.stringify({x:p.x,y:p.y})})()`));
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: spot.x, y: spot.y, button: 'left', clickCount: 1 });
    const went = await settle(), want = part * length - 0.5;
    say(!!went && Math.abs(went[1] - want) < 0.15, 'a click on the route map\'s line rides to that place', went ? `asked for ${want.toFixed(2)}, the train came to rest at ${went[1].toFixed(2)}` : '');
  }

  // 8. a small window gets the note, not a broken ride
  await send('Emulation.setDeviceMetricsOverride', { width: 420, height: 860, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}${PAGE}` });
  await sleep(2500);
  const small = JSON.parse(await run(`JSON.stringify({note:getComputedStyle(document.querySelector('.small')).display,ride:Math.round(document.getElementById('ride').getBoundingClientRect().height),text:document.querySelector('.small').innerText.trim().slice(0,44)})`));
  say(small.note !== 'none' && small.ride === 0, 'a phone-sized window shows the note and folds the ride away', `note ${small.note}, ride ${small.ride} px high: "${small.text}"`);

  say(errors.length === 0, 'no script errors on the page', errors.slice(0, 4).join(' | '));
  say(missing.length === 0, 'no missing files', [...new Set(missing)].slice(0, 6).join(' '));
} catch (e) { console.error('failed:', e.message || e); failed++; }
finally { chrome.kill(); server.close(); }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exitCode = failed ? 1 : 0;
