/* Deal Estate — 3D table, city and animation (three.js r158 UMD global THREE). */
(function () {
  'use strict';
  const { D, COL, isFull } = window.DE;
  const T = window.THREE;
  const CW = 1.0, CH = 1.4, CT = 0.012;
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  let R, scene, cam, clock, root, cardG, dustP = null, cardMeshes = [], felt, coin, ringPool = {}, bld = {}, labels = [], fx = [];
  let st = null, me = 0, N = 2; const avs = {}; const AVR = 10.75;
  const camS = { az: Math.PI / 2, pol: 0.95, rad: 16, tg: V3(0, 0, 0) };
  const camD = { az: Math.PI / 2, pol: 0.95, rad: 16, tg: V3(0, 0, 0) };
  let tableObj = null, tableId = '', warmLight = null, paused = false, qpHold = false, qpHoldAt = 0;  // qpHold: the Quick Play screen covers the table
  const camV = { az: 0, pol: 0, rad: 0, tx: 0, ty: 0, tz: 0 }; // camera spring velocities
  let menu = false, auto = true, lastInput = -99, zoomUntil = 0, zoomSeat = -1, focusP = 0, lobby = true;
  // Focus changes are settled briefly before the camera commits, so a burst of events doesn't whip it from seat to seat.
  let focusWant = 0, focusWantAt = -99, focusAt = -99;
  // Touch state: `held` while a finger is down, `spin` is the leftover orbit speed after a flick.
  let held = false, spin = 0, lastT = -1, stageEl = null, vw = 1, vh = 1;
  // Screen space covered by the HUD (top bar, hand and status bar), in CSS px; the camera frames the table in what's left.
  const hudIn = { top: 0, bot: 0, wantTop: 0, wantBot: 0, next: 0 };
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function texFromCanvas(cv) { const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); return t; }

  let hemi = null, keyL = null, sky = null, skyId = '';
  /** Swap the table design. Unknown ids fall back to Classic Felt. */
  function setTable(id) {
    if (!scene || !window.TABLES) return;
    const want = TABLES.byId(id || 'default').id; if (want === tableId) return;
    let t; try { t = TABLES.build(want, R.capabilities.getMaxAnisotropy()); } catch (e) { console.warn('table', e); if (want !== 'table.default') return setTable('default'); return; }
    if (tableObj) { scene.remove(tableObj.group); KIT.dispose(tableObj.group); }
    tableObj = t; tableId = want; scene.add(t.group); mirrors();
    if (warmLight) warmLight.color.set(t.light);
  }
  // the glossy table top reflects first, then wet or polished ground (gfx.js); cards lie flat, so mirrors skip them
  function mirrors() { GFX.setMirrors(R, [tableObj && tableObj.mirror, sky && sky.mirror].filter(Boolean)); }
  const noMirror = () => [cardG, ...labels, ...Object.values(tags).map(t => t.sp), ...fx, dustP].filter(Boolean);
  /** Swap the world around the table (skylines.js): sky, ground, props, weather and light. */
  function setSkyline(id) {
    if (!scene) return; const want = SKYLINES.has(id) ? id : 'default'; if (want === skyId) return;
    let n; try { n = SKYLINES.build(want, small); } catch (e) { console.warn('skyline', e); if (want !== 'default') return setSkyline('default'); return; }
    if (sky) { scene.remove(sky.group); KIT.dispose(sky.group); }
    sky = n; skyId = want; scene.add(n.group); scene.fog = n.fog; scene.background.set(n.fog.color);
    GFX.air(n.air); mirrors(); hemi.color.set(n.hemi[0]); hemi.groundColor.set(n.hemi[1]); hemi.intensity = n.hemi[2]; keyL.color.set(n.key[0]); keyL.intensity = n.key[1];
  }
  let small = false;
  function init(el) {
    const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
    small = mobile;
    R = new T.WebGLRenderer({ antialias: !mobile || devicePixelRatio < 2, powerPreference: mobile ? 'default' : 'high-performance' });
    R.setPixelRatio(GFX.dpr());
    R.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); if (window.onDEContextLost) window.onDEContextLost(); });
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    el.appendChild(R.domElement);
    scene = new T.Scene();
    scene.background = new T.Color('#0b2230');
    cam = new T.PerspectiveCamera(42, 1, 0.1, 400);
    clock = new T.Clock();
    root = new T.Group(); scene.add(root); cardG = new T.Group(); root.add(cardG);

    hemi = new T.HemisphereLight('#bcd2ff', '#20140c', 0.55); scene.add(hemi);
    const key = new T.DirectionalLight('#fff1d6', 1.6); key.position.set(6, 18, 8); key.castShadow = true;
    key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
    scene.add(key); keyL = key;
    const warm = new T.PointLight('#ffb35c', 30, 30, 2); warm.position.set(0, 7, 0); scene.add(warm);

    // table: built from the host's table design (cosmetics.js); Classic Felt when none is set
    warmLight = warm; setTable('default'); setSkyline('default');

    // cards
    const geo = new T.BoxGeometry(CW, CH, CT); geo.clearGroups(); geo.addGroup(0, 24, 0); geo.addGroup(24, 6, 4); geo.addGroup(30, 6, 5);   // the four edges in one draw, not four
    edgeMat = new T.MeshStandardMaterial({ color: '#efe8d8', roughness: .6 });
    D.forEach(d => {
      const k = window.ART.keyOf(d.id);
      if (!faceMats[k]) faceMats[k] = new T.MeshStandardMaterial({ map: texFromCanvas(window.ART.faceCanvas(d.id, 1)), roughness: .45 });
      const m = new T.Mesh(geo, null);
      m.castShadow = true; m.receiveShadow = true;
      m.position.set(-1.1, 0.1 + d.id * CT, 0); m.quaternion.copy(qFor(0, false));
      m.userData = { key: '', tw: null, hide: false, skin: '' };
      cardMeshes.push(m); cardG.add(m); skin(d.id, 'default', 'default');
    });

    // turn coin
    coin = new T.Mesh(new T.CylinderGeometry(.45, .45, .1, 40), new T.MeshStandardMaterial({ color: '#f4c860', metalness: .45, roughness: .3, emissive: '#b07a12', emissiveIntensity: .55 }));
    coin.castShadow = true; coin.position.set(0, 1.5, 6); scene.add(coin);
    // dust hanging in the lamp light over the table
    dustP = GFX.points(scene, { n: mobile ? 36 : 70, seed: 5, place: r => { const a = r() * 6.283, d = Math.sqrt(r()) * 8.5; return [Math.cos(a) * d, Math.sin(a) * d]; }, y0: .5, h: 6.5, v: .12, sway: .7, size: .055, tex: GFX.puffTex(), cols: ['#ffe6b8', '#ffffff'], op: .55, add: 1, twinkle: .8, near: [5, 9] });

    // input
    // Each finger keeps its own last position, so lifting one finger of a pinch never makes the view jump,
    // and a new touch clears any finger iOS never reported as lifted (that stuck finger turned drags into zooms).
    stageEl = el;
    const cvs = R.domElement; const pts = new Map(); let pinch = 0, mid = null, travel = 0, lastMove = 0, flick = 0;
    const takeOver = () => { // the first manual move starts from what is on screen, not from where auto was heading
      if (clock.elapsedTime - lastInput > 7) { camD.az = camS.az; camD.pol = camS.pol; camD.rad = camS.rad; camD.tg.copy(camS.tg); }
      lastInput = clock.elapsedTime;
    };
    cvs.addEventListener('pointerdown', e => {
      if (e.isPrimary || e.pointerType === 'mouse') pts.clear();
      pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; mid = null; travel = 0; flick = 0; spin = 0; held = true;
      try { cvs.setPointerCapture(e.pointerId); } catch (x) { }
    });
    cvs.addEventListener('pointermove', e => {
      const prev = pts.get(e.pointerId); if (!prev) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size >= 2) {
        const [a, b] = [...pts.values()]; const d = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
        if (pinch) { takeOver(); camD.rad = clamp(camD.rad * pinch / d, 7, radMax()); camD.az += (cx - mid[0]) * 0.006; camD.pol = clamp(camD.pol - (cy - mid[1]) * 0.005, 0.3, 1.38); }
        pinch = d; mid = [cx, cy]; travel = 99; return;
      }
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1]; travel += Math.abs(dx) + Math.abs(dy);
      if (travel < 5) return; // a tap on the table doesn't take the camera off auto
      takeOver(); camD.az += dx * 0.006; camD.pol = clamp(camD.pol - dy * 0.005, 0.3, 1.38);
      const now = performance.now(), sec = Math.max(8, now - lastMove) / 1000; lastMove = now;
      flick = flick * 0.4 + (dx * 0.006 / sec) * 0.6;
    });
    const up = e => {
      if (!pts.delete(e.pointerId)) return; pinch = 0; mid = null;
      if (!pts.size) { held = false; if (travel >= 5 && performance.now() - lastMove < 70 && e.type === 'pointerup') spin = clamp(flick, -5, 5); }
    };
    cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', up); cvs.addEventListener('lostpointercapture', up);
    cvs.addEventListener('gesturestart', e => e.preventDefault());
    cvs.addEventListener('wheel', e => { e.preventDefault(); takeOver(); const k = e.deltaMode === 1 ? 16 : 1; camD.rad = clamp(camD.rad * Math.exp(clamp(e.deltaY * k, -80, 80) * 0.003), 7, radMax()); }, { passive: false });

    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    function resize() { const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; vw = w; vh = h; hudIn.next = 0; GFX.resize(R, w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    R.setAnimationLoop(frame);
  }
  // a card wears its holder's back and finish (cards.js); the deck wears the host's back
  const faceMats = {}; let edgeMat = null;
  function skin(id, back, finish) {
    const m = cardMeshes[id], want = back + '|' + finish; if (m.userData.skin === want) return; m.userData.skin = want;
    const k = window.ART.keyOf(id); m.material = [edgeMat, edgeMat, edgeMat, edgeMat, FINISH.mat(faceMats[k], k, finish), CARDBACKS.mat(back)];
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  // Critically damped spring (no overshoot): eases in and out, and gives the same path at 60 or 120 frames a second.
  function damp(cur, tgt, k, T, dt) {
    const w = 2 / Math.max(1e-3, T), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const ch = cur - tgt, tmp = (camV[k] + w * ch) * dt;
    camV[k] = (camV[k] - w * tmp) * e;
    return tgt + (ch + tmp) * e;
  }
  // How far the camera sits so a patch of table of radius r fits the part of the screen the HUD leaves uncovered.
  // It follows the real screen shape, so a taller phone or a new notch size keeps the same framing.
  function fitRad(r) {
    const tv = Math.tan(cam.fov * Math.PI / 360), visH = Math.max(vh * 0.45, vh - (hudIn.top + hudIn.bot) * 0.5);
    const half = Math.min(Math.atan(tv * visH / vh), Math.atan(tv * vw / vh));
    return clamp(r / Math.sin(half), 7, 60);
  }
  function radMax() { return Math.max(30, fitRad(5.2) * 1.2); }
  function measureHud(t) {
    if (t < hudIn.next) return; hudIn.next = t + 0.5;
    let top = 0, bot = 0; const hud = document.getElementById('hud');
    if (!lobby && hud && hud.classList.contains('on')) {
      const tp = document.getElementById('top'), bar = document.getElementById('bar'), hand = document.getElementById('hand');
      if (tp && tp.offsetParent) top = tp.getBoundingClientRect().bottom;
      let y = vh;
      if (bar && bar.offsetParent) y = Math.min(y, bar.getBoundingClientRect().top);
      if (hand && hand.offsetParent) for (const c of hand.children) { const r = c.getBoundingClientRect(); if (r.height && r.top < y) y = r.top; }
      bot = vh - y;
    }
    hudIn.wantTop = clamp(top, 0, vh * 0.2); hudIn.wantBot = clamp(bot, 0, vh * 0.4);
  }
  const qFor = (yaw, up, tilt) => { const q = new T.Quaternion().setFromAxisAngle(V3(0, 1, 0), yaw); const qx = new T.Quaternion().setFromAxisAngle(V3(1, 0, 0), up ? -Math.PI / 2 + (tilt || 0) : Math.PI / 2 - (tilt || 0)); return q.multiply(qx); };

  // seat math
  function seatAngle(i) { const rel = ((i - me) % N + N) % N; return Math.PI / 2 + rel * 2 * Math.PI / N; }
  function seatR() { return N <= 2 ? 5.2 : N === 3 ? 5.6 : 6.0; }
  function local(i, lx, lr) { const a = seatAngle(i); const r = V3(Math.cos(a), 0, Math.sin(a)); const rt = V3(Math.sin(a), 0, -Math.cos(a)); return r.multiplyScalar(lr).add(rt.multiplyScalar(lx)); }
  const seatYaw = i => Math.PI / 2 - seatAngle(i);
  // property set slots: one row of up to 5, then a second row closer to the center
  const FAN = 0.33;
  function setSlot(j, ns) {
    const Rs = seatR(), per = 5;
    if (j < per) return { lx: -1.45 + j * 1.2, r0: Rs + 1.1, y: j * 0.004 };
    const n = ns - per, idx = j - per, sp = n > 1 ? Math.min(1.2, 4.6 / (n - 1)) : 1.2;
    return { lx: -((n - 1) * sp) / 2 + idx * sp, r0: Rs - 1.4, y: 0.03 + idx * 0.004 };
  }
  function seatCenter(i) { return local(i, 0.4, seatR() + 0.6); }
  function jit(id, s) { const x = Math.sin(id * 12.9898) * 43758.5453; return ((x - Math.floor(x)) - .5) * s; }

  function layout(S, myIdx, opts) {
    st = S; lobby = !S || S.ph === 'lobby';
    if (!S || !S.p.length) { N = 2; me = 0; }
    else { N = S.p.length; me = myIdx >= 0 ? myIdx : 0; }
    const tgt = new Array(D.length);
    const deckBase = V3(-1.1, 0, 0), discBase = V3(1.1, 0, 0);
    const cy = qFor(0, false);
    const deck = S && S.ph !== 'lobby' ? S.deck : D.map(d => d.id);
    const disc = S && S.ph !== 'lobby' ? S.disc : [];
    deck.forEach((id, k) => { tgt[id] = { p: deckBase.clone().setY(0.01 + k * CT * 0.55), q: cy, hide: false, z: 'deck' + k }; });
    disc.forEach((id, k) => { tgt[id] = { p: discBase.clone().add(V3(jit(id, .12), 0.01 + k * CT, jit(id + 7, .12))), q: qFor(jit(id, .4), true), hide: false, z: 'disc' + k }; });
    const wear = [], hostBack = S && S.p[0] ? S.p[0].cb || 'default' : LOADOUT.get('cardback');
    if (S && S.ph !== 'lobby') S.p.forEach((P, i) => {
      P.h.concat(P.b).forEach(id => { wear[id] = P; }); P.s.forEach(s => s.k.concat(s.h, s.t).forEach(id => { if (id != null) wear[id] = P; }));
      const yaw = seatYaw(i), Rs = seatR();
      // hand
      const nh = P.h.length;
      P.h.forEach((id, k) => {
        const off = (k - (nh - 1) / 2);
        const mine = i === me && !opts.spectator;
        const p = local(i, off * (mine ? 0.42 : 0.26), Rs + 2.55).setY(0.02 + k * 0.006);
        tgt[id] = { p, q: qFor(yaw + off * 0.06, false), hide: mine, z: 'h' + i + '-' + k + '-' + nh };
      });
      // bank
      P.b.forEach((id, k) => {
        // fanned toward the player, never sideways, so a fat bank stays clear of the properties beside it
        const p = local(i, -2.9, Rs + 0.45 + Math.min(k, 14) * 0.05).setY(0.01 + k * CT);
        tgt[id] = { p, q: qFor(yaw + jit(id, .1), true), hide: false, z: 'b' + i + '-' + k };
      });
      // sets
      const ns = P.s.length;
      P.s.forEach((s, j) => {
        const sl = setSlot(j, ns), lx = sl.lx;
        // outer cards lie on top, so every card's colour header (its inner end) stays visible
        const m = s.k.length + (s.h != null) + (s.t != null);
        s.k.forEach((id, k) => { const fl = D[id].t === 'w' && !D[id].multi && D[id].cs[1] === s.c; tgt[id] = { p: local(i, lx, sl.r0 - k * FAN).setY(0.01 + sl.y + (m - 1 - k) * CT * 1.5), q: qFor(yaw + (fl ? Math.PI : 0), true), hide: false, z: 's' + i + '-' + j + '-' + k + s.c }; });
        let k2 = s.k.length;
        [s.h, s.t].forEach(id => { if (id != null) { tgt[id] = { p: local(i, lx, sl.r0 - k2 * FAN).setY(0.01 + sl.y + (m - 1 - k2) * CT * 1.5), q: qFor(yaw, true), hide: false, z: 'sb' + i + '-' + j + '-' + k2 }; k2++; } });
      });
    });
    // apply
    const now = clock ? clock.elapsedTime : 0; let n = 0;
    cardMeshes.forEach((m, id) => {
      const P = wear[id]; skin(id, P ? P.cb || 'default' : hostBack, P ? P.fn || 'default' : 'default');
      const t = tgt[id] || { p: deckBase.clone(), q: cy, hide: true, z: 'x' };
      const key = t.z + '|' + t.p.x.toFixed(2) + t.p.z.toFixed(2) + t.p.y.toFixed(3);
      if (key === m.userData.key) return;
      const first = !m.userData.key;
      m.userData.key = key; m.userData.hide = t.hide;
      const dist = m.position.distanceTo(t.p);
      if (first || reduce || dist < 0.02) { m.position.copy(t.p); m.quaternion.copy(t.q); m.userData.tw = null; m.visible = !t.hide; return; }
      m.visible = true;
      const delay = Math.min(n++ * 0.045, 0.9);
      m.userData.tw = { p0: m.position.clone(), q0: m.quaternion.clone(), p1: t.p, q1: t.q, t0: now + delay, d: 0.5 + Math.min(dist, 12) * 0.035, arc: 0.4 + Math.min(dist, 12) * 0.12 };
    });
    syncDecor(S);
  }

  const plateCache = new Map(); // name badges are redrawn only when the name, color, style or turn changes
  function syncDecor(S) {
    const want = {};
    if (S && S.ph !== 'lobby') S.p.forEach((P, i) => {
      const ns = P.s.length;
      P.s.forEach((s, j) => {
        const sl = setSlot(j, ns), lx = sl.lx;
        if (isFull(s)) {
          const k = 'ring' + s.k[0];
          want[k] = { make: () => { const m = new T.Mesh(new T.PlaneGeometry(1.25, 2.2), new T.MeshBasicMaterial({ color: COL[s.c].hex, transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; },
            p: local(i, lx, sl.r0 - (s.k.length - 1) * FAN / 2).setY(0.004 + sl.y), yaw: seatYaw(i), ring: 1 };
        }
        const bs = P.bl || '', topY = 0.03 + sl.y + (s.k.length + 2) * CT * 1.5;
        if (s.h != null) want['h' + s.h + bs] = { make: () => BUILDINGS.make(P.bl, false), p: local(i, lx - 0.22, sl.r0 - (s.k.length - 1) * FAN - 0.25).setY(topY), yaw: seatYaw(i) };
        if (s.t != null) want['t' + s.t + bs] = { make: () => BUILDINGS.make(P.bl, true), p: local(i, lx + 0.2, sl.r0 - (s.k.length - 1) * FAN - 0.25).setY(topY), yaw: seatYaw(i) };
      });
    });
    // free a removed house, hotel or set glow, so a long game doesn't keep adding graphics memory
    Object.keys(bld).forEach(k => { if (!want[k]) { root.remove(bld[k].o); KIT.dispose(bld[k].o); delete bld[k]; } });
    Object.keys(want).forEach(k => {
      const w = want[k];
      if (!bld[k]) { const o = w.make(); o.scale.setScalar(0.01); root.add(o); bld[k] = { o, born: clock.elapsedTime, ring: w.ring }; }
      const o = bld[k].o; o.position.copy(w.p); if (w.ring) o.rotation.z = w.yaw; else o.rotation.y = w.yaw;
    });
    // avatars
    const keep = {};
    if (S && S.p.length && window.AV) S.p.forEach((P, i) => {
      const key = P.id + ':' + (P.av | 0); keep[i] = 1;
      if (!avs[i] || avs[i].key !== key) {
        if (avs[i]) { scene.remove(avs[i].a.root); avs[i].a.dispose(); }
        const a = window.AV.make(P.av | 0); a.root.scale.setScalar(0.01); scene.add(a.root);
        avs[i] = { key, a, s: 0.01 };
      }
      if (window.LOADOUT) avs[i].a.wear(LOADOUT.fitOf(P.ac));
      const ang = seatAngle(i); const r = avs[i].a.root;
      r.position.copy(local(i, 0, AVR)).setY(-2.05); r.rotation.y = Math.atan2(-Math.cos(ang), -Math.sin(ang));
    });
    Object.keys(avs).forEach(i => { if (!keep[i]) { scene.remove(avs[i].a.root); avs[i].a.dispose(); delete avs[i]; } });
    // labels
    labels.forEach(l => { scene.remove(l); l.material.map.dispose(); l.material.dispose(); }); labels = [];
    if (S && S.p.length) S.p.forEach((P, i) => {
      const active = S.turn === i && S.ph === 'play', col = COLORS.css(P.hu);
      const lk = [P.np, P.n, col, active, i === S.win].join('|');
      let cv = plateCache.get(lk);
      if (!cv) { cv = window.PLATES ? PLATES.canvas(P.np, { text: P.n, col, active, win: i === S.win }) : document.createElement('canvas'); if (plateCache.size > 40) plateCache.clear(); if (!document.fonts || document.fonts.check('40px "Lilita One"')) plateCache.set(lk, cv); }
      const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace;
      const sp = new T.Sprite(new T.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
      sp.userData.active = active; sp.scale.set(2.6, 0.65, 1); sp.position.copy(local(i, 0, AVR)).setY(3.05); scene.add(sp); labels.push(sp);
    });
    syncTags(S);
  }

  // Board tags: a face and name floating at the inner edge of each player's properties, so it is clear whose board is
  // whose while looking around the table (the name badge is over the avatar's head, often out of view).
  const tags = {}, faces = {}; let tagsOn = true;
  function drawTag(P, col) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), font = '76px "Lilita One"'; c.height = 160;
    g.font = font; c.width = Math.ceil(clamp(g.measureText(P.n).width, 90, 560) + 214);
    g.beginPath(); g.roundRect(8, 8, c.width - 16, 144, 72); g.fillStyle = 'rgba(6,20,28,.94)'; g.fill(); g.lineWidth = 12; g.strokeStyle = col; g.stroke();
    g.beginPath(); g.arc(82, 80, 56, 0, 7); g.fillStyle = '#1c3a48'; g.fill();
    g.font = font; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(P.n, 158, 84, 560);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const im = faces[P.av | 0] || (faces[P.av | 0] = Object.assign(new Image(), { src: window.AV ? AV.thumb(P.av | 0) : '' }));
    const face = () => { if (!im.naturalWidth) return; g.save(); g.beginPath(); g.arc(82, 80, 56, 0, 7); g.clip(); g.drawImage(im, 24, 22, 116, 116); g.restore(); t.needsUpdate = true; quiet = false; };
    if (im.complete) face(); else im.addEventListener('load', face, { once: true });
    const sp = new T.Sprite(new T.SpriteMaterial({ map: t, depthWrite: false, transparent: true })); sp.scale.set(0.7 * c.width / 160, 0.7, 1);
    return sp;
  }
  function syncTags(S) {
    const keep = {};
    if (tagsOn && S && (S.ph === 'play' || S.ph === 'over')) S.p.forEach((P, i) => {
      const col = COLORS.css(P.hu), key = [P.n, P.av | 0, col].join('|'); keep[i] = 1;
      if (!tags[i] || tags[i].key !== key) { dropTag(i); tags[i] = { key, sp: drawTag(P, col) }; scene.add(tags[i].sp); }
      // just inside the innermost card, so a tag never sits on the properties it names
      const inner = P.s.reduce((r, s, j) => Math.min(r, setSlot(j, P.s.length).r0 - (s.k.length + (s.h != null) + (s.t != null) - 1) * FAN - CH / 2), seatR() + 0.1);
      tags[i].sp.position.copy(local(i, 0.3, Math.max(2.4, inner - 1.05))).setY(0.42);
    });
    Object.keys(tags).forEach(i => { if (!keep[i]) dropTag(i); });
  }
  function dropTag(i) { const t = tags[i]; if (!t) return; scene.remove(t.sp); t.sp.material.map.dispose(); t.sp.material.dispose(); delete tags[i]; }
  function setTags(v) { tagsOn = !!v; if (scene) syncTags(st); quiet = false; }

  function wantFocus(pi) { if (pi !== focusWant) { focusWant = pi; focusWantAt = clock ? clock.elapsedTime : 0; } }
  function focus(pi, kind) {
    if (pi == null || pi < 0) return;
    wantFocus(pi);
    if (kind === 'set' || kind === 'win' || kind === 'stole' || kind === 'brk') {
      const t = clock.elapsedTime;
      // a win always takes the shot; otherwise a new big moment doesn't cut away from one that just started
      if (kind === 'win' || t >= zoomUntil || zoomSeat === pi || t > zoomUntil - 1.6) { zoomUntil = t + (kind === 'win' ? 6 : 2.6); zoomSeat = pi; }
    }
  }
  function setFocus(pi) { if (pi != null && pi >= 0) wantFocus(pi); }
  function setAuto(v) { auto = v; lastInput = -99; }

  let confGeo = null; const confMat = new Map();
  function burst(pi, color, count) {
    const c = pi >= 0 ? seatCenter(pi).setY(0.6) : V3(0, 1, 0);
    const cols = color ? [color, '#f4c860', '#ffffff'] : ['#e2549a', '#f4cd25', '#63c6ef', '#26985a', '#dc3434', '#f08a24'];
    // confetti shares one shape and one material per colour, kept for the next burst
    const geo = confGeo || (confGeo = new T.PlaneGeometry(.12, .2));
    const matOf = c => confMat.get(c) || (confMat.set(c, new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })), confMat.get(c));
    for (let i = 0; i < (count || 70); i++) {
      const m = new T.Mesh(geo, matOf(cols[i % cols.length]));
      m.position.copy(c); const a = Math.random() * 6.283, s = 2 + Math.random() * 4;
      m.userData = { v: V3(Math.cos(a) * s * .5, 4 + Math.random() * 5, Math.sin(a) * s * .5), r: V3(Math.random() * 8, Math.random() * 8, 0), life: 2.2 + Math.random() };
      scene.add(m); fx.push(m);
    }
  }
  // what bursts out when a seat completes a set (big = wins the game): the seat's own celebration, or the classic confetti
  const cels = [];
  function celebrate(pi, color, big) {
    const P = st && st.p && st.p[pi], c = seatCenter(pi); let k = null;
    if (!reduce && P) { try { k = CELEBRATE.play(P.cl, scene, [c.x, 0.05, c.z], color || COLORS.css(P.hu), !!big); } catch (e) { console.warn('celebration', e); } }
    if (k) cels.push(k); else burst(pi, color, big ? 120 : 0);
  }
  let coinGeo = null, coinMat = null;
  function coins(from, to, n) {
    if (reduce) return;
    const a = seatCenter(from).setY(.3), b = seatCenter(to).setY(.3);
    // one shared shape and material for every flying coin, so money changing hands never adds graphics memory
    const geo = coinGeo || (coinGeo = new T.CylinderGeometry(.16, .16, .04, 20)), mat = coinMat || (coinMat = new T.MeshStandardMaterial({ color: '#f4c860', metalness: .45, roughness: .3, emissive: '#b07a12', emissiveIntensity: .55 }));
    for (let i = 0; i < Math.min(n || 5, 12); i++) {
      const m = new T.Mesh(geo, mat); m.position.copy(a);
      m.userData = { a, b, t0: clock.elapsedTime + i * 0.08, d: 0.9, coin: 1, life: 99 };
      scene.add(m); fx.push(m);
    }
  }

  let frameErr = 0;
  // When nothing is moving (no card, coin, confetti or die in flight, camera settled, nobody touching the screen)
  // the table is drawn at about 30 frames a second instead of every screen refresh: the avatars and the spinning
  // coin still move smoothly, and phones stay cooler and last longer. Anything that moves brings it back at once.
  let quiet = false, lastDraw = 0;
  function frame(time) {
    const now = typeof time === 'number' ? time : performance.now();
    if (quiet && now - lastDraw < 31) return;
    lastDraw = now;
    try { frameInner(time); } catch (e) { if (frameErr++ < 3) console.error('frame', e); }
  }
  function frameInner(time) {
    // Step time by the display's frame timestamps rather than when this code happens to run: steadier on 120 Hz screens.
    const now = typeof time === 'number' ? time : performance.now();
    const dt = lastT < 0 ? 1 / 60 : clamp((now - lastT) / 1000, 0, 0.05); lastT = now;
    clock.elapsedTime += dt; const t = clock.elapsedTime;
    // While the Quick Play card is up, stop drawing the table (after a moment for cards to settle) so the GPU is free
    // for the spinner: on iPhone the full-screen 3D render was what made the wheel stutter.
    if (paused || (qpHold && t >= qpHoldAt)) return;
    GFX.pace(now, !quiet); GFX.time(reduce ? 2 : t); if (tableObj) tableObj.tick(t); if (sky) sky.tick(reduce ? 2 : t); FINISH.tick(reduce ? 2 : t);
    for (let i = cels.length - 1; i >= 0; i--) if (cels[i].update(dt) === false) cels.splice(i, 1);
    // card tweens
    cardMeshes.forEach(m => {
      const tw = m.userData.tw; if (!tw) return;
      const u = clamp((t - tw.t0) / tw.d, 0, 1); if (u <= 0) return;
      const e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      m.position.lerpVectors(tw.p0, tw.p1, e); m.position.y += Math.sin(Math.PI * e) * tw.arc;
      m.quaternion.slerpQuaternions(tw.q0, tw.q1, e);
      if (u >= 1) { m.userData.tw = null; if (m.userData.hide) m.visible = false; }
    });
    // decor pop-in and ring pulse
    Object.values(bld).forEach(b => { const age = t - b.born; const s = Math.min(1, age * 2.2); const el = s < 1 ? 1 + Math.sin(s * Math.PI) * .35 : 1; b.o.scale.setScalar(Math.max(.01, s * el)); if (b.ring) b.o.material.opacity = .32 + Math.sin(t * 3) * .18; });
    // coin
    if (st && st.ph === 'play') { const p = seatCenter(st.turn).add(V3(0, 0, 0)); const tp = local(st.turn, 0, seatR() + 3.5).setY(1.75); coin.position.lerp(tp, 1 - Math.exp(-dt * 3)); coin.visible = true; }
    else { coin.position.lerp(V3(0, 2.4 + Math.sin(t) * .2, 0), 1 - Math.exp(-dt * 2)); coin.visible = !!(st && st.ph === 'over') || (lobby && !menu); }
    coin.rotation.z = Math.PI / 2; coin.rotation.y += dt * 2.4; coin.position.y += Math.sin(t * 2.5) * 0.12 * dt;
    stepDice(t, dt);
    Object.keys(avs).forEach(k => {
      const i = +k, A = avs[k];
      const want = 1.25; // avatars always stay full size, so emotes and reactions are always visible
      A.s += (want - A.s) * (1 - Math.exp(-dt * 6)); A.a.root.scale.setScalar(Math.max(0.01, A.s));
      A.a.update(t, dt, !!(st && st.ph === 'play' && st.turn === i));
    });
    // name badges always show; the one whose turn it is breathes a little
    labels.forEach((l, i) => { l.visible = true; const k = l.userData.active ? 1 + Math.sin(t * 4) * 0.04 : 1; l.scale.set(2.6 * k, 0.65 * k, 1); });
    // fx
    for (let i = fx.length - 1; i >= 0; i--) {
      const m = fx[i], u = m.userData;
      if (u.coin) {
        const k = (t - u.t0) / u.d; if (k < 0) continue;
        if (k >= 1) { scene.remove(m); fx.splice(i, 1); continue; }
        m.position.lerpVectors(u.a, u.b, k); m.position.y += Math.sin(Math.PI * k) * 2.2; m.rotation.x += dt * 12; continue;
      }
      u.life -= dt; if (u.life <= 0) { scene.remove(m); fx.splice(i, 1); continue; }
      u.v.y -= 9 * dt; u.v.multiplyScalar(Math.pow(0.985, dt * 60)); m.position.addScaledVector(u.v, dt);
      if (m.position.y < 0.02) { m.position.y = 0.02; u.v.set(0, 0, 0); }
      m.rotation.x += u.r.x * dt; m.rotation.y += u.r.y * dt;
    }
    // camera
    const asp = cam.aspect; const far = asp < 0.8 ? 1.55 : asp < 1.2 ? 1.25 : 1;
    measureHud(t);
    const hk = 1 - Math.exp(-dt * 4); hudIn.top += (hudIn.wantTop - hudIn.top) * hk; hudIn.bot += (hudIn.wantBot - hudIn.bot) * hk;
    if (held) lastInput = t;
    if (spin) { camD.az += spin * dt; spin *= Math.exp(-dt * 3); lastInput = t; if (Math.abs(spin) < 0.03) spin = 0; }
    const idle = t - lastInput > 7;
    // settle focus: take a new seat once it has been wanted for a moment, and hold each seat long enough to read it
    if (focusWant !== focusP && t - focusWantAt > 0.35 && t - focusAt > 1.2) { focusP = focusWant; focusAt = t; }
    let slow = 0.75; // seconds the springs take to settle; quick when following a finger
    if (!idle) slow = 0.09;
    if (lobby) { if (idle) { if (!menu) camD.az += dt * 0.06; else camD.az = 2.25; camD.pol = menu ? 1.1 : 0.95; camD.rad = (menu ? 15 : 19) * far; } const sh = menu && asp > 1.1 ? 4.2 : 0; camD.tg.set(-Math.sin(camS.az) * sh, menu ? 0.6 : 0, Math.cos(camS.az) * sh); }
    else if (st && st.ph === 'roll' && auto && idle) { camD.az = camS.az + wrapA(seatAngle(me) - camS.az); camD.pol = 0.68; camD.rad = Math.max(14, fitRad(3.75)); camD.tg.set(0, 0, 0); slow = 0.9; }
    else if (auto && idle) {
      const zoom = t < zoomUntil;
      const fp = zoom ? zoomSeat : focusP;
      const dAz = wrapA(seatAngle(fp) + Math.sin(t * 0.13) * 0.08 - camS.az);
      // a long swing to the far side lifts the camera over the middle, so it arcs past the avatars instead of skimming the felt
      const swing = clamp((Math.abs(dAz) - 0.6) / 2.2, 0, 1);
      camD.az = camS.az + dAz;
      camD.pol = (zoom ? 0.82 : 0.98) - 0.3 * swing; camD.rad = Math.max(zoom ? 13 : 17.5, fitRad(zoom ? 3.5 : 4.7)) * (1 + 0.1 * swing); // wide screens keep their old distances
      camD.tg.copy(seatCenter(fp).multiplyScalar(zoom ? 0.55 : 0.22));
      slow = zoom ? 0.6 : 0.85;
    }
    if (menu && idle) { camS.az = camD.az; camS.pol = camD.pol; camS.rad = camD.rad; camS.tg.copy(camD.tg); for (const k in camV) camV[k] = 0; }
    else {
      camS.az = damp(camS.az, camS.az + wrapA(camD.az - camS.az), 'az', slow, dt);
      camS.pol = damp(camS.pol, camD.pol, 'pol', slow, dt); camS.rad = damp(camS.rad, camD.rad, 'rad', slow, dt);
      camS.tg.set(damp(camS.tg.x, camD.tg.x, 'tx', slow, dt), damp(camS.tg.y, camD.tg.y, 'ty', slow, dt), damp(camS.tg.z, camD.tg.z, 'tz', slow, dt));
    }
    // keep the angles small so they never lose precision after a long game of dragging
    if (Math.abs(camS.az) > 20) { const w = camS.az - wrapA(camS.az); camS.az -= w; camD.az -= w; }
    cam.position.set(camS.tg.x + camS.rad * Math.sin(camS.pol) * Math.cos(camS.az), camS.tg.y + camS.rad * Math.cos(camS.pol), camS.tg.z + camS.rad * Math.sin(camS.pol) * Math.sin(camS.az));
    cam.lookAt(camS.tg);
    // aim the lens at the middle of the uncovered part of the screen, not behind the hand
    const off = (hudIn.bot - hudIn.top) / 2;
    if (Math.abs(off) > 0.5) cam.setViewOffset(vw, vh, 0, off, vw, vh); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
    GFX.render(R, scene, cam, GFX.tier < 1 ? noMirror() : []);
    const camMoving = Object.values(camV).some(v => Math.abs(v) > 0.002);
    quiet = idle && !camMoving && !fx.length && !cels.length && !spin && !held && !Object.keys(dice).length && !cardMeshes.some(m => m.userData.tw);
  }
  // A hidden card turned out to be a different card than the one drawn there (the server keeps hands secret):
  // swap the two cards' places on the table at once, so the right one flies from where it really was.
  function swapCards(a, b) {
    const A = cardMeshes[a], B = cardMeshes[b]; if (!A || !B || a === b) return;
    const p = A.position.clone(), q = A.quaternion.clone(), v = A.visible, k = A.userData.key, tw = A.userData.tw, h = A.userData.hide;
    A.position.copy(B.position); A.quaternion.copy(B.quaternion); A.visible = B.visible; A.userData.key = B.userData.key; A.userData.tw = B.userData.tw; A.userData.hide = B.userData.hide;
    B.position.copy(p); B.quaternion.copy(q); B.visible = v; B.userData.key = k; B.userData.tw = tw; B.userData.hide = h;
  }

  // ---------- dice ----------
  const dice = {}; let diceClearAt = 0;
  function faceUp(v) {
    const X = V3(1, 0, 0), Z = V3(0, 0, 1), q = new T.Quaternion();
    if (v === 1) return q; if (v === 6) return q.setFromAxisAngle(X, Math.PI);
    if (v === 2) return q.setFromAxisAngle(X, -Math.PI / 2); if (v === 5) return q.setFromAxisAngle(X, Math.PI / 2);
    if (v === 3) return q.setFromAxisAngle(Z, Math.PI / 2); return q.setFromAxisAngle(Z, -Math.PI / 2);
  }
  // each seat rolls its own dice design (P.dc); unknown ids roll the classic dice
  const diceFor = pi => DICE.materials((st && st.p && st.p[pi] && st.p[pi].dc) || 'ivory');
  function rollDie(pi, v) {
    diceClearAt = 0;
    let d = dice[pi]; const mats = diceFor(pi);
    if (!d) { const m = new T.Mesh(DICE.geometry(), mats); m.castShadow = true; scene.add(m); d = dice[pi] = { m }; }
    else d.m.material = mats;
    const Rs = seatR();
    const p0 = local(pi, 0, Rs + 2.6).setY(2.6), p1 = local(pi, (Math.random() - .5) * .8, Rs - 2.5).setY(.36);
    const qF = new T.Quaternion().setFromAxisAngle(V3(0, 1, 0), seatYaw(pi) + (Math.random() - .5) * .6).multiply(faceUp(v));
    d.tw = { p0, p1, qF, axis: V3(Math.random() - .5, .3, Math.random() - .5).normalize(), t0: clock.elapsedTime, d: reduce ? 0.01 : 1.5 };
    d.m.position.copy(p0); d.m.visible = true; d.m.scale.setScalar(1);
  }
  function clearDice(delay) { diceClearAt = clock.elapsedTime + (delay || 0); }
  function stepDice(t, dt) {
    Object.keys(dice).forEach(k => {
      const d = dice[k], tw = d.tw;
      if (diceClearAt && t > diceClearAt) { const s = Math.max(0, d.m.scale.x - 3.6 * dt); d.m.scale.setScalar(s); if (s <= 0) { scene.remove(d.m); delete dice[k]; } return; }
      if (!tw) return;
      const u = clamp((t - tw.t0) / tw.d, 0, 1), e = 1 - Math.pow(1 - u, 3);
      d.m.position.lerpVectors(tw.p0, tw.p1, e);
      d.m.position.y = tw.p1.y + (1 - u) * (tw.p0.y - tw.p1.y + .3) * Math.abs(Math.cos(u * Math.PI * 2.5));
      const spin = new T.Quaternion().setFromAxisAngle(tw.axis, Math.pow(1 - e, 1.4) * Math.PI * 6);
      d.m.quaternion.copy(tw.qF).multiply(spin);
      if (u >= 1) { d.m.quaternion.copy(tw.qF); d.tw = null; }
    });
  }

  function react(pi, k) { const A = avs[pi]; if (A) A.a.react(k, clock.elapsedTime, st && st.p && st.p[pi] && st.p[pi].rx); }
  function emote(pi, id) { const A = avs[pi]; return !!(A && A.a.emote && A.a.emote(id, clock.elapsedTime)); }
  function renderer() { return R; }
  window.SCENE = { renderer, react, emote, celebrate, setTable, setSkyline, setPaused(v) { paused = !!v; if (!v) lastT = -1; }, setQpHold(v) { v = !!v; if (v === qpHold) return; qpHold = v; qpHoldAt = (clock ? clock.elapsedTime : 0) + 0.9; if (!v) lastT = -1; }, get tableId() { return tableId; }, rollDie, clearDice, swapCards, wake() { quiet = false; }, setMenu(v) { menu = v; }, init, layout, focus, setFocus, setAuto, setTags, burst, coins, get auto() { return auto; } };
})();
