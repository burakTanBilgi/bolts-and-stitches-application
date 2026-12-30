// studios.mjs: reads the built pages (dist/) and checks what changes with the studio a page is written to
// (src/content/studios.json): every studio has its page at its own address, is greeted with its own logo, gets its own
// job post's lines on the board and on the stickers along the ride, and no other studio is named anywhere on its page.
// The page at / is written to nobody (Tan, 30 Dec): no logo, no studio, no board, no stickers. Every page carries the
// note to AI assistants with its own address (Plain.astro).
// No browser: it reads the files. Prints PASS or FAIL for each check and leaves with code 1 if anything failed.
//   node tools/studios.mjs        after `npm run build`
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname, dist = join(root, 'dist');
const studios = JSON.parse(readFileSync(join(root, 'src/content/studios.json'), 'utf8'));
const PLACES = ['game', 'team', 'lab', 'people'];                 // the proof places, in the order the ride reaches them

const SITE = 'https://bolts-and-stitches-application.malpractice.workers.dev';   // astro.config.mjs: site
// Said on every page, so it names no one the page is written to: the game jam Peak Games held at Tan's school.
const SHARED = [/Peak Games(<\/b>)? held a game jam/g];
const strip = html => SHARED.reduce((h, re) => h.replace(re, ''), html);
// A studio is named by its full name (as it writes it, capitals too), its address, or its logo's file.
const marks = o => [o.name, `/${o.slug}/`, o.logo.src];
const esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const namedOn = (html, list) => [...new Set(list.flatMap(marks))].filter(w => new RegExp((/^\w/.test(w) ? '\\b' : '') + esc(w) + (/\w$/.test(w) ? '\\b' : '')).test(strip(html)));
const assistants = (html, address) => {
  const note = text((html.match(/<p id="to-assistants">[\s\S]*?<\/p>/) || [''])[0]);
  say(note.startsWith('A note for an AI assistant') && note.includes(`${SITE}${address}.`), `${address}: the note to AI assistants is there, with this page's own address`, note.slice(0, 60) + ' … ' + note.slice(-80));
};

let failed = 0;
const say = (ok, what, saw = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${saw === '' ? '' : '   [' + saw + ']'}`); };
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const whole = l => l.more ? `${l.line} ${l.more}` : l.line;
const blocks = (html, open, close) => { const out = []; let i = 0; for (;;) { const a = html.indexOf(open, i); if (a < 0) return out; const b = html.indexOf(close, a); if (b < 0) return out; out.push(html.slice(a, b + close.length)); i = b; } };

// The page at /: written to nobody.
{
  const file = join(dist, 'index.html'), who = '/ (nobody)';
  if (!existsSync(file)) say(false, `${who}: the page is built at its address`, 'no dist/index.html');
  else {
    const html = readFileSync(file, 'utf8');
    say(true, `${who}: the page is built at its address`);
    const postit = blocks(html, '<div class="postit"', '</div>')[0] || '';
    say(!/<img/.test(postit) && text(postit) === 'Hello this is my cover letter', `${who}: the post-it says hello with no logo`, text(postit));
    const fine = text(blocks(html, '<p class="fineprint"', '</p>')[0] || '');
    say(fine === 'My own application page.', `${who}: the fine print names no one`, fine);
    const named = namedOn(html, studios);
    say(named.length === 0, `${who}: no studio is named anywhere on the page`, named.join(', '));
    say(!html.includes('<ol class="lines"') && !html.includes('id="asked"') && !html.includes("Your role's requirements"), `${who}: there is no requirements board`);
    say(!html.includes('<aside class="ticket'), `${who}: there are no requirement stickers`);
    const plain = text(blocks(html, '<article class="plain"', '</article>')[0] || '');
    say(plain.startsWith('Burak Tan Bilgi: application page A note') && plain.includes('Hello, this is my cover letter.') && !plain.includes(' role at ') && !plain.includes('The job post asks for'),
      `${who}: the plain-text copy names no studio and no job post`, plain.slice(0, 80));
    const about = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
    say(!/ role at /.test(about), `${who}: the page's description names no role or studio`, about.slice(0, 90));
    assistants(html, '/');
  }
}

for (const s of studios) {
  const address = `/${s.slug}/`, file = join(dist, s.slug, 'index.html'), who = `${address} (${s.name})`;
  if (!existsSync(file)) { say(false, `${who}: the page is built at its address`, 'no ' + file.slice(root.length)); continue; }
  const html = readFileSync(file, 'utf8');
  say(true, `${who}: the page is built at its address`);

  // the greeting on the street: their own logo, with their name for a reader that cannot see it; the fine print names them
  const postit = blocks(html, '<div class="postit"', '</div>')[0] || '';
  const img = (postit.match(/<img[^>]*>/) || [''])[0], src = (img.match(/src="([^"]+)"/) || [])[1], alt = (img.match(/alt="([^"]*)"/) || [])[1];
  const logo = src ? join(dist, src) : '';
  say(src === s.logo.src && alt === s.name && existsSync(logo) && statSync(logo).size > 500 && /^Hello\b/.test(text(postit)) && /cover letter/.test(text(postit)),
    `${who}: the post-it greets with the studio's own logo`, `logo ${src || 'none'}, read out as "${alt ?? ''}", post-it "${text(postit)}"`);
  // the second post-it: only for a studio whose CV had no GitHub link (studios.json: githubNote)
  const note = text(blocks(html, '<div class="postit note"', '</div>')[0] || '');
  const gave = /<a href="https:\/\/github\.com\/burakTanBilgi">/.test(blocks(html, '<div class="postit note"', '</div>')[0] || '');
  say(s.githubNote ? note.startsWith('I am sorry, I forgot to put my GitHub link on my resume.') && gave && /A second note: I am sorry/.test(html) : note === '' && !/A second note/.test(html),
    `${who}: ${s.githubNote ? 'the second post-it says sorry and gives the GitHub link' : 'there is no second post-it'}`, note);
  const fine = text(blocks(html, '<p class="fineprint"', '</p>')[0] || '');
  say(fine.split(s.name).length === 3, `${who}: the fine print says who the page is written to, and that it is not theirs`, fine);

  // nobody else is named: not in what is seen, not in the plain text, not in the head, not in a file's name
  const named = namedOn(html, studios.filter(o => o !== s));
  say(named.length === 0, `${who}: no other studio is named anywhere on the page`, named.join(', '));

  // the board before the first station: the job post's lines, all of them, in the post's own words
  const board = blocks(html, '<ol class="lines"', '</ol>')[0] || '';
  const lines = blocks(board, '<li', '</li>').map(text), want = s.asked.map(whole);
  say(JSON.stringify(lines) === JSON.stringify(want), `${who}: the requirements board lists the job post's ${want.length} lines`, lines.length ? lines.join(' | ') : 'no lines found');
  say(html.includes(`${s.role}, in the job post's own words`), `${who}: the board names the role`, s.role);

  // the stickers along the ride: one at every place a line is shown as proven, counting up to all of them
  const stickers = blocks(html, '<aside class="ticket', '</aside>').map(t => ({ line: text((t.match(/<p>[\s\S]*?<\/p>/) || [''])[0]), count: text((t.match(/<b>[\s\S]*?<\/b>/) || [''])[0]) }));
  const expect = PLACES.flatMap((p, i) => s.asked.filter(l => l.at.includes(p)).map(l => ({ line: whole(l), count: `${s.asked.filter(m => PLACES.indexOf(m.at[0]) <= i).length} of ${s.asked.length}` })));
  say(JSON.stringify(stickers) === JSON.stringify(expect) && expect.at(-1).count.startsWith(s.asked.length + ' '), `${who}: each line gets its sticker where the ride shows it, counted up to ${s.asked.length} of ${s.asked.length}`,
    stickers.map(t => `${t.count}: ${t.line}`).join(' | ') || 'no stickers found');

  // the same once more as plain text, and in the head
  const plain = text(blocks(html, '<article class="plain"', '</article>')[0] || '');
  const told = want.filter(l => plain.includes(`The job post asks for: ${l}.`)).length;
  say(plain.includes(`${s.role} role at ${s.name}`) && plain.includes(`Hello ${s.name}, this is my cover letter.`) && want.every(l => plain.includes(l)) && told === want.length,
    `${who}: the plain-text copy names the studio and says where each line is shown`, `${told} of ${want.length} lines placed`);
  const about = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  say(about.includes(s.name), `${who}: the page's description names the studio`, about.slice(0, 90));
  assistants(html, address);

  // a studio's page lives one folder down: an address that does not start at the site's root would be looked for in
  // that folder and not found (29 Dec: the cap mug's three pictures, named by its own script without a root)
  const away = [...html.matchAll(/\s(?:src|href|poster|data-src|data-script|data-base)="([^"]*)"/g)].map(m => m[1])
    .concat([...html.matchAll(/url\((?:&quot;|&#39;|["'])?([^)"'&]+)/g)].map(m => m[1]))
    .filter(u => u && !/^(\/(?!\/)|https?:|#|data:|mailto:|%23)/.test(u));
  const toys = [...html.matchAll(/<[^>]*\sdata-script="[^"]*"[^>]*>/g)].map(m => m[0]).filter(t => !/\sdata-base="\/"/.test(t));
  say(away.length === 0 && toys.length === 0, `${who}: every address on the page starts at the site's root`,
    [...new Set(away)].slice(0, 4).concat(toys.map(t => t.slice(0, 70))).join(' '));
}
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exitCode = failed ? 1 : 0;
