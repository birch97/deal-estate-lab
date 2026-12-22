/* Deal Estate — the Locker: one home for everything a player can wear, do and bring to the table.
   A live 3D stage on top, then slot tiles by section. Tapping a slot opens its picker: a big preview, a grid of
   items, and Equip. Small pictures are drawn one at a time as they scroll into view. app.js owns the player (name, color, avatar) and
   the room; it passes hooks in LOCKER.init and hears about every change through hooks.changed(kind). */
(function () {
  'use strict';
  const T = window.THREE, LO = window.LOADOUT;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let H = null;            // hooks from app.js
  const root = () => $('#locker');
  const KN = k => LO.KINDS.find(x => x.k === k);

  // ---------------- 3D stage ----------------
  let R = null, cv = null, sc = null, cam = null, raf = 0, clock = null;
  const ST = { mode: 'avatar', av: -1, avObj: null, table: '', tableObj: null, spin: 0, dice: 'ivory', die: null, dieT: -9, emote: null, emoteT: -99, hue: 0, host: null };
  let ped = null, pedRing = null, avG = null, tblG = null, cards = null, plate = null, held = null, deckM = null, edgeM = null, cardIds = [];
  function ensure() {
    if (R) return true;
    try {
      cv = document.createElement('canvas');
      R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: false });
      R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
      R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.setClearColor(0x000000, 0);
    } catch (e) { console.warn('locker stage', e); R = null; return false; }
    clock = new T.Clock();
    sc = new T.Scene();
    ST.hemi = new T.HemisphereLight('#cfe0ff', '#2a1a10', 1.0); sc.add(ST.hemi);
    const key = new T.DirectionalLight('#fff1d6', 2.0); key.position.set(3, 8, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 7, bottom: -4, near: .5, far: 30 }); sc.add(key); ST.key = key;
    const warm = new T.PointLight('#ffb35c', 14, 22, 2); warm.position.set(0, 5, 0); sc.add(warm); ST.warm = warm;
    cam = new T.PerspectiveCamera(34, 1, .1, 120);
    ped = new T.Group();
    const p1 = new T.Mesh(new T.CylinderGeometry(1.45, 1.6, .3, 48), new T.MeshStandardMaterial({ color: '#16384d', roughness: .5, metalness: .2 })); p1.position.y = -.15; p1.receiveShadow = true; ped.add(p1);
    pedRing = new T.Mesh(new T.TorusGeometry(1.5, .05, 10, 64), new T.MeshBasicMaterial({ color: '#f4c860' })); pedRing.rotation.x = Math.PI / 2; ped.add(pedRing);
    const glow = new T.Mesh(new T.CircleGeometry(2.6, 48), new T.MeshBasicMaterial({ color: '#2aa0ff', transparent: true, opacity: .18, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = -.31; ped.add(glow); ST.glow = glow;
    sc.add(ped);
    avG = new T.Group(); sc.add(avG);
    tblG = new T.Group(); sc.add(tblG);
    // a few cards to sit on the table previews, and three to hold up when choosing a back or a finish
    cards = new T.Group(); held = new T.Group(); sc.add(held); const D = window.DE.D;
    const pick = [D.findIndex(d => d.t === 'p' && d.c === 'db'), D.findIndex(d => d.t === 'm' && d.v === 10), D.findIndex(d => d.t === 'p' && d.c === 'rd'), D.findIndex(d => d.a === 'brk'), D.findIndex(d => d.t === 'p' && d.c === 'gr'), D.findIndex(d => d.t === 'm' && d.v === 5), D.findIndex(d => d.t === 'w' && d.multi)].map(i => i < 0 ? 0 : i);
    const geo = new T.BoxGeometry(1, 1.4, .012); cardIds = pick; edgeM = new T.MeshStandardMaterial({ color: '#efe8d8' });
    pick.forEach((id, i) => { const m = new T.Mesh(geo, edgeM); m.castShadow = true; m.rotation.set(-Math.PI / 2, 0, 0); const o = i - 3; m.position.set(o * 1.15, .02 + i * .002, 2.6 + Math.abs(o) * .18); m.rotation.z = -o * .08; cards.add(m); });
    [2, 3, 1].forEach((k, i) => { const m = new T.Mesh(geo, edgeM); m.castShadow = true; m.userData.i = k; m.position.set((i - 1) * 1.25, 1.35, (i === 1 ? .5 : 0)); held.add(m); });
    deckM = new T.Mesh(new T.BoxGeometry(1, 1.4, .3), edgeM); deckM.rotation.x = -Math.PI / 2; deckM.position.set(-.7, .15, -.2); cards.add(deckM);
    cv.addEventListener('pointerdown', e => { const x0 = e.clientX; let last = x0; const mv = ev => { ST.spin += (ev.clientX - last) * .012; last = ev.clientX; }; const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); });
    return true;
  }
  // the preview cards in a back and a finish
  const faces = {}; let skinned = '';
  function skinCards(back, finish) {
    if (skinned === back + '|' + finish) return; skinned = back + '|' + finish; const b = CARDBACKS.mat(back);
    const dress = (m, id) => { const f = faces[id] || (faces[id] = new T.MeshStandardMaterial({ map: tex(ART.faceCanvas(id, 1)), roughness: .5 })); m.material = [edgeM, edgeM, edgeM, edgeM, FINISH.mat(f, 'lk' + id, finish), b]; };
    cardIds.forEach((id, i) => dress(cards.children[i], id)); held.children.forEach(m => dress(m, cardIds[m.userData.i])); deckM.material = [edgeM, edgeM, edgeM, edgeM, b, b];
  }
  // one thing on show that is neither a player nor a table: a skyline, a pair of buildings
  function setProp(key, make) { if (ST.propKey === key) return; if (ST.prop) { sc.remove(ST.prop.group); KIT.dispose(ST.prop.group); ST.prop = null; } ST.propKey = key; if (key) { ST.prop = make(); sc.add(ST.prop.group); } sc.fog = ST.prop && ST.prop.fog || null; const p = ST.prop && ST.prop.hemi ? ST.prop : null; ST.hemi.color.set(p ? p.hemi[0] : '#cfe0ff'); ST.hemi.groundColor.set(p ? p.hemi[1] : '#2a1a10'); ST.hemi.intensity = p ? p.hemi[2] : 1; ST.key.color.set(p ? p.key[0] : '#fff1d6'); ST.key.intensity = p ? p.key[1] : 2; }
  const showBuildings = id => () => { const g = new T.Group(), b = add => { const h = BUILDINGS.make(id, add); h.scale.setScalar(add ? 2.1 : 2.4); h.position.set(add ? .72 : -.72, 0, 0); h.rotation.y = add ? -.2 : .25; g.add(h); }; b(false); b(true); return { group: g, tick(t) { g.rotation.y = ST.spin + Math.sin(t * .5) * .35; } }; };
  function tex(c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
  function setAvatar(i) {
    if (ST.av === i && ST.avObj) return;
    if (ST.avObj) { avG.remove(ST.avObj.root); ST.avObj.dispose(); }
    ST.avObj = window.AV.make(i); ST.av = i; avG.add(ST.avObj.root); ST.emote = null;
  }
  // the nameplate floating over the avatar, as it looks at the table
  function setPlate(id, hue) {
    const me = H.me(), key = id + '|' + (me.name || 'Player') + '|' + hue + '|' + (!document.fonts || document.fonts.check('40px "Lilita One"'));
    if (plate && plate.userData.key === key) return;
    if (!plate) { plate = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false })); sc.add(plate); }
    if (plate.material.map) plate.material.map.dispose();
    plate.material.map = tex(window.PLATES.canvas(id, { text: me.name || 'Player', col: H.hsl(hue) })); plate.material.needsUpdate = true; plate.userData.key = key;
  }
  function setTableObj(id) {
    if (ST.table === id && ST.tableObj) return;
    if (ST.tableObj) { tblG.remove(ST.tableObj.group); KIT.dispose(ST.tableObj.group); }
    ST.tableObj = TABLES.build(id, R.capabilities.getMaxAnisotropy()); ST.table = id; tblG.add(ST.tableObj.group); ST.warm.color.set(ST.tableObj.light);
  }
  // put the stage canvas into a container, in a mode
  function stage(host, mode, o) {
    if (!ensure()) { if (host) host.innerHTML = ''; return; }
    o = o || {}; ST.mode = mode; ST.host = host;
    if (cv.parentNode !== host) host.prepend(cv);
    const me = H.me();
    setAvatar(o.av != null ? o.av : me.av);
    ST.avObj.wear(o.fit || LO.fit());
    setTableObj(o.table || LO.get('table'));
    pedRing.material.color.set(H.hsl(o.hue != null ? o.hue : me.hue)); ST.glow.material.color.set(H.hsl(o.hue != null ? o.hue : me.hue));
    ST.dice = o.dice || LO.get('dice');
    if (mode === 'plate') setPlate(o.plate || LO.get('nameplate'), o.hue != null ? o.hue : me.hue);
    if (plate) plate.visible = mode === 'plate';
    skinCards(o.back || LO.get('cardback'), o.finish || LO.get('cardfinish'));
    if (mode === 'sky') setProp('sky' + o.sky, () => SKYLINES.build(o.sky, true)); else if (mode === 'build') setProp('bl' + o.build, showBuildings(o.build)); else setProp('', null);
    if (ST.cel) { ST.cel.stop(); ST.cel = null; } ST.celId = o.cel || null; ST.celT = -9; ST.rx = o.rx || null; ST.rxT = -9; ST.rxN = 0;
    if (mode === 'emote' && o.emote) { ST.emoteId = o.emote; ST.emoteT = -99; }
    if (mode !== 'emote') ST.emoteId = null;
    layoutStage(); resize();
    if (!raf) { clock.getDelta(); raf = requestAnimationFrame(loop); }
  }
  function layoutStage() {
    const m = ST.mode, tg = ST.tableObj.group;
    const showAv = m === 'avatar' || m === 'emote' || m === 'acc' || m === 'plate' || m === 'react', small = showAv || m === 'build' || m === 'cards';
    avG.visible = showAv; ped.visible = showAv || m === 'build'; cards.visible = m === 'table'; held.visible = m === 'cards';
    if (cards.parent !== tg) tg.add(cards);
    if (small) { tg.position.set(0, -1.6, -9.5); tg.scale.setScalar(.75); }
    else { tg.position.set(0, 0, 0); tg.scale.setScalar(1); }
    tg.visible = m !== 'cards'; ped.scale.setScalar(m === 'build' ? 1.15 : 1);
    if (ST.die) ST.die.visible = m === 'dice';
  }
  function resize() { if (!ST.host) return; const w = ST.host.clientWidth || 300, h = ST.host.clientHeight || 300; R.setSize(w, h, false); cam.aspect = w / h; if (ST.host.id === 'lkBig') cam.setViewOffset(w, h, 0, h * .09, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); }
  function playEmote(id) { if (!ST.avObj) return; ST.avObj.emote(id, clock.elapsedTime); }
  function rollStageDie(t) {
    if (!ST.die) { ST.die = new T.Mesh(DICE.geometry(), DICE.materials(ST.dice)); ST.die.castShadow = true; sc.add(ST.die); }
    ST.die.material = DICE.materials(ST.dice); ST.dieT = t;
    const v = 1 + (Math.random() * 6 | 0); ST.dieQ = faceUp(v).premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (Math.random() - .5) * .8));
    ST.dieAxis = new T.Vector3(Math.random() - .5, .3, Math.random() - .5).normalize();
  }
  function faceUp(v) { const X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1), q = new T.Quaternion(); if (v === 1) return q; if (v === 6) return q.setFromAxisAngle(X, Math.PI); if (v === 2) return q.setFromAxisAngle(X, -Math.PI / 2); if (v === 5) return q.setFromAxisAngle(X, Math.PI / 2); if (v === 3) return q.setFromAxisAngle(Z, Math.PI / 2); return q.setFromAxisAngle(Z, -Math.PI / 2); }
  function loop() {
    raf = 0; if (!ST.host || !ST.host.isConnected || root().hidden || ST.host.closest('[hidden]')) return;
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    const w = ST.host.clientWidth, h = ST.host.clientHeight; if (Math.abs(cam.aspect - w / Math.max(h, 1)) > .01) resize();
    const m = ST.mode, A = ST.avObj;
    if (ST.tableObj) ST.tableObj.tick(t); if (ST.prop) ST.prop.tick(t); FINISH.tick(t);
    if (m === 'react' && A) { if (t - ST.rxT > 2.7) { A.react(['cheer', 'sad', 'wave'][ST.rxN++ % 3], t, ST.rx); ST.rxT = t; } }
    if (m === 'react' || m === 'avatar' || m === 'emote' || m === 'acc' || m === 'plate') {
      const top = A ? A.top : 3;
      if (m === 'acc') { cam.position.set(0, top * .62 + 1.2, 8.4); cam.lookAt(0, top * .58 + .1, 0); }
      else if (m === 'emote' || m === 'react') { cam.position.set(1.8, top * .75 + 1.6, 8.8); cam.lookAt(0, top * .72 + .15, 0); }
      else if (m === 'plate') { cam.position.set(0, top * .7 + 1.9, 12.6); cam.lookAt(0, top * .62 + .45, 0); if (plate) { plate.position.set(0, top + 1, 0); plate.scale.set(4.6, 1.15, 1); } }
      else { cam.position.set(0, top * .6 + 1.6, 11.8); cam.lookAt(0, top * .46 + .2, 0); }
      avG.rotation.y = ST.spin + (m === 'acc' && ST.behind ? Math.PI * .86 : 0) + (m !== 'emote' && m !== 'react' ? Math.sin(t * .5) * .25 : 0);
      ST.tableObj.group.rotation.y = t * .05;
      if (m === 'emote' && ST.emoteId && A && !A.emoting && t - ST.emoteT > .7) { playEmote(ST.emoteId); ST.emoteT = t; }
      if (A) A.update(t, dt, false);
    } else if (m === 'table') {
      const a = Math.PI / 2 + ST.spin + t * .06; cam.position.set(Math.cos(a) * 14.5, 10.5, Math.sin(a) * 14.5); cam.lookAt(0, -.6, 0);
    } else if (m === 'sky') {
      const a = Math.PI / 2 + ST.spin + t * .1; cam.position.set(Math.cos(a) * 15, 4.6, Math.sin(a) * 15); cam.lookAt(0, 3.1, 0); ST.tableObj.group.rotation.y = 0;
    } else if (m === 'build') {
      cam.position.set(0, 2.5, 6.6); cam.lookAt(0, .95, 0);
    } else if (m === 'cards') {
      cam.position.set(0, 1.9, 5.1); cam.lookAt(0, 1.28, 0);
      held.children.forEach((c, i) => { const q = t * .8 - i * .5; c.position.y = 1.35 + Math.sin(t * 1.3 + i) * .05; if (ST.flip) c.rotation.set(-.08, ST.spin + Math.PI + Math.sin(q) * .5, (1 - i) * .06); else c.rotation.set(-.08 + Math.sin(q * 1.3) * .12, ST.spin + Math.sin(q) * .45, (1 - i) * .06); });
    } else if (m === 'celebrate') {
      cam.position.set(0, 6.4, 12.4); cam.lookAt(0, 2.1, 0); ST.tableObj.group.rotation.y = 0;
      if (ST.cel) { if (ST.cel.update(dt) === false) ST.cel = null; }
      if (!ST.cel && t - ST.celT > 3.2) { ST.celT = t; ST.cel = CELEBRATE.play(ST.celId, sc, [0, .05, 1.4], '#38b8ff', false) || classic(); }
    } else if (m === 'dice') {
      cam.position.set(0, 3.0, 4.4); cam.lookAt(0, .5, .2);
      if (!ST.die || t - ST.dieT > 2.6) rollStageDie(t);
      const u = Math.min(1, (t - ST.dieT) / 1.5), e = 1 - Math.pow(1 - u, 3), d = ST.die;
      d.visible = true; d.position.set(-1.6 + 1.6 * e, .36 + (1 - u) * 1.3 * Math.abs(Math.cos(u * Math.PI * 2.5)), -.6 + 1.0 * e);
      d.quaternion.copy(ST.dieQ).multiply(new T.Quaternion().setFromAxisAngle(ST.dieAxis, Math.pow(1 - e, 1.4) * Math.PI * 6));
      ST.tableObj.group.rotation.y = 0;
    }
    if (ST.die && m !== 'dice') ST.die.visible = false;
    R.render(sc, cam);
    raf = requestAnimationFrame(loop);
  }
  // the classic confetti, which scene.js throws by itself during a game
  function classic() { const g = new T.Group(); g.position.set(0, .1, 1.4); sc.add(g); const e = FX.emit(g, { c: ['#38b8ff', '#f4c860', '#ffffff'], n: 70, up: 7, v: 3, g: 9, life: 2.2, size: .2, floor: .05 }); let t = 0; return { update(dt) { t += dt; if (t > e.end) { this.stop(); return false; } e.tick(t); return true; }, stop() { sc.remove(g); e.im.dispose(); } }; }

  // ---------------- small pictures ----------------
  // Each kind paints one item and gives back a picture address (or a promise of one). Kept for the session.
  const thumbs = {}, perAv = k => k === 'emote' || k === 'fit' || k === 'reaction' || LO.ACC.includes(k);
  const set3 = (bg, hemi, key) => { const s = new T.Scene(); if (bg) s.background = new T.Color(bg); s.add(new T.HemisphereLight('#ffffff', '#443322', hemi || 1.3)); const k = new T.DirectionalLight('#fff1d6', key || 2.2); k.position.set(2.5, 6, 5); s.add(k); const b = new T.DirectionalLight('#9fd4ff', .9); b.position.set(-4, 2, -3); s.add(b); return s; };
  const camAt = (fov, asp, p, l) => { const c = new T.PerspectiveCamera(fov, asp, .1, 400); c.position.set(p[0], p[1], p[2]); c.lookAt(l[0], l[1], l[2]); return c; };
  const JPG = 'image/jpeg', shoot = (s, c, w, h, type) => AV.snap(s, c, w, h, type);
  const floor = s => { const f = new T.Mesh(new T.CircleGeometry(4, 40), KIT.mat('#1f7a52', { roughness: .95, noRim: 1 })); f.rotation.x = -Math.PI / 2; s.add(f); return f; };
  function moving(id, act, key) {   // the player's avatar a moment into a move
    const s = set3('#14324a', 1.1, 2), f = floor(s), a = AV.make(H.me().av); s.add(a.root); a.update(0, 0, false); const d = act(a); for (let t = 0; t <= key * d; t += 1 / 30) a.update(t, 1 / 30, false);
    const u = shoot(s, camAt(40, 1, [1.1, a.top * .8 + 1, 6.6], [0, a.top * .72 + .2, 0]), 200, 200, JPG); a.dispose(); f.geometry.dispose(); return u;
  }
  const glyphs = { default: 'house', arcade: 'heart', jazz: 'note', orchestra: 'crown', western: 'sun', space: 'star', jungle: 'leaf', kitchen: 'flame', spooky: 'skull', dojo: 'moon', disco: 'spark', musicbox: 'note', surf: 'sun', robot: 'key', choir: 'heart', aqua: 'fish', kazoo: 'note', castle: 'crown', lofi: 'cloud', sports: 'star', farm: 'paw', crystal: 'gem', heist: 'gem', tropical: 'flower', typewriter: 'house', wizard: 'spark' };
  // a sleeve for a sound pack: its own two colors, a waveform and an icon
  function sleeve(id, w, h, big) {
    const i = Math.max(0, SOUNDS.LIST.findIndex(p => p.id === id)), hu = i * 47 % 360, c = KIT.canvas(w, h), g = c.getContext('2d'), q = g.createLinearGradient(0, 0, w, h), r = KIT.rnd(i + 3), u = Math.min(w, h); q.addColorStop(0, `hsl(${hu} 75% 46%)`); q.addColorStop(1, `hsl(${(hu + 60) % 360} 70% 22%)`); g.fillStyle = q; g.fillRect(0, 0, w, h);
    const n = big ? 44 : 17; g.fillStyle = 'rgba(255,255,255,.26)'; for (let k = 0; k < n; k++) { const a = (.1 + .8 * Math.abs(Math.sin(k * (.5 + r() * .1) + i)) * (.5 + r() * .5)) * h * .8; g.beginPath(); g.roundRect((k + .22) * w / n, h * .46 - a / 2, w / n * .56, a, 4); g.fill(); }
    if (big) return c;   // the buttons go on top
    g.beginPath(); g.arc(w / 2, h * .44, u * .25, 0, 7); g.fillStyle = 'rgba(6,16,24,.82)'; g.fill(); KIT.icon(g, glyphs[id] || 'note', w / 2, h * .44, u * .3, `hsl(${(hu + 40) % 360} 95% 76%)`, 'rgba(6,16,24,.6)'); return c;
  }
  function bubbles(id) {   // a quick chat pack as two speech bubbles
    const i = Math.max(0, QUICKCHAT.LIST.findIndex(p => p.id === id)), L = QUICKCHAT.LIST[i], hu = i * 59 % 360, c = KIT.canvas(220, 200), g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 220, 200); q.addColorStop(0, `hsl(${hu} 60% 34%)`); q.addColorStop(1, `hsl(${(hu + 40) % 360} 60% 15%)`); g.fillStyle = q; g.fillRect(0, 0, 220, 200);
    [[L.say[0], 14, 26, '#fffaf0', '#1d1a16'], [L.say[8], 206, 88, `hsl(${hu} 85% 72%)`, '#14100c']].forEach(([t, x, y, b, ink], k) => { let s = 24; do { g.font = '800 ' + --s + 'px Nunito, sans-serif'; } while (g.measureText(t).width > 164 && s > 12); const w = g.measureText(t).width + 26, X = k ? x - w : x; g.fillStyle = b; g.beginPath(); g.roundRect(X, y, w, 46, 16); g.fill(); g.beginPath(); g.moveTo(k ? x - 26 : x + 14, y + 42); g.lineTo(k ? x - 8 : x + 2, y + 60); g.lineTo(k ? x - 12 : x + 32, y + 42); g.fill(); g.fillStyle = ink; g.textBaseline = 'middle'; g.fillText(t, X + 13, y + 24); }); return c;
  }
  const RXT = { default: .12, cash: .55 };   // the moment that tells the story best
  const PAINT = {
    table(id) { const t = TABLES.build(id, 4), s = set3('', 1, 2), p = new T.PointLight(t.light, 14, 22, 2); p.position.set(0, 5, 0); s.add(p, t.group); t.tick(3.2); const u = shoot(s, camAt(34, 1.25, [0, 12.5, 17.4], [0, -.6, .4]), 300, 240); KIT.dispose(t.group); return u; },
    skyline(id) { const k = SKYLINES.build(id, true), s = new T.Scene(), t = TABLES.build('default', 4); s.fog = k.fog; s.background = new T.Color(k.fog.color); s.add(new T.HemisphereLight(k.hemi[0], k.hemi[1], k.hemi[2] * 1.5)); const d = new T.DirectionalLight(k.key[0], k.key[1] * 1.3); d.position.set(6, 18, 8); s.add(d, k.group, t.group); k.tick(3.2); const u = shoot(s, camAt(50, 1.1, [0, 5.4, 17], [0, 1.9, -6]), 264, 240, JPG); KIT.dispose(k.group); KIT.dispose(t.group); return u; },
    dice(id) { const s = set3('#0f2a3a'), f = floor(s), mk = (x, y, z, a, b) => { const m = new T.Mesh(DICE.geometry(), DICE.materials(id)); m.position.set(x, y, z); m.rotation.set(a, b, 0); s.add(m); }; f.position.y = -.5; mk(-.42, 0, 0, .5, .62); mk(.45, -.06, .15, .62 + Math.PI, -.5); const u = shoot(s, camAt(26, 1, [0, .8, 4.3], [0, -.02, 0]), 200, 200, JPG); f.geometry.dispose(); return u; },
    buildings(id) { const s = set3('#14324a'), f = floor(s), a = BUILDINGS.make(id, false), b = BUILDINGS.make(id, true); a.position.x = -.36; b.position.x = .32; a.rotation.y = .35; b.rotation.y = -.25; s.add(a, b); const u = shoot(s, camAt(28, 1, [0, 1.15, 2.9], [0, .36, 0]), 220, 220, JPG); [a, b, f].forEach(KIT.dispose); return u; },
    emote: id => moving(id, a => { a.emote(id, 0); return EMOTES.byId(id).d; }, EMOTES.byId(id).key || { rain: .62, clap: .43, nope: .24, mic: .56, sweat: .6 }[id] || .5),
    reaction: id => moving(id, a => { a.react('cheer', 0, id); return 1.7; }, RXT[id] || .38),
    celebration(id) { const s = set3('#0f2438', 1, 2), f = floor(s), k = id === 'default' ? null : CELEBRATE.play(id, s, [0, .02, 0], '#38b8ff', false); if (k) k.at(k.end * .45); else FX.emit(s, { c: ['#38b8ff', '#f4c860', '#ffffff'], n: 70, up: 7, v: 3, g: 9, life: 2.2, size: .2 }).tick(.6); const u = shoot(s, camAt(40, 1, [0, 3.4, 8.4], [0, 1.9, 0]), 200, 200, JPG); if (k) k.stop(); f.geometry.dispose(); return u; },
    cardback: id => CARDBACKS.url(id), cardfinish: id => FINISH.shot(cardId('gr'), id), sounds: id => sleeve(id, 220, 200).toDataURL(JPG, .9), quickchat: id => bubbles(id).toDataURL('image/png'),
    nameplate: id => { const me = H.me(); return PLATES.canvas(id, { text: me.name || 'Player', col: H.hsl(me.hue) }).toDataURL('image/png'); }, avatar: id => H.avImg(+id),
    // painted win screens are one still frame; the older ones are live HTML (vsMini)
    victory: id => VICTORY.loadFonts(id).then(() => { const d = document.createElement('div'); VICTORIES.mount(id, d, { name: H.me().name || 'Sam', me: false }, .6); return d.firstChild.toDataURL(JPG, .85); }),
  };
  const cardId = c => { const i = window.DE.D.findIndex(d => d.t === 'p' && d.c === c); return i < 0 ? 0 : i; };
  // an accessory on the player's own avatar: one slot, or the whole fit ('fit', id = ACCESSORIES.key)
  function paintFit(kind, id) {
    const s = set3('', 1.5, 2.3), a = AV.make(H.me().av), A = a.def.acc; a.wear(kind === 'fit' ? LO.fit() : { [kind]: id }); a.root.rotation.y = kind === 'back' ? Math.PI - .5 : -.38; s.add(a.root); a.update(1.2, 0, false);
    let cy = A.bust[0], size = A.bust[1] * 1.15;
    if (kind === 'hat') { cy = A.bust[0] + A.bust[1] * .22; size = A.bust[1] * 1.5; } else if (kind === 'neck') { cy = A.neck.y + .25; size = Math.max(1.7, A.bust[1] * .95); } else if (kind === 'fit') { cy = (A.neck.y + A.hat.y) / 2 + .1; size = (A.hat.y - A.neck.y) + 1.9; } else if (kind === 'back') { cy = a.top * .52; size = a.top * 1.35; }
    const d = size / (2 * Math.tan(15 * Math.PI / 180)), u = shoot(s, camAt(30, 1, [0, cy + size * .08, d], [0, cy, 0]), 220, 220); a.dispose(); return u;
  }
  const keyOf = (k, id) => { const me = H.me(); return k + ':' + id + (perAv(k) ? ':' + me.av : k === 'nameplate' || k === 'victory' ? ':' + (me.name || '') + (k === 'nameplate' ? me.hue : '') : ''); };
  /** The picture of an item, at once. '' when it can't be drawn (yet). */
  function thumb(kind, id) {
    const key = keyOf(kind, id); if (typeof thumbs[key] === 'string') return thumbs[key]; let u = '';
    try { u = PAINT[kind] ? PAINT[kind](id) : paintFit(kind, id); } catch (e) { console.warn('thumb', kind, id, e); }
    if (u && u.then) { const p = u; u = ''; if (!thumbs[key]) { thumbs[key] = p; p.then(v => { thumbs[key] = v; fill(key, v); }, () => { delete thumbs[key]; }); } } else if (u) thumbs[key] = u;
    return u;
  }
  // tiles ask with data-th="kind:id"; they are drawn as they come near the screen, one per frame, so scrolling stays smooth
  const queue = []; let pump = 0, eye = null;
  const fill = (key, u) => root().querySelectorAll('img[data-th]').forEach(m => { if (m.dataset.key === key) { m.src = u; m.classList.add('ok'); m.removeAttribute('data-th'); } });
  const pic = (k, id, cls) => { const key = keyOf(k, id), u = typeof thumbs[key] === 'string' ? thumbs[key] : ''; return `<img alt="" class="${cls || ''} ${u ? 'ok' : ''}" ${u ? `src="${u}"` : `data-th="${esc(k + ':' + id)}" data-key="${esc(key)}"`}>`; };
  function work() {
    pump = 0; const m = queue.shift(); if (!m) return;
    if (m.isConnected && m.dataset.th && m.dataset.seen) { const i = m.dataset.th.indexOf(':'), u = thumb(m.dataset.th.slice(0, i), m.dataset.th.slice(i + 1)); if (u) fill(m.dataset.key, u); }
    if (queue.length) pump = setTimeout(() => requestAnimationFrame(work), 12);
  }
  function watch(el) {
    if (!eye) eye = new IntersectionObserver(L => L.forEach(e => { if (e.isIntersecting) { e.target.dataset.seen = 1; queue.push(e.target); eye.unobserve(e.target); if (!pump) pump = setTimeout(() => requestAnimationFrame(work), 30); } }), { root: null, rootMargin: '160px' });
    el.querySelectorAll('img[data-th]').forEach(m => eye.observe(m));
  }
  function vsMini(id, w, h) {
    const k = w / 390, me = H.me();
    const box = document.createElement('div'); box.className = 'mini';
    const inner = document.createElement('div'); inner.className = 'vsmini'; inner.style.transform = 'translate(0px,' + (h ? (h - 844 * k) / 2 : 0) + 'px) scale(' + k + ')';
    inner.style.backgroundImage = 'url(' + thumb('table', LO.get('table')) + ')'; inner.style.backgroundSize = 'cover';
    const sk = window.VICTORY.build(id, { name: me.name || 'Sam', me: false, sets: 3 });
    if (sk) inner.appendChild(sk);
    else { const p = document.createElement('div'); p.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:rgba(4,14,20,.35)'; p.innerHTML = `<div style="background:#fffaf0;color:#1d1a16;border-radius:26px;padding:26px;width:330px;text-align:center;box-shadow:0 0 0 6px rgba(244,200,96,.35)"><div style="font:52px var(--fd);color:#d83a3f">${esc(me.name || 'Sam')} wins!</div><p style="font:700 16px var(--ft)">Three complete sets</p><div style="display:flex;gap:8px;justify-content:center"><i style="width:110px;height:44px;border-radius:14px;background:#d83a3f"></i><i style="width:110px;height:44px;border-radius:14px;background:#f3ead6"></i></div></div>`; inner.appendChild(p); }
    if (sk) { const d = document.createElement('div'); d.className = 'dock'; d.innerHTML = '<i></i><i></i><i></i>'; inner.appendChild(d); }
    box.appendChild(inner); return box;
  }

  // ---------------- pages ----------------
  let page = 'home', pick = null, sel = null, wheelSel = -1, emoSel = null, accTab = 'hat';
  function show(p) { page = p; $('#lkHome').hidden = p !== 'home'; $('#lkPick').hidden = p === 'home'; root().scrollTop = 0; }
  function renderHome() {
    const me = H.me();
    $('#lkDone').hidden = !H.inLobby();
    if (document.activeElement !== $('#iName')) $('#iName').value = me.name;
    const looks = LO.looks(), cur = LO.look();
    $('#lkLooks').innerHTML = looks.map((l, i) => `<button type="button" data-look="${i}" aria-pressed="${i === cur}">Look ${i + 1}</button>`).join('') + (looks.length < 3 ? '<button type="button" class="add" data-look="save">+ Save look</button>' : `<button type="button" class="add" data-look="save">${cur >= 0 ? 'Update look ' + (cur + 1) : 'Replace look 1'}</button>`);
    const tile = k => {
      const K = KN(k); let art = '', sub = '';
      if (k === 'color') { const L = COLORS.LIST; art = `<span class="lk-big1" style="background:${H.hsl(me.hue)}"></span>`; sub = COLORS.name(me.hue) || L[0].name; }
      else if (k === 'emote') { const n = LO.get('wheel').filter(Boolean).length; art = `<span class="ring" style="background:conic-gradient(var(--gold) ${n / 8 * 360}deg,rgba(255,255,255,.12) 0);"><span style="position:absolute;inset:16%;border-radius:50%;background:#0f2a3a;display:grid;place-items:center">${n}/8</span></span>`; }
      else if (k === 'victory' && !VICTORIES.has(LO.get(k))) art = '<span class="art" data-vsmini="' + esc(LO.get('victory')) + '"></span>';
      else if (k === 'accessory') { const f = LO.fit(), n = LO.ACC.filter(s => f[s] !== 'none').length; art = pic('fit', ACCESSORIES.key(f)) + `<span class="lk-cnt">${n}/${LO.ACC.length}</span>`; }
      else if (k === 'avatar') art = pic(k, me.av, 'fitin'); else art = pic(k, LO.get(k), CLS[k]);
      const nw = k === 'accessory' ? LO.ACC.some(s => LO.kindNew(s)) : LO.kindNew(k), n = k === 'accessory' ? LO.ACC.reduce((t, a) => t + LO.ITEMS[a].length - 1, 0) : items(k).length;
      return `<button type="button" class="lk-tile" data-kind="${k}" aria-label="${esc(K.name)}, ${n} to choose from">${art}${nw ? '<span class="lk-new">NEW</span>' : ''}<span class="lab">${esc(K.name)}<small>${esc(sub || n + ' styles')}</small></span></button>`;
    };
    $('#lkSecs').innerHTML = LO.SECS.map(S => { const ks = LO.KINDS.filter(k => k.sec === S.s); return `<section class="lk-sec"><h3>${esc(S.name)}<small>${esc(S.note)}</small></h3><div class="lk-tiles ${ks.length === 4 ? 'c4' : ''}">${ks.map(k => tile(k.k)).join('')}</div></section>`; }).join('');
    fillMinis($('#lkSecs')); watch($('#lkSecs'));
    stage($('#lkStage'), 'avatar');
  }
  function fillMinis(el) { requestAnimationFrame(() => el.querySelectorAll('[data-vsmini]').forEach(a => { a.innerHTML = ''; a.appendChild(vsMini(a.dataset.vsmini, a.clientWidth || 100, a.clientHeight || 0)); })); }
  // how a kind's picture sits in its tile
  const CLS = { nameplate: 'lk-plate', cardback: 'lk-card', cardfinish: 'lk-card', avatar: 'fitin', victory: 'lk-vs' };
  const pickNote = { nameplate: 'The badge over your avatar with your name. Everyone at the table sees it.', avatar: 'Seen by everyone at the table.', color: 'Your seat ring, name tag and chat color.', table: 'Your table is used when you host. Guests see it too.', skyline: 'The world around the table when you host. Guests see it too.', dice: 'Your dice, when you roll for first turn. Everyone sees them.', victory: 'Everyone in the room sees the winner’s screen.', accessory: 'Wear one of each, or None. Everyone at the table sees them.',
    reaction: 'How your avatar cheers, sulks and waves by itself during the game.', celebration: 'Bursts out when you complete a set, and bigger when you win.', buildings: 'Your houses and hotels, on every set you finish.', cardback: 'The back of your cards. The deck wears the host’s.', cardfinish: 'Your cards in hand and on the table. The foil moves as the camera does.', sounds: 'Only you hear these.', quickchat: 'The one-tap lines in your chat panel.' };
  function items(k) {
    if (k === 'avatar') return window.AV.LIST.map((d, i) => ({ id: i, name: d.name, blurb: d.blurb }));
    if (k === 'color') return COLORS.LIST.map(c => ({ id: c.id, name: c.name, blurb: 'Rings your seat and name tag' }));
    return LO.ITEMS[k];
  }
  const equipped = k => { const me = H.me(); return k === 'avatar' ? me.av : k === 'color' ? me.hue : LO.get(k); };
  function openPick(k) {
    pick = k; ST.flip = k === 'cardback'; sel = k === 'accessory' ? LO.fit() : equipped(k); wheelSel = -1; emoSel = null; if (k === 'accessory') accTab = 'hat'; show('pick'); renderPick();
  }
  function renderPick() {
    const k = pick, K = KN(k), P = $('#lkPick');
    if (k === 'emote') return renderWheel();
    if (k === 'accessory') return renderAcc();
    const list = items(k), taken = H.taken();
    const it = list.find(i => i.id === sel) || list[0], grid = { victory: 'tall', cardback: 'tall4', cardfinish: 'tall4', nameplate: 'wide', color: 'sws' }[k] || '';
    const over = k === 'victory' ? '<button type="button" class="play" data-act="vsplay">▶ Full screen</button>' : k === 'cardback' || k === 'cardfinish' ? `<button type="button" class="play" data-act="flip">⟲ Show the ${ST.flip ? 'fronts' : 'backs'}</button>` : '';
    P.innerHTML = `<div class="lk-head"><button type="button" class="lk-back" data-act="back" aria-label="Back">‹</button><h2>${esc(K.name)}</h2><span class="lk-n">${list.length} styles</span></div>
      <div class="lk-big" id="lkBig">${over}<div class="cap"><b>${esc(it.name)}</b><small>${esc(it.blurb || '')}</small></div></div>
      <p class="lk-note">${esc(pickNote[k] || '')}</p>
      <div class="lk-grid ${grid}">${list.map(i => cell(k, i, taken)).join('')}</div>
      ${lockBtn(k, sel) || `<button type="button" class="gold lk-eq" data-act="equip" ${sel === equipped(k) ? 'disabled' : ''}>${sel === equipped(k) ? 'Equipped' : 'Equip ' + esc(it.name)}</button>`}`;
    const big = $('#lkBig');
    if (k === 'victory') vsBig(big);
    else if (k === 'sounds') { big.classList.add('snd'); big.style.backgroundImage = 'url(' + sleeve(sel, 900, 480, true).toDataURL('image/jpeg', .85) + ')'; big.insertAdjacentHTML('afterbegin', '<div class="lk-try">' + [['card', 'Card'], ['bank', 'Money'], ['turn', 'Your turn'], ['no', 'Nope!'], ['stole', 'Steal'], ['set', 'Full set'], ['win', 'Win']].map(q => `<button type="button" data-try="${q[0]}">${q[1]}</button>`).join('') + '</div>'); ST.host = null; }
    else if (k === 'quickchat') { big.classList.add('qch'); big.insertAdjacentHTML('afterbegin', '<div class="lk-says">' + QUICKCHAT.lines(sel).map(t => `<span>${esc(t)}</span>`).join('') + '</div>'); ST.host = null; }
    else stage(big, { table: 'table', skyline: 'sky', dice: 'dice', buildings: 'build', reaction: 'react', celebration: 'celebrate', cardback: 'cards', cardfinish: 'cards', nameplate: 'plate' }[k] || 'avatar', { table: { table: sel }, skyline: { sky: sel }, dice: { dice: sel }, buildings: { build: sel }, reaction: { rx: sel }, celebration: { cel: sel }, cardback: { back: sel }, cardfinish: { finish: sel }, nameplate: { plate: sel }, avatar: { av: sel }, color: { hue: sel } }[k]);
    fillMinis(P); watch(P);
  }
  // the big preview of a win screen: the real thing, playing, scaled down
  function vsBig(big) {
    if (VICTORIES.has(sel)) { const d = document.createElement('div'); d.className = 'lk-vsbig'; big.prepend(d); const me = H.me(), sk = VICTORY.build(sel, { name: me.name || 'Sam', me: false, sets: 3 }); if (sk) d.appendChild(sk); return; }
    const a = document.createElement('div'); a.className = 'mini'; big.prepend(a);
    requestAnimationFrame(() => { const w = big.clientWidth, h = big.clientHeight, m = vsMini(sel, w), sk = m.firstChild, scale = Math.min(w / 390, h / 600); sk.style.transform = `translate(${(w - 390 * scale) / 2}px,${(h - 844 * scale) / 2 + 60 * scale}px) scale(${scale})`; a.replaceWith(m); });
  }
  // a look still to be earned: say how, and how far along the player is
  function lockBtn(k, id) { const lk = LO.lockOf && id !== equipped(k) && LO.lockOf(k, id); return lk ? `<button type="button" class="lk-eq" disabled>🔒 ${esc(lk.goal)} · ${lk.have}/${lk.need}</button>` : ''; }
  function cell(k, i, taken) {
    const on = i.id === equipped(k), pr = i.id === sel, nw = LO.isNew(k, i.id);
    let art = '';
    if (k === 'color') art = `<span class="sw" style="background:${H.hsl(i.id)}"></span>`;
    else if (k === 'victory' && !VICTORIES.has(i.id)) art = `<span class="mini" data-vsmini="${esc(i.id)}"></span>`;
    else art = pic(k, i.id, CLS[k]);
    const tk = k === 'avatar' && taken.has(i.id) && !on, lk = !on && LO.lockOf && LO.lockOf(k, i.id);
    return `<button type="button" class="lk-cell ${tk ? 'taken' : ''} ${lk ? 'locked' : ''}" title="${lk ? esc(lk.goal) : ''}" data-id="${esc(String(i.id))}" aria-pressed="${pr}" aria-label="${esc(i.name)}${on ? ', equipped' : ''}">${art}${on ? '<span class="on">✓</span>' : ''}${lk ? '<span class="lk-lock" aria-hidden="true">🔒 ' + lk.have + '/' + lk.need + '</span>' : ''}${nw ? '<span class="lk-new dot"></span>' : ''}<span class="lab">${esc(i.name)}</span></button>`;
  }
  // accessories: one picker with a tab per slot (Hat, Eyewear, Neckwear, Back); each slot has a None cell
  const ACC_TABS = { hat: 'Hat', face: 'Eyewear', neck: 'Neckwear', back: 'Back' };
  const accSame = () => LO.ACC.every(s => sel[s] === LO.get(s));
  function renderAcc() {
    const P = $('#lkPick'), list = LO.ITEMS[accTab], cur = list.find(i => i.id === sel[accTab]) || list[0];
    const name = s => (LO.ITEMS[s].find(i => i.id === sel[s]) || LO.ITEMS[s][0]).name;
    P.innerHTML = `<div class="lk-head"><button type="button" class="lk-back" data-act="back" aria-label="Back">‹</button><h2>Accessory</h2></div>
      <div class="lk-big" id="lkBig"><div class="cap"><b>${esc(cur.id === 'none' ? accTab === 'back' ? 'Nothing on your back' : 'No ' + ACC_TABS[accTab].toLowerCase() : cur.name)}</b><small>${esc(cur.id === 'none' ? 'This slot stays empty' : cur.blurb)}</small></div></div>
      <div class="lk-atabs" role="tablist">${LO.ACC.map(s => `<button type="button" role="tab" data-acctab="${s}" aria-selected="${s === accTab}">${ACC_TABS[s]}<small>${esc(name(s))}</small>${LO.kindNew(s) ? '<span class="lk-new">NEW</span>' : ''}</button>`).join('')}</div>
      <p class="lk-note">${esc(pickNote.accessory)}</p>
      <div class="lk-grid">${list.map(i => accCell(i)).join('')}</div>
      ${LO.ACC.map(s => sel[s] !== LO.get(s) ? lockBtnS(s, sel[s]) : '').find(Boolean) || `<button type="button" class="gold lk-eq" data-act="equip" ${accSame() ? 'disabled' : ''}>${accSame() ? 'Equipped' : 'Equip'}</button>`}`;
    stage($('#lkBig'), 'acc', { fit: sel }); ST.behind = accTab === 'back'; watch(P);
  }
  function lockBtnS(s, id) { const lk = LO.lockOf && LO.lockOf(s, id); return lk ? `<button type="button" class="lk-eq" disabled>🔒 ${esc(lk.goal)} · ${lk.have}/${lk.need}</button>` : ''; }
  function accCell(i) {
    const on = i.id === LO.get(accTab), pr = i.id === sel[accTab], nw = LO.isNew(accTab, i.id), lk = !on && LO.lockOf && LO.lockOf(accTab, i.id);
    const art = i.id === 'none' ? '<span class="lk-none" aria-hidden="true"></span>' : pic(accTab, i.id);
    return `<button type="button" class="lk-cell ${lk ? 'locked' : ''}" title="${lk ? esc(lk.goal) : ''}" data-id="${esc(i.id)}" aria-pressed="${pr}" aria-label="${esc(i.name)}${on ? ', equipped' : ''}${lk ? ', locked: ' + esc(lk.goal) : ''}">${art}${on ? '<span class="on">✓</span>' : ''}${lk ? '<span class="lk-lock" aria-hidden="true">🔒 ' + lk.have + '/' + lk.need + '</span>' : ''}${nw ? '<span class="lk-new dot"></span>' : ''}<span class="lab">${esc(i.name)}</span></button>`;
  }
  function renderWheel() {
    const P = $('#lkPick'), w = LO.get('wheel');
    const pos = i => { const a = -Math.PI / 2 + i / 8 * Math.PI * 2; return `left:${50 + Math.cos(a) * 38}%;top:${50 + Math.sin(a) * 38}%`; };
    P.innerHTML = `<div class="lk-head"><button type="button" class="lk-back" data-act="back" aria-label="Back">‹</button><h2>Emote wheel</h2></div>
      <div class="lk-wheel">${w.map((id, i) => `<button type="button" class="lk-slot ${id ? 'full' : ''}" data-slot="${i}" aria-pressed="${wheelSel === i}" aria-label="Slot ${i + 1}${id ? ', ' + esc(EMOTES.byId(id).name) : ', empty'}">${id ? pic('emote', id) : '+'}</button>`).join('')}
        <div class="lk-hub" id="lkHub"><p id="lkHubP">${emoSel || (wheelSel >= 0 && w[wheelSel]) ? '' : 'Tap an emote, then a slot'}</p></div></div>
      <div class="lk-emos"><h3>Your emotes<small>${wheelSel >= 0 && w[wheelSel] ? 'tap Remove to empty the slot' : LO.ITEMS.emote.length + ' to choose from'}</small></h3>
      <div class="lk-echips">${LO.ITEMS.emote.map(e => `<button type="button" class="lk-echip ${w.includes(e.id) ? 'inw' : ''}" data-emo="${e.id}" aria-pressed="${emoSel === e.id}">${pic('emote', e.id)}<b>${esc(e.name)}</b>${LO.isNew('emote', e.id) ? '<span class="lk-new dot"></span>' : ''}</button>`).join('')}</div></div>
      <div class="lk-wbtns">${wheelSel >= 0 && w[wheelSel] ? '<button type="button" data-act="wremove">Remove</button>' : ''}<button type="button" data-act="wclear">Clear wheel</button></div>`;
    [...P.querySelectorAll('.lk-slot')].forEach((b, i) => b.style.cssText = pos(i));
    const cur = emoSel || (wheelSel >= 0 ? w[wheelSel] : null);
    watch(P);
    if (cur) stage($('#lkHub'), 'emote', { emote: cur }); else { ST.host = null; }
  }
  function place(slot, id) { const w = LO.get('wheel'); const j = w.indexOf(id); if (j >= 0) w[j] = w[slot]; w[slot] = id; LO.set('wheel', w); LO.markSeen('emote', id); H.changed('wheel'); }

  function onClick(e) {
    const b = e.target.closest('button,[data-kind]'); if (!b || !root().contains(b)) return;
    const act = b.dataset.act;
    if (b.id === 'lkDone') { H.tap(); H.close(); return; }
    if (b.id === 'lkRand') { H.tap(); randomize(); return; }
    if (b.id === 'lkPrev') { H.tap(); const w = LO.get('wheel').filter(Boolean); if (!w.length) return; ST.prevI = ((ST.prevI || 0) + 1) % w.length; playEmote(w[ST.prevI]); return; }
    if (b.dataset.look != null) { H.tap(); looks(b.dataset.look); return; }
    if (b.dataset.kind) { H.tap(); openPick(b.dataset.kind); return; }
    if (act === 'back') { H.tap(); (pick === 'accessory' ? LO.ACC : [pick]).forEach(LO.seeAll); pick = null; show('home'); renderHome(); return; }
    if (act === 'vsplay') { H.tap(); fullVictory(sel); return; }
    if (act === 'flip') { H.tap(); ST.flip = !ST.flip; renderPick(); return; }
    if (b.dataset.try) { H.trySound(sel, b.dataset.try); return; }
    if (act === 'equip') { equip(); return; }
    if (act === 'wclear') { H.tap(); LO.set('wheel', []); wheelSel = -1; H.changed('wheel'); renderWheel(); return; }
    if (act === 'wremove') { H.tap(); const w = LO.get('wheel'); w[wheelSel] = null; LO.set('wheel', w); wheelSel = -1; H.changed('wheel'); renderWheel(); return; }
    if (b.dataset.slot != null) {
      H.tap(); const i = +b.dataset.slot;
      if (emoSel) { place(i, emoSel); emoSel = null; wheelSel = i; }
      else wheelSel = wheelSel === i ? -1 : i;
      renderWheel(); return;
    }
    if (b.dataset.emo) { if (dragged) return; H.tap(); emoSel = emoSel === b.dataset.emo ? null : b.dataset.emo; LO.markSeen('emote', b.dataset.emo); if (emoSel && wheelSel >= 0) { place(wheelSel, emoSel); emoSel = null; } renderWheel(); return; }
    if (b.dataset.acctab) { H.tap(); accTab = b.dataset.acctab; renderAcc(); return; }
    if (b.dataset.id != null && pick === 'accessory') { H.tap(); sel = Object.assign({}, sel, { [accTab]: b.dataset.id }); LO.markSeen(accTab, b.dataset.id); renderAcc(); return; }
    if (b.dataset.id != null && pick) {
      if (pick !== 'sounds') H.tap(); const raw = b.dataset.id; sel = pick === 'avatar' || pick === 'color' ? +raw : raw;
      if (pick !== 'avatar' && pick !== 'color') LO.markSeen(pick, sel);
      if (pick === 'sounds') H.trySound(sel, 'set');
      renderPick(); return;
    }
  }
  function equip() {
    const k = pick;
    if (k === 'accessory') { if (accSame() || LO.ACC.some(s => sel[s] !== LO.get(s) && LO.lockOf(s, sel[s]))) return; LO.ACC.forEach(s => { LO.set(s, sel[s]); LO.markSeen(s, sel[s]); }); H.changed(k); H.sound('set'); renderAcc(); return; }
    if (sel === equipped(k)) return;
    if (k === 'avatar') { if (H.taken().has(sel)) { H.toast('Another player at this table has that avatar'); return; } H.setAv(sel); }
    else if (k === 'color') H.setHue(sel);
    else { if (!LO.set(k, sel)) { H.toast('Not unlocked yet'); return; } LO.markSeen(k, sel); }
    H.changed(k); H.sound('set'); renderPick();
  }
  function randomize() {
    const taken = H.taken(); const avs = window.AV.LIST.map((_, i) => i).filter(i => !taken.has(i));
    H.setAv(avs[Math.random() * avs.length | 0]); H.setHue(H.HUES[Math.random() * H.HUES.length | 0]);
    Object.keys(LO.DEF).filter(k => !LO.ACC.includes(k)).forEach(k => LO.set(k, LO.randomOpen(k)));
    LO.ACC.forEach(k => LO.set(k, Math.random() < (k === 'back' ? .4 : .6) ? LO.randomOpen(k) : 'none'));
    H.changed('all'); renderHome(); playEmote(LO.get('wheel').filter(Boolean)[0] || 'rain');
  }
  function looks(v) {
    const me = H.me();
    if (v === 'save') { const i = LO.look(); const n = LO.looks().length; LO.saveLook(n >= 3 ? (i >= 0 ? i : 0) : null, { av: me.av, hue: me.hue }); H.toast('Look saved'); }
    else { const lk = LO.useLook(+v); if (lk) { if (lk.av != null && !H.taken().has(lk.av)) H.setAv(lk.av); if (lk.hue != null) H.setHue(lk.hue); H.changed('all'); } }
    renderHome();
  }
  // full-screen victory preview, over the player's table
  function fullVictory(id) {
    let ov = $('#vsPrev'); if (!ov) { ov = document.createElement('div'); ov.id = 'vsPrev'; document.body.appendChild(ov); ov.onclick = () => { ov.hidden = true; ov.innerHTML = ''; }; }
    const me = H.me(); ov.innerHTML = `<div class="bgimg" style="background-image:url(${thumb('table', LO.get('table'))})"></div>`;
    window.VICTORY.loadFonts(id).then(() => {
      const sk = window.VICTORY.build(id, { name: me.name || 'Player', me: false, sets: 3 });
      if (sk) ov.appendChild(sk); else { const p = document.createElement('div'); p.className = 'vsk'; p.innerHTML = `<div class="c"><div class="panel" style="text-align:center"><h1 style="font-size:52px;color:var(--red)">${esc(me.name || 'Player')} wins!</h1><p class="tag">Three complete sets</p></div></div>`; ov.appendChild(p); }
      const x = document.createElement('button'); x.className = 'gold x'; x.textContent = 'Close preview'; ov.appendChild(x);
    });
    ov.hidden = false; H.sound('win');
  }
  // drag an emote chip onto a wheel slot
  let dragged = false;
  function onDown(e) {
    const chip = e.target.closest('.lk-echip[data-emo]'); if (!chip) return;
    const id = chip.dataset.emo, x0 = e.clientX, y0 = e.clientY; let gh = null; dragged = false;
    const mv = ev => {
      if (!gh && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 10) return;
      if (!gh) { gh = document.createElement('div'); gh.className = 'lk-ghost'; gh.innerHTML = `<img alt="" src="${thumb('emote', id)}">`; document.body.appendChild(gh); dragged = true; }
      gh.style.left = ev.clientX + 'px'; gh.style.top = ev.clientY + 'px';
      root().querySelectorAll('.lk-slot').forEach(s => s.classList.remove('drop'));
      const s = document.elementFromPoint(ev.clientX, ev.clientY); const sl = s && s.closest('.lk-slot'); if (sl) sl.classList.add('drop');
    };
    const up = ev => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      if (gh) { gh.remove(); const s = document.elementFromPoint(ev.clientX, ev.clientY); const sl = s && s.closest('.lk-slot'); if (sl) { place(+sl.dataset.slot, id); wheelSel = +sl.dataset.slot; emoSel = null; H.tap(); renderWheel(); } else root().querySelectorAll('.lk-slot').forEach(x => x.classList.remove('drop')); setTimeout(() => { dragged = false; }, 0); }
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }

  function init(hooks) {
    H = hooks;
    const el = root();
    el.innerHTML = `<div class="lk-page" id="lkHome">
      <header class="lk-top"><div class="lk-name"><input id="iName" maxlength="14" autocomplete="off" placeholder="Your name" aria-label="Player name"><small>✎ Edit name</small></div>
        <div class="lk-acts"><button type="button" id="lkDone" class="gold lk-done" hidden>Done</button><button type="button" id="lkRand">🎲 Randomize</button><button type="button" id="lkPrev">▶ Preview emote</button></div></header>
      <div class="lk-stage" id="lkStage"><p>⟲ drag to spin</p></div>
      <div class="lk-looks" id="lkLooks"></div>
      <div id="lkSecs"></div></div>
      <div class="lk-page" id="lkPick" hidden></div>`;
    el.addEventListener('click', onClick);
    el.addEventListener('pointerdown', onDown);
    $('#iName').addEventListener('input', () => H.nameInput($('#iName').value));
    $('#iName').addEventListener('change', () => H.setName());
    $('#iName').addEventListener('keydown', e => { if (e.key === 'Enter') $('#iName').blur(); });
    $('#iName').addEventListener('blur', () => H.setName());
    addEventListener('resize', () => { if (R && ST.host) resize(); });
  }
  function open(where) {
    root().hidden = false; pick = null; show('home'); renderHome();
    if (where && where !== 'home') openPick(where);
  }
  function close() { root().hidden = true; ST.host = null; if (ST.avObj && ST.avObj.emoting) ST.avObj.emote(null, 0); }
  function refresh() { if (root().hidden) return; if (page === 'home') renderHome(); else renderPick(); }
  /** emote icon for the in-game wheel (same art as the locker) */
  function emoteIcon(id) { return thumb('emote', id); }
  window.LOCKER = { init, open, close, refresh, emoteIcon, get isOpen() { return !root().hidden; } };
})();
