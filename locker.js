/* Deal Estate — the Locker: one home for everything a player can wear, do and bring to the table.
   A live 3D stage on top, then slot tiles by section. Tapping a slot opens its picker: a big preview, a grid of
   items, and Equip. Planned kinds show as "coming soon" slots. app.js owns the player (name, color, avatar) and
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
  let ped = null, pedRing = null, avG = null, tblG = null, cards = null, plate = null;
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
    sc.add(new T.HemisphereLight('#cfe0ff', '#2a1a10', 1.0));
    const key = new T.DirectionalLight('#fff1d6', 2.0); key.position.set(3, 8, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 7, bottom: -4, near: .5, far: 30 }); sc.add(key);
    const warm = new T.PointLight('#ffb35c', 14, 22, 2); warm.position.set(0, 5, 0); sc.add(warm); ST.warm = warm;
    cam = new T.PerspectiveCamera(34, 1, .1, 120);
    ped = new T.Group();
    const p1 = new T.Mesh(new T.CylinderGeometry(1.45, 1.6, .3, 48), new T.MeshStandardMaterial({ color: '#16384d', roughness: .5, metalness: .2 })); p1.position.y = -.15; p1.receiveShadow = true; ped.add(p1);
    pedRing = new T.Mesh(new T.TorusGeometry(1.5, .05, 10, 64), new T.MeshBasicMaterial({ color: '#f4c860' })); pedRing.rotation.x = Math.PI / 2; ped.add(pedRing);
    const glow = new T.Mesh(new T.CircleGeometry(2.6, 48), new T.MeshBasicMaterial({ color: '#2aa0ff', transparent: true, opacity: .18, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = -.31; ped.add(glow); ST.glow = glow;
    sc.add(ped);
    avG = new T.Group(); sc.add(avG);
    tblG = new T.Group(); sc.add(tblG);
    // a few cards to sit on the table previews
    cards = new T.Group(); const D = window.DE.D;
    const pick = [D.findIndex(d => d.t === 'p' && d.c === 'db'), D.findIndex(d => d.t === 'm' && d.v === 10), D.findIndex(d => d.t === 'p' && d.c === 'rd'), D.findIndex(d => d.a === 'brk'), D.findIndex(d => d.t === 'p' && d.c === 'gr'), D.findIndex(d => d.t === 'm' && d.v === 5), D.findIndex(d => d.t === 'w' && d.multi)].map(i => i < 0 ? 0 : i);
    const geo = new T.BoxGeometry(1, 1.4, .012), edge = new T.MeshStandardMaterial({ color: '#efe8d8' }), back = new T.MeshStandardMaterial({ map: tex(window.ART.backCanvas()) });
    pick.forEach((id, i) => { const m = new T.Mesh(geo, [edge, edge, edge, edge, new T.MeshStandardMaterial({ map: tex(window.ART.faceCanvas(id, 1)), roughness: .5 }), back]); m.castShadow = true; m.rotation.set(-Math.PI / 2, 0, 0); const o = i - 3; m.position.set(o * 1.15, .02 + i * .002, 2.6 + Math.abs(o) * .18); m.rotation.z = -o * .08; cards.add(m); });
    const deck = new T.Mesh(new T.BoxGeometry(1, 1.4, .3), [edge, edge, edge, edge, back, back]); deck.rotation.x = -Math.PI / 2; deck.position.set(-.7, .15, -.2); cards.add(deck);
    cv.addEventListener('pointerdown', e => { const x0 = e.clientX; let last = x0; const mv = ev => { ST.spin += (ev.clientX - last) * .012; last = ev.clientX; }; const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); });
    return true;
  }
  function tex(c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
  function disposeTree(o) { o.traverse(m => { if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); }); }
  function setAvatar(i) {
    if (ST.av === i && ST.avObj) return;
    if (ST.avObj) { avG.remove(ST.avObj.root); ST.avObj.dispose(); }
    ST.avObj = window.AV.make(i); ST.av = i; ST.avObj.root.traverse(m => { if (m.isMesh) m.castShadow = true; }); avG.add(ST.avObj.root); ST.emote = null;
  }
  // the nameplate floating over the avatar, as it looks at the table
  function setPlate(id, hue) {
    const me = H.me(), key = id + '|' + (me.name || 'Player') + '|' + hue + '|' + (!document.fonts || document.fonts.check('40px "Lilita One"'));
    if (plate && plate.userData.key === key) return;
    if (!plate) { plate = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false })); sc.add(plate); }
    if (plate.material.map) plate.material.map.dispose();
    plate.material.map = tex(window.PLATES.canvas(id, { text: me.name || 'Player', col: H.hsl(hue) })); plate.material.needsUpdate = true; plate.userData.key = key;
  }
  function plateURL(id) { const me = H.me(); return window.PLATES.canvas(id, { text: me.name || 'Player', col: H.hsl(me.hue) }).toDataURL('image/png'); }
  function setTableObj(id) {
    if (ST.table === id && ST.tableObj) return;
    if (ST.tableObj) { tblG.remove(ST.tableObj.group); disposeTree(ST.tableObj.group); }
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
    if (mode === 'emote' && o.emote) { ST.emoteId = o.emote; ST.emoteT = -99; }
    if (mode !== 'emote') ST.emoteId = null;
    layoutStage(); resize();
    if (!raf) { clock.getDelta(); raf = requestAnimationFrame(loop); }
  }
  function layoutStage() {
    const m = ST.mode, tg = ST.tableObj.group;
    const showAv = m === 'avatar' || m === 'emote' || m === 'acc' || m === 'plate';
    avG.visible = ped.visible = showAv; cards.visible = m === 'table';
    if (cards.parent !== tg) tg.add(cards);
    if (showAv) { tg.position.set(0, -1.6, -9.5); tg.scale.setScalar(.75); }
    else { tg.position.set(0, 0, 0); tg.scale.setScalar(1); }
    if (ST.die) ST.die.visible = m === 'dice';
  }
  function resize() { if (!ST.host) return; const w = ST.host.clientWidth || 300, h = ST.host.clientHeight || 300; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  function playEmote(id) { if (!ST.avObj) return; ST.avObj.emote(id, clock.elapsedTime); }
  function rollStageDie(t) {
    if (!ST.die) { ST.die = new T.Mesh(new T.BoxGeometry(.72, .72, .72), DICE.materials(ST.dice, R)); ST.die.castShadow = true; sc.add(ST.die); }
    ST.die.material = DICE.materials(ST.dice, R); ST.dieT = t;
    const v = 1 + (Math.random() * 6 | 0); ST.dieQ = faceUp(v).premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (Math.random() - .5) * .8));
    ST.dieAxis = new T.Vector3(Math.random() - .5, .3, Math.random() - .5).normalize();
  }
  function faceUp(v) { const X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1), q = new T.Quaternion(); if (v === 1) return q; if (v === 6) return q.setFromAxisAngle(X, Math.PI); if (v === 2) return q.setFromAxisAngle(X, -Math.PI / 2); if (v === 5) return q.setFromAxisAngle(X, Math.PI / 2); if (v === 3) return q.setFromAxisAngle(Z, Math.PI / 2); return q.setFromAxisAngle(Z, -Math.PI / 2); }
  function loop() {
    raf = 0; if (!ST.host || !ST.host.isConnected || root().hidden || ST.host.closest('[hidden]')) return;
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    const w = ST.host.clientWidth, h = ST.host.clientHeight; if (Math.abs(cam.aspect - w / Math.max(h, 1)) > .01) resize();
    const m = ST.mode, A = ST.avObj;
    if (ST.tableObj) ST.tableObj.tick(t);
    if (m === 'avatar' || m === 'emote' || m === 'acc' || m === 'plate') {
      const top = A ? A.top : 3;
      if (m === 'acc') { cam.position.set(0, top * .62 + 1.2, 8.4); cam.lookAt(0, top * .58 + .1, 0); }
      else if (m === 'emote') { cam.position.set(1.8, top * .75 + 1.6, 8.8); cam.lookAt(0, top * .72 + .15, 0); }
      else if (m === 'plate') { cam.position.set(0, top * .7 + 1.9, 12.6); cam.lookAt(0, top * .62 + .45, 0); if (plate) { plate.position.set(0, top + 1, 0); plate.scale.set(4.6, 1.15, 1); } }
      else { cam.position.set(0, top * .6 + 1.6, 11.8); cam.lookAt(0, top * .46 + .2, 0); }
      avG.rotation.y = ST.spin + (m !== 'emote' ? Math.sin(t * .5) * .25 : 0);
      ST.tableObj.group.rotation.y = t * .05;
      if (m === 'emote' && ST.emoteId && A && !A.emoting && t - ST.emoteT > .7) { playEmote(ST.emoteId); ST.emoteT = t; }
      if (A) A.update(t, dt, false);
    } else if (m === 'table') {
      const a = Math.PI / 2 + ST.spin + t * .06; cam.position.set(Math.cos(a) * 14.5, 10.5, Math.sin(a) * 14.5); cam.lookAt(0, -.6, 0);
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
  // still pictures for tiles: render a scene into a target and read it back
  const thumbs = {};
  function snap(scene, camera, w, h) {
    const rt = new T.WebGLRenderTarget(w, h, { samples: 4 }); rt.texture.colorSpace = T.SRGBColorSpace;
    const px = new Uint8Array(w * h * 4);
    R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, camera); R.readRenderTargetPixels(rt, 0, 0, w, h, px); R.setRenderTarget(null);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    g.putImageData(img, 0, 0); rt.dispose(); return c.toDataURL('image/png');
  }
  function thumb(kind, id) {
    const key = kind + ':' + id + (kind === 'emote' || kind === 'fit' || LO.ACC.includes(kind) ? ':' + H.me().av : '');
    if (thumbs[key]) return thumbs[key];
    if (!ensure()) return '';
    let url = '';
    try {
      const mode = ST.mode, host = ST.host;
      if (kind === 'table') {
        const prevT = ST.table; setTableObj(id); ST.mode = 'table'; layoutStage();
        const c2 = new T.PerspectiveCamera(34, 1.25, .1, 120); c2.position.set(0, 11.5, 14.2); c2.lookAt(0, -.4, 1.2);
        avG.visible = ped.visible = false; if (ST.die) ST.die.visible = false;
        url = snap(sc, c2, 320, 256);
        setTableObj(prevT || LO.get('table'));
        ST.mode = mode; layoutStage();
      } else if (kind === 'dice') {
        const s2 = new T.Scene(); s2.add(new T.HemisphereLight('#cfe0ff', '#2a1a10', 1.1)); const k = new T.DirectionalLight('#fff1d6', 2.2); k.position.set(2, 6, 4); s2.add(k);
        const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), DICE.materials(id, R)); m.rotation.set(.55, .7, 0); s2.add(m);
        const fl = new T.Mesh(new T.CircleGeometry(3, 32), new T.MeshStandardMaterial({ color: '#155e3e', roughness: .95 })); fl.rotation.x = -Math.PI / 2; fl.position.y = -.85; s2.add(fl);
        s2.background = new T.Color('#0f2a3a');
        const c2 = new T.PerspectiveCamera(30, 1, .1, 50); c2.position.set(0, 1.2, 3.4); c2.lookAt(0, 0, 0);
        url = snap(s2, c2, 200, 200); m.geometry.dispose(); fl.geometry.dispose(); fl.material.dispose();
      } else if (kind === 'fit' || LO.ACC.includes(kind)) {
        // an accessory on the player's own avatar: one slot (hat/face/neck), or the whole fit ('fit', id = ACCESSORIES.key)
        const s2 = new T.Scene(); s2.add(new T.HemisphereLight('#ffffff', '#443322', 1.5)); const k = new T.DirectionalLight('#fff1d6', 2.3); k.position.set(2.5, 5, 6); s2.add(k); const rl = new T.DirectionalLight('#9fd4ff', .9); rl.position.set(-4, 2, -3); s2.add(rl);
        const a = window.AV.make(H.me().av), A = a.def.acc;
        a.wear(kind === 'fit' ? LO.fit() : { [kind]: id }); a.root.rotation.y = -.38; s2.add(a.root); a.update(0, 0, false);
        let cy = A.bust[0], size = A.bust[1] * 1.15;
        if (kind === 'hat') { cy = A.bust[0] + A.bust[1] * .22; size = A.bust[1] * 1.5; }
        else if (kind === 'neck') { cy = A.neck.y + .25; size = Math.max(1.7, A.bust[1] * .95); }
        else if (kind === 'fit') { cy = (A.neck.y + A.hat.y) / 2 + .1; size = (A.hat.y - A.neck.y) + 1.9; }
        const c2 = new T.PerspectiveCamera(30, 1, .1, 80), d = size / (2 * Math.tan(15 * Math.PI / 180)); c2.position.set(0, cy + size * .08, d); c2.lookAt(0, cy, 0);
        url = snap(s2, c2, 220, 220); a.dispose();
      } else if (kind === 'emote') {
        const E = EMOTES.byId(id); const key2 = { rain: .62, clap: .43, nope: .24, mic: .56, sweat: .6 }[id] || .5;
        const s2 = new T.Scene(); s2.background = new T.Color('#14324a'); s2.add(new T.HemisphereLight('#ffffff', '#443322', 1.1)); const k = new T.DirectionalLight('#fff1d6', 2); k.position.set(3, 6, 5); s2.add(k);
        const fl = new T.Mesh(new T.CircleGeometry(4, 40), new T.MeshStandardMaterial({ color: '#1f7a52', roughness: .95 })); fl.rotation.x = -Math.PI / 2; s2.add(fl);
        const a = window.AV.make(H.me().av); s2.add(a.root); a.update(0, 0, false); a.emote(id, 0);
        for (let t = 0; t <= key2 * E.d; t += 1 / 30) a.update(t, 1 / 30, false);
        const top = a.top; const c2 = new T.PerspectiveCamera(40, 1, .1, 50); c2.position.set(1.1, top * .8 + 1.0, 6.6); c2.lookAt(0, top * .72 + .2, 0);
        url = snap(s2, c2, 200, 200); a.dispose(); fl.geometry.dispose(); fl.material.dispose();
      }
      if (host) { ST.host = host; }
    } catch (e) { console.warn('thumb', kind, id, e); url = ''; }
    if (url) thumbs[key] = url;
    return url;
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
    const tile = (k) => {
      const K = KN(k);
      if (K.soon) return `<div class="lk-tile soon" aria-label="${esc(K.name)}, coming soon"><span class="hint">${esc(K.soon)}</span><span class="lab">${esc(K.name)}</span></div>`;
      let art = '';
      if (k === 'avatar') art = `<img alt="" src="${H.avImg(me.av)}" style="object-fit:contain;background:radial-gradient(circle at 50% 70%,#1d4a62,#0f2a3a)">`;
      else if (k === 'color') art = `<span class="dots">${H.HUES.slice(0, 4).map(h => `<i style="background:${H.hsl(h)};${h === me.hue ? 'box-shadow:0 0 0 3px #fff' : ''}"></i>`).join('')}</span>`;
      else if (k === 'emote') { const n = LO.get('wheel').filter(Boolean).length; art = `<span class="ring" style="background:conic-gradient(var(--gold) ${n / 8 * 360}deg,rgba(255,255,255,.12) 0);"><span style="position:absolute;inset:16%;border-radius:50%;background:#0f2a3a;display:grid;place-items:center">${n}/8</span></span>`; }
      else if (k === 'victory') art = '<span class="art" data-vsmini="' + esc(LO.get('victory')) + '"></span>';
      else if (k === 'accessory') { const f = LO.fit(), n = LO.ACC.filter(s => f[s] !== 'none').length; art = `<img alt="" src="${thumb('fit', ACCESSORIES.key(f))}" style="background:radial-gradient(circle at 50% 62%,#1d4a62,#0f2a3a)"><span class="lk-cnt">${n}/3</span>`; }
      else if (k === 'nameplate') art = `<img alt="" class="lk-plate" src="${plateURL(LO.get(k))}">`;
      else art = `<img alt="" src="${thumb(k, LO.get(k))}">`;
      const nw = k === 'accessory' ? LO.ACC.some(s => LO.kindNew(s)) : (k === 'emote' || k === 'victory' || k === 'table' || k === 'dice' || k === 'nameplate') && LO.kindNew(k);
      return `<button type="button" class="lk-tile" data-kind="${k}" aria-label="${esc(K.name)}">${art}${nw ? '<span class="lk-new">NEW</span>' : ''}<span class="lab">${esc(K.name)}</span></button>`;
    };
    $('#lkSecs').innerHTML = LO.SECS.map(S => { const ks = LO.KINDS.filter(k => k.sec === S.s); return `<section class="lk-sec"><h3>${esc(S.name)}<small>${esc(S.note)}</small></h3><div class="lk-tiles ${ks.length === 4 ? 'c4' : ''}">${ks.map(k => tile(k.k)).join('')}</div></section>`; }).join('');
    fillMinis($('#lkSecs'));
    stage($('#lkStage'), 'avatar');
  }
  function fillMinis(el) { requestAnimationFrame(() => el.querySelectorAll('[data-vsmini]').forEach(a => { a.innerHTML = ''; a.appendChild(vsMini(a.dataset.vsmini, a.clientWidth || 100, a.clientHeight || 0)); })); }
  const pickNote = { nameplate: 'The badge over your avatar with your name. Everyone at the table sees it.', avatar: 'Seen by everyone at the table.', color: 'Your seat ring, name tag and chat color.', table: 'Your table is used when you host. Guests see it too.', dice: 'Your dice, when you roll for first turn. Everyone sees them.', victory: 'Everyone in the room sees the winner’s screen.', accessory: 'Wear one of each, or None. Everyone at the table sees them.' };
  function items(k) {
    const me = H.me();
    if (k === 'avatar') return window.AV.LIST.map((d, i) => ({ id: i, name: d.name, blurb: d.blurb }));
    if (k === 'color') return H.HUES.map(h => ({ id: h, name: 'Color', blurb: '' }));
    return LO.ITEMS[k];
  }
  const equipped = k => { const me = H.me(); return k === 'avatar' ? me.av : k === 'color' ? me.hue : LO.get(k); };
  function openPick(k) {
    pick = k; sel = k === 'accessory' ? LO.fit() : equipped(k); wheelSel = -1; emoSel = null; if (k === 'accessory') accTab = 'hat'; show('pick'); renderPick();
  }
  function renderPick() {
    const k = pick, K = KN(k), P = $('#lkPick');
    if (k === 'emote') return renderWheel();
    if (k === 'accessory') return renderAcc();
    const list = items(k), taken = H.taken();
    const it = list.find(i => i.id === sel) || list[0];
    const tall = k === 'victory';
    P.innerHTML = `<div class="lk-head"><button type="button" class="lk-back" data-act="back" aria-label="Back">‹</button><h2>${esc(K.name)}</h2></div>
      <div class="lk-big" id="lkBig">${k === 'victory' ? '<button type="button" class="play" data-act="vsplay">▶ Play the full moment</button>' : ''}<div class="cap"><b>${esc(k === 'color' ? 'Seat color' : it.name)}</b><small>${esc(k === 'color' ? 'Rings your seat and name tag' : it.blurb || '')}</small></div></div>
      <p class="lk-note">${esc(pickNote[k] || '')}</p>
      <div class="lk-grid ${tall ? 'tall' : ''} ${k === 'nameplate' ? 'wide' : ''}">${list.map(i => cell(k, i, taken)).join('')}${k === 'table' || k === 'dice' || k === 'victory' || k === 'nameplate' ? '<div class="lk-cell next">Next drop</div>' : ''}</div>
      ${lockBtn(k, sel) || `<button type="button" class="gold lk-eq" data-act="equip" ${sel === equipped(k) ? 'disabled' : ''}>${sel === equipped(k) ? 'Equipped' : 'Equip' + (k === 'victory' ? ' ' + esc(it.name) : '')}</button>`}`;
    const big = $('#lkBig');
    if (k === 'victory') { const a = document.createElement('div'); a.className = 'mini'; big.prepend(a); requestAnimationFrame(() => { const w = big.clientWidth, h = big.clientHeight; const m = vsMini(sel, w); const sk = m.firstChild; const scale = Math.min(w / 390, h / 600); sk.style.transform = `translate(${(w - 390 * scale) / 2}px,${(h - 844 * scale) / 2 + 60 * scale}px) scale(${scale})`; a.replaceWith(m); }); }
    else if (k === 'table') stage(big, 'table', { table: sel });
    else if (k === 'dice') stage(big, 'dice', { dice: sel });
    else if (k === 'avatar') stage(big, 'avatar', { av: sel });
    else if (k === 'color') stage(big, 'avatar', { hue: sel });
    else if (k === 'nameplate') stage(big, 'plate', { plate: sel });
    if (k === 'victory') fillMinis(P);
  }
  // a look still to be earned: say how, and how far along the player is
  function lockBtn(k, id) { const lk = LO.lockOf && id !== equipped(k) && LO.lockOf(k, id); return lk ? `<button type="button" class="lk-eq" disabled>🔒 ${esc(lk.goal)} · ${lk.have}/${lk.need}</button>` : ''; }
  function cell(k, i, taken) {
    const on = i.id === equipped(k), pr = i.id === sel, nw = LO.isNew(k, i.id);
    let art = '';
    if (k === 'avatar') art = `<img alt="" src="${H.avImg(i.id)}" style="object-fit:contain">`;
    else if (k === 'color') art = `<span class="sw" style="background:${H.hsl(i.id)}"></span>`;
    else if (k === 'victory') art = `<span class="mini" data-vsmini="${esc(i.id)}"></span>`;
    else if (k === 'nameplate') art = `<img alt="" class="lk-plate" src="${plateURL(i.id)}">`;
    else art = `<img alt="" src="${thumb(k, i.id)}">`;
    const tk = k === 'avatar' && taken.has(i.id) && !on, lk = !on && LO.lockOf && LO.lockOf(k, i.id);
    return `<button type="button" class="lk-cell ${tk ? 'taken' : ''} ${lk ? 'locked' : ''}" title="${lk ? esc(lk.goal) : ''}" data-id="${esc(String(i.id))}" aria-pressed="${pr}" aria-label="${esc(i.name)}${on ? ', equipped' : ''}">${art}${on ? '<span class="on">✓</span>' : ''}${lk ? '<span class="lk-lock" aria-hidden="true">🔒 ' + lk.have + '/' + lk.need + '</span>' : ''}${nw ? '<span class="lk-new">NEW</span>' : ''}${k === 'color' ? '' : `<span class="lab">${esc(i.name)}</span>`}</button>`;
  }
  // accessories: one picker with a tab per slot (Hat, Eyewear, Neckwear); each slot has a None cell
  const ACC_TABS = { hat: 'Hat', face: 'Eyewear', neck: 'Neckwear' };
  const accSame = () => LO.ACC.every(s => sel[s] === LO.get(s));
  function renderAcc() {
    const P = $('#lkPick'), list = LO.ITEMS[accTab], cur = list.find(i => i.id === sel[accTab]) || list[0];
    const name = s => (LO.ITEMS[s].find(i => i.id === sel[s]) || LO.ITEMS[s][0]).name;
    P.innerHTML = `<div class="lk-head"><button type="button" class="lk-back" data-act="back" aria-label="Back">‹</button><h2>Accessory</h2></div>
      <div class="lk-big" id="lkBig"><div class="cap"><b>${esc(cur.id === 'none' ? 'No ' + ACC_TABS[accTab].toLowerCase() : cur.name)}</b><small>${esc(cur.id === 'none' ? 'This slot stays empty' : cur.blurb)}</small></div></div>
      <div class="lk-atabs" role="tablist">${LO.ACC.map(s => `<button type="button" role="tab" data-acctab="${s}" aria-selected="${s === accTab}">${ACC_TABS[s]}<small>${esc(name(s))}</small>${LO.kindNew(s) ? '<span class="lk-new">NEW</span>' : ''}</button>`).join('')}</div>
      <p class="lk-note">${esc(pickNote.accessory)}</p>
      <div class="lk-grid">${list.map(i => accCell(i)).join('')}<div class="lk-cell next">Next drop</div></div>
      ${LO.ACC.map(s => sel[s] !== LO.get(s) ? lockBtnS(s, sel[s]) : '').find(Boolean) || `<button type="button" class="gold lk-eq" data-act="equip" ${accSame() ? 'disabled' : ''}>${accSame() ? 'Equipped' : 'Equip'}</button>`}`;
    stage($('#lkBig'), 'acc', { fit: sel });
  }
  function lockBtnS(s, id) { const lk = LO.lockOf && LO.lockOf(s, id); return lk ? `<button type="button" class="lk-eq" disabled>🔒 ${esc(lk.goal)} · ${lk.have}/${lk.need}</button>` : ''; }
  function accCell(i) {
    const on = i.id === LO.get(accTab), pr = i.id === sel[accTab], nw = LO.isNew(accTab, i.id), lk = !on && LO.lockOf && LO.lockOf(accTab, i.id);
    const art = i.id === 'none' ? '<span class="lk-none" aria-hidden="true"></span>' : `<img alt="" src="${thumb(accTab, i.id)}">`;
    return `<button type="button" class="lk-cell ${lk ? 'locked' : ''}" title="${lk ? esc(lk.goal) : ''}" data-id="${esc(i.id)}" aria-pressed="${pr}" aria-label="${esc(i.name)}${on ? ', equipped' : ''}${lk ? ', locked: ' + esc(lk.goal) : ''}">${art}${on ? '<span class="on">✓</span>' : ''}${lk ? '<span class="lk-lock" aria-hidden="true">🔒 ' + lk.have + '/' + lk.need + '</span>' : ''}${nw ? '<span class="lk-new">NEW</span>' : ''}<span class="lab">${esc(i.name)}</span></button>`;
  }
  function renderWheel() {
    const P = $('#lkPick'), w = LO.get('wheel');
    const pos = i => { const a = -Math.PI / 2 + i / 8 * Math.PI * 2; return `left:${50 + Math.cos(a) * 38}%;top:${50 + Math.sin(a) * 38}%`; };
    P.innerHTML = `<div class="lk-head"><button type="button" class="lk-back" data-act="back" aria-label="Back">‹</button><h2>Emote wheel</h2></div>
      <div class="lk-wheel">${w.map((id, i) => `<button type="button" class="lk-slot ${id ? 'full' : ''}" data-slot="${i}" aria-pressed="${wheelSel === i}" aria-label="Slot ${i + 1}${id ? ', ' + esc(EMOTES.byId(id).name) : ', empty'}">${id ? `<img alt="" src="${thumb('emote', id)}">` : '+'}</button>`).join('')}
        <div class="lk-hub" id="lkHub"><p id="lkHubP">${emoSel || (wheelSel >= 0 && w[wheelSel]) ? '' : 'Tap an emote, then a slot. Or drag it on.'}</p></div></div>
      <div class="lk-emos"><h3>Your emotes<small>${wheelSel >= 0 && w[wheelSel] ? 'tap Remove to empty the slot' : 'drag onto a slot'}</small></h3>
      <div class="lk-echips">${LO.ITEMS.emote.map(e => `<button type="button" class="lk-echip ${w.includes(e.id) ? 'inw' : ''}" data-emo="${e.id}" aria-pressed="${emoSel === e.id}"><img alt="" src="${thumb('emote', e.id)}">${esc(e.name)}${LO.isNew('emote', e.id) ? ' <span class="lk-new" style="position:static">NEW</span>' : ''}</button>`).join('')}<span class="lk-echip soon">More coming</span></div></div>
      <div class="lk-wbtns">${wheelSel >= 0 && w[wheelSel] ? '<button type="button" data-act="wremove">Remove</button>' : ''}<button type="button" data-act="wclear">Clear wheel</button></div>`;
    [...P.querySelectorAll('.lk-slot')].forEach((b, i) => b.style.cssText = pos(i));
    const cur = emoSel || (wheelSel >= 0 ? w[wheelSel] : null);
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
    if (act === 'back') { H.tap(); if (pick) (pick === 'emote' ? LO.ITEMS.emote : []).forEach(() => { }); pick = null; show('home'); renderHome(); return; }
    if (act === 'vsplay') { H.tap(); fullVictory(sel); return; }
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
      H.tap(); const raw = b.dataset.id; sel = pick === 'avatar' || pick === 'color' ? +raw : raw;
      if (pick !== 'avatar' && pick !== 'color') LO.markSeen(pick, sel);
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
    ['table', 'dice', 'victory', 'nameplate'].forEach(k => LO.set(k, LO.randomOpen(k)));
    LO.ACC.forEach(k => LO.set(k, Math.random() < .6 ? LO.randomOpen(k) : 'none'));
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
