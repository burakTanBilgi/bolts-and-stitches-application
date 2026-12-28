/* The route map over the car's window is the page's scroll bar (Tan, 28 Dec: no scroll bar; show it in the metro's
   own interface, let it say which station we are at, and let it be clicked).

   The map is part of the car's drawing (car.webp): a line with twelve stops. Nothing of it is redrawn. Over it lie
     a highlighter stroke on the stretch of the drawn line that each station takes, in the station's colour,
     the station's name under that stretch,
     and a small train where we are.
   The drawn line stands for the whole ride in proportion: a place p (window widths from the line's start) lies
   p / length of the way along it. So the small train moves as a scroll bar's thumb does, and a station's stretch is
   as long as the station. The drawn stops in between are the drawing's own: they are no stations of this ride.
   A click on a station's stretch or name rides to where the station begins; a click anywhere else on the line rides
   to that place. The station we are in has its stretch in full colour and its name lit.
   Two layers: the strokes and the train lie under the car's lamp light, like the drawn map itself; the names lie
   over it, because in a tunnel the lamp's glow washes the map out and a name must stay readable.

   The map only reads the ride (ride.ts) and moves the scroll, as the keys do. */
import { view, scrollFor, onPlace, type Section } from './ride';

const NS = 'http://www.w3.org/2000/svg';
/* the drawn line in car.webp (2720 x 1536 px): its twelve stops from left to right, then where the line ends */
const LINE: [number, number][] = [[451, 160], [508.5, 188.5], [594, 191], [669, 162.5], [762, 187], [845, 180], [948, 179],
  [1020, 184], [1101.5, 161], [1157.5, 184], [1215, 183], [1317.5, 183], [1385, 183]];
const NAME_Y = 224;      // the baseline of the names: the free strip of paper under the line
const LEAN = 16;         // px along the line, before and after the train, from which its tilt is taken (so it turns softly at a stop)

const upTo: number[] = [0];                                // the length of the line up to each of its points
for (let i = 1; i < LINE.length; i++) upTo.push(upTo[i - 1] + Math.hypot(LINE[i][0] - LINE[i - 1][0], LINE[i][1] - LINE[i - 1][1]));
const WHOLE = upTo[upTo.length - 1];
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/* the point `way` px along the line */
function point(way: number): [number, number] {
  way = clamp(way, 0, WHOLE);
  let i = 1;
  while (i < LINE.length - 1 && upTo[i] < way) i++;
  const k = (way - upTo[i - 1]) / (upTo[i] - upTo[i - 1]);
  return [LINE[i - 1][0] + (LINE[i][0] - LINE[i - 1][0]) * k, LINE[i - 1][1] + (LINE[i][1] - LINE[i - 1][1]) * k];
}
/* the line from part a to part b of its length (0 to 1), as a path */
function stretch(a: number, b: number): string {
  const from = a * WHOLE, to = b * WHOLE;
  const through = LINE.filter((_, i) => upTo[i] > from && upTo[i] < to);
  return 'M' + [point(from), ...through, point(to)].map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
}
/* which part of the line's length lies nearest to a point of the map */
function nearest(x: number, y: number): number {
  let best = 0, least = Infinity;
  for (let i = 1; i < LINE.length; i++) {
    const [ax, ay] = LINE[i - 1], [bx, by] = LINE[i], dx = bx - ax, dy = by - ay;
    const k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    const far = Math.hypot(x - ax - dx * k, y - ay - dy * k);
    if (far < least) { least = far; best = (upTo[i - 1] + (upTo[i] - upTo[i - 1]) * k) / WHOLE; }
  }
  return best;
}

function make(name: string, attrs: Record<string, string>, into: Element): SVGElement {
  const el = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  into.appendChild(el);
  return el;
}
const ride = (x: number) => window.scrollTo({ top: scrollFor(clamp(x, 0, view.length - 1)), behavior: view.calm ? 'instant' as ScrollBehavior : 'smooth' });

export function startMap() {
  const under = document.querySelector<SVGSVGElement>('#routemap .under'), over = document.querySelector<SVGSVGElement>('#routemap .over');
  if (!under || !over || view.length <= 1) return;
  const track = make('path', { class: 'track', d: stretch(0, 1) }, under);
  const stations = view.sections.filter(sec => !sec.dark && sec.el.dataset.map).map((sec: Section) => {
    const a = sec.from / view.length, b = (sec.from + sec.len) / view.length, name = sec.el.dataset.map!;
    const words = { x: point((a + b) / 2 * WHOLE)[0].toFixed(1), y: String(NAME_Y), 'text-anchor': 'middle' };
    const band = make('path', { class: 'band', d: stretch(a, b), style: '--c:' + sec.el.style.getPropertyValue('--accent') }, under);
    make('text', { class: 'patch', ...words }, under).textContent = name;        // the map's paper under the name: it hides the drawn scribbles there
    const link = make('a', { href: '#' + (sec.spots[0]?.el.id ?? ''), 'aria-label': 'Ride to ' + name }, over);
    make('text', { class: 'name', ...words }, link).textContent = name;
    const go = (e: Event) => { e.preventDefault(); ride(sec.from); };
    band.addEventListener('click', go);
    link.addEventListener('click', go);
    return { sec, band, link };
  });
  const here = make('g', { class: 'here' }, under);
  make('rect', { x: '-21', y: '-10', width: '42', height: '20', rx: '9' }, here);
  make('path', { class: 'pane', d: 'M-13-5h9v8h-9zM0-5h9v8h-9z' }, here);
  track.addEventListener('click', e => {
    const p = new DOMPoint((e as MouseEvent).clientX, (e as MouseEvent).clientY).matrixTransform(under.getScreenCTM()!.inverse());
    ride(nearest(p.x, p.y) * view.length - 0.5);          // the place is put in the window's middle
  });
  const place = () => {
    const mid = view.x + 0.5, way = mid / view.length * WHOLE, [x, y] = point(way), [ax, ay] = point(way - LEAN), [bx, by] = point(way + LEAN);
    here.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.atan2(by - ay, bx - ax) * 180 / Math.PI).toFixed(1)})`);
    for (const s of stations) {
      const on = mid >= s.sec.from && mid <= s.sec.from + s.sec.len;
      s.band.classList.toggle('on', on);
      s.link.classList.toggle('on', on);
    }
  };
  onPlace(place);
  place();
}
