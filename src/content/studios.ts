/* Who the page is written to. The address says it: /paxie/ is Paxie Games, /dream/ is Dream Games
   (pages/[studio].astro builds one page for every entry in studios.json). The page at / is written to nobody
   (Tan, 30 Dec: the base address shows nothing in the studio's places): no logo in the greeting, no studio in the fine
   print, no requirements board and no stickers. Only this changes with the studio: the greeting and its logo on the
   street, the fine print, the requirements board, its stickers along the ride, and what the page says about itself to
   programs. The ride is the same for everyone. To add a studio, add an entry to studios.json and its logo file;
   tools/studios.mjs checks every page against that file.

   An entry: slug (the address), name and role (as they write them), site (their main site) and post (their job post),
   both kept for the record, logo (their own file; ground: the colour they show it on, when it is not made for paper;
   em: its height on the post-it, in letters), first (the studio this work was first made for), and asked: the job
   post's lines in its own words and its own order. more: the rest of a long line, set smaller. at: the places on the
   ride where the line is shown as proven; it gets its tick at the first, a later place shows it again. A place shows
   one line at most: two stickers would sit on each other. githubNote: the CV this studio got had no GitHub link, so
   the street carries a second post-it that says sorry and gives it (Tan, 30 Dec: Agave and Paxie). */
import data from './studios.json';

/* The places where a line can be shown as proven, in the order the ride reaches them:
   the game's station, the team project, the lab, the summers of teaching. */
export const proofs = ['game', 'team', 'lab', 'people'] as const;
export type Proof = typeof proofs[number];
export interface Asked { line: string; more?: string; at: Proof[] }
export interface Studio {
  slug: string; name: string; role: string; site?: string; post?: string; first?: boolean; githubNote?: boolean;
  logo?: { src: string; w: number; h: number; ground?: string; em?: number };
  asked: Asked[];
}
export const studios = data as Studio[];

/* The page at /: written to nobody. Every place that names a studio checks for a name first. */
export const nobody: Studio = { slug: '', name: '', role: '', asked: [] };

for (const s of studios) {
  if (!/^[a-z0-9-]+$/.test(s.slug) || !s.name || !s.logo) throw new Error(`studios.json: every studio needs its own address, its name and its logo (${s.name || s.slug || 'an entry'})`);
  if (studios.filter(o => o.slug === s.slug).length > 1) throw new Error(`studios.json: two studios at /${s.slug}/`);
  for (const a of s.asked) {
    if (!a.at.length || a.at.some(p => !proofs.includes(p))) throw new Error(`studios.json: "${a.line}" (${s.name}) is shown at no place of the ride, or at one that does not exist`);
  }
  for (const p of proofs) if (s.asked.filter(a => a.at.includes(p)).length > 1) throw new Error(`studios.json: ${s.name} has two lines shown at "${p}"; a place shows one`);
  // what the board holds (boards/Asked.astro): three rows, a short line in two lines of half a row, a long one in one
  // line of a whole row with its rest under it. Measured on the board at 1280 x 860, 30 Dec.
  const { rows } = boardOf(s);
  if (rows > 3) throw new Error(`studios.json: ${s.name}'s lines need ${rows} rows on the board; it holds three`);
  for (const a of s.asked) {
    if (!a.more && a.line.length > 58) throw new Error(`studios.json: "${a.line}" (${s.name}) is too long for half a row; give it a "more"`);
    if (a.more && (a.line.length > 62 || a.more.length > 80)) throw new Error(`studios.json: "${a.line}" (${s.name}) is too long for one row`);
  }
}

/* The studio of the page being built, from the page's address (Astro.params): nobody at /. */
export function studioAt(params: Record<string, string | undefined>): Studio {
  if (!params.studio) return nobody;
  const s = studios.find(s => s.slug === params.studio);
  if (!s) throw new Error(`studios.json has no studio at /${params.studio}/`);
  return s;
}

/* How a studio's lines sit on the requirements board: a line with a rest takes a whole row, two short ones share a
   row (the grid packs them densely). tight: a short line longer than two lines of the board's type can take, so all
   short lines on that board are set smaller. */
export function boardOf(s: Studio) {
  const wide = s.asked.filter(a => a.more).length, short = s.asked.length - wide;
  return { rows: wide + Math.ceil(short / 2), tight: s.asked.some(a => !a.more && a.line.length > 46) };
}

/* The second post-it, for a studio whose CV had no GitHub link (Tan's words, 30 Dec). Street.astro and Plain.astro. */
export const GITHUB = 'https://github.com/burakTanBilgi';
export const sorry = 'I am sorry, I forgot to put my GitHub link on my resume. I will just add it here:';

/* A line with its smaller rest, as one sentence. */
export const whole = (a: Asked) => a.more ? `${a.line} ${a.more}` : a.line;

/* What the stickers at one place say: the lines shown there, how many of the post's lines are shown by then, and
   for each line whether it was already shown earlier on the ride. */
export function shownAt(s: Studio, place: Proof) {
  const here = proofs.indexOf(place);
  return {
    lines: s.asked.filter(a => a.at.includes(place)).map(a => ({ ...a, again: a.at[0] !== place })),
    count: s.asked.filter(a => proofs.indexOf(a.at[0]) <= here).length,
    of: s.asked.length,
  };
}
