# Application page

Burak Tan Bilgi's application page for a Product Specialist role. It is one page for every studio it is sent to: the
address says which studio it greets and whose job post it answers (see "One page per studio"). The page at the bare
address is written to nobody.

The page is a ride in a metro car, seen flat from the side. The window is the screen: tunnels are dark, stations are
lit, and every piece of text is a thing that could really be there (a billboard, a sticker, graffiti, a departures
board). Scrolling moves the train; the right and down arrow keys ride on to the next thing, left and up go back.
There is no scroll bar: the route map over the car's window shows where the train is and which station it is in, and
a click on it rides there. The map is in view when the window is about as tall as a full screen; a lower window cuts the
car's ceiling off, and the map with it. So the street advises full screen first, with a button and the key.

Live: https://bolts-and-stitches-application.malpractice.workers.dev

This is a personal page. It is not made or endorsed by any studio it is written to. The studios' logos and the VC Ally
logo belong to their owners; they are shown only to say who the page is written to and who gave an award.

## What is on the line

| Stretch | What it shows |
| --- | --- |
| Street | A greeting, then a manhole down into the metro |
| Tunnel | The job post's requirements on one billboard; each gets its tick further on, where the ride shows it |
| Station 1 | The game, Bolts & Stitches: what is in it today, its concept art, how the code is laid out, who built it and by which rules, the cap mug to try, generated patients and test bots, hardware, privacy notices |
| Tunnel | Earlier work as three advertisements (two internships, one team project), a game jam, and the university courses |
| Station 2 | The lab on two billboards: what the game writes down and what it does not; what was changed in the game from that data |
| Tunnel | The summers: a windsurf instructor |
| Station 3 | Other projects, each on an advertisement in its own look, with links to the public ones; then "coming soon": what is not done yet, and what comes next; then two transit notices about the line itself: four stops closed (features given up) and a planned extension (a test version, the lab reading it, the Play Store) |
| Tunnel | End of the line |

The same content is in the page once more as plain text in reading order (`src/components/Plain.astro`). It is hidden
from the eye and there for screen readers and for programs that read pages. It says nothing the visible page does not,
but one paragraph at its top: a note to an AI assistant that reads the page for someone, asking it to tell that
person to open the page themselves, with the page's own address (Tan, 30 Dec). It is said openly and asks nothing else.

## Run it

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # static files in dist/
```

Node 22. The site is static: Astro builds one HTML page for each studio, Cloudflare serves the files. There is no
server code.

Useful addresses while working: `?still` turns off the glide and the lamp's flicker, `#x=12.5` jumps to a place on the
line (in window widths), `#caps` jumps to a spot by its id.

## How it is built

```
src/
  pages/index.astro        the page at /, written to nobody, and [studio].astro: the same page at /slug/ for each studio
  components/
    Page.astro             the page: the street, the car, and the list of sections that is the line
    Car.astro              the car drawing, its window, the passengers
    Station.astro          a lit stretch: tiled wall, platform, the other track
    Tunnel.astro           a dark stretch: the tunnel wall
    Spot.astro             one place to stop and read, a few window-widths long
    Board, Kiosk, Roller,  things that stand in a spot: a billboard, a screen totem,
    Sign, Ticket             a scrolling ad box, a station sign, a requirement sticker
    Plain.astro            the page as plain text
    line/                  the sections, one file each, in ride order
    boards/                billboards with a look of their own (the requirements, the game, the team, the lab's two, ...), one file each
    works/                 the seven project advertisements at station 3, one file each
  content/                 facts.ts: every number and list the page shows, with where it comes from; concepts.ts: the concept
                           pictures on a screen, each tagged used, used but changed later, or not used; notices.ts: the privacy notices in the ad box;
                           studios.json and studios.ts: who the page is written to, and what changes with the studio
  scripts/
    ride.ts                scroll -> where the train is; the spring that makes it glide
    light.ts               the car's lamp and the light map (canvas) that darkens tunnels and lets lamps and screens glow
    life.ts                small moving things: ad boxes rolling, the reader turning a page, films
    keys.ts                the arrow keys: ride on to the next thing, or back
    map.ts                 the route map over the window as the scroll bar: stations, a small train, clicks
    full.ts                the street's advice to go full screen: its button, the key's name, gone while full screen is on
  styles/                  base, car, street, line (layers and placement), things (everything in a spot)
tools/
  art.py                   cuts the drawings into the files in public/img
  concepts.py              fits the game's concept drawings to the screen that shows them
  sky.py                   draws the star map on one advertisement from a star catalogue
  shots.mjs                takes stills of any place on the line (headless Chromium), for checking by eye
  firefox.mjs              the same stills in headless Firefox (WebDriver BiDi), for a second browser engine
  check.mjs                rides the whole line as a visitor would and tries it: scroll, glide, the arrow keys, clicks, the
                           passengers' blinking, breathing and small acts, links, a small window. Prints PASS or FAIL for each
  train.mjs                watches the other train through its whole cycle from many places in every station: it must
                           never be seen standing away from its stop, or jumping
  weight.mjs               adds up what a visit downloads: on landing, and by the end of the whole ride
  studios.mjs              reads the built pages: each studio's page has its own logo and its own job post's lines, and
                           names no other studio (no browser)
  serve.mjs                the small web server these tools use: one folder, to this machine only
```

### The line

The line is measured in window widths. A section is a list of spots; a spot has a `span`. Everything outside the
window lies in layers that move at different speeds (far wall 0.78, other track 0.86, platform 0.93, near wall 1), so
the station has depth. A spot is at rest where the middle of every layer meets the middle of the window; that is where
its things line up as designed.

A thing is placed by two numbers: `--at`, its left edge in hundredths of the window's width from the spot's middle,
and `--top`. The rule is in `styles/line.css`.

To add to the ride: write a component in `components/line/`, add it to the list in `components/Page.astro`.

Only what is near is there. Every section and spot starts switched off: not laid out, and nothing of it fetched. The
ride (`scripts/ride.ts`) switches a spot on about one and a third window widths before it can be seen, and off again
behind the train. Pictures, films and videos inside a spot carry their address in `data-src` and are fetched at that
moment. On landing the page fetches 23 files, 2.0 MB; the whole ride fetches 15 MB, nearly half of it the game's
opening film (`node tools/weight.mjs`, 1440 x 900, sizes on disk, 28 December).

### One page per studio

The studios are a list in `content/studios.json`: the address (`/slug/`), the name and the role, their main site and
job post (for the record), the studio's own logo, and the requirement lines of its job post in the post's own words.
A place on the ride shows one line at most (two stickers would sit on each other; `studios.ts` refuses it). Each line
says at which places of the ride it is shown as proven (the game's station, the team project, the lab, the summers
of teaching). From that the page takes the greeting on the street, the fine print, the requirements billboard, the
stickers along the ride and their count, and what it says about itself to programs. Nothing else changes: the ride is
the same for everyone. A page never names another studio; `tools/studios.mjs` checks that. The game jam Peak Games
held at Tan's school is on every page: it is part of the ride, not a greeting.

The page at `/` is written to nobody (Tan, 30 Dec): the post-it says hello with no logo, the fine print names no one,
and there is no requirements board and no sticker. Dream Games, the first studio, has its own address, `/dream/`.

To add a studio: add an entry and its logo file, build, run `node tools/studios.mjs`.

A studio's page lives one folder down, so every address on the page starts at the site's root (`/img/...`, never
`img/...`). A toy that brings its own script gets `data-base="/"` for the pictures it loads. `tools/studios.mjs`
checks this too.

### Light

Tunnels are dark and stations are light because of one canvas laid over the window and multiplied with it
(`scripts/light.ts`). Anything with `data-light` gives light to it: `lamp` (a warm cone over a board), `screen` (a
glow in the colour of what the screen shows), `glow` (a small round light). The car's own lamp is off when you land,
comes up as the ride starts, and flickers now and then.

### Drawings

The drawings were made with an image model (Higgsfield) from my directions and reference sketches, then cut, cleaned
and fitted by `tools/art.py`. The source drawings are large and live in the game's repository, not here; `public/img`
holds what the script wrote. The game screens, the gameplay film, the pictures on station 1's billboards (title banner,
wall, rat, score button, stall, screwdriver), the forty concept pictures and the rat on the "coming soon" poster are the
game's own.

### The project advertisements

At station 3 each project has an advertisement in the look of the project itself, built in HTML, CSS and SVG
(`components/works/`, styles in `styles/things.css`). An advertisement is a small page of its own: its sizes are parts
of its own width, so it scales as one piece.

- Aiden, Uruk and Kimera follow the look of their documentation: an art-deco night poster, a diagram page where
  dashed lines mean "planned", a children's picture book. Kimera's picture was made with an image model, in a named
  print style; the rest is drawn in SVG.
- gesturecore, Doxa and Hakoniwa use the colours and typefaces of their own code. The hand is the 21 tracked points
  joined as gesturecore joins them (the pose is drawn by hand, not recorded). The chart is Doxa's own "Big Five"
  template with the template's values. The puzzle board is drawn the way Hakoniwa draws one.
- The star map is real: `tools/sky.py` draws it from the data in the
  [star map project](https://github.com/burakTanBilgi/yildizlarProjesi), with that project's projection and star
  colours. The stars are the Yale Bright Star Catalog. The constellation lines are from
  [d3-celestial](https://github.com/ofrohn/d3-celestial), Copyright (c) 2015, Olaf Frohn, BSD 3-Clause License.

Fonts: Figtree and Sedgwick Ave Display for the page; Limelight, Josefin Sans, Caveat Brush, Cinzel, Space Grotesk and
Playfair Display on the project advertisements. All are under the SIL Open Font License.

## Decisions

- Large screens only. A phone gets a short, kind note instead of a broken ride.
- The page's own text is real text, not baked into pictures, so it can be read, selected and translated.
- Numbers live in one file (`content/facts.ts`) with their source and date. Small numbers are called small on the page.
- What is not done is said as plainly as what is done.
- No tracking, no cookies, no forms. The page asks nothing of the visitor.
- No contact details on the page: they are in the CV that goes with the application.

## Checking it

```sh
npm run build
node tools/studios.mjs            # every studio's page against content/studios.json (reads the files, no browser)
node tools/check.mjs              # 37 checks in headless Chromium at 1440 x 900; W and H change the window,
                                  # PAGE the studio's page (PAGE=/paxie/); shots, firefox and weight take PAGE too
node tools/shots.mjs name 2.5 7   # stills of places on the line, into .shots/
node tools/firefox.mjs name 2.5 7 # the same in Firefox; prints script errors
node tools/weight.mjs             # what a visit downloads, on landing and over the whole ride
```

## Not tested

- Safari. The checks run in Chromium; in Firefox 162 the page was only looked at in stills (twelve places, no script
  errors), not clicked through.
- A real phone (the page is made for large screens; a phone gets a note).
- Screen readers (the plain-text version is there, but I have not listened to it).
