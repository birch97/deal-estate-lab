/* Deal Estate — the art kit: what every 3D cosmetic and character is made with. Shared, cached materials with a
   studio reflection and a soft rim light, rounded shapes, painted textures, icons, and bake(), which joins still
   parts into one mesh so a detailed model costs about as much to draw as a simple one. */
(function () {
  'use strict';
  const T = window.THREE, TAU = Math.PI * 2;
  const FD = '"Lilita One", "Arial Black", sans-serif';
  const rnd = seed => { let s = (seed * 7919) % 2147483647 || 1; const f = () => (s = (s * 16807) % 2147483647) / 2147483647; f(); f(); return f; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };

  // ---------- textures: painted once per key and shared ----------
  const texs = new Map();
  function tex(key, w, h, draw, o) {
    if (texs.has(key)) return texs.get(key);
    const c = canvas(w, h); draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.userData = { kit: 1 };
    if (o && o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
    texs.set(key, t); return t;
  }
  // a small photo studio, reflected by every kit material; three.js filters it for each renderer by itself
  let envT = null;
  function env() {
    if (envT) return envT;
    const c = canvas(512, 256), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#8fa3c4'); gr.addColorStop(.45, '#5d6c8a'); gr.addColorStop(.52, '#3a3340'); gr.addColorStop(1, '#17121a'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    const box = (x, y, w, h, col, blur) => { g.save(); g.shadowColor = col; g.shadowBlur = blur; g.fillStyle = col; g.fillRect(x, y, w, h); g.restore(); };
    box(90, 34, 86, 44, '#ffffff', 18); box(250, 52, 34, 66, '#ffe2b0', 16); box(400, 40, 60, 40, '#bfe0ff', 18); box(330, 14, 40, 14, '#ffffff', 10); box(0, 150, 512, 10, '#6b4a30', 14);
    envT = new T.CanvasTexture(c); envT.mapping = T.EquirectangularReflectionMapping; envT.colorSpace = T.SRGBColorSpace; envT.userData = { kit: 1 };
    return envT;
  }

  // ---------- materials ----------
  // what every kit surface gets on top of its color (gfx.js): fine grain by kind, baked corner shade, and a rim light,
  // a fresnel edge in the material's own color, so characters stand out from the dark city
  const hooks = {}, surf = (kind, rim) => hooks[kind + rim] || (hooks[kind + rim] = GFX.surface(kind, rim));
  const mats = new Map();
  const PRE = { gold: { color: '#ffc94d', metalness: 1, roughness: .24, envMapIntensity: 1.7 }, chrome: { color: '#dfe6ee', metalness: 1, roughness: .16, envMapIntensity: 1.7 }, steel: { color: '#8d98a6', metalness: .9, roughness: .38, envMapIntensity: 1.4 }, black: { color: '#17161c', roughness: .42 }, white: { color: '#fbfaf5', roughness: .5 }, dark: { color: '#2a2f3a', roughness: .5, metalness: .3 }, copper: { color: '#e08a55', metalness: 1, roughness: .28, envMapIntensity: 1.6 }, wood: { color: '#8a5630', roughness: .7 }, leather: { color: '#6b3f22', roughness: .62 } };
  /** A shared material: a color or a preset name, plus options. o.glow = emissive strength in its own color, o.soft = cloth, o.gloss = lacquer, o.own = not shared (one model's own, freed with it), o.grain = clay | cloth | wood | rock | metal | none (guessed from the rest when left out), o.leaf = foliage cards, o.hook = its own shader hook (gfx.js), o.map etc. as in three.js. */
  function mat(c, o) {
    const p = Object.assign({ roughness: .45, envMapIntensity: .75 }, PRE[c] || { color: c }, o || {}), own = p.own, hook = p.hook, leaf = p.leaf; delete p.own; delete p.hook;
    const key = JSON.stringify(Object.keys(p).sort().map(k => [k, p[k] && p[k].isTexture ? p[k].uuid : p[k]]));
    if (!own && mats.has(key)) return mats.get(key);
    let phys = false; const noRim = p.noRim; delete p.noRim; delete p.leaf;
    const kind = p.grain || (c === 'wood' ? 'wood' : p.metalness > .5 ? 'metal' : p.flatShading ? 'rock' : p.soft || p.roughness >= .75 ? 'cloth' : p.gloss || p.opacity < 1 || p.map ? 'none' : 'clay'); delete p.grain;
    if (p.glow) { p.emissive = p.glowColor || p.color; p.emissiveIntensity = p.glow; if (p.map && !p.emissiveMap) { p.emissiveMap = p.map; p.emissive = '#ffffff'; } } delete p.glow; delete p.glowColor;
    if (p.soft) { p.roughness = .92; p.envMapIntensity = .3; } delete p.soft;
    if (p.gloss) { phys = true; p.clearcoat = 1; p.clearcoatRoughness = .12; } delete p.gloss;
    if (p.clearcoat || p.iridescence || p.sheen) phys = true;
    if (p.opacity != null && p.opacity < 1) p.transparent = true;
    p.envMap = env();
    const m = new (phys ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)(p);
    GFX.hook(m, hook || (leaf ? (leafHook || (leafHook = GFX.leaves())) : surf(kind, noRim ? 0 : 1)));
    if (!own) { m.userData.kit = 1; mats.set(key, m); } return m;
  }
  let leafHook = null; const basics = new Map();
  /** An unlit material: glowing things, painted signs. */
  function flat(c, o) {
    const p = Object.assign({ color: c }, o || {}); const key = JSON.stringify(Object.keys(p).map(k => [k, p[k] && p[k].isTexture ? p[k].uuid : p[k]]));
    if (basics.has(key)) return basics.get(key);
    if (p.add) { p.blending = T.AdditiveBlending; p.depthWrite = false; p.transparent = true; } delete p.add;
    if (p.opacity != null && p.opacity < 1) p.transparent = true;
    const m = new T.MeshBasicMaterial(p); m.userData.kit = 1; basics.set(key, m); return m;
  }

  // ---------- shapes ----------
  function rbox(w, h, d, r, n) {
    n = n || 3; r = Math.min(r == null ? .08 : r, w / 2, h / 2, d / 2);
    const s = n * 2 + 1, geo = new T.BoxGeometry(1, 1, 1, s, s, s), P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, v = new T.Vector3(), c = new T.Vector3(), H = [w / 2, h / 2, d / 2];
    const snap = (t, half) => { const a = Math.max(0, Math.abs(t) * s - .5); return Math.sign(t) * (half - r + r * Math.tan(a / n * Math.PI / 4)); };
    for (let i = 0; i < P.count; i++) {
      v.set(snap(P.getX(i), H[0]), snap(P.getY(i), H[1]), snap(P.getZ(i), H[2]));
      c.set(Math.max(-H[0] + r, Math.min(H[0] - r, v.x)), Math.max(-H[1] + r, Math.min(H[1] - r, v.y)), Math.max(-H[2] + r, Math.min(H[2] - r, v.z)));
      v.sub(c); if (v.lengthSq() < 1e-9) v.set(N.getX(i), N.getY(i), N.getZ(i)); v.normalize();
      N.setXYZ(i, v.x, v.y, v.z); P.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
    }
    // keep each face's picture straight: map it by where the vertex ended up
    const F = [[2, 1, -1, 1], [2, 1, 1, 1], [0, 2, 1, -1], [0, 2, 1, 1], [0, 1, 1, 1], [0, 1, -1, 1]], per = P.count / 6;
    for (let i = 0; i < P.count; i++) { const f = F[i / per | 0], q = [P.getX(i), P.getY(i), P.getZ(i)]; U.setXY(i, .5 + f[2] * q[f[0]] / (H[f[0]] * 2), .5 + f[3] * q[f[1]] / (H[f[1]] * 2)); }
    return geo;
  }
  const lathe = (pts, seg) => new T.LatheGeometry(smooth(pts).map(p => new T.Vector2(Math.max(0, p[0]), p[1])), seg || 36);
  // round off a profile [[radius, y], …]; repeat a point to keep a hard edge
  function smooth(pts) {
    const out = []; for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; if (b[0] === c[0] && b[1] === c[1]) continue;
      for (let k = 0; k < 5; k++) { const t = k / 5, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); }
    }
    out.push(pts[pts.length - 1]); return out;
  }
  /** A tube along points; r may be [start, end] or a function of 0..1, so tails and horns can taper. */
  function tube(pts, r, seg, rad, closed) {
    const cv = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], p[1], p[2])), !!closed), n = seg || 24, m = rad || 10, f = typeof r === 'function' ? r : Array.isArray(r) ? t => r[0] + (r[1] - r[0]) * t : null;
    const geo = new T.TubeGeometry(cv, n, f ? 1 : r, m, !!closed); if (!f) return geo;
    const P = geo.attributes.position, c = new T.Vector3(), v = new T.Vector3();
    for (let i = 0; i <= n; i++) { cv.getPointAt(i / n, c); for (let j = 0; j <= m; j++) { const k = i * (m + 1) + j; v.fromBufferAttribute(P, k).sub(c).multiplyScalar(Math.max(.001, f(i / n))).add(c); P.setXYZ(k, v.x, v.y, v.z); } }
    return geo;
  }
  function shape(pts) { const s = new T.Shape(); pts.forEach((p, i) => { if (!i) s.moveTo(p[0], p[1]); else if (p.length === 2) s.lineTo(p[0], p[1]); else if (p.length === 4) s.quadraticCurveTo(p[0], p[1], p[2], p[3]); else s.bezierCurveTo(...p); }); return s; }
  const SH = {
    heart: () => shape([[0, -.5], [-.12, -.32, -.62, -.08, -.58, .22], [-.52, .54, -.1, .58, 0, .26], [.1, .58, .52, .54, .58, .22], [.62, -.08, .12, -.32, 0, -.5]]),
    star: (n, k) => shape(Array.from({ length: (n || 5) * 2 + 1 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / (n || 5), r = i % 2 ? (k || .24) : .52; return [Math.cos(a) * r, Math.sin(a) * r]; })),
    bolt: () => shape([[.08, .55], [-.3, -.05], [-.04, -.05], [-.12, -.55], [.3, .1], [.04, .1], [.2, .55], [.08, .55]]),
    drop: () => shape([[0, .55], [.06, .3, .34, .1, .34, -.16], [.34, -.4, .16, -.5, 0, -.5], [-.16, -.5, -.34, -.4, -.34, -.16], [-.34, .1, -.06, .3, 0, .55]]),
    leaf: () => shape([[0, -.5], [-.42, -.1, 0, .55], [.42, -.1, 0, -.5]]),
    moon: () => shape([[.1, .5], [-.55, .4, -.55, -.4, .1, -.5], [-.2, -.25, -.2, .25, .1, .5]]),
    house: () => shape([[-.36, -.42], [.36, -.42], [.36, .06], [.5, .06], [0, .5], [-.5, .06], [-.36, .06], [-.36, -.42]]),
    crown: () => shape([[-.45, -.35], [.45, -.35], [.52, .3], [.24, .02], [0, .45], [-.24, .02], [-.52, .3], [-.45, -.35]]),
    note: () => shape([[-.05, -.3], [-.05, .5], [.35, .4], [.35, .15], [.05, .24], [.05, -.32], [.05, -.55, -.36, -.52, -.36, -.32], [-.36, -.14, -.12, -.16, -.05, -.24], [-.05, -.3]]),
    gem: () => shape([[-.3, .32], [.3, .32], [.52, .06], [0, -.5], [-.52, .06], [-.3, .32]]),
  };
  const extrude = (s, d, b) => { const g = new T.ExtrudeGeometry(typeof s === 'string' ? SH[s]() : s, { depth: d == null ? .12 : d, bevelEnabled: b !== 0, bevelSize: b == null ? .04 : b, bevelThickness: b == null ? .04 : b, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -(d == null ? .12 : d) / 2); return g; };

  // ---------- building ----------
  // short names for the shapes used all the time, as arguments of add(): add(g, ['box', w, h, d, r], mat, [x, y, z], { r: rotation, s: scale })
  const G = {
    box: (w, h, d, r) => rbox(w, h, d, r == null ? Math.min(w, h, d) * .16 : r, 2), sharp: (w, h, d) => new T.BoxGeometry(w, h, d),
    ball: (r, n) => new T.SphereGeometry(r, n || 24, Math.max(6, (n || 24) * .7 | 0)), half: (r, n) => new T.SphereGeometry(r, n || 24, 10, 0, TAU, 0, Math.PI / 2),
    cyl: (a, b, h, n) => new T.CylinderGeometry(a, b, h, n || 24), open: (a, b, h, n) => new T.CylinderGeometry(a, b, h, n || 24, 1, true), cone: (r, h, n) => new T.ConeGeometry(r, h, n || 20),
    ring: (r, t, n, m) => new T.TorusGeometry(r, t, m || 10, n || 32), arc: (r, t, a, n) => new T.TorusGeometry(r, t, 10, n || 24, a), cap: (r, h) => new T.CapsuleGeometry(r, h, 6, 14),
    disc: (r, n) => new T.CircleGeometry(r, n || 32), plane: (w, h) => new T.PlaneGeometry(w, h), gem: r => new T.OctahedronGeometry(r), rock: (r, d) => new T.IcosahedronGeometry(r, d || 0), dode: r => new T.DodecahedronGeometry(r),
    lathe, tube, ex: extrude,
  };
  function add(p, geo, m, pos, o) {
    const me = new T.Mesh(Array.isArray(geo) ? G[geo[0]](...geo.slice(1)) : geo, typeof m === 'string' ? mat(m) : m);
    if (pos) me.position.set(pos[0], pos[1], pos[2]); me.castShadow = true;
    if (o) { if (o.r) me.rotation.set(o.r[0], o.r[1], o.r[2]); if (o.s) typeof o.s === 'number' ? me.scale.setScalar(o.s) : me.scale.set(o.s[0], o.s[1], o.s[2]); if (o.dyn) me.userData.dyn = 1; if (o.sh === 0) me.castShadow = false; if (o.ord) me.renderOrder = o.ord; }
    p.add(me); return me;
  }
  /** A group that moves on its own: bake() keeps it apart. */
  function dyn(p, x, y, z, extra) { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); g.userData.dyn = 1; if (extra) Object.assign(g.userData, extra); if (p) p.add(g); return g; }
  /** Joins still meshes that share a material, in a group and in every moving group inside it. ao = also bake corner shade; it is the size surface grain is scaled to. */
  function bake(root, ao, floorY) {
    root.updateMatrixWorld(true);
    const roots = [root]; root.traverse(o => { if (o !== root && o.userData.dyn && !o.isMesh) roots.push(o); });
    roots.forEach(R => {
      const sets = new Map(), inv = new T.Matrix4().copy(R.matrixWorld).invert();
      (function walk(o) { o.children.forEach(c => { if (c.userData.dyn || c.isInstancedMesh || c.isSprite || c.isPoints) return; if (c.isMesh && !Array.isArray(c.material) && !c.children.length) { const k = c.material.uuid + (c.castShadow ? 1 : 0) + c.renderOrder; (sets.get(k) || sets.set(k, []).get(k)).push(c); } walk(c); }); })(R);
      sets.forEach(list => {
        if (list.length < 2) return; let nv = 0, ni = 0; list.forEach(m => { const q = m.geometry; nv += q.attributes.position.count; ni += q.index ? q.index.count : q.attributes.position.count; });
        const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni), C = list[0].material.vertexColors ? new Float32Array(nv * 3).fill(1) : null; let v0 = 0, i0 = 0; const m4 = new T.Matrix4(), n3 = new T.Matrix3(), v = new T.Vector3();
        list.forEach(m => {
          const q = m.geometry, p = q.attributes.position, n = q.attributes.normal, u = q.attributes.uv; if (C && q.attributes.color) C.set(q.attributes.color.array, v0 * 3); m4.multiplyMatrices(inv, m.matrixWorld); n3.getNormalMatrix(m4); const flip = m4.determinant() < 0;
          for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m4); P.set([v.x, v.y, v.z], (v0 + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); N.set([v.x, v.y, v.z], (v0 + i) * 3); if (u) { U[(v0 + i) * 2] = u.getX(i); U[(v0 + i) * 2 + 1] = u.getY(i); } }
          const c = q.index ? q.index.count : p.count; for (let i = 0; i < c; i++) { const j = flip ? i - i % 3 + [0, 2, 1][i % 3] : i; I[i0 + i] = v0 + (q.index ? q.index.getX(j) : j); } v0 += p.count; i0 += c;
        });
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(P, 3)); geo.setAttribute('normal', new T.BufferAttribute(N, 3)); geo.setAttribute('uv', new T.BufferAttribute(U, 2)); if (C) geo.setAttribute('color', new T.BufferAttribute(C, 3)); geo.setIndex(new T.BufferAttribute(I, 1));
        const out = new T.Mesh(geo, list[0].material); out.castShadow = list[0].castShadow; out.receiveShadow = list[0].receiveShadow; out.renderOrder = list[0].renderOrder;
        list.forEach(m => { m.geometry.dispose(); m.parent.remove(m); }); R.add(out);
      });
    });
    if (ao) GFX.occlude(root, ao, floorY); return root;
  }
  /** Many copies of one shape: list of [x, y, z, scale, rx, ry, rz, color]. */
  function many(p, geo, m, list, o) {
    const im = new T.InstancedMesh(Array.isArray(geo) ? G[geo[0]](...geo.slice(1)) : geo, typeof m === 'string' ? mat(m) : m, Math.max(1, list.length)), O = new T.Object3D(), c = new T.Color();
    list.forEach((q, i) => { O.position.set(q[0], q[1], q[2]); const s = q[3] == null ? 1 : q[3]; Array.isArray(s) ? O.scale.set(s[0], s[1], s[2]) : O.scale.setScalar(s); O.rotation.set(q[4] || 0, q[5] || 0, q[6] || 0); O.updateMatrix(); im.setMatrixAt(i, O.matrix); if (q[7]) im.setColorAt(i, c.set(q[7])); });
    im.castShadow = !(o && o.sh === 0); im.frustumCulled = false; if (p) p.add(im); return im;
  }
  /** Free what one model owns, and leave the shared materials and textures alone. */
  function dispose(o) {
    o.traverse(m => {
      if (m.isInstancedMesh) m.dispose(); if (m.geometry && !m.isSprite) m.geometry.dispose();
      (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach(x => { if (x.userData.kit) return; ['map', 'emissiveMap', 'roughnessMap', 'gfxFlow'].forEach(k => { const t = x[k]; if (t && !(t.userData && t.userData.kit)) t.dispose(); }); x.dispose(); });
    });
  }

  // ---------- 2D icons, drawn the same on every phone (no emoji fonts) ----------
  // icon(g, name, x, y, size, color, color2)
  const poly = (g, p) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); };
  const IC = {
    star(g) { poly(g, Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .22 : .5; return [Math.cos(a) * r, Math.sin(a) * r]; })); g.fill(); },
    spark(g) { g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; if (!i) g.moveTo(.5, 0); g.quadraticCurveTo(0, 0, Math.cos(a + Math.PI / 2) * .5, Math.sin(a + Math.PI / 2) * .5); } g.fill(); },
    heart(g) { g.beginPath(); g.moveTo(0, .45); g.bezierCurveTo(-.12, .3, -.52, .08, -.5, -.18); g.bezierCurveTo(-.46, -.5, -.08, -.5, 0, -.2); g.bezierCurveTo(.08, -.5, .46, -.5, .5, -.18); g.bezierCurveTo(.52, .08, .12, .3, 0, .45); g.fill(); },
    bolt(g) { poly(g, [[.1, -.5], [-.3, .08], [-.03, .08], [-.1, .5], [.3, -.1], [.03, -.1], [.18, -.5]]); g.fill(); },
    drop(g) { g.beginPath(); g.moveTo(0, -.5); g.bezierCurveTo(.08, -.25, .34, -.08, .34, .16); g.arc(0, .16, .34, 0, Math.PI); g.bezierCurveTo(-.34, -.08, -.08, -.25, 0, -.5); g.fill(); },
    house(g) { poly(g, [[-.5, -.02], [0, -.46], [.5, -.02], [.36, -.02], [.36, .42], [.1, .42], [.1, .14], [-.1, .14], [-.1, .42], [-.36, .42], [-.36, -.02]]); g.fill(); },
    hotel(g) { g.beginPath(); g.rect(-.32, -.48, .64, .96); for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) g.rect(-.2 + x * .16 + .09, -.36 + y * .18, -.09, .1); g.fill('evenodd'); },
    crown(g) { poly(g, [[-.42, .36], [-.5, -.28], [-.22, .02], [0, -.42], [.22, .02], [.5, -.28], [.42, .36]]); g.fill(); },
    coin(g, c2) { g.beginPath(); g.arc(0, 0, .46, 0, TAU); g.fill(); g.fillStyle = c2 || 'rgba(0,0,0,.4)'; g.font = '.66px ' + FD; g.save(); g.scale(.02, .02); g.font = '34px ' + FD; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 0, 2); g.restore(); },
    flower(g, c2) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - Math.PI / 2; g.beginPath(); g.arc(Math.cos(a) * .27, Math.sin(a) * .27, .21, 0, TAU); g.fill(); } g.fillStyle = c2 || '#ffd23f'; g.beginPath(); g.arc(0, 0, .15, 0, TAU); g.fill(); },
    leaf(g) { g.beginPath(); g.moveTo(0, .5); g.quadraticCurveTo(-.46, .05, 0, -.5); g.quadraticCurveTo(.46, .05, 0, .5); g.fill(); },
    note(g) { g.beginPath(); g.ellipse(-.16, .32, .2, .14, -.4, 0, TAU); g.fill(); g.fillRect(-.02, -.44, .08, .76); g.beginPath(); g.moveTo(.06, -.46); g.quadraticCurveTo(.4, -.3, .3, .06); g.quadraticCurveTo(.26, -.14, .06, -.16); g.fill(); },
    moon(g) { g.beginPath(); g.arc(0, 0, .46, .9, 5.4); g.quadraticCurveTo(-.2, 0, .29, .36); g.fill(); },
    sun(g) { for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * TAU / 12); poly(g, [[-.07, -.32], [0, -.5], [.07, -.32]]); g.fill(); g.restore(); } g.beginPath(); g.arc(0, 0, .28, 0, TAU); g.fill(); },
    snow(g) { g.strokeStyle = g.fillStyle; g.lineWidth = .07; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * TAU / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -.46); g.moveTo(0, -.28); g.lineTo(-.13, -.4); g.moveTo(0, -.28); g.lineTo(.13, -.4); g.stroke(); g.restore(); } },
    flame(g, c2) { g.beginPath(); g.moveTo(0, -.5); g.bezierCurveTo(.1, -.2, .38, -.05, .34, .2); g.bezierCurveTo(.3, .5, -.3, .5, -.34, .2); g.bezierCurveTo(-.36, 0, -.16, -.05, -.14, -.22); g.bezierCurveTo(-.05, -.12, 0, -.3, 0, -.5); g.fill(); g.fillStyle = c2 || '#ffe27a'; g.beginPath(); g.moveTo(.02, -.08); g.bezierCurveTo(.2, .1, .2, .4, 0, .4); g.bezierCurveTo(-.2, .4, -.16, .14, .02, -.08); g.fill(); },
    skull(g, c2) { g.beginPath(); g.arc(0, -.08, .38, 0, TAU); g.fill(); g.fillRect(-.2, .18, .4, .24); g.fillStyle = c2 || '#17161c'; [-.15, .15].forEach(x => { g.beginPath(); g.arc(x, -.06, .11, 0, TAU); g.fill(); }); poly(g, [[0, .06], [-.05, .16], [.05, .16]]); g.fill(); [-.08, .04].forEach(x => g.fillRect(x, .28, .03, .14)); },
    paw(g) { g.beginPath(); g.ellipse(0, .18, .26, .21, 0, 0, TAU); g.fill(); [[-.34, -.06], [-.13, -.28], [.13, -.28], [.34, -.06]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, .1, .14, x * .8, 0, TAU); g.fill(); }); },
    gem(g) { poly(g, [[-.28, -.34], [.28, -.34], [.5, -.06], [0, .46], [-.5, -.06]]); g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = .035; g.beginPath(); g.moveTo(-.5, -.06); g.lineTo(.5, -.06); g.moveTo(-.28, -.34); g.lineTo(-.16, -.06); g.lineTo(0, .46); g.lineTo(.16, -.06); g.lineTo(.28, -.34); g.stroke(); },
    cloud(g) { g.beginPath(); g.arc(-.24, .08, .2, 0, TAU); g.arc(0, -.08, .27, 0, TAU); g.arc(.26, .08, .2, 0, TAU); g.rect(-.24, .06, .5, .22); g.fill(); },
    key(g) { g.beginPath(); g.arc(-.24, 0, .22, 0, TAU); g.arc(-.24, 0, .1, 0, TAU, true); g.rect(-.04, -.05, .5, .1); g.rect(.3, 0, .07, .18); g.rect(.18, 0, .07, .14); g.fill('evenodd'); },
    bubble(g) { g.lineWidth = .06; g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(0, 0, .42, 0, TAU); g.stroke(); g.beginPath(); g.arc(-.12, -.14, .16, Math.PI, Math.PI * 1.6); g.stroke(); },
    ex(g) { poly(g, [[-.13, -.5], [.13, -.5], [.08, .16], [-.08, .16]]); g.fill(); g.beginPath(); g.arc(0, .36, .11, 0, TAU); g.fill(); },
    fish(g) { g.beginPath(); g.ellipse(-.08, 0, .34, .2, 0, 0, TAU); g.fill(); poly(g, [[.18, 0], [.5, -.22], [.5, .22]]); g.fill(); g.fillStyle = '#17161c'; g.beginPath(); g.arc(-.26, -.04, .035, 0, TAU); g.fill(); },
  };
  function icon(g, n, x, y, s, c, c2, rot) { g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(s, s); g.fillStyle = c || '#fff'; (IC[n] || IC.star)(g, c2); g.restore(); }
  /** A sprite material with one icon on it. */
  const iconMat = new Map();
  function iconSprite(n, c, c2, o) {
    const k = [n, c, c2, JSON.stringify(o || 0)].join('|');
    if (!iconMat.has(k)) { const m = new T.SpriteMaterial(Object.assign({ map: tex('ic' + k, 128, 128, g => { if (!(o && o.blending)) { g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 6; } icon(g, n, 64, 64, 104, c, c2); }), transparent: true, depthWrite: false }, o || {})); m.userData.kit = 1; iconMat.set(k, m); }
    return new T.Sprite(iconMat.get(k));
  }
  /** A painted patch that wraps the front of a round head (an ellipsoid of radius r): mouths, cheeks, stripes. */
  function decal(p, key, r, w, h, yaw, pitch, paint, o) {
    const px = 256, py = Math.max(32, Math.round(px * h / w)), t = tex('dc' + key, px, py, paint);
    const geo = new T.SphereGeometry(r * 1.012, 24, 14, Math.PI / 2 + (yaw || 0) - w / 2, w, Math.PI / 2 - (pitch || 0) - h / 2, h);
    const m = add(p, geo, mat('#ffffff', Object.assign({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, noRim: 1 }, (o && o.mat) || {})), (o && o.pos) || [0, 0, 0], { s: (o && o.s) || 1, sh: 0 }); return m;
  }
  const noise = (g, w, h, amt) => { const im = g.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0); };
  const stripes = (cols, n, vert) => (g, w, h) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; vert ? g.fillRect(i * w / n, 0, w / n + 1, h) : g.fillRect(0, i * h / n, w, h / n + 1); } };
  const ease = { cl: (v, a, b) => Math.max(a, Math.min(b, v)), seg: (u, a, b) => Math.max(0, Math.min(1, (u - a) / (b - a))), sm: k => k * k * (3 - 2 * k), back: k => 1 + 2.9 * Math.pow(k - 1, 3) + 1.9 * Math.pow(k - 1, 2), bump: (u, c, w) => Math.exp(-Math.pow((u - c) / w, 2)) };

  window.KIT = { T, TAU, FD, rnd, canvas, tex, env, mat, flat, rbox, lathe, tube, shape, SH, extrude, G, add, dyn, bake, many, dispose, icon, iconSprite, IC, decal, noise, stripes, ease };
})();
