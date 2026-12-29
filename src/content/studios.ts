/* Who the page is written to. The address says it: / is the first studio in studios.json, /paxie/ is Paxie Games
   (pages/[studio].astro builds one page for every entry that has a slug). Only this changes with the studio: the
   greeting and its logo on the street, the fine print, the requirements board, its stickers along the ride, and what
   the page says about itself to programs. The ride is the same for everyone. To add a studio, add an entry to
   studios.json and its logo file; tools/studios.mjs checks every page against that file.

   An entry: slug (the address), name and role (as they write them), post (their job post, kept for the record),
   logo (their own file; ground: the colour they show it on, when it is not made for paper; em: its height on the
   post-it, in letters), first (the studio this work was first made for), and asked: the job post's requirement lines
   in its own words and its own order. more: the rest of a long line, set smaller. at: the places on the ride where the
   line is shown as proven; it gets its tick at the first, a later place shows it again. */
import data from './studios.json';

/* The places where a line can be shown as proven, in the order the ride reaches them:
   the game's station, the team project, the lab, the summers of teaching. */
export const proofs = ['game', 'team', 'lab', 'people'] as const;
export type Proof = typeof proofs[number];
export interface Asked { line: string; more?: string; at: Proof[] }
export interface Studio {
  slug: string; name: string; role: string; post?: string; first?: boolean;
  logo: { src: string; w: number; h: number; ground?: string; em?: number };
  asked: Asked[];
}
export const studios = data as Studio[];

for (const s of studios) for (const a of s.asked) {
  if (!a.at.length || a.at.some(p => !proofs.includes(p))) throw new Error(`studios.json: "${a.line}" (${s.name}) is shown at no place of the ride, or at one that does not exist`);
}

/* The studio of the page being built, from the page's address (Astro.params). */
export function studioAt(params: Record<string, string | undefined>): Studio {
  const s = studios.find(s => s.slug === (params.studio ?? ''));
  if (!s) throw new Error(`studios.json has no studio at /${params.studio}/`);
  return s;
}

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
