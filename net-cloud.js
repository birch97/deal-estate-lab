/* Deal Estate: online rooms through the game's own Cloudflare server (config.js -> server).
   Replaces the public MQTT relays when `server` is set, behind the same interface app.js already uses
   (window.__mockRoom.join(name) -> { presence, onPeers, peers, leave, ... }).
   Privacy is unchanged: the room code is stretched with PBKDF2 into an AES-GCM key and an opaque room id.
   The server only ever sees that id and ciphertext, never the code, names or moves.
   One WebSocket per room. The server knows who is connected, so there are no heartbeats to flood the
   network: a player's presence is sent only when it changes, plus a tiny ping to keep phones' sockets alive. */
(function () {
  'use strict';
  const CFG = window.DE_CONFIG || {};
  if (!CFG.server || /[?&]relay=1/.test(location.search)) return;
  window.__standalone = true; window.__cloud = true;
  // the server is chosen by server-pick.js (the lab's own server when it's up, otherwise config.js -> server)
  const WS = () => ((window.DE_SRV && DE_SRV.base) || CFG.server).replace(/^http/, 'ws').replace(/\/+$/, '');
  const TE = new TextEncoder(), TD = new TextDecoder();
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
  const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function deriveRoom(name) {
    const base = await crypto.subtle.importKey('raw', TE.encode(name), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: TE.encode((CFG.lab ? 'dealestate-lab/' : 'dealestate/') + 'v4/room'), iterations: 150000, hash: 'SHA-256' }, base, 384));
    const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return { key, id: Array.from(bits.slice(32, 48), b => b.toString(16).padStart(2, '0')).join('') };
  }
  async function seal(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, TE.encode(JSON.stringify(obj))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64(out);
  }
  async function open(key, str) { const u = unb64(str); return JSON.parse(TD.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12)))); }
  const net = window.__netStatus = { state: 'idle', role: 'cloud', relays: 0, lastErr: '', since: Date.now() };
  const rid = n => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; const r = crypto.getRandomValues(new Uint8Array(n)); for (let i = 0; i < n; i++) s += a[r[i] % a.length]; return s; };
  const PING = 15000, DEAD = 35000;

  function makeRoom(name) {
    // A server that takes secret ids gets a secret only this app knows; the room sees only the id made from it,
    // so nobody can connect as this player and push them out. Older servers get a plain id.
    const myId = 'u' + rid(10), secret = rid(24);
    let key = null, id = null, ws = null, closed = false, mine = {}, pubTimer = null, backoff = 400, retry = null, lastIn = 0, up = false;
    const others = new Map();   // id -> { p, seen }
    const subs = new Set(), conn = new Set();
    let chain = Promise.resolve();   // decrypt in arrival order
    const snap = () => {
      const out = [{ peer: myId, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: mine, updatedAt: Date.now() }];
      others.forEach((o, i) => { if (o.p) out.push({ peer: i, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: o.p, updatedAt: o.seen }); });
      return out;
    };
    const emit = () => { const ps = snap(); subs.forEach(f => { try { f({ peers: ps, joined: [], left: [], updated: [] }); } catch (e) { console.error(e); } }); };
    const status = () => { const s = closed ? 'idle' : up ? 'ready' : 'connecting'; net.relays = up ? 1 : 0; if (s !== net.state) { net.state = s; net.since = Date.now(); } conn.forEach(f => { try { f(up); } catch (e) { } }); };
    function push() {
      if (!up || !key) return;
      const sock = ws;
      seal(key, mine).then(d => { if (sock === ws && sock.readyState === 1) sock.send(JSON.stringify({ t: 'p', d })); }, e => { net.lastErr = String(e && e.message || e); });
    }
    function onMsg(ev) {
      lastIn = Date.now();
      if (ev.data === 'pong') return;
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      chain = chain.then(async () => {
        if (m.t === 'hi') {
          others.clear();
          for (const p of m.peers || []) { try { others.set(p.i, { p: await open(key, p.d), seen: Date.now() }); } catch (e) { } }
          up = true; backoff = 400; status(); push(); emit();
        } else if (m.t === 'p' && typeof m.i === 'string') {
          let p; try { p = await open(key, m.d); } catch (e) { return; }   // not from this room, or tampered
          others.set(m.i, { p: p || {}, seen: Date.now() }); emit();
        } else if (m.t === 'bye') { if (others.delete(m.i)) emit(); }
        else if (m.t === 'resync') push();
      }).catch(() => { });
    }
    function connect() {
      clearTimeout(retry); retry = null;
      if (closed || (ws && ws.readyState <= 1)) return;
      const who = window.DE_SRV && DE_SRV.sid ? 's=' + secret : 'i=' + myId;
      let s; try { s = new WebSocket(WS() + '/room/' + id + '?' + who); } catch (e) { net.lastErr = String(e && e.message || e); return later(); }
      ws = s; lastIn = Date.now();
      s.onmessage = e => { if (s === ws) onMsg(e); };
      s.onclose = e => { if (s !== ws) return; up = false; status(); if (e && e.code === 4001) net.lastErr = 'Room full'; later(); };
      s.onerror = () => { net.lastErr = 'Connection error'; };
    }
    function later() { if (closed || retry) return; retry = setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 5000); }
    const beat = setInterval(() => {
      if (closed || !ws) return;
      if (ws.readyState === 1) { if (Date.now() - lastIn > DEAD) { try { ws.close(); } catch (e) { } } else try { ws.send('ping'); } catch (e) { } }
      else if (ws.readyState === 3) connect();
    }, PING);
    // Coming back from another app: iOS may have dropped the socket. Reconnect right away; the seat is kept.
    const wake = () => {
      if (closed || document.visibilityState === 'hidden') return;
      if (!ws || ws.readyState > 1 || Date.now() - lastIn > PING + 5000) { try { if (ws && ws.readyState === 1) ws.close(); } catch (e) { } ws = null; backoff = 400; connect(); }
      others.forEach(o => { o.seen = Date.now(); });
    };
    document.addEventListener('visibilitychange', wake);
    addEventListener('pageshow', wake); addEventListener('online', wake);
    const ready = Promise.resolve(window.DE_SRV && DE_SRV.ready).then(() => deriveRoom(name)).then(r => { key = r.key; id = r.id; connect(); return new Promise(res => { const t0 = Date.now(); const w = setInterval(() => { if (up || closed || Date.now() - t0 > 9000) { clearInterval(w); res(); } }, 50); }); });
    const R = {
      name, _ready: ready,
      presence(patch) {
        mine = Object.assign({}, mine);
        for (const k in patch) { if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; }
        emit();
        if (!pubTimer) pubTimer = setTimeout(() => { pubTimer = null; push(); }, 40);
        return Promise.resolve();
      },
      onPeers(f) { subs.add(f); setTimeout(() => f({ peers: snap(), joined: [], left: [], updated: [] }), 0); return () => subs.delete(f); },
      peers: snap, connected: () => up, onConnection(f) { conn.add(f); setTimeout(() => f(up)); return () => conn.delete(f); },
      emit() { return Promise.resolve(); }, on() { return () => { }; },
      leave() {
        if (closed) return Promise.resolve();
        closed = true; up = false; clearInterval(beat); clearTimeout(pubTimer); clearTimeout(retry);
        document.removeEventListener('visibilitychange', wake); removeEventListener('pageshow', wake); removeEventListener('online', wake);
        const s = ws; ws = null; if (s) { try { s.close(1000, 'leave'); } catch (e) { } }
        subs.clear(); conn.clear(); status(); return Promise.resolve();
      },
      _debug: () => ({ myId, up, others: others.size }),
    };
    return R;
  }
  window.__mockRoom = {
    join: async n => { const r = makeRoom(n); await r._ready; return r; },
    presence() { return Promise.resolve(); }, onPeers() { return () => { }; },
  };
})();
