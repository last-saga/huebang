/* Huebang – the Prism Vault: a different, much harder kind of puzzle for players who have finished every level.
   Nothing moves. The sparks come in a fixed colour order. Every bubble must go, no shadow may pop, and there is not one spark to spare.
   Nine rooms, then one last board: IMPOSSIBLE (no undo). Every board was solved by an exhaustive search before it went in; the answers are not in the app.
   A board: q = spark order (0 red, 1 blue, 2 yellow, 8 white), b = [x, y, kind, ice, paint, lock, key, twin]. */
const VAULT = /*VAULT*/[{q:[1,0,8],b:[[226,230,7,0,0,0,0,-1],[295,350,0,0,0,0,0,-1],[65,350,2,0,0,0,0,-1],[134,310,1,0,0,0,0,-1],[226,310,1,0,0,0,0,-1],[88,390,2,0,0,0,0,-1],[157,430,0,0,0,0,0,-1],[272,310,1,0,0,0,0,-1],[272,390,0,0,0,0,0,-1],[226,390,0,0,0,0,0,-1],[134,230,0,0,0,0,0,-1],[88,310,0,0,0,0,0,-1],[203,430,0,0,0,0,0,-1],[134,390,2,0,0,0,0,-1]]},
{q:[1,8,2,0],b:[[272,310,7,0,0,0,0,-1],[226,390,2,1,0,0,0,-1],[157,350,2,1,0,0,0,-1],[203,270,1,0,0,0,0,-1],[157,430,1,0,0,0,0,-1],[134,230,0,0,0,0,0,-1],[226,230,0,0,0,0,0,-1],[203,430,1,0,0,0,0,-1],[88,310,1,0,0,0,0,-1],[272,230,2,0,0,0,0,-1],[88,230,1,0,0,0,0,-1],[180,390,2,0,0,0,0,-1],[203,350,0,0,0,0,0,-1],[134,390,2,0,0,0,0,-1],[157,270,1,0,0,0,0,-1]]},
{q:[2,1,0,8,2],b:[[249,430,7,0,0,0,0,-1],[272,390,2,0,1,0,0,-1],[249,190,1,0,0,0,1,-1],[111,190,0,0,0,1,0,-1],[203,270,0,0,0,1,0,-1],[203,350,1,0,0,1,0,-1],[88,310,2,0,0,1,0,-1],[111,430,1,0,0,1,0,-1],[157,270,2,0,0,0,0,-1],[88,390,2,0,0,0,0,-1],[180,150,0,0,0,0,0,-1],[180,230,0,0,0,0,0,-1],[272,230,2,0,0,0,0,-1],[249,270,2,0,0,0,0,-1],[111,270,2,0,0,0,0,-1],[180,310,0,0,0,0,0,-1],[88,230,0,0,0,0,0,-1],[272,310,0,0,0,0,0,-1],[157,350,2,0,0,0,0,-1],[180,390,0,0,0,0,0,-1]]},
{q:[1,0,8,2],b:[[111,190,6,0,0,0,0,-1],[111,270,6,0,0,0,0,-1],[88,230,6,0,0,0,0,-1],[88,390,7,0,0,0,0,-1],[111,430,7,0,0,0,0,-1],[157,270,1,0,0,0,0,-1],[272,390,0,0,0,0,0,-1],[203,270,1,0,0,0,0,-1],[157,350,0,0,0,0,0,-1],[272,230,0,0,0,0,0,-1],[272,310,0,0,0,0,0,-1],[249,190,2,0,0,0,0,-1],[203,350,0,0,0,0,0,-1],[88,310,1,0,0,0,0,-1],[249,430,1,0,0,0,0,-1],[180,230,2,0,0,0,0,-1],[249,270,0,0,0,0,0,-1]]},
{q:[2,8,2,0],b:[[88,390,7,0,0,0,0,-1],[203,270,2,0,1,0,0,-1],[65,350,2,0,1,0,0,-1],[203,190,0,0,0,0,0,-1],[180,310,0,0,0,0,0,-1],[272,230,1,0,0,0,0,-1],[111,270,2,0,0,0,0,-1],[88,230,2,0,0,0,0,-1],[157,190,0,0,0,0,0,-1],[272,390,2,0,0,0,0,-1],[157,430,2,0,0,0,0,-1],[249,270,2,0,0,0,0,-1],[295,350,0,0,0,0,0,-1],[203,430,1,0,0,0,0,-1],[180,230,0,0,0,0,0,-1],[157,270,2,0,0,0,0,-1]]},
{q:[2,8,8,1,0],b:[[203,270,6,0,0,0,0,-1],[111,190,5,0,0,0,0,-1],[111,430,3,0,0,0,0,-1],[272,390,7,0,0,0,0,-1],[249,430,7,0,0,0,0,-1],[318,310,2,0,1,0,0,-1],[88,390,2,1,0,0,0,-1],[203,190,2,0,0,0,0,0],[157,270,0,0,0,0,0,0],[157,190,0,0,0,0,0,-1],[180,230,2,0,0,0,0,-1],[249,190,2,0,0,0,0,-1],[88,310,1,0,0,0,0,-1],[111,270,2,0,0,0,0,-1],[88,230,2,0,0,0,0,-1],[272,310,2,0,0,0,0,-1],[203,350,0,0,0,0,0,-1],[157,350,1,0,0,0,0,-1],[272,230,1,0,0,0,0,-1],[249,270,0,0,0,0,0,-1],[42,310,0,0,0,0,0,-1]]},
{q:[2,1,8,0],b:[[180,390,3,0,0,0,0,-1],[295,350,7,0,0,0,0,-1],[65,350,7,0,0,0,0,-1],[111,190,1,1,0,0,0,-1],[203,430,0,0,0,0,0,0],[226,230,0,0,0,0,0,0],[203,270,2,0,0,0,0,1],[249,190,2,0,0,0,0,1],[157,270,0,0,0,0,0,-1],[249,430,2,0,0,0,0,-1],[111,430,2,0,0,0,0,-1],[180,310,1,0,0,0,0,-1],[65,270,0,0,0,0,0,-1],[134,230,1,0,0,0,0,-1],[295,270,2,0,0,0,0,-1],[157,430,1,0,0,0,0,-1],[111,270,2,0,0,0,0,-1],[249,270,1,0,0,0,0,-1]]},
{q:[2,1,2,0,8],b:[[111,190,7,0,0,0,0,-1],[88,230,2,0,1,0,0,-1],[272,390,2,0,0,0,1,-1],[88,310,2,0,0,1,0,-1],[157,270,2,0,0,1,0,-1],[180,310,0,0,0,1,0,-1],[111,270,2,0,0,1,0,-1],[249,270,0,0,0,1,0,-1],[203,270,1,0,0,0,0,-1],[157,350,1,0,0,0,0,-1],[180,230,1,0,0,0,0,-1],[88,390,2,0,0,0,0,-1],[111,430,1,0,0,0,0,-1],[249,430,0,0,0,0,0,-1],[272,230,2,0,0,0,0,-1],[203,350,0,0,0,0,0,-1],[249,190,2,0,0,0,0,-1],[272,310,2,0,0,0,0,-1]]},
{q:[0,8,8,0,2],b:[[157,190,6,0,0,0,0,-1],[157,350,6,0,0,0,0,-1],[111,430,3,0,0,0,0,-1],[272,390,7,0,0,0,0,-1],[249,430,7,0,0,0,0,-1],[318,310,2,0,1,0,0,-1],[88,390,2,1,0,0,0,-1],[180,230,2,0,0,0,0,0],[111,190,0,0,0,0,0,0],[203,350,0,0,0,0,0,-1],[272,310,2,0,0,0,0,-1],[249,190,2,0,0,0,0,-1],[111,270,1,0,0,0,0,-1],[65,270,1,0,0,0,0,-1],[88,230,2,0,0,0,0,-1],[88,310,1,0,0,0,0,-1],[249,270,0,0,0,0,0,-1],[157,270,0,0,0,0,0,-1],[272,230,0,0,0,0,0,-1],[203,190,0,0,0,0,0,-1],[42,310,0,0,0,0,0,-1],[203,270,2,0,0,0,0,-1],[295,270,1,0,0,0,0,-1]]},
{q:[0,1,2,0,8,8],b:[[111,190,6,0,0,0,0,-1],[157,270,6,0,0,0,0,-1],[42,310,3,0,0,0,0,-1],[272,390,7,0,0,0,0,-1],[249,430,7,0,0,0,0,-1],[203,430,0,0,1,0,0,-1],[203,190,0,1,0,0,0,-1],[180,230,1,0,0,0,0,0],[88,310,1,0,0,0,0,0],[203,270,2,0,0,0,0,-1],[111,430,1,0,0,0,0,-1],[249,270,2,0,0,0,0,-1],[157,190,2,0,0,0,0,-1],[272,310,1,0,0,0,0,-1],[111,270,0,0,0,0,0,-1],[272,230,1,0,0,0,0,-1],[134,230,1,0,0,0,0,-1],[318,310,0,0,0,0,0,-1],[157,350,2,0,0,0,0,-1],[249,190,1,0,0,0,0,-1],[88,230,0,0,0,0,0,-1],[203,350,2,0,0,0,0,-1],[88,390,0,0,0,0,0,-1],[226,230,0,0,0,0,0,-1],[157,430,1,0,0,0,0,-1]]}]/*END*/;
const VAULT_STARS = 600, V_WHITE = 8;
const Vt = (() => {
  let hist = [], aim = null, preview = false, idx = 0, sock = [], motes = null, bgc = {}, solvedT = 0;
  const imp = i => i === VAULT.length - 1, rooms = () => VAULT.length - 1;
  const st = () => { if (!S.vault) S.vault = { done: {}, tries: 0, seen: false }; return S.vault; };
  const done = i => !!st().done[i], roomsDone = () => { let n = 0; for (let i = 0; i < rooms(); i++) if (done(i)) n++; return n; };
  const cleared = () => { let n = 0; for (let L = 1; L <= LAST_LEVEL; L++) if (S.stars[L] > 0) n++; return n; };
  const open = () => preview || (cleared() >= LAST_LEVEL && totalStars() >= VAULT_STARS);
  const canPlay = i => imp(i) ? roomsDone() >= rooms() : i <= roomsDone() + 1;          // one room ahead stays open, so nobody is stuck on a single board
  const save = () => { if (!preview) saveState(); };
  const colOf = q => q === V_WHITE ? '#ffffff' : COLORS[q];

  /* ---------- playing ---------- */
  function start(i) {
    idx = i; hist = []; aim = null; solvedT = 0; const d = VAULT[i];
    G = makeRound({ mode: 'trial', chapter: 11, room: i, seed: 1, n: 0, colors: 3, taps: d.q.length, speed: 0, still: true, queue: d.q, imp: imp(i) });
    G.bubbles = d.b.map(([x, y, kind, ice, paint, lock, key, twin], j) => ({ x, y, vx: 0, vy: 0, r: kind === RAINBOW ? 12 : 11, kind, ice, iced: !!ice, paint: !!paint, magnet: false, alive: true, ph: j * .7, flash: 0,
      lock: !!lock, key: !!key, cham: false, chT: 0, twin: twin < 0 ? null : twin }));
    G.unlocked = !G.bubbles.some(b => b.lock); sock = d.b.map(b => ({ x: b[0], y: b[1], col: null, k: 0 }));
    st().tries++; save(); only(null); bar(); updHud(); hint(true, t('vt_hint'));
  }
  const FIELDS = ['tapsLeft', 'popped', 'score', 'bestChain', 'mixes', 'gems', 'iceBroken', 'painted', 'shadowPops', 'unlocked', 'portals', 'locksPopped'];
  const snap = () => ({ f: FIELDS.map(k => G[k]), b: G.bubbles.map(b => [b.alive, b.kind, b.ice]), s: sock.map(s => s.col), n: G.byKind.slice() });
  function undo() {
    if (!hist.length || G.busy || G.over || G.cfg.imp) return; const h = hist.pop();
    FIELDS.forEach((k, i) => G[k] = h.f[i]); h.b.forEach((v, i) => { const b = G.bubbles[i]; if (!b.alive && v[0]) b.flash = .35; [b.alive, b.kind, b.ice] = v; }); h.s.forEach((c, i) => { sock[i].col = c; sock[i].k = c ? 1 : 0; });
    G.byKind = h.n; G.rings = []; G.tapLog.pop(); G.stuck = false; bar(); updHud(); hint(true, t('vt_hint')); uiClick();
  }
  function fire(x, y) {
    if (G.busy || G.over || G.stuck || G.tapsLeft <= 0) return false;
    const at = snapTo({ x, y }); x = at.x; y = at.y;
    hist.push(snap()); const q = G.cfg.queue[G.cfg.taps - G.tapsLeft];
    G.tapsLeft--; G.busy = true; G.chain = 0; G.cur = { pops: [], chain: 0 }; G.tapLog.push(G.cur);
    G.rings.push({ id: ++ringSeq, x, y, kind: q === V_WHITE ? 'spark' : q, R: q === V_WHITE ? RING.spark : RING.color, t: 0, depth: 0, hit: new Set() });
    return true;
  }
  const left = g => g.bubbles.filter(b => b.alive && b.kind !== SHADOW).length;
  function resolved(g) {                         // called by the engine when a spark has burnt out
    const n = left(g);
    if (!n && !g.shadowPops) { g.over = true; solvedT = g.t; hint(false); bar(); setTimeout(() => finish(), SET.calm ? 500 : 1500); return; }
    if (g.shadowPops || g.tapsLeft === 0) {
      const why = g.shadowPops ? t('vt_shadow') : t('vt_short', { n });
      if (g.cfg.imp) { g.over = true; hint(true, why); bar(); setTimeout(() => finish(), 1100); return; }
      g.stuck = true; hint(true, why + ' ' + t('vt_goback')); buzz(30); bar(); return;
    }
    hint(true, t('vt_hint')); bar();
  }
  function bar() {
    const on = !!G && G.cfg.mode === 'trial' && !G.over; $('trBar').classList.toggle('hide', !on); if (!on) return;
    $('trUndo').classList.toggle('hide', !!G.cfg.imp); $('trUndo').disabled = !hist.length; $('trUndo').classList.toggle('call', !!G.stuck);
  }
  function hud() {
    const c = G.cfg; $('modeL').textContent = c.imp ? '👑 ' + t('vt_imp') : '🔮 ' + t('vt_room', { n: c.room + 1 });
    $('scoreL').textContent = left(G); $('progL').textContent = t('vt_order');
    $('goalsL').innerHTML = `<div class="goal">${t('vt_left')}</div>`;
    const u = c.taps - G.tapsLeft; $('tapsL').innerHTML = c.queue.map((q, i) => `<div class="sq${i < u ? ' used' : i === u ? ' now' : ''}" style="--c:${colOf(q)}">${SET.symbols && q !== V_WHITE ? '▲■●'[q] : ''}</div>`).join('');
  }

  /* ---------- hold to aim, let go to fire ---------- */
  function where(e) { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) * cv.width / r.width - offX) / scale, y: ((e.clientY - r.top) * cv.height / r.height - offY) / scale }; }
  function down(e) { if (G.busy || G.over || G.paused || G.stuck || G.tapsLeft <= 0) return; aim = where(e); aim.id = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (er) {} }
  function move(e) { if (aim && e.pointerId === aim.id) { const p = where(e); aim.x = p.x; aim.y = p.y; } }
  function up(e) { if (!aim || e.pointerId !== aim.id) return; const a = aim; aim = null; if (!G || G.cfg.mode !== 'trial' || e.type === 'pointercancel' || a.y < 74 || a.y > H - 34 || !targets(a).length) return; if (fire(a.x, a.y)) { thump(); buzz(12); hint(false); bar(); updHud(); } }
  /* fair play: every way of catching the same bubbles is the same move. The spark settles on the middle of that spot, so a shaky finger never changes the result */
  function snapTo(p) {
    const q = G.cfg.queue[G.cfg.taps - G.tapsLeft], R = q === V_WHITE ? RING.spark : RING.color, al = G.bubbles.filter(b => b.alive), L = al.filter(b => q === V_WHITE || b.kind === RAINBOW || b.kind === SHADOW || b.kind === q);
    const key = (x, y) => { let k = ''; for (let i = 0; i < L.length; i++) k += Math.hypot(L[i].x - x, L[i].y - y) < R + L[i].r ? '1' : '0'; return k; }, want = key(p.x, p.y);
    if (want.indexOf('1') < 0) return { x: p.x, y: p.y, none: true }; const id = G.tapsLeft + '|' + G.popped + '|' + want; if (snapTo.id === id && snapTo.g === G) return snapTo.v;
    let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; for (const b of al) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); y0 = Math.min(y0, b.y); y1 = Math.max(y1, b.y); }
    let best = null, bm = -1; for (let y = Math.max(76, y0 - 60); y <= Math.min(596, y1 + 60); y += 7) for (let x = Math.max(6, x0 - 60); x <= Math.min(354, x1 + 60); x += 7) { if (key(x, y) !== want) continue;
      let m = 1e9; for (const b of L) m = Math.min(m, Math.abs(Math.hypot(b.x - x, b.y - y) - R - b.r)); if (m > bm) { bm = m; best = { x, y }; } }
    snapTo.id = id; snapTo.g = G; return (snapTo.v = best || { x: p.x, y: p.y });
  }
  function targets(p) { const q = G.cfg.queue[G.cfg.taps - G.tapsLeft], R = q === V_WHITE ? RING.spark : RING.color;
    return G.bubbles.filter(b => b.alive && (q === V_WHITE || b.kind === RAINBOW || b.kind === SHADOW || b.kind === q) && (b.x - p.x) ** 2 + (b.y - p.y) ** 2 < (R + b.r) ** 2); }

  /* ---------- the picture: a crystal vault at night ---------- */
  function backdrop(im) {
    const key = im + '|' + cv.width + 'x' + cv.height; if (bgc.key === key) return bgc.c;
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const g = c.getContext('2d'), w = c.width, h = c.height, X = offX + W / 2 * scale, Y = offY + 310 * scale, u = scale, r = mulberry32(im ? 77 : 41);
    const bg = g.createRadialGradient(X, Y, 10 * u, X, Y, h * .72); (im ? ['#5a1026', '#26061a', '#0a0208'] : ['#3a2a8c', '#170f45', '#06041a']).forEach((q, i) => bg.addColorStop([0, .5, 1][i], q)); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';                      // light shafts from the heart of the crystal
    const N = im ? 24 : 18, cols = im ? ['#ff3b5c', '#ffb03a', '#ff5f2e'] : ['#7a5cff', '#3fa9ff', '#ff5fc4', '#48e0d0'];
    for (let i = 0; i < N; i++) { const a = i / N * 6.283 + r() * .12, sp = .035 + r() * .07, L = h * .8, lg = g.createRadialGradient(X, Y, 30 * u, X, Y, L), q = cols[i % cols.length]; lg.addColorStop(0, q + '55'); lg.addColorStop(.5, q + '1c'); lg.addColorStop(1, q + '00'); g.fillStyle = lg; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a - sp) * L, Y + Math.sin(a - sp) * L); g.lineTo(X + Math.cos(a + sp) * L, Y + Math.sin(a + sp) * L); g.closePath(); g.fill(); }
    for (let k = 0; k < 90; k++) { g.globalAlpha = .15 + r() * .6; g.fillStyle = r() < .3 ? cols[k % cols.length] : '#fff'; const z = (.4 + r() * 1.1) * u; g.fillRect(r() * w, r() * h, z, z); } g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {    // crystal walls left and right, in facets
      const y0 = (i - .5) / 8 * h, y1 = y0 + h / 8 * (1 + r() * .7), ex = side < 0 ? 0 : w, d = (16 + r() * 42) * u * -side, my = y0 + (y1 - y0) * (.3 + r() * .4), q = cols[i % cols.length];
      const tri = (pts, a) => { g.globalAlpha = a; g.beginPath(); pts.forEach((p, j) => g[j ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); g.fill(); };
      g.fillStyle = shade(q, -.55); tri([[ex, y0], [ex + d, my], [ex, my]], .75); g.fillStyle = shade(q, -.25); tri([[ex, my], [ex + d, my], [ex, y1]], .6); g.globalAlpha = .7; g.strokeStyle = shade(q, .5); g.lineWidth = 1 * u; g.beginPath(); g.moveTo(ex, y0); g.lineTo(ex + d, my); g.lineTo(ex, y1); g.stroke(); }
    const vg = g.createRadialGradient(X, Y, 130 * u, X, Y, h * .7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)'); g.globalAlpha = 1; g.fillStyle = vg; g.fillRect(0, 0, w, h);
    bgc = { key, c }; return c;
  }
  const hex = (x, y, r, a = 0) => { cx.beginPath(); for (let i = 0; i < 6; i++) { const q = a + i * 1.0472 + .5236; cx[i ? 'lineTo' : 'moveTo'](x + Math.cos(q) * r, y + Math.sin(q) * r); } cx.closePath(); };
  function under(g) {                            // drawn below rings and bubbles
    const im = g.cfg.imp, tt = SET.calm ? 0 : g.t, X = W / 2, Y = 310, beat = beatK();
    cx.lineWidth = 1;                             // the mandala: slow turning polygons
    for (let i = 0; i < 5; i++) { const n = im ? 3 : 6, r = 96 + i * 34 + beat * 4, a = tt * (.05 + i * .012) * (i % 2 ? -1 : 1) + i * .3; cx.globalAlpha = .2 - i * .025; cx.strokeStyle = im ? ['#ff5a6e', '#ffb84d'][i % 2] : ['#8f7bff', '#5fc8ff', '#ff8ad8'][i % 3];
      cx.beginPath(); for (let j = 0; j < n * 2; j++) { const q = a + j * 6.283 / (n * 2), rr = j % 2 ? r * .86 : r; cx[j ? 'lineTo' : 'moveTo'](X + Math.cos(q) * rr, Y + Math.sin(q) * rr); } cx.closePath(); cx.stroke(); }
    if (!motes) { const r = mulberry32(5); motes = Array.from({ length: 26 }, () => [r() * W, r() * H, r(), r() * 6.28]); }
    for (const m of motes) { const y = (m[1] - tt * (4 + m[2] * 9)) % (H + 20), yy = y < -10 ? y + H + 20 : y; cx.globalAlpha = .25 + .3 * Math.sin(tt + m[3]) ** 2; cx.fillStyle = im ? '#ffb27a' : '#cfe6ff'; const z = 1 + m[2] * 1.8; cx.save(); cx.translate(m[0] + Math.sin(tt * .4 + m[3]) * 8, yy); cx.rotate(.785 + tt * .3); cx.fillRect(-z / 2, -z / 2, z, z); cx.restore(); }
    cx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < sock.length; i++) { const s = sock[i], b = g.bubbles[i]; if (!b) continue;                                   // glass sockets: each lights up in the colour that burnt there
      if (!b.alive && !s.col) s.col = b.kind === RAINBOW ? '#ffffff' : b.kind === SHADOW ? '#ff2d55' : COLORS[b.kind]; if (s.col && s.k < 1) s.k = Math.min(1, s.k + .05);
      const win = solvedT ? Math.max(0, Math.min(1, (g.t - solvedT) * 2.2 - Math.hypot(s.x - X, s.y - Y) / 160)) : 0, col = s.col || (im ? '#ff8a7a' : '#a99bff');
      hex(s.x, s.y, 24.5); cx.globalAlpha = s.col ? .16 + .1 * s.k + .5 * win : .1; cx.fillStyle = win ? '#fff' : col; cx.fill(); cx.globalAlpha = s.col ? .75 : .3; cx.strokeStyle = win ? '#fff' : col; cx.lineWidth = s.col ? 1.4 : 1; cx.stroke();
      cx.globalAlpha = .18; cx.strokeStyle = '#fff'; cx.beginPath(); cx.moveTo(s.x - 21, s.y - 12); cx.lineTo(s.x, s.y - 24.5); cx.lineTo(s.x + 21, s.y - 12); cx.stroke();
      if (s.col) { cx.globalAlpha = .5 * s.k; cx.fillStyle = col; hex(s.x, s.y, 4, tt * .6 + i); cx.fill(); } }
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'lighter';
  }
  function over(g) {                             // the aim
    if (!aim || g.busy) return; const q = g.cfg.queue[g.cfg.taps - g.tapsLeft], R = q === V_WHITE ? RING.spark : RING.color, col = colOf(q), at = snapTo(aim), hit = targets(aim), bad = hit.some(b => b.kind === SHADOW);
    if (aim.sx == null) { aim.sx = at.x; aim.sy = at.y; } aim.sx += (at.x - aim.sx) * .35; aim.sy += (at.y - aim.sy) * .35; const ax = aim.sx, ay = aim.sy;
    cx.globalAlpha = .13; cx.fillStyle = col; cx.beginPath(); cx.arc(ax, ay, R, 0, 6.283); cx.fill(); cx.globalAlpha = 1; cx.strokeStyle = bad ? '#ff2d55' : col; cx.lineWidth = 2; cx.setLineDash([7, 5]); cx.lineDashOffset = -g.t * 20; cx.stroke(); cx.setLineDash([]);
    cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(ax - 7, ay); cx.lineTo(ax + 7, ay); cx.moveTo(ax, ay - 7); cx.lineTo(ax, ay + 7); cx.stroke();
    for (const b of hit) { cx.strokeStyle = b.kind === SHADOW ? '#ff2d55' : '#fff'; cx.lineWidth = 2.6; hex(b.x, b.y, 21); cx.stroke(); }
  }

  /* ---------- screens ---------- */
  function lobby() { hint(false);
    const s = st(), n = roomsDone(), all = n >= rooms(); $('vtSub').textContent = all ? (done(rooms()) ? t('vt_all') : t('vt_sub2')) : t('vt_sub');
    $('vtGrid').innerHTML = VAULT.slice(0, -1).map((d, i) => `<button class="vr ${done(i) ? 'done' : canPlay(i) ? 'cur' : 'lock'}" data-v="${i}" aria-label="${t('vt_room', { n: i + 1 })}"><b>${canPlay(i) || done(i) ? i + 1 : '🔒'}</b><span>${d.q.map(q => `<i style="background:${colOf(q)}"></i>`).join('')}</span></button>`).join('');
    const c = done(rooms()); $('vtImp').className = 'vimp ' + (c ? 'done' : all ? 'cur' : 'lock'); $('vtImp').innerHTML = `<b>${c ? '👑' : all ? '💀' : '🔒'} ${t('vt_imp')}</b><small>${c ? t('vt_imp_done') : all ? t('vt_imp_sub') : t('vt_imp_lock', { k: n, b: rooms() })}</small>`;
    if (!s.seen) { s.seen = true; save(); } $('trBar').classList.add('hide'); only('vault'); back(false);
  }
  function back(im) { hint(false); G = makeRound({ mode: 'attract', chapter: 11, seed: 3, n: 0, colors: 3, taps: 0, speed: 0 }); G.vt = { imp: im }; sock = []; }
  /* the card before every room: what to do, how the sparks work, and only the special bubbles that are on this board */
  function card(i, live) {
    const d = VAULT[i], has = f => d.b.some(f), im = imp(i), pic = id => `<img alt="" src="${legendIcon(id)}">`, em = x => `<span class="em">${x}</span>`, cs = [...new Set(d.q.filter(q => q !== V_WHITE))], rows = [];
    const add = (a, b) => rows.push(`<div>${a}<span>${b}</span></div>`);
    add(em('👆'), t('vt_h_aim')); add(`<span class="sqs">${cs.map(q => `<i style="background:${colOf(q)}"></i>`).join('')}</span>`, t('vt_h_color')); if (d.q.includes(V_WHITE)) add('<span class="sqs"><i style="background:#fff"></i></span>', t('vt_h_white'));
    add(em('⛓️'), t('hp_ring')); if (has(b => b[2] === SHADOW)) add(pic('shadow'), t('vt_h_shadow')); if (has(b => b[3])) add(pic('ice'), t('hp_ice'));
    if (has(b => b[2] >= 4 && b[2] <= 6)) { add(pic('gem'), t('hp_gem')); add(em('🎨'), t('hp_mix')); } if (has(b => b[2] === RAINBOW)) add(pic('rainbow'), t('hp_rainbow')); if (has(b => b[4])) add(pic('paint'), t('hp_paint'));
    if (has(b => b[7] >= 0)) add(pic('portal'), t('hp_portal')); if (has(b => b[5])) add(pic('lock'), t('hp_lock')); add(em(im ? '💀' : '↶'), t(im ? 'vt_h_noundo' : 'vt_h_undo'));
    showIntroCard({ chap: '🔮 ' + t('vt_name'), title: im ? t('vt_imp') : t('vt_room', { n: i + 1 }), how: rows.join(''), playKey: live ? 'resume' : 'play', backKey: 'vt_rooms_btn', back: lobby,
      goals: `<div><span>${t('vt_goal', { n: d.q.length })}</span></div><div class="sqrow"><span>${t('vt_order')}:</span>${d.q.map(q => `<i style="background:${colOf(q)}"></i>`).join('')}</div>`,
      play: () => { if (live) { only(null); bar(); } else start(i); } });
    if (!live) { $('trBar').classList.add('hide'); back(im); } $('intro').scrollTop = 0;
  }
  function enter(i) { if (!canPlay(i) && !done(i)) return; audioOn(); startMusic(); card(i); }
  function end() {
    const g = G, i = g.cfg.room, ok = !left(g) && !g.shadowPops, im = g.cfg.imp, first = ok && !done(i); if (first) { st().done[i] = 1; if (im) st().crown = todayNo(); save(); }
    fanfare(ok ? 3 : 0); const last = ok && !im && roomsDone() >= rooms();
    $('vrTitle').textContent = im ? '👑 ' + t('vt_imp') : '🔮 ' + t('vt_name') + ' · ' + t('vt_room', { n: i + 1 });
    $('vrBig').textContent = ok ? (im ? t('vt_imp_win') : t('vt_solved')) : t('vt_imp_fail'); $('vrSub').textContent = ok ? (im ? t('vt_all') : last ? t('vt_open_imp') : t('vt_prog', { k: roomsDone(), b: rooms() })) : g.shadowPops ? t('vt_shadow') : t('vt_short', { n: left(g) });
    $('vrCard').classList.toggle('hide', !(ok && im)); $('vrShare').classList.toggle('hide', !(ok && im));
    if (ok && im) CARD.show($('vrCard'), { tag: '🔮 ' + t('vt_name'), big: t('vt_imp'), sub: '✓ ' + t('vt_solved'), icon: '👑', bg: ['#4a0f2a', '#0a0208'], tint: '#a3173f', stats: [[rooms() + 1 + '/' + (rooms() + 1), '🔮 ' + t('vt_rooms')], [totalStars(), '★'], [st().tries, '🎯 ' + t('vt_tries')]] },
      `Huebang 👑 ${t('vt_imp')} ✓\n🔮 ${rooms() + 1}/${rooms() + 1} · ★ ${totalStars()}\n${t('sc_beat')} ${SITE}`);
    let nx = -1; for (let j = 0; j <= rooms(); j++) if (!done(j) && canPlay(j)) { nx = j; break; }
    $('vrGo').textContent = !ok ? t('try_again') : nx < 0 ? t('vt_name') : imp(nx) ? '💀 ' + t('vt_imp') : t('vt_next'); $('vrGo').onclick = () => !ok ? start(i) : nx < 0 ? lobby() : card(nx);
    only('vaultres'); if (ok) confetti($('vaultres'), im ? 110 : 44);
  }
  function mapBand() {                           // the card at the very top of the level map
    const o = open(); return `<button class="${o ? 'rb' : 'sec'} fbtn" data-vault="1">${o ? t('play') : '🔒'}</button><b>🔮 ${t('vt_name')}</b><span class="small">${o ? t('vt_sub') : t('vt_lock', { n: LAST_LEVEL, s: VAULT_STARS })}</span>` +
      (o ? `<span class="small">${t('vt_prog', { k: roomsDone(), b: rooms() })}</span>` : `<div class="bar"><i style="width:${Math.round(Math.min(1, (cleared() / LAST_LEVEL + Math.min(1, totalStars() / VAULT_STARS)) / 2) * 100)}%"></i></div><span class="small">✓ ${cleared()} / ${LAST_LEVEL} · ★ ${Math.min(totalStars(), VAULT_STARS)} / ${VAULT_STARS}</span>`);
  }
  function wire() {
    cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    $('trAsk').onclick = () => { if (!G.busy && !G.over) card(idx, true); }; $('trUndo').onclick = undo; $('trRe').onclick = () => { if (!G.busy && !G.over) start(idx); };
    $('vtGrid').addEventListener('click', e => { const b = e.target.closest('.vr'); if (b) enter(+b.dataset.v); }); $('vtImp').onclick = () => enter(rooms());
    $('vtBack').onclick = menu; $('vrBack').onclick = lobby; $('bVault').onclick = () => { audioOn(); startMusic(); lobby(); }; $('vrShare').onclick = () => CARD.send($('vrShare'), t('share_result'));
    if (location.hash === '#kasa') { preview = true; S.vault = { done: {}, tries: 0, seen: true }; }                                  // try-out link: opens the vault without touching the saved game
  }
  return { open, start, undo, fire, resolved, hud, down, backdrop, under, over, lobby, card, end, mapBand, wire, bar, left, imp, get preview() { return preview; }, crown: () => done(rooms()), clearAim: () => { aim = null; } };
})();
