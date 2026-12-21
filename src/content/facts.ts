/* The numbers and lists the page shows, in one place, each with where it comes from.
   Recount before sending: `git rev-list --count HEAD` and `git tag | wc -l` in the game's repository. */
export const facts = {
  commits: 870,          // on the game's working branch since its first commit, 17 Nov 2026 (counted 21 Dec)
  tags: 92,              // tagged releases (counted 21 Dec)
  since: '17 November 2026',
};

/* The game's last releases. "live": on the public web game. "ready": built and pushed, waiting to be tried on a phone. */
export const releases = [
  { tag: 'v0.42.0', what: 'A new beginning: a new doctor sees how they came to the game', state: 'ready' },
  { tag: 'v0.41.0', what: 'Quick start: the web game opens much faster', state: 'ready' },
  { tag: 'v0.40.3', what: 'New privacy notice, a fix for test recordings', state: 'live' },
  { tag: 'v0.40.0', what: 'Heat and bolts: three new lessons, easier hands', state: 'live' },
  { tag: 'v0.39.0', what: 'A fresh start: new lessons, belt, shop, score boards', state: 'live' },
  { tag: 'v0.38.2', what: 'Tap the polaroid to see it large', state: 'live' },
];
