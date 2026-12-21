/* The cap mug, playable (application page). A port of the game's scripts/capmug.gd and
   scripts/capjar.gd: the same placement (CapJar.spots, then each cap's picture, turn and size)
   and the same draw order (mug shadow, mug back, pile shadow, caps with shadows, inner rim
   shadow, rim on top). Random numbers: PCG32 as in Godot's RandomNumberGenerator.
   Finds <div id="capmug">. No libraries, no network. Paths are relative to the page;
   data-base on the div overrides the folder (default ""). */
(function () {
  'use strict';

  /* ---- the game's numbers (capmug.gd, capjar.gd, caps.gd) ---- */
  var SEED = 5150;
  var MOUTH_MID = [183.5 / 400, 167 / 400];
  var MOUTH_R = [135 / 400, 107 / 400];
  var CAP = 0.26;
  var MAX_CAPS = 40;
  var PICKS = [0, 0, 1, 1, 2, 2, 0, 1, 2, 3, 4, 3, 5, 6, 9, 10, 11];
  var GAME_WIDE = 200;  /* menu.gd MUG_WIDE: the shadows' pixel offsets are for this width */
  var TAU = Math.PI * 2;
  var KINDS = [  /* caps.gd VALUES; names: capjar.gd test_sheet (English), Turkish written for this page */
    { v: 1, tr: 'teneke', en: 'tin', css: '#b9bcc2' },
    { v: 2, tr: 'kırmızı', en: 'red', css: '#cc3a33' },
    { v: 3, tr: 'altın', en: 'gold', css: '#e9b53f' },
    { v: 5, tr: 'mavi', en: 'blue', css: '#4d8cff' },
    { v: 8, tr: 'mor', en: 'purple', css: '#b866f5' },
    { v: 13, tr: 'yeşil', en: 'green', css: '#1fb880' },
    { v: 21, tr: 'beyaz', en: 'white', css: '#f1f5ff' }
  ];
  /* the atlas (img/caps/caps_atlas.webp): a row per kind, a column per picture, 64 x 72 cells */
  var ATLAS_COLS = [0, 1, 2, 3, 4, 5, 6, 9, 10, 11];
  var ATLAS_H = [65, 65, 66, 66, 65, 60, 56, 65, 65, 64];
  var CELL_W = 64, CELL_H = 72;
  var START = [3, 3, 1, 8, 5, 3, 1, 3, 2, 13, 3, 1, 8, 3, 21, 5, 3, 1];  /* a made-up starting mug */

  /* ---- PCG32, as Godot seeds and reads it (core/math/random_pcg.h, thirdparty/misc/pcg.cpp) ---- */
  var M64 = (1n << 64n) - 1n;
  var PCG_MULT = 6364136223846793005n;
  var PCG_INC = 1442695040888963407n;  /* RandomPCG::DEFAULT_INC */
  function Rng(seed) {
    this.inc = ((PCG_INC << 1n) | 1n) & M64;
    this.state = 0n;
    this.randi();
    this.state = (this.state + BigInt.asUintN(64, BigInt(seed))) & M64;
    this.randi();
  }
  Rng.prototype.randi = function () {
    var old = this.state;
    this.state = (old * PCG_MULT + this.inc) & M64;
    var x = Number((((old >> 18n) ^ old) >> 27n) & 0xffffffffn);
    var rot = Number(old >> 59n);
    return ((x >>> rot) | (x << ((-rot) & 31))) >>> 0;
  };
  Rng.prototype.randf = function () {  /* RandomPCG::randf, the CLZ32 path: two draws */
    var e = this.randi();
    if (e === 0) return 0;
    var m = Math.fround((this.randi() | 0x80000001) >>> 0);
    return Math.fround(m * Math.pow(2, -32 - Math.clz32(e)));
  };
  Rng.prototype.randfRange = function (a, b) {
    a = Math.fround(a); b = Math.fround(b);
    return Math.fround(Math.fround(this.randf() * Math.fround(b - a)) + a);
  };

  /* ---- CapJar.spots: where each cap lies, as offsets from the middle ---- */
  function spots(n, mouthR, capR, rng) {
    var out = [], f = Math.fround;
    var floorR = mouthR - capR * 0.75;
    for (var i = 0; i < n; i++) {
      var layer = Math.floor(i / 9);
      var reach = floorR * Math.max(0.35, 1.0 - 0.16 * layer);
      var best = [0, 0], bestGap = -1;
      for (var t = 0; t < 3; t++) {
        var a = f(rng.randf() * TAU);
        var k = f(Math.pow(rng.randf(), 0.7));
        var p = [f(f(f(Math.cos(a)) * k) * f(reach)), f(f(f(Math.sin(a)) * k) * f(reach))];
        var gap = Infinity;
        for (var j = layer * 9; j < i; j++) {
          gap = Math.min(gap, f(Math.hypot(p[0] - out[j][0], p[1] - out[j][1])));
        }
        if (gap > bestGap) { bestGap = gap; best = p; }
      }
      out.push(best);
    }
    return out;
  }

  /* ---- CapMug._lay: spot, picture, turn, size for each cap ---- */
  function lay(count, seed) {
    var rng = new Rng(seed);
    var at = spots(count, 1.0, CAP, rng);
    var laid = [];
    for (var i = 0; i < count; i++) {
      laid.push({
        off: at[i],
        pick: PICKS[rng.randi() % PICKS.length],
        turn: rng.randf() * TAU,
        size: rng.randfRange(0.92, 1.08)
      });
    }
    return laid;
  }

  /* ---- the widget ---- */
  var root = document.getElementById('capmug');
  if (!root) return;
  var base = root.getAttribute('data-base') || '';
  var caps = START.slice();
  var seed = SEED;
  var lang = document.documentElement.lang === 'en' ? 'en' : 'tr';
  var pics = {};
  var loaded = 0;

  function el(tag, cls, tr, en) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (tr !== undefined) { n.innerHTML = lang === 'en' ? en : tr; n.dataset.tr = tr; n.dataset.en = en; }
    return n;
  }

  root.classList.add('capmug');
  root.innerHTML = '';
  var stage = el('div', 'capmug-stage');
  var canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  stage.appendChild(canvas);
  var slip = el('div', 'capmug-slip');
  var totalN = el('b', 'capmug-total');
  slip.appendChild(totalN);
  slip.appendChild(el('span', '', 'kapak', 'caps'));
  stage.appendChild(slip);
  root.appendChild(stage);

  var panel = el('div', 'capmug-panel');
  var seedRow = el('label', 'capmug-seed');
  seedRow.appendChild(el('span', '', 'Tohum (seed)', 'Seed'));
  var seedIn = document.createElement('input');
  seedIn.type = 'number'; seedIn.min = '0'; seedIn.step = '1'; seedIn.value = String(SEED);
  seedIn.inputMode = 'numeric';
  seedRow.appendChild(seedIn);
  var dice = el('button', 'capmug-btn capmug-dice', 'Karıştır', 'Shuffle');
  dice.type = 'button';
  seedRow.appendChild(dice);
  panel.appendChild(seedRow);

  var adds = el('div', 'capmug-adds');
  KINDS.forEach(function (kind) {
    var b = el('button', 'capmug-btn capmug-add',
      '<i></i><b>+' + kind.v + '</b><span>' + kind.tr + '</span>',
      '<i></i><b>+' + kind.v + '</b><span>' + kind.en + '</span>');
    b.type = 'button';
    b.style.setProperty('--cap', kind.css);
    b.addEventListener('click', function () { caps.push(kind.v); draw(); });
    adds.appendChild(b);
  });
  panel.appendChild(adds);

  var acts = el('div', 'capmug-acts');
  var undo = el('button', 'capmug-btn', 'Sonuncuyu çıkar', 'Remove last');
  var empty = el('button', 'capmug-btn capmug-red', 'Boşalt', 'Empty');
  undo.type = empty.type = 'button';
  acts.appendChild(undo); acts.appendChild(empty);
  panel.appendChild(acts);
  var note = el('p', 'capmug-note');
  var noteN = el('b', '');
  note.appendChild(noteN);
  note.appendChild(el('span', '',
    ' kapak. Oyundaki gibi en yeni ' + MAX_CAPS + ' tanesi çizilir. Aynı tohum, aynı dizilim.',
    ' caps in the mug (the tag shows what they are worth). As in the game, the newest ' + MAX_CAPS + ' are drawn. Same seed, same layout.'));
  panel.appendChild(note);
  root.appendChild(panel);

  undo.addEventListener('click', function () { caps.pop(); draw(); });
  empty.addEventListener('click', function () { caps = []; draw(); });
  seedIn.addEventListener('input', function () {
    var v = Math.floor(Number(seedIn.value));
    seed = isFinite(v) && v >= 0 ? v : 0;
    draw();
  });
  dice.addEventListener('click', function () {
    var before = seed;
    seed = Math.floor(Math.random() * 10000);
    seedIn.value = String(seed);
    startShake(before);
  });

  /* ---- Shuffle shakes the mug: the caps slosh, hit the sides and settle into the new seed's layout.
     Stepped like the game's cut-out motion; skipped when the reader asked for less motion. ---- */
  var SHAKE_MS = 1100, SHAKE_FPS = 14;
  var shake = null;
  function startShake(fromSeed) {
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm || !window.requestAnimationFrame) { draw(); return; }
    var running = shake !== null;
    shake = { t0: performance.now(), from: fromSeed, step: -1 };
    if (!running) requestAnimationFrame(shakeTick);
  }
  function shakeTick(now) {
    if (!shake) return;
    var t = now - shake.t0;
    if (t >= SHAKE_MS) { shake = null; draw(); return; }
    var step = Math.floor(t / 1000 * SHAKE_FPS);
    if (step !== shake.step) { shake.step = step; shake.p = t / SHAKE_MS; draw(); }
    requestAnimationFrame(shakeTick);
  }
  /* where the caps are at this moment of the shake: on the way from the old layout to the new one,
     thrown against the mug's motion and stopped by its wall */
  function sloshed(from, to, p) {
    var fade = 1 - p, ease = p * p * (3 - 2 * p), limit = 1 - CAP;
    return to.map(function (b, i) {
      var a = from[i] || b;
      var phase = p * TAU * 3 + i * 0.7;
      var x = a.off[0] + (b.off[0] - a.off[0]) * ease - 0.75 * fade * Math.sin(phase);
      var y = a.off[1] + (b.off[1] - a.off[1]) * ease + 0.3 * fade * Math.cos(phase * 1.3);
      var far = Math.sqrt(x * x + y * y);
      if (far > limit) { x *= limit / far; y *= limit / far; }
      return { off: [x, y], pick: b.pick, size: b.size, turn: b.turn + fade * 1.6 * Math.sin(phase) };
    });
  }

  function load(name, src) {
    var im = new Image();
    im.onload = function () { loaded++; if (loaded === 3) draw(); };
    im.src = base + src;
    pics[name] = im;
  }
  load('back', 'film/assets/sprites/mug/mug_4_back.png');
  load('rim', 'film/assets/sprites/mug/mug_4_rim.png');
  load('caps', 'img/caps/caps_atlas.webp');

  /* A picture's own shape in black, for shadows (no pixel reads: file:// would refuse them). */
  var blackCache = {};
  function black(key, w, h, paint) {
    if (!blackCache[key]) {
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      var x = c.getContext('2d');
      paint(x);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = '#000';
      x.fillRect(0, 0, w, h);
      blackCache[key] = c;
    }
    return blackCache[key];
  }
  var scratch = document.createElement('canvas');
  scratch.width = CELL_W; scratch.height = CELL_H;

  function capCell(pick, value) {
    var col = ATLAS_COLS.indexOf(pick), row = 0;
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].v === value) row = i;
    return { x: col * CELL_W, y: row * CELL_H, h: ATLAS_H[col], col: col };
  }

  function turned(g, pic, sx, sy, sw, sh, at, w, h, turn) {
    g.save();
    g.translate(at[0], at[1]);
    g.rotate(turn);
    g.drawImage(pic, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    g.restore();
  }

  function ellipse(g, x, y, rx, ry) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, TAU);
    g.fill();
  }

  function crescent(g, mouth, rx, ry) {  /* capmug.gd _crescent */
    var k, a;
    g.beginPath();
    for (k = 0; k < 17; k++) {
      a = -Math.PI * 0.95 + k * (Math.PI * 1.05) / 16;
      g.lineTo(mouth[0] + Math.cos(a) * rx, mouth[1] + Math.sin(a) * ry);
    }
    for (k = 0; k < 17; k++) {
      a = -Math.PI * 0.95 + (16 - k) * (Math.PI * 1.05) / 16;
      g.lineTo(mouth[0] + 0.06 * rx + Math.cos(a) * rx * 0.9, mouth[1] + 0.12 * ry + Math.sin(a) * ry * 0.86);
    }
    g.closePath();
    g.fill();
  }

  function draw() {
    var total = 0;
    caps.forEach(function (c) { total += c; });
    totalN.textContent = String(total);
    noteN.textContent = String(caps.length);
    undo.disabled = empty.disabled = caps.length === 0;
    canvas.setAttribute('aria-label', (lang === 'en' ? 'A mug seen from above holding bottle caps worth ' : 'Yukarıdan görünen kupa, içindeki kapakların değeri ') + total);
    if (loaded < 3) return;

    var cssW = stage.clientWidth || 300;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var wide = cssW * 0.9;            /* the mug picture's width */
    var k = wide / GAME_WIDE;         /* the game's pixel offsets, scaled */
    var pad = [cssW * 0.08, cssW * 0.01];
    var cssH = wide + 26 * k + pad[1];
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.height = cssH + 'px';
    var g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cssW, cssH);
    var box = [pad[0], pad[1]];
    if (shake) {  /* the mug itself swings left and right, less and less */
      box[0] += 11 * k * (1 - shake.p) * Math.sin(shake.p * TAU * 3);
      box[1] += 3 * k * (1 - shake.p) * Math.cos(shake.p * TAU * 6);
    }

    /* the mug's shadow, down and to the left, soft */
    var backBlack = black('back', 400, 400, function (x) { x.drawImage(pics.back, 0, 0); });
    g.globalAlpha = 0.13;
    for (var s = 0; s < 4; s++) g.drawImage(backBlack, box[0] + (-8 - s * 4) * k, box[1] + (10 + s * 4) * k, wide, wide);
    g.globalAlpha = 1;
    g.drawImage(pics.back, box[0], box[1], wide, wide);

    var shown = caps.slice(Math.max(0, caps.length - MAX_CAPS));
    var mouth = [box[0] + wide * MOUTH_MID[0], box[1] + wide * MOUTH_MID[1]];
    var r = [wide * MOUTH_R[0], wide * MOUTH_R[1]];
    var capD = r[0] * CAP * 2;
    var laid = lay(shown.length, seed);
    if (shake) laid = sloshed(lay(shown.length, shake.from), laid, shake.p);

    /* a tall pile throws its shadow on the mug's inside */
    var pile = Math.min(1, shown.length / MAX_CAPS);
    if (pile > 0.15) {
      g.fillStyle = 'rgba(0,0,0,' + (0.18 + 0.2 * pile) + ')';
      ellipse(g, mouth[0] - 0.22 * r[0], mouth[1] + 0.2 * r[1], r[0] * (0.55 + 0.35 * pile), r[1] * (0.55 + 0.35 * pile));
    }

    shown.forEach(function (value, i) {
      var spot = laid[i];
      var cell = capCell(spot.pick, value);
      var at = [mouth[0] + spot.off[0] * r[0], mouth[1] + spot.off[1] * r[1]];
      var d = capD * spot.size * (1 + 0.03 * Math.floor(i / 9));
      var h = d * cell.h / CELL_W;
      var dark = Math.min(1, Math.max(0, 0.5 * (spot.off[0] + spot.off[1])));
      var shade = black('cap' + cell.col, CELL_W, CELL_H, function (x) {
        x.drawImage(pics.caps, cell.x, 0, CELL_W, CELL_H, 0, 0, CELL_W, CELL_H);
      });
      g.globalAlpha = 0.4;
      turned(g, shade, 0, 0, CELL_W, cell.h, [at[0] - 2.5 * k, at[1] + 2.5 * k], d, h, spot.turn);
      g.globalAlpha = 1;
      /* the cap, darker toward the lower right (Color.WHITE.darkened(0.35 * dark)) */
      var x = scratch.getContext('2d');
      x.globalCompositeOperation = 'source-over';
      x.clearRect(0, 0, CELL_W, CELL_H);
      x.drawImage(pics.caps, cell.x, cell.y, CELL_W, CELL_H, 0, 0, CELL_W, CELL_H);
      x.globalCompositeOperation = 'source-atop';
      x.fillStyle = 'rgba(0,0,0,' + (0.35 * dark) + ')';
      x.fillRect(0, 0, CELL_W, CELL_H);
      turned(g, scratch, 0, 0, CELL_W, cell.h, at, d, h, spot.turn);
    });

    /* the rim near the light shades the inside just under it */
    g.fillStyle = 'rgba(0,0,0,0.09)';
    for (var c = 0; c < 5; c++) crescent(g, mouth, r[0] * (0.98 - 0.0125 * c), r[1] * (0.98 - 0.0125 * c));
    g.drawImage(pics.rim, box[0], box[1], wide, wide);
  }

  /* ---- language: the page swaps data-en itself; this keeps the widget right whatever the load order ---- */
  function setLang(next) {
    lang = next === 'en' ? 'en' : 'tr';
    var nodes = root.querySelectorAll('[data-en]');
    for (var i = 0; i < nodes.length; i++) nodes[i].innerHTML = lang === 'en' ? nodes[i].dataset.en : nodes[i].dataset.tr;
    draw();
  }
  window.capmugLang = setLang;
  window.capmugDebug = { Rng: Rng, lay: lay };  /* for checking the port against the game */
  if (window.MutationObserver) {
    new MutationObserver(function () {
      var now = document.documentElement.lang === 'en' ? 'en' : 'tr';
      if (now !== lang) setLang(now);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  window.addEventListener('resize', draw);
  draw();
})();
