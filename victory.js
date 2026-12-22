/* Deal Estate — victory screens (the `victory` content kind). Each skin is layers of HTML/CSS (victory.css)
   that sit over the default win panel; the panel's own buttons stay underneath, docked at the bottom.
   build() returns null for the default or any unknown id, and the caller then shows today's screen as is. */
(function () {
  'use strict';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FONTS = { sold: ['24px "Special Elite"', '88px Bungee'], hr: ['46px "Press Start 2P"'], ph: ['72px Limelight'], bp: ['96px "Rubik Spray Paint"', '30px "Permanent Marker"'], hs: ['13px Bungee'] };
  const SKINS = {
    sold: o => `<div class="bd"></div><div class="f paper"></div><div class="c">
      <svg class="gavel" viewBox="0 0 200 120" aria-hidden="true"><rect x="80" y="56" width="110" height="14" rx="7" fill="#6b3a1a"/><rect x="20" y="20" width="76" height="86" rx="10" fill="#8a4b22"/><rect x="20" y="20" width="76" height="16" rx="6" fill="#c9a24a"/><rect x="20" y="90" width="76" height="16" rx="6" fill="#c9a24a"/><rect x="34" y="20" width="10" height="86" fill="rgba(255,255,255,.12)"/></svg>
      <div class="going"><s>Going once…</s><br><s>Going twice…</s></div>
      <div class="stamp">SOLD!</div>
      <div class="to">to <b>${esc(o.me ? 'YOU' : o.name.toUpperCase())}</b></div></div>`,
    hr: o => `<div class="bd"></div><div class="f sky"></div><div class="lights" style="left:22px">${'<i></i>'.repeat(8)}</div><div class="lights" style="right:22px">${'<i></i>'.repeat(8)}</div>
      <div class="fw" style="--c:#ff4d6d;left:-20px;top:22%;--d:.2s"></div><div class="fw" style="--c:#4dd2ff;right:-30px;top:16%;--s:.8;--d:.9s"></div><div class="fw" style="--c:#ffd21f;left:40%;top:70%;--s:.6;--d:.5s"></div>
      <div class="c"><svg class="ball" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#fbf8f0" stroke="#ddd" stroke-width="2"/><path d="M22 14 C40 36 40 64 22 86 M78 14 C60 36 60 64 78 86" fill="none" stroke="#d81b2c" stroke-width="4" stroke-dasharray="6 5"/></svg>
      <div class="board"><div class="led">HOME<br>RUN!</div><div class="row2"><span>${esc(o.me ? 'YOU' : o.name.toUpperCase())}</span><b>${o.sets} SETS</b></div></div></div>`,
    ph: o => `<div class="bd"></div><div class="doors"><i></i><i></i></div><div class="bell">· DING ·</div>
      <div class="c"><svg class="dial" viewBox="0 0 250 132" aria-hidden="true"><path d="M15 125 A110 110 0 0 1 235 125" fill="#1a140a" stroke="#c9a24a" stroke-width="6"/>${['L', '2', '3', '4', '5', 'PH'].map((n, i) => { const a = Math.PI * (1 - i / 5), x = 125 + Math.cos(a) * 84, y = 125 - Math.sin(a) * 84; return `<text x="${x.toFixed(1)}" y="${(y + 6).toFixed(1)}" text-anchor="middle" font-family="Limelight,serif" font-size="${n === 'PH' ? 22 : 18}" fill="${n === 'PH' ? '#ffe9a8' : '#8a7448'}">${n}</text>`; }).join('')}<line class="needle" x1="125" y1="125" x2="${(125 + Math.cos(.12) * 70).toFixed(1)}" y2="${(125 - Math.sin(.12) * 70).toFixed(1)}" stroke="#ffe9a8" stroke-width="5" stroke-linecap="round"/><circle cx="125" cy="125" r="10" fill="#c9a24a"/></svg>
      <div class="t">PENT<br>HOUSE</div><div class="sub">${esc(o.me ? 'Your' : o.name + '’s')} floor</div></div>`,
    bp: o => `<div class="f brick"></div><div class="f brick2"></div>
      <svg class="bulbs" viewBox="0 0 430 80" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10 Q215 80 430 10" fill="none" stroke="#222" stroke-width="2"/>${Array.from({ length: 12 }, (_, i) => { const t = (i + .5) / 12, x = t * 430, y = 10 + 35 * 4 * t * (1 - t) * .5 + (1 - Math.pow(2 * t - 1, 2)) * 15; return `<circle cx="${x.toFixed(1)}" cy="${(y + 8).toFixed(1)}" r="7" fill="${['#ffe23d', '#ff2e88', '#22d3ee', '#7dff8a'][i % 4]}"/>`; }).join('')}</svg>
      <div class="c"><div class="t">BLOCK<span>PARTY</span></div><div class="tag">hosted by <b>${esc(o.me ? 'you' : o.name)}</b></div></div>`,
    hs: o => `<div class="bd"></div><div class="c"><div class="hoop"><canvas width="600" height="600"></canvas></div><div class="who">${esc(o.me ? 'You win' : o.name + ' wins')}</div></div>`,
  };
  // HOME SWEET HOME: the words are drawn as cross stitches, one X per pixel of a tiny text bitmap
  function stitch(cv) {
    const g = cv.getContext('2d'), G = cv.width / 60;
    const off = document.createElement('canvas'); off.width = off.height = 60; const o = off.getContext('2d');
    o.fillStyle = '#000'; o.textAlign = 'center'; o.textBaseline = 'middle';
    o.font = '13px Bungee, "Arial Black", sans-serif'; o.fillText('HOME', 30, 16); o.font = '9px Bungee, "Arial Black", sans-serif'; o.fillText('SWEET', 30, 31); o.font = '13px Bungee, "Arial Black", sans-serif'; o.fillText('HOME', 30, 46);
    const d = o.getImageData(0, 0, 60, 60).data;
    const X = (x, y, c) => { g.strokeStyle = c; g.lineWidth = G * .32; g.lineCap = 'round'; g.beginPath(); g.moveTo(x * G + G * .16, y * G + G * .16); g.lineTo(x * G + G * .84, y * G + G * .84); g.moveTo(x * G + G * .84, y * G + G * .16); g.lineTo(x * G + G * .16, y * G + G * .84); g.stroke(); };
    for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) if (d[(y * 60 + x) * 4 + 3] > 110) X(x, y, y < 22 ? '#b3262e' : y < 37 ? '#2f6b4a' : '#b3262e');
    const H = [[0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 1, 1, 1, 0, 0, 0], [0, 0, 1, 1, 1, 1, 1, 0, 0], [0, 1, 1, 1, 1, 1, 1, 1, 0], [0, 0, 1, 1, 1, 1, 1, 0, 0], [0, 0, 1, 1, 0, 1, 1, 0, 0], [0, 0, 1, 1, 0, 1, 1, 0, 0]];
    H.forEach((r, yy) => r.forEach((v, xx) => { if (v) X(26 + xx, 52 + yy, yy < 4 ? '#b3262e' : '#c98a2a'); }));
    const heart = [[0, 1, 0, 1, 0], [1, 1, 1, 1, 1], [0, 1, 1, 1, 0], [0, 0, 1, 0, 0]];
    [[12, 54], [43, 54]].forEach(([ox, oy]) => heart.forEach((r, yy) => r.forEach((v, xx) => { if (v) X(ox + xx, oy + yy, '#d8577a'); })));
    for (let i = 0; i < 60; i += 2) { X(i, 0, '#2f6b4a'); X(i, 59, '#2f6b4a'); }
  }
  const painted = id => !!(window.VICTORIES && VICTORIES.has(id));   // the animated canvas skins (victories.js)
  const has = id => Object.prototype.hasOwnProperty.call(SKINS, id) || painted(id);
  const loadFonts = id => { const F = painted(id) ? VICTORIES.fonts(id) : FONTS[id]; if (!document.fonts || !F) return Promise.resolve(); return Promise.race([Promise.all(F.map(f => document.fonts.load(f).catch(() => { }))), new Promise(r => setTimeout(r, 2500))]); };
  /** o: { name, me, sets, still }. still = the pixel ratio of a one-frame preview. Returns an element (class vsk) or null for the default / unknown ids. */
  function build(id, o) {
    if (!has(id)) return null;
    o = Object.assign({ name: 'Player', me: false, sets: 3 }, o || {}); o.name = String(o.name || 'Player');
    const el = document.createElement('div'); el.className = 'vsk vsk-' + id; el.setAttribute('aria-hidden', 'true');
    if (painted(id)) { const again = VICTORIES.mount(id, el, o, o.still); if (again) loadFonts(id).then(again); else loadFonts(id); return el; }
    try { el.innerHTML = SKINS[id](o); } catch (e) { console.warn('victory skin', e); return null; }
    const cv = el.querySelector('canvas'); if (cv && id === 'hs') { stitch(cv); loadFonts('hs').then(() => { cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); stitch(cv); }); }
    return el;
  }
  window.VICTORY = { has, build, loadFonts };
})();
