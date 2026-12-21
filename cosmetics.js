/* Deal Estate — cosmetics: the content catalog, the player's saved loadout, and the 3D builders for
   tables, dice, emotes and accessories. Everything here is cosmetic: it never changes a rule. Unknown or missing ids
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

  function noise(g, S, amt) { const img = g.getImageData(0, 0, S, S); for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - .5) * amt; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; } g.putImageData(img, 0, 0); }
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
      id: 'table.pool', name: 'Pool Party', blurb: 'A swimming pool with a float and one very calm duck',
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

  /** Builds a design's table as one group. aniso = the renderer's max anisotropy. Returns { group, light, tick(t) }. */
  function build(id, aniso) {
    const des = byId(id), grp = new T.Group(); grp.userData.id = des.id;
    const tex = cv => { const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso || 4; return t; };
    const mat = o => {
      const p = Object.assign({}, o); delete p.tube; delete p.y; delete p.canvas; delete p.repeat;
      if (o.canvas) { const t = tex(o.canvas()); t.wrapS = t.wrapT = T.RepeatWrapping; if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]); p.map = t; }
      return new T.MeshStandardMaterial(p);
    };
    const S = 1024, c = S / 2, cv = document.createElement('canvas'); cv.width = cv.height = S;
    let gcv = null; if (des.glow) { gcv = document.createElement('canvas'); gcv.width = gcv.height = S; }
    des.paint(cv.getContext('2d'), S, c, gcv && gcv.getContext('2d'));
    const wood = mat(des.wood);
    const top = new T.Mesh(new T.CylinderGeometry(9.6, 9.3, 0.6, 96), wood); top.position.y = -0.31; top.receiveShadow = true; top.castShadow = true; grp.add(top);
    const ped = new T.Mesh(new T.CylinderGeometry(1.4, 2.6, 2.6, 48), des.ped ? mat(des.ped) : wood); ped.position.y = -1.9; grp.add(ped);
    const ro = des.rim, rim = new T.Mesh(new T.TorusGeometry(9.45, ro.tube || 0.12, 16, 160), mat(ro));
    rim.rotation.x = Math.PI / 2; rim.position.y = ro.y || 0; rim.castShadow = !!ro.tube && ro.tube > .3; grp.add(rim);
    const fm = { map: tex(cv), roughness: .92 }; if (gcv) { fm.emissive = new T.Color('#ffffff'); fm.emissiveMap = tex(gcv); fm.emissiveIntensity = des.glow; }
    const felt = new T.Mesh(new T.CircleGeometry(9.2, 96), new T.MeshStandardMaterial(fm));
    felt.rotation.x = -Math.PI / 2; felt.position.y = 0.001; felt.receiveShadow = true; grp.add(felt);
    if (des.props) des.props(grp);
    const bobs = []; grp.traverse(o => { if (o.userData.bob) { o.userData.y0 = o.position.y; bobs.push(o); } });
    return {
      group: grp, light: des.light || '#ffb35c',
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
      const plates = new T.Group(); grp.add(plates); grp.userData.plates = plates;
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
    anim(t, grp) { const p = grp.userData.plates; if (p) p.rotation.y = -t * .08; },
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
  const envs = new WeakMap(), mats = new Map();
  const byId = id => DICE.LIST.find(d => d.id === id || d.id === 'dice.' + id) || DICE.LIST[0];
  // a small studio environment, only on the dice materials, so metal dice shine without relighting the table
  function env(R) {
    if (!R) return null; if (envs.has(R)) return envs.get(R);
    const es = new T.Scene(); es.background = new T.Color('#9aa6bd');
    [[0, 8, 0, '#ffffff', 6], [8, 2, 4, '#ffd9a0', 3], [-8, 3, -4, '#a0c8ff', 3]].forEach(([x, y, z, c, s]) => { const m = new T.Mesh(new T.PlaneGeometry(s, s), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); });
    let tx = null; try { const pm = new T.PMREMGenerator(R); tx = pm.fromScene(es, .04).texture; pm.dispose(); } catch (e) { tx = null; }
    envs.set(R, tx); return tx;
  }
  function materials(id, R) {
    const d = byId(id), key = d.id + (R ? '' : '-noenv');
    if (mats.has(key)) return mats.get(key);
    const e = d.mat && d.mat.metalness ? env(R) : null;
    const list = FACEV.map(v => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; d.face(cv.getContext('2d'), 256, v);
      const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      const o = Object.assign({ map: t }, d.mat); if (d.glow) { o.emissive = new T.Color('#ffffff'); o.emissiveMap = t; o.emissiveIntensity = d.glow * .55; }
      if (e) { o.envMap = e; o.envMapIntensity = 1.1; }
      return new T.MeshStandardMaterial(o);
    });
    mats.set(key, list); return list;
  }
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
  function start(id, props, pose, top, t) {
    const E = byId(id); if (!E) return null;
    const P = new T.Group(); props.add(P);
    const st = E.setup(P, top || 3); let last = t;
    const po = { y: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1 };
    const apply = () => { pose.position.y = po.y; pose.rotation.set(po.rx, po.ry, po.rz); pose.scale.set(po.sx, po.sy, po.sx); };
    return {
      id, update(now) {
        const u = (now - t) / E.d, dt = Math.min(.05, Math.max(0, now - last)); last = now;
        if (u >= 1) { this.stop(); return false; }
        Object.assign(po, { y: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1 }); E.frame(Math.max(0, u), st, po, dt); apply(); return true;
      },
      stop() { props.remove(P); Object.assign(po, { y: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1 }); apply(); },
    };
  }
  window.EMOTES = { LIST, byId, start };
})();

/* Deal Estate — accessories (the `hat`, `face` and `neck` content kinds). One item fits every avatar: each avatar
   in avatars.js marks three anchors (acc.hat, acc.face, acc.neck) and every item here is built once at unit size:
   a hat for a head 1 wide, glasses for eyes 1 apart, neckwear as a ring of radius 1. dress() snaps an item to its
   anchor and scales it. A built-in piece tagged userData.acc (the Duchess's pearls, Octavius's chain…) hides only
   while that slot is filled. Purely cosmetic; unknown ids are ignored, so an older build just shows the bare avatar. */
(function () {
  'use strict';
  const T = window.THREE, TAU = Math.PI * 2;
  const FD = '"Lilita One", "Arial Black", sans-serif';
  const M = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: .45 }, o || {}));
  const GOLD = () => M('#f4c860', { metalness: .9, roughness: .22 });
  const mesh = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; return m; };
  const texCache = {};
  function tex(key, w, h, draw) {
    if (texCache[key]) return texCache[key];
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return (texCache[key] = t);
  }
  const stripes = (key, cols, n, vertical) => tex(key, 256, 256, (g, w, h) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; if (vertical) g.fillRect(i * w / n, 0, w / n + 1, h); else g.fillRect(0, i * h / n, w, h / n + 1); } });
  const glyph = (key, ch, fg, bg, px) => tex(key, 256, 256, (g, w, h) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = fg; g.font = px + 'px ' + FD; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, w / 2, h / 2 + 10); });
  const lensMat = (c, o) => new T.MeshPhysicalMaterial(Object.assign({ color: c, roughness: .05, metalness: .2, clearcoat: 1, transparent: true, opacity: .88 }, o || {}));

  // ---------------- hats: base at y=0, sized for a head 1 wide ----------------
  const HATS = [
    { id: 'tophat', name: 'Top Hat', blurb: 'The landlord classic, gold band', build() {
      const g = new T.Group(), blk = M('#1d1b22', { roughness: .5 });
      g.add(mesh(new T.CylinderGeometry(.62, .62, .04, 32), blk, 0, .02, 0));
      g.add(mesh(new T.CylinderGeometry(.38, .36, .66, 32), blk, 0, .37, 0));
      g.add(mesh(new T.CylinderGeometry(.367, .367, .12, 32), GOLD(), 0, .1, 0));
      g.add(mesh(new T.BoxGeometry(.14, .14, .03), M('#d83a3f', { metalness: .3 }), 0, .1, .37));
      return g; } },
    { id: 'hard', name: 'Hard Hat', blurb: 'Under construction: one more hotel', build() {
      const g = new T.Group(), y = M('#ffc21a', { roughness: .35 });
      const d = mesh(new T.SphereGeometry(.46, 28, 12, 0, TAU, 0, Math.PI / 2), y); d.scale.set(1, .95, 1.05); g.add(d);
      const br = mesh(new T.CylinderGeometry(.54, .54, .03, 32), y, 0, .015, .06); br.scale.set(1, 1, 1.12); g.add(br);
      const r = mesh(new T.TorusGeometry(.44, .035, 8, 28, Math.PI), y); r.rotation.y = Math.PI / 2; g.add(r);
      const lab = mesh(new T.PlaneGeometry(.26, .12), new T.MeshBasicMaterial({ map: glyph('de', 'DE', '#1d1b22', '#ffc21a', 110), transparent: true }), 0, .2, .43); lab.rotation.x = -.45; g.add(lab);
      return g; } },
    { id: 'crown', name: 'Tycoon Crown', blurb: 'Own three full sets, act like it', build() {
      const g = new T.Group(), band = GOLD(); band.side = T.DoubleSide;
      g.add(mesh(new T.CylinderGeometry(.4, .38, .26, 32, 1, true), band, 0, .13, 0));
      const pt = GOLD();
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; g.add(mesh(new T.ConeGeometry(.09, .24, 10), pt, Math.sin(a) * .39, .37, Math.cos(a) * .39)); g.add(mesh(new T.SphereGeometry(.035, 8, 6), pt, Math.sin(a) * .39, .5, Math.cos(a) * .39)); }
      ['#d83a3f', '#2fb4ff', '#3bd46a'].forEach((c, i) => { const a = (i - 1) * .6; g.add(mesh(new T.SphereGeometry(.055, 12, 8), M(c, { roughness: .1, metalness: .2 }), Math.sin(a) * .405, .13, Math.cos(a) * .405)); });
      return g; } },
    { id: 'party', name: 'Party Cone', blurb: 'Block party, every turn', build() {
      const g = new T.Group();
      const c = mesh(new T.ConeGeometry(.3, .78, 28), M('#ffffff', { map: stripes('party', ['#2fb4ff', '#ffd23f', '#ff5fa2', '#7cf06a'], 8, true), roughness: .6 }), 0, .39, 0); c.rotation.z = .12; g.add(c);
      g.add(mesh(new T.SphereGeometry(.1, 14, 10), M('#ffffff', { roughness: .9 }), -.05, .8, 0));
      const r = mesh(new T.TorusGeometry(.3, .04, 8, 24), M('#ffd23f'), 0, .02, 0); r.rotation.x = Math.PI / 2; g.add(r);
      return g; } },
    { id: 'prop', name: 'Propeller Cap', blurb: 'Spins faster on your turn', build() {
      const g = new T.Group();
      ['#d83a3f', '#ffd23f', '#2fb4ff', '#3bd46a'].forEach((c, i) => g.add(mesh(new T.SphereGeometry(.44, 12, 10, i * TAU / 4, TAU / 4, 0, Math.PI / 2), M(c, { roughness: .55 }))));
      g.add(mesh(new T.CylinderGeometry(.42, .42, .025, 28, 1, false, -Math.PI / 2.4, Math.PI / 1.2), M('#d83a3f'), 0, .012, .12));
      g.add(mesh(new T.CylinderGeometry(.025, .025, .16, 8), M('#bbbbbb', { metalness: .8 }), 0, .5, 0));
      const p = new T.Group(); p.position.y = .58; g.add(p);
      [-1, 1].forEach(s => { const b = mesh(new T.BoxGeometry(.4, .015, .1), M(s > 0 ? '#ffd23f' : '#2fb4ff'), s * .21, 0, 0); b.rotation.x = s * .3; p.add(b); });
      p.add(mesh(new T.SphereGeometry(.045, 10, 8), M('#d83a3f')));
      let spin = .5, last = 0;
      g.userData.tick = (t, active) => { const dt = Math.min(.05, Math.max(0, t - last)); last = t; spin += dt * (active ? 18 : 2.5); p.rotation.y = spin; };
      return g; } },
    { id: 'baron', name: 'Land Baron', blurb: 'Ten-gallon hat, hundred-acre ego', build() {
      const g = new T.Group(), br = M('#8a5a2b', { roughness: .7 });
      const rim = mesh(new T.TorusGeometry(.52, .09, 10, 32), br, 0, .06, 0); rim.rotation.x = Math.PI / 2; rim.scale.set(1.05, 1.25, .5); g.add(rim);
      const disc = mesh(new T.CylinderGeometry(.58, .58, .03, 32), br, 0, .02, 0); disc.scale.set(1.05, 1, 1.25); g.add(disc);
      const cr = mesh(new T.SphereGeometry(.38, 24, 12), br, 0, .2, 0); cr.scale.set(1, .95, 1.1); g.add(cr);
      g.add(mesh(new T.BoxGeometry(.06, .2, .5), M('#6e4520', { roughness: .8 }), 0, .55, 0));
      const band = mesh(new T.CylinderGeometry(.385, .385, .07, 28), M('#1d1b22'), 0, .1, 0); band.scale.set(1, 1, 1.1); g.add(band);
      g.add(mesh(new T.SphereGeometry(.04, 10, 8), GOLD(), 0, .1, .43));
      return g; } },
  ];

  // ---------------- eyewear: lenses at x = ±.5 (eyes 1 apart), facing +z ----------------
  function arms(g, mat, x, len, th) { [-1, 1].forEach(s => g.add(mesh(new T.BoxGeometry(th, th, len), mat, s * x, .05, -len / 2))); }
  function heart() { const s = new T.Shape(); s.moveTo(0, -.32); s.bezierCurveTo(-.08, -.2, -.42, -.05, -.38, .15); s.bezierCurveTo(-.34, .36, -.06, .38, 0, .17); s.bezierCurveTo(.06, .38, .34, .36, .38, .15); s.bezierCurveTo(.42, -.05, .08, -.2, 0, -.32); return s; }
  const EYES = [
    { id: 'aviator', name: 'Aviators', blurb: 'Gold frames, mirrored lenses', build() {
      const g = new T.Group(), gd = GOLD(), ln = lensMat('#2e4a3a', { metalness: .7, roughness: .02 });
      [-1, 1].forEach(s => { const f = mesh(new T.TorusGeometry(.38, .04, 8, 32), gd, s * .5, 0, 0); f.scale.set(1.05, .88, 1); f.rotation.z = s * -.12; g.add(f);
        const l = mesh(new T.CircleGeometry(.37, 32), ln, s * .5, 0, -.005); l.scale.set(1.05, .88, 1); l.rotation.z = s * -.12; g.add(l); });
      const br = mesh(new T.CylinderGeometry(.025, .025, .26, 8), gd, 0, .24, 0); br.rotation.z = Math.PI / 2; g.add(br);
      arms(g, gd, .9, 1.1, .045); return g; } },
    { id: 'cash', name: 'Cha-Ching Shades', blurb: 'Dollar signs where your eyes were', build() {
      const g = new T.Group(), fr = M('#1d6b3a', { roughness: .3 }), t = glyph('cash', '$', '#f4c860', '#17432a', 230);
      const ln = new T.MeshStandardMaterial({ map: t, emissive: '#f4c860', emissiveMap: t, emissiveIntensity: .35, roughness: .15 });
      [-1, 1].forEach(s => { const rim = mesh(new T.CylinderGeometry(.42, .42, .08, 32), fr, s * .5, 0, -.02); rim.rotation.x = Math.PI / 2; g.add(rim); g.add(mesh(new T.CircleGeometry(.36, 32), ln, s * .5, 0, .025)); });
      g.add(mesh(new T.BoxGeometry(.2, .07, .06), fr, 0, .12, 0));
      arms(g, fr, .9, 1.1, .06); return g; } },
    { id: 'heart', name: 'Love This Deal', blurb: 'Heart lenses for a sweet trade', build() {
      const g = new T.Group(), fr = M('#ff3d8b', { roughness: .3 }), ln = lensMat('#ff9cc6', { opacity: .75 });
      const geo = new T.ExtrudeGeometry(heart(), { depth: .07, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2 }), lg = new T.ShapeGeometry(heart());
      [-1, 1].forEach(s => { const f = mesh(geo, fr, s * .5, 0, -.06); f.scale.set(1.25, 1.25, 1); g.add(f); g.add(mesh(lg, ln, s * .5, 0, .04)); });
      g.add(mesh(new T.BoxGeometry(.2, .06, .06), fr, 0, .14, 0));
      arms(g, fr, .95, 1.1, .055); return g; } },
    { id: '3d', name: 'Big Screen 3D', blurb: 'Red, blue and cinema-ready', build() {
      const g = new T.Group(), w = M('#fbfbf6', { roughness: .6 });
      const s = new T.Shape(); s.moveTo(-1, -.4); s.lineTo(1, -.4); s.lineTo(1, .42); s.lineTo(-1, .42); s.lineTo(-1, -.4);
      [-1, 1].forEach(k => { const h = new T.Path(), cx = k * .5; h.moveTo(cx - .36, -.3); h.lineTo(cx + .36, -.3); h.lineTo(cx + .36, .3); h.lineTo(cx - .36, .3); h.lineTo(cx - .36, -.3); s.holes.push(h); });
      g.add(mesh(new T.ExtrudeGeometry(s, { depth: .05, bevelEnabled: false }), w, 0, 0, -.03));
      [['#ff2b3b', -1], ['#22d3ff', 1]].forEach(([c, k]) => g.add(mesh(new T.PlaneGeometry(.72, .6), lensMat(c, { opacity: .72 }), k * .5, 0, 0)));
      arms(g, w, .98, 1.1, .06); return g; } },
    { id: 'pixel', name: 'Pixel Shades', blurb: 'Drop them on after a takeover', build() {
      const g = new T.Group(), b = M('#0e0e12', { roughness: .4 }), wh = M('#ffffff', { roughness: .4 }), P = .13, box = new T.BoxGeometry(P, P, .07);
      ['XXXXXXXXXXXXXXX', 'XWXXXXX.XWXXXXX', '.XXXXX...XXXXX.', '..XXX.....XXX..'].forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') g.add(mesh(box, c === 'W' ? wh : b, (x - 7) * P * .96, .2 - y * P, 0)); }));
      arms(g, b, .93, 1.1, .07); return g; } },
    { id: 'specs', name: 'Bookkeeper Specs', blurb: 'For counting rent to the last million', build() {
      const g = new T.Group(), fr = M('#3a2416', { roughness: .35 }), ln = lensMat('#dff3ff', { opacity: .28 });
      [-1, 1].forEach(s => { g.add(mesh(new T.TorusGeometry(.36, .075, 10, 32), fr, s * .5, 0, 0)); g.add(mesh(new T.CircleGeometry(.34, 28), ln, s * .5, 0, 0)); });
      g.add(mesh(new T.TorusGeometry(.12, .04, 8, 14, Math.PI), fr, 0, .06, 0));
      arms(g, fr, .88, 1.1, .06);
      const ch = mesh(new T.TorusGeometry(.6, .012, 6, 32, Math.PI), GOLD(), 0, -.05, -.25); ch.rotation.set(-1.1, 0, Math.PI); ch.scale.set(1.45, 1, 1); g.add(ch);
      return g; } },
  ];

  // ---------------- neckwear: a flat ring of radius 1, front at +z; `front` holds what hangs from the front ----------------
  function ring(n, fn) { for (let i = 0; i < n; i++) { const a = i / n * TAU; fn(Math.sin(a), Math.cos(a), a, i); } }
  function front(g, o) { const f = new T.Group(); f.position.set(0, 0, 1); f.rotation.x = -o.dip; f.scale.setScalar(o.pend || 1); g.add(f); return f; }
  function band(g, color, tube) { const t = mesh(new T.TorusGeometry(1, tube, 6, 48), M(color, { roughness: .6 })); t.rotation.x = Math.PI / 2; g.add(t); }
  const NECK = [
    { id: 'chain', name: 'Big Money Chain', blurb: 'Chunky gold, a $ the size of a hotel', build(o) {
      const g = new T.Group(), gd = GOLD(), link = new T.TorusGeometry(.08, .03, 6, 12);
      ring(34, (x, z, a, i) => { const l = mesh(link, gd, x, 0, z); l.rotation.order = 'YXZ'; l.rotation.y = a; l.rotation.x = i % 2 ? Math.PI / 2 : 0; l.scale.set(1.45, 1, 1); g.add(l); });
      const f = front(g, o);
      const d = mesh(new T.CylinderGeometry(.34, .34, .07, 32), gd, 0, -.42, .08); d.rotation.x = Math.PI / 2; f.add(d);
      f.add(mesh(new T.CircleGeometry(.29, 28), new T.MeshStandardMaterial({ map: glyph('chain', '$', '#8a5a10', '#f4c860', 220), metalness: .6, roughness: .3 }), 0, -.42, .12));
      f.add(mesh(new T.TorusGeometry(.08, .025, 8, 12), gd, 0, -.06, .06));
      return g; } },
    { id: 'bow', name: 'Bow Tie', blurb: 'Dressed up for the auction', build(o) {
      const g = new T.Group(), red = M('#d83a3f', { roughness: .4 }), f = front(g, o);
      [-1, 1].forEach(s => { const c = mesh(new T.ConeGeometry(.24, .42, 4), red, s * .22, -.06, .05); c.rotation.z = s * Math.PI / 2; c.scale.set(1, 1, .45); f.add(c); });
      const k = mesh(new T.SphereGeometry(.1, 14, 10), M('#a8242a'), 0, -.06, .1); k.scale.set(1, 1, .7); f.add(k);
      band(g, '#a8242a', .03);
      return g; } },
    { id: 'lei', name: 'Pool Party Lei', blurb: 'Aloha, that’ll be 5M in rent', build() {
      const g = new T.Group(), cols = ['#ff5fa2', '#ffd23f', '#ffffff', '#ff8a3c', '#c58cff'].map(c => M(c, { roughness: .7 })), mid = M('#ffcf3a'), pet = new T.SphereGeometry(.09, 8, 6), dot = new T.SphereGeometry(.05, 8, 6);
      ring(22, (x, z, a, i) => { const fl = new T.Group(); fl.position.set(x * 1.02, (i % 2) * .03, z * 1.02); fl.rotation.y = a;
        for (let p = 0; p < 5; p++) { const pa = p / 5 * TAU; const pe = mesh(pet, cols[i % cols.length], Math.cos(pa) * .09, Math.sin(pa) * .09, 0); pe.scale.set(1, 1, .5); fl.add(pe); }
        fl.add(mesh(dot, mid, 0, 0, .04)); fl.rotation.x = -Math.PI / 2 + .9; g.add(fl); });
      return g; } },
    { id: 'scarf', name: 'Cozy Scarf', blurb: 'Free Parking gets chilly', build(o) {
      const g = new T.Group(), t = stripes('scarf', ['#d83a3f', '#fff3dc'], 10, true);
      t.wrapS = T.RepeatWrapping; t.repeat.set(4, 1);
      const r = mesh(new T.TorusGeometry(1, .22, 12, 40), M('#ffffff', { map: t, roughness: .95 })); r.rotation.x = Math.PI / 2; r.scale.set(1, 1, 1.15); g.add(r);
      const f = front(g, o);
      const tail = mesh(new T.BoxGeometry(.34, .8, .1), M('#ffffff', { map: stripes('scarf2', ['#d83a3f', '#fff3dc'], 8, false), roughness: .95 }), .3, -.38, .14); tail.rotation.z = .18; f.add(tail);
      return g; } },
    { id: 'keys', name: 'Keys to the City', blurb: 'One giant key, every door on the board', build(o) {
      const g = new T.Group(), gd = GOLD(); band(g, '#2a6fdb', .03);
      const f = front(g, o), k = new T.Group(); k.position.set(0, -.25, .12); k.rotation.z = .5; k.scale.setScalar(1.5); f.add(k);
      k.add(mesh(new T.TorusGeometry(.16, .055, 10, 20), gd));
      k.add(mesh(new T.BoxGeometry(.08, .62, .06), gd, 0, -.46, 0));
      k.add(mesh(new T.BoxGeometry(.16, .07, .06), gd, .1, -.66, 0)); k.add(mesh(new T.BoxGeometry(.12, .07, .06), gd, .08, -.52, 0));
      return g; } },
    { id: 'medal', name: 'Rent Champ Medal', blurb: 'First place in collecting', build(o) {
      const g = new T.Group(); band(g, '#2a6fdb', .05);
      const f = front(g, o);
      [-1, 1].forEach(s => { const r = mesh(new T.BoxGeometry(.13, .42, .03), M(s > 0 ? '#2a6fdb' : '#d83a3f', { roughness: .6 }), s * .085, -.15, .04); r.rotation.z = s * .38; f.add(r); });
      const d = mesh(new T.CylinderGeometry(.27, .27, .07, 32), GOLD(), 0, -.56, .05); d.rotation.x = Math.PI / 2; f.add(d);
      f.add(mesh(new T.CircleGeometry(.22, 28), new T.MeshStandardMaterial({ map: glyph('medal', '1', '#8a5a10', '#f4c860', 210), metalness: .5, roughness: .3 }), 0, -.56, .09));
      return g; } },
  ];

  const SLOTS = { hat: HATS, face: EYES, neck: NECK };
  const byId = (slot, id) => (SLOTS[slot] || []).find(x => x.id === id) || null;
  const key = fit => fit ? ['hat', 'face', 'neck'].map(s => byId(s, fit[s]) ? fit[s] : '').join('|') : '||';
  // put the fit on an avatar's group g. parts: the avatar's moving parts an anchor rides on (parts.hat, parts.face)
  function dress(g, def, parts, fit) {
    const A = def.acc, objs = [], ticks = [];
    fit = fit || {};
    g.traverse(o => { if (o.userData.acc) o.visible = !byId(o.userData.acc, fit[o.userData.acc]); });
    if (A) ['hat', 'face', 'neck'].forEach(slot => {
      const it = byId(slot, fit[slot]); if (!it) return;
      const a = A[slot], o = slot === 'neck' ? it.build({ dip: a.dip, pend: a.pend }) : it.build();
      const p = slot === 'neck' ? g : (parts[slot] || g), rest = p === g ? new T.Vector3() : (p.userData.rest || p.position), ps = p === g ? new T.Vector3(1, 1, 1) : p.scale;
      const sz = slot === 'hat' ? a.w : slot === 'face' ? a.s : a.r;
      o.position.set((0 - rest.x) / ps.x, (a.y - rest.y) / ps.y, (a.z - rest.z) / ps.z);
      o.scale.set(sz / ps.x, sz / ps.y, sz / ps.z);
      o.rotation.x = slot === 'hat' ? a.tilt : slot === 'neck' ? a.dip : 0;
      o.userData.accItem = slot; p.add(o); objs.push(o);
      o.traverse(m => { if (m.userData.tick) ticks.push(m.userData.tick); });
    });
    return {
      tick(t, active) { for (let i = 0; i < ticks.length; i++) ticks[i](t, active); },
      remove() { objs.forEach(o => { o.parent && o.parent.remove(o); o.traverse(m => { if (m.geometry) m.geometry.dispose(); }); }); g.traverse(o => { if (o.userData.acc) o.visible = true; }); },
    };
  }
  window.ACCESSORIES = { HATS, EYES, NECK, SLOTS, byId, key, dress };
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
    const y = o.y || 66;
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
  window.PLATES = { LIST, byId, canvas, W, H };
})();

// ---------- catalog and loadout ----------
(function () {
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  const slug = id => String(id).split('.').pop();
  // every kind the locker shows; `soon` kinds are placeholders for planned content
  const KINDS = [
    { k: 'avatar', sec: 'me', name: 'Avatar' }, { k: 'color', sec: 'me', name: 'Color' },
    { k: 'accessory', sec: 'me', name: 'Accessory' }, { k: 'nameplate', sec: 'me', name: 'Nameplate' },
    { k: 'emote', sec: 'moves', name: 'Emote wheel' }, { k: 'victory', sec: 'moves', name: 'Victory screen' }, { k: 'reaction', sec: 'moves', name: 'Reactions', soon: 'Cheer, sad…' },
    { k: 'table', sec: 'table', name: 'Table' }, { k: 'dice', sec: 'table', name: 'Dice' }, { k: 'cardback', sec: 'table', name: 'Card back', soon: 'Patterns, foil' },
    { k: 'buildings', sec: 'table', name: 'Buildings', soon: 'Houses, hotels' }, { k: 'skyline', sec: 'table', name: 'Skyline', soon: 'Sunset, snow…' }, { k: 'celebration', sec: 'table', name: 'Celebration', soon: 'Burst, coins' },
    { k: 'sounds', sec: 'sound', name: 'Sounds', soon: 'Sound packs' }, { k: 'quickchat', sec: 'sound', name: 'Quick chat', soon: 'Phrase packs' }, { k: 'cardfinish', sec: 'sound', name: 'Card finish', soon: 'Foil, gold' },
  ];
  const SECS = [{ s: 'me', name: 'Me', note: 'seen by everyone' }, { s: 'moves', name: 'Moves', note: 'emotes and wins' }, { s: 'table', name: 'Table', note: 'table is used when you host' }, { s: 'sound', name: 'Sound & chat', note: 'coming soon' }];
  const TORDER = ['default', 'money', 'pizza', 'sushi', 'pool'];
  const NONE = { id: 'none', name: 'None', blurb: 'Leave this slot empty' };
  const ACC = ['hat', 'face', 'neck'];
  const ITEMS = {
    table: TORDER.map(s => TABLES.byId(s)).map(t => ({ id: slug(t.id), name: t.name, blurb: t.blurb })),
    dice: DICE.LIST.map(d => ({ id: slug(d.id), name: d.name, blurb: d.blurb })),
    emote: EMOTES.LIST.map(e => ({ id: e.id, name: e.name, blurb: e.blurb })),
    // accessory slots: 'none' leaves the slot empty
    hat: [NONE].concat(ACCESSORIES.HATS.map(a => ({ id: a.id, name: a.name, blurb: a.blurb }))),
    face: [NONE].concat(ACCESSORIES.EYES.map(a => ({ id: a.id, name: a.name, blurb: a.blurb }))),
    neck: [NONE].concat(ACCESSORIES.NECK.map(a => ({ id: a.id, name: a.name, blurb: a.blurb }))),
    nameplate: PLATES.LIST.map(p => ({ id: p.id, name: p.name, blurb: p.blurb })),
    victory: [
      { id: 'default', name: 'Classic', blurb: 'Today’s win screen' },
      { id: 'sold', name: 'SOLD!', blurb: 'Going once, going twice… stamped' },
      { id: 'hr', name: 'Home Run!', blurb: 'Night game, LED scoreboard, fireworks' },
      { id: 'ph', name: 'Penthouse', blurb: 'Brass doors open on the top floor' },
      { id: 'bp', name: 'Block Party', blurb: 'Spray paint and string lights' },
      { id: 'hs', name: 'Home Sweet Home', blurb: 'Cross-stitched and framed' },
    ],
  };
  // Some looks are earned by playing. Progress comes from this device's stats (stats.js), which the account backs up.
  // Anything already equipped stays equipped. Add ?unlockall=1 to the page address to try everything (testing).
  const UNLOCK = {
    victory: { sold: ['wins', 1], hr: ['wins', 5], ph: ['wins', 15], bp: ['people', 3], hs: ['games', 25] },
    dice: { gold: ['wins', 3], cash: ['rent', 100], neon: ['nopes', 10], disco: ['games', 40] },
    hat: { tophat: ['games', 10], crown: ['wins', 10], baron: ['hard', 3] },
    neck: { chain: ['wins', 8], medal: ['rent', 250] },
    nameplate: { gold: ['wins', 5], marquee: ['steals', 15], diamond: ['wins', 20] },
  };
  const GOAL = { wins: n => 'Win ' + n + (n === 1 ? ' game' : ' games'), people: n => 'Win ' + n + ' games with other people', hard: n => 'Beat Hard bots ' + n + ' times',
    games: n => 'Play ' + n + ' games', rent: n => 'Collect $' + n + 'M in total', steals: n => 'Steal ' + n + ' properties', nopes: n => 'Play ' + n + ' Nope! cards' };
  let prog = null, progAt = 0;
  function progress() {
    if (prog && Date.now() - progAt < 2000) return prog;
    const g = (window.STATS && STATS.all ? STATS.all() : []).filter(x => x.r !== 'nc'), wins = g.filter(x => x.r === 'win'), sum = k => g.reduce((t, x) => t + (x[k] | 0), 0);
    prog = { games: g.length, wins: wins.length, people: wins.filter(x => x.m !== 'bots').length, hard: wins.filter(x => x.m === 'bots' && x.lv === 2).length, rent: sum('ri'), steals: sum('st'), nopes: sum('np') };
    progAt = Date.now(); return prog;
  }
  const allOpen = /[?&]unlockall=1/.test(location.search);
  // null when the look is free to use (always, by playing, or because the owner gave this account every item), else { goal, have, need }
  function lockOf(k, id) {
    const u = !allOpen && UNLOCK[k] && UNLOCK[k][id]; if (!u || (window.SOCIAL && SOCIAL.allItems && SOCIAL.allItems())) return null;
    const have = progress()[u[0]] || 0; if (have >= u[1]) return null;
    return { goal: GOAL[u[0]](u[1]), have, need: u[1] };
  }
  const DEF = { table: 'default', dice: 'ivory', victory: 'default', nameplate: 'default', hat: 'none', face: 'none', neck: 'none' };
  const valid = (k, id) => !!(ITEMS[k] && ITEMS[k].some(i => i.id === id));
  const clean = (k, id) => valid(k, id) ? id : DEF[k];
  const WHEEL = 8;
  const cleanWheel = w => { const out = []; for (let i = 0; i < WHEEL; i++) { const id = Array.isArray(w) ? w[i] : null; out.push(valid('emote', id) && !out.includes(id) ? id : null); } return out; };
  function load() {
    let o = {}; try { o = JSON.parse(ls.get('de-loadout') || '{}') || {}; } catch (e) { o = {}; }
    const L = { table: clean('table', o.table), dice: clean('dice', o.dice), victory: clean('victory', o.victory), nameplate: clean('nameplate', o.nameplate), hat: clean('hat', o.hat), face: clean('face', o.face), neck: clean('neck', o.neck), wheel: o.wheel ? cleanWheel(o.wheel) : ['rain', 'clap', 'nope', 'mic', 'sweat', null, null, null], looks: Array.isArray(o.looks) ? o.looks.slice(0, 3) : [], look: typeof o.look === 'number' ? o.look : -1 };
    return L;
  }
  let L = load();
  const save = () => ls.set('de-loadout', JSON.stringify(L));
  let seen; try { seen = new Set(JSON.parse(ls.get('de-seen') || '[]')); } catch (e) { seen = new Set(); }
  const isNew = (k, id) => !!ITEMS[k] && id !== DEF[k] && !seen.has(k + '.' + id);
  const LOADOUT = {
    KINDS, SECS, ITEMS, DEF, WHEEL, valid, clean, cleanWheel,
    get: k => k === 'wheel' ? L.wheel.slice() : L[k],
    set(k, v) { if (k === 'wheel') L.wheel = cleanWheel(v); else { if (lockOf(k, v) && L[k] !== v) return false; L[k] = clean(k, v); } L.look = -1; save(); return true; },
    lockOf, progress, UNLOCK,
    all: () => JSON.parse(JSON.stringify(L)),
    looks: () => L.looks.slice(), look: () => L.look,
    saveLook(i, extra) { const lk = Object.assign({ table: L.table, dice: L.dice, victory: L.victory, nameplate: L.nameplate, hat: L.hat, face: L.face, neck: L.neck, wheel: L.wheel.slice() }, extra || {}); if (i == null || i < 0 || i >= L.looks.length) { if (L.looks.length >= 3) L.looks.shift(); L.looks.push(lk); L.look = L.looks.length - 1; } else { L.looks[i] = lk; L.look = i; } save(); return L.look; },
    useLook(i) { const lk = L.looks[i]; if (!lk) return null; L.table = clean('table', lk.table); L.dice = clean('dice', lk.dice); L.victory = clean('victory', lk.victory); L.nameplate = clean('nameplate', lk.nameplate); L.wheel = cleanWheel(lk.wheel); ACC.forEach(k => { L[k] = clean(k, lk[k]); }); L.look = i; save(); return lk; },
    isNew, kindNew: k => (ITEMS[k] || []).some(i => isNew(k, i.id)), anyNew: () => Object.keys(ITEMS).some(k => (ITEMS[k] || []).some(i => isNew(k, i.id))),
    markSeen(k, id) { const key = k + '.' + id; if (seen.has(key)) return; seen.add(key); ls.set('de-seen', JSON.stringify([...seen])); },
    ACC,
    // the player's accessories as { hat, face, neck }
    fit: () => ({ hat: L.hat, face: L.face, neck: L.neck }),
    // wire form of a fit, [hat, face, neck], and back; anything unknown becomes an empty slot
    cleanAc: a => ACC.map((k, i) => clean(k, Array.isArray(a) ? a[i] : null)),
    fitOf: a => { const c = Array.isArray(a) ? a : []; return { hat: c[0], face: c[1], neck: c[2] }; },
    // what the room sees: the seat's dice, victory screen, accessories and nameplate, and (from the host) the table
    wire: () => ({ dc: L.dice, vs: L.victory, ac: ACC.map(k => L[k]), np: L.nameplate, tb: L.table }),
    random(k) { const a = ITEMS[k]; return a[Math.random() * a.length | 0].id; },
    // a random look this player may use (Randomize in the Locker)
    randomOpen(k) { const a = ITEMS[k].filter(i => !lockOf(k, i.id)); return a[Math.random() * a.length | 0].id; },
    // everything as one string, for the account backup, and back
    dump: () => JSON.stringify(L), restore(str) { try { const o = JSON.parse(str); if (o && typeof o === 'object') { ls.set('de-loadout', JSON.stringify(o)); L = load(); return true; } } catch (e) { } return false; },
  };
  window.LOADOUT = LOADOUT;
})();
