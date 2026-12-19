/* Deal Estate — five eccentric 3D avatars built from primitives. */
(function () {
  'use strict';
  const T = window.THREE;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const M = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: .45 }, o || {}));
  const mesh = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; return m; };
  const sph = (r, mat, x, y, z, seg) => mesh(new T.SphereGeometry(r, seg || 24, seg ? Math.max(8, seg / 2) : 16), mat, x, y, z);
  const tube = (pts, r, mat) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p))), 24, r, 10, false), mat);
  function eye(r, x, y, z, iris) {
    const g = new T.Group(); g.position.set(x, y, z);
    g.add(sph(r, M('#ffffff', { roughness: .2 })));
    const p = sph(r * .48, M(iris || '#111111', { roughness: .1 }), 0, 0, r * .62); g.add(p);
    g.userData.pupil = p; return g;
  }

  const LIST = [
    {
      name: 'Zorp', blurb: 'Three-eyed alien landlord', color: '#7cf06a',
      // accessory anchors, in the avatar's own space: hat on the crown, glasses on the eye line, neckwear as a ring
      acc: { hat: { y: 3.5, z: .1, w: .74, tilt: -.05 }, face: { y: 2.32, z: .78, s: .62 }, neck: { y: 1.38, z: .02, r: .62, dip: .2 }, bust: [2.7, 2.3] },
      build() {
        const g = new T.Group(); const skin = M('#7cf06a', { emissive: '#1d5a12', emissiveIntensity: .35, roughness: .3 });
        const body = mesh(new T.CapsuleGeometry(.55, .9, 8, 16), skin, 0, .95, 0); g.add(body);
        const suit = mesh(new T.CylinderGeometry(.6, .7, .7, 24), M('#2b2f5e', { metalness: .4 }), 0, .7, 0); g.add(suit);
        const head = sph(.78, skin, 0, 2.2, 0); head.scale.set(1.15, .9, 1); g.add(head);
        const stalks = [];
        [-.42, 0, .42].forEach((x, i) => {
          const s = new T.Group(); s.position.set(x, 2.75, .1);
          s.add(mesh(new T.CylinderGeometry(.05, .07, .55, 8), skin, 0, .27, 0));
          const e = eye(.17, 0, .62, 0, ['#ff2fd2', '#2fd2ff', '#ffd22f'][i]); s.add(e); s.userData.e = e;
          g.add(s); stalks.push(s);
        });
        const mouth = mesh(new T.TorusGeometry(.28, .05, 8, 20, Math.PI), M('#1a3d12'), 0, 2.0, .7); mouth.rotation.z = Math.PI; g.add(mouth);
        [-1, 1].forEach(sd => { const a = tube([[sd * .5, 1.3, 0], [sd * .95, 1.1, .3], [sd * 1.05, .7, .6]], .07, skin); g.add(a); g.add(sph(.13, skin, sd * 1.05, .68, .62)); });
        return { g, parts: { hat: stalks[1], face: head }, anim(t) { stalks.forEach((s, i) => { s.rotation.z = Math.sin(t * 1.6 + i * 2) * .25; s.rotation.x = Math.cos(t * 1.3 + i) * .15; s.userData.e.userData.pupil.position.x = Math.sin(t * .9 + i) * .05; }); head.rotation.y = Math.sin(t * .5) * .2; } };
      },
    },
    {
      name: 'Duchess Plume', blurb: 'Flamingo with a monocle and pearls', color: '#ff6fb1',
      acc: { hat: { y: 3.13, z: .27, w: .72, tilt: -.15 }, face: { y: 2.93, z: .66, s: .42 }, neck: { y: 1.9, z: .4, r: .2, dip: .35, pend: 2.2 }, bust: [2.85, 1.35] },
      build() {
        const g = new T.Group(); const pink = M('#ff6fb1', { roughness: .55 });
        const body = sph(.75, pink, 0, .9, 0); body.scale.set(1, 1.15, .9); g.add(body);
        [-1, 1].forEach(sd => { const w = sph(.45, M('#ff4f9a'), sd * .7, 1.0, -.05); w.scale.set(.4, 1, .8); w.rotation.z = sd * .4; g.add(w); });
        const neck = tube([[0, 1.5, .2], [0, 2.0, .45], [0, 2.4, .1], [0, 2.75, .25]], .14, pink); g.add(neck);
        const head = new T.Group(); head.position.set(0, 2.85, .3); g.add(head);
        head.add(sph(.33, pink));
        const beak = mesh(new T.ConeGeometry(.13, .5, 16), M('#f4eee2'), 0, -.12, .42); beak.rotation.x = Math.PI / 2 + .6; head.add(beak);
        const tip = mesh(new T.ConeGeometry(.08, .2, 12), M('#1b1b1b'), 0, -.32, .6); tip.rotation.x = Math.PI / 2 + 1.1; head.add(tip);
        head.add(eye(.09, -.2, .08, .24, '#3b2200')); const re = eye(.09, .2, .08, .24, '#3b2200'); head.add(re);
        const mono = mesh(new T.TorusGeometry(.13, .025, 8, 24), M('#f4c860', { metalness: .9, roughness: .2 }), .2, .08, .3); mono.userData.acc = 'face'; head.add(mono);
        { const str = mesh(new T.CylinderGeometry(.005, .005, .5, 4), M('#f4c860', { metalness: .9 }), .3, -.15, .3); str.userData.acc = 'face'; head.add(str); }
        for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; const pr = sph(.06, M('#fffaf0', { roughness: .15 }), Math.cos(a) * .3, 1.62 + Math.sin(a * 2) * .02, Math.sin(a) * .3 + .1, 12); pr.userData.acc = 'neck'; g.add(pr); }
        const crest = new T.Group(); crest.position.set(0, .3, -.05); head.add(crest);
        [-.25, 0, .25].forEach((r, i) => { const f = mesh(new T.ConeGeometry(.05, .45, 8), M(['#ffd23f', '#3fe0ff', '#ffd23f'][i]), 0, .2, 0); f.rotation.z = r; crest.add(f); });
        return { g, parts: { hat: head, face: head }, anim(t) { head.position.y = 2.85 + Math.sin(t * 2.2) * .06; head.rotation.y = Math.sin(t * .8) * .35; head.rotation.z = Math.sin(t * 1.1) * .1; crest.rotation.z = Math.sin(t * 3) * .15; } };
      },
    },
    {
      name: 'Octavius Inkwell', blurb: 'Octopus mogul with a gold chain', color: '#9b5cff',
      acc: { hat: { y: 3.02, z: 0, w: 1.5, tilt: -.08 }, face: { y: 1.88, z: 1.03, s: .74 }, neck: { y: 1.15, z: .3, r: .62, dip: .25 }, bust: [2.25, 2.6] },
      build() {
        const g = new T.Group(); const skin = M('#9b5cff', { roughness: .35, emissive: '#2a0d5a', emissiveIntensity: .3 });
        const head = sph(.95, skin, 0, 2.0, 0); head.scale.set(1, 1.2, 1); g.add(head);
        const spots = M('#c79bff'); [[.5, 2.6, .55], [-.4, 2.8, .5], [.1, 3.0, .6], [-.7, 2.2, .55]].forEach(p => g.add(sph(.09, spots, ...p, 12)));
        const le = eye(.24, -.36, 1.85, .78, '#ffb300'), rEye = eye(.24, .36, 1.85, .78, '#ffb300'); g.add(le, rEye);
        const lid = M('#7a3fe0');
        const lids = [-.36, .36].map(x => { const l = sph(.26, lid, x, 1.95, .78); l.scale.set(1, .5, 1); g.add(l); return l; });
        const chain = mesh(new T.TorusGeometry(.6, .05, 8, 40), M('#f4c860', { metalness: .95, roughness: .2 }), 0, 1.15, .3); chain.rotation.x = Math.PI / 2.3; chain.userData.acc = 'neck'; g.add(chain);
        const med = mesh(new T.CylinderGeometry(.2, .2, .05, 24), M('#f4c860', { metalness: .95, roughness: .2 }), 0, .85, .82); med.rotation.x = Math.PI / 2; med.userData.acc = 'neck'; g.add(med);
        const arms = [];
        for (let i = 0; i < 6; i++) {
          const a = new T.Group(); const ang = -Math.PI / 2 + (i - 2.5) * .5; a.position.set(Math.cos(ang) * .6, 1.2, Math.sin(ang) * -.1 + .2); a.rotation.y = -ang - Math.PI / 2;
          const segs = []; for (let k = 0; k < 7; k++) { const s = sph(.2 - k * .022, skin, 0, 0, 0, 14); a.add(s); segs.push(s); }
          a.userData.segs = segs; a.userData.ph = i; g.add(a); arms.push(a);
        }
        return { g, anim(t) {
          arms.forEach(a => a.userData.segs.forEach((s, k) => { const w = Math.sin(t * 2 + a.userData.ph + k * .6) * .12 * k; s.position.set(w, -k * .2 + Math.sin(k * .5) * .1, k * .14); }));
          const blink = (t % 4) < .15 ? 1 : 0; lids.forEach(l => { l.scale.y = blink ? 1 : .45; l.position.y = blink ? 1.86 : 1.98; });
          head.rotation.z = Math.sin(t * .7) * .06;
        } };
      },
    },
    {
      name: 'Unit-9', blurb: 'Retro robot with a TV face', color: '#5ad1e6',
      acc: { hat: { y: 2.75, z: 0, w: 1.2, tilt: -.05 }, face: { y: 2.34, z: .5, s: .4 }, neck: { y: 1.58, z: .02, r: .58, dip: .12 }, bust: [2.35, 1.9] },
      build() {
        const g = new T.Group(); const chrome = M('#c9d2dc', { metalness: .85, roughness: .25 }), dark = M('#2b3440', { metalness: .6, roughness: .4 });
        g.add(mesh(new T.BoxGeometry(1.3, 1.2, .8), chrome, 0, .9, 0));
        g.add(mesh(new T.BoxGeometry(.8, .5, .05), dark, 0, 1.0, .42));
        const lights = []; [-.25, 0, .25].forEach((x, i) => { const l = sph(.06, M(['#ff3b3b', '#ffd23f', '#3bff7a'][i], { emissive: ['#ff3b3b', '#ffd23f', '#3bff7a'][i], emissiveIntensity: 1 }), x, 1.0, .46, 10); g.add(l); lights.push(l); });
        [-1, 1].forEach(sd => { g.add(sph(.28, dark, sd * .78, 1.35, 0)); g.add(mesh(new T.CylinderGeometry(.09, .09, .9, 10), chrome, sd * .85, .85, .1)); g.add(mesh(new T.TorusGeometry(.14, .05, 8, 16, Math.PI * 1.5), dark, sd * .85, .35, .15)); });
        g.add(mesh(new T.CylinderGeometry(.18, .22, .25, 12), dark, 0, 1.62, 0));
        const head = new T.Group(); head.position.set(0, 2.25, 0); g.add(head);
        head.add(mesh(new T.BoxGeometry(1.25, 1.0, .9), M('#e8b04b', { metalness: .5, roughness: .35 })));
        const cv = document.createElement('canvas'); cv.width = 128; cv.height = 96; const cx = cv.getContext('2d');
        const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
        const drawFace = (blink, smile) => { cx.fillStyle = '#062a30'; cx.fillRect(0, 0, 128, 96); cx.fillStyle = '#5ae6ff'; if (blink) { cx.fillRect(30, 38, 20, 5); cx.fillRect(78, 38, 20, 5); } else { cx.fillRect(32, 26, 16, 22); cx.fillRect(80, 26, 16, 22); } cx.fillRect(40, 64, 48, 6); if (smile) { cx.fillRect(34, 58, 8, 8); cx.fillRect(86, 58, 8, 8); } for (let y = 0; y < 96; y += 4) { cx.fillStyle = 'rgba(0,0,0,.18)'; cx.fillRect(0, y, 128, 2); } tex.needsUpdate = true; };
        drawFace(false, true);
        const screen = new T.Mesh(new T.PlaneGeometry(.95, .72), new T.MeshBasicMaterial({ map: tex })); screen.position.z = .46; head.add(screen);
        const ant = mesh(new T.CylinderGeometry(.02, .02, .5, 6), dark, 0, .75, 0); head.add(ant);
        const bulb = sph(.09, M('#ff3b3b', { emissive: '#ff3b3b', emissiveIntensity: 1.5 }), 0, 1.02, 0, 12); head.add(bulb);
        [-1, 1].forEach(sd => { const e = mesh(new T.CylinderGeometry(.16, .16, .12, 16), dark, sd * .68, 0, 0); e.rotation.z = Math.PI / 2; head.add(e); });
        let lastBlink = false;
        return { g, parts: { hat: head, face: head }, anim(t) {
          head.rotation.z = Math.sin(t * .9) * .08; head.rotation.y = Math.sin(t * .6) * .25;
          bulb.material.emissiveIntensity = (t * 2 % 1) < .5 ? 2 : .2;
          lights.forEach((l, i) => { l.material.emissiveIntensity = Math.sin(t * 4 + i * 2) > 0 ? 1.4 : .2; });
          const b = (t % 3.5) < .12; if (b !== lastBlink) { lastBlink = b; drawFace(b, true); }
        } };
      },
    },
    {
      name: 'Captain Whiskers', blurb: 'Space cat in a fishbowl helmet', color: '#ff9a3c',
      acc: { hat: { y: 3.13, z: 0, w: 1.1, tilt: -.1 }, face: { y: 2.4, z: .52, s: .38 }, neck: { y: 1.62, z: 0, r: .64, dip: .15 }, bust: [2.4, 2.0] },
      build() {
        const g = new T.Group(); const suit = M('#f4f1ea', { roughness: .6 }), fur = M('#ff9a3c', { roughness: .7 }), gold = M('#f4c860', { metalness: .9, roughness: .25 });
        const body = mesh(new T.CapsuleGeometry(.6, .7, 8, 16), suit, 0, .95, 0); g.add(body);
        { const c = mesh(new T.TorusGeometry(.5, .08, 10, 30), gold, 0, 1.65, 0); c.rotation.x = Math.PI / 2; c.userData.acc = 'neck'; g.add(c); }
        g.add(mesh(new T.BoxGeometry(.7, .8, .35), M('#c8ccd4', { metalness: .6 }), 0, 1.1, -.6));
        const flames = [-1, 1].map(sd => { const f = mesh(new T.ConeGeometry(.12, .5, 12), M('#ffb13b', { emissive: '#ff6a00', emissiveIntensity: 1.5, transparent: true, opacity: .85 }), sd * .2, .45, -.6); f.rotation.x = Math.PI; g.add(f); return f; });
        { const b = mesh(new T.CylinderGeometry(.18, .18, .06, 20), M('#e03a3a'), .25, 1.2, .58); b.rotation.x = Math.PI / 2; g.add(b); }
        const head = new T.Group(); head.position.set(0, 2.3, 0); g.add(head);
        head.add(sph(.5, fur));
        [-1, 1].forEach(sd => { const e = mesh(new T.ConeGeometry(.17, .35, 4), fur, sd * .3, .45, 0); e.rotation.z = -sd * .35; head.add(e); const ie = mesh(new T.ConeGeometry(.09, .2, 4), M('#ffc7d6'), sd * .3, .43, .05); ie.rotation.z = -sd * .35; head.add(ie); });
        head.add(sph(.22, M('#fff3e6'), 0, -.12, .36));
        head.add(sph(.06, M('#ff6f9a'), 0, -.02, .5, 12));
        const le = eye(.11, -.18, .1, .38, '#2fbf4f'), re = eye(.11, .18, .1, .38, '#2fbf4f'); head.add(le, re);
        [-1, 1].forEach(sd => [-.05, .05].forEach(dy => { const w = mesh(new T.CylinderGeometry(.006, .006, .5, 4), M('#ffffff'), sd * .28, -.12 + dy, .45); w.rotation.z = Math.PI / 2 + sd * dy * 3; head.add(w); }));
        const bowl = sph(.82, new T.MeshPhysicalMaterial({ color: '#cfefff', transparent: true, opacity: .22, roughness: .05, metalness: .1, clearcoat: 1, depthWrite: false }), 0, 2.35, 0, 32); bowl.castShadow = false; g.add(bowl);
        return { g, parts: { face: head }, anim(t) { head.rotation.y = Math.sin(t * .7) * .3; head.rotation.z = Math.sin(t * 1.3) * .08; flames.forEach((f, i) => { f.scale.y = .8 + Math.sin(t * 20 + i) * .25; }); } };
      },
    },
  ];

  function make(i) {
    const def = LIST[((i | 0) % LIST.length + LIST.length) % LIST.length];
    const a = def.build(); const root = new T.Group();
    if (a.parts) Object.values(a.parts).forEach(o => { o.userData.rest = o.position.clone(); }); // accessories anchor to the rest pose
    // pose: the body's pivot for emotes; props: emote props in the avatar's own space (not posed)
    const pose = new T.Group(); pose.add(a.g); root.add(pose);
    const props = new T.Group(); root.add(props);
    const top = new T.Box3().setFromObject(a.g).max.y;
    let react = null, em = null, worn = null, wornKey = '';
    return {
      root, def, top,
      // fit: { hat, face, neck } accessory ids ('none' or missing = empty slot); see ACCESSORIES in cosmetics.js
      wear(fit) {
        const k = window.ACCESSORIES ? ACCESSORIES.key(fit) : ''; if (k === wornKey) return;
        if (worn) worn.remove(); worn = null; wornKey = k;
        if (window.ACCESSORIES) worn = ACCESSORIES.dress(a.g, def, a.parts || {}, fit);
      },
      emote(id, t) { if (em) em.stop(); em = window.EMOTES ? EMOTES.start(id, props, pose, top, t) : null; return !!em; },
      get emoting() { return !!em; },
      update(t, dt, active) {
        a.anim(t);
        if (worn) worn.tick(t, active);
        if (em && !em.update(t)) em = null;
        let y = Math.sin(t * 1.4 + i) * .05 + (active ? Math.abs(Math.sin(t * 4)) * .12 : 0), rz = 0, ry = 0;
        if (react) {
          const u = (t - react.t0) / react.d;
          if (u >= 1) react = null;
          else if (react.k === 'cheer') { y += Math.sin(u * Math.PI * 3) ** 2 * .7 * (1 - u); ry = u * Math.PI * 2; }
          else if (react.k === 'sad') { rz = Math.sin(u * Math.PI * 10) * .12 * (1 - u); y -= Math.sin(u * Math.PI) * .25; }
          else if (react.k === 'wave') { rz = Math.sin(u * Math.PI * 4) * .12; }
        }
        a.g.position.y = y; a.g.rotation.z = rz; a.g.rotation.y = ry;
      },
      react(k, t) { react = { k, t0: t, d: k === 'cheer' ? 1.6 : 1.1 }; },
      dispose() { if (em) em.stop(); em = null; a.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); },
    };
  }

  let thumbs = null;
  function thumbnails() {
    if (thumbs) return thumbs;
    thumbs = [];
    try {
      const R = window.SCENE && SCENE.renderer && SCENE.renderer(); if (!R) return thumbs;
      const SZ = 192, rt = new T.WebGLRenderTarget(SZ, SZ); rt.texture.colorSpace = T.SRGBColorSpace; const px = new Uint8Array(SZ * SZ * 4);
      const cv = document.createElement('canvas'); cv.width = cv.height = SZ; const cx = cv.getContext('2d'); const img = cx.createImageData(SZ, SZ);
      LIST.forEach((_, i) => {
        const sc = new T.Scene(); sc.add(new T.HemisphereLight('#ffffff', '#443322', 1.4));
        const dl = new T.DirectionalLight('#fff1d6', 2); dl.position.set(2, 4, 5); sc.add(dl);
        const av = make(i); sc.add(av.root); av.update(1.2, 0, false);
        const cam = new T.PerspectiveCamera(30, 1, .1, 50); cam.position.set(0, 2.4, 7.2); cam.lookAt(0, 1.85, 0);
        sc.background = null;
        R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, SZ, SZ, px); R.setRenderTarget(null);
        for (let y = 0; y < SZ; y++) img.data.set(px.subarray((SZ - 1 - y) * SZ * 4, (SZ - y) * SZ * 4), y * SZ * 4);
        cx.putImageData(img, 0, 0); thumbs.push(cv.toDataURL('image/png'));
        av.dispose();
      });
      rt.dispose(); R.setClearColor(0x000000, 1);
    } catch (e) { console.warn('avatar thumbs', e); }
    return thumbs;
  }

  window.AV = { LIST, make, thumbnails, count: LIST.length };
})();
