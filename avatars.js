/* Deal Estate — ten eccentric 3D characters, modelled in code with the art kit (kit.js).
   LIST order is what players' saved choice points at, so add new ones at the end; one that is swapped out hands its place to the new one. */
(function () {
  'use strict';
  const K = window.KIT, T = window.THREE, { add, dyn, mat, flat, tube, TAU, ease } = K;
  const sin = Math.sin, cos = Math.cos, PI = Math.PI;

  // ---------- shared parts ----------
  // a glossy eye with a painted iris, a fixed highlight and an upper lid that blinks. lid = its material, open = how far up it rests
  function eye(p, r, x, y, z, o) {
    o = o || {}; const g = dyn(p, x, y, z), ball = dyn(g), ic = o.iris || '#2fbf4f', key = 'eye' + ic + (o.pupil || '') + (o.white || '') + (o.size || 1);
    const t = K.tex(key, 512, 256, (c, w, h) => {
      c.fillStyle = o.white || '#fdfdfb'; c.fillRect(0, 0, w, h); const X = w / 4, Y = h / 2, R = 56 * (o.size || 1);
      const gr = c.createRadialGradient(X, Y, 4, X, Y, R); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.35, ic); gr.addColorStop(.86, ic); gr.addColorStop(1, '#0c0c12'); c.fillStyle = gr; c.beginPath(); c.arc(X, Y, R, 0, 7); c.fill();
      c.globalAlpha = .35; c.strokeStyle = '#000'; c.lineWidth = 1.4; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; c.beginPath(); c.moveTo(X + cos(a) * R * .45, Y + sin(a) * R * .45); c.lineTo(X + cos(a) * R * .9, Y + sin(a) * R * .9); c.stroke(); } c.globalAlpha = 1;
      c.fillStyle = '#07070b'; c.beginPath(); if (o.pupil === 'slit') c.ellipse(X, Y, R * .2, R * .78, 0, 0, 7); else if (o.pupil === 'bar') c.roundRect(X - R * .62, Y - R * .24, R * 1.24, R * .48, R * .2); else c.arc(X, Y, R * .52, 0, 7); c.fill();
    });
    add(ball, ['ball', r, 28], mat('#ffffff', { map: t, roughness: .08, envMapIntensity: 1.1, noRim: 1 }));
    const hl = flat('#ffffff'); add(g, ['ball', r * .15, 10], hl, [-r * .3, r * .38, r * .86], { sh: 0 }); add(g, ['ball', r * .07, 8], hl, [r * .26, -r * .22, r * .93], { sh: 0 });
    let lid = null; if (o.lid) { lid = dyn(g); add(lid, ['half', r * 1.07, 26], o.lid); if (o.lash) [-.5, 0, .5].forEach(a => add(lid, ['cone', r * .09, r * .7, 6], 'black', [sin(a) * r * 1.1, r * .08, cos(a) * r * 1.15], { r: [PI / 2 - .5, 0, -a] })); }
    g.userData.eye = { ball, lid, open: o.open == null ? -.5 : o.open, amt: o.look == null ? .32 : o.look }; return g;
  }
  // a painted mouth, as a decal on a round head
  function mouth(kind, o) {
    return (g, w, h) => {
      const m = h * .16, open = '#4a0f1c'; g.lineCap = 'round'; g.lineJoin = 'round';
      if (kind === 'grin' || kind === 'shark' || kind === 'fang') {
        const path = () => { g.beginPath(); g.moveTo(w * .07, h * .26); g.quadraticCurveTo(w * .5, h * .5, w * .93, h * .26); g.quadraticCurveTo(w * .84, h * .94, w * .5, h * .94); g.quadraticCurveTo(w * .16, h * .94, w * .07, h * .26); g.closePath(); };
        path(); g.fillStyle = open; g.fill(); g.save(); path(); g.clip();
        g.fillStyle = '#ff7f8f'; g.beginPath(); g.ellipse(w * .5, h * .98, w * .2, h * .24, 0, 0, 7); g.fill();
        g.fillStyle = '#fffdf3';
        if (kind === 'grin') { g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * .34); g.quadraticCurveTo(w * .5, h * .74, 0, h * .34); g.fill(); g.strokeStyle = 'rgba(80,60,50,.25)'; g.lineWidth = 2; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(w * i / 8, 0); g.lineTo(w * i / 8, h * .7); g.stroke(); } }
        else { const n = kind === 'shark' ? 11 : 9; for (let i = 0; i < n; i++) { const x = w * (.07 + .86 * i / n), dx = w * .86 / n, top = h * (.26 + .24 * sin(PI * (i + .5) / n)) - h * .1; g.fillStyle = i === 7 && o && o.gold ? '#ffc94d' : '#fffdf3'; g.beginPath(); g.moveTo(x, top); g.lineTo(x + dx, top); g.lineTo(x + dx / 2, top + h * .34); g.fill(); } if (kind === 'shark') { g.fillStyle = '#fffdf3'; for (let i = 0; i < 9; i++) { const x = w * (.16 + .68 * i / 9), dx = w * .68 / 9, bt = h * (.62 + .36 * sin(PI * (i + .5) / 9)) + h * .02; g.beginPath(); g.moveTo(x, bt); g.lineTo(x + dx, bt); g.lineTo(x + dx / 2, bt - h * .26); g.fill(); } } }
        g.restore(); path(); g.lineWidth = m * .5; g.strokeStyle = (o && o.line) || 'rgba(20,10,20,.75)'; g.stroke();
      } else { g.strokeStyle = (o && o.line) || '#2a1020'; g.lineWidth = m; g.beginPath(); g.moveTo(w * .14, h * (kind === 'smirk' ? .55 : .35)); g.quadraticCurveTo(w * .5, h * .95, w * .86, h * .3); g.stroke(); }
    };
  }
  const spots = (n, seed, col, a) => (g, w, h) => { const r = K.rnd(seed); for (let i = 0; i < n; i++) { g.globalAlpha = a || .8; g.fillStyle = Array.isArray(col) ? col[i % col.length] : col; g.beginPath(); g.ellipse(r() * w, r() * h, w * (.02 + r() * .05), h * (.02 + r() * .06), r() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; };
  const pin = (base, line, n) => K.tex('pin' + base + line + n, 512, 64, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = line; for (let i = 0; i < n; i++) g.fillRect(i * w / n, 0, 2.4, h); });
  // a lathe body whose picture wraps it with the front in the middle (u = .5); v runs up the profile
  function painted(p, prof, key, w, h, paint, o, pos, sc) { const m = add(p, ['lathe', prof, 44], mat('#ffffff', Object.assign({ map: K.tex(key, w, h, paint) }, o)), pos || [0, 0, 0], { r: [0, Math.PI, 0], s: sc || 1 }); return m; }
  // a pinstripe suit with shirt, lapels, tie, buttons and a pocket square; top = where the collar starts (0..1 up the body)
  const suit = o => (g, w, h) => {
    g.fillStyle = o.base; g.fillRect(0, 0, w, h); g.fillStyle = o.line; for (let i = 0; i < o.n; i++) g.fillRect(i * w / o.n, 0, 2.2, h);
    const c = w / 2, y0 = h * .04, y1 = h * .56, X = t => c + t * w;
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(c - 2, y1, 4, h - y1);
    g.fillStyle = o.shirt; g.beginPath(); g.moveTo(X(-.1), 0); g.lineTo(X(.1), 0); g.lineTo(c, y1); g.fill();
    if (o.tie) { g.fillStyle = o.tie; g.beginPath(); g.moveTo(X(-.02), 0); g.lineTo(X(.02), 0); g.lineTo(X(.013), h * .07); g.lineTo(X(.034), h * .4); g.lineTo(c, h * .48); g.lineTo(X(-.034), h * .4); g.lineTo(X(-.013), h * .07); g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 0; i < 9; i++) { g.save(); g.translate(c, h * (.05 + i * .055)); g.rotate(-.5); g.fillRect(-40, 0, 80, h * .018); g.restore(); } g.restore(); }
    [-1, 1].forEach(s => { g.fillStyle = o.lapel; g.beginPath(); g.moveTo(X(s * .075), 0); g.lineTo(X(s * .15), 0); g.lineTo(X(s * .15), h * .17); g.lineTo(X(s * .105), h * .19); g.lineTo(X(s * .125), h * .26); g.lineTo(c, y1 + h * .03); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; g.stroke(); });
    [.63, .76].forEach(y => { g.fillStyle = '#ffc94d'; g.beginPath(); g.ellipse(c + w * .012, h * y, w * .009, h * .022, 0, 0, 7); g.fill(); });
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(X(-.215), h * .3, w * .06, 4); g.fillStyle = o.hanky; g.beginPath(); g.moveTo(X(-.21), h * .3); g.lineTo(X(-.2), h * .22); g.lineTo(X(-.187), h * .27); g.lineTo(X(-.172), h * .21); g.lineTo(X(-.16), h * .3); g.fill();
  };
  function hand(p, x, y, z, s, m, rot) {
    const h = dyn(p, x, y, z); h.scale.setScalar(s); if (rot) h.rotation.set(...rot);
    add(h, ['ball', .16, 18], m, [0, 0, 0], { s: [1, 1.1, .7] }); [-.1, 0, .1].forEach(d => add(h, ['cap', .048, .12], m, [d, .19, 0], { r: [0, 0, -d * 2.4] })); add(h, ['cap', .05, .08], m, [.17, .03, .02], { r: [0, 0, -1] }); return h;
  }

  const LIST = [
    {
      name: 'Zorp', blurb: 'Three-eyed alien landlord', color: '#7cf06a',
      // accessory anchors, in the avatar's own space: hat on the crown, glasses on the eye line, neckwear as a ring, back at the shoulder blades
      acc: { hat: { y: 3.42, z: .1, w: .74, tilt: -.05 }, face: { y: 2.32, z: .82, s: .6 }, neck: { y: 1.42, z: .02, r: .56, dip: .2, lean: 0.42 }, back: { y: 1.15, z: -.55, s: 1 }, bust: [2.6, 2.4] },
      build() {
        const g = new T.Group(), skin = mat('#7cf06a', { roughness: .28, gloss: 1, emissive: '#1d6a12', emissiveIntensity: .4 }), navy = mat('#2f3474', { map: pin('#ffffff', '#9fb0ff', 40), roughness: .7 });
        painted(g, [[.5, 0], [.72, .05], [.8, .45], [.72, .95], [.46, 1.38], [.3, 1.5]], 'suitz', 1024, 256, suit({ base: '#2f3474', line: '#5b66c4', n: 46, shirt: '#f4f7ff', lapel: '#1b1f4d', tie: '#ff4fd0', hanky: '#ff4fd0' }), { roughness: .7 });
        const cl = add(g, ['ring', .4, .08], '#f4f7ff', [0, 1.42, 0], { r: [PI / 2, 0, 0] }); cl.userData.acc = 'neck';
        add(g, ['cyl', .26, .34, .4], skin, [0, 1.5, 0]);
        const head = dyn(g, 0, 2.2, 0);
        add(head, ['ball', .8, 36], skin, [0, 0, 0], { s: [1.16, .92, 1] }); [-1, 1].forEach(s => { add(head, ['ball', .24, 18], skin, [s * .66, -.22, .4]); add(head, ['ball', .07, 12], '#c8ff9e', [s * .78, .14, .5], { s: [1, 1, .4] }); add(head, ['cone', .13, .42, 14], skin, [s * .98, .1, -.05], { r: [0, 0, -s * 1.3] }); });
        K.decal(head, 'zorpfreck', .8, 1.7, .6, 0, .75, spots(16, 5, '#3fae35', .55), { s: [1.16, .92, 1] });
        K.decal(head, 'zorpmouth', .8, .95, .5, 0, -.34, mouth('grin'), { s: [1.16, .92, 1] });
        const eyes = [], stalks = [-.5, 0, .5].map((x, i) => { const s = dyn(head, x, .58 - Math.abs(x) * .2, .1); add(s, tube([[0, -.1, 0], [x * .12, .16, .04], [x * .3, .46, 0]], [.1, .075], 12), skin); eyes.push(eye(s, i === 1 ? .23 : .19, x * .3, .62, 0, { iris: ['#ff2fd2', '#19b6ff', '#ffae00'][i], lid: skin, open: -.6 })); return s; });
        const arms = [-1, 1].map(s => { const a = dyn(g, s * .56, 1.22, .05); add(a, tube([[0, 0, 0], [s * .34, -.2, .16], [s * .46, -.5, .42]], [.15, .1], 14), navy); add(a, ['ring', .11, .035], 'gold', [s * .45, -.46, .4], { r: [.9, 0, 0] }); hand(a, s * .47, -.5, .52, 1, skin, [-.7, 0, s * -.3]); return a; });
        return { g, eyes, arms, parts: { hat: stalks[1], face: head }, anim(t) { stalks.forEach((s, i) => { s.rotation.z = sin(t * 1.6 + i * 2) * .16; s.rotation.x = cos(t * 1.3 + i) * .1; }); head.rotation.y = sin(t * .5) * .2; head.rotation.z = sin(t * .8) * .05; } };
      },
    },
    {
      name: 'Duchess Plume', blurb: 'Flamingo with a monocle and pearls', color: '#ff6fb1',
      acc: { hat: { y: 3.17, z: .27, w: .78, tilt: -.15 }, face: { y: 2.95, z: .63, s: .42 }, neck: { y: 1.72, z: .24, r: .28, dip: .35, pend: 1.7, lean: 0.95 }, back: { y: 1.1, z: -.62, s: .95 }, bust: [2.8, 1.5] },
      build() {
        const g = new T.Group(), pink = mat('#ff6fb1', { roughness: .6 }), hot = mat('#ff3f94', { roughness: .6 }), pale = mat('#ffb0d5', { roughness: .65 });
        [-1, 1].forEach(s => { add(g, ['cyl', .045, .045, .5, 10], '#ff9a6a', [s * .22, .1, .05]); [-.35, 0, .35].forEach(a => add(g, ['cap', .035, .2], '#ff9a6a', [s * .22 + sin(a) * .13, -.13, .16 * cos(a) + .06], { r: [PI / 2, 0, -a] })); });
        add(g, ['ball', .74, 34], pink, [0, .95, 0], { s: [1, 1.06, 1] });
        // layered feathers down the chest and back
        const fe = new T.SphereGeometry(.17, 12, 8), rows = []; for (let r = 0; r < 6; r++) { const y = 1.42 - r * .19, n = 12 + (r % 2), R = Math.sqrt(Math.max(.05, .62 - Math.pow(y - .95, 2) * 1)); for (let i = 0; i < n; i++) { const a = (i + (r % 2) * .5) / n * TAU; rows.push([cos(a) * R * .97, y, sin(a) * R * .97, [.95, 1.35, .42], .22, PI / 2 - a, 0, ['#ff6fb1', '#ff85bf', '#ff5aa6'][(i + r) % 3]]); } }
        g.add(K.many(null, fe, mat('#ffffff', { roughness: .65 }), rows.map(q => { q[4] = -.25; return q; })));
        const wings = [-1, 1].map(s => { const w = dyn(g, s * .66, 1.2, -.02); for (let i = 0; i < 5; i++) add(w, ['ball', .2, 14], i % 2 ? hot : pale, [s * (.06 + i * .02), -.1 - i * .15, -.05 - i * .1], { s: [.4, 1.5 - i * .1, .9], r: [.35 + i * .1, 0, s * .22] }); return w; });
        for (let i = 0; i < 7; i++) { const a = (i - 3) * .28; add(g, ['ball', .16, 12], i % 2 ? hot : pale, [sin(a) * .5, 1.05 + cos(a) * .42, -.78], { s: [.55, 2.4, .3], r: [-.55, 0, -a] }); }
        add(g, tube([[0, 1.45, .16], [0, 1.85, .42], [0, 2.2, .3], [0, 2.5, .08], [0, 2.78, .18], [0, 2.9, .28]], [.22, .13], 30, 14), pink);
        const head = dyn(g, 0, 2.88, .3); add(head, ['ball', .34, 28], pink, [0, 0, 0], { s: [1, .98, 1.06] }); [-1, 1].forEach(s => add(head, ['ball', .1, 12], '#ff9ac8', [s * .24, -.1, .18]));
        add(head, tube([[0, -.04, .26], [0, -.05, .46], [0, -.16, .62], [0, -.32, .66]], [.15, .07], 16, 14), '#fff1dc'); add(head, tube([[0, -.24, .645], [0, -.33, .665], [0, -.44, .62]], [.092, .015], 10, 12), 'black'); add(head, tube([[0, -.11, .26], [0, -.14, .42], [0, -.24, .52]], [.1, .04], 10, 10), '#f7b7a0');
        const eyes = [-1, 1].map(s => eye(head, .115, s * .19, .08, .25, { iris: '#7a4a12', lid: hot, open: -.25, lash: 1 }));
        const mono = dyn(head, .19, .08, .3, { acc: 'face' }); add(mono, ['ring', .15, .02, 32, 8], 'gold', [0, 0, .06]); add(mono, ['disc', .145, 28], mat('#e8fbff', { opacity: .25, roughness: .02 }), [0, 0, .06], { sh: 0 }); add(mono, tube([[.14, 0, .06], [.2, -.3, .02], [.1, -.62, -.02]], .007, 14, 5), 'gold');
        const pearls = dyn(g, 0, 0, 0, { acc: 'neck' }); for (let k = 0; k < 2; k++) for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; add(pearls, ['ball', .05 + k * .008, 12], mat('#fffaf0', { gloss: 1, roughness: .15, envMapIntensity: 1.3 }), [cos(a) * (.26 + k * .08), 1.66 - k * .11 - sin(a) * .06, sin(a) * (.26 + k * .08) + .24]); }
        const crest = dyn(head, 0, .28, -.04); [-.45, -.18, .1, .36].forEach((r, i) => { add(crest, tube([[0, 0, 0], [r * .25, .22, -.04], [r * .75, .42, -.02]], [.022, .012], 10, 6), 'gold'); add(crest, ['ball', .06, 14], ['#ffd23f', '#3fe0ff', '#ffd23f', '#3fe0ff'][i], [r * .75, .44, -.02]); });
        return { g, eyes, arms: wings, parts: { hat: head, face: head }, anim(t) { head.position.y = 2.88 + sin(t * 2.2) * .04; head.rotation.y = sin(t * .8) * .35; head.rotation.z = sin(t * 1.1) * .1; crest.rotation.z = sin(t * 3) * .12; wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (.04 + sin(t * 1.8) * .04); }); } };
      },
    },
    {
      name: 'Octavius Inkwell', blurb: 'Octopus mogul with a gold chain', color: '#9b5cff',
      acc: { hat: { y: 3.06, z: 0, w: 1.45, tilt: -.08 }, face: { y: 1.9, z: 1.02, s: .74 }, neck: { y: 1.18, z: .06, r: .74, dip: .2 }, back: { y: 1.5, z: -.85, s: 1.1 }, bust: [2.25, 2.6] },
      build() {
        const g = new T.Group(), skin = mat('#9b5cff', { roughness: .3, gloss: 1, emissive: '#2a0d5a', emissiveIntensity: .45 }), deep = mat('#7a3fe0', { roughness: .35 }), sucker = mat('#ffc4f0', { roughness: .4 });
        const head = dyn(g, 0, 1.95, 0);
        painted(head, [[.62, -.95], [.78, -.62], [.88, -.1], [1.0, .42], [.86, .88], [.5, 1.12], [0, 1.2]], 'octskin', 512, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#b06bff'); gr.addColorStop(1, '#8b46f2'); c.fillStyle = gr; c.fillRect(0, 0, w, h); spots(46, 8, ['#d9b4ff', '#c58bff', '#ff9bf0'], .75)(c, w, h * .52); }, { roughness: .26, gloss: 1, emissive: '#2a0d5a', emissiveIntensity: .45 });
        const brow = [-1, 1].map(s => { const b = dyn(head, s * .37, .28, .84); add(b, ['cap', .07, .32], deep, [0, 0, 0], { r: [0, 0, PI / 2 + s * .2] }); return b; });
        const eyes = [-1, 1].map(s => eye(head, .27, s * .37, -.06, .74, { iris: '#ffb300', pupil: 'bar', lid: deep, open: -.12, size: 1.1 }));
        K.decal(head, 'octmouth', .9, .7, .34, 0, -.55, mouth('smirk', { line: '#3a1470' }), { pos: [0, .1, 0] });
        const ch = dyn(g, 0, 1.2, .06, { acc: 'neck' }), link = new T.TorusGeometry(.085, .032, 8, 14); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; add(ch, link.clone(), 'gold', [cos(a) * .76, -sin(a) * .16, sin(a) * .74], { r: [i % 2 ? PI / 2 : 0, -a + PI / 2, 0], s: [1.35, 1, 1] }); }
        add(ch, ['cyl', .24, .24, .07, 36], 'gold', [0, -.4, .82], { r: [PI / 2 - .2, 0, 0] }); add(ch, ['ex', 'house', .04, .015], mat('#8a5a10', { metalness: .8, roughness: .3 }), [0, -.4, .88], { s: .26, r: [-.2, 0, 0] });
        // eight tentacles, each one chain of joints that curls
        const N = 26, arms = [], O = new T.Object3D(), sph = new T.SphereGeometry(1, 14, 10);
        for (let i = 0; i < 8; i++) { const a = PI / 2 + (i - 3.5) * .72, im = new T.InstancedMesh(sph.clone(), skin, N), su = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), sucker, N / 2 - 1); im.castShadow = true; im.frustumCulled = su.frustumCulled = false; g.add(im, su); arms.push({ im, su, a, ph: i * 1.3 }); }
        const ringG = [0, 1, 2].map(i => { const r = dyn(g); add(r, ['ring', .165, .035, 20], i === 1 ? 'chrome' : 'gold'); return r; });
        const step = t => arms.forEach((A, i) => {
          let x = cos(A.a) * .45, y = 1.05, z = sin(A.a) * .45, pitch = -.5, yaw = A.a;
          for (let k = 0; k < N; k++) {
            const u = k / (N - 1), r = .23 * (1 - u * .78); O.position.set(x, y, z); O.scale.setScalar(r); O.rotation.set(0, 0, 0); O.updateMatrix(); A.im.setMatrixAt(k, O.matrix);
            if (k > 1 && k % 2) { O.position.set(x + cos(yaw) * r * .72 * sin(-pitch + .5), y - r * .45 + r * .9 * u, z + sin(yaw) * r * .72); O.scale.setScalar(r * .42); O.updateMatrix(); A.su.setMatrixAt((k - 3) / 2, O.matrix); }
            if (k === 10 && i > 1 && i < 5) { const q = ringG[i - 2]; q.position.set(x, y, z); q.rotation.set(PI / 2 + pitch * .5, 0, 0); }
            pitch += (k < 10 ? -.06 : .17) + sin(t * 1.7 + A.ph + k * .25) * .045; yaw += sin(t * 1.1 + A.ph + k * .2) * .035; const d = r * .5; x += cos(yaw) * cos(pitch) * d; z += sin(yaw) * cos(pitch) * d; y += sin(pitch) * d; if (y < r * .6) y = r * .6;
          }
          A.im.instanceMatrix.needsUpdate = A.su.instanceMatrix.needsUpdate = true;
        });
        step(0);
        return { g, eyes, parts: { hat: head, face: head }, anim(t) { step(t); head.rotation.z = sin(t * .7) * .06; head.rotation.y = sin(t * .45) * .14; const s = 1 + sin(t * 1.5) * .015; head.scale.set(s, 2 - s, s); brow.forEach((b, i) => { b.position.y = .28 + sin(t * .9 + i * 2) * .03; }); } };
      },
    },
    {
      name: 'Unit-9', blurb: 'Retro robot with a TV face', color: '#5ad1e6',
      acc: { hat: { y: 2.79, z: 0, w: 1.25, tilt: -.05 }, face: { y: 2.34, z: .54, s: .42 }, neck: { y: 1.6, z: .02, r: .6, dip: .12 }, back: { y: 1.15, z: -.48, s: 1 }, bust: [2.35, 2.0] },
      build() {
        const g = new T.Group(), body = mat('#5ad1e6', { metalness: .35, roughness: .3, gloss: 1 }), dark = mat('#263040', { metalness: .6, roughness: .4 }), cream = mat('#ffe7b8', { roughness: .35, gloss: 1 }), org = mat('#ff8a3c', { roughness: .35, gloss: 1 });
        add(g, ['box', 1.3, 1.15, .86, .2], body, [0, .95, 0]); add(g, ['box', 1.02, .3, .7, .1], dark, [0, .28, 0]);
        [-1, 1].forEach(s => { add(g, ['box', .34, .34, 1.1, .16], dark, [s * .46, .12, 0]); for (let i = 0; i < 4; i++) add(g, ['cyl', .1, .1, .36, 14], 'steel', [s * .46, .12, -.36 + i * .24], { r: [0, 0, PI / 2] }); });
        add(g, ['box', .92, .6, .08, .05], cream, [0, 1.04, .43]); add(g, ['box', .84, .52, .06, .04], dark, [0, 1.04, .455]);
        const lights = ['#ff3b3b', '#ffd23f', '#3bff7a'].map((c, i) => add(g, ['ball', .065, 14], new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1 }), [-.28 + i * .17, 1.19, .49], { dyn: 1 }));
        const gauge = dyn(g, .27, .98, .49); add(g, ['cyl', .15, .15, .03, 28], cream, [.27, .98, .49], { r: [PI / 2, 0, 0] }); add(gauge, ['sharp', .015, .12, .01], '#d83a3f', [0, .05, .025]);
        for (let i = 0; i < 4; i++) add(g, ['box', .3, .025, .02, .01], 'steel', [-.2, 1.02 - i * .06, .49]);
        [[-.55, 1.42], [.55, 1.42], [-.55, .5], [.55, .5]].forEach(p => add(g, ['ball', .045, 10], 'chrome', [p[0], p[1], .4]));
        add(g, ['cyl', .2, .26, .1, 20], 'chrome', [0, 1.55, 0]); [0, 1, 2].forEach(i => add(g, ['ring', .17, .035, 20], dark, [0, 1.6 + i * .055, 0], { r: [PI / 2, 0, 0] }));
        const arms = [-1, 1].map(s => { const a = dyn(g, s * .74, 1.32, 0); add(a, ['ball', .21, 20], org); for (let i = 0; i < 6; i++) add(a, ['ring', .1, .035, 16, 8], 'steel', [s * (.05 + i * .035), -.2 - i * .085, .02 + i * .045], { r: [PI / 2 + .4, 0, 0] }); add(a, ['cyl', .13, .16, .2, 18], org, [s * .26, -.72, .32], { r: [.5, 0, 0] }); [-1, 1].forEach(q => add(a, tube([[s * .26, -.8, .36], [s * .26 + q * .15, -.86, .48], [s * .26 + q * .08, -.92, .66]], [.055, .03], 10, 8), 'chrome')); return a; });
        const head = dyn(g, 0, 2.27, 0);
        add(head, ['box', 1.32, 1.02, .92, .2], cream); add(head, ['box', 1.1, .84, .12, .16], dark, [0, 0, .42]);
        const cv = K.canvas(256, 192), cx = cv.getContext('2d'), tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace;
        const face = (m, blink) => {
          cx.fillStyle = '#04222a'; cx.fillRect(0, 0, 256, 192); cx.shadowColor = '#38f0ff'; cx.shadowBlur = 16; cx.fillStyle = cx.strokeStyle = '#7af4ff'; cx.lineWidth = 11; cx.lineCap = 'round';
          [78, 178].forEach((x, i) => { cx.beginPath(); if (blink) { cx.moveTo(x - 20, 74); cx.lineTo(x + 20, 74); cx.stroke(); } else if (m === 'cheer') { cx.arc(x, 82, 22, PI * 1.1, PI * 1.9); cx.stroke(); } else if (m === 'sad') { cx.roundRect(x - 13, 58, 26, 34, 10); cx.fill(); cx.beginPath(); cx.moveTo(x - 24, i ? 38 : 50); cx.lineTo(x + 24, i ? 50 : 38); cx.stroke(); } else { cx.roundRect(x - 15, 48, 30, 48, 13); cx.fill(); } });
          cx.beginPath(); if (m === 'sad') cx.arc(128, 160, 28, PI * 1.15, PI * 1.85); else cx.arc(128, 112, 36, PI * .15, PI * .85); cx.stroke();
          cx.shadowBlur = 0; cx.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < 192; y += 5) cx.fillRect(0, y, 256, 2); const gr = cx.createLinearGradient(0, 0, 120, 192); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(.4, 'rgba(255,255,255,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 256, 192); tx.needsUpdate = true;
        };
        let cur = ''; const setFace = (m, b) => { const k = m + b; if (k !== cur) { cur = k; face(m, b); } }; setFace('', false);
        const scr = add(head, K.rbox(1.0, .74, .1, .14, 3), new T.MeshBasicMaterial({ map: tx }), [0, 0, .445], { dyn: 1 }); scr.castShadow = false;
        [-1, 1].forEach(s => { add(head, ['cyl', .2, .2, .12, 24], org, [s * .7, 0, 0], { r: [0, 0, PI / 2] }); add(head, ['cyl', .1, .1, .1, 18], 'chrome', [s * .78, 0, 0], { r: [0, 0, PI / 2] }); });
        const ant = dyn(head, 0, .5, 0); ant.userData.hatHide = 1; add(ant, ['cyl', .09, .13, .08, 18], 'steel', [0, .03, 0]); add(ant, tube([[0, 0, 0], [.03, .1, 0], [-.03, .2, 0], [.03, .3, 0], [0, .42, 0]], .02, 16, 6), 'steel');
        const bulb = add(ant, ['ball', .1, 18], new T.MeshStandardMaterial({ color: '#ff3b3b', emissive: '#ff3b3b', emissiveIntensity: 1.5 }), [0, .5, 0], { dyn: 1 });
        return { g, eyes: [], arms, parts: { hat: head, face: head }, anim(t, mood) {
          head.rotation.z = sin(t * .9) * .07; head.rotation.y = sin(t * .6) * .25; bulb.material.emissiveIntensity = (t * 2 % 1) < .5 ? 2.2 : .25; ant.rotation.z = sin(t * 5) * .05; gauge.rotation.z = sin(t * 1.4) * 1.1;
          lights.forEach((l, i) => { l.material.emissiveIntensity = sin(t * 4 + i * 2) > 0 ? 1.8 : .2; }); setFace(mood || '', (t % 3.5) < .12);
        } };
      },
    },
    {
      name: 'Captain Whiskers', blurb: 'Space cat in a fishbowl helmet', color: '#ff9a3c',
      acc: { hat: { y: 3.17, z: 0, w: 1.15, tilt: -.1 }, face: { y: 2.4, z: .55, s: .4 }, neck: { y: 1.64, z: 0, r: .66, dip: .15, lean: 0.2 }, back: { y: 1.15, z: -.72, s: 1 }, bust: [2.4, 2.1] },
      build() {
        const g = new T.Group(), suit = mat('#f7f4ee', { roughness: .55 }), fur = mat('#ff9a3c', { roughness: .8, envMapIntensity: .35 }), cream = mat('#fff0dc', { roughness: .8, envMapIntensity: .35 }), org = mat('#ff6a2b', { roughness: .4, gloss: 1 }), grey = mat('#9aa6b8', { metalness: .4, roughness: .4 });
        add(g, ['lathe', [[.5, 0], [.68, .08], [.72, .5], [.68, 1.0], [.54, 1.4], [.44, 1.6]], 40], suit); [.3, .52].forEach(y => add(g, ['ring', .715, .03, 40], '#d8d3c8', [0, y, 0], { r: [PI / 2, 0, 0] })); add(g, ['ring', .7, .06, 40], org, [0, .72, 0], { r: [PI / 2, 0, 0] });
        const cl = dyn(g, 0, 0, 0, { acc: 'neck' }); add(cl, ['ring', .56, .085, 40], 'gold', [0, 1.66, 0], { r: [PI / 2, 0, 0] });
        add(g, ['cyl', .55, .55, .08, 36], grey, [0, 1.58, 0]);
        add(g, ['box', .52, .34, .16, .06], grey, [0, 1.08, .64], { r: [-.12, 0, 0] }); ['#ff3b3b', '#37d67a', '#2fb4ff'].forEach((c, i) => add(g, ['cyl', .045, .045, .05, 14], mat(c, { glow: .7 }), [-.15 + i * .15, 1.13, .735], { r: [PI / 2 - .12, 0, 0] })); add(g, ['box', .34, .05, .03, .015], 'black', [0, 1.0, .74]);
        K.decal(g, 'patch', .7, .42, .4, -.75, .12, (c, w, h) => { c.fillStyle = '#1b3f8f'; c.beginPath(); c.arc(w / 2, h / 2, w * .44, 0, 7); c.fill(); c.lineWidth = 12; c.strokeStyle = '#ffc94d'; c.stroke(); K.icon(c, 'fish', w / 2, h / 2, w * .6, '#fff'); }, { pos: [0, 1.0, 0] });
        const pack = dyn(g, 0, 0, 0, { acc: 'back' }); [-1, 1].forEach(s => { add(pack, ['cap', .21, .6], suit, [s * .24, 1.12, -.72]); add(pack, ['cyl', .12, .19, .2, 18], 'steel', [s * .24, .68, -.72]); add(pack, ['ring', .215, .03, 24], org, [s * .24, 1.2, -.72], { r: [PI / 2, 0, 0] }); });
        const flames = [-1, 1].map(s => { const f = dyn(pack, s * .24, .56, -.72); add(f, ['cone', .13, .55, 14], flat('#ff7a1a', { add: 1, opacity: .8 }), [0, -.24, 0], { r: [PI, 0, 0], sh: 0 }); add(f, ['cone', .07, .34, 12], flat('#fff2a8', { add: 1 }), [0, -.15, 0], { r: [PI, 0, 0], sh: 0 }); return f; });
        const arms = [-1, 1].map(s => { const a = dyn(g, s * .58, 1.32, .05); add(a, tube([[0, 0, 0], [s * .26, -.24, .1], [s * .28, -.52, .36]], [.2, .15], 14, 14), suit); add(a, ['ring', .15, .045, 24], org, [s * .28, -.5, .34], { r: [.9, 0, 0] }); hand(a, s * .28, -.58, .46, 1.05, org, [-.7, 0, s * -.2]); return a; });
        const tail = dyn(g, 0, .3, -.6); add(tail, tube([[0, 0, 0], [.35, .05, -.35], [.62, .45, -.35], [.5, .85, -.3]], [.11, .08], 24, 12), mat('#ffffff', { map: K.tex('tail', 256, 8, K.stripes(['#ff9a3c', '#ff9a3c', '#d86a17'], 15, 1)), roughness: .85 }));
        const head = dyn(g, 0, 2.32, 0);
        add(head, ['ball', .54, 36], fur, [0, 0, 0], { s: [1.08, .94, .96] });
        K.decal(head, 'catstripe', .54, 2.7, 1.2, 0, .62, (c, w, h) => { c.strokeStyle = '#c95d12'; c.lineCap = 'round'; c.lineWidth = 13; [-1, 0, 1].forEach(i => { c.beginPath(); c.moveTo(w * (.5 + i * .05), h * .2); c.lineTo(w * (.5 + i * .035), h * .55); c.stroke(); }); [-1, 1].forEach(s => [.62, .78, .94].forEach((y, i) => { c.beginPath(); c.moveTo(w * (.5 + s * .46), h * (y - .06)); c.lineTo(w * (.5 + s * (.36 + i * .015)), h * y); c.stroke(); })); }, { s: [1.08, .94, .96] });
        [-1, 1].forEach(s => { add(head, ['ball', .17, 20], cream, [s * .11, -.16, .43], { s: [1, .82, .8] }); add(head, ['cone', .2, .4, 24], fur, [s * .34, .47, 0], { r: [0, 0, -s * .38], s: [1, 1, .55] }); add(head, ['cone', .12, .28, 20], '#ffb3c6', [s * .335, .45, .06], { r: [0, 0, -s * .38], s: [1, 1, .4] }); [-.05, .02, .09].forEach((d, i) => add(head, tube([[s * .2, -.16 + d, .5], [s * .42, -.13 + d * 1.6, .5], [s * .62, -.17 + d * 2.4, .42]], [.008, .003], 8, 5), '#ffffff', null, { sh: 0 })); });
        add(head, ['ball', .1, 14], cream, [0, -.27, .42]); add(head, ['ball', .062, 16], '#ff5f8f', [0, -.05, .565], { s: [1.25, .8, .7] }); add(head, tube([[-.12, -.2, .56], [-.05, -.235, .575], [0, -.14, .58], [.05, -.235, .575], [.12, -.2, .56]], .012, 20, 6), '#7a2f14', null, { sh: 0 });
        const eyes = [-1, 1].map(s => eye(head, .155, s * .215, .1, .4, { iris: '#3ddc67', pupil: 'slit', lid: fur, open: -.45, size: 1.25 }));
        const bowl = add(g, ['ball', .84, 40], mat('#d9f2ff', { opacity: .16, roughness: .03, gloss: 1, envMapIntensity: 1.6, depthWrite: false }), [0, 2.38, 0], { sh: 0, dyn: 1, ord: 3 });
        const glint = add(g, ['arc', .7, .035, .9], flat('#ffffff', { opacity: .65 }), [-.02, 2.42, .42], { r: [-.3, -.35, 1.9], sh: 0, ord: 4, dyn: 1 }); glint.scale.z = .3;
        return { g, eyes, arms, parts: { face: head }, bowl, anim(t) { head.rotation.y = sin(t * .7) * .3; head.rotation.z = sin(t * 1.3) * .08; tail.rotation.z = sin(t * 1.6) * .18; tail.rotation.y = cos(t * 1.2) * .2; flames.forEach((f, i) => { f.scale.y = .8 + sin(t * 23 + i) * .2 + sin(t * 37) * .1; }); } };
      },
    },
    {
      name: 'Rex Rentasaurus', blurb: 'Tiny arms, enormous rent', color: '#1fc7a4',
      acc: { hat: { y: 3.22, z: .1, w: 1.0, tilt: -.12 }, face: { y: 2.86, z: .62, s: .56 }, neck: { y: 1.72, z: .04, r: .52, dip: .3, lean: 0.62 }, back: { y: 1.2, z: -.72, s: 1 }, bust: [2.6, 2.3] },
      build() {
        const g = new T.Group(), skin = mat('#1fc7a4', { roughness: .5 }), dk = mat('#12957a', { roughness: .5 }), belly = mat('#ffe9b0', { roughness: .55 }), claw = mat('#fff6e0', { roughness: .3 });
        add(g, ['lathe', [[.3, 0], [.72, .12], [.82, .55], [.7, 1.05], [.5, 1.5], [.42, 1.9]], 40], skin); K.decal(g, 'rexbelly', .8, 1.5, 1.9, 0, 0, (c, w, h) => { c.fillStyle = '#ffe9b0'; c.beginPath(); c.ellipse(w / 2, h / 2, w * .42, h * .49, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(190,140,60,.45)'; c.lineWidth = 5; for (let i = 1; i < 9; i++) { c.beginPath(); c.moveTo(w * .14, h * i / 9); c.quadraticCurveTo(w / 2, h * (i / 9 + .04), w * .86, h * i / 9); c.stroke(); } }, { pos: [0, .78, 0], s: [1.03, 1, 1.05] });
        [-1, 1].forEach(s => { add(g, ['ball', .36, 22], skin, [s * .58, .3, .08], { s: [.8, 1.1, 1.1] }); add(g, ['ball', .26, 18], skin, [s * .62, .04, .34], { s: [.9, .5, 1.3] }); [-.12, 0, .12].forEach(d => add(g, ['cone', .06, .16, 10], claw, [s * .62 + d, .02, .68], { r: [PI / 2, 0, 0] })); });
        const tail = dyn(g, 0, .45, -.6); add(tail, tube([[0, 0, .1], [.12, -.12, -.5], [.5, -.18, -.95], [1.0, .05, -1.1]], [.42, .04], 24, 16), skin);
        for (let i = 0; i < 6; i++) add(g, ['cone', .15, .34, 4], '#ff7a3c', [0, .7 + i * .24, -.8 + i * .075], { r: [-1.2 + i * .12, 0, 0], s: [.35, 1, 1] });
        const arms = [-1, 1].map(s => { const a = dyn(g, s * .5, 1.38, .34); add(a, tube([[0, 0, 0], [s * .12, -.1, .18], [s * .06, -.06, .34]], [.12, .075], 12, 10), skin); [-.045, .045].forEach(d => add(a, ['cone', .035, .12, 8], claw, [s * .06 + d, -.05, .42], { r: [PI / 2 + .3, 0, 0] })); return a; });
        const cs = dyn(arms[1], .07, -.32, .42); add(cs, ['box', .46, .32, .12, .04], '#8a4a22'); add(cs, ['arc', .08, .02, PI], 'gold', [0, .16, 0]); add(cs, ['box', .47, .03, .13, .01], '#5d2f12', [0, .03, 0]); [-.12, .12].forEach(x => add(cs, ['box', .05, .06, .14, .01], 'gold', [x, .03, 0]));
        const tie = dyn(g, 0, 0, 0, { acc: 'neck' }); add(tie, ['ring', .47, .065, 36], '#ffffff', [0, 1.74, .02], { r: [PI / 2 + .1, 0, 0] }); [-1, 1].forEach(s => add(tie, ['ex', K.shape([[0, 0], [s * .24, .05], [s * .2, -.14], [0, 0]]), .03, .01], '#ffffff', [0, 1.74, .53], { r: [-.2, 0, 0] })); add(tie, ['box', .13, .11, .08, .03], '#d8293f', [0, 1.68, .58]); add(tie, ['ex', K.shape([[-.05, 0], [.05, 0], [.13, -.52], [0, -.66], [-.13, -.52], [-.05, 0]]), .03, .01], '#d8293f', [0, 1.64, .6], { r: [-.34, 0, 0] });
        const head = dyn(g, 0, 2.55, 0);
        add(head, ['ball', .56, 32], skin, [0, .12, -.08], { s: [1.02, .96, 1] }); add(head, ['box', .86, .46, .9, .21], skin, [0, .02, .48]); add(head, ['ball', .3, 22], skin, [0, -.5, -.1], { s: [1.4, 1.4, 1.2] });
        [-1, 1].forEach(s => { add(head, ['ball', .17, 18], skin, [s * .26, .42, .3]); add(head, ['ball', .055, 12], 'black', [s * .2, .16, .9], { s: [1, .7, .6] }); add(head, ['ball', .09, 14], skin, [s * .2, .2, .84]); add(head, ['ball', .06, 12], '#ff9f86', [s * .42, .02, .5], { s: [.4, 1, 1.3] }); });
        const jaw = dyn(head, 0, -.16, .02); add(jaw, ['box', .78, .22, .92, .1], dk, [0, -.1, .44]); add(jaw, ['box', .6, .06, .78, .03], '#c22b4a', [0, .01, .44]); add(jaw, ['box', .34, .07, .6, .035], '#ff8fa3', [0, .03, .46]);
        for (let i = 0; i < 7; i++) { const x = -.33 + i * .11; add(head, ['cone', .05, .15, 8], claw, [x, -.25, .87 - Math.abs(x) * .12], { r: [PI, 0, 0] }); if (i < 6) add(jaw, ['cone', .04, .11, 8], claw, [x + .055, .04, .84 - Math.abs(x + .05) * .12]); } [-1, 1].forEach(s => [0, 1, 2, 3].forEach(i => add(head, ['cone', .045, .13, 8], claw, [s * .38, -.24, .7 - i * .15], { r: [PI, 0, 0] })));
        K.decal(head, 'rexsp', .56, 2.2, .9, 0, 1.0, spots(14, 3, '#0f8a70', .7), { pos: [0, .12, -.08], s: [1.02, .96, 1] });
        const eyes = [-1, 1].map(s => eye(head, .175, s * .26, .44, .36, { iris: '#ffc400', pupil: 'slit', lid: dk, open: -.55 }));
        for (let i = 0; i < 3; i++) add(head, ['cone', .13, .28, 4], '#ff7a3c', [0, .62 - i * .17, -.28 - i * .16], { r: [-.6 - i * .3, 0, 0], s: [.35, 1, 1] });
        return { g, eyes, arms, parts: { hat: head, face: head }, anim(t, mood) { head.rotation.y = sin(t * .6) * .28; head.rotation.x = sin(t * 1.1) * .05; tail.rotation.y = sin(t * 1.3) * .25; jaw.rotation.x = mood === 'cheer' ? .42 + sin(t * 18) * .08 : .1 + Math.max(0, sin(t * .8)) * .14; arms.forEach((a, i) => { a.rotation.x = sin(t * 3 + i * 2) * .14; }); } };
      },
    },
    {
      name: 'Larry Loanshark', blurb: 'Great rates. Read the teeth', color: '#6f8fb5',
      acc: { hat: { y: 3.36, z: .06, w: 1.0, tilt: -.06 }, face: { y: 2.58, z: .7, s: .66 }, neck: { y: 1.5, z: .02, r: 0.76, dip: .2, lean: 0.4 }, back: { y: 1.1, z: -.6, s: 1 }, bust: [2.55, 2.3] },
      build() {
        const g = new T.Group(), skin = mat('#6f8fb5', { roughness: .32, gloss: 1 }), dk = mat('#4d6a90', { roughness: .4 }), cloth = mat('#ffffff', { map: pin('#2b2b38', '#77799a', 46), roughness: .75 });
        painted(g, [[.5, 0], [.74, .06], [.84, .5], [.84, .95], [.74, 1.3], [.5, 1.52]], 'suitl', 1024, 256, suit({ base: '#2b2b38', line: '#77799a', n: 50, shirt: '#ffe9f0', lapel: '#17171f', tie: '#ffb300', hanky: '#ffb300' }), { roughness: .75 });
        [-1, 1].forEach(s => add(g, ['ball', .3, 20], cloth, [s * .66, 1.24, 0], { s: [1.1, .75, 1] }));
        const head = dyn(g, 0, 2.25, 0);
        painted(head, [[.62, -.85], [.7, -.5], [.74, 0], [.66, .48], [.46, .86], [.2, 1.1], [0, 1.16]], 'larryskin', 512, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5b7ba6'); gr.addColorStop(1, '#7f9fc6'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#eef5fb'; c.beginPath(); c.moveTo(w * .2, h); c.bezierCurveTo(w * .24, h * .5, w * .36, h * .42, w * .5, h * .46); c.bezierCurveTo(w * .64, h * .42, w * .76, h * .5, w * .8, h); c.fill(); c.globalAlpha = .25; spots(24, 9, '#3f5d86', .25)(c, w, h * .4); c.globalAlpha = 1; }, { roughness: .32, gloss: 1 }, null, [1.05, 1, 1.02]);
        K.decal(head, 'larrymouth', .757, 1.45, .62, 0, -.3, mouth('shark', { gold: 1, line: '#33475f' }), { s: [1.05, 1.18, 1.05] });
        add(head, ['ex', K.shape([[-.3, 0], [.34, 0], [.22, .2, -.28, .78], [-.18, .4, -.3, 0]]), .07, .04], skin, [0, .74, -.42], { r: [0, -PI / 2, 0], s: [1.05, 1.1, 1.1] });
        [-1, 1].forEach(s => { [0, 1, 2].forEach(i => add(head, tube([[s * (.7 - i * .03), -.24 - i * .03, -.02 - i * .13], [s * (.745 - i * .03), -.38, -.06 - i * .13], [s * (.7 - i * .02), -.54, -.03 - i * .13]], .018, 10, 6), '#33475f', null, { sh: 0 })); add(head, ['ball', .035, 10], '#33475f', [s * .13, .5, .62], { s: [1, .7, .5] }); add(head, ['cap', .055, .26], dk, [s * .32, .55, .52], { r: [0, 0, PI / 2 + s * .42] }); });
        const eyes = [-1, 1].map(s => eye(head, .18, s * .33, .33, .54, { iris: '#1fb6ff', lid: skin, open: -.32 }));
        const arms = [-1, 1].map(s => { const a = dyn(g, s * .78, 1.18, .04); add(a, tube([[0, 0, 0], [s * .22, -.26, .12], [s * .12, -.5, .42]], [.2, .15], 14, 14), cloth); add(a, ['ring', .14, .05, 22], '#ffffff', [s * .13, -.47, .39], { r: [.9, 0, 0] }); add(a, ['ex', K.shape([[-.13, 0], [.13, 0], [.2, .3, s * .12, .42], [-.18, .3, -.13, 0]]), .05, .03], skin, [s * .12, -.52, .46], { r: [1.0, 0, 0] }); return a; });
        const cash = dyn(arms[0], -.12, -.38, .82); for (let i = 0; i < 5; i++) add(cash, ['sharp', .2, .36, .01], mat('#ffffff', { map: K.tex('bill', 64, 128, (c, w, h) => { c.fillStyle = '#9bd08f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2f6b33'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10); K.icon(c, 'coin', w / 2, h / 2, 40, '#2f6b33', '#d7ecc9'); }) }), [(i - 2) * .06, .1, i * .012], { r: [-.3, 0, -(i - 2) * .2] });
        const ring = add(arms[0], ['ring', .05, .02, 14], 'gold', [-.1, -.55, .72], { r: [1, 0, 0] }); void ring;
        return { g, eyes, arms, parts: { hat: head, face: head }, anim(t) { head.rotation.y = sin(t * .55) * .25; head.rotation.z = sin(t * .9) * .05; cash.rotation.z = sin(t * 5) * .1; arms[1].rotation.x = sin(t * 1.4) * .08; } };
      },
    },
    {
      name: 'Panda Monium', blurb: 'Chill until the rent is late', color: '#ff7a2e',
      acc: { hat: { y: 2.97, z: 0, w: 1.16, tilt: -.06 }, face: { y: 2.4, z: .8, s: .6 }, neck: { y: 1.6, z: .06, r: .8, dip: .16 }, back: { y: 1.1, z: -.74, s: 1 }, bust: [2.45, 2.4] },
      build() {
        const g = new T.Group(), white = mat('#fbf7ef', { roughness: .82, envMapIntensity: .35 }), ink = mat('#26232c', { roughness: .8, envMapIntensity: .4 }), pad = mat('#ff9fb4', { roughness: .7 }), vest = mat('#ff7a2e', { roughness: .38, envMapIntensity: .9 }), trim = mat('#1f8f86', { roughness: .5 });
        add(g, ['lathe', [[.4, 0], [.74, .1], [.86, .5], [.8, 1.0], [.62, 1.38], [.4, 1.6]], 44], white);
        // a puffer vest, open at the front: fat quilted rolls with a zip edge
        [[.42, .88], [.68, .9], [.94, .85], [1.19, .75], [1.41, .62]].forEach(([y, r]) => { const a = 1.25, roll = new T.TorusGeometry(r - .06, .15, 14, 44, TAU - a); add(g, roll, vest, [0, y, 0], { r: [PI / 2, 0, PI / 2 + a / 2] }); [-1, 1].forEach(s => add(g, ['ball', .15, 16], vest, [s * sin(a / 2) * (r - .06), y, cos(a / 2) * (r - .06)])); });
        add(g, new T.TorusGeometry(.5, .11, 14, 40, TAU - 1.3), trim, [0, 1.6, 0], { r: [PI / 2, 0, PI / 2 + .65] }); [-1, 1].forEach(s => { add(g, ['ball', .11, 14], trim, [s * sin(.65) * .5, 1.6, cos(.65) * .5]); add(g, ['ball', .25, 20], ink, [s * .72, 1.34, .05]); });
        // round feet, soles to the front
        [-1, 1].forEach(s => { add(g, ['ball', .33, 24], ink, [s * .5, .27, .62], { s: [1, 1, .72], r: [-.15, s * .25, 0] }); add(g, ['ball', .15, 18], pad, [s * .55, .22, .84], { s: [1.15, .9, .3], r: [-.15, s * .25, 0] }); [-1, 0, 1].forEach(i => add(g, ['ball', .055, 12], pad, [s * .55 + i * .13, .42 - Math.abs(i) * .035, .81], { s: [1, 1, .4] })); });
        const chain = dyn(g, 0, 0, 0, { acc: 'neck' }); add(chain, tube([[-.4, 1.56, .3], [-.24, 1.32, .66], [0, 1.18, .78], [.24, 1.32, .66], [.4, 1.56, .3]], .032, 30, 8), 'gold'); add(chain, ['cyl', .17, .17, .06, 32], mat('#ffc94d', { metalness: .45, roughness: .3 }), [0, 1.08, .84], { r: [PI / 2, 0, 0] }); add(chain, ['ex', 'house', .02, .01], ink, [0, 1.08, .88], { s: .17 });
        const head = dyn(g, 0, 2.3, 0), HS = [1.12, .94, .96];
        add(head, ['ball', .78, 40], white, null, { s: HS });
        [-1, 1].forEach(s => { add(head, ['ball', .25, 22], ink, [s * .62, .6, -.05], { s: [1, 1, .62] }); add(head, ['ball', .14, 18], mat('#4a4452', { roughness: .85 }), [s * .62, .6, .07], { s: [1, 1, .4] }); });
        K.decal(head, 'pandaface', .78, 2.3, 1.5, 0, -.02, (c, w, h) => { c.fillStyle = '#26232c'; [-1, 1].forEach(s => { c.beginPath(); c.ellipse(w * (.5 + s * .185), h * .44, w * .1, h * .185, s * .5, 0, 7); c.fill(); }); [-1, 1].forEach(s => { const b = c.createRadialGradient(w * (.5 + s * .33), h * .72, 2, w * (.5 + s * .33), h * .72, 26); b.addColorStop(0, 'rgba(255,130,150,.6)'); b.addColorStop(1, 'rgba(255,130,150,0)'); c.fillStyle = b; c.fillRect(0, 0, w, h); }); }, { s: HS });
        add(head, ['ball', .27, 24], white, [0, -.22, .62], { s: [1.2, .8, .7] }); add(head, ['ball', .1, 18], ink, [0, -.1, .82], { s: [1.3, .85, .7] });
        add(head, tube([[-.2, -.24, .765], [-.15, -.3, .785], [-.08, -.315, .805], [-.02, -.28, .82], [0, -.24, .825], [.02, -.28, .82], [.08, -.315, .805], [.15, -.3, .785], [.2, -.24, .765]], .014, 40, 8), ink, null, { sh: 0 }); add(head, ['ball', .075, 14], '#ff6f86', [0, -.36, .775], { s: [1, .85, .5] });
        const eyes = [-1, 1].map(s => eye(head, .155, s * .29, .1, .63, { iris: '#8a5a2b', lid: ink, open: -.4, size: 1.3 }));
        const arms = [-1, 1].map(s => { const a = dyn(g, s * .74, 1.36, .06); add(a, tube([[0, 0, 0], [s * .24, -.24, .16], [s * .1, -.36, .56]], [.23, .19], 16, 16), ink); add(a, ['ball', .22, 20], ink, [s * .08, -.36, .62]); return a; });
        // a stalk of bamboo, one bite gone
        const boo = dyn(arms[1], .06, -.26, .72); boo.rotation.set(.25, 0, -.35); const bm = mat('#7cc544', { roughness: .4, gloss: 1 }), bk = mat('#4f9a2c', { roughness: .5 });
        [-.42, -.06, .3, .62].forEach((y, i) => { add(boo, ['cyl', .062, .066, i === 3 ? .26 : .34, 16], bm, [0, y, 0]); add(boo, ['ring', .064, .016, 18], bk, [0, y - .17, 0], { r: [PI / 2, 0, 0] }); }); add(boo, ['cyl', .04, .04, .02, 14], '#e8f4c0', [0, .755, 0]);
        [[.3, 1, .5], [.62, -1, .4], [-.06, -1, .32]].forEach(([y, s, k]) => add(boo, ['ex', 'leaf', .015, .008], bk, [s * k * .52, y + k * .3, 0], { r: [0, 0, -s * 1.0], s: [k * .6, k * 1.1, 1] }));
        return { g, eyes, arms, parts: { hat: head, face: head }, anim(t) { head.rotation.z = sin(t * 1.1) * .07; head.rotation.y = sin(t * .6) * .22; head.position.y = 2.3 + sin(t * 2.2) * .02; boo.rotation.z = -.35 + sin(t * 2.2) * .07; arms[0].rotation.x = sin(t * 1.3) * .07; } };
      },
    },
    {
      name: 'Count Cashula', blurb: 'He vants to collect your rent', color: '#b3122e',
      acc: { hat: { y: 2.94, z: -.04, w: 1.06, tilt: -.05 }, face: { y: 2.4, z: .6, s: .5 }, neck: { y: 1.5, z: .04, r: .74, dip: .14 }, back: { y: 1.1, z: -.66, s: 1 }, bust: [2.4, 2.4] },
      build() {
        const g = new T.Group(), skin = mat('#cfc4ec', { roughness: .5 }), hair = mat('#17131f', { roughness: .22, gloss: 1 }), cloth = mat('#231d33', { roughness: .7 }), out = mat('#1c1628', { roughness: .55 }), red = mat('#c4142f', { roughness: .4, envMapIntensity: .9, side: T.BackSide });
        painted(g, [[.52, 0], [.72, .06], [.78, .5], [.76, .95], [.66, 1.3], [.44, 1.56]], 'suitc', 1024, 256, suit({ base: '#231d33', line: '#2f2745', n: 40, shirt: '#ffffff', lapel: '#120e1c', tie: '#c4142f', hanky: '#c4142f' }), { roughness: .7 });
        // the cape: black outside, red silk inside, open at the front, with a tall collar
        const cape = dyn(g, 0, 0, 0, { acc: 'back' }), prof = (p, a) => [new T.LatheGeometry(p.map(q => new T.Vector2(q[0], q[1])), 40, a, TAU - a * 2)];
        const cp = [[1.2, .02], [1.12, .3], [1.02, .65], [.95, 1.0], [.84, 1.3], [.58, 1.56]], co = [[.5, 1.5], [.62, 1.72], [.8, 2.0], [.98, 2.36]];
        [[cp, .95], [co, 1.15]].forEach(([p, a]) => { add(cape, prof(p, a)[0], out); add(cape, prof(p, a)[0], red, null, { sh: 0 }); });
        [-1, 1].forEach(s => { add(cape, tube(cp.map(([r, y]) => [s * sin(.95) * r, y, cos(.95) * r]), .028, 24, 8), 'gold'); add(cape, tube(co.map(([r, y]) => [s * sin(1.15) * r, y, cos(1.15) * r]), .024, 16, 8), 'gold'); });
        const gem = dyn(g, 0, 0, 0, { acc: 'neck' }); add(gem, tube([[-.42, 1.52, .24], [0, 1.4, .6], [.42, 1.52, .24]], .026, 24, 8), 'gold'); add(gem, ['ball', .13, 22], mat('#ff2347', { gloss: 1, roughness: .1, glow: .35 }), [0, 1.36, .64], { s: [1, 1.2, .5] }); add(gem, ['ring', .135, .03, 26], 'gold', [0, 1.36, .64], { s: [1, 1.2, 1] });
        const head = dyn(g, 0, 2.28, 0);
        add(g, ['cyl', .24, .28, .3, 20], skin, [0, 1.62, 0]);
        // slicked-back hair with a widow's peak, painted on the head and built up behind it
        painted(head, [[0, -.72], [.3, -.66], [.52, -.42], [.63, -.05], [.62, .28], [.48, .56], [.24, .7], [0, .73]], 'cashface', 1024, 512, (c, w, h) => {
          c.fillStyle = '#cfc4ec'; c.fillRect(0, 0, w, h); [-1, 1].forEach(s => { const X = w * (.5 + s * .13), b = c.createRadialGradient(X, h * .64, 4, X, h * .64, 60); b.addColorStop(0, 'rgba(226,120,170,.5)'); b.addColorStop(1, 'rgba(226,120,170,0)'); c.fillStyle = b; c.fillRect(X - 70, h * .5, 140, 140); });
          c.fillStyle = '#17131f'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h * .85); c.lineTo(w * .76, h * .85); c.quadraticCurveTo(w * .7, h * .5, w * .67, h * .34); c.quadraticCurveTo(w * .59, h * .14, w * .5, h * .4); c.quadraticCurveTo(w * .41, h * .14, w * .33, h * .34); c.quadraticCurveTo(w * .3, h * .5, w * .24, h * .85); c.lineTo(0, h * .85); c.fill();
        }, { roughness: .45 }, null, [1, 1, .98]);
        add(head, ['ball', .66, 34], hair, [0, .1, -.1], { s: [1.0, 1.02, .93] });
        [-1, 1].forEach(s => { add(head, ['cone', .13, .4, 18], skin, [s * .7, .06, .0], { r: [0, 0, -s * .75], s: [1, 1, .45] }); add(head, tube([[s * .1, .29, .6], [s * .25, .33, .57], [s * .4, .43, .46]], [.04, .018], 12, 8), hair, null, { sh: 0 }); add(head, ['cone', .036, .13, 12], '#ffffff', [s * .11, -.4, .53], { r: [PI + .1, 0, 0], sh: 0 }); });
        add(head, ['ball', .085, 18], mat('#bfb2e2', { roughness: .5 }), [0, -.06, .62], { s: [.85, 1.25, .9] });
        add(head, tube([[-.22, -.27, .52], [-.1, -.335, .565], [.06, -.335, .57], [.24, -.23, .51]], .02, 24, 8), '#6a1030', null, { sh: 0 });
        const eyes = [-1, 1].map(s => eye(head, .15, s * .235, .12, .47, { iris: '#ff2f45', lid: mat('#8f7fc0', { roughness: .5 }), open: -.2 }));
        const arms = [-1, 1].map(s => { const a = dyn(g, s * .64, 1.28, .12); add(a, tube([[0, 0, 0], [s * .24, -.22, .2], [s * .2, -.2, .56]], [.17, .125], 14, 14), cloth); add(a, ['ring', .125, .04, 22], '#ffffff', [s * .2, -.2, .56], { r: [.1, 0, 0] }); hand(a, s * .2, -.18, .66, .95, '#ffffff', [-.9, 0, s * -.15]); return a; });
        const coin = dyn(arms[0], -.2, .22, .72); add(coin, ['cyl', .17, .17, .045, 32], mat('#ffc94d', { metalness: .45, roughness: .3 }), null, { r: [PI / 2, 0, 0] }); add(coin, ['ring', .165, .022, 32], 'gold'); [-1, 1].forEach(s => add(coin, ['ex', 'house', .01, .006], mat('#a86a10', { roughness: .4 }), [0, 0, s * .03], { s: .17 }));
        // his accountant, a very small bat
        const bat = dyn(g, 1.1, 2.6, .2), fur = mat('#4a3a6a', { roughness: .8 }); add(bat, ['ball', .14, 18], fur); [-1, 1].forEach(s => { add(bat, ['cone', .05, .13, 10], fur, [s * .075, .14, 0], { r: [0, 0, -s * .3] }); add(bat, ['ball', .036, 10], '#ffe27a', [s * .05, .03, .12], { sh: 0 }); add(bat, ['cone', .013, .05, 6], '#ffffff', [s * .03, -.07, .125], { r: [PI, 0, 0], sh: 0 }); });
        const wings = [-1, 1].map(s => { const w = dyn(bat, s * .1, .02, 0); add(w, ['ex', K.shape([[0, .07], [s * .16, .24, s * .4, .16], [s * .34, .02, s * .36, -.1], [s * .28, -.02, s * .22, -.12], [s * .16, -.03, s * .1, -.11], [0, -.05]]), .012, .006], mat('#6a4f9a', { roughness: .7, side: T.DoubleSide })); return w; });
        return { g, eyes, arms, parts: { hat: head, face: head }, anim(t) {
          head.rotation.y = sin(t * .6) * .26; head.rotation.z = sin(t * .8) * .05; cape.rotation.y = sin(t * .9) * .03;
          const u = (t * .45) % 1, k = Math.min(1, u / .45); coin.position.y = .2 + sin(k * PI) * .55; coin.rotation.x = k * TAU * 2;
          bat.position.set(cos(t * .7) * 1.25, 2.55 + sin(t * 2.1) * .16, sin(t * .7) * .55 - .1); bat.rotation.y = sin(t * .7) * -.5; wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * sin(t * 15) * .75; });
        } };
      },
    },
    {
      name: 'Professor Gloop', blurb: 'A slime who absorbs real estate', color: '#36d6ff',
      acc: { hat: { y: 2.86, z: 0, w: 1.25, tilt: -.05 }, face: { y: 2.08, z: .84, s: .6 }, neck: { y: 1.32, z: 0, r: .92, dip: .1 }, back: { y: 1.15, z: -.9, s: 1.05 }, bust: [2.1, 2.6] },
      build() {
        const g = new T.Group(), gel = mat('#1fc4f5', { opacity: .72, roughness: .06, gloss: 1, envMapIntensity: 1.5, emissive: '#0a7ab8', emissiveIntensity: .45, depthWrite: false }), core = mat('#1493d6', { roughness: .3, glow: .15 });
        const inside = dyn(g), blob = dyn(g);
        const body = add(blob, ['lathe', [[1.28, 0], [1.34, .1], [1.05, .32], [.96, .8], [.94, 1.3], [.92, 1.85], [.76, 2.4], [.42, 2.78], [0, 2.9]], 48], gel, null, { ord: 2 }); body.castShadow = true;
        [[1.5, .55, .2], [-1.45, .75, .16], [1.1, 1.15, .13], [-.9, 1.25, .1]].forEach(([x, z, r]) => add(blob, ['ball', r, 18], mat('#2fc6f2', { gloss: 1, roughness: .1 }), [x, r * .4, z], { s: [1.2, .7, 1.2] }));
        // what he has absorbed so far
        const bits = [];
        const put = (x, y, z, f) => { const b = dyn(inside, x, y, z); f(b); bits.push(b); b.userData.y = y; };
        put(-.4, .75, .1, b => { add(b, ['box', .3, .24, .3, .03], '#37c463'); add(b, ['cone', .28, .2, 4], '#1f7a3e', [0, .21, 0], { r: [0, PI / 4, 0] }); }); put(.42, .62, .2, b => { add(b, ['box', .26, .42, .22, .03], '#e23b3b'); add(b, ['box', .3, .05, .26, .02], 'gold', [0, .23, 0]); });
        put(.15, 1.22, -.3, b => add(b, ['cyl', .19, .19, .05, 28], 'gold', null, { r: [1.2, 0, .3] })); put(-.45, 1.45, -.15, b => add(b, ['cyl', .15, .15, .05, 28], 'gold', null, { r: [.6, 0, .8] })); put(.5, 1.3, .1, b => { add(b, ['ring', .1, .035, 18], 'chrome'); add(b, ['box', .05, .3, .04, .01], 'chrome', [0, -.24, 0]); add(b, ['box', .12, .05, .04, .01], 'chrome', [.06, -.34, 0]); }); put(0, .5, .42, b => add(b, ['ex', 'gem', .16, .03], mat('#ff5fd0', { gloss: 1, glow: .3 }), null, { s: .3 }));
        const eyes = [-1, 1].map(s => eye(blob, .25, s * .32, 2.08, .66, { iris: '#ff7a1a', lid: core, open: -.6 }));
        K.decal(blob, 'gloopm', .95, .85, .5, 0, 0, mouth('grin', { line: '#0b4a78' }), { pos: [0, 1.58, 0] }).renderOrder = 4;
        [-1, 1].forEach(s => { add(blob, ['cap', .045, .2], core, [s * .33, 2.44, .7], { r: [-.3, 0, PI / 2 - s * .25] }); }); eyes.forEach(e => e.traverse(o => { o.renderOrder = 3; }));
        const bow = dyn(blob, 0, 1.2, .96, { acc: 'neck' }); [-1, 1].forEach(s => add(bow, ['cone', .2, .34, 20], '#ffb300', [s * .19, 0, 0], { r: [0, 0, s * PI / 2], s: [1, 1, .5] })); add(bow, ['ball', .09, 14], '#e58a00', [0, 0, .03]); [[-.2, .05], [.2, -.05], [-.28, -.06], [.27, .07]].forEach(([x, y]) => add(bow, ['ball', .03, 8], '#ffffff', [x, y, .09], { s: [1, 1, .4] })); bow.traverse(o => { o.renderOrder = 4; });
        const arms = [-1, 1].map(s => { const a = dyn(g, s * .86, 1.25, .1); add(a, tube([[0, 0, 0], [s * .34, -.1, .1], [s * .46, .22, .3]], [.2, .13], 14, 14), gel, null, { ord: 2 }); add(a, ['ball', .19, 18], gel, [s * .47, .28, .32], { ord: 2 }); return a; });
        const chalk = dyn(arms[1], .52, .42, .4); add(chalk, ['cyl', .025, .025, .7, 10], '#7a4a24', [0, .12, 0], { r: [0, 0, -.5] }); add(chalk, ['cone', .03, .08, 10], '#ffffff', [.19, .46, 0], { r: [0, 0, -.5] });
        const bub = []; for (let i = 0; i < 8; i++) { const b = add(inside, ['ball', .05 + (i % 3) * .025, 12], mat('#e8fbff', { opacity: .75, roughness: .05 }), null, { dyn: 1, sh: 0 }); bub.push([b, i * 1.7]); }
        return { g, eyes, arms, parts: { hat: blob, face: blob }, anim(t) { const q = 1 + sin(t * 2.2) * .03; blob.scale.set(q, 2 - q, q); blob.rotation.z = sin(t * 1.1) * .03; bits.forEach((b, i) => { b.position.y = b.userData.y + sin(t * .9 + i * 1.7) * .1; b.rotation.y = t * .5 + i; b.rotation.z = sin(t * .7 + i) * .3; }); bub.forEach(([b, a]) => { const u = (t * .22 + a) % 1; b.position.set(cos(a * 5) * .5 * (1 - u * .4), .2 + u * 2.3, sin(a * 5) * .45); }); arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * sin(t * 1.8 + i) * .12; }); } };
      },
    },
  ];

  const at = i => LIST[((i | 0) % LIST.length + LIST.length) % LIST.length];
  function make(i) {
    const def = at(i), a = def.build(); K.bake(a.g, 2.2); const root = new T.Group();
    if (a.parts) Object.values(a.parts).forEach(o => { const r = o.userData.rest = new T.Vector3(); for (let q = o; q && q !== a.g; q = q.parent) r.add(q.position); }); // accessories anchor to the rest pose
    // pose: the body's pivot for emotes; props: emote props in the avatar's own space (not posed)
    const pose = new T.Group(); pose.add(a.g); root.add(pose);
    const props = new T.Group(); root.add(props);
    const hair = []; a.g.traverse(o => { if (o.userData.hatHide) hair.push(o); });
    const top = def.acc.hat.y + .12;
    let react = null, em = null, worn = null, wornKey = '';
    // everyone blinks and glances around in their own time
    let blinkAt = 1 + Math.random() * 3, lookAt = 0; const look = { x: 0, y: 0, tx: 0, ty: 0 }; let lidK = 0;
    function eyes(t, dt, mood) {
      if (t > lookAt) { lookAt = t + .9 + Math.random() * 2.4; const c = Math.random() < .35; look.tx = c ? 0 : (Math.random() - .5) * 2; look.ty = c ? 0 : (Math.random() - .5) * 1.1; }
      const k = Math.min(1, dt * 14); look.x += (look.tx - look.x) * k; look.y += (look.ty - look.y) * k;
      if (t > blinkAt + .16 || t < blinkAt - 9) blinkAt = t + 1.6 + Math.random() * 3.4; const b = t > blinkAt ? sin((t - blinkAt) / .16 * PI) : 0;
      const want = mood === 'cheer' ? -.35 : mood === 'sad' ? .42 : 0; lidK += (want - lidK) * Math.min(1, dt * 9);
      (a.eyes || []).forEach(e => { const E = e.userData.eye; E.ball.rotation.set(-look.y * E.amt, look.x * E.amt, 0); if (E.lid) { const o = E.open + lidK; E.lid.rotation.x = o + (1.45 - o) * b; } });
    }
    return {
      root, def, top, parts: a,
      // fit: { hat, face, neck, back } accessory ids ('none' or missing = empty slot); see wear.js
      wear(fit) {
        const k = window.ACCESSORIES ? ACCESSORIES.key(fit) : ''; if (k === wornKey) return;
        if (worn) worn.remove(); worn = null; wornKey = k;
        if (window.ACCESSORIES) worn = ACCESSORIES.dress(a.g, def, a.parts || {}, fit);
        const hat = !!(fit && fit.hat && window.ACCESSORIES && ACCESSORIES.byId('hat', fit.hat)); hair.forEach(o => { o.visible = !hat; });
      },
      emote(id, t) { if (em) em.stop(); em = window.EMOTES ? EMOTES.start(id, props, pose, top, t, { eyes: a.eyes, g: a.g }) : null; return !!em; },
      get emoting() { return !!em; },
      update(t, dt, active) {
        const mood = react ? (react.k === 'wave' ? '' : react.k) : ''; a.anim(t, mood); eyes(t, dt || 0, mood);
        if (worn) worn.tick(t, active);
        if (em && !em.update(t)) em = null;
        const p = { y: sin(t * 1.4 + i) * .04 + (active ? Math.abs(sin(t * 4)) * .12 : 0), x: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, arm: 0 };
        if (react) { const u = (t - react.t0) / react.d; if (u >= 1 || u < 0) { if (react.fx) react.fx.end(); react = null; } else react.m(u, p, react.fx, t); }
        a.g.position.set(p.x, p.y, 0); a.g.rotation.set(p.rx, p.ry, p.rz); a.g.scale.set(p.sx, p.sy, p.sx);
        if (a.arms) a.arms.forEach((m, k) => { const s = k ? 1 : -1; m.rotation.y = 0; if (p.arm || m.userData.up) { m.userData.up = p.arm; m.rotation.z = s * p.arm; } });
      },
      // k: 'cheer' | 'sad' | 'wave'; style: a reaction id from moves.js (each seat plays its own)
      react(k, t, style) {
        if (react && react.fx) react.fx.end();
        const R = window.REACTIONS ? REACTIONS.get(style, k, props, top) : null;
        react = Object.assign({ k, t0: t, d: k === 'cheer' ? 1.6 : 1.1, m(u, p) { if (k === 'cheer') { p.y += sin(u * PI * 3) ** 2 * .7 * (1 - u); p.ry = u * TAU; } else if (k === 'sad') { p.rz = sin(u * PI * 10) * .12 * (1 - u); p.y -= sin(u * PI) * .25; } else p.rz = sin(u * PI * 4) * .12; } }, R || {});
      },
      dispose() { if (em) em.stop(); em = null; if (react && react.fx) react.fx.end(); react = null; if (worn) worn.remove(); K.dispose(a.g); },
    };
  }

  /** A still picture of a small scene, drawn off screen by the game's own renderer. Empty when there is no 3D. */
  function snap(sc, cam, w, h, type) {
    const R = window.SCENE && SCENE.renderer && SCENE.renderer(); if (!R) return '';
    const rt = new T.WebGLRenderTarget(w, h, { samples: 4 }), px = new Uint8Array(w * h * 4), cv = K.canvas(w, h), cx = cv.getContext('2d'), img = cx.createImageData(w, h); rt.texture.colorSpace = T.SRGBColorSpace;
    const cc = new T.Color(), ca = R.getClearAlpha(), sh = R.shadowMap.autoUpdate; R.getClearColor(cc);
    R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, w, h, px); R.setRenderTarget(null); R.setClearColor(cc, ca); R.shadowMap.autoUpdate = sh;
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    cx.putImageData(img, 0, 0); rt.dispose(); return type ? cv.toDataURL(type, .88) : cv.toDataURL('image/png');
  }
  // small portraits, one at a time as they are asked for
  const thumbs = [];
  function thumb(i) {
    i = ((i | 0) % LIST.length + LIST.length) % LIST.length; if (thumbs[i]) return thumbs[i];
    try {
      const sc = new T.Scene(); sc.add(new T.HemisphereLight('#ffffff', '#443322', 1.5));
      const dl = new T.DirectionalLight('#fff1d6', 2.4); dl.position.set(2.5, 4, 5); sc.add(dl); const bl = new T.DirectionalLight('#8fc8ff', 1.6); bl.position.set(-4, 3, -3); sc.add(bl);
      const av = make(i), A = av.def.acc; sc.add(av.root); av.root.rotation.y = -.22; av.update(1.2, 0, false);
      const cam = new T.PerspectiveCamera(30, 1, .1, 50), h = A.hat.y + .55, d = h * .62 / Math.tan(PI / 12); cam.position.set(0, h * .62, d); cam.lookAt(0, h * .53, 0);
      thumbs[i] = snap(sc, cam, 224, 224); av.dispose();
    } catch (e) { console.warn('avatar thumb', i, e); return ''; }
    return thumbs[i];
  }

  window.AV = { LIST, make, snap, thumb, thumbnails: () => LIST.map((_, i) => thumb(i)), count: LIST.length };
})();
