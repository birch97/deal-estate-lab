/* Deal Estate — card art drawn on canvas (used for 3D textures and the HTML hand). */
(function () {
  'use strict';
  const { COL, ACT, D } = window.DE;
  const W = 320, H = 448;
  const FD = '"Lilita One", "Arial Black", sans-serif';
  const FT = '"Nunito", "Segoe UI", Arial, sans-serif';
  const MONEY = { 1: ['#e9dcc0', '#8a6d3b'], 2: ['#f3c4cf', '#a8334f'], 3: ['#cfe8c4', '#2f7a2c'], 4: ['#c4def3', '#21609c'], 5: ['#dcc9f0', '#5b3b93'], 10: ['#f6d48a', '#9a5b05'] };
  const ACOL = { brk: '#1d1a3a', no: '#c62828', sly: '#2b6cb0', swap: '#00897b', debt: '#5d4037', bday: '#d81b60', go: '#2e7d32', house: '#388e3c', hotel: '#b71c1c', dbl: '#ef6c00', pick: '#6a1b9a', skip: '#37474f' };

  function rr(x, y, w, h, r, g) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function lum(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114); }
  const inkOn = hex => lum(hex) > 150 ? '#1b1b1b' : '#ffffff';
  function wrap(g, text, x, y, maxW, lh, align) {
    const words = text.split(' '); let line = ''; const lines = [];
    words.forEach(w => { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line);
    g.textAlign = align || 'center';
    lines.forEach((l, i) => g.fillText(l, x, y + i * lh));
    return lines.length;
  }
  function fit(g, text, font, size, maxW) { let s = size; do { g.font = font.replace('%', s); s -= 1; } while (g.measureText(text).width > maxW && s > 8); }
  function base(g, fill) {
    g.clearRect(0, 0, W, H);
    rr(2, 2, W - 4, H - 4, 22, g); g.fillStyle = '#fffdf7'; g.fill();
    g.lineWidth = 3; g.strokeStyle = '#d9d2c1'; g.stroke();
    if (fill) { rr(14, 14, W - 28, H - 28, 14, g); g.fillStyle = fill; g.fill(); }
  }
  function badge(g, v, x, y, col) {
    g.save(); g.beginPath(); g.arc(x, y, 30, 0, 7); g.fillStyle = '#fffdf7'; g.fill();
    g.lineWidth = 4; g.strokeStyle = col || '#1b1b1b'; g.stroke();
    g.fillStyle = col || '#1b1b1b'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, '$' + v + 'M', '%px ' + FD, 24, 50); g.fillText('$' + v + 'M', x, y + 1); g.restore();
  }
  function ladder(g, c, x, y, w, small) {
    const C = COL[c]; const rowH = small ? 26 : 34;
    g.textBaseline = 'middle';
    C.r.forEach((r, i) => {
      const yy = y + i * rowH;
      // stacked card glyph
      for (let j = 0; j <= i; j++) { rr(x + j * 5, yy - (small ? 9 : 12) + j * -2, small ? 14 : 18, small ? 18 : 24, 3, g); g.fillStyle = C.hex; g.fill(); g.strokeStyle = '#fffdf7'; g.lineWidth = 1.5; g.stroke(); }
      g.fillStyle = '#3a3630'; g.font = (small ? 15 : 18) + 'px ' + FT; g.textAlign = 'left';
      g.fillText(i + 1 === C.sz ? 'Full set' : (i + 1) + ' card' + (i ? 's' : ''), x + 34 + i * 5, yy);
      g.textAlign = 'right'; g.font = (small ? 17 : 22) + 'px ' + FD; g.fillStyle = '#1b1b1b';
      g.fillText('$' + r + 'M', x + w, yy);
      if (i < C.r.length - 1) { g.strokeStyle = '#e8e1d0'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, yy + rowH / 2); g.lineTo(x + w, yy + rowH / 2); g.stroke(); }
    });
  }

  const icons = {
    crown(g, x, y, s) { g.beginPath(); g.moveTo(x - s, y + s * .6); g.lineTo(x - s, y - s * .5); g.lineTo(x - s * .5, y); g.lineTo(x, y - s * .8); g.lineTo(x + s * .5, y); g.lineTo(x + s, y - s * .5); g.lineTo(x + s, y + s * .6); g.closePath(); g.fill(); },
    stop(g, x, y, s) { g.lineWidth = s * .22; g.beginPath(); g.arc(x, y, s * .85, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x - s * .6, y + s * .6); g.lineTo(x + s * .6, y - s * .6); g.stroke(); },
    hand(g, x, y, s) { g.beginPath(); g.moveTo(x - s * .8, y + s * .2); g.quadraticCurveTo(x - s * .2, y - s * .9, x + s * .7, y - s * .4); g.lineWidth = s * .2; g.lineCap = 'round'; g.stroke(); g.beginPath(); g.moveTo(x + s * .3, y - s * .75); g.lineTo(x + s * .75, y - s * .4); g.lineTo(x + s * .35, y - s * .02); g.stroke(); g.beginPath(); rr(x - s * .7, y + s * .1, s * 1.1, s * .75, 6, g); g.fill(); },
    swap(g, x, y, s) { g.lineWidth = s * .18; g.lineCap = 'round'; [[-1, -.35], [1, .35]].forEach(([d, oy]) => { g.beginPath(); g.moveTo(x - s * .8 * d, y + oy * s); g.lineTo(x + s * .8 * d, y + oy * s); g.stroke(); g.beginPath(); g.moveTo(x + s * .8 * d, y + oy * s); g.lineTo(x + s * .45 * d, y + oy * s - s * .3); g.moveTo(x + s * .8 * d, y + oy * s); g.lineTo(x + s * .45 * d, y + oy * s + s * .3); g.stroke(); }); },
    case(g, x, y, s) { rr(x - s, y - s * .45, s * 2, s * 1.3, 10, g); g.fill(); g.lineWidth = s * .16; g.beginPath(); rr(x - s * .35, y - s * .8, s * .7, s * .5, 6, g); g.stroke(); },
    balloon(g, x, y, s) { g.beginPath(); g.ellipse(x - s * .35, y - s * .25, s * .5, s * .62, -.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + s * .4, y - s * .1, s * .48, s * .6, .2, 0, 7); g.fill(); g.lineWidth = 3; g.beginPath(); g.moveTo(x - s * .35, y + s * .4); g.quadraticCurveTo(x, y + s * .8, x, y + s); g.moveTo(x + s * .4, y + s * .5); g.quadraticCurveTo(x, y + s * .8, x, y + s); g.stroke(); },
    coins(g, x, y, s) { for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(x - s * .3 + (i % 2) * s * .1, y + s * .55 - i * s * .32, s * .7, s * .22, 0, 0, 7); g.fill(); g.stroke(); } },
    house(g, x, y, s) { g.beginPath(); g.moveTo(x - s, y); g.lineTo(x, y - s * .9); g.lineTo(x + s, y); g.closePath(); g.fill(); g.fillRect(x - s * .7, y - 2, s * 1.4, s * .9); },
    hotel(g, x, y, s) { g.fillRect(x - s * .8, y - s, s * 1.6, s * 1.9); g.save(); g.globalCompositeOperation = 'destination-out'; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) g.fillRect(x - s * .6 + c * s * .45, y - s * .8 + r * s * .42, s * .25, s * .25); g.restore(); },
    // a card being lifted out of a pocket
    pocket(g, x, y, s) { g.beginPath(); g.moveTo(x - s * .85, y - s * .1); g.lineTo(x + s * .85, y - s * .1); g.lineTo(x + s * .7, y + s * .75); g.quadraticCurveTo(x, y + s * 1.05, x - s * .7, y + s * .75); g.closePath(); g.fill(); g.save(); g.translate(x + s * .15, y - s * .45); g.rotate(.35); rr(-s * .32, -s * .5, s * .64, s * .9, 5, g); g.lineWidth = s * .12; g.stroke(); g.restore(); },
    // fast-forward arrows past a bar
    skip(g, x, y, s) { [-1, 0].forEach(i => { g.beginPath(); g.moveTo(x + i * s * .75 - s * .2, y - s * .6); g.lineTo(x + i * s * .75 + s * .5, y); g.lineTo(x + i * s * .75 - s * .2, y + s * .6); g.closePath(); g.fill(); }); g.fillRect(x + s * .55, y - s * .6, s * .22, s * 1.2); },
    x2(g, x, y, s) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = (s * 1.4) + 'px ' + FD; g.fillText('×2', x, y + 4); },
  };
  const AICON = { brk: 'crown', no: 'stop', sly: 'hand', swap: 'swap', debt: 'case', bday: 'balloon', go: 'coins', house: 'house', hotel: 'hotel', dbl: 'x2', pick: 'pocket', skip: 'skip' };

  function drawFace(id, cv) {
    const d = D[id]; const g = cv.getContext('2d');
    g.save(); g.scale(cv.width / W, cv.height / H);
    if (d.t === 'm') {
      const [bg, ink] = MONEY[d.v];
      base(g, bg);
      g.strokeStyle = ink; g.globalAlpha = .18; g.lineWidth = 2;
      for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(W / 2, H / 2, 40 + i * 14, 28 + i * 22, 0, 0, 7); g.stroke(); }
      g.globalAlpha = 1;
      g.beginPath(); g.arc(W / 2, H / 2, 84, 0, 7); g.fillStyle = '#fffdf7'; g.fill(); g.lineWidth = 6; g.strokeStyle = ink; g.stroke();
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      fit(g, '$' + d.v + 'M', '%px ' + FD, 64, 140); g.fillText('$' + d.v + 'M', W / 2, H / 2 + 4);
      badge(g, d.v, 54, 54, ink);
      g.save(); g.translate(W - 54, H - 54); g.rotate(Math.PI); badge(g, d.v, 0, 0, ink); g.restore();
      g.font = '18px ' + FT; g.fillText('DEAL ESTATE BANK', W / 2, H - 36);
    } else if (d.t === 'p') {
      const C = COL[d.c]; base(g);
      rr(14, 14, W - 28, 120, 14, g); g.fillStyle = C.hex; g.fill();
      g.fillStyle = inkOn(C.hex); g.textAlign = 'center'; g.textBaseline = 'middle';
      const L = C.loc && C.loc[d.li], sub = (C.n + ' · ' + (C.place || (L && L.country) || 'District')).toUpperCase();
      fit(g, sub, '%px ' + FT, 16, W - 60); g.fillText(sub, W / 2, 98);
      fit(g, d.nm, '%px ' + FD, 30, W - 120); g.fillText(d.nm, W / 2 + 22, 60);
      badge(g, d.v, 52, 58, '#1b1b1b');
      g.font = '15px ' + FT; g.fillStyle = '#7a7366'; g.textAlign = 'left'; g.fillText('RENT', 34, 160);
      ladder(g, d.c, 34, 194, W - 68);
      g.fillStyle = '#7a7366'; g.font = '15px ' + FT; g.textAlign = 'center';
      g.fillText('Set of ' + C.sz, W / 2, H - 32);
    } else if (d.t === 'w') {
      base(g);
      if (d.multi) {
        CK().forEach((c, i) => { g.fillStyle = COL[c].hex; g.fillRect(14 + i * (W - 28) / 10, 14, (W - 28) / 10 + 1, H - 28); });
        rr(14, 14, W - 28, H - 28, 14, g); g.lineWidth = 6; g.strokeStyle = '#fffdf7'; g.stroke();
        rr(40, 140, W - 80, 170, 18, g); g.fillStyle = '#fffdf7'; g.fill();
        g.fillStyle = '#1b1b1b'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '40px ' + FD; g.fillText('RAINBOW', W / 2, 185); g.fillText('WILD', W / 2, 228);
        g.font = '16px ' + FT; wrap(g, 'Any color. No cash value.', W / 2, 272, W - 110, 20);
      } else {
        const [a, b] = d.cs.map(c => COL[c]);
        rr(14, 14, W - 28, 92, 14, g); g.fillStyle = a.hex; g.fill();
        rr(14, H - 106, W - 28, 92, 14, g); g.fillStyle = b.hex; g.fill();
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = inkOn(a.hex); g.font = '28px ' + FD; g.fillText(a.n, W / 2 + 20, 60);
        g.save(); g.translate(W / 2, H - 60); g.rotate(Math.PI); g.fillStyle = inkOn(b.hex); g.fillText(b.n, 20, 0); g.restore();
        badge(g, d.v, 52, 60, '#1b1b1b');
        g.fillStyle = '#1b1b1b'; g.font = '34px ' + FD; g.fillText('WILD', W / 2, 140);
        g.font = '14px ' + FT; g.fillStyle = '#7a7366'; g.fillText('Play as either color', W / 2, 168);
        ladder(g, d.cs[0], 34, 200, W / 2 - 46, true);
        ladder(g, d.cs[1], W / 2 + 12, 200, W / 2 - 46, true);
      }
    } else if (d.t === 'r') {
      base(g, '#f5efe0');
      const cs = d.cs; const cx = W / 2, cy = 175, R = 92;
      cs.forEach((c, i) => { g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, -Math.PI / 2 + i * 2 * Math.PI / cs.length, -Math.PI / 2 + (i + 1) * 2 * Math.PI / cs.length); g.closePath(); g.fillStyle = COL[c].hex; g.fill(); });
      g.beginPath(); g.arc(cx, cy, R, 0, 7); g.lineWidth = 6; g.strokeStyle = '#fffdf7'; g.stroke();
      g.beginPath(); g.arc(cx, cy, 52, 0, 7); g.fillStyle = '#fffdf7'; g.fill();
      g.fillStyle = '#1b1b1b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '32px ' + FD; g.fillText('RENT', cx, cy + 2);
      badge(g, d.v, 52, 52, '#1b1b1b');
      g.font = '17px ' + FT; g.fillStyle = '#3a3630';
      wrap(g, d.multi ? 'Charge ONE player rent for any color you own.' : 'All players pay you rent for ' + COL[cs[0]].n + ' or ' + COL[cs[1]].n + '.', W / 2, 310, W - 70, 22);
      g.font = '14px ' + FT; g.fillStyle = '#7a7366'; g.fillText('ACTION CARD', W / 2, H - 34);
    } else {
      const A = ACT[d.a]; const col = ACOL[d.a];
      base(g, col);
      g.fillStyle = 'rgba(255,255,255,.09)';
      for (let i = -H; i < W; i += 28) { g.beginPath(); g.moveTo(i, 14); g.lineTo(i + 14, 14); g.lineTo(i + 14 + H, H); g.lineTo(i + H, H); g.fill(); }
      rr(14, 14, W - 28, H - 28, 14, g); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke();
      g.beginPath(); g.arc(W / 2, 160, 74, 0, 7); g.fillStyle = '#fffdf7'; g.fill();
      g.fillStyle = col; g.strokeStyle = col; icons[AICON[d.a]](g, W / 2, 160, 42);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      fit(g, A.n, '%px ' + FD, 38, W - 50); g.fillText(A.n, W / 2, 278);
      g.font = '16px ' + FT; g.fillStyle = 'rgba(255,255,255,.92)'; wrap(g, A.d, W / 2, 318, W - 70, 21);
      badge(g, d.v, 52, 52, col);
      g.font = '13px ' + FT; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText('ACTION', W / 2, H - 32);
    }
    g.restore();
  }
  function CK() { return window.DE.CK; }

  function drawBack(cv) {
    const g = cv.getContext('2d'); g.save(); g.scale(cv.width / W, cv.height / H);
    rr(2, 2, W - 4, H - 4, 22, g); g.fillStyle = '#fffdf7'; g.fill();
    rr(12, 12, W - 24, H - 24, 16, g); g.fillStyle = '#8f1d2c'; g.fill();
    g.save(); rr(12, 12, W - 24, H - 24, 16, g); g.clip();
    g.strokeStyle = 'rgba(244,200,96,.35)'; g.lineWidth = 2;
    for (let i = -H; i < W + H; i += 26) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke(); g.beginPath(); g.moveTo(i, H); g.lineTo(i + H, 0); g.stroke(); }
    g.restore();
    g.save(); g.translate(W / 2, H / 2); g.rotate(Math.PI / 4);
    g.fillStyle = '#f4c860'; g.fillRect(-82, -82, 164, 164); g.fillStyle = '#8f1d2c'; g.fillRect(-72, -72, 144, 144); g.restore();
    g.fillStyle = '#f4c860'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '40px ' + FD; g.fillText('DEAL', W / 2, H / 2 - 20); g.fillText('ESTATE', W / 2, H / 2 + 22);
    g.restore();
  }

  // caches: key -> canvas/dataURL
  const keyOf = id => { const d = D[id]; return d.t === 'p' ? 'p' + id : d.t + (d.v) + (d.a || '') + (d.cs ? d.cs.join('') : ''); };
  const cvCache = {}, urlCache = {};
  function faceCanvas(id, scale) {
    const k = keyOf(id) + '@' + (scale || 1);
    if (!cvCache[k]) { const cv = document.createElement('canvas'); cv.width = W * (scale || 1); cv.height = H * (scale || 1); drawFace(id, cv); cvCache[k] = cv; }
    return cvCache[k];
  }
  let backCv = null;
  function backCanvas() { if (!backCv) { backCv = document.createElement('canvas'); backCv.width = W; backCv.height = H; drawBack(backCv); } return backCv; }
  function faceURL(id) { const k = keyOf(id); if (!urlCache[k]) urlCache[k] = faceCanvas(id, 1).toDataURL('image/png'); return urlCache[k]; }
  let backUrl = null;
  function backURL() { if (!backUrl) backUrl = backCanvas().toDataURL('image/png'); return backUrl; }
  function reset() { for (const k in cvCache) delete cvCache[k]; for (const k in urlCache) delete urlCache[k]; backCv = null; backUrl = null; }

  window.ART = { W, H, faceCanvas, backCanvas, faceURL, backURL, keyOf, reset, MONEY, ACOL };
})();
