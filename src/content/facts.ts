/* The numbers and lists the page shows, in one place, each with where it comes from.
   Recount before sending: `git rev-list --count HEAD` and `git tag | wc -l` in the game's repository. */
export const facts = {
  commits: 874,          // on the game's working branch since its first commit, 17 Nov 2026 (counted 21 Dec, 14:40)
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

/* The lab's numbers. From the game's play data (build/lab/lab.db in the game's repository), pulled 21 Dec 2026, 03:00 UTC.
   Test doctors are left out. Small numbers: the page says so where it shows them. */
export const lab = {
  pulled: '21 December 2026',
  players: 8,            // doctors who joined (without test doctors)
  events: 2404,          // play events written down
  patients: 259,         // patients started
  funnel: [              // how many of the 8 got how far (the lab's funnel view)
    { n: 8, what: 'joined' },
    { n: 7, what: 'started the first patient' },
    { n: 4, what: 'reached the fourth patient' },
    { n: 3, what: 'came back for a second shift' },
  ],
  warnings: { shown: 75, followed: 69 },     // the rat's warnings
  codes: { made: 46, used: 13 },             // invite codes
};

/* What the game writes down, in plain words (not the database's names). */
export const tracked = [
  'The game was opened', 'What they chose to play', 'A patient was started', "The rat's lesson was shown, and finished",
  'The rat warned, and whether the warning was followed', '"Done" was pressed too early', 'A mistake was made',
  'How a patient ended: result, time, mistakes', 'A patient was abandoned', 'An emergency-room shift ended',
  'A setting or the language was changed', "A letter was written: its length, not its text", 'The answer to an optional question',
  'A cap was found or earned', 'The shop was entered', 'Something was bought, or the caps were not enough',
  'How many seconds the web game took to open',
];

/* The courses stencilled on the tunnel wall. Links go to Bilkent's catalogue. */
const cat = (n: number) => `https://catalog.bilkent.edu.tr/course/c62${n}.html`;
export const courses = {
  data: [
    { code: 'CTIS 365', name: 'Applied Data Analysis', href: cat(365), why: 'asking a question of data' },
    { code: 'CTIS 259', name: 'Database Management Systems and Applications', href: cat(259), why: 'SQL: the lab reads its data with it' },
    { code: 'CTIS 471', name: 'Introduction to Applied Machine Learning', href: cat(471), why: 'models made from data' },
    { code: 'CTIS 264', name: 'Computer Algorithms', href: cat(264), why: 'what a solution costs' },
  ],
  build: [
    { code: 'CTIS 151', name: 'Introduction to Programming', href: cat(151), why: 'where I started' },
    { code: 'CTIS 221', name: 'Object Oriented Programming', href: cat(221), why: 'objects, classes' },
    { code: 'CTIS 417', name: 'Software Design Patterns', href: cat(417), why: "the backbone of the game's code" },
    { code: 'CTIS 359', name: 'Principles of Software Engineering', href: cat(359), why: 'a small project, as a team' },
    { code: 'CTIS 411', name: 'Senior Project I and II', href: cat(411), why: 'CustomERP, a team of five' },
  ],
};

/* The lines of Dream Games' job post (Product Specialist, requirements) that this page answers, in the order the ride
   reaches their proof. The words are theirs. A sticker at each proof shows its line and how many are shown so far. */
export const asked = [
  'Passion for games and game development',
  'Appreciation and understanding of teamwork',
  'Strong analytical skills to make data-driven decisions',
  'Excellent communication skills',
];
