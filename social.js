/* Deal Estate: account (Sign in with Apple), friends and invites.
   Talks to the Social object on the game's server over one WebSocket (protocol in server/src/index.js).
   app.js uses only this interface:

     SOCIAL.available            server configured
     SOCIAL.canApple()           Sign in with Apple can run here (the iOS app)
     SOCIAL.signedIn / me / state  { me:{aid,code,name,hue,av}, friends:[...], inReq:[...], outReq:[...] }
     SOCIAL.allItems()           the owner gave this account every item (set on the server, see docs/BACKEND.md)
     SOCIAL.on('change' | 'invite' | 'note' | 'err' | 'auth', f)
     SOCIAL.start(profile)  SOCIAL.signInApple(profile)  SOCIAL.signOut()  SOCIAL.deleteAccount()
     SOCIAL.add(code)  accept(aid)  decline(aid)  cancel(aid)  remove(aid)  invite(aid, room)  seen(aid)
     SOCIAL.status(st, room)  SOCIAL.profile({ name, hue, av })

   Privacy: we ask Apple for no email and no name. The app keeps only a session token on the device. */
(function () {
  'use strict';
  const CFG = window.DE_CONFIG || {};
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } } };
  const cap = () => window.Capacitor;
  const native = () => { const c = cap(); return !!(c && c.isNativePlatform && c.isNativePlatform()); };
  const plugin = () => { const c = cap(); if (!c) return null; try { return c.registerPlugin ? c.registerPlugin('AppleSignIn') : (c.Plugins && c.Plugins.AppleSignIn); } catch (e) { return null; } };
  const devAuth = /[?&]devauth=1/.test(location.search);
  const subs = {};
  const fire = (ev, x) => (subs[ev] || []).forEach(f => { try { f(x); } catch (e) { console.error(e); } });
  // the server is chosen by server-pick.js; each server keeps its own sign-in token on the device
  const base = () => (window.DE_SRV && DE_SRV.base) || CFG.server || '';
  const WS = () => base() ? base().replace(/^http/, 'ws').replace(/\/+$/, '') + '/social' : '';
  const TOK = () => (window.DE_SRV && DE_SRV.key ? DE_SRV.key('de-acct') : 'de-acct');

  let ws = null, tok = null, want = null, backoff = 500, retry = null, ping = null, lastIn = 0;
  let prof = null, st = { st: 'menu', room: '' }, pendingAuth = null;
  const S = {
    available: !!CFG.server,
    signedIn: false, me: null, state: null, conn: 'off', busy: false, devAuth,
    canApple() { return native() && !!plugin(); },
    on(ev, f) { (subs[ev] = subs[ev] || []).push(f); return () => { subs[ev] = subs[ev].filter(x => x !== f); }; },
  };
  // Remembered next to the sign-in token so it still holds offline; signing out removes the token, and with it this.
  const ALL = () => TOK() + '-all';
  S.allItems = () => !!ls.get(TOK()) && ls.get(ALL()) === '1';
  function setAll(on) { if (S.allItems() === on) return; ls.set(ALL(), on ? '1' : null); fire('items', on); }
  function setConn(c) { if (S.conn !== c) { S.conn = c; fire('change'); } }
  function raw(o) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } return false; }
  function connect() {
    clearTimeout(retry); retry = null;
    if (!WS() || (ws && ws.readyState <= 1)) return;
    setConn('connecting');
    let s; try { s = new WebSocket(WS()); } catch (e) { return later(); }
    ws = s; lastIn = Date.now();
    s.onopen = () => {
      if (s !== ws) return; backoff = 500;
      if (pendingAuth) raw(pendingAuth); else if (tok) raw({ t: 'auth', tok }); else { s.close(); }
    };
    s.onmessage = ev => { if (s === ws) onMsg(ev.data); };
    s.onclose = () => { if (s !== ws) return; ws = null; setConn('off'); if (tok || pendingAuth) later(); };
  }
  function later() { if (retry) return; retry = setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 15000); }
  function onMsg(d) {
    lastIn = Date.now();
    if (d === 'pong') return;
    let m; try { m = JSON.parse(d); } catch (e) { return; }
    switch (m.t) {
      case 'authed': {
        const first = !!m.tok;
        if (m.tok) { tok = m.tok; ls.set(TOK(), tok); }
        setAll(!!m.me.all); pendingAuth = null; S.busy = false; S.signedIn = true; S.me = m.me; setConn('on');
        // a new sign-in to an existing account brings its player back; otherwise this device's player is saved
        if (first && m.fresh === false) fire('adopt', m.me); else if (prof) raw(Object.assign({ t: 'prof' }, prof));
        raw({ t: 'status', st: st.st, room: st.room, g: st.g || '' });
        fire('auth', { first }); fire('change'); return;
      }
      case 'authfail': {
        const wasIn = S.signedIn || !!tok;
        S.busy = false; pendingAuth = null;
        if (m.why === 'signed-out' || m.why === 'deleted') { tok = null; ls.set(TOK(), null); }
        S.signedIn = false; S.me = null; S.state = null; setConn('off');
        if (ws) { const s = ws; ws = null; try { s.close(); } catch (e) { } }
        if (!/signed-out|deleted/.test(m.why) || !wasIn) fire('err', m.why && /^apple/.test(m.why) ? 'Apple sign-in didn’t go through. Try again.' : 'Couldn’t sign in. Try again.');
        fire('change'); return;
      }
      case 'state': S.state = m; S.me = m.me; setAll(!!m.me.all); fire('change'); return;
      case 'invite': fire('invite', m); return;
      case 'note': fire('note', m); return;
      case 'err': fire('err', m.msg); return;
      case 'saved': fire('saved', m); return;
      case 'loaded': { const w = loads[m.k]; delete loads[m.k]; if (w) w(m); return; }
      case 'deleted': tok = null; ls.set(TOK(), null); ls.set('de-apple-user', null); S.signedIn = false; S.me = null; S.state = null; fire('note', { msg: 'Your account and friends list were deleted.' }); fire('change'); return;
    }
  }
  ping = setInterval(() => {
    if (!ws || ws.readyState !== 1) { if (tok && !ws && !retry && document.visibilityState !== 'hidden') connect(); return; }
    if (Date.now() - lastIn > 45000) { try { ws.close(); } catch (e) { } return; }
    try { ws.send('ping'); } catch (e) { }
  }, 20000);
  const wake = () => { if (document.visibilityState === 'hidden' || !tok) return; if (!ws || ws.readyState > 1 || Date.now() - lastIn > 30000) { if (ws) try { ws.close(); } catch (e) { } ws = null; backoff = 500; connect(); } };
  document.addEventListener('visibilitychange', wake); addEventListener('online', wake);

  let srvReady = false;
  S.start = async p => {
    prof = p ? { name: p.name, hue: p.hue | 0, av: p.av | 0 } : prof;
    if (!srvReady) { await (window.DE_SRV && DE_SRV.ready); srvReady = true; tok = ls.get(TOK()); }
    if (!S.available || !tok) { fire('change'); return; }
    // if Apple says this Apple ID stopped using the app with us, sign out here too
    const u = ls.get('de-apple-user'), P = plugin();
    if (u && P && P.state) P.state({ user: u }).then(r => { if (r && r.state === 'revoked') S.signOut(true); }).catch(() => { });
    connect();
  };
  S.signInApple = async p => {
    prof = p ? { name: p.name, hue: p.hue | 0, av: p.av | 0 } : prof;
    const P = plugin(); if (!P) { fire('err', 'Sign in with Apple is available in the Deal Estate app for iPhone.'); return false; }
    S.busy = true; fire('change');
    // one-time value: Apple gets its hash, the server gets the value and checks the two match
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
    const nh = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce))), b => b.toString(16).padStart(2, '0')).join('');
    let r; try { r = await P.signIn({ nonce: nh }); } catch (e) { S.busy = false; fire('change'); if (!/cancel/i.test(String(e && (e.code || e.message)))) fire('err', 'Apple sign-in didn’t go through. Try again.'); return false; }
    if (!r || !r.identityToken) { S.busy = false; fire('change'); return false; }
    if (r.user) ls.set('de-apple-user', r.user);
    pendingAuth = { t: 'apple', idt: r.identityToken, code: r.authorizationCode || '', nonce, prof };
    if (!raw(pendingAuth)) { if (ws) { try { ws.close(); } catch (e) { } ws = null; } connect(); }
    return true;
  };
  // Local testing only: needs ?devauth=1 in the page address and DEV_AUTH=1 on a local server.
  S.signInDev = (name, p) => {
    prof = p || prof; S.busy = true; fire('change');
    pendingAuth = { t: 'dev', sub: String(name || 'tester'), prof };
    if (!raw(pendingAuth)) { if (ws) { try { ws.close(); } catch (e) { } ws = null; } connect(); }
  };
  S.signOut = quiet => {
    const t = tok; tok = null; ls.set(TOK(), null); ls.set('de-apple-user', null);
    if (t) raw({ t: 'signout', tok: t });
    S.signedIn = false; S.me = null; S.state = null; pendingAuth = null;
    setTimeout(() => { if (ws && !tok) { const s = ws; ws = null; try { s.close(); } catch (e) { } } setConn('off'); }, 300);
    if (!quiet) fire('note', { msg: 'Signed out. Your friends are saved for when you sign back in.' });
    fire('change');
  };
  S.deleteAccount = () => { if (!raw({ t: 'delete' })) fire('err', 'You’re offline. Connect, then try again.'); };
  S.add = code => raw({ t: 'add', code }) || fire('err', 'You’re offline right now.');
  ['accept', 'decline', 'cancel', 'remove', 'seen'].forEach(k => { S[k] = aid => raw({ t: k, aid }); });
  // block / unblock another account: by { aid } (Friends tab) or { code } (their friend code, from a room)
  S.block = who => raw(Object.assign({ t: 'block' }, who));
  S.unblock = who => raw(Object.assign({ t: 'unblock' }, who));
  S.invite = (aid, room) => raw({ t: 'invite', aid, room }) || fire('err', 'You’re offline right now.');
  // g: the id of a game the server runs, so friends can watch it
  S.status = (s, room, g) => { const n = { st: s, room: room || '', g: g || '' }; if (n.st === st.st && n.room === st.room && n.g === st.g) return; st = n; raw({ t: 'status', st: n.st, room: n.room, g: n.g }); };
  // Back up stats or the Locker to the account (k: 'stats' | 'locker', v: a string), and get them back on another device.
  const loads = {};
  S.save = (k, v) => S.signedIn && raw({ t: 'save', k, v });
  S.load = k => new Promise(res => { if (!S.signedIn || !raw({ t: 'load', k })) return res(null); loads[k] = res; setTimeout(() => { if (loads[k] === res) { delete loads[k]; res(null); } }, 8000); });
  S.profile = p => { const n = { name: p.name, hue: p.hue | 0, av: p.av | 0 }; if (prof && n.name === prof.name && n.hue === prof.hue && n.av === prof.av) return; prof = n; raw(Object.assign({ t: 'prof' }, n)); };
  S.pendingCount = () => S.state ? S.state.inReq.length : 0;
  window.SOCIAL = S;
})();
