// Runs a Design-artifact page (x-dc template + Component.renderVals) from a plain file, without the
// artifact's support.js. Only what the opening demo uses: {{name}}, <sc-for list as>, on<Event>="{{fn}}",
// <helmet>. Each tick the whole template is filled in again.
// URL options: ?tick=N  hold still on tick N (for still frames);  &bare  show the 400 x 640 stage only.
class DCLogic {
  constructor(p) { this.props = p || {}; this.state = {}; }
  setState(o) { Object.assign(this.state, o); if (this._render) this._render(); }
}
const DC = {
  mount(Cls) {
    let tpl = document.getElementById('tpl').textContent;
    tpl = tpl.replace(/<helmet>([\s\S]*?)<\/helmet>/, (m, h) => { document.head.insertAdjacentHTML('beforeend', h); return ''; });
    const q = new URLSearchParams(location.search);
    if (q.has('bare')) document.body.classList.add('bare');
    const app = document.getElementById('app');
    const c = new Cls({});
    c._render = () => {
      const v = c.renderVals();
      window.__h = v;
      let s = tpl.replace(/<sc-for list="\{\{(\w+)\}\}" as="(\w+)"[^>]*>([\s\S]*?)<\/sc-for>/g, (m, l, a, body) =>
        (v[l] || []).map(it => body.replace(new RegExp('\\{\\{' + a + '\\.(\\w+)\\}\\}', 'g'), (m2, k) => it[k])).join(''));
      s = s.replace(/on(\w+)="\{\{(\w+)\}\}"/g, (m, ev, n) => 'on' + ev.toLowerCase() + '="__h.' + n + '()"');
      s = s.replace(/\{\{(\w+)\}\}/g, (m, n) => v[n]);
      app.innerHTML = s;
    };
    if (q.has('tick')) { c.state.tick = +q.get('tick'); c.state.playing = false; c._render(); return; }
    c._render();
    if (c.componentDidMount) c.componentDidMount();
  }
};
