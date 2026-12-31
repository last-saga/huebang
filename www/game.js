"use strict";
/* =====================================================================
   Huebang — one-tap colour chain puzzle
   Engine, levels, modes and UI. Plain script, no build step.
   ===================================================================== */

/* ---------- constants ---------- */
const W = 360, H = 640;                      // logical field, scaled to the screen
const DT = 1 / 60;                           // fixed physics step: identical results on every device
// kinds: 0-2 primaries, 3 rainbow, 4-6 mixed gems (purple, green, orange), 7 shadow
const RAINBOW = 3, SHADOW = 7;
const COLORS = ['#ff4d6d', '#3fa9ff', '#ffd23f', '#ffffff', '#b46bff', '#36d68a', '#ff9a3c', '#1c1830'];
const EMOJI = ['🟥', '🟦', '🟨', '🌈', '🟪', '🟩', '🟧', '🖤'];
const NAMES = ['red', 'blue', 'yellow', 'rainbow', 'purple', 'green', 'orange', 'shadow'];
const PARENTS = { 4: [0, 1], 5: [1, 2], 6: [0, 2] };
const isPrimary = k => k === 0 || k === 1 || k === 2;
const isColour = k => k <= 2 || (k >= 4 && k <= 6);
const mixOf = (a, b) => (a + b === 1 ? 4 : a + b === 3 ? 5 : 6);
const LAUNCH = Date.UTC(2026, 11, 18);       // Daily #1 = 18 Dec 2026
const RING = { spark: 36, color: 54, rainbow: 86, mix: 44, paint: 84, bomb: 128 };
const MIX_DEPTH = 0.6;
const T_GROW = 0.28, T_HOLD = 0.75, T_SHRINK = 0.3, T_RING = T_GROW + T_HOLD + T_SHRINK;
const PENTA = [0, 2, 4, 7, 9];
const SAVE = 'huebang.v2.';
let ringSeq = 0;

/* ---------- storage (safe in incognito, portals and sandboxed frames) ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(SAVE + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) {
    const val = JSON.stringify(v);
    try { localStorage.setItem(SAVE + k, val); } catch (e) {}
    try { const P = nativePlugin('Preferences'); if (P) P.set({ key: SAVE + k, value: val }).catch(() => {}); } catch (e) {}   // durable copy in the app
  }
};
function nativePlugin(name) { const c = window.Capacitor; return c && c.isNativePlatform && c.isNativePlatform() && c.Plugins ? c.Plugins[name] : null; }
/* inside the app: if the OS cleared WebView storage, restore the save from Preferences once */
(function restoreSave() {
  const P = nativePlugin('Preferences'); if (!P) return;
  let empty = true; try { empty = localStorage.getItem(SAVE + 'stars') == null && localStorage.getItem(SAVE + 'streak') == null; } catch (e) {}
  if (!empty) return;
  P.keys().then(r => { const ks = (r.keys || []).filter(k => k.startsWith(SAVE)); if (!ks.some(k => k === SAVE + 'stars' || k === SAVE + 'streak')) return;   // nothing worth restoring (e.g. right after a reset)
    return Promise.all(ks.map(k => P.get({ key: k }).then(x => { try { localStorage.setItem(k, x.value); } catch (e) {} }))).then(() => location.reload());
  }).catch(() => {});
})();
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function todayNo() {
  const n = new Date(); const local = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  return Math.max(1, Math.floor((local - LAUNCH) / 86400000) + 1);
}

/* ---------- settings ---------- */
const SET = Object.assign({ sound: true, music: true, haptics: true, symbols: true, calm: false, style: 'chip' }, store.get('settings', {}));
function saveSettings() { store.set('settings', SET); try { document.body.classList.toggle('calm', !!SET.calm); } catch (e) {} }

/* ---------- chapters ---------- */
const CHAPTERS = [
  { name: 'First Light', icon: '✨', from: 1, to: 10, tint: '#2a2c6e', bg: ['#17183a', '#0b0d1f'], blurb: 'Spark, colours and rainbows',
    key: 0, flow: { rainbow: .045 } },
  { name: 'Mix Lab', icon: '🎨', from: 11, to: 30, tint: '#3b2466', bg: ['#21163c', '#0c0b1d'], blurb: 'Cross two rings to make a new colour',
    key: 3, flow: { rainbow: .04, gem: .2 } },
  { name: 'Ice Cave', icon: '🧊', from: 31, to: 55, tint: '#163a5c', bg: ['#0f2a40', '#07131f'], blurb: 'Frozen bubbles need two hits',
    key: 5, flow: { rainbow: .04, gem: .12, ice: .22 } },
  { name: 'Paint Market', icon: '🖌️', from: 56, to: 80, tint: '#4a2a3a', bg: ['#2d1626', '#120911'], blurb: 'Paint bubbles recolour their neighbours',
    key: 7, flow: { rainbow: .035, gem: .12, paint: .07 } },
  { name: 'Shadow Garden', icon: '🌑', from: 81, to: 105, tint: '#26233a', bg: ['#17152a', '#07060d'], blurb: 'Black bubbles cost you: steer around them',
    key: 2, flow: { rainbow: .04, gem: .1, shadow: .09 } },
  { name: 'Magnet Works', icon: '🧲', from: 106, to: 130, tint: '#3d3416', bg: ['#2a2410', '#0f0d06'], blurb: 'Magnets pull bubbles into clusters',
    key: 9, flow: { rainbow: .035, gem: .12, magnet: .06 } },
  { name: 'Still Water', icon: '💧', from: 131, to: 150, tint: '#123f3a', bg: ['#0c2a28', '#05100f'], blurb: 'Nothing moves. Find the perfect tap',
    key: 4, flow: { rainbow: .03, gem: .14, still: true } },
  { name: 'Portal Park', icon: '🌀', from: 151, to: 180, tint: '#22306a', bg: ['#141f48', '#070b1c'], blurb: 'Twin bubbles pop together, wherever they are',
    key: 6, flow: { rainbow: .04, gem: .12 } },
  { name: 'Chameleon Grove', icon: '🦎', from: 181, to: 210, tint: '#1f4a2a', bg: ['#12301b', '#060f08'], blurb: 'Chameleons change colour. Time your tap',
    key: 1, flow: { rainbow: .04, gem: .12, cham: .14 } },
  { name: 'Whirlwind Bay', icon: '🌪️', from: 211, to: 240, tint: '#1d4a56', bg: ['#10303a', '#051215'], blurb: 'The wind spins every bubble round the board',
    key: 8, flow: { rainbow: .04, gem: .1, wind: true } },
  { name: 'Lock Tower', icon: '🔐', from: 241, to: 270, tint: '#4a3a1a', bg: ['#2e2410', '#100c05'], blurb: 'Pop the key first to open every lock',
    key: 11, flow: { rainbow: .04, gem: .1, ice: .1 } },
  { name: 'Prism Peak', icon: '👑', from: 271, to: 300, tint: '#4a1f4a', bg: ['#2e1230', '#0f0610'], blurb: 'Everything you have learned, all at once',
    key: 3, flow: { rainbow: .04, gem: .14, ice: .08, cham: .06, wind: true } }
];
const LAST_LEVEL = 300;
const chapterOf = L => CHAPTERS.find(c => L >= c.from && L <= c.to) || CHAPTERS[0];
// rhythm inside every chapter (after Royal Match): teach, easy run, HARD spikes, a SUPER HARD one, then a victory-lap finale
function levelRole(L) {
  const ch = chapterOf(L), ci = CHAPTERS.indexOf(ch), idx = L - ch.from, len = ch.to - ch.from + 1;
  if (L === ch.to) return 'finale';
  if (idx < 3) return 'teach';
  if (ci >= 1 && L >= 30 && idx === len - 2) return 'super';
  if (ci >= 1 && L >= 30 && (idx === 8 || idx === 15 || (len >= 30 && idx === 22))) return 'hard';
  return idx % 4 === 3 ? 'medium' : 'easy';
}
const isGift = L => levelRole(L) === 'finale';
const isHard = L => { const r = levelRole(L); return r === 'hard' || r === 'super'; };

/* ---------- level generator (deterministic) ---------- */
const MAIN_CYCLE = [
  ['pop', 'pop', 'pop', 'chain', 'pop', 'red', 'chain', 'pop', 'blue', 'pop'],
  ['mixes', 'gems', 'pop', 'gems', 'chain', 'mixes', 'pop'],
  ['ice', 'pop', 'ice', 'chain', 'ice', 'gems'],
  ['paint', 'pop', 'chain', 'paint', 'gems'],
  ['pop', 'chain', 'pop', 'gems'],
  ['chain', 'pop', 'chain', 'gems', 'pop'],
  ['pop', 'pop', 'chain', 'pop'],
  ['portals', 'pop', 'chain', 'portals', 'gems'],
  ['pop', 'chain', 'gems', 'pop'],
  ['chain', 'pop', 'chain', 'gems'],
  ['locks', 'pop', 'chain', 'locks', 'gems'],
  ['chain', 'pop', 'gems', 'chain', 'pop']
];
const STAR1 = [null, 'gems', 'ice', 'paint', 'clean', 'chain', 'clear', 'gems', 'chain', 'pop', 'chain', 'gems'];
function genLevel(L) {
  const ci = CHAPTERS.indexOf(chapterOf(L)), ch = CHAPTERS[ci], idx = L - ch.from, len = ch.to - ch.from + 1;
  const role = levelRole(L), gift = role === 'finale', hard = role === 'hard' || role === 'super', finale = gift, r = mulberry32(L * 2654435761 >>> 0);
  const prog = idx / Math.max(1, len - 1);
  const c = { level: L, chapter: ci, seed: (L * 7919 + 1013) >>> 0, colors: 3, rainbows: 3, gems: 0, ice: 0, paint: 0, shadow: 0,
    magnet: 0, taps: 2, speed: 0, n: 0, still: false, portals: 0, cham: 0, locks: 0, keys: 0, wind: 0, hard, gift, role };
  c.n = Math.round(Math.min(58, 38 + ci * 2 + prog * 8 + (hard ? 4 : 0)));
  c.speed = Math.min(30, 18 + ci * 1.4 + prog * 4);
  if (ci === 0) {                                     // First Light: a gentle staircase
    c.n = [42, 44, 42, 42, 34, 34, 36, 38, 38, 44][idx];
    c.colors = L <= 2 ? 1 : L <= 4 ? 2 : 3; c.rainbows = L <= 2 ? 0 : L <= 4 ? 2 : L === 10 ? 4 : 2 + (L >= 8 ? 1 : 0);
    c.taps = L <= 4 ? 1 : L === 10 ? 1 : 2; c.speed = [16, 18, 18, 20, 22, 22, 22, 22, 23, 20][idx];
  }
  if (ci >= 1) c.gems = Math.round(ci === 1 ? 3 + prog * 7 : 4 + r() * 4);
  if (ci === 2) c.ice = Math.round(5 + prog * 13); else if (ci > 2) c.ice = Math.round(r() * 5);
  if (ci === 3) c.paint = Math.round(2 + prog * 3); else if (ci > 3 && ci < 6) c.paint = r() < .5 ? 1 : 0;
  if (ci === 4) c.shadow = gift ? 2 : Math.round(2 + prog * 4); else if (ci === 5) c.shadow = Math.round(1 + r() * 2);
  if (ci === 5) c.magnet = Math.round(2 + prog * 2);
  if (ci === 6) { c.still = true; c.speed = 0; c.n = Math.round(30 + prog * 14); c.taps = idx < 5 ? 1 : 2; c.ice = Math.round(r() * 4);
    c.shadow = idx > 8 ? Math.round(1 + r() * 3) : 0; c.gems = Math.round(4 + prog * 5); }
  if (ci > 0) c.rainbows = hard ? 2 : 3 + (r() < .4 ? 1 : 0);
  if (ci >= 1 && ci < 6) c.taps = role === 'teach' || role === 'easy' ? 2 : 3;           // few taps: every one has to count
  if (ci === 6) c.taps = 2;
  if (ci >= 1) c.n = Math.round(Math.min(64, c.n + (c.taps - 2) * 4));
  if (ci >= 7) {                                       // worlds 8-12: big boards, five or six taps, a new rule each
    c.n = Math.round(Math.min(68, 50 + prog * 12 + (hard ? 4 : 0))); c.speed = Math.min(30, 21 + prog * 5);
    c.taps = role === 'teach' || role === 'easy' ? 3 : 4;
    c.gems = Math.round(5 + r() * 5); c.ice = Math.round(r() * 4); c.paint = r() < .3 ? 1 : 0;
    c.shadow = r() < .4 ? Math.round(1 + r() * 2) : 0; c.magnet = r() < .3 ? 1 : 0;
    if (ci === 7) c.portals = Math.round(2 + prog * 3);
    if (ci === 8) c.cham = Math.round(4 + prog * 8);
    if (ci === 9) c.wind = (L % 2 ? 1 : -1) * (.6 + prog * .6);
    if (ci === 10) { c.locks = Math.round(5 + prog * 9); c.keys = r() < .4 ? 2 : 1; }
    if (ci === 11) { c.portals = r() < .5 ? 2 : 0; c.cham = r() < .5 ? 5 : 0; c.locks = r() < .4 ? 6 : 0; c.keys = c.locks ? 1 : 0; c.wind = r() < .3 ? .7 : 0; }
  }
  if (finale) { c.taps = ci >= 7 ? 4 : 3; c.rainbows += 2; c.n = Math.min(ci >= 7 ? 70 : 64, c.n + 8); }        // victory lap: a big, generous spectacle
  if (hard) c.speed += 3;
  if (role === 'super') { c.speed += 3; c.rainbows = Math.max(1, c.rainbows - 1); }
  // formations: about one level in three starts in a shape that moves as a shape, so the board can be read at a glance
  if (ci !== 6 && L > 4 && role !== 'teach') {
    const k = idx % 6;
    if (k === 1 || k === 4) c.layout = LAYOUTS[(ci * 2 + Math.floor(idx / 6) * 2 + (k === 4 ? 1 : 0)) % LAYOUTS.length];
    if (ci > 0 && idx % 10 === 6 && (role === 'easy' || role === 'medium')) {       // puzzle levels: nothing moves, the answer is in the picture
      c.puzzle = true; c.still = true; c.speed = 0; c.wind = 0; c.layout = PUZZLE_LAYOUTS[(ci + Math.floor(idx / 10)) % PUZZLE_LAYOUTS.length]; }
  }
  const cyc = MAIN_CYCLE[ci]; const main = hard ? (idx % 2 ? 'chain' : 'pop') : cyc[idx % cyc.length];   // spikes test the core skill
  if (ci === 0) {
    const s1 = idx % 2 ? 'chain' : 'pop', s2 = c.rainbows ? 'rainbows' : main === 'chain' ? 'pop' : 'chain';
    c.kinds = [main, s1 === main ? (main === 'pop' ? 'chain' : 'pop') : s1, s2];
  } else {                                             // one core goal, one goal from the world's own rule or a rotating extra, one counter-goal
    const core = ['red', 'blue'].includes(main) || !['pop', 'chain'].includes(main) ? (idx % 2 ? 'chain' : 'pop') : main;
    const own = { 1: 'mixes', 2: c.ice >= 3 ? 'ice' : null, 3: c.paint ? 'paint' : null, 7: c.portals ? 'portals' : null, 10: c.locks ? 'locks' : null }[ci];
    const extra = ['gems', NAMES[(ci + Math.floor(idx / 6)) % 3], 'rainbows', 'gems', 'mixes', NAMES[(ci + Math.floor(idx / 6) + 1) % 3]][idx % 6];
    const second = own && idx % 2 === 0 ? own : extra === 'rainbows' && c.rainbows < 3 ? 'gems' : extra;
    c.kinds = [core, second, core === 'pop' ? 'chain' : 'pop'];
  }
  return c;
}
const LAYOUTS = ['clusters', 'rows', 'ring', 'halves', 'spiral'], PUZZLE_LAYOUTS = ['grid', 'ring', 'clusters', 'rows', 'spiral'];
/* where the bubbles of a formation start, and how each one moves: [x, y, motion] with motion = {vx, vy} | {lane} | {orb} */
function layoutPos(cfg, n, rnd) {
  const out = [], sp = cfg.still ? 0 : cfg.speed, cxm = W / 2, cym = 330, kind = cfg.layout;
  const far = (x, y, d) => out.every(p => (p.x - x) ** 2 + (p.y - y) ** 2 >= d * d);
  const put = (gen, m) => { let x, y, tries = 0; do { [x, y] = gen(); tries++; } while (tries < 50 && !far(x, y, 26));
    out.push(Object.assign({ x: Math.max(22, Math.min(W - 22, x)), y: Math.max(98, Math.min(H - 60, y)) }, m)); };
  if (kind === 'clusters' || kind === 'halves') {
    const cs = [];
    if (kind === 'halves') { const vert = rnd() < .5;
      cs.push(vert ? { x: cxm, y: 190, rx: 130, ry: 70, vx: sp * .5, vy: 0 } : { x: 95, y: cym, rx: 62, ry: 190, vx: 0, vy: sp * .5 },
        vert ? { x: cxm, y: 470, rx: 130, ry: 70, vx: -sp * .5, vy: 0 } : { x: 265, y: cym, rx: 62, ry: 190, vx: 0, vy: -sp * .5 }); }
    else { const k = 4 + Math.floor(rnd() * 3); let guard = 0;
      while (cs.length < k && guard++ < 400) { const x = 62 + rnd() * (W - 124), y = 150 + rnd() * (H - 300);
        if (cs.every(c => (c.x - x) ** 2 + (c.y - y) ** 2 > 104 * 104)) { const a = rnd() * 6.283; cs.push({ x, y, rx: 50, ry: 50, vx: Math.cos(a) * sp * .5, vy: Math.sin(a) * sp * .5 }); } } }
    for (let i = 0; i < n; i++) { const c = cs[i % cs.length];
      put(() => { const a = rnd() * 6.283, d = Math.sqrt(rnd()); return [c.x + Math.cos(a) * d * c.rx, c.y + Math.sin(a) * d * c.ry]; },
        { vx: c.vx + (rnd() - .5) * sp * .12, vy: c.vy + (rnd() - .5) * sp * .12 }); }
  } else if (kind === 'rows') {                     // conveyor belts: thick bands, two braided lines each, neighbours running opposite ways
    const bands = n > 52 ? 4 : 3, y0 = bands === 4 ? 150 : 170, dy = bands === 4 ? 120 : 160, per = Math.ceil(n / (bands * 2));
    for (let i = 0; i < n; i++) { const l = i % (bands * 2), band = l >> 1, sub = l & 1, j = Math.floor(i / (bands * 2)), ly = y0 + band * dy + (sub ? 15 : -15);
      put(() => [(j + (sub ? .75 : .25) + (rnd() - .5) * .3) * W / per, ly + (rnd() - .5) * 6], { lane: ly, lv: (band % 2 ? -1 : 1) * sp * .75 }); }
  } else if (kind === 'ring') {
    const rings = n > 48 ? [[62, .2], [112, .33], [158, .47]] : [[78, .38], [142, .62]]; let i = 0;
    rings.forEach(([R, share], ri) => { const m = ri === rings.length - 1 ? n - i : Math.round(n * share), a0 = rnd() * 6.283;
      for (let j = 0; j < m; j++, i++) put(() => { const a = a0 + (j + (rnd() - .5) * .3) * 6.283 / m; return [cxm + Math.cos(a) * R, cym + Math.sin(a) * R]; },
        { orb: { R, w: (ri % 2 ? -1 : 1) * sp * .7 / R } }); });
  } else if (kind === 'spiral') {
    const turns = 2.6, dir = rnd() < .5 ? 1 : -1;
    for (let i = 0; i < n; i++) { const k = (i + .5) / n, R = 26 + Math.sqrt(k) * 138, a = dir * Math.sqrt(k) * turns * 6.283;
      put(() => [cxm + Math.cos(a) * R + (rnd() - .5) * 6, cym + Math.sin(a) * R + (rnd() - .5) * 6], { orb: { R, w: dir * sp * .0045 } }); }
  } else {                                           // grid: a loose honeycomb with holes
    const cells = []; for (let row = 0; row < 12; row++) for (let col = 0; col < 8; col++) cells.push([34 + col * 42 + (row % 2 ? 21 : 0), 122 + row * 39]);
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    for (let i = 0; i < n; i++) { const c = cells[i % cells.length]; put(() => [c[0] + (rnd() - .5) * 4, c[1] + (rnd() - .5) * 4], { vx: 0, vy: 0 }); }
  }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }   // specials land anywhere in the shape
  return out;
}
const LEVEL_TARGETS = /*TARGETS*/{"1":[{"t":"pop","n":17},{"t":"chain","n":17},{"t":"red","n":17},{"t":"score","n":[357,446]}],"2":[{"t":"pop","n":20},{"t":"chain","n":20},{"t":"red","n":20},{"t":"score","n":[492,615]}],"3":[{"t":"pop","n":5},{"t":"chain","n":5},{"t":"mixes","n":1},{"t":"score","n":[40,50]}],"4":[{"t":"chain","n":12},{"t":"pop","n":12},{"t":"mixes","n":1},{"t":"score","n":[120,230]}],"5":[{"t":"pop","n":23},{"t":"chain","n":9},{"t":"rainbows","n":1},{"t":"score","n":[119,132]}],"6":[{"t":"red","n":4},{"t":"chain","n":11},{"t":"rainbows","n":2},{"t":"score","n":[256,282]}],"7":[{"t":"chain","n":6},{"t":"pop","n":9},{"t":"mixes","n":2},{"t":"score","n":[64,129]}],"8":[{"t":"pop","n":37},{"t":"chain","n":30},{"t":"rainbows","n":3},{"t":"score","n":[568,634]}],"9":[{"t":"blue","n":2},{"t":"pop","n":15},{"t":"chain","n":8},{"t":"score","n":[119,147]}],"10":[{"t":"pop","n":45},{"t":"chain","n":20},{"t":"rainbows","n":6},{"t":"score","n":[869,957]}],"11":[{"t":"pop","n":13},{"t":"mixes","n":1},{"t":"chain","n":5},{"t":"score","n":[103,162]}],"12":[{"t":"chain","n":11},{"t":"blue","n":1},{"t":"pop","n":22},{"t":"score","n":[191,321]}],"13":[{"t":"pop","n":15},{"t":"mixes","n":3},{"t":"chain","n":11},{"t":"score","n":[414,456]}],"14":[{"t":"chain","n":13},{"t":"gems","n":2},{"t":"pop","n":30},{"t":"score","n":[214,236]}],"15":[{"t":"chain","n":21},{"t":"mixes","n":6},{"t":"pop","n":27},{"t":"score","n":[535,589]}],"16":[{"t":"chain","n":11},{"t":"yellow","n":5},{"t":"pop","n":20},{"t":"score","n":[161,189]}],"17":[{"t":"pop","n":43},{"t":"mixes","n":12},{"t":"chain","n":34},{"t":"score","n":[640,864]}],"18":[{"t":"chain","n":38},{"t":"yellow","n":14},{"t":"pop","n":45},{"t":"score","n":[772,950]}],"19":[{"t":"pop","n":21},{"t":"mixes","n":3},{"t":"chain","n":14},{"t":"score","n":[198,276]}],"20":[{"t":"pop","n":18},{"t":"gems","n":2},{"t":"chain","n":9},{"t":"score","n":[115,195]}],"21":[{"t":"pop","n":33},{"t":"mixes","n":8},{"t":"chain","n":18},{"t":"score","n":[294,324]}],"22":[{"t":"chain","n":13},{"t":"red","n":8},{"t":"pop","n":28},{"t":"score","n":[559,722]}],"23":[{"t":"pop","n":31},{"t":"mixes","n":4},{"t":"chain","n":17},{"t":"score","n":[291,322]}],"24":[{"t":"pop","n":19},{"t":"red","n":2},{"t":"chain","n":14},{"t":"score","n":[171,211]}],"25":[{"t":"pop","n":30},{"t":"mixes","n":6},{"t":"chain","n":25},{"t":"score","n":[374,412]}],"26":[{"t":"chain","n":13},{"t":"gems","n":4},{"t":"pop","n":21},{"t":"score","n":[272,344]}],"27":[{"t":"pop","n":47},{"t":"mixes","n":10},{"t":"chain","n":35},{"t":"score","n":[634,698]}],"28":[{"t":"chain","n":10},{"t":"blue","n":4},{"t":"pop","n":14},{"t":"score","n":[289,324]}],"29":[{"t":"chain","n":13},{"t":"mixes","n":2},{"t":"pop","n":21},{"t":"score","n":[415,532]}],"30":[{"t":"chain","n":30},{"t":"blue","n":12},{"t":"pop","n":60},{"t":"score","n":[845,930]}],"31":[{"t":"pop","n":7},{"t":"ice","n":1},{"t":"chain","n":6},{"t":"score","n":[501,821]}],"32":[{"t":"pop","n":13},{"t":"yellow","n":3},{"t":"chain","n":7},{"t":"score","n":[76,157]}],"33":[{"t":"pop","n":12},{"t":"ice","n":1},{"t":"chain","n":8},{"t":"score","n":[122,144]}],"34":[{"t":"chain","n":12},{"t":"gems","n":3},{"t":"pop","n":31},{"t":"score","n":[197,217]}],"35":[{"t":"pop","n":37},{"t":"ice","n":5},{"t":"chain","n":24},{"t":"score","n":[582,641]}],"36":[{"t":"chain","n":8},{"t":"red","n":6},{"t":"pop","n":11},{"t":"score","n":[543,606]}],"37":[{"t":"pop","n":43},{"t":"ice","n":7},{"t":"chain","n":39},{"t":"score","n":[909,1036]}],"38":[{"t":"pop","n":29},{"t":"red","n":7},{"t":"chain","n":13},{"t":"score","n":[180,216]}],"39":[{"t":"pop","n":13},{"t":"ice","n":1},{"t":"chain","n":6},{"t":"score","n":[157,216]}],"40":[{"t":"chain","n":11},{"t":"gems","n":1},{"t":"pop","n":13},{"t":"score","n":[88,126]}],"41":[{"t":"pop","n":42},{"t":"ice","n":8},{"t":"chain","n":38},{"t":"score","n":[749,825]}],"42":[{"t":"chain","n":10},{"t":"blue","n":7},{"t":"pop","n":23},{"t":"score","n":[134,242]}],"43":[{"t":"pop","n":28},{"t":"ice","n":6},{"t":"chain","n":22},{"t":"score","n":[366,406]}],"44":[{"t":"pop","n":40},{"t":"blue","n":13},{"t":"chain","n":38},{"t":"score","n":[750,826]}],"45":[{"t":"pop","n":28},{"t":"ice","n":6},{"t":"chain","n":26},{"t":"score","n":[414,456]}],"46":[{"t":"chain","n":15},{"t":"gems","n":2},{"t":"pop","n":30},{"t":"score","n":[303,335]}],"47":[{"t":"pop","n":24},{"t":"ice","n":2},{"t":"chain","n":12},{"t":"score","n":[149,164]}],"48":[{"t":"chain","n":9},{"t":"yellow","n":2},{"t":"pop","n":14},{"t":"score","n":[106,119]}],"49":[{"t":"pop","n":25},{"t":"ice","n":5},{"t":"chain","n":22},{"t":"score","n":[281,310]}],"50":[{"t":"pop","n":41},{"t":"yellow","n":9},{"t":"chain","n":19},{"t":"score","n":[1252,1378]}],"51":[{"t":"pop","n":18},{"t":"ice","n":4},{"t":"chain","n":9},{"t":"score","n":[225,256]}],"52":[{"t":"chain","n":13},{"t":"gems","n":1},{"t":"pop","n":23},{"t":"score","n":[174,192]}],"53":[{"t":"pop","n":21},{"t":"ice","n":7},{"t":"chain","n":12},{"t":"score","n":[120,175]}],"54":[{"t":"chain","n":12},{"t":"red","n":10},{"t":"pop","n":22},{"t":"score","n":[154,176]}],"55":[{"t":"pop","n":37},{"t":"ice","n":7},{"t":"chain","n":16},{"t":"score","n":[922,1127]}],"56":[{"t":"pop","n":17},{"t":"gems","n":1},{"t":"chain","n":13},{"t":"score","n":[243,268]}],"57":[{"t":"pop","n":20},{"t":"red","n":3},{"t":"chain","n":15},{"t":"score","n":[202,410]}],"58":[{"t":"chain","n":10},{"t":"gems","n":1},{"t":"pop","n":20},{"t":"score","n":[153,190]}],"59":[{"t":"chain","n":20},{"t":"gems","n":3},{"t":"pop","n":39},{"t":"score","n":[495,545]}],"60":[{"t":"pop","n":44},{"t":"paint","n":8},{"t":"chain","n":43},{"t":"score","n":[900,991]}],"61":[{"t":"chain","n":15},{"t":"blue","n":5},{"t":"pop","n":25},{"t":"score","n":[232,274]}],"62":[{"t":"pop","n":31},{"t":"paint","n":2},{"t":"chain","n":13},{"t":"score","n":[191,214]}],"63":[{"t":"chain","n":25},{"t":"blue","n":13},{"t":"pop","n":43},{"t":"score","n":[444,489]}],"64":[{"t":"pop","n":24},{"t":"paint","n":6},{"t":"chain","n":10},{"t":"score","n":[178,196]}],"65":[{"t":"chain","n":29},{"t":"gems","n":2},{"t":"pop","n":36},{"t":"score","n":[534,588]}],"66":[{"t":"pop","n":45},{"t":"paint","n":8},{"t":"chain","n":35},{"t":"score","n":[695,765]}],"67":[{"t":"pop","n":35},{"t":"yellow","n":12},{"t":"chain","n":14},{"t":"score","n":[480,626]}],"68":[{"t":"chain","n":8},{"t":"paint","n":7},{"t":"pop","n":14},{"t":"score","n":[345,454]}],"69":[{"t":"chain","n":38},{"t":"yellow","n":16},{"t":"pop","n":48},{"t":"score","n":[724,797]}],"70":[{"t":"pop","n":28},{"t":"paint","n":5},{"t":"chain","n":18},{"t":"score","n":[865,952]}],"71":[{"t":"chain","n":29},{"t":"gems","n":3},{"t":"pop","n":42},{"t":"score","n":[582,769]}],"72":[{"t":"pop","n":49},{"t":"paint","n":20},{"t":"chain","n":49},{"t":"score","n":[1114,1226]}],"73":[{"t":"chain","n":25},{"t":"red","n":18},{"t":"pop","n":29},{"t":"score","n":[372,412]}],"74":[{"t":"pop","n":27},{"t":"paint","n":8},{"t":"chain","n":14},{"t":"score","n":[1159,1275]}],"75":[{"t":"chain","n":50},{"t":"red","n":6},{"t":"pop","n":56},{"t":"score","n":[1306,1437]}],"76":[{"t":"pop","n":28},{"t":"paint","n":8},{"t":"chain","n":20},{"t":"score","n":[469,544]}],"77":[{"t":"pop","n":35},{"t":"gems","n":2},{"t":"chain","n":18},{"t":"score","n":[310,342]}],"78":[{"t":"chain","n":21},{"t":"paint","n":3},{"t":"pop","n":27},{"t":"score","n":[309,471]}],"79":[{"t":"chain","n":16},{"t":"blue","n":13},{"t":"pop","n":41},{"t":"score","n":[431,553]}],"80":[{"t":"pop","n":46},{"t":"paint","n":4},{"t":"chain","n":27},{"t":"score","n":[769,1268]}],"81":[{"t":"pop","n":18},{"t":"gems","n":2},{"t":"chain","n":12},{"t":"score","n":[166,272]}],"82":[{"t":"chain","n":8},{"t":"blue","n":4},{"t":"pop","n":15},{"t":"score","n":[86,144]}],"83":[{"t":"pop","n":20},{"t":"rainbows","n":2},{"t":"chain","n":16},{"t":"score","n":[171,190]}],"84":[{"t":"chain","n":17},{"t":"gems","n":5},{"t":"pop","n":38},{"t":"score","n":[325,378]}],"85":[{"t":"pop","n":40},{"t":"mixes","n":8},{"t":"chain","n":35},{"t":"score","n":[720,793]}],"86":[{"t":"chain","n":8},{"t":"yellow","n":4},{"t":"pop","n":14},{"t":"score","n":[62,98]}],"87":[{"t":"pop","n":28},{"t":"gems","n":2},{"t":"chain","n":22},{"t":"score","n":[512,564]}],"88":[{"t":"chain","n":49},{"t":"yellow","n":16},{"t":"pop","n":49},{"t":"score","n":[1094,1204]}],"89":[{"t":"pop","n":32},{"t":"gems","n":4},{"t":"chain","n":14},{"t":"score","n":[211,283]}],"90":[{"t":"chain","n":21},{"t":"gems","n":3},{"t":"pop","n":31},{"t":"score","n":[243,268]}],"91":[{"t":"pop","n":24},{"t":"mixes","n":4},{"t":"chain","n":13},{"t":"score","n":[176,209]}],"92":[{"t":"chain","n":20},{"t":"red","n":6},{"t":"pop","n":37},{"t":"score","n":[513,565]}],"93":[{"t":"pop","n":18},{"t":"gems","n":2},{"t":"chain","n":16},{"t":"score","n":[131,266]}],"94":[{"t":"chain","n":37},{"t":"red","n":14},{"t":"pop","n":39},{"t":"score","n":[909,1001]}],"95":[{"t":"pop","n":24},{"t":"rainbows","n":2},{"t":"chain","n":11},{"t":"score","n":[143,172]}],"96":[{"t":"chain","n":10},{"t":"gems","n":3},{"t":"pop","n":23},{"t":"score","n":[135,166]}],"97":[{"t":"pop","n":18},{"t":"mixes","n":4},{"t":"chain","n":14},{"t":"score","n":[142,159]}],"98":[{"t":"chain","n":13},{"t":"blue","n":7},{"t":"pop","n":26},{"t":"score","n":[217,247]}],"99":[{"t":"pop","n":20},{"t":"gems","n":2},{"t":"chain","n":12},{"t":"score","n":[129,285]}],"100":[{"t":"chain","n":33},{"t":"blue","n":10},{"t":"pop","n":51},{"t":"score","n":[609,670]}],"101":[{"t":"pop","n":28},{"t":"rainbows","n":2},{"t":"chain","n":20},{"t":"score","n":[234,258]}],"102":[{"t":"chain","n":7},{"t":"gems","n":1},{"t":"pop","n":11},{"t":"score","n":[66,77]}],"103":[{"t":"pop","n":46},{"t":"mixes","n":12},{"t":"chain","n":33},{"t":"score","n":[579,637]}],"104":[{"t":"chain","n":14},{"t":"yellow","n":11},{"t":"pop","n":35},{"t":"score","n":[174,192]}],"105":[{"t":"pop","n":44},{"t":"gems","n":3},{"t":"chain","n":33},{"t":"score","n":[751,876]}],"106":[{"t":"chain","n":17},{"t":"gems","n":3},{"t":"pop","n":19},{"t":"score","n":[326,380]}],"107":[{"t":"pop","n":27},{"t":"yellow","n":8},{"t":"chain","n":20},{"t":"score","n":[596,1016]}],"108":[{"t":"chain","n":20},{"t":"rainbows","n":2},{"t":"pop","n":23},{"t":"score","n":[380,419]}],"109":[{"t":"chain","n":17},{"t":"gems","n":6},{"t":"pop","n":42},{"t":"score","n":[352,501]}],"110":[{"t":"pop","n":23},{"t":"mixes","n":4},{"t":"chain","n":12},{"t":"score","n":[181,256]}],"111":[{"t":"chain","n":33},{"t":"red","n":1},{"t":"pop","n":38},{"t":"score","n":[699,813]}],"112":[{"t":"pop","n":32},{"t":"gems","n":4},{"t":"chain","n":16},{"t":"score","n":[398,537]}],"113":[{"t":"chain","n":51},{"t":"red","n":18},{"t":"pop","n":53},{"t":"score","n":[1226,1349]}],"114":[{"t":"pop","n":36},{"t":"gems","n":6},{"t":"chain","n":17},{"t":"score","n":[370,427]}],"115":[{"t":"pop","n":28},{"t":"gems","n":2},{"t":"chain","n":17},{"t":"score","n":[453,557]}],"116":[{"t":"chain","n":32},{"t":"mixes","n":7},{"t":"pop","n":41},{"t":"score","n":[820,903]}],"117":[{"t":"pop","n":42},{"t":"blue","n":11},{"t":"chain","n":22},{"t":"score","n":[671,1065]}],"118":[{"t":"chain","n":37},{"t":"gems","n":1},{"t":"pop","n":43},{"t":"score","n":[922,1054]}],"119":[{"t":"chain","n":46},{"t":"blue","n":20},{"t":"pop","n":50},{"t":"score","n":[1140,1255]}],"120":[{"t":"pop","n":36},{"t":"rainbows","n":3},{"t":"chain","n":27},{"t":"score","n":[607,732]}],"121":[{"t":"chain","n":39},{"t":"gems","n":4},{"t":"pop","n":47},{"t":"score","n":[943,1038]}],"122":[{"t":"pop","n":52},{"t":"mixes","n":13},{"t":"chain","n":46},{"t":"score","n":[1127,1317]}],"123":[{"t":"chain","n":32},{"t":"yellow","n":8},{"t":"pop","n":42},{"t":"score","n":[831,915]}],"124":[{"t":"pop","n":27},{"t":"gems","n":2},{"t":"chain","n":16},{"t":"score","n":[424,1159]}],"125":[{"t":"pop","n":38},{"t":"yellow","n":10},{"t":"chain","n":20},{"t":"score","n":[407,533]}],"126":[{"t":"chain","n":19},{"t":"rainbows","n":2},{"t":"pop","n":34},{"t":"score","n":[690,760]}],"127":[{"t":"pop","n":42},{"t":"gems","n":5},{"t":"chain","n":22},{"t":"score","n":[461,519]}],"128":[{"t":"chain","n":51},{"t":"mixes","n":14},{"t":"pop","n":53},{"t":"score","n":[1235,1359]}],"129":[{"t":"chain","n":27},{"t":"red","n":11},{"t":"pop","n":42},{"t":"score","n":[436,480]}],"130":[{"t":"pop","n":46},{"t":"gems","n":3},{"t":"chain","n":30},{"t":"score","n":[756,1206]}],"131":[{"t":"pop","n":26},{"t":"gems","n":3},{"t":"chain","n":20},{"t":"score","n":[423,466]}],"132":[{"t":"pop","n":23},{"t":"red","n":3},{"t":"chain","n":13},{"t":"score","n":[146,312]}],"133":[{"t":"chain","n":13},{"t":"rainbows","n":3},{"t":"pop","n":24},{"t":"score","n":[133,147]}],"134":[{"t":"pop","n":28},{"t":"gems","n":3},{"t":"chain","n":21},{"t":"score","n":[242,267]}],"135":[{"t":"pop","n":32},{"t":"mixes","n":7},{"t":"chain","n":25},{"t":"score","n":[344,379]}],"136":[{"t":"pop","n":16},{"t":"blue","n":4},{"t":"chain","n":10},{"t":"score","n":[276,384]}],"137":[{"t":"chain","n":20},{"t":"gems","n":4},{"t":"pop","n":26},{"t":"score","n":[282,346]}],"138":[{"t":"pop","n":32},{"t":"blue","n":7},{"t":"chain","n":18},{"t":"score","n":[256,282]}],"139":[{"t":"pop","n":24},{"t":"gems","n":4},{"t":"chain","n":10},{"t":"score","n":[128,161]}],"140":[{"t":"pop","n":22},{"t":"gems","n":4},{"t":"chain","n":18},{"t":"score","n":[166,183]}],"141":[{"t":"chain","n":13},{"t":"mixes","n":4},{"t":"pop","n":24},{"t":"score","n":[193,213]}],"142":[{"t":"pop","n":30},{"t":"yellow","n":6},{"t":"chain","n":14},{"t":"score","n":[198,218]}],"143":[{"t":"pop","n":34},{"t":"gems","n":7},{"t":"chain","n":33},{"t":"score","n":[484,533]}],"144":[{"t":"pop","n":29},{"t":"yellow","n":7},{"t":"chain","n":16},{"t":"score","n":[233,257]}],"145":[{"t":"chain","n":15},{"t":"rainbows","n":4},{"t":"pop","n":25},{"t":"score","n":[160,226]}],"146":[{"t":"chain","n":28},{"t":"gems","n":7},{"t":"pop","n":35},{"t":"score","n":[419,499]}],"147":[{"t":"pop","n":37},{"t":"mixes","n":9},{"t":"chain","n":15},{"t":"score","n":[218,240]}],"148":[{"t":"pop","n":37},{"t":"red","n":5},{"t":"chain","n":28},{"t":"score","n":[421,568]}],"149":[{"t":"pop","n":17},{"t":"gems","n":4},{"t":"chain","n":11},{"t":"score","n":[83,92]}],"150":[{"t":"pop","n":43},{"t":"red","n":11},{"t":"chain","n":28},{"t":"score","n":[680,748]}],"151":[{"t":"pop","n":29},{"t":"portals","n":1},{"t":"chain","n":14},{"t":"score","n":[359,481]}],"152":[{"t":"pop","n":24},{"t":"blue","n":7},{"t":"chain","n":14},{"t":"score","n":[232,263]}],"153":[{"t":"chain","n":20},{"t":"portals","n":1},{"t":"pop","n":27},{"t":"score","n":[334,456]}],"154":[{"t":"chain","n":28},{"t":"gems","n":5},{"t":"pop","n":40},{"t":"score","n":[463,510]}],"155":[{"t":"pop","n":49},{"t":"portals","n":2},{"t":"chain","n":49},{"t":"score","n":[1094,1204]}],"156":[{"t":"chain","n":18},{"t":"yellow","n":10},{"t":"pop","n":32},{"t":"score","n":[388,427]}],"157":[{"t":"pop","n":51},{"t":"portals","n":3},{"t":"chain","n":51},{"t":"score","n":[1197,1317]}],"158":[{"t":"chain","n":29},{"t":"yellow","n":15},{"t":"pop","n":50},{"t":"score","n":[527,580]}],"159":[{"t":"pop","n":42},{"t":"portals","n":3},{"t":"chain","n":26},{"t":"score","n":[396,436]}],"160":[{"t":"chain","n":18},{"t":"gems","n":5},{"t":"pop","n":36},{"t":"score","n":[474,677]}],"161":[{"t":"pop","n":49},{"t":"portals","n":3},{"t":"chain","n":36},{"t":"score","n":[770,1032]}],"162":[{"t":"pop","n":44},{"t":"red","n":13},{"t":"chain","n":33},{"t":"score","n":[796,876]}],"163":[{"t":"chain","n":25},{"t":"portals","n":3},{"t":"pop","n":37},{"t":"score","n":[431,489]}],"164":[{"t":"chain","n":49},{"t":"red","n":7},{"t":"pop","n":51},{"t":"score","n":[1144,1259]}],"165":[{"t":"pop","n":47},{"t":"portals","n":3},{"t":"chain","n":19},{"t":"score","n":[634,935]}],"166":[{"t":"chain","n":26},{"t":"gems","n":6},{"t":"pop","n":50},{"t":"score","n":[560,616]}],"167":[{"t":"pop","n":44},{"t":"portals","n":3},{"t":"chain","n":21},{"t":"score","n":[594,654]}],"168":[{"t":"chain","n":43},{"t":"blue","n":8},{"t":"pop","n":49},{"t":"score","n":[1035,1139]}],"169":[{"t":"pop","n":52},{"t":"portals","n":4},{"t":"chain","n":48},{"t":"score","n":[1236,1370]}],"170":[{"t":"chain","n":40},{"t":"blue","n":13},{"t":"pop","n":56},{"t":"score","n":[860,947]}],"171":[{"t":"pop","n":47},{"t":"portals","n":4},{"t":"chain","n":32},{"t":"score","n":[723,878]}],"172":[{"t":"pop","n":54},{"t":"gems","n":7},{"t":"chain","n":47},{"t":"score","n":[1128,1241]}],"173":[{"t":"pop","n":50},{"t":"portals","n":4},{"t":"chain","n":29},{"t":"score","n":[558,614]}],"174":[{"t":"chain","n":26},{"t":"yellow","n":14},{"t":"pop","n":47},{"t":"score","n":[1437,1645]}],"175":[{"t":"pop","n":28},{"t":"portals","n":3},{"t":"chain","n":12},{"t":"score","n":[211,281]}],"176":[{"t":"chain","n":52},{"t":"yellow","n":16},{"t":"pop","n":59},{"t":"score","n":[1395,1535]}],"177":[{"t":"pop","n":55},{"t":"portals","n":5},{"t":"chain","n":51},{"t":"score","n":[1285,1414]}],"178":[{"t":"chain","n":22},{"t":"gems","n":7},{"t":"pop","n":41},{"t":"score","n":[514,640]}],"179":[{"t":"pop","n":65},{"t":"portals","n":5},{"t":"chain","n":57},{"t":"score","n":[1569,1727]}],"180":[{"t":"chain","n":50},{"t":"red","n":17},{"t":"pop","n":62},{"t":"score","n":[1666,1833]}],"181":[{"t":"pop","n":25},{"t":"gems","n":4},{"t":"chain","n":10},{"t":"score","n":[181,238]}],"182":[{"t":"chain","n":12},{"t":"yellow","n":5},{"t":"pop","n":21},{"t":"score","n":[137,166]}],"183":[{"t":"pop","n":32},{"t":"rainbows","n":3},{"t":"chain","n":14},{"t":"score","n":[251,310]}],"184":[{"t":"pop","n":35},{"t":"gems","n":4},{"t":"chain","n":15},{"t":"score","n":[262,356]}],"185":[{"t":"pop","n":48},{"t":"mixes","n":12},{"t":"chain","n":40},{"t":"score","n":[917,1135]}],"186":[{"t":"chain","n":15},{"t":"red","n":5},{"t":"pop","n":32},{"t":"score","n":[406,678]}],"187":[{"t":"pop","n":30},{"t":"gems","n":2},{"t":"chain","n":16},{"t":"score","n":[224,252]}],"188":[{"t":"pop","n":53},{"t":"red","n":20},{"t":"chain","n":27},{"t":"score","n":[663,730]}],"189":[{"t":"pop","n":48},{"t":"gems","n":8},{"t":"chain","n":23},{"t":"score","n":[445,490]}],"190":[{"t":"chain","n":25},{"t":"gems","n":4},{"t":"pop","n":42},{"t":"score","n":[460,507]}],"191":[{"t":"pop","n":54},{"t":"mixes","n":15},{"t":"chain","n":52},{"t":"score","n":[1301,1432]}],"192":[{"t":"pop","n":42},{"t":"blue","n":11},{"t":"chain","n":19},{"t":"score","n":[303,394]}],"193":[{"t":"pop","n":26},{"t":"gems","n":4},{"t":"chain","n":18},{"t":"score","n":[717,1219]}],"194":[{"t":"chain","n":57},{"t":"blue","n":18},{"t":"pop","n":57},{"t":"score","n":[1503,1654]}],"195":[{"t":"pop","n":42},{"t":"rainbows","n":3},{"t":"chain","n":21},{"t":"score","n":[430,538]}],"196":[{"t":"chain","n":14},{"t":"gems","n":3},{"t":"pop","n":32},{"t":"score","n":[229,252]}],"197":[{"t":"pop","n":50},{"t":"mixes","n":14},{"t":"chain","n":42},{"t":"score","n":[1189,1308]}],"198":[{"t":"chain","n":28},{"t":"yellow","n":15},{"t":"pop","n":56},{"t":"score","n":[1402,1543]}],"199":[{"t":"pop","n":41},{"t":"gems","n":3},{"t":"chain","n":20},{"t":"score","n":[481,566]}],"200":[{"t":"pop","n":56},{"t":"yellow","n":12},{"t":"chain","n":49},{"t":"score","n":[1249,1387]}],"201":[{"t":"pop","n":28},{"t":"rainbows","n":2},{"t":"chain","n":15},{"t":"score","n":[273,357]}],"202":[{"t":"chain","n":31},{"t":"gems","n":4},{"t":"pop","n":45},{"t":"score","n":[612,735]}],"203":[{"t":"pop","n":58},{"t":"mixes","n":7},{"t":"chain","n":25},{"t":"score","n":[690,759]}],"204":[{"t":"pop","n":51},{"t":"red","n":14},{"t":"chain","n":29},{"t":"score","n":[589,648]}],"205":[{"t":"pop","n":48},{"t":"gems","n":4},{"t":"chain","n":43},{"t":"score","n":[955,1051]}],"206":[{"t":"chain","n":54},{"t":"red","n":22},{"t":"pop","n":58},{"t":"score","n":[1504,1655]}],"207":[{"t":"pop","n":26},{"t":"rainbows","n":2},{"t":"chain","n":11},{"t":"score","n":[171,205]}],"208":[{"t":"pop","n":49},{"t":"gems","n":7},{"t":"chain","n":22},{"t":"score","n":[504,585]}],"209":[{"t":"pop","n":59},{"t":"mixes","n":18},{"t":"chain","n":23},{"t":"score","n":[776,854]}],"210":[{"t":"chain","n":20},{"t":"blue","n":11},{"t":"pop","n":42},{"t":"score","n":[818,1461]}],"211":[{"t":"chain","n":15},{"t":"gems","n":4},{"t":"pop","n":31},{"t":"score","n":[346,730]}],"212":[{"t":"pop","n":35},{"t":"red","n":12},{"t":"chain","n":15},{"t":"score","n":[535,589]}],"213":[{"t":"chain","n":15},{"t":"rainbows","n":3},{"t":"pop","n":38},{"t":"score","n":[657,831]}],"214":[{"t":"chain","n":36},{"t":"gems","n":9},{"t":"pop","n":50},{"t":"score","n":[705,776]}],"215":[{"t":"chain","n":41},{"t":"mixes","n":12},{"t":"pop","n":48},{"t":"score","n":[865,952]}],"216":[{"t":"pop","n":43},{"t":"blue","n":12},{"t":"chain","n":26},{"t":"score","n":[651,948]}],"217":[{"t":"chain","n":35},{"t":"gems","n":8},{"t":"pop","n":50},{"t":"score","n":[787,1092]}],"218":[{"t":"chain","n":53},{"t":"blue","n":11},{"t":"pop","n":55},{"t":"score","n":[1350,1486]}],"219":[{"t":"pop","n":49},{"t":"gems","n":8},{"t":"chain","n":18},{"t":"score","n":[389,428]}],"220":[{"t":"pop","n":39},{"t":"gems","n":6},{"t":"chain","n":23},{"t":"score","n":[464,515]}],"221":[{"t":"chain","n":16},{"t":"mixes","n":4},{"t":"pop","n":31},{"t":"score","n":[273,301]}],"222":[{"t":"chain","n":24},{"t":"yellow","n":12},{"t":"pop","n":52},{"t":"score","n":[565,622]}],"223":[{"t":"chain","n":46},{"t":"gems","n":5},{"t":"pop","n":53},{"t":"score","n":[1035,1139]}],"224":[{"t":"pop","n":50},{"t":"yellow","n":14},{"t":"chain","n":43},{"t":"score","n":[995,1095]}],"225":[{"t":"chain","n":20},{"t":"rainbows","n":3},{"t":"pop","n":46},{"t":"score","n":[684,851]}],"226":[{"t":"chain","n":22},{"t":"gems","n":5},{"t":"pop","n":47},{"t":"score","n":[434,478]}],"227":[{"t":"chain","n":15},{"t":"mixes","n":5},{"t":"pop","n":43},{"t":"score","n":[307,484]}],"228":[{"t":"pop","n":50},{"t":"red","n":18},{"t":"chain","n":28},{"t":"score","n":[697,767]}],"229":[{"t":"chain","n":35},{"t":"gems","n":9},{"t":"pop","n":50},{"t":"score","n":[804,1053]}],"230":[{"t":"chain","n":45},{"t":"red","n":15},{"t":"pop","n":55},{"t":"score","n":[1092,1381]}],"231":[{"t":"chain","n":43},{"t":"rainbows","n":4},{"t":"pop","n":50},{"t":"score","n":[1062,1169]}],"232":[{"t":"pop","n":49},{"t":"gems","n":3},{"t":"chain","n":26},{"t":"score","n":[1090,1199]}],"233":[{"t":"pop","n":63},{"t":"mixes","n":16},{"t":"chain","n":60},{"t":"score","n":[1668,1835]}],"234":[{"t":"chain","n":27},{"t":"blue","n":24},{"t":"pop","n":54},{"t":"score","n":[733,934]}],"235":[{"t":"chain","n":33},{"t":"gems","n":6},{"t":"pop","n":48},{"t":"score","n":[1046,1264]}],"236":[{"t":"pop","n":23},{"t":"blue","n":13},{"t":"chain","n":12},{"t":"score","n":[490,552]}],"237":[{"t":"chain","n":22},{"t":"rainbows","n":5},{"t":"pop","n":40},{"t":"score","n":[1032,1407]}],"238":[{"t":"chain","n":34},{"t":"gems","n":6},{"t":"pop","n":58},{"t":"score","n":[780,879]}],"239":[{"t":"pop","n":66},{"t":"mixes","n":20},{"t":"chain","n":61},{"t":"score","n":[1894,2084]}],"240":[{"t":"pop","n":69},{"t":"yellow","n":20},{"t":"chain","n":33},{"t":"score","n":[2075,2283]}],"241":[{"t":"pop","n":20},{"t":"gems","n":2},{"t":"chain","n":11},{"t":"score","n":[185,299]}],"242":[{"t":"pop","n":25},{"t":"blue","n":7},{"t":"chain","n":10},{"t":"score","n":[119,131]}],"243":[{"t":"chain","n":14},{"t":"locks","n":1},{"t":"pop","n":19},{"t":"score","n":[261,469]}],"244":[{"t":"chain","n":20},{"t":"gems","n":5},{"t":"pop","n":31},{"t":"score","n":[317,463]}],"245":[{"t":"pop","n":31},{"t":"locks","n":1},{"t":"chain","n":16},{"t":"score","n":[238,280]}],"246":[{"t":"chain","n":10},{"t":"yellow","n":9},{"t":"pop","n":33},{"t":"score","n":[288,391]}],"247":[{"t":"pop","n":25},{"t":"locks","n":4},{"t":"chain","n":7},{"t":"score","n":[158,202]}],"248":[{"t":"chain","n":31},{"t":"yellow","n":12},{"t":"pop","n":47},{"t":"score","n":[640,705]}],"249":[{"t":"pop","n":35},{"t":"locks","n":5},{"t":"chain","n":16},{"t":"score","n":[384,498]}],"250":[{"t":"chain","n":17},{"t":"gems","n":4},{"t":"pop","n":26},{"t":"score","n":[478,625]}],"251":[{"t":"pop","n":51},{"t":"locks","n":5},{"t":"chain","n":25},{"t":"score","n":[654,813]}],"252":[{"t":"pop","n":46},{"t":"red","n":10},{"t":"chain","n":21},{"t":"score","n":[369,406]}],"253":[{"t":"chain","n":40},{"t":"locks","n":9},{"t":"pop","n":47},{"t":"score","n":[879,968]}],"254":[{"t":"chain","n":23},{"t":"red","n":12},{"t":"pop","n":47},{"t":"score","n":[463,658]}],"255":[{"t":"pop","n":28},{"t":"locks","n":4},{"t":"chain","n":17},{"t":"score","n":[642,755]}],"256":[{"t":"chain","n":10},{"t":"gems","n":3},{"t":"pop","n":32},{"t":"score","n":[290,342]}],"257":[{"t":"pop","n":45},{"t":"locks","n":9},{"t":"chain","n":34},{"t":"score","n":[572,630]}],"258":[{"t":"chain","n":10},{"t":"blue","n":3},{"t":"pop","n":19},{"t":"score","n":[97,129]}],"259":[{"t":"pop","n":25},{"t":"locks","n":5},{"t":"chain","n":14},{"t":"score","n":[165,217]}],"260":[{"t":"chain","n":21},{"t":"blue","n":17},{"t":"pop","n":45},{"t":"score","n":[394,434]}],"261":[{"t":"pop","n":36},{"t":"locks","n":1},{"t":"chain","n":30},{"t":"score","n":[671,1173]}],"262":[{"t":"pop","n":42},{"t":"gems","n":6},{"t":"chain","n":26},{"t":"score","n":[536,621]}],"263":[{"t":"pop","n":59},{"t":"locks","n":12},{"t":"chain","n":51},{"t":"score","n":[1441,1605]}],"264":[{"t":"chain","n":19},{"t":"yellow","n":10},{"t":"pop","n":39},{"t":"score","n":[358,416]}],"265":[{"t":"pop","n":44},{"t":"locks","n":9},{"t":"chain","n":25},{"t":"score","n":[430,866]}],"266":[{"t":"chain","n":30},{"t":"yellow","n":18},{"t":"pop","n":60},{"t":"score","n":[845,930]}],"267":[{"t":"pop","n":54},{"t":"locks","n":8},{"t":"chain","n":25},{"t":"score","n":[919,1012]}],"268":[{"t":"chain","n":24},{"t":"gems","n":4},{"t":"pop","n":41},{"t":"score","n":[437,481]}],"269":[{"t":"pop","n":63},{"t":"locks","n":14},{"t":"chain","n":43},{"t":"score","n":[996,1096]}],"270":[{"t":"chain","n":27},{"t":"red","n":15},{"t":"pop","n":50},{"t":"score","n":[799,901]}],"271":[{"t":"chain","n":10},{"t":"gems","n":2},{"t":"pop","n":23},{"t":"score","n":[140,369]}],"272":[{"t":"pop","n":14},{"t":"yellow","n":5},{"t":"chain","n":7},{"t":"score","n":[144,236]}],"273":[{"t":"pop","n":18},{"t":"rainbows","n":1},{"t":"chain","n":7},{"t":"score","n":[120,133]}],"274":[{"t":"chain","n":32},{"t":"gems","n":4},{"t":"pop","n":47},{"t":"score","n":[702,773]}],"275":[{"t":"pop","n":52},{"t":"mixes","n":15},{"t":"chain","n":47},{"t":"score","n":[1210,1332]}],"276":[{"t":"chain","n":14},{"t":"red","n":16},{"t":"pop","n":34},{"t":"score","n":[244,271]}],"277":[{"t":"pop","n":47},{"t":"gems","n":7},{"t":"chain","n":19},{"t":"score","n":[874,962]}],"278":[{"t":"chain","n":27},{"t":"red","n":17},{"t":"pop","n":47},{"t":"score","n":[652,854]}],"279":[{"t":"pop","n":46},{"t":"gems","n":5},{"t":"chain","n":22},{"t":"score","n":[682,1334]}],"280":[{"t":"pop","n":28},{"t":"gems","n":5},{"t":"chain","n":17},{"t":"score","n":[476,626]}],"281":[{"t":"chain","n":25},{"t":"mixes","n":12},{"t":"pop","n":47},{"t":"score","n":[479,528]}],"282":[{"t":"pop","n":38},{"t":"blue","n":6},{"t":"chain","n":21},{"t":"score","n":[354,450]}],"283":[{"t":"pop","n":27},{"t":"gems","n":3},{"t":"chain","n":16},{"t":"score","n":[247,309]}],"284":[{"t":"chain","n":24},{"t":"blue","n":16},{"t":"pop","n":45},{"t":"score","n":[475,523]}],"285":[{"t":"pop","n":48},{"t":"rainbows","n":4},{"t":"chain","n":30},{"t":"score","n":[541,596]}],"286":[{"t":"chain","n":27},{"t":"gems","n":9},{"t":"pop","n":51},{"t":"score","n":[1111,1223]}],"287":[{"t":"pop","n":50},{"t":"mixes","n":13},{"t":"chain","n":32},{"t":"score","n":[580,638]}],"288":[{"t":"chain","n":20},{"t":"yellow","n":12},{"t":"pop","n":37},{"t":"score","n":[408,450]}],"289":[{"t":"chain","n":14},{"t":"gems","n":4},{"t":"pop","n":33},{"t":"score","n":[390,462]}],"290":[{"t":"pop","n":58},{"t":"yellow","n":13},{"t":"chain","n":29},{"t":"score","n":[765,842]}],"291":[{"t":"chain","n":48},{"t":"rainbows","n":4},{"t":"pop","n":56},{"t":"score","n":[1173,1291]}],"292":[{"t":"pop","n":52},{"t":"gems","n":6},{"t":"chain","n":42},{"t":"score","n":[1046,1178]}],"293":[{"t":"pop","n":61},{"t":"mixes","n":13},{"t":"chain","n":35},{"t":"score","n":[1039,1143]}],"294":[{"t":"chain","n":23},{"t":"red","n":14},{"t":"pop","n":41},{"t":"score","n":[604,858]}],"295":[{"t":"pop","n":55},{"t":"gems","n":8},{"t":"chain","n":46},{"t":"score","n":[1123,1236]}],"296":[{"t":"chain","n":38},{"t":"red","n":17},{"t":"pop","n":51},{"t":"score","n":[1050,1156]}],"297":[{"t":"pop","n":27},{"t":"rainbows","n":3},{"t":"chain","n":13},{"t":"score","n":[137,204]}],"298":[{"t":"chain","n":19},{"t":"gems","n":7},{"t":"pop","n":52},{"t":"score","n":[1150,1441]}],"299":[{"t":"pop","n":46},{"t":"mixes","n":11},{"t":"chain","n":14},{"t":"score","n":[502,553]}],"300":[{"t":"pop","n":65},{"t":"blue","n":13},{"t":"chain","n":53},{"t":"score","n":[1677,1845]}]}/*END*/;
/* ---------- helpers: a different one in every level, one more each time a goal is met ---------- */
const HELPERS = ['tap', 'bomb', 'rainbow', 'prism', 'pull', 'slow', 'melt', 'bolt', 'big'];
const HELPER_ICON = { tap: '✨', bomb: '💣', rainbow: '🌈', prism: '🔮', pull: '🧲', slow: '🐢', melt: '🔥', bolt: '⚡', big: '🎯' };
const HELPER_BUBBLE = { bomb: 1, prism: 1, bolt: 1 };
const helperMemo = {};
function helperFor(L) {
  if (L < 5) return null; if (L in helperMemo) return helperMemo[L];
  const c = genLevel(L), pool = HELPERS.filter(h => h !== 'melt' || c.ice > 0);
  let h = pool[(L * 7 + Math.floor(L / 9)) % pool.length]; const prev = helperFor(L - 1);
  if (h === prev) h = pool[(pool.indexOf(h) + 1) % pool.length];
  return (helperMemo[L] = h);
}
function levelCfg(L) {
  const c = genLevel(L), tg = LEVEL_TARGETS[L] || [];
  c.mode = 'level'; c.helper = helperFor(L);
  const gl = tg.filter(g => g.t !== 'score'), sc = tg.find(g => g.t === 'score');
  c.goals = (gl.length ? gl : c.kinds.map(t => ({ t, n: 1 }))).map(g0 => { const g = Object.assign({ n: 1 }, g0); if (['red', 'blue', 'yellow'].includes(g.t)) g.k = NAMES.indexOf(g.t); return g; });
  c.starScore = sc ? sc.n : null;                     // every goal must be met to pass; the score decides ★★ and ★★★
  return c;
}
const teachFor = L => (STR.en['teach_' + L] ? t('teach_' + L) : null);

/* ---------- daily: a different flavour each weekday ---------- */
const DAILY_THEMES = [   // index = UTC weekday of the puzzle date (0 = Sunday)
  { name: 'Still Sunday', icon: '💧', rule: 'Nothing moves today. Find the best three taps.', still: true, n: 42, gems: 7, rainbows: 3, speed: 0 },
  { name: 'Mellow Monday', icon: '🌙', rule: 'Slow and steady. Line up your chains.', n: 44, gems: 6, rainbows: 4, speed: 16 },
  { name: 'Mix Tuesday', icon: '🎨', rule: 'Lots of gems. Make the rings cross.', n: 45, gems: 12, rainbows: 3, speed: 22 },
  { name: 'Ice Wednesday', icon: '🧊', rule: 'Frozen bubbles need two hits.', n: 45, gems: 7, rainbows: 4, ice: 10, speed: 22 },
  { name: 'Paint Thursday', icon: '🖌️', rule: 'Paint bubbles recolour their neighbours.', n: 45, gems: 7, rainbows: 3, paint: 3, speed: 22 },
  { name: 'Frenzy Friday', icon: '⚡', rule: 'Fast and crowded. Trust your timing.', n: 54, gems: 9, rainbows: 4, speed: 34 },
  { name: 'Magnet Saturday', icon: '🧲', rule: 'Magnets pull bubbles together.', n: 45, gems: 8, rainbows: 3, magnet: 3, speed: 24 }
];
function dailyTheme(no) { return DAILY_THEMES[new Date(LAUNCH + (no - 1) * 86400000).getUTCDay()]; }
function dailyCfg(no) {
  const t = dailyTheme(no);
  return Object.assign({ mode: 'daily', no, chapter: 0, seed: (0xC0FFEE ^ (no * 2654435761)) >>> 0, colors: 3, taps: 3,
    ice: 0, paint: 0, shadow: 0, magnet: 0, still: false, theme: t }, t);
}

/* ---------- endless flow ---------- */
const FLOW_CAP = 50;
function flowCfg(ci) {
  const ch = CHAPTERS[ci];
  return { mode: 'flow', chapter: ci, seed: (Date.now() >>> 0), n: ch.flow.still ? 18 : 26, rainbows: 2, gems: ch.flow.gem ? 4 : 0,
    ice: ch.flow.ice ? 4 : 0, paint: 0, shadow: 0, magnet: 0, colors: 3, taps: 1e9, speed: ch.flow.still ? 0 : 20, still: !!ch.flow.still, flow: ch.flow,
    wind: ch.flow.wind ? .7 : 0, cham: ch.flow.cham ? 4 : 0 };
}

/* ---------- round creation ---------- */
function makeRound(cfg) {
  const rnd = mulberry32(cfg.seed), bubbles = [];
  const plan = [];
  for (let i = 0; i < (cfg.rainbows || 0); i++) plan.push({ kind: RAINBOW });
  for (let i = 0; i < (cfg.gems || 0); i++) plan.push({ kind: 4 + Math.floor(rnd() * 3) });
  for (let i = 0; i < (cfg.shadow || 0); i++) plan.push({ kind: SHADOW });
  while (plan.length < cfg.n) plan.push({ kind: Math.floor(rnd() * cfg.colors) });
  // specials ride on ordinary colour bubbles
  const colourIdx = plan.map((p, i) => (isColour(p.kind) ? i : -1)).filter(i => i >= 0);
  const take = () => colourIdx.splice(Math.floor(rnd() * colourIdx.length), 1)[0];
  for (let i = 0; i < (cfg.ice || 0) && colourIdx.length; i++) plan[take()].ice = 1;
  const prim = () => { const c = colourIdx.filter(i => isPrimary(plan[i].kind)); if (!c.length) return -1;
    const i = c[Math.floor(rnd() * c.length)]; colourIdx.splice(colourIdx.indexOf(i), 1); return i; };
  for (let i = 0; i < (cfg.paint || 0); i++) { const j = prim(); if (j >= 0) plan[j].paint = true; }
  for (let i = 0; i < (cfg.magnet || 0); i++) { const j = prim(); if (j >= 0) plan[j].magnet = true; }
  for (let i = 0; i < (cfg.keys || 0); i++) { const j = prim(); if (j >= 0) plan[j].key = true; }
  for (let i = 0; i < (cfg.locks || 0) && colourIdx.length; i++) plan[take()].lock = true;
  for (let i = 0; i < (cfg.cham || 0); i++) { const j = prim(); if (j >= 0) plan[j].cham = true; }
  for (let i = 0; i < (cfg.portals || 0) && colourIdx.length > 1; i++) { plan[take()].twin = i; plan[take()].twin = i; }
  // still water: clustered islands; moving levels: spread out
  const centres = cfg.still ? Array.from({ length: 5 + Math.floor(rnd() * 3) }, () => ({ x: 50 + rnd() * (W - 100), y: 130 + rnd() * (H - 240) })) : null;
  const LP = cfg.layout ? layoutPos(cfg, plan.length, rnd) : null;
  if (LP) plan.forEach((p, i) => { const q = LP[i], sp = cfg.speed || 0;
    bubbles.push({ x: q.x, y: q.y, vx: q.vx != null ? q.vx : q.lv || 0, vy: q.vy || 0, r: p.kind === RAINBOW ? 12 : 9 + rnd() * 2.5, kind: p.kind,
      ice: p.ice || 0, iced: !!p.ice, paint: !!p.paint, magnet: !!p.magnet, alive: true, ph: rnd() * 6.28, flash: 0,
      lock: !!p.lock, key: !!p.key, cham: !!p.cham, chT: rnd() * 1.6, twin: p.twin == null ? null : p.twin,
      lane: q.lane == null ? null : q.lane, lv: q.lv || 0, orb: q.orb || null }); });
  else for (const p of plan) {
    let x, y, tries = 0;
    do {
      if (centres) { const c = centres[Math.floor(rnd() * centres.length)], a = rnd() * 6.283, d = 6 + rnd() * 62;
        x = Math.max(22, Math.min(W - 22, c.x + Math.cos(a) * d)); y = Math.max(96, Math.min(H - 56, c.y + Math.sin(a) * d)); }
      else { x = 24 + rnd() * (W - 48); y = 90 + rnd() * (H - 150); }
      tries++;
    } while (tries < 40 && bubbles.some(b => (b.x - x) ** 2 + (b.y - y) ** 2 < 27 * 27));
    const a = rnd() * Math.PI * 2, sp = cfg.speed * (0.6 + rnd() * 0.8);
    bubbles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: p.kind === RAINBOW ? 12 : 9 + rnd() * 2.5, kind: p.kind,
      ice: p.ice || 0, iced: !!p.ice, paint: !!p.paint, magnet: !!p.magnet, alive: true, ph: rnd() * 6.28, flash: 0,
      lock: !!p.lock, key: !!p.key, cham: !!p.cham, chT: rnd() * 1.6, twin: p.twin == null ? null : p.twin });
  }
  return { cfg, bubbles, rings: [], parts: [], magnets: [], tapsLeft: cfg.taps, busy: false, popped: 0, score: 0, chain: 0, bestChain: 0,
    tapLog: [], cur: null, t: 0, shake: 0, slow: 1, over: false, mixed: new Set(), mixes: 0, gems: 0, iceBroken: 0, painted: 0,
    shadowPops: 0, byKind: [0, 0, 0, 0, 0, 0, 0, 0], spawnT: 0, rainbowsTotal: cfg.rainbows || 0, hand: null,
    delayed: [], rewarded: [], helpersGiven: 0, bonusTaps: 0, slowF: 1, bigNext: false, unlocked: !(cfg.locks > 0), portals: 0, locksPopped: 0 };
}

/* ---------- goals ---------- */
function remainingColour(R) { return R.bubbles.filter(b => b.alive && b.kind !== SHADOW && !b.pw).length; }
const hasHelper = g => g.bubbles.some(b => b.alive && b.pw);
function goalVal(g, R) {
  switch (g.t) {
    case 'pop': return R.popped; case 'chain': return R.bestChain; case 'mixes': return R.mixes; case 'gems': return R.gems;
    case 'rainbows': return R.byKind[RAINBOW]; case 'ice': return R.iceBroken; case 'paint': return R.painted;
    case 'portals': return R.portals; case 'locks': return R.locksPopped;
    case 'clean': return R.shadowPops === 0 && R.popped > 0 ? 1 : 0;
    case 'clear': return remainingColour(R) === 0 ? 1 : 0;
    default: return R.byKind[g.k];
  }
}
function goalText(g) {
  if (g.t === 'clean' || g.t === 'clear') return t('g_' + g.t);
  if (['red', 'blue', 'yellow'].includes(g.t)) return t('g_color', { n: g.n, c: t(g.t) });
  return t('g_' + g.t, { n: g.n });
}

/* ---------- canvas ---------- */
const $ = id => document.getElementById(id);
const cv = $('c'), cx = cv.getContext('2d');
// the play field is always 360x640 (so every device gets the same board); it is fitted and centred in the canvas
let scale = 1, offX = 0, offY = 0, bgCache = {};
const fxState = { g: -1, h: -1, tint: '', col: '' };
function fxLayers(ci, glow, heat, col) {
  const G1 = $('fxGlow'), H1 = $('fxHeat'), tint = CHAPTERS[ci].tint;
  glow = Math.round(glow * 50) / 50; heat = Math.round(heat * 50) / 50;
  if (tint !== fxState.tint) { fxState.tint = tint; G1.style.setProperty('--tint', tint); }
  if (col && col !== fxState.col) { fxState.col = col; H1.style.setProperty('--heat', col); }
  if (glow !== fxState.g) { fxState.g = glow; G1.style.opacity = glow; }
  if (heat !== fxState.h) { fxState.h = heat; H1.style.opacity = heat; }
}
function chapterBg(ci) {                          // the radial backdrop is drawn once per chapter and size, then blitted
  if (bgCache[ci]) return bgCache[ci];
  const ch = CHAPTERS[ci], c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const g = c.getContext('2d');
  g.fillStyle = ch.bg[1]; g.fillRect(0, 0, c.width, c.height);
  const cxp = offX + W / 2 * scale, cyp = offY + H * .45 * scale, grd = g.createRadialGradient(cxp, cyp, 40 * scale, cxp, cyp, H * .75 * scale);
  grd.addColorStop(0, ch.bg[0]); grd.addColorStop(1, ch.bg[1]); g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
  const vg = g.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * .35, c.width / 2, c.height / 2, Math.max(c.width, c.height) * .75);
  const st = AMB_STYLE[ci];
  if (st && st.kind === 'bokeh') {               // big soft colour lights are baked into the backdrop: free every frame
    const r = mulberry32(99 + ci); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < st.n; i++) { const x = offX + r() * W * scale, y = offY + r() * H * scale, rr = (16 + r() * 26) * scale, col = st.col[Math.floor(r() * st.col.length)];
      g.globalAlpha = .22 + r() * .14; g.drawImage(sprite(col), x - rr, y - rr, rr * 2, rr * 2); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  scenery(g, ci, c.width, c.height, scale);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = vg; g.fillRect(0, 0, c.width, c.height);   // soft vignette
  return (bgCache[ci] = c);
}
/* every world has its own skyline, painted once into the cached backdrop: quiet silhouettes that never compete with the bubbles */
function scenery(g, ci, w, h, u) {
  const col = WORLD_LOOK[ci % WORLD_LOOK.length][0], r = mulberry32(700 + ci);
  const far = al(shade(col, -.35), .2), near = al(shade(col, -.55), .5), line = al(shade(col, .2), .16);
  const poly = (pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); };
  const hills = (base, amp, n, fill, ph) => { g.fillStyle = fill; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8 * u) g.lineTo(x, base - Math.abs(Math.sin(x / w * n * 3.1416 + ph)) * amp); g.lineTo(w, h); g.closePath(); g.fill(); };
  const disc = (x, y, rad, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill(); };
  const ringS = (x, y, rad, lw, st) => { g.strokeStyle = st; g.lineWidth = lw; g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.stroke(); };
  const B = h - 40 * u;                                 // the ground line sits under the play field
  switch (ci) {
    case 0: disc(w * .78, h * .2, 46 * u, al(shade(col, .5), .1)); disc(w * .78, h * .2, 30 * u, al(shade(col, .7), .12));        // moon over rolling hills
      hills(B - 30 * u, 46 * u, 2.2, far, .4); hills(B, 34 * u, 3.1, near, 1.7); break;
    case 1: for (let i = 0; i < 7; i++) { const x = (i + .5) / 7 * w + (r() - .5) * 20 * u, s = (.7 + r() * .7) * u, f = i % 2 ? near : far;   // lab flasks on a bench
        disc(x, B - 30 * s, 26 * s, f); g.fillStyle = f; g.fillRect(x - 7 * s, B - 86 * s, 14 * s, 40 * s); g.fillRect(x - 11 * s, B - 90 * s, 22 * s, 6 * s); }
      g.fillStyle = near; g.fillRect(0, B - 6 * u, w, h); break;
    case 2: for (let i = 0; i < 9; i++) { const x = r() * w, s = (60 + r() * 90) * u; poly([[x - s * .55, B + 10 * u], [x, B - s], [x + s * .55, B + 10 * u]], i % 2 ? far : near);   // ice peaks
        poly([[x - s * .16, B - s * .7], [x, B - s], [x + s * .12, B - s * .74], [x, B - s * .62]], line); }
      g.fillStyle = near; g.fillRect(0, B, w, h); break;
    case 3: for (let x = 0; x < w; x += (22 + r() * 26) * u) { const len = (30 + r() * 110) * u, wd = (12 + r() * 12) * u;      // paint running down from the top
        g.fillStyle = al(['#ff6fa3', '#ffb35c', '#7ad8ff', '#b46bff'][Math.floor(r() * 4)], .1); g.fillRect(x, 0, wd, len); disc(x + wd / 2, len, wd / 2, g.fillStyle); }
      hills(B + 6 * u, 16 * u, 5, near, 0); break;
    case 4: for (let i = 0; i < 16; i++) { const x = r() * w, s = (50 + r() * 100) * u, f = i % 3 ? near : far;                 // a dark forest
        g.fillStyle = f; g.fillRect(x - 3 * u, B - s * .3, 6 * u, s * .3 + 10 * u);
        poly([[x - s * .3, B - s * .25], [x, B - s], [x + s * .3, B - s * .25]], f); poly([[x - s * .22, B - s * .55], [x, B - s * 1.15], [x + s * .22, B - s * .55]], f); }
      g.fillStyle = near; g.fillRect(0, B, w, h); break;
    case 5: for (let i = 0; i < 6; i++) { const x = r() * w, y = B - r() * 60 * u, R = (34 + r() * 46) * u, f = i % 2 ? near : far, teeth = 10;   // gears
        g.fillStyle = f; g.beginPath(); for (let k = 0; k < teeth * 2; k++) { const a = k * 3.1416 / teeth, rad = k % 2 ? R : R * .82; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } g.closePath(); g.fill();
        g.globalCompositeOperation = 'destination-out'; disc(x, y, R * .3, 'rgba(0,0,0,.6)'); g.globalCompositeOperation = 'source-over'; }
      g.fillStyle = near; g.fillRect(0, B, w, h); break;
    case 6: for (let i = 0; i < 7; i++) { g.strokeStyle = i % 2 ? line : al(shade(col, -.2), .22); g.lineWidth = (2 + i * .5) * u; g.beginPath();      // calm water lines
        const y = h * .55 + i * 44 * u; for (let x = 0; x <= w; x += 8 * u) g.lineTo(x, y + Math.sin(x / (40 * u) + i * 1.3) * (4 + i) * u); g.stroke(); }
      for (let i = 0; i < 7; i++) { const x = r() * w, y = h * .62 + r() * h * .34; g.save(); g.translate(x, y); g.scale(1, .4); disc(0, 0, (16 + r() * 16) * u, far); g.restore(); } break;
    case 7: for (let i = 0; i < 3; i++) { const x = [w * .18, w * .8, w * .5][i], y = [h * .24, h * .5, h * .86][i];                // portals: nested swirls
        for (let k = 1; k <= 5; k++) ringS(x, y, k * 17 * u, (6 - k) * u, al(shade(col, k * .08), .05 + k * .022)); } break;
    case 8: for (let i = 0; i < 12; i++) { const side = i % 2, x = side ? w : 0, y = r() * h, len = (70 + r() * 110) * u, a = (side ? 3.1416 : 0) + (r() - .5) * 1.4;   // jungle leaves from both edges
        g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = i % 3 ? near : far; g.beginPath(); g.ellipse(len * .5, 0, len * .5, len * .17, 0, 0, 6.283); g.fill();
        g.strokeStyle = line; g.lineWidth = 1.5 * u; g.beginPath(); g.moveTo(0, 0); g.lineTo(len, 0); g.stroke(); g.restore(); } break;
    case 9: for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? line : al(shade(col, -.1), .2); g.lineWidth = (1.5 + r() * 2) * u; g.beginPath();     // wind streaks and a low sea
        const y = h * (.12 + i * .085), x0 = r() * w * .5, len = w * (.3 + r() * .5); g.moveTo(x0, y); g.bezierCurveTo(x0 + len * .3, y - 26 * u, x0 + len * .7, y + 26 * u, x0 + len, y - 6 * u); g.stroke(); }
      hills(B + 4 * u, 14 * u, 7, far, .8); hills(B + 14 * u, 12 * u, 9, near, 2.2); break;
    case 10: for (let i = 0; i < 6; i++) { const x = (i + .5) / 6 * w + (r() - .5) * 26 * u, tw = (30 + r() * 20) * u, th = (90 + r() * 120) * u, f = i % 2 ? near : far;   // castle towers
        g.fillStyle = f; g.fillRect(x - tw / 2, B - th, tw, th + 10 * u); for (let k = 0; k < 3; k++) g.fillRect(x - tw / 2 - 3 * u + k * (tw + 6 * u) / 3 + 1 * u, B - th - 10 * u, (tw + 6 * u) / 3 - 4 * u, 12 * u);
        g.fillStyle = al('#ffd98a', .16); g.fillRect(x - 4 * u, B - th * .7, 8 * u, 14 * u); }
      g.fillStyle = near; g.fillRect(0, B, w, h); break;
    default: for (let i = 0; i < 12; i++) { const x = r() * w, s = (50 + r() * 120) * u, lean = (r() - .5) * .5 * s, f = i % 2 ? near : far;          // crystal shards
        poly([[x - s * .16, B + 10 * u], [x - s * .2 + lean, B - s * .6], [x + lean, B - s], [x + s * .2 + lean, B - s * .55], [x + s * .16, B + 10 * u]], f);
        poly([[x + lean, B - s], [x + s * .2 + lean, B - s * .55], [x + s * .02 + lean, B - s * .5]], al(['#ff7ad9', '#7ad8ff', '#ffe27a'][i % 3], .1)); }
      g.fillStyle = near; g.fillRect(0, B, w, h);
  }
}
function resize() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
  bgCache = {}; for (const k in pxCache) delete pxCache[k];
  cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
  scale = Math.min(cv.width / W, cv.height / H); offX = (cv.width - W * scale) / 2; offY = (cv.height - H * scale) * 0.45;
}
window.addEventListener('resize', resize);
const sprites = {};
function sprite(color, rainbow) {
  const key = rainbow ? 'rb' : color; if (sprites[key]) return sprites[key];
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, rainbow ? 'rgba(255,255,255,.9)' : color + 'ee');
  grd.addColorStop(.35, rainbow ? 'rgba(255,255,255,.35)' : color + '66');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, s, s); sprites[key] = c; return c;
}

/* glossy art, drawn once and reused every frame */
function shade(hex, k) {                          // k > 0 lightens, k < 0 darkens
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
const SPR = 96, SPR_R = 40, VIS = 1.12;        // VIS: bubbles are drawn 12% bigger than the size rings test against                       // sprite size and the ball radius inside it
function makeSprite(key, paint) {
  if (sprites[key]) return sprites[key];
  const c = document.createElement('canvas'); c.width = c.height = SPR; const g = c.getContext('2d'); paint(g, SPR / 2, SPR / 2, SPR_R);
  return (sprites[key] = c);
}
function gloss(g, x, y, r) {                      // the highlight that makes a flat disc read as a glass sphere
  const hg = g.createRadialGradient(x - r * .38, y - r * .45, 0, x - r * .38, y - r * .45, r * .62);
  hg.addColorStop(0, 'rgba(255,255,255,.95)'); hg.addColorStop(.35, 'rgba(255,255,255,.45)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hg; g.beginPath(); g.ellipse(x - r * .3, y - r * .38, r * .55, r * .42, -.5, 0, 6.283); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = r * .08; g.beginPath(); g.arc(x, y, r * .86, .35, 1.9); g.stroke();   // rim light
}
/* bubble styles: unlocked with stars, chosen in the Trophies screen. Only the colour balls change; rainbows, gems and the rest keep their look */
const SKINS = [['glass', 0], ['jelly', 30], ['neon', 100], ['pearl', 220], ['swirl', 400]];
let SKIN = 'glass';
function skinOk(id) { const k = SKINS.find(x => x[0] === id); return !!k && totalStars() >= k[1]; }
function setSkin(id) { SKIN = id; store.set('skin', id); for (const k in pxCache) delete pxCache[k]; }
function ballSprite(color, skin) {
  skin = skin || SKIN;
  if (skin !== 'glass') return makeSprite('ball' + skin + color, (g, x, y, r) => skinPaint(skin, g, x, y, r, color));
  return makeSprite('ball' + color, (g, x, y, r) => {
    const bg = g.createRadialGradient(x - r * .35, y - r * .4, r * .05, x, y, r);
    bg.addColorStop(0, shade(color, .62)); bg.addColorStop(.42, color); bg.addColorStop(.82, shade(color, -.28)); bg.addColorStop(1, shade(color, -.5));
    g.fillStyle = bg; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
    const rl = g.createRadialGradient(x + r * .1, y + r * .95, 0, x + r * .1, y + r * .95, r * .75);   // light bouncing back up from below
    rl.addColorStop(0, shade(color, .5)); rl.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.beginPath(); g.arc(x, y, r * .97, 0, 6.283); g.clip(); g.globalAlpha = .55; g.fillStyle = rl; g.fillRect(x - r, y, r * 2, r); g.restore();
    g.strokeStyle = 'rgba(10,6,30,.32)'; g.lineWidth = r * .07; g.beginPath(); g.arc(x, y, r * .965, 0, 6.283); g.stroke();
    gloss(g, x, y, r);
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(x - r * .42, y - r * .5, r * .13, r * .09, -.6, 0, 6.283); g.fill();   // candy window glint
    g.globalAlpha = .7; g.beginPath(); g.arc(x - r * .16, y - r * .66, r * .05, 0, 6.283); g.fill(); g.globalAlpha = 1;
  });
}
const al = (c, a) => c[0] === '#' ? c + Math.round(a * 255).toString(16).padStart(2, '0') : c.replace('rgb(', 'rgba(').replace(')', `,${a})`);   // a colour with alpha
function skinPaint(skin, g, x, y, r, color) {
  const disc = (rad, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill(); };
  if (skin === 'jelly') {                           // see-through jelly with a darker core and tiny air bubbles
    const bg = g.createRadialGradient(x - r * .2, y - r * .3, r * .1, x, y, r);
    bg.addColorStop(0, al(shade(color, .5), 0.87)); bg.addColorStop(.6, color + 'cc'); bg.addColorStop(1, al(shade(color, -.35), 0.94)); disc(r, bg);
    const core = g.createRadialGradient(x + r * .1, y + r * .2, 0, x + r * .1, y + r * .2, r * .6); core.addColorStop(0, al(shade(color, -.3), 0.67)); core.addColorStop(1, al(shade(color, -.3), 0.00)); disc(r, core);
    g.strokeStyle = al(shade(color, .55), 0.80); g.lineWidth = r * .1; g.beginPath(); g.arc(x, y, r * .93, 0, 6.283); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.55)'; for (const [a, b, c] of [[.28, .3, .1], [.42, .05, .06], [-.1, .45, .05]]) { g.beginPath(); g.arc(x + r * a, y + r * b, r * c, 0, 6.283); g.fill(); }
    const hg = g.createLinearGradient(0, y - r, 0, y - r * .1); hg.addColorStop(0, 'rgba(255,255,255,.85)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hg; g.beginPath(); g.ellipse(x - r * .12, y - r * .5, r * .62, r * .36, -.25, 0, 6.283); g.fill();
  } else if (skin === 'neon') {                     // arcade tube light: a dark core and a glowing rim
    disc(r * .98, shade(color, -.78));
    const ig = g.createRadialGradient(x, y, r * .2, x, y, r); ig.addColorStop(0, color + '00'); ig.addColorStop(.75, color + '55'); ig.addColorStop(1, color + 'cc'); disc(r * .98, ig);
    g.save(); g.shadowColor = color; g.shadowBlur = r * .5; g.strokeStyle = shade(color, .25); g.lineWidth = r * .17; g.beginPath(); g.arc(x, y, r * .86, 0, 6.283); g.stroke(); g.restore();
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = r * .05; g.beginPath(); g.arc(x, y, r * .86, 3.6, 5.2); g.stroke();
    g.fillStyle = color; g.globalAlpha = .9; g.beginPath(); g.arc(x, y, r * .2, 0, 6.283); g.fill(); g.globalAlpha = 1;
  } else if (skin === 'pearl') {                    // satin pearl with a soft rainbow sheen
    const bg = g.createRadialGradient(x - r * .3, y - r * .35, r * .05, x, y, r);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(.35, shade(color, .55)); bg.addColorStop(.85, color); bg.addColorStop(1, shade(color, -.35)); disc(r, bg);
    if (g.createConicGradient) { const cg = g.createConicGradient(.8, x, y); ['#ff9ad6', '#9ae8ff', '#fff59a', '#b9a0ff', '#ff9ad6'].forEach((c, i) => cg.addColorStop(i / 4, c));
      g.globalAlpha = .28; disc(r * .96, cg); g.globalAlpha = 1; }
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = r * .05; g.beginPath(); g.arc(x, y, r * .9, 3.4, 5.6); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(x - r * .35, y - r * .42, r * .26, r * .14, -.6, 0, 6.283); g.fill();
  } else if (skin === 'swirl') {                    // peppermint candy: white stripes swirling round
    const bg = g.createRadialGradient(x - r * .3, y - r * .35, r * .05, x, y, r); bg.addColorStop(0, shade(color, .45)); bg.addColorStop(1, shade(color, -.25)); disc(r, bg);
    g.save(); g.beginPath(); g.arc(x, y, r * .95, 0, 6.283); g.clip(); g.fillStyle = 'rgba(255,255,255,.78)';
    for (let i = 0; i < 5; i++) { const a0 = i * 1.2566; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k <= 12; k++) { const a = a0 + k * .14, rad = r * k / 12; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
      for (let k = 12; k >= 0; k--) { const a = a0 + .45 + k * .14, rad = r * k / 12; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } g.fill(); }
    g.restore(); g.strokeStyle = 'rgba(10,6,30,.28)'; g.lineWidth = r * .07; g.beginPath(); g.arc(x, y, r * .965, 0, 6.283); g.stroke(); gloss(g, x, y, r);
  }
}
function gemSprite(color) {
  return makeSprite('gem' + color, (g, x, y, r) => {
    const T = y - r * .62, M = y - r * .12, B = y + r * 1.0, W = r * 1.08, w = r * .56;     // table, girdle, tip
    const P = { tl: [x - w, T], tr: [x + w, T], gl: [x - W, M], gr: [x + W, M], b: [x, B], tm: [x, T], gm1: [x - W * .36, M], gm2: [x + W * .36, M] };
    const tri = (a, b, c, k) => { g.fillStyle = shade(color, k); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); g.fill(); };
    tri(P.tl, P.gl, P.gm1, .35); tri(P.tl, P.gm1, P.tm, .5); tri(P.tm, P.gm1, P.gm2, .62); tri(P.tm, P.gm2, P.tr, .42); tri(P.tr, P.gm2, P.gr, .18);   // crown
    tri(P.gl, P.b, P.gm1, -.05); tri(P.gm1, P.b, P.gm2, .12); tri(P.gm2, P.b, P.gr, -.32);                                                        // pavilion
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = r * .07; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(...P.tl); g.lineTo(...P.tr); g.lineTo(...P.gr); g.lineTo(...P.b); g.lineTo(...P.gl); g.closePath(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = r * .04; g.beginPath(); g.moveTo(...P.gl); g.lineTo(...P.gr); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(x - r * .3, y - r * .4, r * .16, r * .07, -.5, 0, 6.283); g.fill();
  });
}
function shadowSprite() {
  return makeSprite('shadow', (g, x, y, r) => {
    const bg = g.createRadialGradient(x - r * .3, y - r * .35, r * .05, x, y, r);
    bg.addColorStop(0, '#3a3060'); bg.addColorStop(.55, '#15112a'); bg.addColorStop(1, '#05040c');
    g.fillStyle = bg; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(140,110,255,.7)'; g.lineWidth = r * .07; g.beginPath(); g.arc(x, y, r * .94, 0, 6.283); g.stroke();
    g.strokeStyle = '#ff4d8d'; g.lineWidth = r * .14; g.lineCap = 'round'; g.beginPath();
    g.moveTo(x - r * .32, y - r * .32); g.lineTo(x + r * .32, y + r * .32); g.moveTo(x + r * .32, y - r * .32); g.lineTo(x - r * .32, y + r * .32); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(x - r * .35, y - r * .45, r * .22, r * .12, -.6, 0, 6.283); g.fill();
  });
}
function glossSprite() { return makeSprite('gloss', (g, x, y, r) => gloss(g, x, y, r)); }
const drawSpr = (img, x, y, rr) => { const d = rr * SPR / SPR_R; cx.drawImage(img, x - d / 2, y - d / 2, d, d); };
/* the same art pre-rendered at the screen's real pixel size (radius in 2 px steps) so each bubble is one unscaled blit */
const pxCache = {};
function pxSprite(kind, rpx) {
  const key = kind + '|' + rpx; if (pxCache[key]) return pxCache[key];
  const D = Math.ceil(rpx * 3.4) | 1, c = document.createElement('canvas'); c.width = c.height = D; const g = c.getContext('2d'), m = D / 2;
  if (kind !== SHADOW) {                          // soft halo in the bubble's colour
    const hg = g.createRadialGradient(m, m, rpx * .6, m, m, m); hg.addColorStop(0, COLORS[kind] + '55'); hg.addColorStop(1, COLORS[kind] + '00');
    g.fillStyle = hg; g.fillRect(0, 0, D, D);
  }
  { const sy = m + rpx * (PARENTS[kind] ? .95 : .62), sg = g.createRadialGradient(m, sy, 0, m, sy, rpx * .95);   // contact shadow
    sg.addColorStop(0, 'rgba(4,2,16,.5)'); sg.addColorStop(1, 'rgba(4,2,16,0)'); g.fillStyle = sg;
    g.save(); g.translate(m, sy); g.scale(1, .42); g.translate(-m, -sy); g.beginPath(); g.arc(m, sy, rpx * .95, 0, 6.283); g.fill(); g.restore(); }
  const art = kind === SHADOW ? shadowSprite() : PARENTS[kind] ? gemSprite(COLORS[kind]) : ballSprite(COLORS[kind]);
  const r = PARENTS[kind] ? rpx * 1.3 : rpx, d = r * SPR / SPR_R; g.drawImage(art, m - d / 2, m - d / 2, d, d);
  return (pxCache[key] = c);
}

/* ambient life behind the board: a different atmosphere for every world */
const AMB_STYLE = [
  { n: 34, kind: 'star', col: ['#ffffff', '#cfd6ff'] },
  { n: 8, kind: 'bokeh', col: ['#ff4d6d', '#3fa9ff', '#ffd23f', '#b46bff'] },
  { n: 42, kind: 'snow', col: ['#e6f8ff'] },
  { n: 7, kind: 'bokeh', col: ['#ff7aa8', '#ffb35c', '#7ad8ff'] },
  { n: 10, kind: 'fog', col: ['#5a4b9a'] },
  { n: 26, kind: 'dust', col: ['#ffd98a'] },
  { n: 7, kind: 'ripple', col: ['#7fd8cf'] },
  { n: 30, kind: 'star', col: ['#9fb4ff', '#e0b0ff'] },
  { n: 24, kind: 'dust', col: ['#9be37a'] },
  { n: 10, kind: 'fog', col: ['#5fb8c8'] },
  { n: 26, kind: 'dust', col: ['#ffcf6b'] },
  { n: 8, kind: 'bokeh', col: ['#ff4d6d', '#3fa9ff', '#ffd23f', '#b46bff', '#36d68a'] }
];
let amb = null, ambCh = -1;
function ambient(ci, t) {
  const st = AMB_STYLE[ci] || AMB_STYLE[0]; if (st.kind === 'bokeh') return;
  if (ambCh !== ci || !amb) { ambCh = ci; const r = mulberry32(99 + ci);
    amb = Array.from({ length: st.n }, () => ({ x: r() * W, y: r() * H, s: r(), ph: r() * 6.283, c: st.col[Math.floor(r() * st.col.length)] })); }
  const calm = SET.calm, tt = calm ? 0 : t;
  for (const a of amb) {
    let x = a.x, y = a.y;
    if (st.kind === 'snow') { y = (a.y + tt * (10 + a.s * 18)) % (H + 20) - 10; x = a.x + Math.sin(tt * .6 + a.ph) * 8;
      cx.globalAlpha = .25 + a.s * .35; cx.fillStyle = a.c; cx.beginPath(); cx.arc(x, y, .8 + a.s * 1.8, 0, 6.283); cx.fill(); }
    else if (st.kind === 'star') { cx.globalAlpha = (.15 + .5 * a.s) * (.6 + .4 * Math.sin(tt * (1 + a.s * 2) + a.ph)); cx.fillStyle = a.c;
      cx.beginPath(); cx.arc(x, y, .6 + a.s * 1.2, 0, 6.283); cx.fill(); }
    else if (st.kind === 'bokeh') { x = (a.x + Math.sin(tt * .07 + a.ph) * 30); y = (a.y + Math.cos(tt * .05 + a.ph) * 24);
      const rr = 16 + a.s * 26; cx.globalAlpha = .22 + a.s * .14; cx.drawImage(sprite(a.c), x - rr, y - rr, rr * 2, rr * 2); }
    else if (st.kind === 'fog') { x = (a.x + tt * (4 + a.s * 6)) % (W + 160) - 80;
      cx.globalAlpha = .07; cx.fillStyle = a.c; cx.beginPath(); cx.ellipse(x, y, 70 + a.s * 60, 26 + a.s * 18, 0, 0, 6.283); cx.fill(); }
    else if (st.kind === 'dust') { y = (a.y - tt * (6 + a.s * 10) % (H + 20) + H + 20) % (H + 20) - 10; x = a.x + Math.sin(tt * .8 + a.ph) * 5;
      cx.globalAlpha = .2 + a.s * .3; cx.fillStyle = a.c; cx.fillRect(x, y, 1.4, 1.4); }
    else if (st.kind === 'ripple') { const k = ((tt * .18 + a.ph / 6.283) % 1);
      cx.globalAlpha = .14 * (1 - k); cx.strokeStyle = a.c; cx.lineWidth = 1.2; cx.beginPath(); cx.ellipse(x, y, 8 + k * 70, (8 + k * 70) * .45, 0, 0, 6.283); cx.stroke(); }
  }
  cx.globalAlpha = 1;
}

/* ---------- audio ---------- */
let ac = null, master = null, musicBus = null;
function audioOn() {
  if (ac) { if (ac.state !== 'running' && ac.state !== 'closed') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } if (ac.state === 'closed') ac = null; else return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 1;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .15; master.connect(comp); comp.connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = .11; musicBus.connect(ac.destination);
    pulseW = {}; noiseBuf = null; musicNext = 0;
    ac.onstatechange = () => { if (ac && ac.state === 'running') musicNext = 0;                       // pick the beat up cleanly after a pause
      else if (ac && ac.state === 'interrupted' && !document.hidden) setTimeout(() => { try { ac.resume(); } catch (e) {} }, 400); };
  } catch (e) { ac = null; }
}
['pointerdown', 'touchend', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (ac && ac.state !== 'running') audioOn(); if (ac) startMusic(); }, { passive: true }));
function tone(f, type, vol, len, at = 0, bus) {
  if (!ac || !SET.sound && bus !== musicBus) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01);
  g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g); g.connect(bus || master); o.start(t); o.stop(t + len + .05);
}
/* ---------- sound effects: chiptune, in the key and scale of whatever song is playing ---------- */
function songHz() {                              // the current song's pentatonic scale, transposed like the music
  const ch = G && G.cfg && G.cfg.chapter != null ? CHAPTERS[G.cfg.chapter] : CHAPTERS[0], s = SONGS[curSong] || SONGS.theme;
  const tr = s.half ? (((ch.key + 6) % 12) - 6) >> 1 : ((ch.key + 6) % 12) - 6;
  return { deg: s.deg, hz: n => s.base * Math.pow(2, (n + tr) / 12) };
}
function sfx(f, wave, vol, len, at = 0, f2) {     // one blip: pulse (number = duty) / 'tri' / 'sine' / 'saw', optional pitch glide to f2
  if (!ac || !SET.sound) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  if (typeof wave === 'number') o.setPeriodicWave(pulseWave(wave)); else o.type = wave === 'tri' ? 'triangle' : wave === 'saw' ? 'sawtooth' : wave;
  o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len * .9);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + len);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + len + .02);
}
function noiseHit(vol, len, type, from, to, at = 0) {
  if (!ac || !SET.sound) return; const t = ac.currentTime + at;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * .3, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = noiseBuf; src.loop = true;
  f.type = type; f.Q.value = type === 'bandpass' ? 1.2 : .7; f.frequency.setValueAtTime(from, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + len + .02);
}
function duck(sec) {                             // let a jingle sit on top of the music
  if (!ac || !musicBus) return; const t = ac.currentTime, base = .11;
  musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(base * .3, t, .04); musicBus.gain.setTargetAtTime(base, t + sec, .35);
}
let lastPopAt = 0;
function note(step, big, kind) {                 // a bubble pops: climbs the scale as the chain grows
  if (!ac || !SET.sound) return;
  const { deg, hz } = songHz(), oct = Math.min(2, Math.floor(step / 5)), f = hz(12 + deg[step % 5] + 12 * oct), now = ac.currentTime, crowd = now - lastPopAt < .025; lastPopAt = now;
  if (big) {                                     // rainbow: fast arpeggio sweep + whoosh
    deg.concat(12).forEach((d, i) => sfx(hz(24 + d), .25, .11, .14, i * .035)); noiseHit(.16, .35, 'bandpass', 600, 5000); sfx(f / 2, 'tri', .3, .4); return;
  }
  sfx(f, .25, crowd ? .07 : .13, .11); if (!crowd) sfx(f / 2, 'tri', .22, .16);
  if (kind >= 4 && kind <= 6) { sfx(f * 2, .125, .07, .2, .03); sfx(f * 3, .125, .05, .22, .06); }   // gems sparkle
}
function tapSound() { const { hz } = songHz(); noiseHit(.12, .18, 'bandpass', 500, 3500); sfx(hz(12), .5, .1, .09); sfx(hz(24), .25, .06, .12, .03); }
function mixNote(kind) { const { hz } = songHz(); sfx(hz(19), .125, .1, .25); sfx(hz(24), .125, .1, .3, .05); sfx(hz(31), .125, .05, .35, .1); noiseHit(.05, .2, 'highpass', 6000); }
function starDing(i) { const { hz, deg } = songHz(), n = 24 + deg[(i * 2) % 5]; sfx(hz(n), .25, .14, .14); sfx(hz(n + 12), .125, .12, .45, .07); noiseHit(.04, .3, 'highpass', 8000, 0, .07); }
function thump() { tapSound(); }
function helperSound() { const { hz, deg } = songHz(); [0, 2, 4].forEach((j, i) => sfx(hz(24 + deg[j]), .25, .12, .18, i * .06)); }
function boomSound() { noiseHit(.5, .28, 'lowpass', 900); sfx(70, 'tri', .5, .5, 0, 30); }
function crackSound() { noiseHit(.12, .07, 'highpass', 5000); sfx(2093, .125, .05, .04); sfx(2794, .125, .04, .05, .02); }
function paintSound() { sfx(300, 'sine', .22, .16, 0, 900); sfx(1200, .125, .05, .08, .1); }
function magnetSound() { sfx(90, 'tri', .3, .45, 0, 220); sfx(180, .5, .05, .4, 0, 440); }
function shadowSound() { sfx(116, .5, .12, .4, 0, 70); sfx(110, .25, .1, .4, 0, 66); noiseHit(.08, .25, 'lowpass', 900, 200); }
function milestone(n) {                          // chain milestones: a short rising run, bigger each time
  const { hz, deg } = songHz(), len = n >= 20 ? 6 : 4; duck(.6);
  for (let i = 0; i < len; i++) sfx(hz(24 + deg[i % 5] + 12 * Math.floor(i / 5)), .25, .11, .1, i * .045);
  if (n >= 20) noiseHit(.14, .5, 'highpass', 3500, 0, len * .045);
}
function fanfare(stars) {                        // level result: a jingle in the song's key
  if (!ac || !SET.sound) return; const { hz, deg } = songHz(); duck(2.2);
  if (!stars) { [7, 5, 3].forEach((d, i) => sfx(hz(12 + d), .5, .1, .28, i * .22, hz(12 + d - 1))); sfx(hz(-12), 'tri', .25, .6, .66); return; }
  [12 + deg[0], 12 + deg[2], 12 + deg[3], 24 + deg[0]].forEach((n, i) => { sfx(hz(n), .25, .12, .14, i * .09); sfx(hz(n - 12), 'tri', .2, .14, i * .09); });
  const last = .36; [24 + deg[0], 24 + deg[2], 24 + deg[3]].forEach((n, i) => sfx(hz(n), i ? .125 : .25, .09, .7, last + i * .01));
  sfx(hz(deg[0]), 'tri', .3, .8, last); noiseHit(.1, .6, 'highpass', 4000, 0, last);
  if (stars === 3) [36, 31, 28].forEach((n, i) => sfx(hz(n), .125, .05, .2, last + .25 + i * .06));
}
function fullSound() { duck(1.4); noiseHit(.2, .6, 'lowpass', 3000, 200); sfx(220, .5, .14, .8, 0, 55); }
function uiClick() { if (ac && SET.sound) sfx(1320, .125, .05, .04); }
/* ---------- music: original chiptune, 150 bpm punk-pop feel, composed for Huebang ----------
   Song in D major / B minor. Notes are semitones above D4; [step, length, note], 16 steps per bar.
   Verse: Bm G D A ×2. Chorus: G D A Bm / G D A A. Each world plays it in its own key. */
const SONG = {
  chords: { A: [9, 5, 0, 7, 9, 5, 0, 7], B: [5, 0, 7, 9, 5, 0, 7, 7] },      // bar roots (Bm=9, G=5, D=0, A=7)
  minor: { 9: true },
  lead: {
    A: [[[0,2,9],[2,2,12],[4,4,16],[8,2,14],[10,2,12],[12,4,9]], [[0,2,9],[2,2,12],[4,2,12],[6,2,14],[8,4,12],[12,2,9],[14,2,7]],
        [[0,4,7],[4,2,4],[6,2,7],[8,6,12],[14,2,14]],          [[0,4,11],[4,4,7],[8,4,14],[12,4,11]],
        [[0,2,9],[2,2,12],[4,4,16],[8,2,17],[10,2,16],[12,4,14]], [[0,2,12],[2,2,9],[4,2,12],[6,2,17],[8,4,16],[12,4,12]],
        [[0,2,14],[2,2,16],[4,4,19],[8,2,16],[10,2,14],[12,4,12]], [[0,4,11],[4,2,14],[6,2,11],[8,8,7]]],
    B: [[[0,4,21],[4,2,19],[6,2,17],[8,4,19],[12,4,21]], [[0,6,19],[6,2,16],[8,4,12],[12,4,16]],
        [[0,4,14],[4,2,16],[6,2,14],[8,4,11],[12,4,7]],   [[0,2,9],[2,2,12],[4,2,16],[6,2,21],[8,8,19]],
        [[0,4,21],[4,2,19],[6,2,17],[8,4,19],[12,4,21]], [[0,6,19],[6,2,16],[8,4,24],[12,4,23]],
        [[0,2,14],[2,2,16],[4,4,19],[8,4,23],[12,4,21]], [[0,8,19],[12,2,14],[14,2,11]]]
  },
  order: ['A', 'B']
};
let musicTimer = null, musicNext = 0, musicPos = 0, pulseW = {}, noiseBuf = null;
function pulseWave(duty) {                       // NES-style pulse channel (12.5% / 25% duty)
  if (pulseW[duty]) return pulseW[duty];
  const n = 32, re = new Float32Array(n), im = new Float32Array(n);
  for (let k = 1; k < n; k++) re[k] = 2 * Math.sin(Math.PI * k * duty) / (Math.PI * k);
  return (pulseW[duty] = ac.createPeriodicWave(re, im));
}
function chip(f, kind, vol, t, len) {
  const o = ac.createOscillator(), g = ac.createGain();
  if (kind === 'tri') o.type = 'triangle'; else o.setPeriodicWave(pulseWave(kind));
  o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + len * .7); g.gain.linearRampToValueAtTime(0, t + len * .98);
  o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + len);
}
function drum(kind, t, vol) {
  if (kind === 'k') {
    const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + .12);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .14); o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + .15); return;
  }
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * .3, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), len = kind === 's' ? .13 : kind === 'o' ? .16 : kind === 'c' ? .28 : .035;
  src.buffer = noiseBuf; f.type = kind === 's' ? 'bandpass' : 'highpass'; f.frequency.value = kind === 's' ? 1800 : kind === 'c' ? 4500 : 7000;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  src.connect(f); f.connect(g); g.connect(musicBus); src.start(t); src.stop(t + len + .01);
}
/* Second track, "Overdrive": original chiptune metal in E minor. Notes are semitones above E4. Riff: Em Em C D / Em Em C B (gallop chugs).
   Solo: Am C D Em / Am C B B (straight chugs, double kick, harmonic-minor runs). Plays in Endless mode. */
const METAL = {
  roots: { R: [0, 0, -4, -2, 0, 0, -4, -5], S: [-7, -4, -2, 0, -7, -4, -5, -5] },
  lead: {
    R: [[], [], [], [[8,2,10],[10,2,12],[12,2,14],[14,2,15]],
        [[0,4,12],[4,2,10],[6,2,12],[8,4,15],[12,4,14]], [[0,2,12],[2,2,10],[4,2,7],[6,2,10],[8,8,7]],
        [[0,4,8],[4,2,7],[6,2,8],[8,4,12],[12,4,15]],     [[0,6,11],[6,2,12],[8,4,14],[12,4,11]]],
    S: [[[0,1,17],[1,1,15],[2,1,12],[3,1,15],[4,1,17],[5,1,15],[6,1,12],[7,1,15],[8,4,19],[12,4,17]],
        [[0,1,15],[1,1,12],[2,1,8],[3,1,12],[4,1,15],[5,1,12],[6,1,8],[7,1,12],[8,8,20]],
        [[0,2,22],[2,2,17],[4,2,14],[6,2,17],[8,4,22],[12,2,20],[14,2,19]],
        [[0,8,19],[8,2,15],[10,2,14],[12,4,12]],
        [[0,1,17],[1,1,15],[2,1,12],[3,1,15],[4,1,17],[5,1,15],[6,1,12],[7,1,15],[8,4,19],[12,4,17]],
        [[0,4,20],[4,4,19],[8,4,15],[12,4,12]],
        [[0,2,11],[2,2,14],[4,2,19],[6,2,23],[8,8,19]],
        [[0,1,19],[1,1,17],[2,1,15],[3,1,14],[4,1,12],[5,1,11],[6,2,7],[8,8,11]]]
  },
  gallop: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]
};
function leadV(f, t, len, vol) {                 // lead with a little delayed vibrato on long notes
  const o = ac.createOscillator(), g = ac.createGain(); o.setPeriodicWave(pulseWave(.25)); o.frequency.setValueAtTime(f, t);
  if (len > .3) { const l = ac.createOscillator(), d = ac.createGain(); l.frequency.value = 6; d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(f * .012, t + .25);
    l.connect(d); d.connect(o.frequency); l.start(t); l.stop(t + len); }
  g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + len * .8); g.gain.linearRampToValueAtTime(0, t + len * .98);
  o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + len);
}
function chug(f, t, len, vol, power) {           // "distorted" rhythm guitar: two detuned pulses, + fifth for power chords
  const parts = power ? [1, 1.4983, 2] : [1];
  for (const m of parts) for (const det of [-6, 6]) {
    const o = ac.createOscillator(), g = ac.createGain(); o.setPeriodicWave(pulseWave(.25)); o.frequency.setValueAtTime(f * m, t); o.detune.value = det;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + len + .02);
  }
}
/* Third track, "Countdown": original, tense, in A minor with a Phrygian edge (Bb over A, E major as the dominant). 132 bpm.
   Verse: a heartbeat kick, ticking hats, a low pulsing bass and a 16th-note arpeggio under long held lead notes.
   Build: the lead climbs in eighths, the bass doubles to 16ths, and the last bar runs down the scale into a snare roll.
   Notes are semitones above A3. Plays on hard and super hard levels. */
const TENSION = {
  roots: { A: [0, 0, -4, -5, 0, 0, 1, -5], B: [5, 5, 0, 0, 1, 1, -5, -5] },
  major: { '-4': 1, '-5': 1, '1': 1 },
  lead: {
    A: [[[0,16,12]], [[0,8,15],[8,8,13]], [[0,16,12]], [[0,8,11],[8,8,7]],
        [[0,16,12]], [[0,8,15],[8,4,17],[12,4,15]], [[0,12,13],[12,4,12]], [[0,8,11],[8,4,14],[12,4,11]]],
    B: [[[0,4,17],[4,4,20],[8,4,24],[12,4,20]], [[0,8,22],[8,8,20]], [[0,4,15],[4,4,19],[8,4,24],[12,4,19]], [[0,16,24]],
        [[0,4,13],[4,4,17],[8,4,20],[12,4,25]], [[0,8,24],[8,8,22]], [[0,4,19],[4,4,23],[8,4,26],[12,4,23]],
        [[0,2,29],[2,2,27],[4,2,26],[6,2,24],[8,2,23],[10,2,20],[12,4,19]]]
  }
};
function tensionStep(step, bar, t, sx, hz) {
  const sec = bar < 8 ? 'A' : 'B', b = bar & 7, root = TENSION.roots[sec][b], build = sec === 'B', calm = SET.calm;
  const third = TENSION.major[root] ? 4 : 3, arp = [0, 7, 12, 7, third, 7, 12, third + 12];
  for (const [st, len, n] of TENSION.lead[sec][b]) if (st === step) leadV(hz(n), t, len * sx * .95, build ? .17 : .14);
  if (build || step % 2 === 0) chip(hz(root - 24), 'tri', step % 4 === 0 ? .62 : .42, t, sx * (build ? .9 : 1.7));   // the pulse underneath
  if (!calm) chip(hz(root + arp[step % 8]), .125, step % 4 === 0 ? .07 : .045, t, sx * .8);
  if (!calm) {
    if (step === 0 || step === 3 || (build && (step === 8 || step === 11))) drum('k', t, step % 8 === 0 ? .8 : .5);     // heartbeat
    if (build ? (step === 4 || step === 12) : step === 8) drum('s', t, .32);
    drum('h', t, step % 4 === 2 ? .07 : .035);                                                                     // the clock
    if (build && b === 0 && step === 0) drum('c', t, .24);
    if (b === 7 && step >= 8) drum('s', t, .1 + (step - 8) * .035);
  }
}
const SONGS = {
  theme: { bpm: 150, flowBpm: 162, base: 293.66, midi: 62, deg: [0, 2, 4, 7, 9], step: (...a) => themeStep(...a) },
  metal: { bpm: 168, flowBpm: 176, base: 329.63, midi: 64, deg: [0, 3, 5, 7, 10], half: true, step: (...a) => metalStep(...a) },
  tension: { bpm: 132, flowBpm: 140, base: 220, midi: 57, deg: [0, 3, 5, 7, 10], half: true, step: (...a) => tensionStep(...a) }
};
let curSong = 'theme', beatTimes = [], playStyle = 'chip';     // playStyle: what is sounding now; the 8-bit version covers until the recordings are loaded
function beatK() {                               // 1 on a beat, decaying to 0: drives the visual pulse
  if (!ac || !SET.music || SET.calm || ac.state !== 'running') return 0; const now = ac.currentTime;
  for (let i = beatTimes.length - 1; i >= 0; i--) if (beatTimes[i][0] <= now) return beatTimes[i][1] * Math.exp(-(now - beatTimes[i][0]) * 7);
  return 0;
}
function wantedSong() {
  const c = G && G.cfg; if (!c) return 'theme';
  if (c.mode === 'trial' || G.vt) return c.imp ? 'metal' : 'tension';
  if (c.mode === 'flow') return 'metal';                     // Overdrive: endless mode only
  return c.mode === 'level' && (c.hard || c.role === 'super') ? 'tension' : 'theme';   // the main theme everywhere else; Countdown on hard levels
}
function themeStep(step, bar, t, sx, hz) {
  const sec = SONG.order[bar >> 3], b = bar & 7, root = SONG.chords[sec][b], chorus = sec === 'B', calm = SET.calm;
  for (const [st, len, n] of SONG.lead[sec][b]) if (st === step) chip(hz(n), chorus ? .25 : .125, .2, t, len * sx * .95);
  if (step % 2 === 0) { const bn = root - 24 + (step === 12 ? 12 : 0); chip(hz(bn), 'tri', .55, t, sx * 1.8); chip(hz(bn + 12), .5, .05, t, sx * 1.2); }
  if (chorus && !calm) { const tones = [0, SONG.minor[root] ? 3 : 4, 7, 12]; chip(hz(root + 12 + tones[step % 4]), .125, .06, t, sx * .9); }
  if (!calm) {
    if (step === 0 || step === 8 || (chorus && (step === 4 || step === 12)) || (!chorus && step === 10)) drum('k', t, .7);
    if (step === 4 || step === 12) drum('s', t, .35);
    if (step % 2 === 0) drum(chorus && step % 4 === 2 ? 'o' : 'h', t, chorus ? .12 : .09);
    if (b === 7 && step >= 12) drum('s', t, .22);
  }
}
function metalStep(step, bar, t, sx, hz) {
  const sec = bar < 8 ? 'R' : 'S', b = bar & 7, root = METAL.roots[sec][b], solo = sec === 'S', calm = SET.calm;
  for (const [st, len, n] of METAL.lead[sec][b]) if (st === step) leadV(hz(n), t, len * sx * .95, solo ? .19 : .16);
  const hit = solo ? step % 2 === 0 : METAL.gallop.includes(step);
  if (hit) chug(hz(root - 12), t, step === 0 || step === 8 ? sx * 2.4 : sx * .8, step === 0 ? .1 : .075, step === 0 || step === 8);
  if (step % 2 === 0) chip(hz(root - 24), 'tri', .6, t, sx * 1.7);
  if (!calm) {
    if (solo ? true : [0, 3, 6, 8, 11, 14].includes(step)) drum('k', t, solo ? .5 : .75);                  // double kick in the solo
    if (step === 4 || step === 12) drum('s', t, .42);
    if (!solo && step % 2 === 0) drum('h', t, .08);
    if (solo && step % 4 === 0) drum('o', t, .1);
    if (step === 0 && (b % 4 === 0)) drum('c', t, .22);
    if (b === 7 && step >= 8) drum('s', t, .16 + (step - 8) * .03);                                       // build-up roll
  }
}
function musicTick() {
  if (!ac || !SET.music || ac.state !== 'running') return;
  const ch = G && G.cfg && G.cfg.chapter != null ? CHAPTERS[G.cfg.chapter] : CHAPTERS[0];
  if (SET.style !== 'chip' && !MIX.ready(SET.style)) MIX.load(ac, SET.style);
  if (musicNext < ac.currentTime) musicNext = ac.currentTime + .06;
  while (musicNext < ac.currentTime + .25) {
    let step = musicPos % 16;
    if (step === 0 || (musicPos % 4 === 0 && wantedSong() !== curSong)) {          // switch songs on the next beat, restart from bar 1
      const w = wantedSong(); if (w !== curSong) { curSong = w; musicPos = 0; step = 0; }
    }
    if (musicPos % 4 === 0) playStyle = MIX.ready(SET.style) ? SET.style : 'chip';                     // a new style takes over on the next beat, same place in the song
    const flow = G && G.cfg && G.cfg.mode === 'flow', song = SONGS[curSong];
    const bpm = flow ? song.flowBpm : song.bpm, sx = 60 / bpm / 4, t = musicNext, bar = Math.floor(musicPos / 16) % 16;
    const tr = song.half ? (((ch.key + 6) % 12) - 6) >> 1 : ((ch.key + 6) % 12) - 6;                   // metal and Countdown move less between worlds: keeps the low notes heavy
    const hz = n => song.base * Math.pow(2, (n + tr) / 12);
    if (playStyle === 'chip') song.step(step, bar, t, sx, hz);
    else MIX.step(ac, musicBus, playStyle, curSong, { step, bar, t, sx, m: n => song.midi + n + tr, calm: SET.calm, pass: Math.floor(musicPos / 256) });
    if (step % 4 === 0) { beatTimes.push([t, step === 0 ? 1 : .6]); if (beatTimes.length > 8) beatTimes.shift(); }
    musicNext += sx; musicPos++;
  }
}
function startMusic() { if (!musicTimer) musicTimer = setInterval(musicTick, 40); }
/* haptics: native when wrapped with Capacitor, vibration API otherwise */
let lastBuzz = 0;
function buzz(ms) {
  if (!SET.haptics) return;
  const now = performance.now(); if (ms < 20 && now - lastBuzz < 70) return; lastBuzz = now;     // at most ~14 light taps a second
  try { const Hp = nativePlugin('Haptics');
    if (Hp) { Hp.impact({ style: ms > 20 ? 'MEDIUM' : 'LIGHT' }); return; } navigator.vibrate && navigator.vibrate(ms); } catch (e) {}
}

/* ---------- state ---------- */
let G = null;
const S = {
  stars: store.get('stars', {}), flowBest: store.get('flowBest', {}),
  streak: store.get('streak', 0), best: store.get('bestStreak', 0), lastDaily: store.get('lastDaily', 0),
  freezes: store.get('freezes', 0), daily: store.get('dailyResult', null), seenTeach: store.get('seenTeach', {}),
  tutorialDone: store.get('tutorialDone', false), winStreak: store.get('winStreak', 0), fails: store.get('fails', {}), skipped: store.get('skipped', {}), seen: store.get('seenTypes', {}),
  vault: store.get('vault', null),
  stats: Object.assign({ pops: 0, rainbows: 0, helpers: 0, bestChain: 0, flows: 0 }, store.get('stats', {})),
  trophies: store.get('trophies', null), skinsSeen: store.get('skinsSeen', { glass: 1 }),
  epoch: store.get('epoch', 0), review: store.get('review', { n: 0, last: 0 }), askedRemind: store.get('askedRemind', false)
};
function saveState() {
  store.set('stars', S.stars); store.set('flowBest', S.flowBest); store.set('streak', S.streak); store.set('bestStreak', S.best);
  store.set('seenTypes', S.seen); store.set('lastDaily', S.lastDaily); store.set('freezes', S.freezes); store.set('dailyResult', S.daily); store.set('seenTeach', S.seenTeach);
  store.set('tutorialDone', S.tutorialDone); store.set('winStreak', S.winStreak); store.set('fails', S.fails); store.set('skipped', S.skipped);
  if (S.vault && !Vt.preview) store.set('vault', S.vault);
  store.set('stats', S.stats); if (S.trophies) store.set('trophies', S.trophies); store.set('skinsSeen', S.skinsSeen);
  store.set('epoch', S.epoch); store.set('review', S.review); store.set('askedRemind', S.askedRemind);
  cloudPush();
}
{ const sk = store.get('skin', 'glass'); SKIN = skinOk(sk) ? sk : 'glass'; }     // a style stays only while its stars are still there (e.g. after a reset)

/* ---------- input ---------- */
cv.addEventListener('pointerdown', e => {
  audioOn(); startMusic(); if (!G || G.over || G.paused || (G.tapsLeft <= 0 && !hasHelper(G)) || G.cfg.mode === 'attract') return;
  if (G.cfg.mode === 'trial') { Vt.down(e); return; }
  if (G.busy && (G.cfg.mode !== 'flow' || G.t - (G.lastTap || 0) < 0.35)) return;   // endless: tap again mid-chain
  const p = fieldXY(e);
  if (G.cfg.mode === 'flow') { G.lastTap = G.t; tapAt(p.x, p.y); return; }            // endless stays instant
  G.aim = { x: p.x, y: p.y, id: e.pointerId, t0: G.t }; try { cv.setPointerCapture(e.pointerId); } catch (er) {}
});
function fieldXY(e) { const r = cv.getBoundingClientRect(), kx = cv.width / r.width, ky = cv.height / r.height;
  return { x: Math.max(0, Math.min(W, ((e.clientX - r.left) * kx - offX) / scale)), y: Math.max(0, Math.min(H, ((e.clientY - r.top) * ky - offY) / scale)) }; }
cv.addEventListener('pointermove', e => { if (G && G.aim && G.aim.id === e.pointerId) { const p = fieldXY(e); G.aim.x = p.x; G.aim.y = p.y; } });
cv.addEventListener('pointerup', e => {
  if (!G || !G.aim || G.aim.id !== e.pointerId) return; const a = G.aim; G.aim = null;
  if (G.over || G.paused || G.busy) return; G.lastTap = G.t;
  if (G.t - a.t0 > .25 && !S.seen.aim) { S.seen.aim = 1; saveState(); }
  tapAt(a.x, a.y);
});
cv.addEventListener('pointercancel', () => { if (G) G.aim = null; });
/* a tap: on a helper bubble it fires the helper for free, anywhere else it spends a spark */
function placeTap(g, x, y) {
  const h = g.bubbles.find(b => b.alive && b.pw && (b.x - x) ** 2 + (b.y - y) ** 2 < (b.r + 18) ** 2);
  if (h) { fireHelper(g, h); return 'helper'; }
  if (g.tapsLeft <= 0) return null;
  g.tapsLeft--; g.busy = true; g.chain = 0; g.cur = { pops: [], chain: 0 }; g.tapLog.push(g.cur);
  const big = (g.bigSpark && g.tapLog.length === 1 ? 1.4 : 1) * (g.bigNext ? 2.4 : 1); g.bigNext = false;
  g.rings.push({ id: ++ringSeq, x, y, kind: 'spark', R: RING.spark * big, t: 0, depth: 0, hit: new Set(), big: big > 2 });
  return 'tap';
}
function tapAt(x, y) {
  G.hand = null; G.callout = null;
  const k = placeTap(G, x, y); if (!k) return;
  if (G.cfg.level === 1 && !S.tutorialDone) { S.tutorialDone = true; saveState(); }
  if (k === 'tap') { thump(); buzz(12); }
  hint(false); updHud();
}
function drawAim(g) {
  const a = g.aim, helper = g.bubbles.find(b => b.alive && b.pw && (b.x - a.x) ** 2 + (b.y - a.y) ** 2 < (b.r + 18) ** 2);
  const R = helper ? helper.r + 8 : RING.spark * (g.bigSpark && g.tapLog.length === 0 ? 1.4 : 1) * (g.bigNext ? 2.4 : 1), k = Math.min(1, (g.t - a.t0 - .12) * 6);
  cx.save(); cx.globalAlpha = .9 * k; cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.setLineDash([6, 6]); cx.lineDashOffset = -g.t * 30;
  cx.beginPath(); cx.arc(a.x, a.y, R, 0, 6.283); cx.stroke(); cx.setLineDash([]);
  cx.globalAlpha = .1 * k; cx.fillStyle = '#fff'; cx.fill();
  if (!helper) for (const b of g.bubbles) {            // what the spark will reach, and how far each of those will throw its own ring
    if (!b.alive || b.pw || b.kind === SHADOW) continue; const dd = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, rr = R + b.r; if (dd >= rr * rr) continue;
    const blocked = (b.lock && !g.unlocked) || b.ice > 0;
    cx.globalAlpha = (blocked ? .45 : 1) * k; cx.strokeStyle = '#fff'; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(b.x, b.y, b.r * VIS + 3, 0, 6.283); cx.stroke();
    if (blocked) continue;
    cx.globalAlpha = .32 * k; cx.strokeStyle = b.kind === RAINBOW ? '#fff' : COLORS[b.kind]; cx.lineWidth = 1.5;
    cx.beginPath(); cx.arc(b.x, b.y, b.kind === RAINBOW ? RING.rainbow : RING.color, 0, 6.283); cx.stroke(); }
  cx.restore();
}
function freeSpot(g, rng, rad) {
  let best = null, bd = -1;
  for (let i = 0; i < 24; i++) { const x = 40 + rng() * (W - 80), y = 120 + rng() * (H - 210);
    let d = 1e9; for (const b of g.bubbles) if (b.alive) d = Math.min(d, Math.hypot(b.x - x, b.y - y));
    if (d > rad) return { x, y }; if (d > bd) { bd = d; best = { x, y }; } }
  return best;
}
function grantHelpers(g) {
  const c = g.cfg; if (!c.helper || !c.goals) return;
  if (g.helpersGiven) return;                       // one helper a level: the first goal you meet earns it
  if (c.goals.some(gl => goalVal(gl, g) >= gl.n)) applyHelper(g, c.helper);
}
function applyHelper(g, id) {
  const rng = mulberry32((g.cfg.seed ^ Math.imul(++g.helpersGiven, 0x9E3779B1)) >>> 0), ui = g.cfg.mode !== 'sim';
  if (HELPER_BUBBLE[id]) { const p = freeSpot(g, rng, 34);
    g.bubbles.push({ x: p.x, y: p.y, vx: 0, vy: 0, r: 15, kind: RAINBOW, pw: id, alive: true, ph: 0, flash: .6, ice: 0, t0: g.t });
    if (ui && !S.seen.helper) { const hb = g.bubbles[g.bubbles.length - 1]; g.callout = { b: hb, text: t('co_helper'), t: 0 }; S.seen.helper = 1; saveState(); } }
  else if (id === 'tap') { g.tapsLeft++; g.bonusTaps++; }
  else if (id === 'rainbow') { for (let i = 0; i < 2; i++) { const p = freeSpot(g, rng, 26), a = rng() * 6.283;
    g.bubbles.push({ x: p.x, y: p.y, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, r: 12, kind: RAINBOW, ice: 0, alive: true, ph: 0, flash: .6, t0: g.t }); } }
  else if (id === 'pull') { let sx = 0, sy = 0, n = 0; for (const b of g.bubbles) if (b.alive && !b.pw) { sx += b.x; sy += b.y; n++; }
    if (n) g.magnets.push({ x: sx / n, y: sy / n, t: 0, big: true }); }
  else if (id === 'slow') g.slowF = .35;
  else if (id === 'melt') { for (const b of g.bubbles) if (b.alive && b.ice > 0) { b.ice = 0; b.flash = .4; if (ui) burst(b.x, b.y, '#ffb35c', 8, 80); } }
  else if (id === 'big') g.bigNext = true;
  if (ui) { toast(HELPER_ICON[id] + ' ' + t('hl_' + id), '#7cf3ff'); helperSound(); try { updHud(); } catch (e) {} }
}
function fireHelper(g, b) {
  b.alive = false; g.busy = true; g.chain = 0; g.cur = { pops: [], chain: 0 }; const id = b.pw, ui = g.cfg.mode !== 'sim';
  if (ui && g.cfg.mode !== 'trial') S.stats.helpers++;
  const live = g.bubbles.filter(o => o.alive && !o.pw && o.kind !== SHADOW);
  if (id === 'bomb') g.rings.push({ id: ++ringSeq, x: b.x, y: b.y, kind: 'spark', R: RING.bomb, t: 0, depth: 0, hit: new Set(), big: true });
  else if (id === 'prism') { const cnt = {}; for (const o of live) if (isColour(o.kind)) cnt[o.kind] = (cnt[o.kind] || 0) + 1;
    const k = +Object.keys(cnt).sort((a, c) => cnt[c] - cnt[a] || a - c)[0];
    live.filter(o => o.kind === k).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))
      .forEach((o, i) => g.delayed.push({ b: o, at: g.t + .1 + i * .05, depth: 1, force: true }));
    if (ui) g.beam = { x: b.x, y: b.y, t: 0, col: COLORS[k] || '#fff', kind: 'prism' }; }
  else if (id === 'bolt') { live.filter(o => Math.abs(o.y - b.y) < 26).sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))
      .forEach(o => g.delayed.push({ b: o, at: g.t + .05 + Math.abs(o.x - b.x) / 900, depth: 1, force: true }));
    if (ui) g.beam = { x: b.x, y: b.y, t: 0, col: '#fff27a', kind: 'bolt' }; }
  if (ui) { burst(b.x, b.y, null, 26, 160); g.shake = Math.max(g.shake, 8); g.flashT = .2; boomSound(); buzz(40);
    (g.waves || (g.waves = [])).push({ x: b.x, y: b.y, t: 0, col: '#ffffff', max: 220 }); }
}

/* ---------- simulation ---------- */
function burst(x, y, col, n, spd) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = spd * (.3 + Math.random());
    G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .55 + Math.random() * .4, t: 0, col: col || COLORS[i % 3], streak: i % 3 === 0 }); }
}
function droplets(x, y, col, n) {                 // heavy drops of colour that arc up and fall: the "splash" of a pop
  if (SET.calm || G.parts.length > 420) return;
  for (let i = 0; i < n; i++) { const a = -1.571 + (Math.random() - .5) * 2.6, s = 70 + Math.random() * 110;
    G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .6 + Math.random() * .35, t: 0, col, drop: 1.6 + Math.random() * 1.8, g: 520 }); }
}
function pop(b, depth) {
  b.alive = false;
  if (G.over && G.cfg.mode === 'flow') return;     // the run is over: rings may finish, the score is final
  if (b.kind === SHADOW) {                        // a trap: no ring, a penalty
    G.shadowPops++; G.byKind[SHADOW]++; G.score = Math.max(0, G.score - 10); G.cur.pops.push(SHADOW);
    burst(b.x, b.y, '#5b4b8a', 14, 90); shadowSound(); buzz(40); G.shake = Math.max(G.shake, 5);
    if (G.shadowPops === 1 && G.cfg.mode !== 'attract') toast(t('t_shadow'), '#9d8cff');
    updHud(true); return;
  }
  G.popped++; G.chain++; G.cur.chain = G.chain; G.byKind[b.kind]++;
  if (G.cfg.mode === 'level' || G.cfg.mode === 'daily' || G.cfg.mode === 'flow') { const st = S.stats; st.pops++; if (b.kind === RAINBOW) st.rainbows++; if (G.chain > st.bestChain) st.bestChain = G.chain; } if (b.kind >= 4 && b.kind <= 6) G.gems++; if (b.iced) G.iceBroken++;
  if (b.lock) G.locksPopped++;
  if (b.key && !G.unlocked) { G.unlocked = true;
    for (const o of G.bubbles) if (o.alive && o.lock) { o.flash = .5; if (G.cfg.mode !== 'sim') burst(o.x, o.y, '#ffd23f', 6, 70); }
    if (G.cfg.mode !== 'sim' && G.cfg.mode !== 'attract') { toast(t('t_unlock'), '#ffd23f'); crackSound(); } }
  if (b.twin != null) { const o = G.bubbles.find(x => x.alive && x !== b && x.twin === b.twin);
    if (o) { G.portals++; G.delayed.push({ b: o, at: G.t + .14, depth: depth + 1 }); if (G.cfg.mode !== 'sim') (G.beams || (G.beams = [])).push({ x1: b.x, y1: b.y, x2: o.x, y2: o.y, t: 0 }); } }
  G.bestChain = Math.max(G.bestChain, G.chain); G.score += G.chain; G.cur.pops.push(b.kind);
  if (b.paint) {                                   // paint: recolour instead of popping
    G.rings.push({ id: ++ringSeq, x: b.x, y: b.y, kind: 'paint', color: b.kind, R: RING.paint, t: 0, depth: depth + 1, hit: new Set() });
    paintSound();
  } else {
    G.rings.push({ id: ++ringSeq, x: b.x, y: b.y, kind: b.kind, R: b.kind === RAINBOW ? RING.rainbow : RING.color, t: 0, depth: depth + 1, hit: new Set() });
  }
  if (b.magnet) { G.magnets.push({ x: b.x, y: b.y, t: 0 }); magnetSound(); }
  burst(b.x, b.y, b.kind === RAINBOW ? null : COLORS[b.kind], b.kind === RAINBOW ? 22 : 10, 120);
  if (G.cfg.mode !== 'sim') droplets(b.x, b.y, b.kind === RAINBOW ? COLORS[G.popped % 3] : COLORS[b.kind], b.kind === RAINBOW ? 8 : 3);
  G.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, t: 0, life: .18, flash: b.r, col: b.kind === RAINBOW ? '#ffffff' : COLORS[b.kind] });
  G.heatCol = b.kind === RAINBOW ? '#ffffff' : COLORS[b.kind];
  if (!SET.calm && (b.kind === RAINBOW || [10, 20, 30, 45].includes(G.chain))) { (G.waves || (G.waves = [])).push({ x: b.x, y: b.y, t: 0, col: G.heatCol, max: b.kind === RAINBOW ? 230 : 150 + Math.min(G.chain, 45) * 3 }); G.shake = Math.max(G.shake, b.kind === RAINBOW ? 7 : 3 + G.chain / 10); }
  if (G.chain >= 3) (G.floats || (G.floats = [])).push({ x: b.x, y: b.y - 6, t: 0, n: G.chain, col: b.kind === RAINBOW ? '#ffffff' : COLORS[b.kind] });
  if (b.kind === RAINBOW && !SET.calm) G.flashT = .22;
  if (b.kind === RAINBOW || [10, 20, 30, 45].includes(G.chain)) G.zoom = Math.max(G.zoom || 0, b.kind === RAINBOW ? .045 : .02 + Math.min(G.chain, 45) / 1500);
  note(G.chain - 1, b.kind === RAINBOW, b.kind);
  if (b.kind === RAINBOW) { if (!SET.calm) G.shake = Math.max(G.shake, 7); buzz(25); } else buzz(6);
  if (G.cfg.mode !== 'attract') {
    if ([5, 10, 20, 30, 45].includes(G.chain)) milestone(G.chain);
    if (G.chain === 5) toast(t('t_nice'), '#ffffff');
    if (G.chain === 10) toast(t('t_great'), '#ffd23f');
    if (G.chain === 20) toast('HUEBANG!', '#ff4d6d');
    if (G.chain === 30) toast(t('t_unreal'), '#3fa9ff');
    if (G.chain === 45) toast(t('t_legend'), '#b46bff');
  }
  updHud(true);
}
function ringRadius(r) {
  if (r.t < T_GROW) { const k = r.t / T_GROW; return r.R * (1 - (1 - k) * (1 - k)); }
  if (r.t < T_GROW + T_HOLD) return r.R;
  return r.R * Math.max(0, 1 - (r.t - T_GROW - T_HOLD) / T_SHRINK);
}
function hits(r, b) {
  if (r.kind === 'spark' || r.kind === RAINBOW) return true;
  if (b.kind === RAINBOW || b.kind === SHADOW) return true;
  return b.kind === r.kind;
}
function step(dt) {
  const g = G; g.t += dt;
  const wantSlow = g.busy && g.chain >= 14 && !SET.calm && g.cfg.mode !== 'trial' ? 0.55 : 1; g.slow += (wantSlow - g.slow) * Math.min(1, dt * 4);
  const d = dt * g.slow, flow = g.cfg.mode === 'flow';
  if (flow && !g.over) spawnFlow(g, d);
  // magnets pull for about a second
  for (const m of g.magnets) {
    m.t += d; if (m.t > 1.1) continue; const MR = m.big ? 300 : 170, MA = m.big ? 380 : 300;
    for (const b of g.bubbles) { if (!b.alive || b.pw) continue; const dx = m.x - b.x, dy = m.y - b.y, dd = Math.hypot(dx, dy);
      if (dd < MR && dd > 4) { const a = MA * d * (1 - dd / MR); b.vx += dx / dd * a; b.vy += dy / dd * a; } }
  }
  if (g.delayed.length) {                          // portal twins, prism and bolt pops land a moment later
    const due = g.delayed.filter(x => x.at <= g.t); g.delayed = g.delayed.filter(x => x.at > g.t);
    for (const x of due) { const o = x.b; if (!o.alive) continue; if (o.lock && !g.unlocked) continue;
      if (o.ice > 0) { if (!x.force) { o.ice--; o.flash = .3; crackSound(); continue; } o.ice = 0; }
      pop(o, x.depth); }
  }
  g.magnets = g.magnets.filter(m => m.t <= 1.4);
  const vmax = (g.cfg.speed || 20) * 2 + 40;
  const wind = g.cfg.wind || 0, dm = d * (g.slowF || 1);
  for (const b of g.bubbles) {
    if (!b.alive) continue;
    if (b.pw) { b.ph += d * 3; if (b.flash > 0) b.flash -= d; continue; }      // helper bubbles wait where they appeared
    if (b.cham) { b.chT += d; if (b.chT > 1.6) { b.chT -= 1.6; b.kind = (b.kind + 1) % 3; b.flash = .18; } }   // chameleons cycle red, blue, yellow
    if (wind) { const dx = b.x - W / 2, dy = b.y - H * .52, dd = Math.hypot(dx, dy) + 1, w = wind * 55 * d;
      b.vx += (-dy / dd - dx / dd * .25) * w; b.vy += (dx / dd - dy / dd * .25) * w; }
    if (g.cfg.still) { b.vx *= Math.pow(.02, d); b.vy *= Math.pow(.02, d); }     // still water: anything pushed settles again
    else if (b.lane != null) { const k = Math.min(1, d * 2.5); b.vx += ((b.vx < 0 ? -1 : 1) * Math.abs(b.lv) - b.vx) * k; b.vy += ((b.lane - b.y) * 2 - b.vy) * k; }
    else if (b.orb) { const dx = b.x - W / 2, dy = b.y - 330, dd = Math.hypot(dx, dy) + .01, o = b.orb, k = Math.min(1, d * 3), pull = (o.R - dd) * 1.5;
      b.vx += ((-dy / dd) * o.w * o.R + dx / dd * pull - b.vx) * k; b.vy += ((dx / dd) * o.w * o.R + dy / dd * pull - b.vy) * k; }
    const v = Math.hypot(b.vx, b.vy); if (v > vmax) { b.vx *= vmax / v; b.vy *= vmax / v; }
    b.x += b.vx * dm; b.y += b.vy * dm; b.ph += d * 2; if (b.flash > 0) b.flash -= d;
    if (b.lane != null && !g.cfg.still) { if (b.x < -b.r) b.x = W + b.r; else if (b.x > W + b.r) b.x = -b.r; }      // rows run like conveyor belts
    else { if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); } if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); } }
    if (b.y < 70 + b.r) { b.y = 70 + b.r; b.vy = Math.abs(b.vy); } if (b.y > H - 40 - b.r) { b.y = H - 40 - b.r; b.vy = -Math.abs(b.vy); }
  }
  // colour mixing: two primary rings that truly cross bloom into a mixed ring (each ring mixes once)
  const live = g.rings.filter(r => isPrimary(r.kind) && r.t < T_GROW + T_HOLD && !r.mixedOnce);
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j]; if (a.kind === b.kind || a.mixedOnce || b.mixedOnce) continue;
    const ra = ringRadius(a), rb = ringRadius(b), dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy);
    if (dd >= (ra + rb) * MIX_DEPTH || dd < 1) continue;
    a.mixedOnce = b.mixedOnce = true;
    const k = (ra - (ra + rb - dd) / 2) / dd, mx = a.x + dx * k, my = a.y + dy * k, kind = mixOf(a.kind, b.kind);
    g.rings.push({ id: ++ringSeq, x: mx, y: my, kind, R: RING.mix, t: 0, depth: Math.max(a.depth, b.depth) + 1, bloom: true, hit: new Set() });
    g.mixes++; burst(mx, my, COLORS[kind], 14, 90); mixNote(kind); buzz(10);
    if (g.mixes === 1 && g.cfg.mode !== 'attract') toast(t({ 4: 't_purple', 5: 't_green', 6: 't_orange' }[kind]), COLORS[kind]);
  }
  for (const r of g.rings) {
    r.t += d; const rad = ringRadius(r); if (rad <= 0) continue; if (!r.hit) r.hit = new Set();
    if (r.kind === 'paint') {
      for (const b of g.bubbles) {
        if (!b.alive || r.hit.has(b) || !isColour(b.kind) || b.kind === r.color) continue;
        const dx = b.x - r.x, dy = b.y - r.y, rr = rad + b.r; if (dx * dx + dy * dy >= rr * rr) continue;
        r.hit.add(b); b.kind = r.color; b.flash = .35; g.painted++; updHud(true);
      }
      continue;
    }
    for (const b of g.bubbles) {
      if (!b.alive || b.pw) continue;
      const dx = b.x - r.x, dy = b.y - r.y, rr = rad + b.r; if (dx * dx + dy * dy >= rr * rr) continue;
      if (!hits(r, b)) continue;
      if (b.lock && !g.unlocked) { if (!r.hit.has(b)) { r.hit.add(b); b.flash = .15; } continue; }   // locked until a key pops
      if (b.ice > 0) { if (!r.hit.has(b)) { r.hit.add(b); b.ice--; b.flash = .3; crackSound(); burst(b.x, b.y, '#cfefff', 8, 70); } continue; }
      if (r.hit.has(b)) continue;                 // the ring that cracked the ice cannot also pop it
      pop(b, r.depth);
    }
  }
  g.rings = g.rings.filter(r => r.t < T_RING);
  for (const p of g.parts) { p.t += d; p.x += p.vx * d; p.y += p.vy * d; if (p.g) { p.vy += p.g * d; p.vx *= .99; } else { p.vx *= .96; p.vy *= .96; } }
  g.parts = g.parts.filter(p => p.t < p.life);
  g.shake *= Math.pow(0.02, dt); if (g.zoom) g.zoom = g.zoom < .002 ? 0 : g.zoom * Math.pow(.004, dt);
  if (g.busy && g.cfg.helper) grantHelpers(g);
  if (g.busy && g.rings.length === 0 && g.magnets.length === 0 && !g.delayed.length) {      // tap resolved
    g.busy = false;
    if (flow) { hint(false); return; }
    if (g.cfg.mode === 'trial') { Vt.resolved(g); return; }
    const left = remainingColour(g), helperLeft = hasHelper(g);
    if (left > 0 && g.tapsLeft === 0 && !helperLeft && g.cfg.mode === 'level' && !g.second && soClose(g)) {
      g.second = true; g.tapsLeft = 1; g.bonusTaps++; toast(t('t_second'), '#ffd23f'); helperSound(); buzz(30); updHud(); hint(true, t('h_last')); }
    else if (left === 0 || (g.tapsLeft === 0 && !helperLeft)) { g.over = true; if (g.cfg.mode !== 'sim') setTimeout(finish, 650); }
    else hint(true, helperLeft ? t('h_helper') : g.tapsLeft === 1 ? t('h_last') : t('h_again'));
  }
  if (g.cfg.level === 1 && !S.tutorialDone && !g.busy && g.tapsLeft > 0 && (!g.hand || g.t - g.hand.t > .6)) g.hand = bestTapSpot(g);
}
/* a round that ends close to its goals (none met by less than half, three quarters on average) earns one last tap */
function soClose(g) {
  const ps = g.cfg.goals.map(gl => Math.min(1, goalVal(gl, g) / gl.n)); if (ps.every(p => p >= 1)) return false;
  return Math.min(...ps) >= .5 && ps.reduce((a, b) => a + b, 0) / ps.length >= .75;
}
/* the densest same-colour spot: used for the first-level hand pointer */
function bestTapSpot(g) {
  let best = null, bs = -1; const al = g.bubbles.filter(b => b.alive);
  for (const b of al) { let s = 0; for (const o of al) if (o !== b && o.kind === b.kind && (o.x - b.x) ** 2 + (o.y - b.y) ** 2 < 60 * 60) s++;
    if (s > bs) { bs = s; best = b; } }
  return best ? { x: best.x, y: best.y, t: g.t } : null;
}
function flowAlive(g) { let n = 0; for (const b of g.bubbles) if (b.alive) n++; return n; }
function spawnFlow(g, d) {
  g.spawnT -= d; if (g.spawnT > 0) return;
  const f = g.cfg.flow, still = !!f.still;
  g.spawnT = Math.max(0.05, (still ? 0.9 : 0.55) * Math.exp(-g.t / 110));
  const r = Math.random(); let kind, ice = 0, paint = false, magnet = false;
  if (r < (f.rainbow || 0)) kind = RAINBOW;
  else if (r < (f.rainbow || 0) + (f.shadow || 0)) kind = SHADOW;
  else if (r < (f.rainbow || 0) + (f.shadow || 0) + (f.gem || 0)) kind = 4 + Math.floor(Math.random() * 3);
  else { kind = Math.floor(Math.random() * 3); const q = Math.random();
    if (q < (f.ice || 0)) ice = 1; else if (q < (f.ice || 0) + (f.paint || 0)) paint = true; else if (q < (f.ice || 0) + (f.paint || 0) + (f.magnet || 0)) magnet = true; }
  const cham = isPrimary(kind) && !ice && !paint && !magnet && Math.random() < (f.cham || 0);
  let x, y, vx = 0, vy = 0;
  if (still) { x = 24 + Math.random() * (W - 48); y = 96 + Math.random() * (H - 160); }
  else {
    const side = Math.floor(Math.random() * 4), sp = (g.cfg.speed + Math.min(g.t / 6, 18)) * (0.7 + Math.random() * 0.6);
    if (side === 0) { x = Math.random() * W; y = 72; } else if (side === 1) { x = W - 8; y = 80 + Math.random() * (H - 130); }
    else if (side === 2) { x = Math.random() * W; y = H - 42; } else { x = 8; y = 80 + Math.random() * (H - 130); }
    const a = Math.atan2(H * .5 - y + (Math.random() - .5) * 200, W * .5 - x + (Math.random() - .5) * 120); vx = Math.cos(a) * sp; vy = Math.sin(a) * sp;
  }
  g.bubbles.push({ x, y, vx, vy, r: kind === RAINBOW ? 12 : 9 + Math.random() * 2.5, kind, ice, iced: !!ice, paint, magnet, cham, chT: Math.random() * 1.6, alive: true, ph: 0, flash: .3 });
  if (g.bubbles.length > 160) g.bubbles = g.bubbles.filter(b => b.alive);
  if (flowAlive(g) >= FLOW_CAP && !g.over) { g.over = true; g.busy = false; toast(t('t_full'), '#ff4d6d'); fullSound(); buzz(80); if (g.cfg.mode === 'flow') setTimeout(finish, 900); }
  updHud();
}

/* ---------- render ---------- */
function drawGlyph(k, x, y, s) {               // colour-blind symbols
  cx.fillStyle = 'rgba(11,13,31,.42)'; cx.beginPath();
  if (k === 0) { cx.moveTo(x, y - s); cx.lineTo(x + s * .9, y + s * .7); cx.lineTo(x - s * .9, y + s * .7); }
  else if (k === 1) cx.rect(x - s * .7, y - s * .7, s * 1.4, s * 1.4);
  else if (k === 2) cx.arc(x, y, s * .75, 0, 6.283);
  else if (k === 4) { cx.moveTo(x, y - s); cx.lineTo(x + s, y); cx.lineTo(x, y + s); cx.lineTo(x - s, y); }
  else if (k === 5) { cx.rect(x - s * .3, y - s, s * .6, s * 2); cx.rect(x - s, y - s * .3, s * 2, s * .6); }
  else if (k === 6) { for (let i = 0; i < 10; i++) { const a = -1.571 + i * .628, rr = i % 2 ? s * .45 : s; cx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } }
  cx.closePath(); cx.fill();
}
function draw() {
  const g = G; cx.setTransform(1, 0, 0, 1, 0, 0);
  const ci = g.cfg.chapter || 0;
  const vault = g.cfg.mode === 'trial' || !!g.vt; cx.drawImage(vault ? Vt.backdrop(!!(g.cfg.imp || (g.vt && g.vt.imp))) : chapterBg(ci), 0, 0);
  const beat = beatK(), heat = g.busy && !SET.calm ? Math.min(1, g.chain / 30) : 0;
  g.heat = (g.heat || 0) + (heat - (g.heat || 0)) * .08;
  fxLayers(ci, beat * .55, g.heat > .02 ? g.heat * .6 : 0, g.heatCol);   // full-screen glows live on GPU-composited layers, not the canvas
  const sh = SET.calm ? 0 : g.shake, sx = (Math.random() - .5) * sh, sy = (Math.random() - .5) * sh;
  const zk = SET.calm ? 0 : (g.zoom || 0), S2 = scale * (1 + zk), OX = offX - W / 2 * scale * zk + sx * S2, OY = offY - H * .5 * scale * zk + sy * S2;
  cx.setTransform(S2, 0, 0, S2, OX, OY);
  cx.globalCompositeOperation = 'lighter';
  if (vault) Vt.under(g); else ambient(ci, g.t);
  for (const m of g.magnets) { if (m.t > 1.1) continue; const k = 1 - m.t / 1.1;
    cx.strokeStyle = '#ffffff'; cx.lineWidth = 1.5; for (let i = 0; i < 3; i++) { const rr = ((m.t * 220 + i * 55) % 165); cx.globalAlpha = .25 * k * (1 - rr / 165);
      cx.beginPath(); cx.arc(m.x, m.y, 170 - rr, 0, 6.283); cx.stroke(); } }
  // rings: a soft wide glow under a crisp edge; the growing edge burns brighter (glow dropped when the screen is crowded)
  const lightRings = g.rings.length < 18;
  for (const r of g.rings) {
    const rad = ringRadius(r); if (rad <= 0) continue;
    const fade = r.t > T_GROW + T_HOLD ? Math.max(0, 1 - (r.t - T_GROW - T_HOLD) / T_SHRINK) : 1, grow = r.t < T_GROW ? 1 - r.t / T_GROW : 0;
    if (r.kind === RAINBOW) {
      cx.globalAlpha = .07 * fade; cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(r.x, r.y, rad, 0, 6.283); cx.fill();
      for (let i = 0; i < 3; i++) { if (rad - i * 4 <= 0) break; cx.strokeStyle = COLORS[i];
        cx.beginPath(); cx.arc(r.x, r.y, rad - i * 4, 0, 6.283); if (lightRings) { cx.globalAlpha = .14 * fade; cx.lineWidth = 8; cx.stroke(); }
        cx.globalAlpha = (.6 + .4 * grow) * fade; cx.lineWidth = 2.4; cx.stroke(); }
    } else if (r.kind === 'paint') {
      const col = COLORS[r.color]; cx.globalAlpha = .2 * fade; cx.fillStyle = col;
      cx.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * 6.283, w = rad * (1 + .08 * Math.sin(i * 3 + r.id)); cx.lineTo(r.x + Math.cos(a) * w, r.y + Math.sin(a) * w); } cx.fill();
      cx.globalAlpha = .7 * fade; cx.strokeStyle = col; cx.lineWidth = 3; cx.setLineDash([6, 6]); cx.stroke(); cx.setLineDash([]);
    } else {
      const col = r.kind === 'spark' ? '#ffffff' : COLORS[r.kind];
      if (r.bloom && r.t < .25) { cx.globalAlpha = (1 - r.t / .25) * .6; cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(r.x, r.y, 10 + r.t * 80, 0, 6.283); cx.fill(); }
      cx.globalAlpha = .1 * fade; cx.fillStyle = col; cx.beginPath(); cx.arc(r.x, r.y, rad, 0, 6.283); cx.fill();
      cx.strokeStyle = col; if (lightRings) { cx.globalAlpha = .16 * fade; cx.lineWidth = 9; cx.stroke(); }
      cx.globalAlpha = (.75 + .25 * grow) * fade; cx.lineWidth = 2 + grow * 1.5; cx.stroke();
      if (grow > 0) { cx.globalAlpha = .5 * grow; cx.strokeStyle = '#fff'; cx.lineWidth = 1; cx.beginPath(); cx.arc(r.x, r.y, rad, 0, 6.283); cx.stroke(); }
    }
  }
  // soft halos (additive), then solid glass bodies on top
  if (g.cfg.wind) { const a0 = g.t * Math.sign(g.cfg.wind) * .9; cx.strokeStyle = '#bfefff'; cx.lineWidth = 2;   // the whirlwind, faintly
    for (let i = 0; i < 3; i++) { const rr = 70 + i * 55; cx.globalAlpha = .08; cx.beginPath(); cx.arc(W / 2, H * .52, rr, a0 + i * 2, a0 + i * 2 + 1.6); cx.stroke(); } cx.globalAlpha = 1; }
  if (g.beams && g.beams.length) {                 // portal links
    for (const bm of g.beams) { bm.t += 1 / 60; const k = 1 - bm.t / .45; if (k <= 0) continue;
      cx.globalAlpha = k * .7; cx.strokeStyle = '#a98bff'; cx.lineWidth = 2 + 4 * k; cx.setLineDash([6, 8]); cx.lineDashOffset = -bm.t * 80;
      cx.beginPath(); cx.moveTo(bm.x1, bm.y1); cx.lineTo(bm.x2, bm.y2); cx.stroke(); cx.setLineDash([]); }
    g.beams = g.beams.filter(bm => bm.t < .45); cx.globalAlpha = 1;
  }
  if (g.beam) { const bm = g.beam; bm.t += 1 / 60; const k = 1 - bm.t / .6;
    if (k <= 0) g.beam = null;
    else if (bm.kind === 'bolt') { cx.globalAlpha = k * .8; cx.fillStyle = bm.col; cx.fillRect(0, bm.y - 4 - 22 * k, W, 8 + 44 * k); cx.globalAlpha = k; cx.fillStyle = '#fff'; cx.fillRect(0, bm.y - 2, W, 4); }
    else { cx.globalAlpha = k * .5; cx.strokeStyle = bm.col; cx.lineWidth = 6; cx.beginPath(); cx.arc(bm.x, bm.y, 30 + (1 - k) * 260, 0, 6.283); cx.stroke(); }
    cx.globalAlpha = 1; }
  for (const b of g.bubbles) {
    if (!b.alive || b.kind !== RAINBOW || b.pw) continue;
    const rr = b.r * (1 + Math.sin(b.ph) * .05); cx.globalAlpha = .7; cx.drawImage(sprite(null, true), b.x - rr * 2.3, b.y - rr * 2.3, rr * 4.6, rr * 4.6);
  }
  cx.globalCompositeOperation = 'source-over';
  for (const b of g.bubbles) {
    if (!b.alive) continue;
    if (b.t0 == null) b.t0 = g.t + (g.t < .3 && !SET.calm ? b.y / H * .5 + b.x / W * .1 : 0);   // boards ripple in from the top
    const born = Math.min(1, Math.max(0, (g.t - b.t0) / .34)); if (born <= 0) continue;
    const pop = born < 1 ? 1 + 2.2 * Math.pow(born - 1, 3) + 1.2 * Math.pow(born - 1, 2) : 1;        // ease-out-back
    const pulse = (1 + Math.sin(b.ph) * .05) * (1 + beat * .045), rr = b.r * VIS * (vault ? 1.2 : 1) * pulse * pop * (b.flash > 0 ? 1 + b.flash : 1);
    cx.globalAlpha = 1;
    if (b.pw) { drawHelperBubble(b, rr * (1 + Math.sin(b.ph * 2) * .06)); continue; }
    if (b.kind === RAINBOW) {
      const a0 = g.t * 2; for (let i = 0; i < 3; i++) { cx.fillStyle = COLORS[i]; cx.beginPath(); cx.moveTo(b.x, b.y);
        cx.arc(b.x, b.y, rr, a0 + i * 2.094, a0 + (i + 1) * 2.094); cx.closePath(); cx.fill(); }
      drawSpr(glossSprite(), b.x, b.y, rr); continue;
    }
    {                                            // one unscaled blit in device pixels: halo + glass body
      const rpx = Math.max(4, Math.round(rr * S2 / 2) * 2), spr = pxSprite(b.kind, rpx);
      const X = OX + b.x * S2, Y = OY + b.y * S2;
      cx.setTransform(1, 0, 0, 1, 0, 0); if (b.kind === SHADOW) cx.globalAlpha = .85 + .15 * Math.sin(b.ph * 2);
      cx.drawImage(spr, Math.round(X - spr.width / 2), Math.round(Y - spr.height / 2));
      cx.setTransform(S2, 0, 0, S2, OX, OY); cx.globalAlpha = 1;
    }
    if (b.kind === SHADOW) continue;
    if (PARENTS[b.kind]) {
      const [p1, p2] = PARENTS[b.kind], R6 = rr * 1.3;
      cx.lineWidth = 2.4;
      cx.strokeStyle = COLORS[p1]; cx.beginPath(); cx.arc(b.x, b.y, R6 + 3, 1.571, 4.712); cx.stroke();
      cx.strokeStyle = COLORS[p2]; cx.beginPath(); cx.arc(b.x, b.y, R6 + 3, -1.571, 1.571); cx.stroke();
    }
    if (b.paint) {                               // paint: orbiting droplets + swirl
      for (let i = 0; i < 4; i++) { const a = b.ph * 1.5 + i * 1.571; cx.fillStyle = COLORS[b.kind];
        cx.beginPath(); cx.arc(b.x + Math.cos(a) * (rr + 6), b.y + Math.sin(a) * (rr + 6), 2.6, 0, 6.283); cx.fill(); }
      cx.fillStyle = 'rgba(255,255,255,.95)'; cx.beginPath(); cx.moveTo(b.x, b.y - rr * .62);                 // a paint drop
      cx.bezierCurveTo(b.x + rr * .5, b.y - rr * .05, b.x + rr * .42, b.y + rr * .5, b.x, b.y + rr * .5); cx.bezierCurveTo(b.x - rr * .42, b.y + rr * .5, b.x - rr * .5, b.y - rr * .05, b.x, b.y - rr * .62); cx.fill();
    }
    if (b.magnet) {                              // magnet: white horseshoe
      cx.lineCap = 'round';
      for (const [col, lw] of [['#1a1530', 5], ['#fff', 2.6]]) { cx.strokeStyle = col; cx.lineWidth = lw; cx.beginPath(); cx.arc(b.x, b.y + 1, rr * .5, 3.3, 6.12); cx.moveTo(b.x - rr * .5, b.y + 1); cx.lineTo(b.x - rr * .5, b.y + rr * .5); cx.moveTo(b.x + rr * .5, b.y + 1); cx.lineTo(b.x + rr * .5, b.y + rr * .5); cx.stroke(); }
      cx.strokeStyle = '#ff4d6d'; cx.lineWidth = 2.6; cx.beginPath(); cx.moveTo(b.x - rr * .5, b.y + rr * .32); cx.lineTo(b.x - rr * .5, b.y + rr * .5); cx.moveTo(b.x + rr * .5, b.y + rr * .32); cx.lineTo(b.x + rr * .5, b.y + rr * .5); cx.stroke(); cx.lineCap = 'butt';
    }
    if (b.twin != null) {                         // portal: a swirl in the pair's own colour
      const col = `hsl(${(b.twin * 67 + 260) % 360},90%,72%)`; cx.strokeStyle = col; cx.lineWidth = 2.2;
      for (let i = 0; i < 3; i++) { const a = -b.ph * 1.6 + i * 2.094; cx.beginPath(); cx.arc(b.x, b.y, rr + 5, a, a + 1.3); cx.stroke(); }
    }
    if (b.cham) {                                 // chameleon: the next colour waits on the rim, and fills in as the change comes
      const nx = COLORS[(b.kind + 1) % 3], k = b.chT / 1.6; cx.strokeStyle = nx; cx.lineWidth = 3; cx.beginPath(); cx.arc(b.x, b.y, rr + 3.5, -1.571, -1.571 + k * 6.283); cx.stroke();
      cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 1; cx.beginPath(); cx.arc(b.x, b.y, rr + 3.5, 0, 6.283); cx.stroke();
    }
    if (b.lock && !g.unlocked) { drawLock(b.x, b.y, rr); continue; }
    if (b.key) { drawKey(b.x, b.y, rr); continue; }
    if (SET.symbols && !b.magnet && !b.paint) {
      if (PARENTS[b.kind]) { const [p1, p2] = PARENTS[b.kind], o = rr * 1.3 + 3;
        for (const [k, dx] of [[p1, -o], [p2, o]]) { cx.fillStyle = COLORS[k]; cx.beginPath(); cx.arc(b.x + dx, b.y, rr * .42, 0, 6.283); cx.fill(); drawGlyph(k, b.x + dx, b.y + rr * .04, rr * .27); } }
      else drawGlyph(b.kind, b.x, b.y + rr * .12, rr * .42);
    }
    if (b.ice > 0) {                             // frosted ice shell with a glint
      cx.globalAlpha = .9; cx.strokeStyle = '#e4f7ff'; cx.lineWidth = 2.6; cx.beginPath();
      for (let k = 0; k < 7; k++) { const an = k * .898 + .3, w = rr + 4 + (k % 2) * 1.5; cx[k ? 'lineTo' : 'moveTo'](b.x + Math.cos(an) * w, b.y + Math.sin(an) * w); }
      cx.closePath(); cx.stroke(); cx.globalAlpha = .22; cx.fillStyle = '#e6f8ff'; cx.fill();
      cx.globalAlpha = .9; cx.strokeStyle = '#fff'; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(b.x - rr * .9, b.y - rr * .5); cx.lineTo(b.x - rr * .45, b.y - rr * 1.05); cx.stroke();
    } else if (b.iced && b.flash > 0) {
      cx.globalAlpha = Math.min(1, b.flash * 2); cx.strokeStyle = '#fff'; cx.lineWidth = 1.5; cx.beginPath();
      cx.moveTo(b.x - rr, b.y - 2); cx.lineTo(b.x - 2, b.y + 2); cx.lineTo(b.x + rr, b.y - 4); cx.stroke();
    }
  }
  // particles: round sparks and streaks, additive
  cx.globalCompositeOperation = 'lighter';
  if (g.waves && g.waves.length) {                // shockwaves from rainbows and chain milestones
    for (const w of g.waves) { w.t += 1 / 60; const k = Math.min(1, w.t / .55), e = 1 - (1 - k) * (1 - k);
      cx.globalAlpha = (1 - k) * .7; cx.strokeStyle = w.col; cx.lineWidth = 2 + 8 * (1 - k); cx.beginPath(); cx.arc(w.x, w.y, 8 + w.max * e, 0, 6.283); cx.stroke();
      cx.globalAlpha = (1 - k) * .35; cx.strokeStyle = '#fff'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(w.x, w.y, 4 + w.max * e * .82, 0, 6.283); cx.stroke(); }
    g.waves = g.waves.filter(w => w.t < .55);
  }
  for (const p of g.parts) { const k = 1 - p.t / p.life; cx.globalAlpha = k;
    if (p.drop) continue;
    if (p.flash) { cx.globalAlpha = k * .55; cx.fillStyle = p.col; cx.beginPath(); cx.arc(p.x, p.y, p.flash * (1 + (1 - k) * 1.6), 0, 6.283); cx.fill(); cx.globalAlpha = k * .8; cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(p.x, p.y, p.flash * .6 * k, 0, 6.283); cx.fill(); }
    else if (p.streak) { cx.strokeStyle = p.col; cx.lineWidth = 1.6 * k + .4; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * .05, p.y - p.vy * .05); cx.stroke(); }
    else { cx.fillStyle = p.col; cx.beginPath(); cx.arc(p.x, p.y, 2.2 * k + .5, 0, 6.283); cx.fill(); } }
  cx.globalCompositeOperation = 'source-over';
  if (g.aim && !g.busy && g.t - g.aim.t0 > .12) drawAim(g);
  for (const p of g.parts) { if (!p.drop) continue; const k = 1 - p.t / p.life, r = p.drop * (.55 + .45 * k);
    cx.globalAlpha = Math.min(1, k * 1.6); cx.fillStyle = p.col; cx.beginPath(); cx.arc(p.x, p.y, r, 0, 6.283); cx.fill();
    cx.fillStyle = 'rgba(255,255,255,.8)'; cx.beginPath(); cx.arc(p.x - r * .3, p.y - r * .35, r * .35, 0, 6.283); cx.fill(); }
  cx.globalAlpha = 1;
  drawCallout(g); if (g.cfg.mode === 'trial') Vt.over(g);
  // floating chain numbers where bubbles pop
  if (g.floats && g.floats.length) {
    cx.textAlign = 'center';
    for (const f of g.floats) { f.t += 1 / 60; const k = f.t / .8; if (k >= 1) continue;
      cx.globalAlpha = 1 - k; cx.font = `900 ${Math.round(11 + Math.min(f.n, 30) * .35)}px ui-rounded,system-ui,sans-serif`;
      cx.fillStyle = '#0b0d1f'; cx.fillText('+' + f.n, f.x + 1, f.y - k * 22 + 1); cx.fillStyle = f.col; cx.fillText('+' + f.n, f.x, f.y - k * 22); }
    g.floats = g.floats.filter(f => f.t < .8);
  }
  if (g.flashT > 0) { cx.globalAlpha = g.flashT * .8; cx.fillStyle = '#fff'; cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillRect(0, 0, cv.width, cv.height); cx.setTransform(S2, 0, 0, S2, OX, OY); g.flashT -= 1 / 60; }
  cx.globalAlpha = 1;
  if (g.cfg.mode === 'flow') { const f = flowAlive(g) / FLOW_CAP;
    if (f > .75) { cx.globalAlpha = Math.min(1, (f - .75) * 2.4 * (.6 + .4 * Math.sin(g.t * 8))); cx.strokeStyle = '#ff4d6d'; cx.lineWidth = 10; cx.strokeRect(0, 0, W, H); cx.globalAlpha = 1; } }
  if (g.hand) {                                  // tutorial pointer
    const k = (Math.sin(g.t * 6) + 1) / 2; cx.strokeStyle = '#fff'; cx.globalAlpha = .9; cx.lineWidth = 2.5;
    cx.beginPath(); cx.arc(g.hand.x, g.hand.y, 18 + k * 8, 0, 6.283); cx.stroke();
    cx.globalAlpha = 1; cx.font = '28px system-ui,sans-serif'; cx.textAlign = 'center'; cx.fillText('👆', g.hand.x + 6, g.hand.y + 44 + k * 6);
  }
  if (g.busy && g.chain > 1) { const fs = Math.round((60 + Math.min(g.chain, 40) * 1.3) * (1 + beat * .06));
    cx.font = `900 ${fs}px ui-rounded,system-ui,sans-serif`; cx.textAlign = 'center';
    cx.globalAlpha = .1 + g.heat * .12 + beat * .05; cx.fillStyle = g.chain >= 10 ? (g.heatCol || '#fff') : '#fff'; cx.fillText('×' + g.chain, W / 2, H / 2 + fs * .3); cx.globalAlpha = 1; }
}

/* ---------- loop: fixed physics steps, render every frame ---------- */
let last = 0, acc = 0;
let beatCss = -1;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!$('menu').classList.contains('hide')) { const k = Math.round(beatK() * 40) / 40; if (k !== beatCss) { beatCss = k; $('menu').style.setProperty('--beat', k); } }
  if (!last) last = ts; acc += Math.min(.1, (ts - last) / 1000); last = ts;
  if (!G) { fxLayers(0, 0, 0); return; }
  if (G.paused) { acc = 0; draw(); return; }
  let n = 0; while (acc >= DT && n < 6) { step(DT); acc -= DT; n++; } if (n === 6) acc = 0;
  draw();
}

/* ---------- UI helpers ---------- */
const OVERLAYS = ['menu', 'result', 'lvlres', 'intro', 'map', 'flowpick', 'flowres', 'settings', 'pause', 'help', 'vault', 'vaultres', 'prof'];
let lastOv = null;
let helpFrom = 'menu';
function openHelp(from) { helpFrom = from; only('help'); $('help').scrollTop = 0; }
function only(id) {
  OVERLAYS.forEach(i => $(i).classList.toggle('hide', i !== id));
  if (id && id !== lastOv && !SET.calm) try {       // screens glide in instead of cutting
    $(id).animate([{ opacity: 0, transform: 'translateY(14px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); } catch (e) {}
  lastOv = id;
  if (!G || G.cfg.mode !== 'trial') $('trBar').classList.add('hide');       // the vault's buttons never follow you out of the vault
  const playing = !id || id === 'pause' || (id === 'help' && G && G.paused);
  $('hud').style.visibility = playing && G && G.cfg.mode !== 'attract' ? 'visible' : 'hidden';
  $('bPause').classList.toggle('hide', !(id === null && G && G.cfg.mode !== 'attract'));
}
function openPause() {
  if (!G || G.over || G.cfg.mode === 'attract') return; G.paused = true; Vt.clearAim(); if (ac) ac.suspend();
  $('pSound').textContent = t('sound', { v: t(SET.sound ? 'on' : 'off') });
  $('pRestart').textContent = t(G.cfg.mode === 'level' || G.cfg.mode === 'trial' ? 'restart_level' : G.cfg.mode === 'flow' ? 'restart_run' : 'restart');
  $('pRestart').classList.toggle('hide', G.cfg.mode === 'daily');
  only('pause');
}
function closePause() { if (!G) return; G.paused = false; if (ac) ac.resume(); only(null); }
function hint(on, text) { const h = $('hint'); if (text) h.textContent = text; h.style.opacity = on ? 1 : 0; }
function toast(msg, col) {
  const el = $('toast'); el.textContent = msg; el.style.color = col; el.classList.toggle('long', [...msg].length > 11);     // long lines shrink and wrap instead of running off the screen
  try { el.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(.3) rotate(-14deg)' },
    { opacity: 1, transform: 'translate(-50%,-50%) scale(1.22) rotate(-5deg)', offset: .16 }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1) rotate(-4deg)', offset: .3 },
    { opacity: 1, transform: 'translate(-50%,-53%) scale(1) rotate(-4deg)', offset: .72 }, { opacity: 0, transform: 'translate(-50%,-66%) scale(1.06) rotate(-4deg)' }],
    { duration: 1250, easing: 'ease-out' }); } catch (e) {}
}
let goalsMet = [];
function updHud(fromPop) {
  if (!G) return; const c = G.cfg;
  if (c.mode === 'attract') $('hud').style.visibility = 'hidden';
  if (c.mode === 'trial') { Vt.hud(); return; }
  $('scoreL').textContent = G.score;
  if (c.mode === 'flow') {
    $('modeL').textContent = t('f_endless', { icon: CHAPTERS[c.chapter].icon }); $('progL').textContent = t('f_best', { n: S.flowBest[c.chapter] || 0 });
    const f = flowAlive(G) / FLOW_CAP;
    $('tapsL').innerHTML = `<div class="meter"><i style="width:${Math.min(100, f * 100)}%;background:${f > .8 ? 'var(--red)' : f > .6 ? 'var(--yellow)' : '#fff'}"></i></div>`;
    $('goalsL').innerHTML = ''; return;
  }
  $('modeL').textContent = c.mode === 'daily' ? t('daily_btn', { icon: c.theme.icon, n: c.no }) : t('level_n', { n: c.level });
  $('progL').textContent = c.mode === 'daily' ? G.popped + ' / ' + (c.n - (c.shadow || 0)) : c.starScore ? starHint(c, G.score) : '';
  const tapsAll = c.taps + (G.bonusTaps || 0);
  $('tapsL').innerHTML = Array.from({ length: tapsAll }, (_, i) => `<div class="tap ${i < tapsAll - G.tapsLeft ? 'used' : ''}${i >= c.taps ? ' bonus' : ''}"></div>`).join('');
  if (c.mode === 'level') {
    $('goalsL').innerHTML = c.goals.map((gl, i) => { const v = Math.min(goalVal(gl, G), gl.n), ok = v >= gl.n;
      if (ok && fromPop && !goalsMet[i]) { goalsMet[i] = true; starDing(i); if (c.goals.every(x => goalVal(x, G) >= x.n)) toast(t('t_goal'), '#ffd23f'); }
      return `<div class="goal ${ok ? 'ok' : ''}"><span class="s">${ok ? '✓' : '○'}</span>${goalText(gl)}${gl.t === 'clean' || gl.t === 'clear' ? '' : ' · ' + v + '/' + gl.n}</div>`; }).join('');
  } else $('goalsL').innerHTML = '';
}
function starHint(c, sc) {                         // what the score is worth: ★★ / ★★★ thresholds
  const [a, b] = c.starScore; return sc >= b ? '★★★' : sc >= a ? '★★ · ★★★ ' + b : '★★ ' + a;
}
function totalStars() { return Object.values(S.stars).reduce((a, b) => a + b, 0); }
function unlocked() { let L = 1; while ((S.stars[L] > 0 || S.skipped[L]) && L < LAST_LEVEL) L++; return L; }
function currentStreak() { const no = todayNo(); return (S.lastDaily >= no - 1 || (S.lastDaily === no - 2 && S.freezes > 0)) ? S.streak : 0; }
function attract(ci) { G = makeRound({ mode: 'attract', chapter: ci || 0, seed: 7 + (ci || 0), n: 28, rainbows: 2, gems: 5, colors: 3, taps: 0, speed: 16 }); updHud(); }

/* ---------- in the app only: iCloud copy of the save, a daily reminder, the App Store rating sheet ---------- */
/* iCloud key-value store: one JSON value. Devices merge instead of overwriting: the best of each star, score and count is kept. A full reset raises
   the "epoch", and the device with the higher epoch wins outright, so a reset on one phone is not undone by another. */
let cloudReady = false, cloudT = 0, cloudBusy = false, cloudOff = false;
const cloudPlugin = () => (/HuebangCloud/.test(navigator.userAgent) ? nativePlugin('ICloudKV') : null);   // the build marks itself when it carries the iCloud entitlement
function cloudData() {
  return { v: 1, epoch: S.epoch || 0, ts: Date.now(), stars: S.stars, skipped: S.skipped, flowBest: S.flowBest, streak: S.streak, best: S.best, lastDaily: S.lastDaily,
    freezes: S.freezes, tutorialDone: S.tutorialDone, vault: Vt.preview ? null : S.vault, stats: S.stats, trophies: S.trophies, skinsSeen: S.skinsSeen, seen: S.seen, skin: SKIN };
}
function cloudMerge(c) {                             // true when this device learned something new
  if (!c || c.v !== 1) return false; const le = S.epoch || 0, ce = c.epoch || 0; if (ce < le) return false;
  if (ce > le) {                                     // the save was reset on another device: take that state whole
    S.epoch = ce; S.stars = c.stars || {}; S.skipped = c.skipped || {}; S.flowBest = c.flowBest || {}; S.streak = c.streak || 0; S.best = c.best || 0; S.lastDaily = c.lastDaily || 0;
    S.freezes = c.freezes || 0; S.vault = c.vault || null; S.stats = Object.assign({ pops: 0, rainbows: 0, helpers: 0, bestChain: 0, flows: 0 }, c.stats || {});
    S.trophies = c.trophies || {}; S.skinsSeen = c.skinsSeen || { glass: 1 }; S.daily = null; S.fails = {}; S.winStreak = 0; S.tutorialDone = !!c.tutorialDone; return true; }
  let ch = false;
  const maxInto = (dst, src) => { for (const k in src || {}) if ((+src[k] || 0) > (+dst[k] || 0)) { dst[k] = src[k]; ch = true; } };
  const orInto = (dst, src) => { for (const k in src || {}) if (src[k] && !dst[k]) { dst[k] = src[k]; ch = true; } };
  maxInto(S.stars, c.stars); maxInto(S.flowBest, c.flowBest); maxInto(S.stats, c.stats); orInto(S.skipped, c.skipped); orInto(S.skinsSeen, c.skinsSeen); orInto(S.seen, c.seen);
  if (c.trophies) { if (!S.trophies) S.trophies = {}; orInto(S.trophies, c.trophies); }
  if ((c.best || 0) > S.best) { S.best = c.best; ch = true; }
  if (c.tutorialDone && !S.tutorialDone) { S.tutorialDone = true; ch = true; }
  if ((c.lastDaily || 0) > S.lastDaily || (c.lastDaily === S.lastDaily && (c.streak || 0) > S.streak)) { S.lastDaily = c.lastDaily; S.streak = c.streak || 0; S.freezes = c.freezes || 0; ch = true; }
  if (c.vault && !Vt.preview) { if (!S.vault) { S.vault = c.vault; ch = true; }
    else { orInto(S.vault.done, c.vault.done); if ((c.vault.tries || 0) > (S.vault.tries || 0)) { S.vault.tries = c.vault.tries; ch = true; } if (c.vault.seen && !S.vault.seen) { S.vault.seen = true; ch = true; } } }
  return ch;
}
function cloudPull(then) {
  const K = cloudPlugin(); if (!K) { cloudReady = true; return; }
  K.get({ key: 'save' }).then(r => { let c = null; try { c = r && r.value ? JSON.parse(r.value) : null; } catch (e) {}
    const ch = cloudMerge(c); cloudReady = true;
    if (ch) { saveState(); { const sk = c && c.skin; if (sk && skinOk(sk) && SKIN === 'glass') setSkin(sk); }
      if (!$('menu').classList.contains('hide')) menu(); else if (!$('map').classList.contains('hide')) openMap();
      else if (G && G.cfg.mode === 'level' && G.cfg.level === 1 && !G.tapLog.length && totalStars() > 0) menu(); }     // a returning player on a new phone skips the first-run level
    else cloudPush();                                 // nothing new up there: make sure what this device has is stored
    if (then) then();
  }).catch(() => { cloudReady = true; });
}
function cloudPush() {                               // a moment after every save: read, merge, write, so nothing a second device added is lost
  const K = cloudPlugin(); if (!K || !cloudReady || cloudBusy) return;
  clearTimeout(cloudT); cloudT = setTimeout(() => { cloudBusy = true;
    K.get({ key: 'save' }).then(r => { let c = null; try { c = r && r.value ? JSON.parse(r.value) : null; } catch (e) {}
      if (cloudOff) return;                           // a reset is under way: it writes the cloud copy itself
      if (cloudMerge(c)) saveState();                 // (cloudBusy is set, so this save does not start another push)
      return K.set({ key: 'save', value: JSON.stringify(cloudData()) }); }).catch(() => {}).then(() => { cloudBusy = false; }); }, 1500);
}
function cloudInit() {
  const K = cloudPlugin(); if (!K) { cloudReady = true; return; }
  try { K.addListener('change', () => cloudPull()); } catch (e) {}
  cloudPull();
  try { const App = nativePlugin('App'); if (App) App.addListener('appStateChange', st => { if (st && st.isActive) { cloudPull(); notifPlan(); } }); } catch (e) {}
}
/* daily reminder: local notifications at 19:00 on the days the daily puzzle has not been played. Re-planned at every start and after every daily,
   so someone who already played today hears nothing, and someone who stays away hears less and less (days 1, 2, 3, 5, 7, then silence). */
const NOTIF_IDS = [9101, 9102, 9103, 9104, 9105, 9106], NOTIF_HOUR = 19;
function notifPlan() {
  const N = nativePlugin('LocalNotifications'); if (!N) return;
  N.cancel({ notifications: NOTIF_IDS.map(id => ({ id })) }).catch(() => {}).then(() => {
    if (!SET.remind) return; const now = new Date(), played = S.lastDaily === todayNo(), streak = currentStreak(), list = [];
    [0, 1, 2, 3, 5, 7].forEach((off, i) => { const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + off, NOTIF_HOUR, 0, 0);
      if (off === 0 && (played || at - now < 15 * 60000)) return;
      const first = !list.length, body = first && streak >= 2 ? t('nt_streak', { n: streak }) : t('nt_' + (1 + (i + now.getDate()) % 3));
      list.push({ id: NOTIF_IDS[i], title: 'Huebang', body, schedule: { at, allowWhileIdle: true } }); });
    return N.schedule({ notifications: list }); }).catch(() => {});
}
function setRemind(on, quiet) {                       // turning it on asks the phone for permission the first time
  const N = nativePlugin('LocalNotifications'); if (!N) return Promise.resolve(false);
  if (!on) { SET.remind = false; saveSettings(); notifPlan(); return Promise.resolve(false); }
  return N.requestPermissions().then(r => { const ok = r && r.display === 'granted'; SET.remind = ok; saveSettings(); notifPlan();
    if (!ok && !quiet) toast(t('rm_denied'), '#ffb35c'); return ok; }).catch(() => false);
}
let askedThisRun = false;
function maybeAskRemind() {                           // once, after a first daily or eight finished levels: our own question first, the system prompt only on a yes
  if (askedThisRun || S.askedRemind || SET.remind != null || !nativePlugin('LocalNotifications')) return;
  if (!(S.lastDaily > 0 || levelsDone(1, LAST_LEVEL) >= 8)) return;
  askedThisRun = true; S.askedRemind = true; saveState();
  setTimeout(() => { $('remind').classList.remove('hide'); try { $('remind').animate([{ opacity: 0 }, { opacity: 1 }], 220); } catch (e) {} }, 1800);
}
function maybeAskReview(stars) {                      // Apple's own rating sheet, only at a happy moment and rarely (Apple also caps it at three a year)
  const R = nativePlugin('InAppReview'); if (!R || askedThisRun || stars < 3) return;
  const rv = S.review, now = Date.now(); if (levelsDone(1, LAST_LEVEL) < 12 || (S.winStreak || 0) < 2 || rv.n >= 3 || now - (rv.last || 0) < 60 * 86400000) return;
  askedThisRun = true; rv.n++; rv.last = now; saveState(); setTimeout(() => { try { R.requestReview().catch(() => {}); } catch (e) {} }, 2600);
}

/* ---------- trophies ---------- */
const levelsDone = (a, b) => { let n = 0; for (let L = a; L <= b; L++) if (S.stars[L] > 0) n++; return n; };
function bestWorldPerfect() {                      // [3-star levels, levels] of the world closest to all-perfect
  let best = [0, 30]; for (const ch of CHAPTERS) { let n = 0; for (let L = ch.from; L <= ch.to; L++) if (S.stars[L] === 3) n++;
    if (n / (ch.to - ch.from + 1) > best[0] / best[1]) best = [n, ch.to - ch.from + 1]; } return best;
}
const TROPHIES = [
  ['first', '🎉', () => [S.stars[1] ? 1 : 0, 1]], ['star3', '⭐', () => [Object.keys(S.stars).some(k => +k > 0 && S.stars[k] === 3) ? 1 : 0, 1]],
  ['chain20', '🔗', () => [S.stats.bestChain, 20]], ['chain35', '⛓️', () => [S.stats.bestChain, 35]], ['chain50', '💥', () => [S.stats.bestChain, 50]],
  ['world1', '🏁', () => [levelsDone(1, 30), 30]], ['half', '🗺️', () => [levelsDone(1, 150), 150]], ['all', '🏆', () => [levelsDone(1, LAST_LEVEL), LAST_LEVEL]],
  ['stars100', '🌟', () => [totalStars(), 100]], ['stars300', '✨', () => [totalStars(), 300]], ['stars600', '👑', () => [totalStars(), 600]],
  ['perfect', '💯', bestWorldPerfect], ['daily7', '📅', () => [Math.max(S.best || 0, currentStreak()), 7]],
  ['rain100', '🌈', () => [S.stats.rainbows, 100]], ['help25', '🪄', () => [S.stats.helpers, 25]], ['flow1', '♾️', () => [S.stats.flows, 1]],
  ['pops10k', '🫧', () => [S.stats.pops, 10000]]];
const trophyDone = tr => { const [a, b] = tr[2](); return a >= b; };
function checkTrophies() {
  const quiet = !S.trophies;                       // first run of this version: earn what is already deserved without a flood of banners
  if (quiet) S.trophies = {};
  let any = quiet;
  for (const tr of TROPHIES) if (!S.trophies[tr[0]] && trophyDone(tr)) { S.trophies[tr[0]] = Date.now(); any = true; if (!quiet) banner(tr[1], t('tr_unlocked'), t('tr_' + tr[0])); }
  const ts = totalStars();
  for (const [id, need] of SKINS) if (!S.skinsSeen[id] && ts >= need) { S.skinsSeen[id] = 1; any = true; if (!quiet) banner('🫧', t('sk_new'), t('sk_' + id)); }
  if (any) saveState();
  $('bProf').dataset.n = Object.keys(S.trophies).length;
}
const bannerQ = []; let bannerOn = false;
function banner(icon, title, name) { bannerQ.push([icon, title, name]); if (!bannerOn) nextBanner(); }
function nextBanner() {
  const b = bannerQ.shift(), el = $('banner'); if (!b) { bannerOn = false; return; }
  bannerOn = true; el.innerHTML = `<span class="bi">${b[0]}</span><span class="bt"><small>${b[1]}</small><b>${b[2]}</b></span>`;
  el.classList.remove('hide'); starDing(2); buzz(25);
  const done = () => { el.classList.add('hide'); setTimeout(nextBanner, 180); };
  try { el.animate([{ transform: 'translate(-50%,-150%)' }, { transform: 'translate(-50%,0)', offset: .12 }, { transform: 'translate(-50%,0)', offset: .88 }, { transform: 'translate(-50%,-150%)' }],
    { duration: 3000, easing: 'cubic-bezier(.3,.8,.3,1)' }).onfinish = done; } catch (e) { setTimeout(done, 3000); }
}
let profTab = 'tr', profFrom = 'menu';
function openProf(tab) {
  if (tab) profTab = tab; checkTrophies();
  const got = Object.keys(S.trophies).length;
  $('pfStats').innerHTML = [[levelsDone(1, LAST_LEVEL), t('pf_levels')], ['★ ' + totalStars(), t('pf_stars')], [S.stats.bestChain, t('pf_chain')], [`${got}/${TROPHIES.length}`, t('pf_title')]]
    .map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('');
  $('tabTr').classList.toggle('on', profTab === 'tr'); $('tabSk').classList.toggle('on', profTab === 'sk');
  if (profTab === 'tr') {
    $('pfList').className = 'pflist';
    $('pfList').innerHTML = TROPHIES.map(tr => { const [a, b] = tr[2](), done = !!S.trophies[tr[0]], k = Math.min(1, a / b);
      return `<div class="tro ${done ? 'got' : ''}"><span class="ti">${tr[1]}</span><span class="tx"><b>${t('tr_' + tr[0])}</b><small>${t('tr_' + tr[0] + '_d')}</small>` +
        (!done && b > 1 ? `<i class="bar"><i style="width:${(k * 100).toFixed(1)}%"></i></i><small class="pc">${Math.min(a, b).toLocaleString()} / ${b.toLocaleString()}</small>` : '') + `</span>${done ? '<span class="ok">✓</span>' : ''}</div>`; }).join('');
  } else {
    $('pfList').className = 'pflist skins';
    $('pfList').innerHTML = SKINS.map(([id, need]) => { const ok = skinOk(id), on = SKIN === id;
      return `<div role="button" tabindex="0" class="skin ${ok ? '' : 'lock'} ${on ? 'on' : ''}" data-skin="${id}"><canvas width="216" height="84" data-prev="${id}"></canvas><b>${t('sk_' + id)}</b><small>${on ? t('sk_on') : ok ? t('sk_use') : '🔒 ' + t('sk_need', { n: need })}</small></div>`; }).join('');
    $('pfList').querySelectorAll('canvas[data-prev]').forEach(c => { const g = c.getContext('2d'), id = c.dataset.prev;
      [0, 1, 2].forEach(k => g.drawImage(ballSprite(COLORS[k], id), k * 66, 0, 84, 84)); });
  }
  only('prof');
}

/* ---------- menu ---------- */
function menu() {
  $('bVault').classList.toggle('hide', !Vt.open()); $('bVault').textContent = (Vt.crown() ? '👑 ' : '🔮 ') + t('vt_name'); $('trBar').classList.add('hide');
  const no = todayNo(), played = S.daily && S.daily.no === no, th = dailyTheme(no);
  $('bDaily').textContent = played ? t('daily_done') : t('daily_btn', { icon: th.icon, n: no });
  $('dailyTheme').textContent = played ? t('daily_come') : t('daily_line', { name: th.name });
  $('lvlL').textContent = `★ ${totalStars()}`;
  const st = currentStreak();
  $('streakL').textContent = st ? t('streak_on', { n: st }) + (S.freezes ? ` · 🧊 ${S.freezes}` : '') : t('streak_none');
  only('menu'); hint(false); attract(0); checkTrophies();
}

/* ---------- daily ---------- */
function startDaily() {
  const no = todayNo();
  if (S.daily && S.daily.no === no) { showDailyResult(); return; }
  const c = dailyCfg(no);
  showIntroCard({ icon: c.theme.icon, ci: c.chapter || 0, chap: t('daily_chap', { n: no, taps: c.taps }), title: `${c.theme.icon} ${c.theme.name}`, teach: c.theme.rule + ' ' + t('how_basic', { n: c.taps }),
    goals: `<div><span>${t('daily_goal')}</span><span></span></div>`, play: () => { G = makeRound(c); goalsMet = []; only(null); hint(true, t('h_tap')); updHud(); } });
}
function finishDaily() {
  const c = G.cfg; setTimeout(checkTrophies, 1500);
  if (S.lastDaily === c.no - 1) S.streak++;
  else if (S.lastDaily === c.no - 2 && S.freezes > 0) { S.freezes--; S.streak++; }
  else if (S.lastDaily !== c.no) S.streak = 1;
  S.lastDaily = c.no; S.best = Math.max(S.best, S.streak);
  if (S.streak % 7 === 0) S.freezes = Math.min(2, S.freezes + 1);
  S.daily = { no: c.no, popped: G.popped, n: c.n - (c.shadow || 0), score: G.score, bestChain: G.bestChain, mixes: G.mixes,
    icon: c.theme.icon, taps: G.tapLog.map(t => t.pops) };
  saveState(); fanfare(3); showDailyResult(); confetti($('result'), 50); notifPlan(); maybeAskRemind();
}
function shareText(d) {
  const rows = d.taps.map(p => { if (!p.length) return '⬛'; const k = Math.min(12, p.length), out = [];
    for (let i = 0; i < k; i++) out.push(EMOJI[p[Math.floor(i * p.length / k)]]); return out.join('') + (p.length > 12 ? ' +' + (p.length - 12) : ''); });
  return `Huebang #${d.no} ${d.icon || ''} ${d.popped}/${d.n}${d.popped === d.n ? ' 🏆' : ''}\n${rows.join('\n')}\n⛓️ ${d.bestChain} · 🎨 ${d.mixes || 0} · 🔥 ${currentStreak()}\n${t('sc_beat')} ${SITE}`;
}
function showDailyResult() {
  const d = S.daily; if (!G) attract(0); G.over = true;
  const st0 = currentStreak();
  CARD.show($('card'), { tag: t('daily_btn', { icon: d.icon || '', n: d.no }), big: d.popped + ' / ' + d.n, sub: d.popped === d.n ? '🏆 ' + t('r_perfect') : '', rows: d.taps, bg: ['#17183a', '#0b0d1f'], tint: '#3b3a9a',
    stats: [[d.score, t('score')], [d.bestChain, '⛓️ ' + t('best_chain')], [d.mixes || 0, '🎨 ' + t('sc_mixes')], [st0, '🔥 ' + t('streak')]] }, shareText(d));
  only('result'); tickNext();
  const st = currentStreak(); $('resMile').textContent = [3, 7, 14, 30, 50, 100].includes(st) ? t('milestone', { n: st }) + (st === 7 ? ' ' + t('freeze_earned') : '') : '';
}
function tickNext() {
  const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1), s = Math.max(0, Math.floor((m - n) / 1000));
  $('nextL').textContent = t('next_in', { t: `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` });
  if (!$('result').classList.contains('hide')) setTimeout(tickNext, 1000);
}
async function copyText(txt, btn, label) {
  try { await navigator.clipboard.writeText(txt); btn.textContent = t('copied'); }
  catch (e) { try { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); btn.textContent = t('copied'); }
    catch (e2) { btn.textContent = t('select_card'); } }
  setTimeout(() => btn.textContent = label, 1800);
}
/* ---------- level map ---------- */
const WORLD_LOOK = [                               // a bright colour and a few scenery pieces for every world
  ['#7b7cff', ['✨', '⭐', '🌟', '💫']], ['#b46bff', ['🎨', '🧪', '🫧', '⚗️']], ['#4fb8ff', ['❄️', '🧊', '⛄', '🏔️']],
  ['#ff6fa3', ['🖌️', '🏮', '🎨', '🧵']], ['#8d7bd9', ['🌑', '🌿', '🦉', '🍄']], ['#ffb43c', ['🧲', '⚙️', '🔩', '🔧']],
  ['#36d6c3', ['💧', '🌸', '🐟', '🐚']], ['#6f8bff', ['🌀', '🎡', '🌌', '🪐']], ['#5fd35a', ['🦎', '🌴', '🍃', '🌺']],
  ['#4fd0e8', ['🌪️', '🌊', '⛵', '🐬']], ['#ffcc4d', ['🔐', '🗝️', '🏰', '🕯️']], ['#ff7ad9', ['👑', '💎', '🌈', '🦄']]];
function worldVars(ci) {                           // CSS colours for a glossy world-coloured button
  const c = WORLD_LOOK[ci % WORLD_LOOK.length][0];
  return `--n1:${shade(c, .45)};--n2:${c};--n3:${shade(c, -.35)};--n4:${shade(c, -.6)};--wc:${c}`;
}
let curLevel = 1;
function openMap(focus) {
  only('map'); hint(false); attract(chapterOf(Math.min(unlocked(), LAST_LEVEL)) ? CHAPTERS.indexOf(chapterOf(unlocked())) : 0);
  $('mStars').textContent = `★ ${totalStars()}`; $('mStreak').textContent = `🔥 ${currentStreak()}`;
  const step = 96, head = 170, cur = unlocked();
  let y = 70; const ys = {}, bands = [];
  for (const ch of CHAPTERS) { const y0 = y; y += head; for (let L = ch.from; L <= ch.to; L++) { ys[L] = y; y += step; } bands.push({ ch, y0, y1: y }); }
  const vy = y; y += 190; const Hh = y + 20, X = L => 50 + 30 * Math.sin(L * 0.75), top = v => Hh - v;
  let html = '';
  for (const b of bands) {
    const ch = b.ch, ci = CHAPTERS.indexOf(ch), open = cur >= ch.from, fl = flowUnlocked(ci);
    let got = 0; for (let L = ch.from; L <= ch.to; L++) got += S.stars[L] || 0; const max = (ch.to - ch.from + 1) * 3;
    const wc = WORLD_LOOK[ci % WORLD_LOOK.length], r = mulberry32(500 + ci), hgt = b.y1 - b.y0;
    let deco = ''; for (let i = 0; i < Math.round(hgt / 260); i++) {        // scenery along both edges, clear of the path
      const left = i % 2 ? 78 + r() * 14 : r() * 12, sz = 34 + r() * 40;
      deco += `<span class="deco" style="left:${left.toFixed(1)}%;top:${(r() * (hgt - 80) + 20).toFixed(0)}px;font-size:${sz.toFixed(0)}px;--rot:${((r() - .5) * 40).toFixed(0)}deg;animation-delay:-${(r() * 6).toFixed(1)}s">${wc[1][Math.floor(r() * wc[1].length)]}</span>`; }
    html += `<div class="band" style="top:${top(b.y1)}px;height:${hgt}px;background:radial-gradient(ellipse 70% 40% at 50% 50%,${wc[0]}40,transparent 70%),linear-gradient(${wc[0]}55,${ch.tint}88 50%,${wc[0]}30)">${deco}</div>`;
    html += `<div class="bandhead" style="top:${top(b.y0 + head) + 50}px;${worldVars(ci)}"><button class="${fl ? 'rb' : 'sec'} fbtn" data-flow="${ci}">${fl ? t('endless_btn') : '🔒 ∞'}</button>
      <b>${ch.icon} ${ch.name}</b><span class="small">${t('levels_range', { lo: ch.from, hi: ch.to, blurb: ch.blurb })}</span>
      ${open ? `<div class="bar"><i style="width:${Math.round(got / max * 100)}%"></i></div><span class="small">★ ${got} / ${max}</span>` : `<span class="small">${t('reach_level', { n: ch.from })}</span>`}</div>`;
  }
  html += `<div class="band vband" style="top:0;height:${Hh - vy}px"></div><div class="bandhead vhead" style="top:26px">${Vt.mapBand()}</div>`;
  let path = '', done = ''; for (let L = 1; L <= LAST_LEVEL; L++) { const seg = (L === 1 ? 'M' : 'L') + X(L).toFixed(2) + ' ' + top(ys[L]); path += seg; if (L <= cur) done += seg; }
  const ln = 'fill="none" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"';
  html += `<svg style="position:absolute;left:0;top:0;width:100%;height:${Hh}px;pointer-events:none" viewBox="0 0 100 ${Hh}" preserveAspectRatio="none">
    <path d="${path}" ${ln} stroke="rgba(0,0,0,.35)" stroke-width="18"/><path d="${path}" ${ln} stroke="rgba(255,255,255,.1)" stroke-width="12"/>
    <path d="${path}" ${ln} stroke="rgba(255,255,255,.35)" stroke-width="4" stroke-dasharray="1 13"/>
    <path d="${done}" ${ln} stroke="#ffd23f" stroke-width="5" stroke-dasharray="1 13" style="filter:drop-shadow(0 0 4px rgba(255,210,63,.8))"/></svg>`;
  for (let L = 1; L <= LAST_LEVEL; L++) {
    const st = S.stars[L] || 0, gift = isGift(L), hard = isHard(L), cls = st || (S.skipped[L] && L !== cur) ? 'done' : L === cur ? 'cur' : 'lock';
    const label = gift && !st ? '🎁' : L, sup = levelRole(L) === 'super', puz = !hard && !!genLevel(L).puzzle;
    html += `<button class="node ${cls}${gift ? ' gift' : ''}${hard ? ' hard' : ''}" data-l="${L}" style="left:${X(L)}%;top:${top(ys[L])}px;${cls === 'done' ? worldVars(CHAPTERS.indexOf(chapterOf(L))) : ''}">${L === cur ? '<span class="pin"></span>' : ''}${label}${hard ? `<span class="tag">${(sup ? t('super_hard') : t('hard')).toUpperCase()}</span>` : puz ? '<span class="tag pz">🧩</span>' : ''}${st || L === cur ? `<span class="st">${'★'.repeat(st)}<span class="e">${'★'.repeat(3 - st)}</span></span>` : ''}</button>`;
  }
  const inner = $('mapInner'); inner.style.height = Hh + 'px'; inner.innerHTML = html;
  const sc = $('mapScroll'); sc.scrollTop = Math.max(0, top(ys[focus || cur]) - sc.clientHeight * 0.6);
}
function hintMap(t) { $('mStreak').textContent = t; clearTimeout(hintMap.t); hintMap.t = setTimeout(() => $('mStreak').textContent = `🔥 ${currentStreak()}`, 1800); }
function scoreRow(c, sc) {
  if (!c.starScore) return ''; const [a, b] = c.starScore;
  return `<div class="scorerow"><span>${t('st_score', { p: a, q: b })}</span><span>${sc != null ? sc : ''}</span></div>`;
}
function goalRows(goals, vals) {
  return goals.map((g, i) => { const ok = vals && goalVal.length && vals[i] >= g.n;
    return `<div class="${vals && !ok ? 'no' : ''}"><span>${vals ? (ok ? '✓' : '✗') : '•'} ${goalText(g)}</span><span>${vals ? (ok ? '✓' : g.t === 'clean' || g.t === 'clear' ? '✗' : Math.min(vals[i], g.n) + '/' + g.n) : ''}</span></div>`; }).join('');
}
function showIntroCard(o) {
  $('inChap').textContent = o.chap; $('inTitle').textContent = o.title; $('inGoals').innerHTML = o.goals;
  const bd = $('inBadge'); bd.textContent = o.icon || '✨'; bd.style.cssText = worldVars(o.ci || 0);
  $('inTeach').textContent = o.teach || ''; $('inTeach').classList.toggle('hide', !o.teach || !!o.fold);
  const hh = $('inHowH'); hh.classList.toggle('fold', !!o.fold); hh.classList.remove('open');
  hh.onclick = o.fold ? () => { const open = hh.classList.toggle('open'); $('inTeach').classList.toggle('hide', !open); } : null;
  $('inHow').innerHTML = o.how || ''; $('inHow').classList.toggle('hide', !o.how); $('inPlay').textContent = t(o.playKey || 'play');
  $('inLegend').innerHTML = o.legend || ''; $('inLegend').classList.toggle('hide', !o.legend);
  $('inPlay').onclick = () => { audioOn(); startMusic(); o.play(); };
  $('inBack').onclick = o.back || menu; $('inBack').textContent = t(o.backKey || (o.back ? 'map' : 'menu'));
  only('intro');
}
function showIntro(L) {
  curLevel = L; const c = levelCfg(L), ch = chapterOf(L);
  let teach = teachFor(L); if (!teach && L === ch.to) teach = t('teach_finale', { name: ch.name });
  if (!teach && c.role === 'super') teach = t('teach_super');
  if (!teach && c.hard) teach = t('teach_hard');
  if (!teach && c.puzzle) teach = t('teach_puz');
  let fold = false; if (!teach) { teach = t('how_basic', { n: c.taps }); fold = L > 10; }
  const ws = Math.min(S.winStreak || 0, 3);
  if (ws >= 3) teach = (teach ? teach + ' ' : '') + t('ws', { n: ws }) + ' ' + t('ws1');
  const tapsNow = c.taps;
  showIntroCard({ icon: ch.icon, ci: c.chapter, chap: `${ch.icon} ${ch.name} · ${t('taps_n', { n: tapsNow })}`, title: levelTitle(c),
    teach, fold, legend: legendRow(c), goals: goalRows(c.goals) + scoreRow(c), play: () => startLevel(L), back: () => openMap(L) });
  attract(c.chapter);
}
function levelTitle(c) { return (c.gift ? '🎁 ' : '') + t('level_n', { n: c.level }) + (c.role === 'super' ? ' · ' + t('super_hard') : c.hard ? ' · ' + t('hard') : c.puzzle ? ' · 🧩 ' + t('puz') : ''); }
/* the first time a special bubble shows up, point at one on the board and say what it does */
const CALLOUTS = [['key', b => b.key, () => 'co_key'], ['lock', b => b.lock, () => 'co_lock'], ['portal', b => b.twin != null, () => 'co_portal'], ['cham', b => b.cham, () => 'co_cham'],
  ['gem', b => b.kind >= 4 && b.kind <= 6, b => 'co_' + b.kind], ['rainbow', b => b.kind === RAINBOW && !b.pw, () => 'co_rainbow'],
  ['shadow', b => b.kind === SHADOW, () => 'co_shadow'], ['ice', b => b.ice > 0, () => 'co_ice'], ['paint', b => b.paint, () => 'co_paint'], ['magnet', b => b.magnet, () => 'co_magnet']];
function pickCallout() {
  if (!G || G.cfg.mode !== 'level') return;
  for (const [id, f, key] of CALLOUTS) {
    if (S.seen[id]) continue; const c = G.bubbles.filter(b => b.alive && f(b)); if (!c.length) continue;
    c.sort((a, b) => Math.hypot(a.x - W / 2, a.y - H * .5) - Math.hypot(b.x - W / 2, b.y - H * .5));
    G.callout = { b: c[0], text: t(key(c[0])), t: 0 }; S.seen[id] = 1; saveState(); return;
  }
}
function wrapText(text, maxW) {
  const words = text.split(' '), lines = []; let line = '';
  for (const w of words) { const tryL = line ? line + ' ' + w : w; if (cx.measureText(tryL).width > maxW && line) { lines.push(line); line = w; } else line = tryL; }
  if (line) lines.push(line);
  return lines.flatMap(l => { if (cx.measureText(l).width <= maxW) return [l]; const out = []; let cur = '';   // CJK: no spaces, break by character
    for (const ch of l) { if (cx.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; } else cur += ch; } if (cur) out.push(cur); return out; });
}
function drawCallout(g) {
  const c = g.callout; if (!c) return; c.t += 1 / 60; const b = c.b;
  if (!b.alive || c.t > 7) { g.callout = null; return; }
  const k = Math.min(1, c.t / .3), pulse = 1 + Math.sin(c.t * 6) * .08, R = (b.r * 1.9 + 6) * pulse;
  cx.globalAlpha = k; cx.strokeStyle = '#fff'; cx.lineWidth = 2.5; cx.setLineDash([5, 4]); cx.beginPath(); cx.arc(b.x, b.y, R, 0, 6.283); cx.stroke(); cx.setLineDash([]);
  cx.font = '800 13px ui-rounded,system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const lines = wrapText(c.text, 230), lh = 17, tw = Math.max(...lines.map(l => cx.measureText(l).width)), bw = tw + 20, bh = lines.length * lh + 12;
  const above = b.y > 170, bx = Math.max(6 + bw / 2, Math.min(W - 6 - bw / 2, b.x)), by = above ? b.y - R - 12 - bh / 2 : b.y + R + 12 + bh / 2;
  cx.fillStyle = 'rgba(11,13,31,.94)'; cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 1.5;
  cx.beginPath(); const x0 = bx - bw / 2, y0 = by - bh / 2, rr = 10;                 // rounded box (no roundRect: iOS 15 lacks it)
  cx.moveTo(x0 + rr, y0); cx.arcTo(x0 + bw, y0, x0 + bw, y0 + bh, rr); cx.arcTo(x0 + bw, y0 + bh, x0, y0 + bh, rr); cx.arcTo(x0, y0 + bh, x0, y0, rr); cx.arcTo(x0, y0, x0 + bw, y0, rr); cx.closePath(); cx.fill(); cx.stroke();
  const ty = above ? by + bh / 2 : by - bh / 2, dir = above ? 1 : -1;            // pointer towards the bubble
  cx.beginPath(); cx.moveTo(b.x - 7, ty); cx.lineTo(b.x, ty + dir * 9); cx.lineTo(b.x + 7, ty); cx.closePath(); cx.fillStyle = 'rgba(11,13,31,.94)'; cx.fill();
  cx.fillStyle = '#fff'; lines.forEach((l, i) => cx.fillText(l, bx, by - bh / 2 + 6 + lh / 2 + i * lh));
  cx.textBaseline = 'alphabetic'; cx.globalAlpha = 1;
}
function drawHelperBubble(b, rr) {
  cx.fillStyle = '#141434'; cx.beginPath(); cx.arc(b.x, b.y, rr, 0, 6.283); cx.fill();
  const k = .6 + .4 * Math.sin(b.ph * 2); cx.strokeStyle = '#7cf3ff'; cx.lineWidth = 2.5; cx.globalAlpha = .6 + .4 * k; cx.stroke();
  cx.globalAlpha = .35 * k; cx.lineWidth = 7; cx.beginPath(); cx.arc(b.x, b.y, rr + 5 + 3 * k, 0, 6.283); cx.stroke(); cx.globalAlpha = 1;
  cx.font = `${Math.round(rr * 1.15)}px system-ui,"Apple Color Emoji","Segoe UI Emoji",sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.fillText(HELPER_ICON[b.pw], b.x, b.y + 1); cx.textBaseline = 'alphabetic';
}
function drawLock(x, y, rr, g2) {
  const g = g2 || cx; g.lineCap = 'round';
  g.strokeStyle = '#2a1f08'; g.lineWidth = rr * .42; g.beginPath(); g.arc(x, y - rr * .12, rr * .34, 3.3, 6.12); g.stroke();
  g.strokeStyle = '#f4f1e6'; g.lineWidth = rr * .2; g.beginPath(); g.arc(x, y - rr * .12, rr * .34, 3.3, 6.12); g.stroke();
  g.fillStyle = '#2a1f08'; g.fillRect(x - rr * .58, y - rr * .2, rr * 1.16, rr * .9); g.fillStyle = '#ffd23f'; g.fillRect(x - rr * .48, y - rr * .1, rr * .96, rr * .7);
  g.fillStyle = '#2a1f08'; g.beginPath(); g.arc(x, y + rr * .18, rr * .12, 0, 6.283); g.fill(); g.lineCap = 'butt';
}
function drawKey(x, y, rr, g2) {
  const g = g2 || cx; g.lineCap = 'round';
  for (const [col, lw] of [['#2a1f08', rr * .42], ['#ffd23f', rr * .22]]) { g.strokeStyle = col; g.lineWidth = lw;
    g.beginPath(); g.arc(x - rr * .3, y, rr * .26, 0, 6.283); g.moveTo(x - rr * .04, y); g.lineTo(x + rr * .62, y); g.moveTo(x + rr * .42, y); g.lineTo(x + rr * .42, y + rr * .26); g.moveTo(x + rr * .62, y); g.lineTo(x + rr * .62, y + rr * .3); g.stroke(); }
  g.lineCap = 'butt';
}
/* small pictures of the special bubbles for the level card */
const iconCache = {};
function legendIcon(id) {
  if (iconCache[id]) return iconCache[id];
  const c = document.createElement('canvas'), z = 64; c.width = c.height = z; const g = c.getContext('2d'), m = z / 2, r = 20;
  const spr = (art, rr) => g.drawImage(art, m - rr * SPR / SPR_R / 2, m - rr * SPR / SPR_R / 2, rr * SPR / SPR_R, rr * SPR / SPR_R);
  if (id === 'gem') spr(gemSprite(COLORS[4]), r * 1.25);
  else if (id === 'rainbow') { for (let i = 0; i < 3; i++) { g.fillStyle = COLORS[i]; g.beginPath(); g.moveTo(m, m); g.arc(m, m, r, -1.571 + i * 2.094, -1.571 + (i + 1) * 2.094); g.closePath(); g.fill(); } }
  else if (id === 'shadow') spr(shadowSprite(), r);
  else {
    spr(ballSprite(COLORS[id === 'ice' || id === 'portal' ? 1 : id === 'paint' || id === 'cham' ? 0 : 2]), r);
    g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 3;
    if (id === 'ice') { g.strokeStyle = '#e4f7ff'; g.beginPath(); for (let k = 0; k < 7; k++) { const an = k * .898 + .3, w = r + 6 + (k % 2) * 2; g[k ? 'lineTo' : 'moveTo'](m + Math.cos(an) * w, m + Math.sin(an) * w); } g.closePath(); g.stroke(); }
    if (id === 'paint') { g.beginPath(); g.moveTo(m, m - r * .62); g.bezierCurveTo(m + r * .5, m - r * .05, m + r * .42, m + r * .5, m, m + r * .5); g.bezierCurveTo(m - r * .42, m + r * .5, m - r * .5, m - r * .05, m, m - r * .62); g.fill(); }
    if (id === 'lock') drawLock(m, m, r, g);
    if (id === 'key') drawKey(m, m, r, g);
    if (id === 'cham') { g.strokeStyle = COLORS[1]; g.lineWidth = 4; g.beginPath(); g.arc(m, m, r + 5, -1.571, 2); g.stroke(); }
    if (id === 'portal') { g.strokeStyle = '#c3a8ff'; g.lineWidth = 3.4; for (let i = 0; i < 3; i++) { const a = i * 2.094; g.beginPath(); g.arc(m, m, r + 6, a, a + 1.3); g.stroke(); } }
    if (id === 'magnet') { g.lineCap = 'round'; for (const [col, lw] of [['#1a1530', 7], ['#fff', 4]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(m, m + 1, r * .5, 3.3, 6.12); g.moveTo(m - r * .5, m + 1); g.lineTo(m - r * .5, m + r * .5); g.moveTo(m + r * .5, m + 1); g.lineTo(m + r * .5, m + r * .5); g.stroke(); } }
  }
  return (iconCache[id] = c.toDataURL());
}
function legendRow(c) {
  const ids = [c.gems > 0 && 'gem', c.rainbows > 0 && 'rainbow', c.ice > 0 && 'ice', c.paint > 0 && 'paint', c.magnet > 0 && 'magnet', c.shadow > 0 && 'shadow',
    c.portals > 0 && 'portal', c.cham > 0 && 'cham', c.locks > 0 && 'lock', c.keys > 0 && 'key'].filter(Boolean);
  const hp = c.helper ? `<div class="helprow"><b>${HELPER_ICON[c.helper]} ${t('in_helper', { name: t('hl_' + c.helper) })}</b><span>${t('hd_' + c.helper)}</span></div>` : '';
  if (!ids.length) return hp;
  const nm = { gem: 'nm_gems', rainbow: 'nm_rainbow', ice: 'nm_ice', paint: 'nm_paint', magnet: 'nm_magnet', shadow: 'nm_shadow', portal: 'nm_portal', cham: 'nm_cham', lock: 'nm_lock', key: 'nm_key' };
  return `<div class="small">${t('in_level')}</div><div class="lgrow">` + ids.map(i => `<span><img alt="" src="${legendIcon(i)}">${t(nm[i])}</span>`).join('') + '</div>' + hp;
}
function startLevel(L) {
  curLevel = L; goalsMet = []; const c = levelCfg(L), ws = Math.min(S.winStreak || 0, 3);
  G = makeRound(c); G.bigSpark = ws >= 3;            // a streak of three wins: a bigger first spark, nothing more
  only(null); hint(true, L === 1 && !S.tutorialDone ? t('h_hand') : c.puzzle ? t('h_puz') : !S.seen.aim && L >= 3 ? t('h_aim') : t('h_tap')); updHud(); pickCallout();
}
const GIFT_REWARDS = ['🧊 Streak freeze', '★ +2 bonus stars'];
function confetti(host, n) {                       // DOM confetti over a result card (skipped with reduced motion)
  if (SET.calm) return; const box = document.createElement('div'); box.className = 'confetti';
  for (let i = 0; i < n; i++) { const p = document.createElement('i'); const c = COLORS[i % 7];
    p.style.cssText = `left:${Math.random() * 100}%;background:${c};animation-delay:${Math.random() * .5}s;animation-duration:${1.6 + Math.random() * 1.2}s;--dx:${(Math.random() - .5) * 160}px;--r:${(Math.random() - .5) * 1080}deg;width:${6 + Math.random() * 6}px;height:${8 + Math.random() * 8}px`;
    box.appendChild(p); }
  host.appendChild(box); setTimeout(() => box.remove(), 3400);
}
function finishLevel() {
  const c = G.cfg, vals = c.goals.map(g => goalVal(g, G)), met = vals.map((v, i) => v >= c.goals[i].n);
  const pass = met.every(Boolean), ss = c.starScore,
    stars = !pass ? 0 : ss ? 1 + (G.score >= ss[0] ? 1 : 0) + (G.score >= ss[1] ? 1 : 0) : 1 + (met[1] ? 1 : 0) + (met[2] ? 1 : 0), L = c.level, before = S.stars[L] || 0;
  let reward = '';
  if (stars > before) S.stars[L] = stars;
  S.winStreak = stars ? Math.min(3, (S.winStreak || 0) + 1) : 0;
  S.fails[L] = stars ? 0 : (S.fails[L] || 0) + 1;
  if (stars && !before && c.gift) {
    if (S.freezes < 2) { S.freezes++; reward = t('gift_freeze'); }
    else { S.stars['bonus' + L] = 2; reward = t('gift_stars'); }
  }
  saveState(); fanfare(stars); if (stars) confetti($('lvlres'), 20 + stars * 14);
  $('lrTitle').textContent = levelTitle(c);
  $('lrBig').textContent = t(!stars ? 'r_close' : stars === 3 ? 'r_perfect' : stars === 2 ? 'r_great' : 'r_cleared');
  $('lrGoals').innerHTML = goalRows(c.goals, vals) + scoreRow(c, G.score);
  $('lrBig').classList.toggle('win', !!stars); $('lrStars').classList.toggle('win', !!stars);
  const scEl = $('lrGoals').querySelector('.scorerow span:last-child');
  if (scEl && stars && !SET.calm) { const to = G.score, t0 = performance.now();                    // count the score up
    const tick = now => { const k = Math.min(1, (now - t0) / 900); scEl.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick); }
  const spans = $('lrStars').children; [...spans].forEach(sp => sp.classList.remove('on'));
  for (let i = 0; i < stars; i++) setTimeout(() => { spans[i].classList.add('on'); starDing(i);
    try { spans[i].animate([{ transform: `${i === 1 ? 'translateY(-10px) ' : ''}scale(2.6) rotate(-25deg)`, opacity: 0 },
      { transform: `${i === 1 ? 'translateY(-10px) ' : ''}scale(.85) rotate(4deg)`, opacity: 1, offset: .55 },
      { transform: `${i === 1 ? 'translateY(-10px) ' : ''}scale(1)` }], { duration: 420, easing: 'cubic-bezier(.3,.7,.4,1)' });
      $('lrStars').animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-3px,2px)' }, { transform: 'translate(3px,-2px)' }, { transform: 'translate(0,0)' }], 160); } catch (e) {} }, 350 + i * 380);
  const ch = chapterOf(L), nextCh = CHAPTERS.find(x => x.from > L), nextGift = ch.to;
  let pull = reward;
  if (!pull && stars && L === ch.to && nextCh) pull = t('ch_complete', { icon: ch.icon, name: ch.name, icon2: nextCh.icon, name2: nextCh.name });
  else if (!pull && stars && nextCh && nextCh.from - L <= 3) pull = t('opens_in', { icon: nextCh.icon, name: nextCh.name, n: nextCh.from - L });
  else if (!pull && stars && nextGift > L) pull = t('to_gift', { n: nextGift - L, name: ch.name });
  if (!stars) pull = t('tip', { t: tipFor(c, met) });
  else if (stars < 3) pull += (pull ? ' · ' : '') + t('replay3');
  $('lrNext').textContent = pull;
  const canNext = stars && L < LAST_LEVEL, theEnd = stars && L === LAST_LEVEL;
  if (theEnd) pull = t('the_end') + ' ' + (Vt.open() ? '🔮 ' + t('vt_opened') : '🔮 ' + t('vt_name') + ': ' + t('vt_lock', { n: LAST_LEVEL, s: VAULT_STARS }));
  $('lrNext').textContent = pull;
  $('lrGo').textContent = canNext ? t('next_level', { n: L + 1 }) : theEnd ? t('play_endless') : t('try_again');
  $('lrGo').onclick = () => (canNext ? showIntro(L + 1) : theEnd ? openFlowPick() : startLevel(L));
  $('lrRetry').classList.toggle('hide', !stars);
  const canSkip = !stars && S.fails[L] >= 3 && L < LAST_LEVEL;
  $('lrSkip').classList.toggle('hide', !canSkip);
  $('lrSkip').onclick = () => { S.skipped[L] = true; saveState(); showIntro(L + 1); };
  only('lvlres');
  if (stars) for (let i = 0; i < 18; i++) burst(W / 2, H * .32, null, 1, 260);
  const worldFirst = stars && !before && L === ch.to;
  setTimeout(() => { if (worldFirst) worldDone(ch, nextCh); checkTrophies(); }, 350 + stars * 380 + 500);
  if (stars && !worldFirst) { maybeAskRemind(); maybeAskReview(stars); }
}
function worldDone(ch, nextCh) {                   // a full-screen moment the first time a world is finished
  const ci = CHAPTERS.indexOf(ch), el = $('wdone');
  $('wdBadge').textContent = ch.icon; $('wdBadge').style.cssText = worldVars(ci); $('wdName').textContent = ch.name;
  $('wdNext').innerHTML = nextCh ? `<small>${t('wc_next')}</small><span class="wbadge mini" style="${worldVars(ci + 1)}">${nextCh.icon}</span><b>${nextCh.name}</b>` : '';
  el.classList.remove('hide'); fanfare(3); confetti(el, 90); buzz(40);
  try { $('wdBadge').animate([{ transform: 'scale(0) rotate(-200deg)' }, { transform: 'scale(1.25) rotate(10deg)', offset: .7 }, { transform: 'scale(1) rotate(0)' }], { duration: 800, easing: 'ease-out' });
    el.animate([{ opacity: 0 }, { opacity: 1 }], 300); } catch (e) {}
}
function tipFor(c, met) {
  const k = (c.goals.find((g, i) => met && !met[i]) || c.goals[0]).t;
  if (k === 'chain') return t('tip_chain');
  if (k === 'mixes' || k === 'gems') return t('tip_mix');
  if (k === 'ice') return t('tip_ice');
  if (k === 'paint') return t('tip_paint');
  if (c.shadow) return t('tip_shadow');
  if (c.still) return t('tip_still');
  return t('tip_wait');
}

/* ---------- endless ---------- */
function flowUnlocked(ci) { const L = CHAPTERS[ci].from; return (S.stars[L] || 0) > 0 || !!S.skipped[L]; }
function openFlowPick() {
  $('fList').innerHTML = CHAPTERS.map((ch, i) => { const ok = flowUnlocked(i), best = S.flowBest[i] || 0;
    const sub = ok ? (best ? t('f_best', { n: best }) : t('f_new')) : t('clear_unlock', { n: ch.from });
    return `<button class="frow ${ok ? '' : 'lock'}" data-c="${i}"><span>${ch.icon} ${ch.name}<small>${sub}</small></span><span>${ok ? '▶' : '🔒'}</span></button>`; }).join('');
  only('flowpick'); attract(0);
}
function startFlow(ci) { S.stats.flows++; G = makeRound(flowCfg(ci)); only(null); hint(true, t('f_hint')); updHud(); }
function finishFlow() {
  const ci = G.cfg.chapter, prev = S.flowBest[ci] || 0, best = G.score > prev;
  saveState(); setTimeout(checkTrophies, 1200);
  if (best) { S.flowBest[ci] = G.score; saveState(); fanfare(3); setTimeout(() => confetti($('flowres'), 50), 100); }
  const ch = CHAPTERS[ci], sub = !prev ? t('f_first') : best ? t('f_newbest', { n: prev }) : t('f_togo', { b: prev, n: prev - G.score });
  CARD.show($('frCard'), { tag: t('f_title', { icon: ch.icon, name: ch.name }), big: String(G.score), sub: (best ? '🏅 ' : '') + sub, icon: ch.icon, bg: ch.bg, tint: ch.tint,
    stats: [[G.popped, '💥 ' + t('sc_pops')], [G.bestChain, '⛓️ ' + t('best_chain')], [G.mixes, '🎨 ' + t('sc_mixes')]] },
    `Huebang ∞ ${ch.icon} ${G.score}${best ? ' 🏅' : ''}\n💥 ${G.popped} · ⛓️ ${G.bestChain} · 🎨 ${G.mixes}\n${t('sc_beat')} ${SITE}`);
  $('frAgain').onclick = () => startFlow(ci);
  only('flowres');
}
function finish() {
  if (!G) return; const m = G.cfg.mode;
  if (m === 'daily') finishDaily(); else if (m === 'level') finishLevel(); else if (m === 'flow') finishFlow(); else if (m === 'trial') Vt.end();
}

/* ---------- settings ---------- */
function openSettings(langs) {
  if (langs) {
    $('setList').innerHTML = LANGS.map(([c, nm]) => `<button class="frow" data-lang="${c}"><span>${nm}</span><span>${c === LANG ? '✓' : ''}</span></button>`).join('');
  } else {
    const cur = (LANGS.find(l => l[0] === LANG) || LANGS[0])[1];
    $('setList').innerHTML = `<button class="frow" data-k="lang"><span>🌐 ${t('set_lang')}</span><span>${cur} ›</span></button>` +
      [['sound', 'set_sound'], ['music', 'set_music'], ['haptics', 'set_haptics'], ['symbols', 'set_symbols'], ['calm', 'set_calm']]
      .map(([k, l]) => `<button class="frow" data-k="${k}"><span>${t(l)}</span><span>${t(SET[k] ? 'on' : 'off')}</span></button>` +
        (k === 'music' ? `<div class="mstl">🎵 ${t('set_style')}</div><div class="mst" role="radiogroup" aria-label="${t('set_style')}">` + MUSIC_STYLES.map(s => `<button class="frow${SET.music && s === SET.style ? ' on' : ''}" role="radio" aria-checked="${SET.music && s === SET.style}" data-style="${s}"><span>${t('st_' + s)}</span></button>`).join('') + '</div>' : '')).join('') +
      (nativePlugin('LocalNotifications') ? `<button class="frow" data-k="remind"><span>🔔 ${t('set_remind')}</span><span>${t(SET.remind ? 'on' : 'off')}</span></button>` : '') +
      `<button class="frow danger" data-k="reset"><span>🗑️ ${t('set_reset')}</span><span>›</span></button>`;
  }
  $('setNote').textContent = t(cloudPlugin() ? 'settings_note_cloud' : 'settings_note');
  only('settings');
}
/* reset all progress: asked three times, then everything but the settings is wiped */
function resetAsk(step) {
  $('setList').innerHTML = `<div class="rsbox"><div class="rsn">${'●'.repeat(step)}${'○'.repeat(3 - step)}</div><p>${t('rs_' + step)}</p>
    <button class="frow danger rsgo" data-rs="${step}"><span>${t(step === 3 ? 'rs_go' : 'rs_yes')}</span></button>
    <button class="frow" data-k="cancelreset"><span>${t('rs_cancel')}</span></button></div>`;
}
function resetAll() {
  const keep = SAVE + 'settings', P = nativePlugin('Preferences');
  try { Object.keys(localStorage).filter(k => k.startsWith(SAVE) && k !== keep).forEach(k => localStorage.removeItem(k)); } catch (e) {}
  const epoch = (S.epoch || 0) + 1, K = cloudPlugin(); cloudOff = true; clearTimeout(cloudT);
  try { localStorage.setItem(SAVE + 'epoch', String(epoch)); } catch (e) {}
  const done = () => location.reload();
  const cloud = () => (K ? K.set({ key: 'save', value: JSON.stringify({ v: 1, epoch, ts: Date.now(), stars: {} }) }).catch(() => {}) : Promise.resolve());
  if (!P) return cloud().then(done, done);
  P.keys().then(r => Promise.all((r.keys || []).filter(k => k.startsWith(SAVE) && k !== keep).map(k => P.remove({ key: k }))))
    .then(() => P.set({ key: SAVE + 'epoch', value: String(epoch) })).then(cloud).then(done, done);
}

/* ---------- wiring ---------- */
function wire() {
  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('button')) uiClick(); }, true);
  $('bDaily').onclick = () => { audioOn(); startMusic(); startDaily(); };
  $('bLevels').onclick = () => { audioOn(); startMusic(); openMap(); };
  $('bFlow').onclick = () => { audioOn(); startMusic(); openFlowPick(); };
  $('bSet').onclick = () => openSettings();
  $('bProf').onclick = () => openProf();
  $('rmYes').onclick = () => { $('remind').classList.add('hide'); setRemind(true, true); };
  $('rmNo').onclick = () => { $('remind').classList.add('hide'); SET.remind = false; saveSettings(); };
  cloudInit(); notifPlan();
  $('tabTr').onclick = () => openProf('tr'); $('tabSk').onclick = () => openProf('sk');
  $('pfBack').onclick = () => menu();
  $('pfList').addEventListener('click', e => { const b = e.target.closest('.skin'); if (!b) return; const id = b.dataset.skin;
    if (!skinOk(id)) { try { b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], 220); } catch (er) {} buzz(30); return; }
    setSkin(id); starDing(1); buzz(15); openProf('sk'); });
  $('wdGo').onclick = () => { $('wdone').classList.add('hide'); $('wdone').querySelectorAll('.confetti').forEach(c => c.remove()); };
  $('bPause').onclick = openPause;
  $('pResume').onclick = closePause;
  $('pHelp').onclick = () => openHelp('pause');
  $('bHelp').onclick = () => openHelp('menu');
  $('helpBack').onclick = () => { if (helpFrom === 'pause' && G && G.paused) only('pause'); else menu(); };
  $('pRestart').onclick = () => { const m = G.cfg.mode; G.paused = false; if (ac) ac.resume(); if (m === 'level') startLevel(curLevel); else if (m === 'trial') Vt.start(G.cfg.room); else if (m === 'flow') startFlow(G.cfg.chapter); };
  $('pQuit').onclick = () => { const m = G.cfg.mode; G.paused = false; if (ac) ac.resume(); if (m === 'level') openMap(curLevel); else if (m === 'trial') Vt.lobby(); else if (m === 'flow') openFlowPick(); else menu(); };
  $('pSound').onclick = () => { SET.sound = !SET.sound; SET.music = SET.sound; saveSettings(); $('pSound').textContent = t('sound', { v: t(SET.sound ? 'on' : 'off') }); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'p') { if (G && G.paused) closePause(); else if ($('bPause') && !$('bPause').classList.contains('hide')) openPause(); } });
  $('setBack').onclick = menu; Vt.wire();
  $('setList').addEventListener('click', e => { const b = e.target.closest('.frow'); if (!b) return;
    if (b.dataset.style) { SET.style = b.dataset.style; SET.music = true; saveSettings(); audioOn(); startMusic(); if (ac) MIX.load(ac, SET.style); openSettings(); return; }     // plays at once, so you hear what you pick
    if (b.dataset.lang) { SET.lang = b.dataset.lang; saveSettings(); applyLang(); openSettings(); return; }
    if (b.dataset.rs) { const n = +b.dataset.rs; if (n < 3) resetAsk(n + 1); else resetAll(); return; }
    const k = b.dataset.k; if (k === 'lang') { openSettings(true); return; }
    if (k === 'reset') { resetAsk(1); return; } if (k === 'cancelreset') { openSettings(); return; }
    if (k === 'remind') { setRemind(!SET.remind).then(() => openSettings()); return; }
    SET[k] = !SET[k]; saveSettings(); openSettings(); });
  $('bAfter').onclick = () => openMap();
  $('resMenu').onclick = menu;
  $('bShare').onclick = () => CARD.send($('bShare'), t('share_result'));
  $('bCopy').onclick = () => CARD.copy($('bCopy'), t('copy_text')); $('frCopy').onclick = () => CARD.copy($('frCopy'), t('copy_text'));
  ['bSave', 'frSave'].forEach(i => { $(i).onclick = CARD.save; $(i).classList.toggle('hide', !!nativePlugin('Share')); });     // in the app the share sheet saves pictures
  $('lrRetry').onclick = () => startLevel(curLevel);
  $('lrMap').onclick = () => openMap(curLevel);
  $('mBack').onclick = menu;
  $('fBack').onclick = menu;
  $('frMenu').onclick = openFlowPick;
  $('frShare').onclick = () => CARD.send($('frShare'), t('share_score'));
  $('fList').addEventListener('click', e => { const b = e.target.closest('.frow'); if (!b) return; const i = +b.dataset.c;
    if (flowUnlocked(i)) { audioOn(); startFlow(i); } else try { b.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], 250); } catch (er) {} });
  $('mapInner').addEventListener('click', e => {
    const fb = e.target.closest('.fbtn');
    if (fb && fb.dataset.vault) { if (Vt.open()) { audioOn(); startMusic(); Vt.lobby(); } else hintMap('🔒 300 ✓ · 600 ★'); return; }
    if (fb) { const ci = +fb.dataset.flow; if (flowUnlocked(ci)) { audioOn(); startFlow(ci); } else hintMap(t('clear_unlock', { n: CHAPTERS[ci].from })); return; }
    const b = e.target.closest('.node'); if (!b) return; const L = +b.dataset.l;
    if (L > unlocked()) { hintMap(t('clear_first', { n: unlocked() })); try { b.animate([{ transform: 'translate(-50%,-50%) rotate(-8deg)' }, { transform: 'translate(-50%,-50%) rotate(8deg)' }, { transform: 'translate(-50%,-50%) rotate(0)' }], 260); } catch (er) {} return; }
    audioOn(); showIntro(L);
  });
  // Android back button when wrapped with Capacitor
  try { const App = nativePlugin('App');
    if (App) App.addListener('backButton', () => { if (!$('menu').classList.contains('hide')) App.minimizeApp && App.minimizeApp();
      else if (G && G.paused) closePause(); else if (G && !G.over && G.cfg.mode !== 'attract' && $('bPause') && !$('bPause').classList.contains('hide')) openPause(); else menu(); }); } catch (e) {}
  document.addEventListener('visibilitychange', () => { if (ac) { if (document.hidden) ac.suspend(); else { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } } });
  window.addEventListener('pageshow', () => { if (ac && !document.hidden) { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } });
}

/* ---------- language ---------- */
function applyLang() {
  LANG = STR[SET.lang] ? SET.lang : detectLang();
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  CHAPTERS.forEach((c, i) => { c.name = t('ch' + i); c.blurb = t('ch' + i + 'b'); });
  DAILY_THEMES.forEach((d, i) => { d.name = t('d' + i); d.rule = t('d' + i + 'r'); });
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18h]').forEach(el => { el.innerHTML = t(el.dataset.i18h); });   // trusted, bundled strings with <b>
  document.querySelectorAll('[data-from]').forEach(el => { const ci = +el.dataset.from, ch = CHAPTERS[ci];
    el.textContent = t('hp_from', { icon: ch.icon, name: ch.name, n: ch.from }); });
}

/* ---------- boot ---------- */
applyLang(); wire(); resize(); saveSettings();
if (Vt.preview) Vt.lobby(); else if (!S.tutorialDone && !totalStars()) startLevel(1); else menu();
requestAnimationFrame(frame);
try { const SB = nativePlugin('StatusBar'); if (SB) SB.hide().catch(() => {}); const SP = nativePlugin('SplashScreen'); if (SP) setTimeout(() => SP.hide().catch(() => {}), 300); } catch (e) {}
if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude|artifact/.test(location.host)) {
  try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
}
window.__huebang = { placeTap, helperFor, hasHelper, levelRole, get G() { return G; }, set G(v) { G = v; }, step, tapAt, todayNo, dailyCfg, dailyTheme, levelCfg, genLevel, goalVal, makeRound,
  shareText, openMap, showIntro, startLevel, startFlow, openFlowPick, flowCfg, finish, S, SET, CHAPTERS, LAST_LEVEL, LEVEL_TARGETS, flowAlive, menu, openProf, checkTrophies, TROPHIES, SKINS, saveState, notifPlan, resetAll, cloudMerge };
