/* The street's advice to go full screen (Tan, 28 Dec): the page has no scroll bar, the route map over the car's window
   shows the ride instead (map.ts), and a window lower than a full screen cuts that map off. So the street says it, above
   "Scroll down": a button that asks the browser for full screen, and the key that does the same.
   Claude's additions: on a Mac the key named is Control Command F (F11 shows the desktop there); in full screen the line
   is not shown; a browser that cannot be asked gets the key alone. */
type Root = HTMLElement & { webkitRequestFullscreen?: () => void };
type Doc = Document & { webkitFullscreenElement?: Element | null };

export function startFull() {
  const button = document.getElementById('gofull'), by = document.getElementById('fullby'), key = document.getElementById('fullkey');
  if (!button) return;
  const root = document.documentElement as Root, doc = document as Doc;
  const whole = window.matchMedia('(display-mode: fullscreen)');      // also true after F11, which no script is told about
  const mark = () => root.classList.toggle('isfull', !!(doc.fullscreenElement || doc.webkitFullscreenElement) || whole.matches);

  if (key && /Mac/i.test(navigator.platform)) { key.textContent = '⌃ ⌘ F'; key.setAttribute('aria-label', 'Control Command F'); }
  if (!root.requestFullscreen && !root.webkitRequestFullscreen) { if (by) by.hidden = true; }
  button.addEventListener('click', () => {
    const asked = root.requestFullscreen ? root.requestFullscreen() : root.webkitRequestFullscreen?.();
    if (asked) asked.catch(() => { /* refused (a frame without the right, a policy): the line stays and names the key */ });
    button.blur();                                                     // the arrow keys ride on; Space must not press it again
  });
  document.addEventListener('fullscreenchange', mark);
  document.addEventListener('webkitfullscreenchange', mark);
  whole.addEventListener('change', mark);
  mark();
}
