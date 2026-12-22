/* Huebang music styles: the same three songs (Prism theme, Overdrive, Countdown) played by recorded instruments.
   Notes, chords, tempo and world keys come from game.js (SONG, METAL, TENSION); this file only holds the arrangements and a small sampler.
   Styles: 'chip' (8-bit, in game.js), 'band' (rock band), 'orch' (orchestra). Samples: www/audio/*.mp3 (CC0, see audio/CREDITS.txt). */
const MUSIC_STYLES = ['chip', 'band', 'orch'];
const MIX = (() => {
  const NEED = { band: ['band', 'drums', 'keys'], orch: ['orch', 'keys'] };
  // per instrument: v volume, p pan, s reverb send, a attack, r release, e echo send
  const DEF = {
    rgL: { v: 0.56, p: -.85, s: .06, a: .001, r: .05 }, rgR: { v: 0.56, p: .85, s: .06, a: .001, r: .05 },
    pmL: { v: .62, p: -.85, s: .03, a: .001, r: .03 }, pmR: { v: .62, p: .85, s: .03, a: .001, r: .03 },
    lead: { v: .74, p: .04, s: .2, a: .002, r: .07, e: .22 }, lead2: { of: 'lead', v: .56, p: -.35, s: .22, a: .002, r: .07, e: .15 },
    clean: { v: .62, p: .4, s: .25, a: .001, r: .16, e: .2 }, bass: { v: 0.38, p: 0, s: 0, a: .002, r: .04 },
    kick: { v: 0.62, p: 0, s: .02, a: 0, r: .05 }, snare: { v: 1.15, p: 0, s: .2, a: 0, r: .05 }, ghost: { v: 0.9, p: 0, s: .15, a: 0, r: .05 },
    hat: { v: 1.05, p: 0, s: .03, a: 0, r: .03 }, ohat: { v: 0.9, p: 0, s: .05, a: 0, r: .05 }, crash: { v: 0.7, p: 0, s: .15, a: 0, r: .3 },
    ride: { v: 0.85, p: 0, s: .08, a: 0, r: .1 }, tom: { v: 0.95, p: 0, s: .2, a: 0, r: .1 },
    piano: { v: 0.85, p: -.2, s: .2, a: .001, r: .18 },
    vln: { v: .85, p: -.35, s: .42, a: .03, r: .16 }, vlnsp: { v: 0.95, p: -.35, s: .38, a: .001, r: .12 }, trem: { v: .55, p: -.3, s: .45, a: .06, r: .25 },
    vla: { v: .6, p: .15, s: .42, a: .05, r: .2 }, vc: { v: .62, p: .35, s: .38, a: .04, r: .18 }, vcsp: { v: 0.72, p: .35, s: .34, a: .001, r: .12 },
    cb: { v: 0.72, p: .5, s: .25, a: .001, r: .12 }, horn: { v: 0.78, p: -.15, s: .5, a: .02, r: .18 }, tpt: { v: 0.95, p: .2, s: .4, a: .006, r: .1 },
    tbn: { v: 0.8, p: .35, s: .4, a: .01, r: .12 }, tuba: { v: .72, p: .45, s: .32, a: .006, r: .1 }, flute: { v: 0.8, p: -.08, s: .42, a: .015, r: .12 },
    harp: { v: .8, p: -.55, s: .42, a: 0, r: .5 }, glock: { v: .5, p: .3, s: .5, a: 0, r: .5 }, timp: { v: 0.72, p: .1, s: .38, a: 0, r: .4 },
    bd: { v: .7, p: 0, s: .4, a: 0, r: .3 }, sn: { v: 1.1, p: .12, s: .45, a: 0, r: .1 }, tamb: { v: 0.6, p: -.2, s: .35, a: 0, r: .1 },
    tri: { v: 0.4, p: .25, s: .4, a: 0, r: .4 }, cym: { v: 0.6, p: 0, s: .35, a: 0, r: .4 }, swell: { v: 0.3, p: 0, s: .3, a: 0, r: .1 }
  };
  // how loud each song's mix is trimmed to, so that switching styles does not change the volume (measured with an offline render)
  const TRIM = { band: { theme: 1.29, metal: 1.29, tension: 1.12 }, orch: { theme: 1.2, metal: 1.16, tension: 1.02 } };
  let man = null, rig = null, busy = {}, failAt = {}; const bufs = {}, rr = {};
  const decode = (c, ab) => new Promise((ok, no) => { const p = c.decodeAudioData(ab, ok, no); if (p && p.then) p.then(ok, no); });
  async function kit(c, k) {
    if (bufs[k]) return; const r = await fetch('audio/' + k + '.mp3'); if (!r.ok && r.status !== 0) throw Error(k);
    const b = await decode(c, await r.arrayBuffer()), d = b.getChannelData(0), n = Math.min(d.length, Math.floor(b.sampleRate * .2));
    let at = 0, mx = 0; for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > mx) { mx = a; at = i; } }        // sync click: cancels every decoder's own start delay
    bufs[k] = { b, t0: at / b.sampleRate };
  }
  function load(c, style) {                      // resolves the packs a style needs; safe to call often
    if (!NEED[style] || busy[style] || Date.now() - (failAt[style] || 0) < 15000) return busy[style] || Promise.resolve();
    return (busy[style] = (async () => { if (!man) man = await (await fetch('audio/kits.json')).json(); for (const k of NEED[style]) await kit(c, k); })()
      .catch(() => { failAt[style] = Date.now(); }).then(() => { busy[style] = null; }));
  }
  const ready = style => style === 'chip' || !!(man && NEED[style] && NEED[style].every(k => bufs[k]));
  function room(c, sec, bright) {                // a synthetic hall: decaying stereo noise that darkens as it fades
    const n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0, e = 0;
      for (let i = 0; i < n; i++) { const t = i / n, k = bright * Math.pow(1 - t, 1.5) + .03; y += ((Math.random() * 2 - 1) - y) * k; const g = y * Math.exp(-5.5 * t) * Math.min(1, i / (c.sampleRate * .012)); d[i] = g; e += g * g; }
      const s = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= s; }
    return b;
  }
  function getRig(c, out, style, song) {
    if (!rig || rig.c !== c || rig.out !== out) rig = { c, out, st: {} };
    let r = rig.st[style];
    if (!r) {
      r = rig.st[style] = { ch: {} }; const orch = style === 'orch';
      r.in = c.createGain(); r.trim = c.createGain(); const comp = c.createDynamicsCompressor();
      comp.threshold.value = orch ? -16 : -20; comp.ratio.value = orch ? 2.5 : 3.5; comp.attack.value = orch ? .02 : .012; comp.release.value = .16; comp.knee.value = 8;
      const wet = c.createGain(), conv = c.createConvolver(), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = orch ? 160 : 250;
      conv.buffer = room(c, orch ? 2.1 : 1.1, orch ? .4 : .55); r.rev = c.createGain(); r.rev.connect(hp); hp.connect(conv); conv.connect(wet); wet.gain.value = orch ? .9 : .7; wet.connect(r.in);
      if (!orch) { r.echo = c.createGain(); r.dly = c.createDelay(1); const fb = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; fb.gain.value = .32; r.echo.connect(r.dly); r.dly.connect(lp); lp.connect(fb); fb.connect(r.dly); lp.connect(r.in); }
      const air = c.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 4800; air.gain.value = orch ? 3.5 : 3;
      r.in.connect(comp); comp.connect(air); air.connect(r.trim); r.trim.connect(out);
    }
    r.trim.gain.value = TRIM[style][song] || 1; return r;
  }
  function strip(c, r, id) {
    if (r.ch[id]) return r.ch[id]; const d = DEF[id], g = c.createGain(); g.gain.value = d.v; let o = g;
    if (d.p && c.createStereoPanner) { o = c.createStereoPanner(); o.pan.value = d.p; g.connect(o); } o.connect(r.in);
    if (d.s) { const s = c.createGain(); s.gain.value = d.s; o.connect(s); s.connect(r.rev); }
    if (d.e && r.echo) { const s = c.createGain(); s.gain.value = d.e; o.connect(s); s.connect(r.echo); }
    return (r.ch[id] = g);
  }
  const table = {};
  function samples(id) { const n = DEF[id].of || id; if (table[n]) return table[n]; for (const k in man) if (man[k].i[n] && bufs[k]) return (table[n] = { k, g: man[k].i[n].g, s: man[k].i[n].s }); return null; }
  function player(c, r, sx) {
    return (id, midi, t, dur, vel = 1) => {      // midi null = drum hit (alternates between its recordings)
      const T = samples(id); if (!T) return; const d = DEF[id]; let s;
      if (midi == null) { const i = rr[id] = ((rr[id] || 0) + 1) % T.s.length; s = T.s[i]; midi = s[0]; }
      else { let best = 99; for (const q of T.s) best = Math.min(best, Math.abs(q[0] - midi)); const near = T.s.filter(q => Math.abs(q[0] - midi) < best + .35); const i = rr[id] = ((rr[id] || 0) + 1) % near.length; s = near[i]; }
      const B = bufs[T.k], src = c.createBufferSource(), g = c.createGain(), rate = Math.pow(2, (midi - s[0]) / 12), full = s[2] / rate, v = vel * T.g;
      const jit = midi === s[0] && !d.a ? 0 : (Math.random() - .5) * .006, t1 = Math.max(c.currentTime, t + (d.a || id[0] === 'p' ? jit : 0)), hold = dur == null ? full : Math.min(dur, full), end = Math.min(full, hold + d.r * 3);
      src.buffer = B.b; src.playbackRate.value = rate;
      if (d.a) { g.gain.setValueAtTime(0, t1); g.gain.linearRampToValueAtTime(v, t1 + d.a); } else g.gain.setValueAtTime(v, t1);
      if (hold < full) g.gain.setTargetAtTime(0, t1 + Math.max(hold, d.a), d.r * .6);
      src.connect(g); g.connect(strip(c, r, id)); src.start(t1, B.t0 + s[1], end * rate);
    };
  }

  /* ---------- arrangements. m(n) = midi number of song note n; every function gets one 16th-note step ---------- */
  const fold = (x, lo) => lo + (((x - lo) % 12) + 12) % 12;                       // move a root into one low octave
  const near = (x, lo, hi) => { while (x < lo) x += 12; while (x > hi) x -= 12; return x; };
  // one octave shift for a whole section, so a tune is never broken up when a world's key runs past an instrument's top note
  const tuner = (bars, m) => { let top = -99; for (const q of bars) for (const [, , n] of q) top = Math.max(top, n); return (n, off, hi) => { let k = off; while (m(top) + k > hi) k -= 12; return m(n) + k; }; };
  const triad = (root, third, lo) => [root, root + third, root + 7].map(x => fold(x, lo)).sort((a, b) => a - b);
  const EM = [0, 2, 3, 5, 7, 8, 10];
  const thirdUp = n => { const o = Math.floor(n / 12), i = EM.indexOf(((n % 12) + 12) % 12); return i < 0 ? n + 3 : EM[(i + 2) % 7] + 12 * (o + (i + 2 > 6 ? 1 : 0)); };
  const notesAt = (bar, step) => bar.filter(q => q[0] === step);

  const ARR = { band: {}, orch: {} };
  ARR.band.theme = ({ P, step, bar, t, sx, m, calm, pass }) => {
    const sec = SONG.order[bar >> 3], b = bar & 7, root = SONG.chords[sec][b], cho = sec === 'B', third = SONG.minor[root] ? 3 : 4, low = fold(m(root), 38), bs = fold(m(root), 31), keysLead = !cho && pass % 2 === 1;
    const u = tuner(SONG.lead[sec], m); for (const [, len, n] of notesAt(SONG.lead[sec][b], step)) { const d = len * sx * .96;
      if (cho) { P('lead', u(n, 0, 88), t, d, 1); P('lead2', u(n, -12, 76), t, d, .9); }
      else if (keysLead) { P('piano', m(n), t, d * 1.3, 1); P('piano', m(n) - 12, t, d * 1.3, .75); }
      else { P('lead', u(n, -12, 80), t, d, 1); P('piano', m(n), t, d, .4); } }
    if (step % 2 === 0) {
      const acc = step % 4 === 0;
      P('bass', bs + (step === 12 && !cho ? 12 : 0), t, sx * 1.85, acc ? 1 : .85);
      if (cho) { P('rgL', low, t, sx * 1.95, acc ? 1 : .72); P('rgR', low, t, sx * 1.95, acc ? 1 : .72); }
      else if (step === 0) { P('rgL', low, t, sx * 3.6, .9); P('rgR', low, t, sx * 3.6, .9); }
      else if (step >= 4 || calm) { P('pmL', low, t, sx * 1.5, acc ? 1 : .75); P('pmR', low, t, sx * 1.5, acc ? 1 : .75); }
    }
    if (cho && !calm) { const tones = [0, third, 7, 12]; P('piano', near(m(root + 12 + tones[step % 4]), 66, 90), t, sx * 1.6, step % 4 === 0 ? .55 : .38); }
    if (keysLead && step % 2 === 1 && !calm) P('clean', near(m(root + [0, 7, third, 12][(step >> 1) % 4]), 52, 74), t, sx * 3, .55);
    if (calm) return;
    if (step === 0 || step === 8 || (cho && (step === 4 || step === 12)) || (!cho && step === 10)) P('kick', null, t, null, step === 10 ? .8 : 1);
    if ((step === 4 || step === 12) && !(b === 7 && step === 12)) P('snare', null, t, null, 1);
    if (b === 7 && step >= 12) P(step < 14 ? 'snare' : 'tom', step < 14 ? null : step === 14 ? 47 : 44, t, null, .8 + (step - 12) * .06);
    if (!cho && step === 7) P('ghost', null, t, null, .35);
    if (step === 0 && (b === 0 || (cho && b === 4))) P('crash', null, t, null, 1);
    else if (step % 2 === 0) cho ? P(step % 4 === 2 ? 'ohat' : 'hat', null, t, step % 4 === 2 ? sx * 1.9 : null, .9) : P('hat', null, t, null, step % 4 === 0 ? 1 : .65);
  };
  ARR.band.metal = ({ P, step, bar, t, sx, m, calm }) => {
    const sec = bar < 8 ? 'R' : 'S', b = bar & 7, root = METAL.roots[sec][b], solo = sec === 'S', low = fold(m(root), 38), bs = fold(m(root), 28), big = step === 0 || step === 8;
    const u = tuner(METAL.lead[sec], m); for (const [, len, n] of notesAt(METAL.lead[sec][b], step)) { const d = len * sx * .97;
      if (solo) P('lead', u(n, 0, 90), t, d, 1.05);
      else { P('lead', u(n, 0, 86), t, d, 1); if (b >= 4) P('lead2', u(thirdUp(n), 0, 86), t, d, 1); else P('lead2', u(n, -12, 80), t, d, .9); } }     // twin guitars in thirds
    const hit = solo ? step % 2 === 0 : METAL.gallop.includes(step);
    if (big) { P('rgL', low, t, solo ? sx * 7.6 : sx * 1.9, 1); P('rgR', low, t, solo ? sx * 7.6 : sx * 1.9, 1); }
    if (hit && (solo || !big)) { P('pmL', low, t, sx * .95, step % 4 === 0 ? 1 : .82); P('pmR', low, t, sx * .95, step % 4 === 0 ? 1 : .82); }
    if (hit) P('bass', bs, t, sx * (solo || step % 4 === 0 ? 1.7 : .9), step % 4 === 0 ? 1 : .8);
    if (calm) return;
    if (solo ? true : [0, 3, 6, 8, 11, 14].includes(step)) P('kick', null, t, null, solo ? (step % 2 ? .55 : .75) : 1);
    if (b === 7 && step >= 8) P(step < 12 ? 'snare' : 'tom', step < 12 ? null : [50, 50, 47, 44][step - 12], t, null, .6 + (step - 8) * .055);
    else if (step === 4 || step === 12) P('snare', null, t, null, 1);
    if (step === 0 && b % 4 === 0) P('crash', null, t, null, 1);
    else if (solo ? step % 4 === 0 : step % 2 === 0) P(solo ? 'ride' : step % 4 === 0 ? 'ohat' : 'hat', null, t, solo ? null : sx * 1.8, .85);
  };
  ARR.band.tension = ({ P, step, bar, t, sx, m, calm }) => {
    const sec = bar < 8 ? 'A' : 'B', b = bar & 7, root = TENSION.roots[sec][b], build = sec === 'B', third = TENSION.major[root] ? 4 : 3, arp = [0, 7, 12, 7, third, 7, 12, third + 12], low = fold(m(root), 38), bs = fold(m(root), 28);
    const u = tuner(TENSION.lead[sec], m); for (const [, len, n] of notesAt(TENSION.lead[sec][b], step)) { const d = len * sx * .97;
      P('lead', u(n, 0, 89), t, d, build ? 1.05 : .95); if (build) { P('piano', u(n, 0, 91), t, d, .75); P('lead2', u(n, -12, 80), t, d, .85); } }
    if (build || step % 2 === 0) P('bass', bs, t, sx * (build ? .95 : 1.7), step % 4 === 0 ? 1 : .72);
    if (!calm) P('clean', near(m(root + arp[step % 8]), 50, 78), t, sx * 2.2, (step % 4 === 0 ? .8 : .55) * (build ? .8 : 1));
    if (step === 0 && !build) { P('piano', near(m(root) - 24, 33, 46), t, sx * 15, .8); P('piano', near(m(root) - 12, 45, 58), t, sx * 15, .55); }
    if (build ? step % 2 === 0 : step === 0 || step === 3) { const o = build && step === 0; P(o ? 'rgL' : 'pmL', low, t, o ? sx * 1.9 : sx * 1.2, build ? .9 : .7); P(o ? 'rgR' : 'pmR', low, t, o ? sx * 1.9 : sx * 1.2, build ? .9 : .7); }
    if (calm) return;
    if (step === 0 || step === 3 || (build && (step === 8 || step === 11))) P('kick', null, t, null, step % 8 === 0 ? 1 : .7);
    if (b === 7 && step >= 8) P(build || step < 12 ? 'snare' : 'tom', build || step < 12 ? null : 47 - (step > 13 ? 3 : 0), t, null, .35 + (step - 8) * .08);
    else if (build ? step === 4 || step === 12 : step === 8) P('snare', null, t, null, build ? 1 : .75);
    P('hat', null, t, null, step % 4 === 2 ? .7 : .38);
    if (build && b % 4 === 0 && step === 0) P('crash', null, t, null, .95);
  };

  ARR.orch.theme = ({ P, step, bar, t, sx, m, calm, pass }) => {
    const sec = SONG.order[bar >> 3], b = bar & 7, root = SONG.chords[sec][b], cho = sec === 'B', third = SONG.minor[root] ? 3 : 4, bs = fold(m(root), 36), tri = triad(m(root), third, 53), alt = !cho && pass % 2 === 1;
    const u = tuner(SONG.lead[sec], m); for (const [, len, n] of notesAt(SONG.lead[sec][b], step)) { const d = len * sx * .98, hi = u(n, 0, 91);
      if (cho) { P('vln', hi, t, d, 1.05); P('vlnsp', hi, t, d, .45); P('tpt', u(n, -12, 82), t, d, .9); P('flute', hi, t, d, .6); }
      else if (alt) { P('horn', u(n, -12, 75), t, d, 1.2); P('vln', hi, t, d, .6); P('vlnsp', hi, t, d, .4); }
      else { P('flute', hi, t, d, 1.35); P('harp', hi, t, sx * 5, .7); P('vlnsp', hi, t, d, .55); } }
    if (step % 8 === 0 || (cho && step === 6) || step === 12) { P('cb', fold(m(root), 28) , t, sx * 2, 1); P('vcsp', bs, t, sx * 1.8, .9); if (cho) { P('tuba', near(bs, 33, 46), t, sx * 1.7, .8); P('tbn', near(bs + 12, 46, 60), t, sx * 1.6, .55); } }
    if (step % 2 === 0 && step % 8 !== 0) for (const x of tri) P(x < 60 ? 'vcsp' : 'vlnsp', x, t, sx * 1.3, (step % 4 === 2 ? .52 : .38) * (cho ? 1.05 : .9));    // bouncing off-beat strings
    if (step === 0) { tri.forEach((x, i) => P(cho ? 'horn' : 'vla', cho ? near(x, 50, 65) : x, t, sx * 15.4, cho ? .5 : .42)); if (cho) P('vc', near(bs + 7, 40, 55), t, sx * 15, .5); }
    if (cho && !calm) { const tones = [0, third, 7, 12]; P('harp', near(m(root + 12 + tones[step % 4]), 62, 88), t, sx * 4, step % 4 === 0 ? .7 : .5); if (step % 4 === 0) P('glock', near(m(root + 12 + tones[(step >> 2) % 4]), 79, 96), t, sx * 5, .6); }
    if (calm) return;
    if (step === 0 && (cho || b % 2 === 0)) P('timp', near(m(root), 33, 44), t, null, cho ? .95 : .7);
    if (cho && step === 8) P('timp', near(m(root + 7), 33, 44), t, null, .7);
    if (b === 7 && step >= 12) P('timp', near(m(root), 33, 44), t, null, .45 + (step - 12) * .14);
    if (cho && (step === 0 || step === 10)) P('bd', null, t, null, step ? .5 : .8);
    if (step === 4 || step === 12) P('sn', null, t, null, cho ? .85 : .42); else if (cho && (step === 6 || step === 7 || step === 14 || step === 15)) P('sn', null, t, null, step % 2 ? .42 : .3);
    if (cho ? step % 4 === 2 : step % 8 === 4) P('tamb', null, t, null, cho ? .9 : .55);
    if (!cho && step === 0 && b % 2 === 0) P('tri', null, t, null, .7);
    if (cho && step === 0 && b % 4 === 0) P('cym', null, t, null, b ? .6 : .9);
    if (!cho && b === 7 && step === 0) P('swell', null, t + Math.max(0, 16 * sx - 1.75), null, .75);
  };
  ARR.orch.metal = ({ P, step, bar, t, sx, m, calm }) => {
    const sec = bar < 8 ? 'R' : 'S', b = bar & 7, root = METAL.roots[sec][b], solo = sec === 'S', third = [-4, -2, -5].includes(root) ? 4 : 3, bs = fold(m(root), 36), tri = triad(m(root), third, 50), big = step === 0 || step === 8;
    const u = tuner(METAL.lead[sec], m); for (const [, len, n] of notesAt(METAL.lead[sec][b], step)) { const d = len * sx * .98, hi = u(n, 0, 91);
      if (solo) { P('vlnsp', hi, t, d, 1.1); if (len > 1) P('vln', hi, t, d, 1.05); P('flute', hi, t, d, .5); if (len > 2) P('tpt', u(n, -12, 82), t, d, .9); }
      else { P('tpt', u(n, 0, 84), t, d, .85); P('horn', u(n, -12, 75), t, d, 1.1); P('vln', hi, t, d, .7); if (b >= 4) P('tbn', u(thirdUp(n), -12, 72), t, d, .55); } }
    const hit = solo ? step % 2 === 0 : METAL.gallop.includes(step);
    if (hit) { const v = step % 4 === 0 ? 1 : .72; P('vcsp', bs, t, sx * .95, v); P('vcsp', bs + 12, t, sx * .95, v * .75); P('cb', fold(m(root), 28), t, sx * 1.2, v * .9); }
    if (!calm && !solo && b < 4) P('vlnsp', near(m(root + [0, 7, 12, 7][step % 4]) , 62, 81), t, sx * .95, step % 4 === 0 ? .62 : .42);                                         // violins drive the empty bars
    if (big) { P('tuba', near(bs, 33, 46), t, sx * (solo ? 7 : 2.4), .95); P('tbn', near(bs + 12, 46, 58), t, sx * (solo ? 7.4 : 2.4), .8); P('tbn', near(bs + 19, 46, 62), t, sx * (solo ? 7.4 : 2.4), .6); }
    if (solo && step === 0) for (const x of tri) P('vla', near(x, 52, 72), t, sx * 15.4, .5);
    if (calm) return;
    if (big || step === 3 || step === 11) P('timp', near(m(root), 33, 44), t, null, big ? 1 : .6);
    if ([0, 6, 8, 14].includes(step)) P('bd', null, t, null, step === 0 ? 1 : .6);
    if (b === 7 && step >= 8) P('sn', null, t, null, .4 + (step - 8) * .08); else if (step === 4 || step === 12) P('sn', null, t, null, 1); else if (solo && step % 2 === 0) P('sn', null, t, null, .32);
    if (step === 0 && b % 4 === 0) P('cym', null, t, null, .9);
    if (b === 7 && step === 0) P('swell', null, t + Math.max(0, 16 * sx - 1.75), null, .8);
  };
  ARR.orch.tension = ({ P, step, bar, t, sx, m, calm }) => {
    const sec = bar < 8 ? 'A' : 'B', b = bar & 7, root = TENSION.roots[sec][b], build = sec === 'B', third = TENSION.major[root] ? 4 : 3, arp = [0, 7, 12, 7, third, 7, 12, third + 12], bs = fold(m(root), 36), tri = triad(m(root), third, 57);
    const u = tuner(TENSION.lead[sec], m); for (const [, len, n] of notesAt(TENSION.lead[sec][b], step)) { const d = len * sx * .99, hi = u(n, 0, 91);
      P('vln', hi, t, d, build ? 1.1 : .95); if (build) { P('tpt', u(n, -12, 82), t, d, .85); P('horn', u(n, -12, 77), t, d, .8); P('vlnsp', hi, t, d, .5); } else P('flute', hi, t, d, .7); }
    if (step === 0) { tri.forEach(x => P('trem', x, t, sx * 15.6, build ? .8 : .62)); P('vc', near(bs, 36, 50), t, sx * 15.4, .62); if (build) { P('tbn', near(bs + 12, 44, 58), t, sx * 15, .65); P('tuba', near(bs, 33, 46), t, sx * 11, .7); } else P('horn', near(bs + 12, 46, 60), t, sx * 15, .42); }
    if (build || step % 2 === 0) { const v = step % 4 === 0 ? 1 : .62; P('vcsp', bs, t, sx * 1.1, v); if (step % 4 === 0 || build) P('cb', fold(m(root), 28), t, sx * 1.4, v * .85); }
    if (!calm) { P('harp', near(m(root + arp[step % 8]), 52, 80), t, sx * 4, step % 4 === 0 ? .85 : .6); if (step % 2 === 0) P('piano', near(m(root + arp[step % 8]) , 57, 84), t, sx * 2, build ? .4 : .28); }
    if (build && !calm) P('vlnsp', near(m(root + arp[step % 8]), 57, 76), t, sx * .95, step % 4 === 0 ? .6 : .4);
    if (calm) return;
    if (step === 0 || step === 3 || (build && (step === 8 || step === 11))) { P('timp', near(m(root), 33, 44), t, null, step % 8 === 0 ? 1 : .62); if (step % 8 === 0) P('bd', null, t, null, build ? .8 : .5); }
    if (b === 7 && step >= 8) P('sn', null, t, null, .22 + (step - 8) * .1); else if (build && (step === 4 || step === 12)) P('sn', null, t, null, .85);
    if (step % 4 === 2) P('tamb', null, t, null, build ? .6 : .32);                                                                                                         // the clock
    if (build && b % 4 === 0 && step === 0) P('cym', null, t, null, .85);
    if (b === 7 && step === 0) P('swell', null, t + Math.max(0, 16 * sx - 1.75), null, .85);
  };
  function step(c, out, style, song, o) { const r = getRig(c, out, style, song); if (r.dly) r.dly.delayTime.value = Math.min(.9, o.sx * 3); ARR[style][song]({ ...o, P: player(c, r, o.sx) }); }
  return { load, ready, step, TRIM, DEF };
})();
