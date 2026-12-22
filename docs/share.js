/* Huebang share card: a 1080×1350 picture of a result (daily or endless), drawn on a canvas, shown on the result screen and shared as an image.
   The address is always SITE; the picture, the text and the page preview use the same one. */
const SITE = 'https://huebang.com', SITE_NAME = 'huebang.com';
const CARD = (() => {
  const W = 1080, H = 1350, FONT = 'ui-rounded,"SF Pro Rounded","Nunito","Segoe UI",system-ui,sans-serif';
  let file = null, text = '', ver = 0;
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  function fit(c, s, max, size, weight) { do c.font = `${weight} ${size}px ${FONT}`; while (c.measureText(s).width > max && (size -= 2) > 18); return size; }
  function say(c, s, x, y, max, size, weight, fill) { fit(c, s, max, size, weight); c.fillStyle = fill; c.fillText(s, x, y); }
  function glow(c, x, y, r, col, a) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, col + '00'); c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; }
  function bubble(c, x, y, r, k) {
    glow(c, x, y, r * 1.9, k === 3 ? '#ffffff' : k === 7 ? '#7a5cff' : COLORS[k], .45);
    c.beginPath(); c.arc(x, y, r, 0, 7);
    if (k === 3) { const g = c.createLinearGradient(x - r, y - r, x + r, y + r); ['#ff4d6d', '#ffd23f', '#36d68a', '#3fa9ff', '#b46bff'].forEach((q, i) => g.addColorStop(i / 4, q)); c.fillStyle = g; } else c.fillStyle = COLORS[k];
    c.fill(); if (k === 7) { c.lineWidth = r * .14; c.strokeStyle = '#7a5cff'; c.stroke(); }
    c.beginPath(); c.ellipse(x - r * .3, y - r * .36, r * .34, r * .22, -.6, 0, 7); c.fillStyle = 'rgba(255,255,255,.5)'; c.fill();
  }
  function brand(c, x, y, size) {
    c.font = `900 ${size}px ${FONT}`; c.direction = 'ltr'; c.textAlign = 'left'; const L = [['H', '#ff4d6d'], ['u', '#ffd23f'], ['e', '#3fa9ff'], ['bang', '#ffffff']];
    let w = 0; L.forEach(q => w += c.measureText(q[0]).width); x -= w / 2; L.forEach(q => { c.fillStyle = q[1]; c.fillText(q[0], x, y); x += c.measureText(q[0]).width; }); c.textAlign = 'center';
  }
  // o: { tag, big, sub, rows | icon, stats: [[value, label]…], tint, bg, link }
  function draw(cv, o) {
    cv.width = W; cv.height = H; const c = cv.getContext('2d'), rtl = document.documentElement.dir === 'rtl', dir = () => c.direction = rtl ? 'rtl' : 'ltr'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, o.bg[0]); g.addColorStop(1, o.bg[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    glow(c, 540, 380, 720, o.tint, .95); glow(c, 60, 130, 420, '#ff4d6d', .3); glow(c, 1030, 330, 430, '#3fa9ff', .28); glow(c, 150, 1290, 480, '#ffd23f', .16); glow(c, 1000, 1240, 420, '#b46bff', .26);
    [[90, 250, 110, '#ff4d6d'], [1010, 170, 150, '#3fa9ff'], [1000, 480, 80, '#ffd23f'], [70, 470, 60, '#36d68a']].forEach(([x, y, r, col]) => { c.lineWidth = 5; c.strokeStyle = col; for (let i = 0; i < 3; i++) { c.globalAlpha = .38 - i * .12; c.beginPath(); c.arc(x, y, r + i * 26, 0, 7); c.stroke(); } c.globalAlpha = 1; });
    [[90, 250, 24, 0], [1010, 170, 32, 1], [1000, 480, 19, 2], [70, 470, 16, 5]].forEach(q => bubble(c, ...q));
    brand(c, 540, 150, 108);
    dir(); fit(c, o.tag, 700, 40, 800); const tw = c.measureText(o.tag).width + 64; rr(c, 540 - tw / 2, 192, tw, 72, 36); c.fillStyle = 'rgba(255,255,255,.13)'; c.fill(); c.fillStyle = '#fff'; c.fillText(o.tag, 540, 242);
    c.direction = 'ltr'; const s = fit(c, o.big, 840, 190, 900), bg = c.createLinearGradient(260, 0, 820, 0); bg.addColorStop(0, '#ff8aa0'); bg.addColorStop(.5, '#ffe07a'); bg.addColorStop(1, '#8fd0ff');
    c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 30; c.fillStyle = bg; c.fillText(o.big, 540, 385 + s * .32); c.shadowBlur = 0; c.shadowColor = 'transparent';
    dir(); if (o.sub) say(c, o.sub, 540, 520, 900, 40, 800, '#ffe9a8');
    const top = 562, box = 372; rr(c, 80, top, 920, box, 48); c.fillStyle = 'rgba(8,9,26,.5)'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.14)'; c.stroke();
    if (o.rows) {                                                  // one line per tap: the colours it popped, in order
      const n = o.rows.length, rh = Math.min(112, (box - 32) / n), y0 = top + box / 2 - rh * (n - 1) / 2, max = 12;
      o.rows.forEach((p, i) => { const y = y0 + i * rh, k = Math.min(max, p.length), r = Math.min(26, rh * .27);
        c.direction = 'ltr'; c.beginPath(); c.arc(140, y, r + 2, 0, 7); c.fillStyle = 'rgba(255,255,255,.14)'; c.fill(); say(c, String(i + 1), 140, y + r * .42, 60, Math.round(r * 1.25), 900, '#cfcbf2');
        if (!k) { say(c, '–', 210, y + 14, 60, 44, 900, '#77739f'); return; }
        for (let j = 0; j < k; j++) bubble(c, 212 + j * 57, y, r, p[Math.floor(j * p.length / k)]);
        if (p.length > max) say(c, '+' + (p.length - max), 933, y + 13, 104, 38, 900, '#fff'); });
    } else {
      const y = top + box / 2; for (let i = 0; i < 4; i++) { c.lineWidth = 7 - i; c.strokeStyle = COLORS[[0, 2, 1, 4][i]]; c.globalAlpha = .9 - i * .2; c.beginPath(); c.arc(540, y, 98 + i * 22, 0, 7); c.stroke(); } c.globalAlpha = 1;
      c.font = `120px ${FONT}`; c.fillStyle = '#fff'; c.fillText(o.icon, 540, y + 43);
      [[210, -70, 34, 0], [310, 40, 24, 1], [180, 70, 26, 4], [350, -90, 18, 2], [870, -60, 30, 1], [770, 60, 24, 5], [900, 78, 22, 6], [740, -92, 20, 3]].forEach(([x, dy, r, k]) => bubble(c, x, y + dy, r, k));
    }
    const n = o.stats.length, gap = 20, w = (920 - gap * (n - 1)) / n, st = rtl ? [...o.stats].reverse() : o.stats;
    st.forEach(([v, l], i) => { const x = 80 + i * (w + gap); rr(c, x, 960, w, 146, 34); c.fillStyle = 'rgba(255,255,255,.1)'; c.fill(); c.direction = 'ltr'; say(c, String(v), x + w / 2, 1035, w - 24, 58, 900, '#fff'); dir(); say(c, l, x + w / 2, 1080, w - 22, 28, 700, '#bdb8e6'); });
    dir(); say(c, t('sc_beat'), 540, 1176, 920, 46, 900, '#fff');
    c.direction = 'ltr'; c.font = `900 46px ${FONT}`; const lw = c.measureText(SITE_NAME).width + 100, lg = c.createLinearGradient(540 - lw / 2, 0, 540 + lw / 2, 0); lg.addColorStop(0, '#ff4d6d'); lg.addColorStop(.5, '#ffd23f'); lg.addColorStop(1, '#3fa9ff');
    rr(c, 540 - lw / 2, 1212, lw, 88, 44); c.fillStyle = lg; c.fill(); c.fillStyle = '#12132b'; c.fillText(SITE_NAME, 540, 1272);
  }
  function show(cv, o, txt) {                    // the picture is made ready now: phones only allow sharing right after a tap
    draw(cv, o); text = txt; file = null; const v = ++ver; cv.setAttribute('aria-label', txt);
    try { cv.toBlob(b => { if (b && v === ver) file = new File([b], 'huebang.jpg', { type: 'image/jpeg' }); }, 'image/jpeg', .93); } catch (e) {}
  }
  const canFile = () => { try { return !!(file && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { return false; } };
  const stopped = e => !!e && (e.name === 'AbortError' || /cancel/i.test(e.message || ''));
  async function send(btn, label) {
    const line = text.split('\n')[0] + '\n' + t('sc_beat') + ' ' + SITE, Sh = nativePlugin('Share'), Fs = nativePlugin('Filesystem');
    if (Sh) {
      if (Fs && file) try { const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(file); });
        const f = await Fs.writeFile({ path: 'huebang.jpg', data: b64, directory: 'CACHE' }); await Sh.share({ text: line, files: [f.uri] }); return; } catch (e) { if (stopped(e)) return; }
      try { await Sh.share({ text }); return; } catch (e) { if (stopped(e)) return; }
    } else if (navigator.share) {
      try { await navigator.share(canFile() ? { files: [file], text: line } : { text }); return; } catch (e) { if (stopped(e)) return; }
    }
    copyText(text, btn, label);
  }
  function save() { if (!file) return; const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = 'huebang.jpg'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  return { show, send, save, draw, copy: (btn, label) => copyText(text, btn, label), get file() { return file; }, get text() { return text; } };
})();
