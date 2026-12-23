/* Deal Estate — cosmetics: the first tables, dice, emotes and nameplates, and the code that builds them. tables.js, dice.js,
   plates.js and moves.js add more; wear.js holds the accessories; loadout.js the catalog and what the player has equipped. Everything here is cosmetic: it never changes a rule. Unknown or missing ids
   always fall back to the default, so an older build that meets a newer item just shows today's look. */
/* Deal Estate — table designs (the `table` content kind). Each entry is drawn in code: a felt painted on a canvas,
   materials for the wood, rim and pedestal, and optional props. scene.js builds the one picked with TABLES.build().
   Purely cosmetic. The host's table is the one everyone at the room sees. */
(function () {
  'use strict';
  const T = window.THREE;
  const TAU = Math.PI * 2;
  const FD = '"Lilita One", "Arial Black", sans-serif';
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647); // seeded, so a design looks the same every load

  function noise(g, S, amt) { const q = g.canvas.width, img = g.getImageData(0, 0, q, q); for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - .5) * amt; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; } g.putImageData(img, 0, 0); }
  function ringText(g, c, r, txt, size, color) {
    g.fillStyle = color; g.font = size + 'px ' + FD; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < txt.length; i++) { const a = i / txt.length * TAU; g.save(); g.translate(c + Math.cos(a) * r, c + Math.sin(a) * r); g.rotate(a + Math.PI / 2); g.fillText(txt[i], 0, 0); g.restore(); }
  }
  function colorBand(g, c, r0, r1, alpha) {
    const { COL, CK } = window.DE;
    for (let i = 0; i < 40; i++) { const a0 = i / 40 * TAU, a1 = (i + 1) / 40 * TAU - .012; g.beginPath(); g.arc(c, c, r1, a0, a1); g.arc(c, c, r0, a1, a0, true); g.closePath(); g.fillStyle = COL[CK[i % 10]].hex; g.globalAlpha = alpha; g.fill(); }
    g.globalAlpha = 1;
  }
  function stripes(colors, n, w, h) {
    const cv = document.createElement('canvas'); cv.width = w || 1024; cv.height = h || 64; const g = cv.getContext('2d');
    const sw = cv.width / n; for (let i = 0; i < n; i++) { g.fillStyle = colors[i % colors.length]; g.fillRect(i * sw, 0, sw + 1, cv.height); }
    return cv;
  }

  const LIST = [
    {
      id: 'table.default', name: 'Classic Felt', blurb: 'Green felt, dark wood, gold rim',
      paint(g, S, c) {
        const gr = g.createRadialGradient(c, c, 40, c, c, c); gr.addColorStop(0, '#1f7a52'); gr.addColorStop(.75, '#135c3c'); gr.addColorStop(1, '#0c4630');
        g.fillStyle = gr; g.fillRect(0, 0, S, S); noise(g, S, 14);
        colorBand(g, c, S * .455, S * .485, .9);
        g.strokeStyle = '#f4c860'; g.lineWidth = 4; [S * .45, S * .49].forEach(r => { g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke(); });
        g.lineWidth = 2; g.globalAlpha = .5; g.beginPath(); g.arc(c, c, S * .2, 0, TAU); g.stroke(); g.globalAlpha = 1;
        ringText(g, c, S * .25, 'DEAL ESTATE • DEAL ESTATE • ', 40, 'rgba(244,200,96,.85)');
      },
      wood: { color: '#5a2e17', roughness: .45, metalness: .1 },
      rim: { color: '#d9a640', metalness: .85, roughness: .3 },
    },
    {
      id: 'table.money', name: 'Money Pit', blurb: 'A table paved in cash, walled in gold coins',
      paint(g, S, c) {
        const r = rnd(7);
        g.fillStyle = '#0f4a2c'; g.fillRect(0, 0, S, S);
        // scattered banknotes
        for (let i = 0; i < 170; i++) {
          const x = r() * S, y = r() * S, a = r() * TAU, w = 150, h = 70;
          g.save(); g.translate(x, y); g.rotate(a);
          g.fillStyle = ['#7fbf7a', '#9bd08f', '#6aad6a'][i % 3]; g.fillRect(-w / 2, -h / 2, w, h);
          g.strokeStyle = '#2f6b33'; g.lineWidth = 4; g.strokeRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
          g.beginPath(); g.arc(0, 0, 20, 0, TAU); g.fillStyle = '#d7ecc9'; g.fill();
          g.fillStyle = '#2f6b33'; g.font = '30px ' + FD; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 0, 1);
          g.font = '18px ' + FD; g.fillText('M', -w / 2 + 18, -h / 2 + 18); g.fillText('M', w / 2 - 18, h / 2 - 18);
          g.restore();
        }
        // calm the middle so cards read
        const v = g.createRadialGradient(c, c, 0, c, c, c * .72); v.addColorStop(0, 'rgba(8,44,26,.9)'); v.addColorStop(.75, 'rgba(8,44,26,.7)'); v.addColorStop(1, 'rgba(10,52,30,0)');
        g.fillStyle = v; g.fillRect(0, 0, S, S);
        g.strokeStyle = '#f4c860'; g.lineWidth = 10; g.beginPath(); g.arc(c, c, S * .485, 0, TAU); g.stroke();
        ringText(g, c, S * .25, '$ MAKE IT RAIN $ MAKE IT RAIN ', 42, 'rgba(244,200,96,.9)');
      },
      wood: { color: '#2b1408', roughness: .35, metalness: .15 },
      rim: { color: '#f2c14e', metalness: .95, roughness: .22, tube: .2 },
      ped: { color: '#e0ad3a', metalness: .9, roughness: .25 },
      light: '#ffcf70',
      props(grp) {
        // a wall of gold coin stacks round the edge
        const geo = new T.CylinderGeometry(.34, .34, .09, 24), mat = new T.MeshStandardMaterial({ color: '#f4c860', metalness: .8, roughness: .28, emissive: '#6b4a08', emissiveIntensity: .35 });
        const stacks = 44, r = rnd(3); let n = 0; const hs = []; for (let i = 0; i < stacks; i++) { hs.push(2 + (r() * 6 | 0)); n += hs[i]; }
        const im = new T.InstancedMesh(geo, mat, n), m4 = new T.Matrix4(); let k = 0;
        hs.forEach((h, i) => { const a = i / stacks * TAU; for (let j = 0; j < h; j++) { m4.makeTranslation(Math.cos(a) * 9.62 + (r() - .5) * .04, .05 + j * .095, Math.sin(a) * 9.62); im.setMatrixAt(k++, m4); } });
        im.castShadow = true; grp.add(im);
      },
    },
    {
      id: 'table.pizza', name: 'Pizza Night', blurb: 'Extra cheese, extra pepperoni, extra large',
      paint(g, S, c) {
        const r = rnd(11);
        g.fillStyle = '#c0391b'; g.fillRect(0, 0, S, S);                       // sauce peeking at the edge
        const ch = g.createRadialGradient(c, c, 0, c, c, S * .47); ch.addColorStop(0, '#ffd98a'); ch.addColorStop(.85, '#f7c45a'); ch.addColorStop(1, '#e9a23b');
        g.fillStyle = ch; g.beginPath(); g.arc(c, c, S * .47, 0, TAU); g.fill();
        for (let i = 0; i < 60; i++) { const a = r() * TAU, d = r() * S * .44; g.fillStyle = 'rgba(214,120,30,' + (.12 + r() * .18) + ')'; g.beginPath(); g.ellipse(c + Math.cos(a) * d, c + Math.sin(a) * d, 14 + r() * 40, 10 + r() * 26, r() * 3, 0, TAU); g.fill(); }
        noise(g, S, 10);
        // slice cuts
        g.strokeStyle = 'rgba(150,80,20,.35)'; g.lineWidth = 5; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a) * S * .47, c + Math.sin(a) * S * .47); g.stroke(); }
        // pepperoni, kept to the outer ring so the middle stays readable
        for (let i = 0; i < 26; i++) {
          const a = i / 26 * TAU + r() * .15, d = S * (.33 + r() * .1), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, pr = 30 + r() * 12;
          const pg = g.createRadialGradient(x - 6, y - 6, 2, x, y, pr); pg.addColorStop(0, '#d9473a'); pg.addColorStop(.8, '#a8261e'); pg.addColorStop(1, '#7a1712');
          g.fillStyle = pg; g.beginPath(); g.arc(x, y, pr, 0, TAU); g.fill();
          g.fillStyle = 'rgba(255,200,170,.35)'; for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(x + (r() - .5) * pr, y + (r() - .5) * pr, 3, 0, TAU); g.fill(); }
        }
        // basil
        for (let i = 0; i < 9; i++) { const a = r() * TAU, d = S * (.3 + r() * .14); g.save(); g.translate(c + Math.cos(a) * d, c + Math.sin(a) * d); g.rotate(r() * TAU); g.fillStyle = '#2f8a3a'; g.beginPath(); g.ellipse(0, 0, 22, 10, 0, 0, TAU); g.fill(); g.restore(); }
      },
      wood: { color: '#e3a95b', roughness: .85, metalness: 0 },              // the crust's underside
      rim: { color: '#d48a3c', roughness: .9, metalness: 0, tube: .5, y: .12 },
      ped: { canvas: () => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#ffffff' : '#d32f2f'; g.fillRect(x * 32, y * 32, 32, 32); } return cv; }, repeat: [6, 2], roughness: .9 },
      light: '#ffd29a',
    },
    {
      id: 'table.pool', mirror: .3, water: { foam: .8, crest: 1 }, name: 'Pool Party', blurb: 'A swimming pool with a float and one very calm duck',
      paint(g, S, c) {
        const r = rnd(9);
        const w = g.createRadialGradient(c, c, 0, c, c, c); w.addColorStop(0, '#3fd0e6'); w.addColorStop(1, '#1597c4'); g.fillStyle = w; g.fillRect(0, 0, S, S);
        // light caustics
        g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 3;
        for (let i = 0; i < 150; i++) { const x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 30, y - 20 * r(), x + 50, y + 25 * r(), x + 80, y + (r() - .5) * 20); g.stroke(); }
        // tile edge
        const n = 72; for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU - .01, r0 = S * (.43 + k * .03), r1 = r0 + S * .027; g.beginPath(); g.arc(c, c, r1, a0, a1); g.arc(c, c, r0, a1, a0, true); g.closePath(); g.fillStyle = (i + k) % 2 ? '#eaf6fb' : '#7fc6e0'; g.fill(); }
        // lane rope across the middle, faint
        g.globalAlpha = .35; for (let x = c - S * .42; x < c + S * .42; x += 26) { g.fillStyle = (x / 26 | 0) % 2 ? '#ffffff' : '#ff4d6d'; g.beginPath(); g.arc(x, c + S * .3, 9, 0, TAU); g.fill(); } g.globalAlpha = 1;
        ringText(g, c, S * .25, 'NO DIVING • NO RUNNING • ', 34, 'rgba(255,255,255,.4)');
      },
      wood: { color: '#f3efe6', roughness: .6, metalness: 0 },               // pool deck
      rim: { canvas: () => stripes(['#ff5c8a', '#ffffff'], 24), color: '#ffffff', roughness: .18, metalness: 0, tube: .48, y: .2 },
      ped: { color: '#e6dfd0', roughness: .7, metalness: 0 },
      light: '#d8f6ff',
      props(grp) {
        // a rubber duck riding the float
        const y = new T.MeshStandardMaterial({ color: '#ffd21f', roughness: .25 }), o = new T.MeshStandardMaterial({ color: '#ff8a00', roughness: .3 }), k = new T.MeshStandardMaterial({ color: '#111111', roughness: .2 });
        const d = new T.Group();
        const body = new T.Mesh(new T.SphereGeometry(.42, 24, 16), y); body.scale.set(1.2, .85, 1); body.position.y = .32; d.add(body);
        const head = new T.Mesh(new T.SphereGeometry(.26, 24, 16), y); head.position.set(.34, .8, 0); d.add(head);
        const beak = new T.Mesh(new T.ConeGeometry(.1, .22, 16), o); beak.rotation.z = -Math.PI / 2; beak.position.set(.64, .76, 0); d.add(beak);
        [-.11, .11].forEach(z => { const e = new T.Mesh(new T.SphereGeometry(.04, 10, 8), k); e.position.set(.52, .88, z); d.add(e); });
        const tail = new T.Mesh(new T.ConeGeometry(.14, .3, 12), y); tail.rotation.z = Math.PI / 2.6; tail.position.set(-.5, .5, 0); d.add(tail);
        d.traverse(m => { m.castShadow = true; });
        const a = -Math.PI * .28; d.position.set(Math.cos(a) * 9.55, .55, Math.sin(a) * 9.55); d.rotation.y = -a - Math.PI / 2; d.userData.bob = 1;
        grp.add(d);
      },
    },
  ];
  const byId = id => LIST.find(t => t.id === id || t.id === 'table.' + id) || LIST[0];

  /** Builds a design's table as one group. aniso = the renderer's max anisotropy. Returns { group, light, tick(t) }.
      A design gives paint(g, S, c, glowCtx), materials for wood, rim, ped and felt, and may add props(grp) and anim(t, grp). */
  const small = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  function build(id, aniso) {
    const K = window.KIT, des = byId(id), grp = new T.Group(); grp.userData.id = des.id;
    const tex = cv => { const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso || 4; return t; };
    const mat = o => {
      const p = Object.assign({ own: 1, envMapIntensity: .6 }, o); ['tube', 'y', 'canvas', 'repeat', 'color', 'shape'].forEach(k => delete p[k]); if (o === des.wood && !o.grain && !o.gloss && !(o.metalness > .3)) p.grain = o.roughness >= .4 || !o.roughness ? 'wood' : 'clay';
      if (o.canvas) { const t = tex(o.canvas()); t.wrapS = t.wrapT = T.RepeatWrapping; if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]); p.map = t; }
      return K.mat(o.color || '#ffffff', p);
    };
    // painted in 1024 units on a sharper canvas, so close-ups stay crisp
    const S = 1024, c = S / 2, Q = small ? 1024 : 1536, page = () => { const cv = K.canvas(Q), g = cv.getContext('2d'); g.scale(Q / S, Q / S); return g; };
    const pg = page(), gg = des.glow ? page() : null; des.paint(pg, S, c, gg);
    const wood = mat(des.wood);
    const top = new T.Mesh(new T.CylinderGeometry(9.6, 9.3, 0.6, 96), wood); top.position.y = -0.31; top.receiveShadow = true; top.castShadow = true; grp.add(top);
    const ped = new T.Mesh(des.ped && des.ped.shape ? K.lathe(des.ped.shape, 48) : K.lathe([[2.7, -1.3], [2.7, -1.3], [2.62, -1.1], [1.7, -.8], [1.25, 0], [1.5, .9], [2.6, 1.3], [2.6, 1.3]], 48), des.ped ? mat(des.ped) : wood); ped.position.y = -1.9; grp.add(ped);
    const ro = des.rim, rim = new T.Mesh(new T.TorusGeometry(9.45, ro.tube || 0.12, 16, 160), mat(ro));
    rim.rotation.x = Math.PI / 2; rim.position.y = ro.y || 0; rim.castShadow = !!ro.tube && ro.tube > .3; grp.add(rim);
    // glossy tops mirror the room, wet ones move along a slow current, and cloth gets a weave (gfx.js)
    const wet = des.water, shine = des.mirror, mir = shine ? new GFX.Mirror(0, GFX.small ? 2.4 : 2) : null;
    const flow = wet ? GFX.flowMap(20, (x, z) => { const d = Math.hypot(x, z) || 1, s = Math.min(1, d / 5); return [-z / d * s * .8 - x / d * .25, x / d * s * .8 - z / d * .25, Math.max(0, (d - 8.4) / .9) * (wet.foam || 0)]; }, 64) : null;
    const top3 = wet ? GFX.water({ flow, span: 20, scale: .11, speed: .16, wave: .16, paint: 1, bend: .005, foam: .7, crest: wet.crest, mirror: mir, k: shine || 0, blur: 1 }) : GFX.ground(shine ? { tone: .06, bump: .004, scale: .3, edge: 1, mirror: mir, k: shine, blur: 1.5 } : { tone: .2, bump: .012, scale: .55, edge: 1 });
    const fm = Object.assign({ hook: top3, map: tex(pg.canvas), roughness: .92, envMapIntensity: .25, noRim: 1, own: 1 }, des.felt || {}); if (gg) { fm.emissive = '#ffffff'; fm.emissiveMap = tex(gg.canvas); fm.emissiveIntensity = des.glow; }
    const felt = new T.Mesh(new T.CircleGeometry(9.2, 96), K.mat('#ffffff', fm));
    felt.rotation.x = -Math.PI / 2; felt.position.y = 0.001; felt.receiveShadow = true; grp.add(felt);
    if (des.props) des.props(grp);
    const bobs = []; grp.traverse(o => { if (o.userData.bob) { o.userData.dyn = 1; o.userData.y0 = o.position.y; bobs.push(o); } });
    K.bake(grp); GFX.occlude(grp, 4, -99);
    return {
      group: grp, light: des.light || '#ffb35c', mirror: mir ? { m: mir, hide: [felt] } : null,
      tick(t) { if (des.anim) des.anim(t, grp); if (des.spin) felt.rotation.z = -t * des.spin * .1; bobs.forEach((o, i) => { o.position.y = o.userData.y0 + Math.sin(t * 1.6 + i) * .05; o.rotation.z = Math.sin(t * 1.1 + i) * .06; }); },
    };
  }

  window.TABLES = { LIST, byId, build };
})();
(function () {
  const T = THREE, TAU = Math.PI * 2, FD = '"Lilita One", "Arial Black", sans-serif';
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647);
  const M = o => new T.MeshStandardMaterial(o);
  const stripes = (cols, n) => { const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 32; const g = cv.getContext('2d'); const w = cv.width / n; for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(i * w, 0, w + 1, 32); } return cv; };
  TABLES.LIST.push({
    id: 'table.sushi', name: 'Sushi Train', blurb: 'A sushi bar with plates riding a conveyor round the table',
    paint(g, S, c) {
      const r = rnd(4);
      // hinoki planks
      for (let x = 0; x < S; x += 128) { g.fillStyle = ['#e9c99a', '#e3c08e', '#efd2a6'][(x / 128) % 3]; g.fillRect(x, 0, 128, S); g.fillStyle = 'rgba(120,70,30,.5)'; g.fillRect(x, 0, 2, S); }
      g.strokeStyle = 'rgba(150,95,45,.28)'; g.lineWidth = 2; for (let i = 0; i < 140; i++) { const x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 4, y + 60, x - 4, y + 120, x + 2, y + 200); g.stroke(); }
      // wave band near the edge
      g.save(); g.beginPath(); g.arc(c, c, S * .43, 0, TAU); g.arc(c, c, S * .38, 0, TAU, true); g.clip();
      g.fillStyle = '#1f3f7a'; g.fillRect(0, 0, S, S);
      for (let y = 0; y < S + 40; y += 22) for (let x = (y / 22 % 2) * 22; x < S + 44; x += 44) for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x, y, 22 - k * 5, Math.PI, 0); g.fillStyle = k % 2 ? '#1f3f7a' : '#e8eef8'; g.fill(); }
      g.restore();
      // big red sun stamp in the middle, soft so cards read
      g.fillStyle = 'rgba(214,48,49,.22)'; g.beginPath(); g.arc(c, c, S * .17, 0, TAU); g.fill();
      g.fillStyle = 'rgba(214,48,49,.55)'; g.font = '40px ' + FD; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ALL YOU CAN DEAL', c, c - S * .3);
    },
    wood: { color: '#7a4a24', roughness: .55, metalness: .05 },
    rim: { color: '#c8ccd4', metalness: .9, roughness: .3, tube: .1, y: .14 },
    ped: { color: '#2a2a2e', roughness: .5, metalness: .4 },
    light: '#ffe2b8',
    props(grp) {
      // the belt
      const belt = new T.Mesh(new T.RingGeometry(8.85, 9.7, 160), M({ map: (() => { const t = new T.CanvasTexture(stripes(['#3a3d44', '#2c2e34'], 200)); t.colorSpace = T.SRGBColorSpace; return t; })(), roughness: .6, side: T.DoubleSide }));
      belt.rotation.x = -Math.PI / 2; belt.position.y = .04; belt.receiveShadow = true; grp.add(belt);
      const inner = new T.Mesh(new T.TorusGeometry(8.82, .06, 8, 160), M({ color: '#c8ccd4', metalness: .9, roughness: .3 })); inner.rotation.x = Math.PI / 2; inner.position.y = .1; grp.add(inner);
      const plates = new T.Group(); plates.userData.dyn = 1; grp.add(plates); grp.userData.plates = plates;
      const rice = M({ color: '#fbfaf4', roughness: .8 }), salmon = M({ color: '#ff8a5c', roughness: .35 }), tuna = M({ color: '#d7263d', roughness: .35 }), egg = M({ color: '#ffd23f', roughness: .5 }), nori = M({ color: '#16241a', roughness: .6 }), roe = M({ color: '#ff6a00', roughness: .2, emissive: '#7a2000', emissiveIntensity: .3 });
      const rims = ['#ffffff', '#d7263d', '#2f6bd8', '#f4c860', '#1fae6a'];
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, p = new T.Group();
        const plate = new T.Mesh(new T.CylinderGeometry(.42, .34, .06, 32), M({ color: '#fbfbfb', roughness: .25 })); plate.position.y = .03; p.add(plate);
        const pr = new T.Mesh(new T.TorusGeometry(.4, .03, 8, 32), M({ color: rims[i % rims.length], roughness: .3 })); pr.rotation.x = Math.PI / 2; pr.position.y = .065; p.add(pr);
        const kind = i % 4;
        if (kind === 3) { [-.13, .13].forEach(z => { const roll = new T.Mesh(new T.CylinderGeometry(.13, .13, .16, 24), nori); roll.position.set(0, .14, z); p.add(roll); const fill = new T.Mesh(new T.CylinderGeometry(.1, .1, .165, 24), rice); fill.position.copy(roll.position); p.add(fill); const ctr = new T.Mesh(new T.CylinderGeometry(.04, .04, .17, 12), salmon); ctr.position.copy(roll.position); p.add(ctr); }); }
        else {
          [-.11, .11].forEach(z => {
            const r0 = new T.Mesh(new T.BoxGeometry(.34, .11, .17), rice); r0.position.set(0, .12, z); p.add(r0);
            const top = new T.Mesh(new T.BoxGeometry(.4, .06, .2), kind === 0 ? salmon : kind === 1 ? tuna : egg); top.position.set(0, .2, z); top.rotation.z = .08; p.add(top);
            if (kind === 2) { const band = new T.Mesh(new T.BoxGeometry(.08, .2, .21), nori); band.position.set(0, .16, z); p.add(band); }
            if (kind === 0) { const ik = new T.Mesh(new T.SphereGeometry(.025, 8, 6), roe); ik.position.set(.08, .24, z); p.add(ik); }
          });
        }
        p.traverse(m => m.castShadow = true);
        p.scale.setScalar(1.5); p.position.set(Math.cos(a) * 9.28, .05, Math.sin(a) * 9.28); p.rotation.y = -a; plates.add(p);
      }
    },
    anim(t, grp) { const p = grp.userData.plates;  if (p) p.rotation.y = -t * .08; },
  });
})();
(function () {
  const T = THREE, TAU = Math.PI * 2, FD = '"Lilita One", "Arial Black", sans-serif';
  const PIPS = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.26, .26], [.74, .26], [.5, .5], [.26, .74], [.74, .74]], 6: [[.27, .23], [.73, .23], [.27, .5], [.73, .5], [.27, .77], [.73, .77]] };
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647);
  const dots = (g, S, v, r, fill) => PIPS[v].forEach(([x, y]) => { g.beginPath(); g.arc(x * S, y * S, r, 0, TAU); g.fillStyle = fill; g.fill(); });
  const noise = (g, S, a) => { const im = g.getImageData(0, 0, S, S); for (let i = 0; i < im.data.length; i += 4) { const n = (Math.random() - .5) * a; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n; } g.putImageData(im, 0, 0); };
  const LIST = [
    { id: 'dice.ivory', name: 'Classic', blurb: 'Today’s dice', face(g, S, v) { g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, S, S); dots(g, S, v, v === 1 ? 30 : 22, v === 1 ? '#c62828' : '#1d1a16'); }, mat: { roughness: .35 } },
    { id: 'dice.gold', name: 'Gold Bar', blurb: 'Solid gold, a dollar sign for the one',
      face(g, S, v) { const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#fff0b0'); gr.addColorStop(.5, '#f2c14e'); gr.addColorStop(1, '#b8861d'); g.fillStyle = gr; g.fillRect(0, 0, S, S); g.strokeStyle = 'rgba(120,80,10,.6)'; g.lineWidth = 8; g.strokeRect(14, 14, S - 28, S - 28);
        if (v === 1) { g.fillStyle = '#6b4a08'; g.font = '150px ' + FD; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', S / 2, S / 2 + 6); } else dots(g, S, v, 20, '#6b4a08'); },
      mat: { metalness: .7, roughness: .3 } },
    { id: 'dice.neon', name: 'Neon', blurb: 'Black dice with glowing pips',
      face(g, S, v) { g.fillStyle = '#0c0c12'; g.fillRect(0, 0, S, S); const c = ['#39ff88', '#22e4ff', '#ff3d9a'][v % 3]; g.shadowColor = c; g.shadowBlur = 20; dots(g, S, v, 20, c); g.shadowBlur = 0; g.strokeStyle = c; g.lineWidth = 4; g.strokeRect(6, 6, S - 12, S - 12); },
      mat: { roughness: .3 }, glow: 1.6 },
    { id: 'dice.cash', name: 'Big Money', blurb: 'Banknote faces from $1M to $6M',
      face(g, S, v) { g.fillStyle = '#9bd08f'; g.fillRect(0, 0, S, S); g.strokeStyle = '#2f6b33'; g.lineWidth = 8; g.strokeRect(14, 14, S - 28, S - 28); g.beginPath(); g.arc(S / 2, S / 2, 70, 0, TAU); g.fillStyle = '#d7ecc9'; g.fill(); g.fillStyle = '#2f6b33'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '92px ' + FD; g.fillText('$' + v, S / 2 - 8, S / 2 + 4); g.font = '40px ' + FD; g.fillText('M', S / 2 + 52, S / 2 + 26); },
      mat: { roughness: .6 } },
    { id: 'dice.smiley', name: 'Smiley', blurb: 'Every pip has a face. The one winks',
      face(g, S, v) { g.fillStyle = '#7b5cff'; g.fillRect(0, 0, S, S); const r = v === 1 ? 46 : v > 4 ? 22 : 26;
        PIPS[v].forEach(([x, y]) => { const X = x * S, Y = y * S; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fillStyle = '#ffd21f'; g.fill(); g.fillStyle = '#1b1b1b'; g.beginPath(); g.arc(X - r * .35, Y - r * .2, r * .12, 0, TAU); g.fill();
          if (v === 1) { g.lineWidth = 4; g.strokeStyle = '#1b1b1b'; g.beginPath(); g.moveTo(X + r * .15, Y - r * .2); g.lineTo(X + r * .5, Y - r * .2); g.stroke(); } else { g.beginPath(); g.arc(X + r * .35, Y - r * .2, r * .12, 0, TAU); g.fill(); }
          g.lineWidth = Math.max(2, r * .1); g.strokeStyle = '#1b1b1b'; g.beginPath(); g.arc(X, Y + r * .05, r * .5, .2 * Math.PI, .8 * Math.PI); g.stroke(); }); },
      mat: { roughness: .3 } },
    { id: 'dice.melon', name: 'Watermelon', blurb: 'Juicy red with seeds for pips and a green rind',
      face(g, S, v) { g.fillStyle = '#2e8b3a'; g.fillRect(0, 0, S, S); g.fillStyle = '#d9f5c4'; g.fillRect(16, 16, S - 32, S - 32); const gr = g.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S * .5); gr.addColorStop(0, '#ff6b7f'); gr.addColorStop(1, '#ef3a52'); g.fillStyle = gr; g.fillRect(26, 26, S - 52, S - 52); noise(g, S, 12);
        PIPS[v].forEach(([x, y]) => { g.save(); g.translate(x * S, y * S); g.rotate(.4); g.beginPath(); g.ellipse(0, 0, 10, 17, 0, 0, TAU); g.fillStyle = '#1b1310'; g.fill(); g.restore(); }); },
      mat: { roughness: .45 } },
    { id: 'dice.disco', name: 'Disco', blurb: 'Mirror tiles that throw sparkles',
      face(g, S, v) { const n = 10, p = S / n, r = rnd(v * 13 + 1); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const b = 150 + r() * 105 | 0; g.fillStyle = `rgb(${b},${b},${Math.min(255, b + 15)})`; g.fillRect(x * p + 1, y * p + 1, p - 2, p - 2); if (r() < .08) { g.fillStyle = ['#ff8ad8', '#8ae9ff', '#fff3a0'][r() * 3 | 0]; g.fillRect(x * p + 1, y * p + 1, p - 2, p - 2); } }
        dots(g, S, v, 22, '#1a1030'); },
      mat: { metalness: .55, roughness: .2 } },
  ];
  window.DICE = { LIST };
})();

// ---------- dice materials ----------
(function () {
  const T = THREE;
  const FACEV = [3, 4, 1, 6, 2, 5];   // box faces +x,-x,+y,-y,+z,-z, as scene.js rolls them
  const mats = new Map();
  const byId = id => DICE.LIST.find(d => d.id === id || d.id === 'dice.' + id) || DICE.LIST[0];
  /** The six face materials of a design, painted once. */
  function materials(id) {
    const d = byId(id); if (mats.has(d.id)) return mats.get(d.id);
    const list = FACEV.map(v => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; d.face(cv.getContext('2d'), 256, v);
      const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      return KIT.mat('#ffffff', Object.assign({ map: t, own: 1 }, d.glow ? { glow: d.glow * .55 } : {}, d.mat));
    });
    mats.set(d.id, list); return list;
  }
  let geo = null;
  /** One rounded cube, .72 wide, shared by every die. */
  DICE.geometry = () => geo || (geo = KIT.rbox(.72, .72, .72, .11, 3));
  DICE.byId = byId; DICE.materials = materials; DICE.FACEV = FACEV;
})();

// ---------- emotes ----------
// Character agnostic: whole-body motion on a pivot (pose), props that appear around the avatar, and words above
// the head placed from the avatar's height. Nothing relies on hands, eyes or a mouth.
(function () {
  const T = THREE, TAU = Math.PI * 2, FD = '"Lilita One", "Arial Black", sans-serif';
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const seg = (u, a, b) => cl((u - a) / (b - a), 0, 1);
  const sm = k => k * k * (3 - 2 * k);
  const back = k => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const gs = (u, c, w) => Math.exp(-Math.pow((u - c) / w, 2));
  let K = null;   // shared geometry, materials and textures, made once
  function kit() {
    if (K) return K;
    const M = o => new T.MeshStandardMaterial(o);
    const tex = (draw, w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; return t; };
    const billTex = tex((g, w, h) => { g.fillStyle = '#9bd08f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2f6b33'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#2f6b33'; g.font = '44px ' + FD; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', w / 2, h / 2 + 2); }, 128, 64);
    const bEdge = M({ color: '#7fbf7a' }), bFace = M({ map: billTex, side: T.DoubleSide });
    const signTex = tex((c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d83a3f'; c.lineWidth = 18; c.strokeRect(9, 9, w - 18, h - 18); c.fillStyle = '#d83a3f'; c.font = '92px ' + FD; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NOPE!', w / 2, h / 2 + 6); }, 320, 160);
    K = {
      M, billGeo: new T.BoxGeometry(.7, .02, .34), billMats: [bEdge, bEdge, bFace, bFace, bEdge, bEdge],
      glove: M({ color: '#ffffff', roughness: .4 }), cuff: M({ color: '#e6e6e6' }),
      palm: new T.SphereGeometry(.32, 20, 14), finger: new T.CapsuleGeometry(.07, .22, 4, 8), thumb: new T.CapsuleGeometry(.08, .18, 4, 8), cuffG: new T.CylinderGeometry(.26, .28, .16, 20),
      stick: new T.CylinderGeometry(.04, .04, 1.3, 10), wood: M({ color: '#7a4a24' }), board: new T.BoxGeometry(1.4, .7, .06), grey: M({ color: '#dddddd' }), signFace: M({ map: signTex }),
      micH: new T.CylinderGeometry(.09, .06, .7, 16), micBand: new T.CylinderGeometry(.13, .11, .08, 20), micHead: new T.SphereGeometry(.2, 20, 14), micGrid: new T.SphereGeometry(.205, 10, 8),
      black: M({ color: '#1d1d22', roughness: .4 }), chrome: M({ color: '#c9ccd4', metalness: .9, roughness: .25 }), chrome2: M({ color: '#cfd3db', metalness: .8, roughness: .35 }), gridM: M({ color: '#6b707a', wireframe: true }),
      dropG: new T.SphereGeometry(.09, 14, 10), water: M({ color: '#7fd6ff', roughness: .05, metalness: .1, emissive: '#1a6aa0', emissiveIntensity: .3 }),
      glass: M({ color: '#ffffff', transparent: true, opacity: .55, roughness: .1 }), glassG: new T.CapsuleGeometry(.1, .9, 6, 12), bulbG: new T.SphereGeometry(.17, 16, 12), redM: M({ color: '#e23b3b', emissive: '#6a0000', emissiveIntensity: .4 }), redG: new T.CylinderGeometry(.055, .055, 1, 10),
      puddleG: new T.CircleGeometry(.9, 32), puddleM: M({ color: '#7fd6ff', transparent: true, opacity: .6, roughness: .05 }),
      words: {},
    };
    return K;
  }
  function hand() {
    const k = kit(), g = new T.Group();
    const palm = new T.Mesh(k.palm, k.glove); palm.scale.set(1, 1.15, .45); g.add(palm);
    for (let i = 0; i < 4; i++) { const f = new T.Mesh(k.finger, k.glove); f.position.set(-.18 + i * .12, .42, 0); g.add(f); }
    const th = new T.Mesh(k.thumb, k.glove); th.position.set(.32, .05, 0); th.rotation.z = -.9; g.add(th);
    const cuff = new T.Mesh(k.cuffG, k.cuff); cuff.position.y = -.42; g.add(cuff);
    return g;
  }
  function sign() {
    const k = kit(), g = new T.Group();
    const st = new T.Mesh(k.stick, k.wood); st.position.y = -.65; g.add(st);
    const b = new T.Mesh(k.board, [k.grey, k.grey, k.grey, k.grey, k.signFace, k.grey]); b.position.y = .2; g.add(b);
    return g;
  }
  function mic() {
    const k = kit(), g = new T.Group();
    g.add(new T.Mesh(k.micH, k.black));
    const band = new T.Mesh(k.micBand, k.chrome); band.position.y = .38; g.add(band);
    const head = new T.Mesh(k.micHead, k.chrome2); head.position.y = .55; g.add(head);
    const grid = new T.Mesh(k.micGrid, k.gridM); grid.position.y = .55; g.add(grid);
    return g;
  }
  function thermo() {
    const k = kit(), g = new T.Group();
    const glass = new T.Mesh(k.glassG, k.glass); glass.position.y = .5; g.add(glass);
    g.add(new T.Mesh(k.bulbG, k.redM));
    const red = new T.Mesh(k.redG, k.redM); g.add(red); g.userData.red = red;
    g.userData.level = l => { red.scale.y = .9 * l; red.position.y = .12 + .45 * l; };
    return g;
  }
  function word(txt, col) {
    const k = kit(); const key = txt + col;
    if (!k.words[key]) {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const g = cv.getContext('2d');
      g.font = '92px ' + FD; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      let s = 92; while (g.measureText(txt).width > 470 && s > 30) { s -= 6; g.font = s + 'px ' + FD; }
      g.lineWidth = 14; g.strokeStyle = '#1b1b1b'; g.strokeText(txt, 256, 84); g.fillStyle = col; g.fillText(txt, 256, 84);
      const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; k.words[key] = new T.SpriteMaterial({ map: t, depthTest: false, transparent: true });
    }
    const sp = new T.Sprite(k.words[key]); sp.scale.set(2.3, .72, 1); sp.renderOrder = 10; sp.visible = false; return sp;
  }
  // pop a word in and out between u0 and u1
  function popWord(sp, u, u0, u1) { const on = u >= u0 && u <= u1; sp.visible = on; if (!on) return; const k = seg(u, u0, u0 + .06), o = seg(u, u1 - .05, u1); sp.scale.set(2.3 * back(k) * (1 - o), .72 * back(k) * (1 - o), 1); }
  const rr = (s => () => (s = (s * 16807) % 2147483647) / 2147483647);

  // each emote: d = seconds; setup(props, top) returns state; frame(u, st, pose, dt) poses and moves props
  const LIST = [
    {
      id: 'rain', name: 'Make It Rain', blurb: 'Collected a big rent', d: 2.9,
      setup(P, top) {
        const k = kit(), r = rr(5), bills = [];
        for (let i = 0; i < 16; i++) { const m = new T.Mesh(k.billGeo, k.billMats); m.visible = false; P.add(m); const a = -1.4 + i * (2.8 / 15); bills.push({ m, p: new T.Vector3(), v: new T.Vector3(), spin: new T.Vector3(r() * 6 - 3, r() * 4 - 2, r() * 6 - 3), a, r: r(), down: 0 }); }
        const w = word('CHA-CHING', '#f4c860'); w.position.set(0, top + 1.1, .2); P.add(w);
        return { bills, w, top, go: false };
      },
      frame(u, st, pose, dt) {
        const sq = seg(u, 0, .14), jp = seg(u, .14, .32);
        if (u < .14) { pose.sy = 1 - .18 * sq; pose.sx = 1 + .1 * sq; }
        else if (u < .32) { pose.sy = .82 + .18 * jp + .3 * Math.sin(jp * Math.PI); pose.sx = 1.1 - .1 * jp - .06 * Math.sin(jp * Math.PI); }
        pose.y = u < .32 ? .5 * Math.sin(jp * Math.PI) : Math.abs(Math.sin((u - .32) * 18)) * .22 * (1 - seg(u, .6, .85));
        pose.ry = u > .32 ? Math.sin((u - .32) * 9) * .4 * (1 - seg(u, .7, .9)) : 0;
        if (!st.go && u >= .16) { st.go = true; st.bills.forEach(b => { b.m.visible = true; b.p.set(Math.sin(b.a) * .4, st.top * .6, -.35); b.v.set(Math.sin(b.a) * 1.7, 4.2 + b.r * 2.6, -.4 + b.r * 1.9); }); }
        if (st.go) st.bills.forEach(b => {
          if (b.p.y > .02) {
            b.v.y -= 7.5 * dt; if (b.v.y < -1.3) b.v.y = -1.3;            // flutter: falls slowly once past the top
            b.v.x *= .985; b.v.z *= .985;
            b.p.addScaledVector(b.v, dt); b.p.x += Math.sin(u * 30 + b.a * 3) * .012;
            b.m.rotation.x += b.spin.x * dt; b.m.rotation.y += b.spin.y * dt; b.m.rotation.z += b.spin.z * dt;
            if (b.p.y <= .02) { b.p.y = .02; b.down = 1; }
          } else { b.m.rotation.x *= .8; b.m.rotation.z *= .8; }
          b.m.position.copy(b.p); const f = 1 - seg(u, .9, 1); b.m.scale.setScalar(Math.max(.01, f));
        });
        popWord(st.w, u, .52, .92);
      },
    },
    {
      id: 'clap', name: 'Slow Clap', blurb: 'For someone else’s great play', d: 3.6,
      setup(P, top) {
        const a = hand(), b = hand(); a.rotation.set(0, -Math.PI / 2, 0); b.rotation.set(0, Math.PI / 2, 0); P.add(a, b);
        const w1 = word('CLAP', '#ffffff'), w2 = word('CLAP', '#ffffff'), w3 = word('CLAP!', '#f4c860'), dots = word('. . .', '#ffffff');
        w1.position.set(1.2, top + 1.1, .2); w2.position.set(-1.2, top + 1.2, .2); w3.position.set(0, top + 1.6, .2); dots.position.set(0, top + 1.45, .2); P.add(w1, w2, w3, dots);
        return { a, b, top, w1, w2, w3, dots };
      },
      frame(u, st, pose) {
        const C = [[.22, .2], [.42, .2], [.84, .32]];
        const hit = Math.max(...C.map(c => gs(u, c[0], .05)));
        const x = .85 - .63 * hit;
        const s = back(seg(u, 0, .1)) * (1 - seg(u, .94, 1));
        [st.a, st.b].forEach((h, i) => { const sd = i ? 1 : -1; h.position.set(sd * x, st.top + .6 + hit * .05, .25); h.scale.setScalar(Math.max(.01, s)); h.rotation.z = sd * -.25 * (1 - hit); });
        pose.rx = C.reduce((t, c) => t + c[1] * gs(u, c[0] + .02, .05), 0); pose.y = -.08 * gs(u, .86, .05);
        popWord(st.w1, u, .2, .32); popWord(st.w2, u, .4, .52); popWord(st.dots, u, .54, .76); popWord(st.w3, u, .82, .97);
      },
    },
    {
      id: 'nope', name: 'Not Today', blurb: 'Right after playing a Nope!', d: 2.7,
      setup(P, top) { const s = sign(); P.add(s); return { s, top }; },
      frame(u, st, pose) {
        const k = seg(u, 0, .22), e = back(k), sh = seg(u, .28, .84);
        const s = Math.sin(sh * Math.PI * 4) * (sh > 0 && sh < 1 ? 1 : 0);
        const out = seg(u, .86, 1);
        st.s.position.set(1.6 * (1 - e) - .15 * s, st.top + .7 + .05 * e + out * .8, .25);
        st.s.rotation.set(0, out * Math.PI * 1.5, -.9 * (1 - e) + .12 * s);
        st.s.scale.setScalar(Math.max(.01, (k > 0 ? 1 : 0) * (1 - out)));
        pose.y = .1 * gs(u, .24, .05); pose.rz = .22 * s; pose.ry = -.35 * s;
      },
    },
    {
      id: 'mic', name: 'Mic Drop', blurb: 'A takeover, or the winning card', d: 3.0,
      setup(P, top) { const m = mic(); P.add(m); const w = word('BOOM', '#f4c860'), w2 = word('*mic drop*', '#ffffff'); w.position.set(1.3, 1.25, 1); w2.position.set(0, top + 1.05, .2); P.add(w, w2); return { m, w, w2, top }; },
      frame(u, st, pose) {
        const m = st.m, ap = back(seg(u, 0, .12)), fall = seg(u, .32, .48), bo = seg(u, .48, .6), roll = sm(seg(u, .6, .8)), fade = seg(u, .92, 1);
        if (u < .32) { m.position.set(.9, st.top + .5 + Math.sin(u * 20) * .03, .5); m.rotation.set(0, 0, .15); }
        else if (u < .48) { const f = fall * fall; m.position.set(.9 + .3 * f, st.top + .5 - (st.top + .15) * f, .5 + .5 * f); m.rotation.set(.3 * f, 0, .15 + 1.15 * f); }
        else { m.position.set(1.2 + .15 * roll, (.35 + .45 * Math.sin(bo * Math.PI) * (u < .6 ? 1 : 0)) * (1 - roll) + .12 * roll, 1 + .1 * roll); m.rotation.set(.3 * (1 - roll), .6 * roll, 1.3 + (Math.PI / 2 - 1.3) * roll); }
        m.scale.setScalar(Math.max(.01, ap * (1 - fade)));
        const lean = sm(seg(u, .5, .62)) * (1 - sm(seg(u, .88, 1)));
        pose.rx = -.12 * seg(u, .32, .48) * (u < .5 ? 1 : 0) - .35 * lean; pose.ry = -.3 * lean; pose.y = .05 * lean;
        popWord(st.w, u, .48, .74); popWord(st.w2, u, .74, .94);
      },
    },
    {
      id: 'sweat', name: 'Sweating', blurb: 'One set away from losing', d: 3.3,
      setup(P, top) {
        const k = kit(), th = thermo(); th.position.set(.95, top - .1, -.2); th.rotation.z = -.2; P.add(th);
        const drops = []; const r = rr(9);
        for (let i = 0; i < 12; i++) { const d = new T.Mesh(k.dropG, k.water); d.scale.set(1, 1.5, 1); d.visible = false; P.add(d); drops.push({ m: d, t0: .24 + i * .042, a: -2.6 + r() * 2.2 + (i % 2 ? Math.PI * 0 : 0), sd: i % 2 ? 1 : -1, p: new T.Vector3(), v: new T.Vector3(), on: false }); }
        const pu = new T.Mesh(k.puddleG, k.puddleM); pu.rotation.x = -Math.PI / 2; pu.position.set(.2, .02, .9); pu.scale.setScalar(.01); P.add(pu);
        const w = word('GULP', '#7fd6ff'); w.position.set(-1.1, top + .7, .3); P.add(w);
        return { th, drops, pu, w, top };
      },
      frame(u, st, pose, dt) {
        const lv = .25 + .75 * seg(u, .04, .7); st.th.userData.level(lv);
        const sink = sm(seg(u, .7, .84)) * (1 - sm(seg(u, .92, 1)));
        st.th.position.y = st.top - .1 - .35 * sink; st.th.scale.setScalar(Math.max(.01, back(seg(u, 0, .1)) * (1 - seg(u, .93, 1))));
        const amp = (.05 + .07 * seg(u, .2, .65)) * (u > .12 && u < .72 ? 1 : 0);
        pose.rz = Math.sin(u * (60 + 80 * u)) * amp; pose.sx = 1 - .03 * (amp > 0) + .06 * sink; pose.y = -.35 * sink; pose.sy = 1 - .15 * sink;
        st.drops.forEach(d => {
          if (!d.on && u >= d.t0 && u < .8) { d.on = true; d.m.visible = true; d.p.set(d.sd * (.35 + Math.random() * .3), st.top - .3 - Math.random() * .4, .35); d.v.set(d.sd * (1 + Math.random() * 1.2), 1.6 + Math.random() * 1.2, .4 + Math.random() * .6); }
          if (!d.on) return;
          d.v.y -= 9 * dt; d.p.addScaledVector(d.v, dt);
          if (d.p.y < .03) { d.m.visible = false; }
          d.m.position.copy(d.p); d.m.rotation.z = Math.atan2(d.v.y, d.v.x) + Math.PI / 2;
        });
        st.pu.scale.setScalar(Math.max(.01, sm(seg(u, .66, .86)) * (1 - seg(u, .92, 1))));
        popWord(st.w, u, .5, .74);
      },
    },
  ];
  const byId = id => LIST.find(e => e.id === id) || null;
  /** Starts an emote on an avatar. props: a group in the avatar's own space; pose: a group the body sits in. */
  function start(id, props, pose, top, t) {   // an entry with own: 1 (moves.js) owns its props and particles
    const E = byId(id); if (!E) return null;
    const P = new T.Group(); props.add(P);
    const st = E.setup(P, top || 3); let last = t; if (E.own) KIT.bake(P);
    const po = { x: 0, y: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1 };
    const apply = () => { pose.position.set(po.x, po.y, 0); pose.rotation.set(po.rx, po.ry, po.rz); pose.scale.set(po.sx, po.sy, po.sx); };
    return {
      id, update(now) {
        const u = (now - t) / E.d, dt = Math.min(.05, Math.max(0, now - last)); last = now;
        if (u >= 1) { this.stop(); return false; }
        Object.assign(po, { x: 0, y: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1 }); E.frame(Math.max(0, u), st, po, dt); if (st.fx) st.fx.forEach(f => f.tick(now - t)); apply(); return true;
      },
      stop() { props.remove(P); if (E.own) KIT.dispose(P); Object.assign(po, { x: 0, y: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1 }); apply(); },
    };
  }
  window.EMOTES = { LIST, byId, start, parts: { hand, word, popWord } };
})();

/* Deal Estate — nameplates (the `nameplate` content kind). The badge that floats over each seat's avatar with the
   player's name. Each style is drawn in code on a 512×128 canvas; scene.js puts it on a sprite, the Locker shows it.
   The player's color dot is always there, and the seat whose turn it is gets a gold glow on any style. */
(function () {
  'use strict';
  const FD = '"Lilita One", "Arial Black", sans-serif';
  const W = 512, H = 128;
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  // fit the name in the space left, shrinking the font for long names
  function name(g, txt, x, maxW, size, fill, o) {
    o = o || {}; let s = size; g.font = s + 'px ' + (o.font || FD);
    while (s > 22 && g.measureText(txt).width > maxW) { s -= 2; g.font = s + 'px ' + (o.font || FD); }
    g.textBaseline = 'middle'; g.textAlign = o.center ? 'center' : 'left';
    const y = o.y == null ? 66 : o.y;
    if (o.shadow) { g.save(); g.shadowColor = o.shadow; g.shadowBlur = o.blur || 14; g.fillStyle = fill; g.fillText(txt, x, y); g.restore(); }
    if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.sw || 8; g.strokeStyle = o.stroke; g.strokeText(txt, x, y); }
    g.fillStyle = fill; g.fillText(txt, x, y);
  }
  function dot(g, x, y, r, col, ring) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); if (ring) { g.lineWidth = 4; g.strokeStyle = ring; g.stroke(); } }

  const LIST = [
    { id: 'default', name: 'Classic', blurb: 'The navy pill',
      draw(g, o) { rr(g, 8, 24, 496, 80, 40); g.fillStyle = o.active ? '#f4c860' : 'rgba(10,20,48,.86)'; g.fill(); dot(g, 56, 64, 22, o.col); name(g, o.text, 92, 396, 44, o.active ? '#1b1b1b' : '#fff'); } },
    { id: 'gold', name: 'Gold Bar', blurb: 'Your name stamped in a bullion bar',
      draw(g, o) {
        g.beginPath(); g.moveTo(40, 22); g.lineTo(472, 22); g.lineTo(504, 106); g.lineTo(8, 106); g.closePath();
        const gr = g.createLinearGradient(0, 22, 0, 106); gr.addColorStop(0, '#fff1b8'); gr.addColorStop(.35, '#f4c860'); gr.addColorStop(.7, '#c8901f'); gr.addColorStop(1, '#8a5a0c'); g.fillStyle = gr; g.fill();
        g.lineWidth = 4; g.strokeStyle = '#7a4c08'; g.stroke();
        g.beginPath(); g.moveTo(52, 30); g.lineTo(460, 30); g.lineTo(470, 52); g.lineTo(42, 52); g.closePath(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fill();
        dot(g, 62, 66, 20, o.col, '#7a4c08');
        name(g, o.text, 96, 380, 44, '#5a3606', { stroke: 'rgba(255,240,190,.7)', sw: 4, y: 68 });
      } },
    { id: 'neon', name: 'Neon', blurb: 'Glowing tubes after dark',
      draw(g, o) {
        rr(g, 10, 22, 492, 84, 42); g.fillStyle = 'rgba(14,6,30,.9)'; g.fill();
        g.save(); g.shadowColor = '#ff3fd8'; g.shadowBlur = 18; g.lineWidth = 6; g.strokeStyle = '#ff7be6'; rr(g, 16, 28, 480, 72, 36); g.stroke(); g.restore();
        g.save(); g.shadowColor = o.col; g.shadowBlur = 16; dot(g, 58, 64, 16, '#fff', o.col); g.restore();
        name(g, o.text, 92, 390, 44, '#e9fbff', { shadow: '#38e1ff', blur: 18 });
      } },
    { id: 'marquee', name: 'Marquee', blurb: 'Your name in lights, Broadway style',
      draw(g, o, t) {
        rr(g, 6, 18, 500, 92, 18); g.fillStyle = '#b3122c'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#f4c860'; g.stroke();
        rr(g, 26, 36, 460, 56, 10); g.fillStyle = '#2a0b12'; g.fill();
        for (let i = 0; i < 22; i++) { const x = 20 + i * 22.5; [26, 102].forEach((y, j) => { g.save(); g.shadowColor = '#ffe9a0'; g.shadowBlur = 8; dot(g, x, y, 4.5, (i + j) % 2 ? '#fff6d0' : '#ffd36a'); g.restore(); }); }
        dot(g, 56, 64, 16, o.col, '#f4c860');
        name(g, o.text.toUpperCase(), 84, 392, 38, '#fff6d0', { shadow: '#ffcf5a', blur: 10 });
      } },
    { id: 'street', name: 'Street Sign', blurb: 'Every property needs an address',
      draw(g, o) {
        rr(g, 8, 22, 496, 84, 12); g.fillStyle = '#0f6b3a'; g.fill(); rr(g, 16, 30, 480, 68, 8); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke();
        dot(g, 52, 64, 16, o.col, '#fff');
        g.font = '24px ' + FD; const ave = 'AVE', aw = g.measureText(ave).width;
        name(g, o.text, 80, 400 - aw - 14, 44, '#fff', { font: '"Arial Narrow", "Helvetica Neue", Arial, sans-serif', y: 66 });
        g.font = '24px ' + FD; g.textAlign = 'right'; g.fillStyle = '#fff'; g.fillText(ave, 484, 70);
      } },
    { id: 'bill', name: 'Big Bill', blurb: 'Printed on a $10M note',
      draw(g, o) {
        g.fillStyle = '#a9d39a'; g.fillRect(8, 20, 496, 88); g.lineWidth = 4; g.strokeStyle = '#2f6b33'; g.strokeRect(14, 26, 484, 76);
        g.setLineDash([3, 5]); g.strokeRect(22, 34, 468, 60); g.setLineDash([]);
        g.fillStyle = '#2f6b33'; g.font = '22px ' + FD; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText('10', 40, 46); g.fillText('10', 472, 86);
        g.beginPath(); g.arc(84, 64, 26, 0, 7); g.fillStyle = '#d7ecc9'; g.fill(); g.strokeStyle = '#2f6b33'; g.lineWidth = 3; g.stroke(); dot(g, 84, 64, 15, o.col);
        name(g, o.text, 124, 330, 42, '#1f4d24', { y: 66 });
      } },
    { id: 'tag', name: 'Price Tag', blurb: 'Priceless, obviously',
      draw(g, o) {
        g.beginPath(); g.moveTo(8, 64); g.lineTo(56, 20); g.lineTo(496, 20); g.quadraticCurveTo(504, 20, 504, 28); g.lineTo(504, 100); g.quadraticCurveTo(504, 108, 496, 108); g.lineTo(56, 108); g.closePath();
        g.fillStyle = '#f3dfb0'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#a77a3a'; g.stroke();
        g.beginPath(); g.arc(46, 64, 9, 0, 7); g.fillStyle = '#5b3d1a'; g.fill();
        dot(g, 92, 64, 17, o.col, '#a77a3a');
        name(g, o.text, 122, 370, 42, '#4a2f10', { y: 66 });
      } },
    { id: 'ribbon', name: 'Ribbon', blurb: 'First prize at the county fair',
      draw(g, o) {
        g.fillStyle = '#8f1e2a'; [[8, 40, 60, 40, 40, 64, 60, 88, 8, 88], [504, 40, 452, 40, 472, 64, 452, 88, 504, 88]].forEach(p => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); });
        g.fillStyle = '#5e121b'; g.beginPath(); g.moveTo(60, 88); g.lineTo(76, 100); g.lineTo(76, 88); g.fill(); g.beginPath(); g.moveTo(452, 88); g.lineTo(436, 100); g.lineTo(436, 88); g.fill();
        const gr = g.createLinearGradient(0, 24, 0, 100); gr.addColorStop(0, '#ef4a55'); gr.addColorStop(1, '#c0222f'); g.fillStyle = gr; g.fillRect(60, 24, 392, 76);
        g.lineWidth = 3; g.setLineDash([6, 5]); g.strokeStyle = 'rgba(255,230,200,.8)'; g.strokeRect(68, 32, 376, 60); g.setLineDash([]);
        dot(g, 100, 62, 15, o.col, '#fff');
        name(g, o.text, 126, 300, 40, '#fff', { stroke: '#7d121c', sw: 6, y: 64 });
      } },
    { id: 'diamond', name: 'Diamond', blurb: 'Ice cold, with sparkles',
      draw(g, o) {
        rr(g, 8, 22, 496, 84, 42); const gr = g.createLinearGradient(0, 22, 512, 106); gr.addColorStop(0, '#e9fbff'); gr.addColorStop(.4, '#9fdcff'); gr.addColorStop(.6, '#d7f4ff'); gr.addColorStop(1, '#6bb8f0'); g.fillStyle = gr; g.fill();
        g.lineWidth = 4; g.strokeStyle = '#ffffff'; g.stroke();
        g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.45)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(40 + i * 90, 22); g.lineTo(80 + i * 90, 22); g.lineTo(30 + i * 90, 106); g.lineTo(-10 + i * 90, 106); g.fill(); } g.restore();
        const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = i % 2 ? r * .3 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fillStyle = '#fff'; g.fill(); };
        star(470, 36, 12); star(488, 88, 8); star(30, 92, 8);
        dot(g, 56, 64, 18, o.col, '#fff');
        name(g, o.text, 88, 370, 44, '#143a5c', { stroke: 'rgba(255,255,255,.85)', sw: 5 });
      } },
  ];
  const byId = id => LIST.find(p => p.id === id) || LIST[0];
  /** A nameplate canvas. o: { text, col (CSS color), active (their turn), win } */
  function canvas(id, o, cv) {
    cv = cv || document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
    const p = byId(id), text = (o.text || 'Player') + (o.win ? ' ★' : '');
    const draw = (c, ox) => { c.save(); c.translate(W / 2, H / 2); c.scale(.92, .92); c.translate(-W / 2, -H / 2); try { p.draw(c, Object.assign({}, o, { text })); } catch (e) { if (!ox) console.warn('nameplate', id, e); } c.restore(); };
    if (o.active && p.id !== 'default') {
      // their turn: the plate's own outline glows gold (Classic keeps its gold fill)
      const off = document.createElement('canvas'); off.width = W; off.height = H; draw(off.getContext('2d'), 1);
      g.save(); g.shadowColor = '#ffd75e'; g.shadowBlur = 22; g.drawImage(off, 0, 0); g.drawImage(off, 0, 0); g.restore(); g.drawImage(off, 0, 0);
    } else draw(g);
    return cv;
  }
  window.PLATES = { LIST, byId, canvas, W, H, draw: { rr, name, dot } };
})();
