/* Deal Estate — UI, rooms and game flow. */
(function () {
  'use strict';
  const DE = window.DE, ART = window.ART;
  const { D, COL, ACT, cardName, rentFor, isFull, fullColors, bankTotal, payables, waiting, NOBUILD } = DE;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const HUES = COLORS.LIST.map(c => c.id);   // seat colors (sounds.js); the first eight are the easiest to tell apart, so bots and new players get those
  const BOTS = ['Penny', 'Rex', 'Mabel', 'Otto', 'Ivy', 'Duke', 'Juno'];
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  const ss = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } } };
  const rid = n => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < n; i++) s += a[Math.random() * a.length | 0]; return s; };
  const hsl = h => COLORS.css(h);
  const money = v => '$' + v + 'M';
  // Name and chat filter (App Store guideline 1.2). Words are checked one at a time so real names that only contain
  // a bad word (Hancock, Dickens, Grapefruit, Scunthorpe) stay as they are. Roots that are never part of a normal
  // word are also caught inside longer words, and letters spaced out ("f u c k") or swapped for digits count too.
  const BAD_IN = /(f+u+c+k|n[i1]+gg|b[i1]+tch|wh[o0]re|p[o0]rn|h[i1]tl[e3]r|bastard|vagina|penis|r+e+t+a+r+d)/;
  const BAD_WORD = /^(sh[i1]+t+(s|ty|ter|head|face|hole)?|d[i1]+ck(s|head|face|hole)?|c[o0]ck(s|sucker)?|c+u+n+t+(s|y)?|pu+ss+(y|ies)|sl+u+t+(s|ty)?|f+a+g+(s|got|gots|gy)?|rap(e|ed|es|ist|ists)|t[i1]ts?|t[i1]tt(y|ies)|ass+(es|hole|holes|hat|face|wipe)?|kys|naz[i1]s?|twat(s)?|wank(er|ers)?)$/;
  const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };
  const words = t => {
    const low = String(t).toLowerCase().replace(/[0134578@$!]/g, c => LEET[c]);
    const ws = low.split(/[^a-z\u00c0-\u024f]+/).filter(Boolean);
    // runs of single letters ("f u c k", "d.i.c.k") are read as one word
    const out = []; let run = '';
    ws.forEach(w => { if (w.length === 1) run += w; else { if (run.length > 1) out.push(run); run = ''; out.push(w); } });
    if (run.length > 1) out.push(run);
    return out;
  };
  const isBadWord = w => BAD_WORD.test(w) || BAD_IN.test(w);
  // letters spelled out one by one are deliberate, so there a bad word counts anywhere in the run
  const BAD_ANY = new RegExp(BAD_WORD.source.slice(1, -1));
  const hasBad = t => words(t).some(isBadWord) || BAD_IN.test(String(t).toLowerCase().replace(/[\s._\-*]/g, '').replace(/[0134578@$!]/g, c => LEET[c]));
  // Player names are the only text players share. Keep them clean.
  const cleanName = n => { n = String(n || '').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 14); return !n || hasBad(n) ? 'Player' : n; };
  const kicked = new Set();
  // Chat text: same word list. A flagged word, or letters spaced out to spell one, becomes asterisks.
  const cleanChat = t => {
    t = String(t || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    t = t.replace(/(?:^|\b)(?:\S[\s._*-]+){2,}\S(?=\s|$)/g, m => { const j = m.replace(/[\s._*-]/g, ''); return j.length <= 12 && words(j).some(w => isBadWord(w) || BAD_ANY.test(w)) ? '*'.repeat(m.length) : m; });
    return t.split(/(\s+)/).map(w => w.trim() && words(w).some(isBadWord) ? '*'.repeat(w.length) : w).join('');
  };

  // the lab build saves its games under its own key, so the live game never loads a game with the test cards
  const SAVE_KEY = (window.DE_CONFIG || {}).lab ? 'de-lab-save-' : 'de-save-';
  // The player id lasts across app restarts (localStorage), so a player whose app was closed gets their seat back.
  // A second tab open at the same time gets an id of its own, so two tabs never fight over one seat.
  let myPid = (() => {
    let tab = ss.get('de-pid'); if (tab) return tab;
    let id = ls.get('de-pid'); if (!id) { id = rid(10); ls.set('de-pid', id); }
    let live = null; try { live = JSON.parse(ls.get('de-pid-live') || 'null'); } catch (e) { }
    if (live && live.id === id && Date.now() - live.t < 4000) { tab = rid(10); ss.set('de-pid', tab); return tab; }
    return id;
  })();
  if (myPid === ls.get('de-pid')) { const beat = () => ls.set('de-pid-live', JSON.stringify({ id: myPid, t: Date.now() })); beat(); setInterval(beat, 1500); addEventListener('pagehide', () => ls.set('de-pid-live', '')); }
  let myName = ls.get('de-name') || '';
  let myHue = +(ls.get('de-hue') || HUES[Math.random() * 8 | 0]);
  let myAv = ls.get('de-av') != null ? +ls.get('de-av') : (Math.random() * 10 | 0);
  const avImg = i => window.AV ? AV.thumb(i | 0) : '';
  let S = null, mode = 'menu', code = null, botN = +(ls.get('de-bots') || 2), botLv = Math.max(0, Math.min(2, +(ls.get('de-lv') ?? 1) || 0));
  const LV_HINT = ['Plays fast and loose. Good for learning the cards.', 'Plans each play, pays smart and saves Nope! for big hits.', 'Plans whole turns, guards its properties, counts cards and hunts the leader.'];
  let lastLogN = 0, prevHand = new Set(), lastErrN = 0;
  const seat = () => S ? S.p.findIndex(p => p.id === myPid) : -1;
  if (/[?&]e2e=1/.test(location.search)) window.__de = { S: () => S, seat: () => seat(), send: m => send(m) };   // browser tests only
  const isHost = () => mode === 'host' || mode === 'local';
  // Quick Play: qp is the search / countdown / joining state shown on the #qp screen; S.qp marks a Quick Play game.
  const QPC = Object.assign({ countdownSec: 12, tableSize: 4, botLevel: 'medium', dropTakeoverSec: 10, botsAfterSec: 20 }, (window.DE_CONFIG || {}).quickPlay || {});
  let qp = null;

  // ---------------- sound ----------------
  const SND = {
    on: ls.get('de-snd') !== '0', ctx: null,
    ensure() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => { }); },
    tone(f, d, type, vol, delay, f2) {
      const c = this.ctx, t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + 0.05);
    },
    noise(d, vol, f, delay) {
      const c = this.ctx, t = c.currentTime + (delay || 0), b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), a = b.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length);
      const s = c.createBufferSource(); s.buffer = b; const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f || 2500; const g = c.createGain(); g.gain.value = vol || 0.3;
      s.connect(fl).connect(g).connect(c.destination); s.start(t);
    },
    play(k) {
      if (!this.on || !this.ctx) return;
      try {
        if (SOUNDS.play(this.ctx, this.pack || LOADOUT.get('sounds'), k)) return;   // sounds.js; the classic pack is below
        switch (k) {
          case 'card': case 'prop': case 'move': this.noise(0.12, 0.35, 3000); break;
          case 'tap': this.tone(660, 0.06, 'triangle', 0.06); break;
          case 'bank': case 'paid': this.tone(1320, 0.12, 'square', 0.05); this.tone(1760, 0.25, 'square', 0.05, 0.08); break;
          case 'rent': case 'debt': case 'bday': this.tone(523, .12, 'triangle', .12); this.tone(784, .2, 'triangle', .12, .1); break;
          case 'set': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.12, i * 0.09)); break;
          case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.14, i * 0.13)); break;
          case 'no': this.tone(180, 0.35, 'sawtooth', 0.08, 0, 90); break;
          case 'stole': case 'brk': case 'sly': case 'swap': case 'pick': case 'picked': case 'hswap': case 'hswapped': case 'skip': case 'skipped': case 'rev': this.noise(0.35, 0.3, 900); this.tone(700, 0.3, 'sine', 0.08, 0, 200); break;
          case 'turn': this.tone(880, 0.18, 'sine', 0.1); this.tone(1175, 0.3, 'sine', 0.1, 0.12); break;
          case 'go': case 'draw': this.noise(0.08, 0.3, 3500); this.noise(0.08, 0.3, 3500, 0.1); break;
          case 'build': this.tone(392, .1, 'square', .06); this.tone(523, .2, 'square', .06, .08); break;
          case 'roll': case 'dice': for (let i = 0; i < 5; i++) this.noise(0.05, 0.4, 1800 + i * 300, i * 0.11); break;
          case 'cancel': this.tone(300, 0.2, 'triangle', 0.08, 0, 200); break;
          case 'chat': this.tone(988, 0.08, 'sine', 0.07); this.tone(1319, 0.14, 'sine', 0.07, 0.07); break;
        }
      } catch (e) { }
    },
  };
  ['pointerdown', 'touchend', 'click'].forEach(ev => document.addEventListener(ev, () => SND.ensure(), { passive: true }));
  window.onDEContextLost = () => toast('Graphics paused by the device. Close other tabs or reload if the table stays frozen.', 'err');

  // ---------------- network ----------------
  const NET = { room: null, nr: null, failed: false, peers: [], unsub: [], acts: [], quit: new Set(), actN: +(ss.get('de-actn') || 0), hostSeen: 0, lastSeen: {}, joinedAt: 0 };
  async function initRoom() {
    if (window.__mockRoom) { NET.room = window.__mockRoom; updateNetNote(); return; }
    if (!window.claude || !window.claude.use) { NET.failed = true; updateNetNote(); return; }
    const timer = setTimeout(() => { if (!NET.room) { NET.failed = true; updateNetNote(); } }, 15000);
    let r = null; try { r = await window.claude.use('room'); } catch (e) { r = null; }
    clearTimeout(timer); NET.room = r; NET.failed = !r; updateNetNote();
  }
  async function joinNet(c) {
    ls.set('de-last-room', JSON.stringify({ c, t: Date.now() }));
    let nr = null;
    try { nr = await NET.room.join('de-' + c.toLowerCase()); } catch (e) { nr = null; }
    NET.nr = nr || NET.room; NET.peers = []; NET.joinedAt = Date.now(); NET.hostSeen = Date.now();
    NET.unsub.push(NET.nr.onPeers(onPeers, err => toast('Connection problem (' + (err && err.code) + ')', 'err')));
    NET.fcSent = myFc(); setPres({ pid: myPid, name: myName, hue: myHue, av: myAv, rc: c, act: [], st: null, chat: [], emo: [], lo: myLo(), fc: NET.fcSent });
  }
  const myFc = () => (window.SOCIAL && SOCIAL.signedIn && SOCIAL.me && SOCIAL.me.code) || null;
  function setPres(p) { if (NET.nr) NET.nr.presence(p).catch(e => console.warn('presence', e)); }
  async function leaveNet() {
    NET.unsub.forEach(f => { try { f(); } catch (e) { } }); NET.unsub = [];
    if (NET.nr) { const nr = NET.nr; NET.nr = null; try { await nr.presence({ rc: null, st: null, act: null, chat: null, emo: null }); } catch (e) { } if (nr !== NET.room && nr.leave) nr.leave().catch(() => { }); }
    NET.peers = []; NET.acts = []; NET.quit.clear(); NET.hostPeer = null;
  }
  function onPeers(ch) {
    if (!code) return;
    NET.peers = ch.peers.filter(p => p.presence && p.presence.rc === code && p.kind !== 'agent');
    const now = Date.now(); NET.peers.forEach(p => { if (p.presence.pid) NET.lastSeen[p.presence.pid] = now; if (p.presence.quit === code && typeof p.presence.pid === 'string') NET.quit.add(p.presence.pid); });
    chatOnPeers(); emoOnPeers();
    if (mode === 'host') hostOnPeers(); else if (mode === 'client') clientOnPeers();
  }
  function hostOnPeers() {
    if (!S) return;
    let changed = false; const present = new Set([myPid]);
    for (const p of NET.peers) {
      if (p.sameTab) continue;
      const pr = p.presence; const pid = typeof pr.pid === 'string' ? pr.pid.slice(0, 20) : null; if (!pid || pid === myPid) continue;
      present.add(pid);
      // two hosts at once (after a dropped connection): hand over only to a seated player who hosts this same game
      if (pr.st && pr.st.code === code && pr.st.host === pid && S.p.some(P => P.id === pid && !P.bot) && sane(pr.st) && (pr.st.v > S.v || (pr.st.v === S.v && pid < myPid))) { yieldHost(pr.st); return; }
      let pi = S.p.findIndex(x => x.id === pid);
      if (pi < 0 && S.ph === 'lobby' && pr.name && !pr.st && !kicked.has(pid) && (!S.qp || S.qp.ids.includes(pid))) { if (DE.addPlayer(S, pid, cleanName(pr.name), pr.hue, 0, pr.av)) { pi = S.p.length - 1; changed = true; } }
      if (pi >= 0 && S.ph === 'lobby') { const P = S.p[pi]; const nm = cleanName(pr.name); if (P.n !== nm || P.hu !== (pr.hue | 0)) { P.n = nm; P.hu = pr.hue | 0; changed = true; } if (pr.av != null && (pr.av | 0) !== P.av && P.reqAv !== (pr.av | 0)) { P.reqAv = pr.av | 0; const a = DE.freeAvatar(S, pr.av, P); if (a !== P.av) { P.av = a; } changed = true; } }
      if (pi >= 0 && S.ph === 'lobby' && pr.lo && typeof pr.lo === 'object') { const P = S.p[pi], lo = LOADOUT.cleanSeat(pr.lo); Object.keys(lo).forEach(k => { if (String(P[k]) !== String(lo[k])) { P[k] = lo[k]; changed = true; } }); }
      if (pi >= 0 && S.p[pi].away) { S.p[pi].away = 0; changed = true; }
      const acts = Array.isArray(pr.act) ? pr.act : [];
      for (const a of acts) {
        const n = a && (a.n | 0); if (!n || n <= (S.ack[pid] || 0)) continue;
        S.ack[pid] = n; changed = true;
        if (a.a && a.a.k === 'afk') { hostAfk(pid, String(a.a.pid || '')); continue; }
        if (pi >= 0 && S.p[pi].afk) S.p[pi].afk = 0;   // they're back
        if (pi >= 0) { const e = DE.apply(S, pi, a.a); if (e) S.err = { pid, n, e }; }
      }
    }
    if (S.ph !== 'lobby') NET.quit.forEach(pid => { if (botTakeover(pid)) changed = true; });
    if (S.ph === 'lobby') { const b = S.p.length; S.p = S.p.filter(P => P.bot || present.has(P.id)); if (S.p.length !== b) changed = true; }
    else S.p.forEach(P => { if (!P.bot && !present.has(P.id) && !P.away) { P.away = 1; changed = true; } });
    if (changed) commit();
  }
  // A player who left a running game for good: a bot plays their seat from now on, so the game carries on.
  function botTakeover(pid) {
    const pi = S.p.findIndex(P => P.id === pid); const P = S.p[pi];
    if (!P || P.bot || S.ph === 'lobby' || S.ph === 'over') return false;
    P.bot = 1; P.lv = DE.botLevel({ bot: 1, lv: QPC.botLevel }); P.away = 0; P.left = 1;
    S.ln++; S.log.push({ n: S.ln, m: P.n + ' left. A bot took over their seat', p: pi, k: 'left', x: 0 }); if (S.log.length > 7) S.log.shift();
    return true;
  }
  // A game state is only taken from the host: the player the game names as host, on the connection first seen for
  // them. When the host is gone, only a seated player who now names themselves host can take over, with a newer
  // state. Every state must also hold each card exactly once, so a made-up game is refused.
  function sane(st) {
    if (!st || !Array.isArray(st.p) || !Array.isArray(st.deck) || !Array.isArray(st.disc) || st.p.length > 5) return false;
    if (st.ph === 'lobby') return true;
    const all = st.deck.concat(st.disc); st.p.forEach(P => { all.push(...(P.h || []), ...(P.b || [])); (P.s || []).forEach(x => { all.push(...x.k); if (x.h != null) all.push(x.h); if (x.t != null) all.push(x.t); }); });
    return all.length === D.length && new Set(all).size === D.length && all.every(id => id >= 0 && id < D.length);
  }
  function clientOnPeers() {
    if (!GAME.closed) return;   // a server-run game's state comes from the server only
    let best = null, from = null;
    for (const p of NET.peers) {
      const st = p.presence.st, pid = p.presence.pid;
      if (!st || st.code !== code || typeof st.v !== 'number' || st.host !== pid || !sane(st)) continue;
      if (S && S.host === pid && NET.hostPeer && NET.hostPeer.pid === pid && NET.hostPeer.peer !== p.peer) continue;   // someone else using the host's name
      const ok = !S || S.host === pid ? true : S.p.some(P => P.id === pid && !P.bot) && st.v > S.v;
      if (ok && (!best || st.v > best.v)) { best = st; from = p; }
    }
    if (best) {
      NET.hostSeen = Date.now();
      if (!NET.hostPeer || NET.hostPeer.pid !== best.host) NET.hostPeer = { pid: best.host, peer: from.peer };
      if (!S || best.v !== S.v) receive(JSON.parse(JSON.stringify(best)));
    }
  }
  function receive(st) {
    const prev = S; if (!S || S.code !== st.code) { lastLogN = st.log.length ? st.log[st.log.length - 1].n - 1 : 0; prevHand = new Set(); }
    S = st; if (S.now && !S.srv) S.skew = Date.now() - S.now;
    const ack = (S.ack && S.ack[myPid]) || 0;
    if (ack > NET.actN) NET.actN = ack;
    const before = NET.acts.length; NET.acts = NET.acts.filter(a => a.n > ack);
    if (NET.acts.length !== before) setPres({ act: NET.acts });
    if (S.err && S.err.pid === myPid && S.err.n > lastErrN) { lastErrN = S.err.n; toast(S.err.e, 'err'); }
    render(prev);
  }
  function becomeHost() {
    mode = 'host'; S.host = myPid; NET.acts = []; setPres({ act: [] });
    toast('The host left, so you are hosting now');
    S.v += 1; commit(); hostOnPeers();
  }
  function yieldHost(st) { mode = 'client'; setPres({ st: null }); receive(JSON.parse(JSON.stringify(st))); }
  function broadcast() {
    let st = Object.assign({}, S, { now: Date.now() }), js = JSON.stringify(st);
    // The public MQTT relays cap a message near 4 KB; the game's own server takes 24 KB (encrypted, so about 17 KB of state).
    // Trimming drops old log lines first. The move acknowledgements (ack) are never dropped: without them players
    // keep resending moves, and after a host hand-off the new host could play an old move twice.
    const cap = window.__cloud ? 16000 : 3700;
    if (js.length > cap) { st = Object.assign({}, st, { log: S.log.slice(-3) }); js = JSON.stringify(st); }
    if (js.length > cap) console.warn('game state is ' + js.length + ' characters, over the relay limit');
    setPres({ st });
  }
  setInterval(() => {
    if (mode !== 'client' || !code || !GAME.closed) return;   // a server-run game has no host to replace
    const gone = Date.now() - NET.hostSeen;
    if (!S) {
      if (gone > 7000) {
        const save = ls.get(SAVE_KEY + code);
        if (save) { try { const st = JSON.parse(save); if (st.p.some(p => p.id === myPid)) { S = st; lastLogN = st.ln; becomeHost(); return; } } catch (e) { } }
        renderLobby();
      }
      return;
    }
    if (gone > 5000) {
      const cands = S.p.filter(P => !P.bot && (P.id === myPid || NET.peers.some(x => x.presence.pid === P.id))).map(P => P.id).sort();
      if (cands[0] === myPid) becomeHost();
    }
  }, 1000);

  // ---------------- server-run games (the lab's own server, Quick Play) ----------------
  // The server holds the deck and every hand and checks every move; this phone gets only what its player may see.
  // Other hands and the draw pile arrive as -1s, and fillHidden() puts real card ids there that nobody can see
  // anyway (cards not face up anywhere), keeping each slot's card the same from one update to the next so the
  // 3D table animates smoothly: a card an opponent plays flies out of their hand, a card drawn comes off the pile.
  const GAME = { ws: null, gid: '', tok: '', pend: [], timer: null, back: 500, skew: 0, closed: true, slot: { h: {}, d: [] } };
  function gameOpen(gid, tok) {
    gameClose(); Object.assign(GAME, { gid, tok, closed: false, pend: [], back: 500, slot: { h: {}, d: [] } }); gameConnect();
  }
  function gameConnect() {
    if (GAME.closed) return;
    const url = DE_SRV.base.replace(/^http/, 'ws') + '/game/' + GAME.gid + (GAME.tok ? '?t=' + GAME.tok : '?w=1');
    let w; try { w = new WebSocket(url); } catch (e) { return gameLater(); }
    GAME.ws = w;
    w.onopen = () => { GAME.back = 500; GAME.pend.forEach(x => w.send(JSON.stringify(x))); };   // resend moves not yet seen
    w.onmessage = ev => {
      if (ev.data === 'pong') return; let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'st' && m.s) { GAME.skew = Date.now() - (m.s.now || Date.now()); const ack = (m.s.ack || {})[myPid] || 0; GAME.pend = GAME.pend.filter(x => !(x.t === 'mv' && x.n <= ack)); receive(fillHidden(m.s)); }
      else if (m.t === 'err' && m.e) toast(m.e, 'err');
      else if (m.t === 'bye') { GAME.closed = true; if (m.why === 'requeue') qpRequeue('The other player didn\u2019t make it. Searching again\u2026'); }
    };
    w.onclose = () => { if (GAME.ws === w) { GAME.ws = null; gameLater(); } };
  }
  function gameLater() { if (GAME.closed || GAME.timer) return; GAME.timer = setTimeout(() => { GAME.timer = null; gameConnect(); }, GAME.back); GAME.back = Math.min(GAME.back * 2, 5000); }
  function gameSend(o) { if (o.t === 'mv') GAME.pend.push(o); if (GAME.ws && GAME.ws.readyState === 1) GAME.ws.send(JSON.stringify(o)); }
  function gameClose() { GAME.closed = true; clearTimeout(GAME.timer); GAME.timer = null; const w = GAME.ws; GAME.ws = null; if (w) try { w.close(1000); } catch (e) { } }
  const onServer = () => !!(S && S.srv) && !GAME.closed;
  setInterval(() => { if (GAME.ws && GAME.ws.readyState === 1) try { GAME.ws.send('ping'); } catch (e) { } }, 15000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !GAME.closed && (!GAME.ws || GAME.ws.readyState > 1)) { clearTimeout(GAME.timer); GAME.timer = null; GAME.back = 500; gameConnect(); } });
  function fillHidden(V) {
    const seen = new Set(), add = id => { if (id >= 0) seen.add(id); };
    V.p.forEach(P => { P.h.forEach(add); P.b.forEach(add); P.s.forEach(s => { s.k.forEach(add); if (s.h != null) add(s.h); if (s.t != null) add(s.t); }); });
    V.disc.forEach(add);
    const free = new Set(D.map(d => d.id).filter(id => !seen.has(id)));
    const old = GAME.slot, took = new Set(), take = id => { if (id != null && free.has(id) && !took.has(id)) { took.add(id); return id; } return null; };
    const nh = {}, spare = [];
    // keep each hidden hand's cards where they were; cards a hand lost become spare
    V.p.forEach((P, i) => {
      if (P.h.every(x => x >= 0)) return;
      const n = P.h.length, was = (old.h[P.id] || []).filter(id => free.has(id));
      const keep = []; was.forEach(id => { if (keep.length < n && take(id) != null) keep.push(id); else spare.push({ id, from: P.id }); });
      nh[P.id] = keep;
    });
    // the pile keeps its cards in order, top last
    const pile = old.d.filter(id => free.has(id) && !took.has(id));
    // cards that just became visible: if a hidden hand shrank at the same time, the card came from that hand,
    // so swap it with one of the hand's spare cards and it flies from the hand, not from the pile
    const wasHidden = new Set([...old.d, ...Object.values(old.h).flat()]);
    const shown = [...seen].filter(id => wasHidden.has(id) && !Object.values(old.h).flat().includes(id));
    shown.forEach(id => { const sp = spare.find(x => !x.used); if (sp && window.SCENE && SCENE.swapCards) { sp.used = 1; SCENE.swapCards(id, sp.id); const k = pile.indexOf(id); if (k >= 0) pile[k] = sp.id; } });
    // hands that grew draw from the top of the pile (or take a card that just left someone's hand: Pickpocket, Hand Swap)
    const loose = spare.filter(x => !x.used).map(x => x.id);
    V.p.forEach(P => {
      const h = nh[P.id]; if (!h) return;
      while (h.length < P.h.length) { let id = null; while (id == null && loose.length) id = take(loose.shift()); while (id == null && pile.length) id = take(pile.pop()); if (id == null) id = take([...free].find(x => !took.has(x))); if (id == null) break; h.push(id); }
      P.h = h.slice();
    });
    const d = []; pile.forEach(id => { if (take(id) != null) d.push(id); }); loose.forEach(id => { if (take(id) != null) d.unshift(id); });
    [...free].forEach(id => { if (!took.has(id)) { took.add(id); d.unshift(id); } });
    V.deck = d.slice(d.length - V.deck.length);
    GAME.slot = { h: nh, d: V.deck.slice() };
    return V;
  }

  // ---------------- a player who stopped playing (Quick Play) ----------------
  // Nothing happens for a minute while it's one person's move: the others can let a bot play for them until they
  // make a move again. This isn't a turn timer: nobody is skipped unless another player asks for it.
  const AFK_MS = 60000;
  const mustAct = () => !S ? [] : S.ph === 'roll' ? DE.rollWaiting(S) : S.ph !== 'play' ? [] : S.pend ? [...new Set(waiting(S).map(w => w.who))] : [S.turn];
  let actKey = '';
  function noteAct() { const k = S.ph + ':' + S.turn + ':' + mustAct().join(',') + ':' + S.plays + ':' + (S.pend ? S.pend.card : ''); if (k !== actKey) { actKey = k; S.actAt = Date.now(); } }
  const idleFor = () => S && S.actAt ? Date.now() - (onServer() ? GAME.skew : (S.skew || 0)) - S.actAt : 0;
  function afkTarget() {
    if (!S || !S.qp || S.ph !== 'play' || seat() < 0 || idleFor() < AFK_MS) return -1;
    const t = mustAct().find(i => i !== seat() && S.p[i] && !S.p[i].bot && !S.p[i].afk && !S.p[i].away);
    return t == null ? -1 : t;
  }
  // host: apply an AFK request (from this phone or another player's)
  function hostAfk(byPid, pid) {
    const T = S.p.findIndex(P => P.id === pid), P = S.p[T];
    if (!P || P.bot || P.afk || P.id === byPid || idleFor() < AFK_MS - 2000 || !mustAct().includes(T)) return false;
    P.afk = 1; S.ln++; S.log.push({ n: S.ln, m: 'A bot is playing for ' + P.n + ' until they\u2019re back', p: T, k: 'afk', x: 0 }); if (S.log.length > 7) S.log.shift();
    return true;
  }
  function askAfk(pid) {
    if (onServer()) return gameSend({ t: 'afk', pid });
    if (isHost()) { if (hostAfk(myPid, pid)) commit(); return; }
    send({ k: 'afk', pid });
  }
  setInterval(() => { if (S && S.qp && S.ph === 'play' && (mode === 'host' || mode === 'client')) renderBar(); }, 5000);

  // ---------------- engine glue ----------------
  function commit() {
    S.v++; noteAct();
    if (mode === 'host') { broadcast(); ls.set(SAVE_KEY + code, JSON.stringify(S)); }
    render();
  }
  function send(m) {
    if (!S) return;
    if (isHost()) { const P = S.p[seat()]; if (P && P.afk) P.afk = 0; const e = DE.apply(S, seat(), m); if (e) toast(e, 'err'); else commit(); return; }
    if (onServer()) { NET.actN++; gameSend({ t: 'mv', n: NET.actN, m }); return; }
    NET.actN++; ss.set('de-actn', NET.actN);
    NET.acts.push({ n: NET.actN, a: m }); if (NET.acts.length > 6) NET.acts.shift();
    setPres({ act: NET.acts });
  }
  let botNext = 0;
  function isAuto(pi) {
    const P = S.p[pi]; if (!P) return false; if (P.bot || P.afk) return true;
    if (mode === 'local') return P.id !== myPid;
    if (P.id === myPid) return false;
    return !!P.away && Date.now() - (NET.lastSeen[P.id] || 0) > (S.qp ? QPC.dropTakeoverSec * 1000 : 20000);
  }
  setInterval(() => {
    if (!isHost() || !S || (S.ph !== 'play' && S.ph !== 'roll') || Date.now() < botNext) return;
    const who = S.ph === 'roll' ? DE.rollWaiting(S) : S.pend ? waiting(S).map(w => w.who) : [S.turn];
    for (const pi of [...new Set(who)]) {
      if (!isAuto(pi)) continue;
      const m = DE.botMove(S, pi); if (!m) continue;
      const e = DE.apply(S, pi, m);
      if (e) { console.warn('bot move refused', e, m); if (!S.pend && S.turn === pi) DE.apply(S, pi, { k: 'end', disc: S.p[pi].h.slice(0, Math.max(0, S.p[pi].h.length - 7)) }); }
      commit(); botNext = Date.now() + (S.ph === 'roll' ? 1100 : S.pend ? 800 : 1050); return;
    }
  }, 200);

  // ---------------- toasts & banners ----------------
  function toast(msg, kind, hue) {
    const box = $('#toasts'); const t = document.createElement('div'); t.className = 'toast';
    const dot = document.createElement('i'); dot.style.background = kind === 'err' ? '#d83a3f' : hue != null ? hsl(hue) : '#f4c860';
    const sp = document.createElement('span'); sp.textContent = msg; t.append(dot, sp); box.appendChild(t);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, kind === 'err' ? 4200 : 3600);
  }
  const HIST = []; let tkTimer = 0;
  function ticker(msg, hue) {
    const el = $('#ticker'); el.innerHTML = '';
    const t = document.createElement('div'); t.className = 'tk';
    const dot = document.createElement('i'); dot.style.background = hue != null ? hsl(hue) : '#f4c860';
    const sp = document.createElement('span'); sp.textContent = msg; t.append(dot, sp); el.appendChild(t);
    clearTimeout(tkTimer); tkTimer = setTimeout(() => t.classList.add('fade'), 4200);
  }
  function showHistory() {
    const items = HIST.slice().reverse().map(h => `<li><i style="background:${h.hue != null ? hsl(h.hue) : '#f4c860'}"></i><span>${esc(h.m)}</span></li>`).join('');
    const piles = S && S.ph !== 'lobby' ? `<p class="note">Draw pile: ${S.deck.length} card${S.deck.length === 1 ? '' : 's'} · Discard pile: ${S.disc.length ? S.disc.length + ', last ' + esc(cardName(S.disc[S.disc.length - 1])) : 'empty'}</p>` : '';
    pick({ title: 'Move history', closeLabel: 'Close', html: piles + '<ul class="hist">' + (items || '<li>No moves yet.</li>') + '</ul>' });
  }
  function banner(big, small) {
    const b = $('#banner'); b.innerHTML = esc(big) + (small ? '<small>' + esc(small) + '</small>' : '');
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }


  // ---------------- chat ----------------
  // Messages ride in each player's presence (the last few, numbered), so they go through the same
  // end-to-end encrypted room messages as moves, and a dropped relay packet is resent by the next heartbeat.
  const EMO = ['😂', '😮', '😏', '😡', '😭', '👍', '🔥', '🤑', '🙏', '👏'];
  const BOTSAY = ['😂', 'Not so fast!', 'We’ll see about that 😏', 'Good luck!', '👍', 'Nice try!', 'Hmm… 🤔', '🔥', 'My deal now!'];
  const isEmo = t => /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s){1,8}$/u.test(t) && !/^[\d#*\s]+$/.test(t);
  const CHAT = { log: [], seen: {}, n: Math.floor(Date.now() / 1000), out: [], unread: 0, pops: ls.get('de-chatpop') !== '0', muted: new Set(), blockedNames: new Set(), blockedCodes: new Set(), sent: [] };
  // Blocks are saved on this device (names, and friend codes of signed-in players), so they last between launches.
  try { const b = JSON.parse(ls.get('de-blocks') || '{}'); (b.n || []).forEach(n => CHAT.blockedNames.add(n)); (b.c || []).forEach(c => CHAT.blockedCodes.add(c)); } catch (e) { }
  const saveBlocks = () => ls.set('de-blocks', JSON.stringify({ n: [...CHAT.blockedNames].slice(-200), c: [...CHAT.blockedCodes].slice(-200) }));
  const chatOpen = () => !$('#chat').hidden;
  // ---------------- age assurance (iOS app) ----------------
  // Apple's Declared Age Range API (iOS 26.2+), asked only where the law requires age checks (for example Texas,
  // Utah, Louisiana), via the native AgeRange plugin. Players Apple reports as under 18, who decline to share
  // their age there, or whose parents turned on communication limits, keep bots, rooms and Quick Play, but chat
  // with other players and friends are off. Elsewhere, and on the website, nothing changes (the game is 13+).
  const AGE = { minor: ls.get('de-minor') === '1' };
  // Settings that live in Profile > Settings (the older ones keep their own keys: de-snd, de-chatpop, de-lv, de-bots)
  const PREF = { confirmEnd: ls.get('de-confirm-end') === '1', emoOthers: ls.get('de-emo-others') !== '0', invites: ls.get('de-invites') !== '0', rmotion: ls.get('de-rmotion') === '1' };
  const applyMotion = () => document.body.classList.toggle('rmotion', PREF.rmotion);
  const chatOff = () => AGE.minor && mode !== 'local';
  const MINOR_MSG = 'Chat with other players and friends are off for players under 18.';
  async function ageCheck() {
    const c = window.Capacitor; if (!(c && c.isNativePlatform && c.isNativePlatform())) return;
    let P = null; try { P = c.registerPlugin ? c.registerPlugin('AgeRange') : (c.Plugins && c.Plugins.AgeRange); } catch (e) { P = null; }
    if (!P) return;
    let r = null; try { r = await P.check(); } catch (e) { r = null; }
    const st = r && r.status;
    let minor = AGE.minor;
    if (st === 'minor' || st === 'declined' || st === 'limited') minor = true;
    else if (st === 'adult' || st === 'unregulated') minor = false;   // 'unavailable' or an error keeps the last answer
    const was = AGE.minor; AGE.minor = minor; ls.set('de-minor', minor ? '1' : '0');
    ageApply(was);
  }
  function ageApply(was) {
    document.body.classList.toggle('minor', AGE.minor);
    if (AGE.minor) {
      if (window.SOCIAL && SOCIAL.available && SOCIAL.signedIn) SOCIAL.signOut(true);
      $('#chatpops').innerHTML = ''; CHAT.unread = 0; chatBadge();
    } else if (was && window.SOCIAL && SOCIAL.available && !SOCIAL.signedIn) SOCIAL.start({ name: myName, hue: myHue, av: myAv });
    chatRender(); renderFriends();
    if ($('#bInvFr') && AGE.minor) $('#bInvFr').style.display = 'none';
  }
  function chatWho(pid, pr) {
    const pi = S ? S.p.findIndex(P => P.id === pid) : -1, P = pi >= 0 ? S.p[pi] : null;
    return { pi, name: P ? P.n : cleanName(pr && pr.name), hue: P ? P.hu : (pr && pr.hue) | 0, av: P ? P.av : (pr && pr.av) | 0 };
  }
  function chatAdd(m, quiet) {
    CHAT.log.push(m); if (CHAT.log.length > 80) CHAT.log.shift();
    chatRender();
    if (m.me || m.sys) return;
    if (!chatOpen() && !quiet) { CHAT.unread++; chatBadge(); }
    if (quiet) return;
    SND.play('chat');
    if (m.pi >= 0) SCENE.react(m.pi, 'wave');
    if (CHAT.pops && !chatOpen()) chatPop(m);
  }
  function chatBadge() { const b = $('#chatBadge'); b.hidden = !CHAT.unread; b.textContent = CHAT.unread > 9 ? '9+' : CHAT.unread; $('#bChat').setAttribute('aria-label', CHAT.unread ? 'Chat, ' + CHAT.unread + ' unread' : 'Chat'); }
  function chatRender() {
    const ol = $('#chLog'); if (!ol) return;
    ol.innerHTML = '';
    if (chatOff()) { const li = document.createElement('li'); li.className = 'sys'; li.textContent = MINOR_MSG + ' You can still chat with bots in Practice vs bots.'; ol.appendChild(li); return; }
    const list = CHAT.log.filter(m => !isBlocked(m.pid, m.name));
    if (!list.length) { const li = document.createElement('li'); li.className = 'sys'; li.textContent = mode === 'local' ? 'Chat with the bots, or try it in an online room with friends.' : 'Say hi to the table. Messages are encrypted end to end, like your moves.'; ol.appendChild(li); }
    for (const m of list) {
      const li = document.createElement('li'); li.className = (m.me ? 'me ' : '') + (m.sys ? 'sys ' : '') + (isEmo(m.t) ? 'emo' : '');
      if (!m.me && !m.sys) { const b = document.createElement('b'); b.textContent = m.name; b.style.color = hsl(m.hue); li.appendChild(b); }
      li.appendChild(document.createTextNode(m.t)); ol.appendChild(li);
    }
    ol.scrollTop = ol.scrollHeight;
  }
  function chatPop(m) {
    const box = $('#chatpops'); const d = document.createElement('div'); d.className = 'cpop' + (m.emo2 ? ' emo2' : isEmo(m.t) ? ' emo' : '');
    const img = document.createElement('img'); img.alt = ''; img.src = avImg(m.av); img.style.borderColor = hsl(m.hue);
    const sp = document.createElement('span'); const b = document.createElement('b'); b.textContent = m.name; sp.append(b, document.createTextNode(m.t));
    d.append(img, sp); box.appendChild(d);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 400); }, 4200 + Math.min(m.t.length * 40, 2500));
  }
  function chatOnPeers() {
    if (AGE.minor) return;
    for (const p of NET.peers) {
      if (p.isMe || p.sameTab) continue;
      const pr = p.presence, pid = typeof pr.pid === 'string' ? pr.pid.slice(0, 20) : null; if (!pid || pid === myPid) continue;
      const arr = Array.isArray(pr.chat) ? pr.chat.filter(x => x && typeof x.n === 'number' && typeof x.t === 'string').sort((a, b) => a.n - b.n) : [];
      const first = !(pid in CHAT.seen); let last = CHAT.seen[pid] || 0;
      for (const x of arr) {
        if (x.n <= last) continue; last = x.n;
        const t = cleanChat(x.t); if (!t || isBlocked(pid, chatWho(pid, pr).name)) continue;
        chatAdd(Object.assign({ pid, t }, chatWho(pid, pr)), first);
      }
      CHAT.seen[pid] = last;
    }
  }
  function chatSend(raw) {
    if (chatOff()) { toast(MINOR_MSG, 'err'); return false; }
    const t = cleanChat(raw); if (!t) return false;
    const now = Date.now(); CHAT.sent = CHAT.sent.filter(x => now - x < 10000);
    if (CHAT.sent.length >= 5 || now - (CHAT.sent[CHAT.sent.length - 1] || 0) < 1000) { toast('Slow down a little', 'err'); return false; }
    CHAT.sent.push(now);
    CHAT.n++; CHAT.out.push({ n: CHAT.n, t }); if (CHAT.out.length > 5) CHAT.out.shift();
    chatAdd({ pid: myPid, me: 1, t });
    if (mode === 'host' || mode === 'client') setPres({ chat: CHAT.out });
    else if (mode === 'local' && S && Math.random() < 0.55) {
      const bots = S.p.map((P, i) => i).filter(i => S.p[i].bot); const pi = bots[Math.random() * bots.length | 0];
      if (pi != null) setTimeout(() => { if (mode !== 'local' || !S || !S.p[pi]) return; const P = S.p[pi]; chatAdd({ pid: P.id, pi, name: P.n, hue: P.hu, av: P.av, t: S.ph === 'over' ? 'Good game!' : BOTSAY[Math.random() * BOTSAY.length | 0] }); }, 1200 + Math.random() * 1600);
    }
    SND.play('tap'); return true;
  }
  // ---------------- emotes ----------------
  // Picked from your wheel (Locker), sent to the room in presence like chat, and played on your avatar for everyone.
  // No free text, so they stay on for every player; blocked and muted players' emotes are hidden like their chat.
  const EM = { n: Math.floor(Date.now() / 1000), out: [], seen: {}, last: 0, botLast: 0 };
  function emoOpen() { return !$('#emoWheel').hidden; }
  function setEmo(open) {
    const w = $('#emoWheel'); if (open === emoOpen()) return;
    w.hidden = !open; $('#bEmo').setAttribute('aria-expanded', open);
    if (!open) return;
    setChat(false); setMenu(false);
    const wh = LOADOUT.get('wheel'), cool = Date.now() - EM.last < 3000;
    w.innerHTML = wh.map((id, i) => { const a = -Math.PI / 2 + i / 8 * Math.PI * 2, st = `left:${50 + Math.cos(a) * 36}%;top:${50 + Math.sin(a) * 36}%`; const E = id && EMOTES.byId(id); return E ? `<button type="button" role="menuitem" data-e="${id}" style="${st}" aria-label="${esc(E.name)}" title="${esc(E.name)}" ${cool ? 'disabled' : ''}><img alt="" src="${LOCKER.emoteIcon(id)}"></button>` : `<button type="button" class="empty" style="${st}" disabled aria-label="Empty slot"></button>`; }).join('')
      + `<div class="mid">${wh.some(Boolean) ? 'Emotes' : 'Your wheel is empty'}<button type="button" data-edit="1">Edit wheel</button></div>`;
  }
  function emoPop(pi, id, mine) {
    const P = S && S.p[pi], E = EMOTES.byId(id); if (!P || !E) return;
    chatPop({ av: P.av, hue: P.hu, name: mine ? 'You' : P.n, t: E.name, emo2: 1 });
  }
  function playEmote(pi, id, mine) { if (!S || !EMOTES.byId(id)) return; if (!mine && !PREF.emoOthers) return; SCENE.emote && SCENE.emote(pi, id); emoPop(pi, id, mine); SND.play(id === 'nope' ? 'no' : id === 'rain' ? 'bank' : id === 'mic' ? 'brk' : id === 'clap' ? 'tap' : 'cancel'); }
  function sendEmote(id) {
    if (!S || seat() < 0 || !EMOTES.byId(id)) return;
    const now = Date.now(); if (now - EM.last < 3000) { toast('One emote every few seconds'); return; }
    EM.last = now; setEmo(false);
    playEmote(seat(), id, true);
    if (mode === 'host' || mode === 'client') { EM.n++; EM.out.push({ n: EM.n, e: id }); if (EM.out.length > 4) EM.out.shift(); setPres({ emo: EM.out }); }
    else if (mode === 'local' && Math.random() < .4) botEmote(id === 'mic' || id === 'nope' ? 'clap' : null, seat());
  }
  function emoOnPeers() {
    if (!S) return;
    for (const p of NET.peers) {
      if (p.isMe || p.sameTab) continue;
      const pr = p.presence, pid = typeof pr.pid === 'string' ? pr.pid.slice(0, 20) : null; if (!pid || pid === myPid) continue;
      const arr = Array.isArray(pr.emo) ? pr.emo.filter(x => x && typeof x.n === 'number' && typeof x.e === 'string').sort((a, b) => a.n - b.n) : [];
      const first = !(pid in EM.seen); let last = EM.seen[pid] || 0;
      for (const x of arr) { if (x.n <= last) continue; last = x.n; if (first) continue; const pi = S.p.findIndex(P => P.id === pid); if (pi < 0 || isBlocked(pid, S.p[pi].n) || S.ph === 'lobby') continue; playEmote(pi, x.e, false); }
      EM.seen[pid] = last;
    }
  }
  // practice bots emote now and then, so the wheel gets seen in action
  function botEmote(id, not) {
    if (mode !== 'local' || !S || S.ph !== 'play' || Date.now() - EM.botLast < 7000) return;
    const bots = S.p.map((P, i) => i).filter(i => S.p[i].bot && i !== not); if (!bots.length) return;
    const pi = bots[Math.random() * bots.length | 0]; EM.botLast = Date.now();
    setTimeout(() => { if (mode === 'local' && S && S.p[pi]) playEmote(pi, id || LOADOUT.random('emote'), false); }, 700 + Math.random() * 900);
  }
  function botEmoteFor(e) {
    if (mode !== 'local' || !S) return; const P = S.p[e.p]; if (!P) return;
    const r = Math.random();
    if (P.bot && e.k === 'no' && r < .5) { EM.botLast = 0; botEmoteAs(e.p, 'nope'); }
    else if (P.bot && (e.k === 'brk' || e.k === 'stole') && r < .45) botEmoteAs(e.p, 'mic');
    else if (e.k === 'paid' && e.x >= 0 && S.p[e.x] && S.p[e.x].bot && r < .25) botEmoteAs(e.x, 'rain');
    else if (e.k === 'set') { const n = fullColors(P).length; if (n === 2 && r < .6) botEmote('sweat', e.p); else if (r < .3) botEmote('clap', e.p); }
  }
  function botEmoteAs(pi, id) { if (Date.now() - EM.botLast < 5000) return; EM.botLast = Date.now(); setTimeout(() => { if (mode === 'local' && S && S.p[pi] && S.ph === 'play') playEmote(pi, id, false); }, 900); }
  function renderEmoBtn() { const on = !!S && S.ph !== 'lobby' && seat() >= 0 && !!window.EMOTES; $('#bEmo').style.display = on ? '' : 'none'; if (!on) setEmo(false); }
  function chatReset() { EM.seen = {}; EM.out = []; CHAT.log = []; CHAT.seen = {}; CHAT.out = []; CHAT.unread = 0; chatBadge(); chatRender(); $('#chatpops').innerHTML = ''; }
  function setChat(open) {
    const c = $('#chat'); if (open === chatOpen()) return;
    c.hidden = !open; $('#bChat').setAttribute('aria-expanded', open);
    if (open) { setMenu(false); CHAT.unread = 0; chatBadge(); chatRender(); $('#chatpops').innerHTML = ''; if (matchMedia('(pointer: fine)').matches) $('#chIn').focus(); }
    else if (document.activeElement === $('#chIn')) $('#chIn').blur();
  }
  function setMenu(open) {
    const m = $('#gmenu'); if (open === !m.hidden) return;
    m.hidden = !open; $('#bMenu').setAttribute('aria-expanded', open);
    if (open) { setChat(false); const f = m.querySelector('button'); if (f && matchMedia('(pointer: fine)').matches) f.focus(); }
  }
  // Block and report (App Store guideline 1.2). Blocking hides a player's chat in every room, is saved on this
  // device, keeps Quick Play from seating you together again, and (for signed-in players) also blocks friend
  // requests and invites between you on the server. They aren't told. Reports go by email to the address in config.js.
  const peerFc = pid => { const p = NET.peers.find(x => x.presence && x.presence.pid === pid); const fc = p && p.presence.fc; return typeof fc === 'string' && /^[A-Z0-9]{6}$/.test(fc) ? fc : ''; };
  function isBlocked(pid, name) {
    if (CHAT.muted.has(pid) || (!!name && name !== 'Player' && CHAT.blockedNames.has(name))) return true;
    const fc = pid && peerFc(pid); return !!fc && CHAT.blockedCodes.has(fc);
  }
  function setBlocked(P, on) {
    const fc = peerFc(P.id);
    if (on) { CHAT.muted.add(P.id); if (P.n !== 'Player') CHAT.blockedNames.add(P.n); if (fc) CHAT.blockedCodes.add(fc); }
    else { CHAT.muted.delete(P.id); CHAT.blockedNames.delete(P.n); if (fc) CHAT.blockedCodes.delete(fc); }
    saveBlocks();
    if (fc && window.SOCIAL && SOCIAL.signedIn) SOCIAL[on ? 'block' : 'unblock']({ code: fc });
  }
  async function mutePlayers() {
    const others = S ? S.p.filter(P => !P.bot && P.id !== myPid) : [];
    if (!others.length) { toast(mode === 'local' ? 'Bots can’t be blocked or reported, they only say nice things' : 'No other players yet'); return; }
    const v = await pick({ title: 'Block or report', sub: 'Pick a player. Blocking hides their messages, and Quick Play won’t seat you together again. They aren’t told.', closeLabel: 'Done', buttons: others.map(P => ({ label: P.n, dot: hsl(P.hu), right: isBlocked(P.id, P.n) ? 'Blocked' : '', value: P.id })) });
    if (!v) return;
    const P = S.p.find(x => x.id === v); if (!P) return;
    const was = isBlocked(P.id, P.n);
    const act = await pick({ title: P.n, sub: 'Reports go to the Deal Estate team, who review them within 24 hours. Your report includes this player’s recent messages from this device.', buttons: [
      { label: 'Report and block', cls: 'pri', value: 'rb' },
      { label: was ? 'Unblock' : 'Block', value: 'b' },
    ] });
    if (!act) return;
    if (act === 'b') { setBlocked(P, !was); toast(P.n + (was ? ' unblocked' : ' blocked')); chatRender(); return; }
    setBlocked(P, true); chatRender();
    const msgs = CHAT.log.filter(m => m.pid === P.id && !m.sys).slice(-15).map(m => '- ' + m.t).join('\n') || '(no chat messages on this device)';
    sendReport('Player report: ' + P.n, 'Player name: ' + P.n + '\nRoom: ' + (code || '-') + '\nTime: ' + new Date().toISOString() + '\n\nTheir recent messages:\n' + msgs + '\n\nWhat happened (optional):\n');
    toast(P.n + ' blocked. Thanks for the report');
  }
  // Opens a pre-filled email to the support inbox. Without one configured, opens the support page.
  function sendReport(subject, body) {
    const C = window.DE_CONFIG || {}, em = C.contact && C.contact.email;
    if (em) { location.href = 'mailto:' + em + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body); return; }
    const u = (window.ADS && ADS.native && C.supportUrl) || 'support.html';
    window.open(u + '#report', '_blank', 'noopener');
  }
  // Apple 2.5.18: a way to report an inappropriate or age-inappropriate ad.
  async function reportAd() {
    const v = await pick({ title: 'Report an ad', sub: 'Tell us which ad was inappropriate and we’ll block it. A screenshot helps.', buttons: [
      { label: 'Banner on the title or lobby screen', value: 'Banner (title or lobby screen)' },
      { label: 'Full-screen ad after a game', value: 'Full-screen ad after a game' },
    ] });
    if (!v) return;
    sendReport('Ad report', 'Ad: ' + v + '\nTime: ' + new Date().toISOString() + '\nWhat it showed, or the advertiser’s name:\n');
  }
  // Help & privacy: one small link on the title screen and in the game menu opens this list, so the legal pages,
  // contact and privacy controls are one tap away without filling the title screen.
  async function showInfo() {
    const C = window.DE_CONFIG || {}, nat = window.ADS && ADS.native;
    const url = (k, f) => (nat && C[k]) || f;
    const B = [
      { label: 'Support & contact', value: () => window.open(url('supportUrl', 'support.html'), '_blank', 'noopener') },
      { label: 'Privacy policy', value: () => window.open(url('privacyUrl', 'privacy.html'), '_blank', 'noopener') },
      { label: 'Terms of use', value: () => window.open(url('termsUrl', 'terms.html'), '_blank', 'noopener') },
    ];
    if (window.ADS && ADS.hasPrivacyOptions) B.push({ label: 'Privacy choices', right: 'Ads and consent', value: () => ADS.privacyChoices() });
    if (window.ADS && ADS.reportable) B.push({ label: 'Report an ad', value: reportAd });
    const v = await pick({ title: 'Help & privacy', buttons: B, closeLabel: 'Close' });
    if (v) v();
  }
  // Terms of use, agreed once before the first online room (Apple 1.2, UK Online Safety Act).
  const TERMS_V = '1';
  async function agreeTerms() {
    if (ls.get('de-terms') === TERMS_V) return true;
    const C = window.DE_CONFIG || {}, url = (window.ADS && ADS.native && C.termsUrl) || 'terms.html';
    for (;;) {
      const v = await pick({ title: 'Play nice', sub: 'Online rooms have chat. Abuse isn’t tolerated: you can block or report anyone. By continuing you agree to the Terms of Use.', buttons: [
        { label: 'I agree', cls: 'pri', value: 'ok' },
        { label: 'Read the terms', value: 'read' },
      ] });
      if (v === 'ok') { ls.set('de-terms', TERMS_V); return true; }
      if (v === 'read') { window.open(url, '_blank', 'noopener'); continue; }
      return false;
    }
  }
  const fillQuick = () => { $('#chQuick').innerHTML = QUICKCHAT.lines(LOADOUT.get('quickchat')).map(q => `<button type="button">${esc(q)}</button>`).join(''); };
  function setupChat() {
    fillQuick();
    $('#chEmo').innerHTML = EMO.map(q => `<button type="button" aria-label="Send ${q}">${q}</button>`).join('');
    const quick = e => { const b = e.target.closest('button'); if (b) chatSend(b.textContent); };
    $('#chQuick').onclick = quick; $('#chEmo').onclick = quick;
    $('#chForm').onsubmit = e => { e.preventDefault(); const i = $('#chIn'); if (chatSend(i.value)) i.value = ''; };
    $('#chClose').onclick = () => setChat(false);
    $('#chMute').onclick = mutePlayers;
    $('#bChat').onclick = () => { SND.ensure(); setEmo(false); setChat(!chatOpen()); };
    $('#bEmo').onclick = () => { SND.ensure(); SND.play('tap'); setEmo(!emoOpen()); };
    $('#emoWheel').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.edit) { setEmo(false); setTab('locker'); LOCKER.open('emote'); return; } if (b.dataset.e) sendEmote(b.dataset.e); };
    document.addEventListener('pointerdown', e => { if (emoOpen() && !e.target.closest('#emoWheel,#bEmo')) setEmo(false); }, true);
    $('#bMenu').onclick = () => { SND.ensure(); setMenu($('#gmenu').hidden); };
    $('#gmenu').addEventListener('click', e => { const b = e.target.closest('[role=menuitem]'); if (b) setMenu(false); });
    $('#stage').addEventListener('pointerdown', () => { setMenu(false); setChat(false); });
    document.addEventListener('pointerdown', e => { if (!$('#gmenu').hidden && !e.target.closest('#gmenu,#bMenu')) setMenu(false); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheetRes) { setMenu(false); setChat(false); } });
    const cp = $('#bChatOn'); cp.setAttribute('aria-checked', CHAT.pops);
    cp.onclick = () => { CHAT.pops = !CHAT.pops; ls.set('de-chatpop', CHAT.pops ? '1' : '0'); cp.setAttribute('aria-checked', CHAT.pops); if (!CHAT.pops) $('#chatpops').innerHTML = ''; };
    chatRender();
  }

  // ---------------- sheet (modal picker) ----------------
  let sheetRes = null, sheetKind = '', sheetKey = '';
  function closeSheet(v) { $('#sheet').classList.remove('on'); sheetKind = ''; sheetKey = ''; const r = sheetRes; sheetRes = null; if (r) r(v === undefined ? null : v); }
  const cardBtn = (id, i, label, attr) => `<button class="gc" data-c="${i}" ${attr || ''} style="background-image:url(${ART.faceURL(id)})" aria-label="${esc(label || cardName(id))}">${label ? '<em>' + esc(label) + '</em>' : ''}</button>`;
  function pick(o) {
    if (sheetRes) closeSheet(null);
    return new Promise(res => {
      sheetRes = res; sheetKind = o.kind || 'play'; sheetKey = o.key || '';
      const el = $('#sheetIn'); const cancel = o.cancel !== false;
      let h = '<h2>' + esc(o.title) + '</h2>' + (o.subHtml ? '<p class="sub">' + o.subHtml + '</p>' : o.sub ? '<p class="sub">' + esc(o.sub) + '</p>' : '');
      const btns = (o.buttons || []).map((b, i) => `<button data-b="${i}" class="${b.cls || ''}" ${b.disabled ? 'disabled' : ''}><span style="display:inline-flex;align-items:center">${b.dot ? `<i class="sw2" style="background:${b.dot}"></i>` : ''}${esc(b.label)}</span>${b.right ? `<span class="r">${esc(b.right)}</span>` : ''}</button>`).join('');
      if (o.card != null) h += `<div class="sh-body"><div class="sh-card" style="background-image:url(${ART.faceURL(o.card)})"></div><div class="btns">${btns}${o.note ? '<p class="note">' + esc(o.note) + '</p>' : ''}</div></div>`;
      else if (btns) h += `<div class="btns">${btns}</div>`;
      if (o.cards) h += `<div class="grid ${o.cards.some(c => c.label) ? 'lab' : ''}">${o.cards.map((c, i) => cardBtn(c.id, i, c.label, o.multi ? 'aria-pressed="false"' : '')).join('')}</div>`;
      if (o.html) h += o.html;
      const multi = o.multi;
      h += `<div class="foot">${multi ? '<span class="total" id="shTot" style="margin-right:auto;align-self:center"></span>' + (multi.auto ? '<button id="shAuto">Auto-pick</button>' : '') + '<button id="shOk" class="pri"></button>' : ''}${cancel ? '<button id="shX">' + (o.closeLabel || 'Cancel') + '</button>' : ''}</div>`;
      el.innerHTML = h; $('#sheet').classList.add('on');
      const sel = new Set(multi && multi.pre ? multi.pre : []);
      const upd = () => {
        if (!multi) return;
        el.querySelectorAll('.gc').forEach(b => b.setAttribute('aria-pressed', sel.has(+b.dataset.c) ? 'true' : 'false'));
        const r = multi.status([...sel].map(i => o.cards[i].id));
        $('#shTot').textContent = r.text; const ok = $('#shOk'); ok.textContent = r.label; ok.disabled = !r.ok;
      };
      el.onclick = e => {
        const b = e.target.closest('button'); if (!b || b.disabled) return;
        SND.play('tap');
        if (b.id === 'shX') return closeSheet(null);
        if (b.id === 'shOk') return closeSheet([...sel].map(i => o.cards[i].id));
        if (b.id === 'shAuto') { const ids = multi.auto(); sel.clear(); o.cards.forEach((c, i) => { if (ids.includes(c.id)) sel.add(i); }); return upd(); }
        if (b.dataset.b != null) return closeSheet(o.buttons[+b.dataset.b].value);
        if (b.dataset.c != null && o.cards) { const i = +b.dataset.c; if (multi) { sel.has(i) ? sel.delete(i) : sel.add(i); upd(); } else closeSheet(o.cards[i].value); return; }
        if (o.onClick) o.onClick(b);
      };
      $('#sheet').onclick = e => { if (e.target.id === 'sheet' && cancel) closeSheet(null); };
      upd();
    });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetRes && sheetKind !== 'resp') closeSheet(null); });

  // ---------------- card play flows ----------------
  const myP = () => S.p[seat()];
  const opps = () => S.p.map((_, i) => i).filter(i => i !== seat());
  const freeTurn = () => S && S.ph === 'play' && seat() >= 0 && S.turn === seat() && !S.pend;
  function describe(d) {
    if (d.t === 'm') return 'Money. Bank it to pay debts and rent.';
    if (d.t === 'p') return COL[d.c].n + ' property. ' + COL[d.c].sz + ' make a full set. Worth ' + money(d.v) + ' as payment.';
    if (d.t === 'w') return d.multi ? 'Counts as any color. Can’t be used to pay.' : 'Counts as ' + COL[d.cs[0]].n + ' or ' + COL[d.cs[1]].n + '. You can flip it on your turn.';
    if (d.t === 'r') return d.multi ? 'Charge one player rent for any color you own.' : 'Every other player pays rent for one of these colors.';
    return ACT[d.a].d;
  }
  function haveText(P, c) { const n = P.s.filter(s => s.c === c).reduce((t, s) => t + s.k.length, 0); return n ? n + '/' + COL[c].sz + ' owned' : ''; }
  function looseCards(pi) { const out = []; S.p[pi].s.forEach(s => { if (!isFull(s)) s.k.forEach(id => out.push(id)); }); return out; }
  async function onHandCard(id) {
    const d = D[id], P = myP(); if (!P) return;
    const can = freeTurn() && S.plays < 3;
    const note = S.ph !== 'play' ? '' : S.turn !== seat() ? 'Wait for your turn to play cards.' : S.pend ? 'Waiting on a response first.' : S.plays >= 3 ? 'You’ve used your 3 plays. End your turn.' : '';
    const bank = (d.t !== 'p' && d.t !== 'w') ? { label: 'Put in bank', right: money(d.v), value: { k: 'play', id, as: 'bank' }, disabled: !can } : null;
    const O = opps(); const B = [];
    if (d.t === 'm') { bank.cls = 'pri'; B.push(bank); }
    if (d.t === 'p') B.push({ label: 'Play to ' + COL[d.c].n, dot: COL[d.c].hex, cls: 'pri', right: haveText(P, d.c), value: { k: 'play', id }, disabled: !can });
    if (d.t === 'w') d.cs.forEach(c => B.push({ label: 'Play as ' + COL[c].n, dot: COL[c].hex, right: haveText(P, c), value: { k: 'play', id, c }, disabled: !can }));
    if (d.t === 'r') { d.cs.forEach(c => { const r = rentFor(P, c); B.push({ label: 'Charge ' + COL[c].n + ' rent', dot: COL[c].hex, right: r ? money(r) + (d.multi ? '' : ' each') : 'none owned', value: { rent: c }, disabled: !can || !r }); }); B.push(bank); }
    if (d.t === 'a') {
      const a = d.a; let ok = can, why = '';
      const lab = { go: 'Play: draw 2 cards', debt: 'Play: pick who pays ' + money(5), bday: 'Play: everyone pays ' + money(2), sly: 'Play: pick a property to swipe', swap: 'Play: pick a swap', brk: 'Play: pick a set to take over', house: 'Play: build a House', hotel: 'Play: build a Hotel',
        pick: 'Play: pick who to pickpocket', hswap: 'Play: pick who to swap hands with', skip: 'Play: skip ' + (S.p[DE.nextSeat(S, seat())] || {}).n, rev: 'Play: reverse turn order' }[a];
      if (a === 'pick' && !O.some(i => S.p[i].h.length)) { ok = false; why = 'nobody has cards'; }
      if (a === 'rev' && S.p.length < 3) { ok = false; why = 'needs 3+ players'; }
      if (a === 'sly' && !O.some(i => looseCards(i).length)) { ok = false; why = 'nothing to swipe'; }
      if (a === 'swap' && (!O.some(i => looseCards(i).length) || !looseCards(seat()).length)) { ok = false; why = 'no loose properties'; }
      if (a === 'brk' && !O.some(i => S.p[i].s.some(isFull))) { ok = false; why = 'no complete sets out'; }
      if (a === 'house' && !P.s.some(s => isFull(s) && !NOBUILD[s.c] && s.h == null)) { ok = false; why = 'needs a complete set'; }
      if (a === 'hotel' && !P.s.some(s => isFull(s) && s.h != null && s.t == null)) { ok = false; why = 'needs a set with a House'; }
      if (lab) B.push({ label: lab, cls: 'pri', value: { act: a }, disabled: !ok, right: why });
      B.push(bank);
    }
    let sub = describe(d);
    if (d.t === 'a' && d.a === 'no') sub += ' Keep it in your hand: you’ll be offered it when someone targets you.';
    if (d.t === 'a' && d.a === 'dbl') sub += ' Choose a Rent card to use it.';
    const ch = await pick({ title: cardName(id), sub, card: id, buttons: B.filter(Boolean), note });
    if (!ch) return;
    if (ch.k) return send(ch);
    if (ch.rent) return rentFlow(id, ch.rent);
    if (ch.act) return actFlow(id, ch.act);
  }
  function pickPlayer(title, sub) {
    return pick({ title, sub, buttons: opps().map(i => { const P = S.p[i]; return { label: P.n, dot: hsl(P.hu), right: 'Bank ' + money(bankTotal(P)) + ' · ' + P.s.reduce((t, s) => t + s.k.length, 0) + ' props', value: { tp: i } }; }) }).then(v => v ? v.tp : null);
  }
  async function rentFlow(id, c) {
    const d = D[id], P = myP(); const r = rentFor(P, c); const m = { k: 'play', id, c, dbl: [] };
    if (d.multi) { const tp = await pickPlayer('Charge who?', 'They pay ' + money(r) + ' ' + COL[c].n + ' rent.'); if (tp == null) return; m.tp = tp; }
    const dbls = P.h.filter(x => D[x].t === 'a' && D[x].a === 'dbl'); const free = 2 - S.plays;
    if (dbls.length && free > 0) {
      const bs = [{ label: 'Just the rent', right: money(r), value: { n: 0 } }, { label: 'Add Double Rent', right: money(r * 2) + ' · +1 play', value: { n: 1 }, cls: 'pri' }];
      if (dbls.length > 1 && free > 1) bs.push({ label: 'Double it twice', right: money(r * 4) + ' · +2 plays', value: { n: 2 } });
      const v = await pick({ title: 'Double the rent?', sub: 'You have ' + dbls.length + ' Double Rent card' + (dbls.length > 1 ? 's' : '') + '.', buttons: bs });
      if (!v) return; m.dbl = dbls.slice(0, v.n);
    }
    send(m);
  }
  async function actFlow(id, a) {
    const P = myP(), O = opps();
    if (a === 'go' || a === 'bday' || a === 'skip' || a === 'rev') return send({ k: 'play', id });
    if (a === 'pick' || a === 'hswap') {
      const bs = O.map(i => { const Q = S.p[i]; return { label: Q.n, dot: hsl(Q.hu), right: Q.h.length + ' card' + (Q.h.length === 1 ? '' : 's') + ' in hand', value: { tp: i }, disabled: a === 'pick' && !Q.h.length }; });
      const v = await pick({ title: a === 'pick' ? 'Pickpocket who?' : 'Swap hands with who?', sub: a === 'pick' ? 'You take one of their hand cards at random. They can Nope it.' : 'You get their whole hand, they get yours. You have ' + (P.h.length - 1) + ' other card' + (P.h.length === 2 ? '' : 's') + '. They can Nope it.', buttons: bs });
      if (v) send({ k: 'play', id, tp: v.tp }); return;
    }
    if (a === 'debt') { const tp = await pickPlayer('Who owes you ' + money(5) + '?', 'They can answer with Nope!'); if (tp != null) send({ k: 'play', id, tp }); return; }
    if (a === 'sly' || a === 'swap') {
      const cards = []; O.forEach(i => looseCards(i).forEach(c => cards.push({ id: c, label: S.p[i].n + ' · ' + COL[DE.setOf(S.p[i], c).c].n, value: { tp: i, tc: c } })));
      const v = await pick({ title: a === 'sly' ? 'Swipe which property?' : 'Which property do you want?', sub: 'Cards in complete sets are safe.', cards }); if (!v) return;
      if (a === 'sly') return send({ k: 'play', id, tp: v.tp, tc: v.tc });
      const mine = looseCards(seat()).map(c => ({ id: c, label: COL[DE.setOf(P, c).c].n, value: c }));
      const mc = await pick({ title: 'Give which of yours?', sub: 'You get ' + DE.propName(S.p[v.tp], v.tc) + '. ' + S.p[v.tp].n + ' gets yours in return.', cards: mine }); if (mc == null) return;
      return send({ k: 'play', id, tp: v.tp, tc: v.tc, mc });
    }
    if (a === 'brk') {
      const bs = []; O.forEach(i => S.p[i].s.forEach((s, si) => { if (isFull(s)) bs.push({ label: S.p[i].n + '’s ' + COL[s.c].n + ' set', dot: COL[s.c].hex, right: s.k.length + ' cards' + (s.h != null ? ' + House' : '') + (s.t != null ? ' + Hotel' : ''), value: { tp: i, si } }); }));
      const v = await pick({ title: 'Take over which set?', buttons: bs }); if (v) send({ k: 'play', id, tp: v.tp, si: v.si }); return;
    }
    if (a === 'house' || a === 'hotel') {
      const bs = []; P.s.forEach((s, si) => { if (isFull(s) && !NOBUILD[s.c] && (a === 'house' ? s.h == null : s.h != null && s.t == null)) bs.push({ label: COL[s.c].n + ' set', dot: COL[s.c].hex, right: 'rent ' + money(rentFor({ s: [s] }, s.c)) + ' → ' + money(rentFor({ s: [s] }, s.c) + (a === 'house' ? 3 : 4)), value: { si } }); });
      const v = await pick({ title: 'Build on which set?', buttons: bs }); if (v) send({ k: 'play', id, si: v.si });
    }
  }
  async function endTurn() {
    const P = myP(); if (!P || !freeTurn()) return;
    if (PREF.confirmEnd && S.plays < 3 && P.h.length) {
      const left = 3 - S.plays;
      const v = await pick({ title: 'End your turn?', sub: 'You still have ' + left + ' play' + (left > 1 ? 's' : '') + ' left.', buttons: [{ label: 'End turn', cls: 'pri', value: 1 }] });
      if (!v || !myP() || !freeTurn()) return;
    }
    const over = P.h.length - 7;
    if (over > 0) {
      const ids = await pick({ title: 'Discard ' + over + ' card' + (over > 1 ? 's' : ''), sub: 'You can hold 7 cards at the end of your turn.', cards: P.h.map(id => ({ id })), multi: { status: s => ({ text: s.length + ' / ' + over, label: 'Discard', ok: s.length === over }) } });
      if (!ids) return; return send({ k: 'end', disc: ids });
    }
    send({ k: 'end' });
  }

  // ---------------- responses ----------------
  function checkPrompts() {
    const me = seat();
    if (me < 0 || !S || S.ph !== 'play') { if (sheetKind === 'resp') closeSheet(null); return; }
    const w = waiting(S).find(x => x.who === me);
    if (!w) { if (sheetKind === 'resp') closeSheet(null); return; }
    const key = S.pend.card + ':' + w.tgi + ':' + w.t.n + ':' + w.t.turn;
    if (sheetKind === 'resp' && sheetKey === key) return;
    respond(w, key);
  }
  // "● Rome (Red)": the card's name with a dot in its set's colour and the colour named, for the Swipe / Swap prompts.
  function propChip(p, id) {
    const st = DE.setOf(p, id), d = D[id];
    if (!st) return '<b>' + esc(cardName(id)) + '</b>';
    return '<span class="pchip"><i style="background:' + COL[st.c].hex + '"></i><b>' + esc(cardName(id)) + '</b> <span>(' + (d.t === 'w' ? 'as ' : '') + esc(COL[st.c].n) + ')</span></span>';
  }
  async function respond(w, key) {
    const pd = S.pend, t = w.t, P = myP(), A = S.p[pd.by];
    const nopes = P.h.filter(id => D[id].t === 'a' && D[id].a === 'no').length;
    const what = pd.k === 'pay' ? (D[pd.card].t === 'r' ? COL[pd.c].n + ' rent' : D[pd.card].a === 'bday' ? 'Party Time!' : 'Collect Debt') : DE.PEND_WORD[pd.k];
    let title, sub, subHtml, ok;
    if (t.turn === 't') {
      if (pd.k === 'pay') { title = A.n + ' wants ' + money(t.amt); sub = 'For ' + what + (t.n ? '. Your Nope! was Noped back.' : '.'); ok = payables(P).length ? 'Choose cards to pay' : 'Pay nothing (you have no assets)'; }
      if (pd.k === 'sly') { title = A.n + ' is swiping your ' + cardName(pd.tc); subHtml = 'Your ' + propChip(P, pd.tc) + ' goes to ' + esc(A.n) + '.'; ok = 'Let it go'; }
      if (pd.k === 'swap') { title = A.n + ' wants to swap'; subHtml = 'Their ' + propChip(A, pd.mc) + ' for your ' + propChip(P, pd.tc) + '.'; ok = 'Accept the swap'; }
      if (pd.k === 'brk') { title = 'Hostile Takeover!'; sub = A.n + ' wants your complete ' + COL[pd.c].n + ' set.'; ok = 'Hand it over'; }
      if (pd.k === 'pick') { title = A.n + ' is picking your pocket'; sub = 'They take one random card from your hand.'; ok = 'Let it go'; }
      if (pd.k === 'hswap') { title = 'Hand Swap!'; sub = A.n + ' wants to trade their ' + A.h.length + ' card' + (A.h.length === 1 ? '' : 's') + ' for your ' + P.h.length + '.'; ok = 'Swap hands'; }
      if (pd.k === 'skip') { title = A.n + ' is skipping you'; sub = 'You lose your next turn.'; ok = 'Accept the skip'; }
      if (t.n && pd.k !== 'pay') { if (subHtml) subHtml += ' Your Nope! was Noped back.'; else sub = (sub ? sub + ' ' : '') + 'Your Nope! was Noped back.'; }
    } else {
      title = S.p[t.p].n + ' said Nope!'; sub = 'They blocked your ' + what + '. Nope them back, or let it go.'; ok = 'Let it go';
    }
    const bs = [];
    if (nopes) bs.push({ label: 'Play Nope!', right: nopes + ' in hand', cls: 'pri', value: 'no' });
    bs.push({ label: ok, value: 'ok' });
    const v = await pick({ kind: 'resp', key, title, sub, subHtml, card: pd.card, buttons: bs, cancel: false });
    if (!v) return;
    if (v === 'no') return send({ k: 'no', tgi: w.tgi });
    if (t.turn === 't' && pd.k === 'pay' && payables(P).length) {
      const cards = payables(P).map(id => ({ id, label: P.b.includes(id) ? 'Bank' : 'Property' }));
      const all = cards.length, tot = cards.reduce((s, c) => s + D[c.id].v, 0);
      const ids = await pick({
        kind: 'resp', key, title: 'Pay ' + A.n + ' ' + money(t.amt), sub: tot < t.amt ? 'You don’t have enough, so you pay everything you can.' : 'No change is given. Hand cards can’t be used.',
        cards, cancel: false, multi: { pre: tot <= t.amt ? cards.map((_, i) => i) : [], auto: () => DE.choosePay(S, seat(), t.amt), status: s => { const sum = s.reduce((a, id) => a + D[id].v, 0); return { text: money(sum) + ' of ' + money(t.amt), label: 'Pay ' + money(sum), ok: sum >= t.amt || s.length === all }; } }
      });
      if (!ids) return; return send({ k: 'ok', tgi: w.tgi, pay: ids });
    }
    send({ k: 'ok', tgi: w.tgi, pay: [] });
  }

  // ---------------- player view ----------------
  function setsHTML(P, wild) {
    if (!P.s.length) return '<p class="note">No properties yet.</p>';
    return '<div class="sv-row">' + P.s.map(s => {
      const ids = s.k.concat(s.h != null ? [s.h] : [], s.t != null ? [s.t] : []);
      return `<div><p class="sv-h">${COL[s.c].n} ${Math.min(s.k.length, COL[s.c].sz)}/${COL[s.c].sz} · rent ${money(rentFor({ s: [s] }, s.c))}</p><div class="sv-set ${isFull(s) ? 'full' : ''}">${ids.map(id => `<button class="gc" ${wild && D[id].t === 'w' ? `data-w="${id}" title="Move this wild"` : 'tabindex="-1"'} style="background-image:url(${ART.faceURL(id)})${D[id].t === 'w' && !D[id].multi && D[id].cs[1] === s.c ? ';rotate:180deg' : ''}" aria-label="${esc(cardName(id))}"></button>`).join('')}</div></div>`;
    }).join('') + '</div>';
  }
  async function viewPlayer(i) {
    const P = S.p[i]; if (!P) return; const mine = i === seat(); const canMove = mine && freeTurn();
    const html = `<div class="sets-view"><div>${setsHTML(P, canMove)}</div>${canMove && P.s.some(s => s.k.some(id => D[id].t === 'w')) ? '<p class="note">Tap a wild card to move it to another color. Moving is free.</p>' : ''}
      <div><p class="sv-h">Bank · ${money(bankTotal(P))}</p><div class="sv-row">${P.b.length ? P.b.map(id => `<div class="sv-set" style="padding:4px"><button class="gc" tabindex="-1" style="width:54px;background-image:url(${ART.faceURL(id)})" aria-label="${esc(cardName(id))}"></button></div>`).join('') : '<p class="note">Empty.</p>'}</div></div></div>`;
    let moving = null;
    const af = mine ? '' : addFriendBtn(P);
    const p = pick({ title: (mine ? 'Your table' : P.n + '’s table'), sub: P.h.length + ' cards in hand · ' + fullColors(P).length + ' of 3 sets complete', html: (af ? '<div class="sv-af">' + af + '</div>' : '') + html, closeLabel: 'Close', onClick: b => { if (b.dataset.w) { moving = +b.dataset.w; closeSheet(null); } else if (b.dataset.addf) addFriendCode(b.dataset.addf, b); } });
    await p;
    if (moving != null) {
      const d = D[moving]; const cur = DE.setOf(P, moving).c;
      const v = await pick({ title: 'Move wild to…', card: moving, buttons: d.cs.filter(c => c !== cur).map(c => ({ label: COL[c].n, dot: COL[c].hex, right: haveText(P, c), value: { c } })) });
      if (v) send({ k: 'move', id: moving, c: v.c });
    }
  }

  // ---------------- rendering ----------------
  // ---------------- while you were away ----------------
  // Back from another app after a while: a short list of what changed at the table (sets, money, your properties),
  // plus the moves you missed that are still in the log.
  let awaySnap = null, awayDue = 0;
  const snapOf = () => ({ t: Date.now(), ln: S.log.length ? S.log[S.log.length - 1].n : 0, me: seat(), p: S.p.map(P => ({ id: P.id, n: P.n, bank: bankTotal(P), full: fullColors(P), props: P.s.reduce((t, x) => t + x.k.length, 0) })) });
  document.addEventListener('visibilitychange', () => {
    if (!S || (S.ph !== 'play' && S.ph !== 'roll') || seat() < 0) return;
    if (document.visibilityState === 'hidden') awaySnap = snapOf();
    else if (awaySnap && Date.now() - awaySnap.t > 20000) awayDue = Date.now() + 1500;   // give the new state a moment to arrive
    else awaySnap = null;
  });
  function awayCheck() {
    if (!awaySnap || !awayDue || Date.now() < awayDue || !S) return;
    const a = awaySnap; awaySnap = null; awayDue = 0;
    const me = seat(), lines = [];
    S.p.forEach(P => {
      const o = a.p.find(x => x.id === P.id); if (!o) return;
      const who = P.id === myPid ? 'You' : P.n;
      fullColors(P).filter(c => !o.full.includes(c)).forEach(c => lines.push(who + (who === 'You' ? ' completed' : ' completed the') + ' ' + COL[c].n + ' set'));
      o.full.filter(c => !fullColors(P).includes(c)).forEach(c => lines.push(who + ' lost ' + (who === 'You' ? 'your' : 'their') + ' ' + COL[c].n + ' set'));
      const db = bankTotal(P) - o.bank; if (db) lines.push((who === 'You' ? 'Your' : P.n + '’s') + ' bank ' + (db > 0 ? 'went up' : 'went down') + ' ' + money(Math.abs(db)) + ' (now ' + money(bankTotal(P)) + ')');
      if (P.id === myPid) { const np = P.s.reduce((t, x) => t + x.k.length, 0); if (np !== o.props) lines.push('You have ' + np + ' propert' + (np === 1 ? 'y' : 'ies') + ' on the table (was ' + o.props + ')'); }
    });
    const missed = S.log.filter(e => e.n > a.ln && e.k !== 'turn' && e.k !== 'shuf').map(e => e.m);
    if (S.ph === 'over') lines.unshift((S.win === me ? 'You' : S.p[S.win].n) + ' won the game');
    if (!lines.length && !missed.length) return;
    const li = x => '<li><span>' + esc(x) + '</span></li>';
    pick({ title: 'While you were away', sub: S.ph === 'play' ? (S.turn === me ? 'It’s your turn.' : 'It’s ' + S.p[S.turn].n + '’s turn.') : '', closeLabel: 'Got it',
      html: (lines.length ? '<ul class="hist">' + lines.map(li).join('') + '</ul>' : '') + (missed.length ? '<p class="note">Latest moves</p><ul class="hist">' + missed.slice(-5).map(li).join('') + '</ul>' : '') });
  }

  // ---------------- guided first game ----------------
  // A first practice game against two Easy bots, with a tip at each new kind of moment. Each tip shows once;
  // "No more tips" ends the guide. Offered on the first practice game, and from How to play.
  const COACH = {
    on: false, seen: new Set(),
    TIPS: [
      { k: 'turn', when: (P, me) => S.ph === 'play' && S.turn === me && !S.pend && S.plays === 0, t: 'Your turn', b: 'Each turn starts with 2 new cards. Play up to 3 cards, then press End turn. Tap any card in your hand to see what it can do.' },
      { k: 'prop', when: P => P.h.some(id => D[id].t === 'p' || D[id].t === 'w'), t: 'Properties', b: 'Property cards go on your table to build sets of one colour. Three complete sets of different colours wins the game.' },
      { k: 'money', when: P => P.h.some(id => D[id].t === 'm'), t: 'Your bank', b: 'Money goes in your bank. You pay rent and debts from it, and action cards can be banked as money too.' },
      { k: 'rent', when: P => P.h.some(id => D[id].t === 'r') && P.s.length, t: 'Charging rent', b: 'A rent card charges rent for one colour you own. The more of that set you have, the more everyone pays.' },
      { k: 'action', when: P => P.h.some(id => D[id].t === 'a' && ['sly', 'debt', 'bday', 'brk', 'swap'].includes(D[id].a)), t: 'Action cards', b: 'Action cards let you swipe properties, collect debts or take over a whole set. Tap one to see who you can use it on.' },
      { k: 'pay', when: (P, me) => S.pend && waiting(S).some(w => w.who === me && w.t.turn === 't'), t: 'Paying up', b: 'Someone is charging you. Pay from your bank first, then from properties. No change is given, and cards in your hand can’t be used.' },
      { k: 'nope', when: P => P.h.some(id => D[id].t === 'a' && D[id].a === 'no'), t: 'Nope!', b: 'Keep Nope! in your hand. When someone plays an action on you, you can cancel it. They can Nope back.' },
      { k: 'set', when: P => fullColors(P).length > 0, t: 'Set complete', b: 'A complete set is safe from Swipe and Swap, but a Hostile Takeover can still take it. Two more different sets to win.' },
      { k: 'limit', when: (P, me) => S.turn === me && P.h.length > 7 && (S.plays >= 3 || !P.h.length), t: 'Hand limit', b: 'You can hold 7 cards when your turn ends. If you have more, you’ll pick which to discard.' },
    ],
    start() { this.on = true; this.seen = new Set(); ls.set('de-coached', '1'); },
    stop() { this.on = false; $('#coach').hidden = true; },
    check() {
      if (!this.on || mode !== 'local' || !S || S.ph !== 'play') { if (!this.on) $('#coach').hidden = true; return; }
      const me = seat(), P = S.p[me]; if (!P || !$('#coach').hidden) return;
      const tip = this.TIPS.find(x => !this.seen.has(x.k) && x.when(P, me)); if (!tip) return;
      this.seen.add(tip.k);
      const c = $('#coach'); c.innerHTML = `<b>${esc(tip.t)}</b><p>${esc(tip.b)}</p><div class="row"><button class="pri" data-co="ok">Got it</button><button data-co="off">No more tips</button></div>`;
      c.hidden = false;
      if (this.seen.size >= this.TIPS.length) this.on = false;
    },
  };
  // the host's table and skyline for everyone in the room; your own on the title screen
  function showRoom() { const own = mode === 'menu' || !S; if (SCENE.setTable) SCENE.setTable(own ? LOADOUT.get('table') : S.tb || 'default'); if (SCENE.setSkyline) SCENE.setSkyline(own ? LOADOUT.get('skyline') : S.sk || 'default'); }
  function render(prev) {
    const me = seat();
    const inGame = S && S.ph !== 'lobby';
    $('#menu').style.display = mode === 'menu' ? 'block' : 'none'; SCENE.setMenu && SCENE.setMenu(mode === 'menu');
    showRoom();
    // leaving the title screen closes its tabs; coming back shows Play
    if (window.STATS && S && me >= 0) { try { STATS.track(S, me, { local: mode === 'local', fc: peerFc }); } catch (e) { console.warn('stats', e); } }
    if (mode !== 'menu' && window.PROFILE && PROFILE.isOpen()) PROFILE.close();
    if (mode !== 'menu') setPrac(false);
    if ((mode === 'menu') !== (lastMode === 'menu')) { lastMode = mode; if (curTab !== 'play' || mode === 'menu') { LOCKER.close(); $('#friends').hidden = true; curTab = 'play'; } setTab('play'); }
    const qpOn = mode === 'qp' || (!!qp && mode !== 'menu' && (!S || S.ph === 'lobby')) || (S && S.qp && S.ph === 'lobby' && mode !== 'menu');
    $('#qp').style.display = qpOn ? 'grid' : 'none';
    $('#lobby').style.display = !qpOn && mode !== 'menu' && (!S || S.ph === 'lobby') ? 'grid' : 'none';
    $('#hud').classList.toggle('on', !!inGame && mode !== 'menu');
    document.body.classList.toggle('ingame', !!inGame && mode !== 'menu');
    if (window.SOCIAL) { const st = mode === 'menu' ? 'menu' : qpOn || mode === 'qp' ? 'qp' : mode === 'local' || inGame ? 'game' : S && S.qp ? 'qp' : 'lobby'; const online = (mode === 'host' || mode === 'client') && code && seat() >= 0; SOCIAL.status(st, (st === 'lobby' || (st === 'game' && online)) ? code : '', st === 'game' && onServer() ? GAME.gid : ''); }
    if (!S || S.ph !== 'over' || mode === 'menu') { $('#win').classList.remove('on'); winHidden = false; }
    if (window.ADS) ADS.screen(mode === 'menu' || mode === 'qp' ? 'menu' : inGame ? 'game' : 'lobby');
    if (mode === 'menu') { SCENE.layout(null, 0, {}); return; }
    if (qpOn) { renderQp(); SCENE.layout(null, 0, {}); return; }
    if (!S || S.ph === 'lobby') { renderLobby(); SCENE.layout(S, Math.max(me, 0), {}); return; }
    $('#roomtag').textContent = mode === 'local' ? 'Practice' : S.qp ? 'Quick Play' : 'Room ' + code;
    SCENE.layout(S, me, { spectator: me < 0 });
    const w = waiting(S); SCENE.setFocus(w.length ? w[0].who : S.turn);
    processLog();
    renderChips(); renderHand(); renderBar(); renderRoll(); checkPrompts(); renderWin(); renderEmoBtn();
    awayCheck(); COACH.check();
    if (window.VICTORY) S.p.forEach(P => { if (P.vs && !fontsAsked.has(P.vs)) { fontsAsked.add(P.vs); VICTORY.loadFonts(P.vs); } });
  }
  let justFirst = false; const fontsAsked = new Set();
  function processLog() {
    const me = seat();
    S.log.forEach(e => {
      if (e.n <= lastLogN) return; lastLogN = e.n;
      const P = S.p[e.p];
      HIST.push({ m: e.m, hue: P ? P.hu : null }); if (HIST.length > 60) HIST.shift();
      if (e.k !== 'turn' && e.k !== 'shuf') { if (e.k === 'dice' || e.k === 'first' || e.k === 'tie') setTimeout(() => ticker(e.m, P ? P.hu : null), 1300); else ticker(e.m, P ? P.hu : null); }
      SCENE.focus(e.p, e.k); SND.play(e.k === 'turn' ? (e.p === me ? 'turn' : 'draw') : e.k);
      if (e.k === 'set') { SCENE.celebrate(e.p, COL[e.x] && COL[e.x].hex); if (e.p === me) banner('Set complete!', COL[e.x].n + ' · ' + fullColors(S.p[me]).length + ' of 3'); }
      if (e.k === 'paid' && e.x >= 0 && e.m.includes(' pays ')) SCENE.coins(e.p, e.x, 6);
      if (e.k === 'turn' && e.p === me && !justFirst) banner('Your turn!', 'Play up to 3 cards');
      justFirst = e.k === 'first';
      if (e.k === 'no') banner('Nope!', P ? P.n : '');
      if (e.k === 'brk') banner('Takeover!', P ? P.n + ' strikes' : '');
      if (e.k === 'hswapped') banner('Hand Swap!', P && S.p[e.x] ? P.n + ' ⇄ ' + S.p[e.x].n : '');
      if (e.k === 'rev') banner('Reverse!', 'Turn order flipped');
      if (e.k === 'skipped') banner('Skipped!', P ? (e.p === me ? 'You lose this turn' : P.n + ' loses a turn') : '');
      if (e.k === 'picked' && e.x && typeof e.x === 'object') {
        if (e.p === me) toast('You pickpocketed ' + cardName(e.x.c), null, P && P.hu);
        else if (e.x.t === me) toast((P ? P.n : 'Someone') + ' took your ' + cardName(e.x.c), 'err');
      }
      if (e.p >= 0) { const rk = { picked: 'cheer', hswapped: 'cheer', skipped: 'sad', rev: 'wave', skip: 'wave', stole: 'cheer', set: 'cheer', win: 'cheer', first: 'cheer', no: 'cheer', brk: 'wave', paid: 'sad', turn: 'wave', rent: 'wave', debt: 'wave', bday: 'cheer' }[e.k]; if (rk) SCENE.react(e.p, rk); }
      botEmoteFor(e);
      if (e.k === 'dice') { SCENE.rollDie(e.p, e.x); if (e.p === me) rolling = false; }
      if (e.k === 'tie') setTimeout(() => banner('Tie!', 'Tied players roll again'), 1300);
      if (e.k === 'first') { setTimeout(() => banner((P ? (e.p === me ? 'You go' : P.n + ' goes') : '') + ' first!', 'Rolled a ' + e.x), 1400); SCENE.clearDice(3.2); }
      if (e.k === 'win') { SCENE.celebrate(e.p, null, true); SCENE.burst(-1, null, 220); SND.play('win'); }
    });
  }
  function renderChips() {
    const me = seat(); const n = S.p.length; const order = S.p.map((_, i) => (Math.max(me, 0) + i) % n);
    $('#chips').innerHTML = order.map(i => {
      const P = S.p[i]; const fc = fullColors(P).length;
      return `<button class="chip ${S.turn === i && S.ph === 'play' ? 'turn' : ''} ${P.away ? 'away' : ''}" data-p="${i}" aria-label="View ${esc(P.n)}’s table"><span class="av" style="border-color:${hsl(P.hu)}"><img alt="" src="${avImg(P.av)}"></span><span class="nm">${esc(P.n)}${i === me ? ' (you)' : ''}${P.bot ? ' · ' + DE.LV[DE.botLevel(P)].toLowerCase() + ' bot' : ''}</span><span class="st">${P.h.length} card${P.h.length === 1 ? "" : "s"} · ${money(bankTotal(P))}<span class="sets">${[0, 1, 2].map(k => `<i class="${k < fc ? 'f' : ''}"></i>`).join('')}</span></span></button>`;
    }).join('');
  }
  const TORD = { p: 0, w: 1, m: 2, r: 3, a: 4 };
  function renderHand() {
    const me = seat(); const el = $('#hand');
    if (me < 0) { el.innerHTML = ''; return; }
    const P = S.p[me];
    const ids = P.h.slice().sort((a, b) => (TORD[D[a].t] - TORD[D[b].t]) || (D[a].c || D[a].a || '').localeCompare(D[b].c || D[b].a || '') || D[b].v - D[a].v);
    const n = ids.length; const avail = Math.min(innerWidth - (innerWidth > 700 ? 220 : 20), 1000);
    const cw = innerWidth < 600 ? 74 : innerHeight < 700 ? 90 : 106;
    const ov = n * cw > avail ? (avail - n * cw) / Math.max(n - 1, 1) : -14;
    const live = freeTurn() && S.plays < 3; el.classList.toggle('mine', live);
    let k = 0;
    el.innerHTML = ids.map((id, i) => {
      const off = i - (n - 1) / 2; const isNew = !prevHand.has(id);
      return `<button class="hc ${P.fn && P.fn !== 'default' ? 'foil' : ''} ${isNew ? 'new' : ''} ${live ? 'live' : ''}" data-id="${id}" aria-label="${esc(cardName(id))}" style="--cw:${cw}px;--ov:${ov}px;--r:${(off * 2.2).toFixed(1)}deg;--y:${(Math.abs(off) ** 2 * 0.7).toFixed(1)}px;background-image:url(${FINISH.shot(id, P.fn)});${isNew ? 'animation-delay:' + (0.35 + (k++) * 0.09) + 's' : ''}"></button>`;
    }).join('');
    prevHand = new Set(ids);
  }
  function renderBar() {
    const me = seat(); const st = $('#status');
    const pips = '<span class="pips">' + [0, 1, 2].map(i => `<i class="${i < S.plays ? 'u' : ''}"></i>`).join('') + '</span>';
    let txt = '';
    if (S.ph === 'over') txt = esc(S.p[S.win].n) + ' wins!';
    else if (S.pend) { const w = waiting(S).map(x => x.who); txt = w.includes(me) ? 'Your answer is needed' : 'Waiting for ' + esc([...new Set(w)].map(i => S.p[i].n).join(', ')); }
    else if (S.ph === 'roll') txt = 'Rolling for first turn';
    else if (S.turn === me) txt = 'Your turn ' + pips + (S.plays >= 3 ? ' End your turn' : ' ' + (3 - S.plays) + ' play' + (3 - S.plays === 1 ? '' : 's') + ' left');
    else txt = esc(S.p[S.turn].n) + '’s turn ' + pips;
    if (S.ph === 'play' && S.dir === -1) txt += ' <span title="Turn order is reversed">↺</span>';
    if (S.ph === 'play') txt += ` <span class="piles" title="Cards left in the draw pile${S.disc.length ? '. Last discard: ' + esc(cardName(S.disc[S.disc.length - 1])) : ''}">Pile ${S.deck.length}</span>`;
    if (me < 0) txt = 'Watching · ' + txt;
    if (me >= 0 && S.p[me].afk && S.ph === 'play') txt = 'A bot is playing for you. Play any card to take back over.';
    const at = afkTarget(); if (at >= 0) txt += ` <button class="afk" data-afk="${esc(S.p[at].id)}">Let a bot play for ${esc(S.p[at].n)}</button>`;
    st.innerHTML = txt;
    $('#bEnd').style.display = freeTurn() ? '' : 'none';
    $('#bEnd').classList.toggle('gold', freeTurn() && S.plays >= 3); $('#bEnd').classList.toggle('pri', !(freeTurn() && S.plays >= 3));
    $('#bMine').style.display = me >= 0 && S.ph !== 'roll' ? '' : 'none';
  }
  let rolling = false;
  const touchy = matchMedia('(pointer: coarse)').matches;
  function renderRoll() {
    const box = $('#rollui');
    document.body.classList.toggle('rollph', !!(S.ph === 'roll' && S.roll));
    if (S.ph !== 'roll' || !S.roll) { box.style.display = 'none'; rolling = false; return; }
    box.style.display = '';
    const R = S.roll, me = seat(), wait = DE.rollWaiting(S);
    $('#rTitle').textContent = R.round > 1 ? 'Tie! Roll again' : 'Roll for first turn';
    $('#rList').innerHTML = S.p.map((P, i) => {
      const inR = R.need.includes(i); const v = inR ? R.r[i] : (R.prev ? R.prev[i] : null);
      return `<li class="${inR ? (R.round > 1 ? 'tie' : '') : 'out'}"><span style="color:${hsl(P.hu)}">\u25CF</span>${esc(P.n)}${P.bot ? ' <small style="opacity:.7">bot</small>' : ''}<b>${v != null ? v : '\u2026'}</b></li>`;
    }).join('');
    const mine = wait.includes(me) && !rolling;
    const die = $('#rDie'); die.style.display = wait.includes(me) || rolling ? '' : 'none';
    die.classList.toggle('ready', mine); die.classList.toggle('rolling', rolling); die.disabled = !mine;
    $('#rHint').textContent = mine ? (touchy ? 'Swipe the die upward' : 'Or just click the die') : rolling ? 'Rolling\u2026' : wait.length ? 'Waiting for ' + wait.map(i => S.p[i].n).join(', ') + ' to roll' : '';
  }
  function doRoll() { if (!S || S.ph !== 'roll' || rolling || !DE.rollWaiting(S).includes(seat())) return; rolling = true; SND.play('roll'); send({ k: 'roll' }); setTimeout(() => { if (rolling) { rolling = false; if (S && S.ph === 'roll') renderRoll(); } }, 5000); if (S && S.ph === 'roll') renderRoll(); }
  {
    const die = $('#rDie'); let st = null;
    die.addEventListener('pointerdown', e => { st = { y: e.clientY, t: performance.now(), type: e.pointerType, pts: [[e.clientY, performance.now()]] }; try { die.setPointerCapture(e.pointerId); } catch (x) { } });
    let raf = 0, ty = 0;
    const paint = () => { raf = 0; die.style.transform = ty ? `translate3d(0,${ty}px,0) rotate(${ty * 0.12}deg) scale(${1 + Math.min(0.06, -ty / 1000)})` : ''; };
    const release = () => { st = null; ty = 0; if (raf) cancelAnimationFrame(raf); raf = 0; die.classList.remove('drag'); die.style.transform = ''; };
    die.addEventListener('pointermove', e => { if (!st) return; const now = performance.now(); st.pts.push([e.clientY, now]); while (st.pts.length > 2 && now - st.pts[0][1] > 120) st.pts.shift(); const dy = Math.min(0, e.clientY - st.y); if (dy < -2) die.classList.add('drag'); ty = Math.round(Math.max(dy, -60)); if (!raf) raf = requestAnimationFrame(paint); });
    const end = e => {
      if (!st) return; const now = performance.now(), dy = st.y - e.clientY, type = st.type, q = st.pts.find(p => now - p[1] <= 120) || st.pts[0], v = (q[0] - e.clientY) / Math.max(16, now - q[1]); release();
      // judge speed over the last ~120ms, so a slow drag that ends in a flick still counts
      const flick = dy > 24 && v > 0.2;
      if (flick || (type === 'mouse' && Math.abs(dy) < 8)) doRoll();
      else if (type !== 'mouse') { $('#rHint').textContent = 'Flick it upward to roll!'; }
    };
    die.addEventListener('pointerup', end); die.addEventListener('pointercancel', release);
    die.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doRoll(); } });
  }
  let lastOver = '';
  let winHidden = false;   // set by "Look at the table"; the Results button brings the panel back
  // Quick Play: play again with the people still at the table. On a server game everyone votes and it starts once
  // they all have (or 15 s after the first vote); on a hosted game the host starts it for whoever is still here.
  function againBtn() {
    if (!S || !S.qp || S.ph !== 'over' || seat() < 0) return '';
    if (onServer()) { const A = S.again, mine = A && A.by.includes(myPid); const n = A ? A.by.length : 0; return `<button class="pri" id="bSame" ${mine ? 'disabled' : ''}>${mine ? 'Waiting for the others\u2026 (' + n + ')' : 'Play again with this table' + (n ? ' (' + n + ' in)' : '')}</button>`; }
    return mode === 'host' ? '<button class="pri" id="bSame">Play again with this table</button>' : '';
  }
  function renderWin() {
    const box = $('#win');
    $('#bRes').style.display = S.ph === 'over' && winHidden ? '' : 'none';
    if (S.ph !== 'over') { box.classList.remove('on'); winHidden = false; return; }
    if (winHidden) { box.classList.remove('on'); return; }
    const W = S.p[S.win]; const me = seat();
    const ok = S.code + ':' + S.win + ':' + (S.log.length ? S.log[S.log.length - 1].n : 0);
    if (ok !== lastOver) { lastOver = ok; if (window.ADS) ADS.gameOver(); }
    $('#winIn').innerHTML = `<h1>${S.win === me ? 'You win!' : esc(W.n) + ' wins!'}</h1><p class="tag" style="margin:0">Three complete sets: ${fullColors(W).map(c => COL[c].n).join(', ')}.</p>
      <div class="row">${S.qp ? againBtn() + '<button class="' + (againBtn() ? '' : 'pri') + '" id="bQpAgain">Find another game</button>' : isHost() ? '<button class="pri" id="bAgain">Play again</button>' : '<p class="note">Waiting for the host to start another game.</p>'}<button id="bLook">${box.classList.contains('vs') ? 'Table' : 'Look at the table'}</button><button id="bQuit">Leave</button></div>`;
    // the winner's victory screen, layered over the panel; none, or an unknown id, leaves the default panel as is
    const vk = ok + ':' + (W.vs || '');
    if (box.dataset.vk !== vk) {
      box.dataset.vk = vk; const old = box.querySelector('.vsk'); if (old) old.remove();
      let sk = null; try { sk = window.VICTORY ? VICTORY.build(W.vs, { name: W.n, me: S.win === me, sets: fullColors(W).length }) : null; } catch (e) { sk = null; }
      box.classList.toggle('vs', !!sk); if (sk) box.prepend(sk);
      const lb = $('#bLook'); if (lb) lb.textContent = sk ? 'Table' : 'Look at the table';
    }
    box.classList.add('on');
  }
  function noHostText() {
    const ns = window.__netStatus || {}, wait = Date.now() - NET.joinedAt;
    const tip = window.__inApp ? ' You\u2019re in ' + window.__inApp + '\u2019s built-in browser, which can block this. Tap \u2022\u2022\u2022 and choose Open in browser (Safari), then join again.' : '';
    if (wait < 7000) return 'Looking for the host\u2026';
    if (ns.state !== 'ready') return 'Can\u2019t reach the ' + (window.__cloud ? 'game server' : 'online relay') + ' yet. Check your connection.' + tip;
    return 'No host in room ' + code + ' yet. The host needs the game open on screen: if they switched apps to send the invite, ask them to come back to it.' + tip;
  }
  function renderLobby() {
    $('#lCode').textContent = code || '';
    const host = mode === 'host';
    const list = S ? S.p : [];
    $('#lPlayers').innerHTML = list.length ? list.map((P, i) => `<li><img class="avi" alt="" src="${avImg(P.av)}" style="border-color:${hsl(P.hu)}"><span>${esc(P.n)}<br><small style="opacity:.7;font-weight:700">${esc(AV.LIST[P.av | 0].name)}</small></span>${P.id === myPid ? '<span class="tagx">you</span>' : ''}${P.id === S.host ? '<span class="tagx">host</span>' : ''}${P.bot ? (host ? `<button class="lvb" data-lvp="${i}" aria-label="${esc(P.n)} is a ${DE.LV[DE.botLevel(P)]} bot. Tap to change">${DE.LV[DE.botLevel(P)]} bot</button>` : `<span class="tagx">${DE.LV[DE.botLevel(P)]} bot</span>`) : ''}${addFriendBtn(P)}${host && P.id !== myPid ? `<button data-kick="${i}" aria-label="Remove ${esc(P.n)}">Remove</button>` : ''}</li>`).join('') : '<li>Connecting to the room…</li>';
    const me = seat();
    $('#lWait').textContent = !S ? noHostText()
      : host ? (list.length < 2 ? 'Waiting for friends to join. You can also add bots.' : 'Ready when you are.')
        : me < 0 ? (list.length >= 5 ? 'This room is full.' : 'Joining…') : 'Waiting for ' + (S.p.find(p => p.id === S.host) || { n: 'the host' }).n + ' to start.';
    const myP0 = S && S.p.find(p => p.id === myPid);
    const lp = $('#lAvPick'); lp.parentElement.style.display = myP0 ? '' : 'none';
    if (myP0) lp.innerHTML = AV.LIST.map((d, i) => `<button data-av="${i}" aria-pressed="${myP0.av === i}" class="${S.p.some(p => p !== myP0 && p.av === i) ? 'taken' : ''}" title="${esc(d.name)}"><img alt="${esc(d.name)}" src="${avImg(i)}"></button>`).join('');
    $('#bAddBot').style.display = host ? '' : 'none'; $('#bStart').style.display = host ? '' : 'none';
    $('#bInvFr').style.display = window.SOCIAL && SOCIAL.available && !(S && S.qp) && !AGE.minor ? '' : 'none';
    $('#lShare').textContent = window.SOCIAL && SOCIAL.signedIn ? 'Invite friends in one tap, or text anyone the room code.' : 'Text friends the room code. They enter it under Join a room.';
    $('#bAddBot').disabled = list.length >= 5; $('#bStart').disabled = list.length < 2;
  }

  // ---------------- menu & flows ----------------
  // Phones and tablets can hand a prefilled text to their Messages app; desktops copy the invite instead.
  function canText() { return (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); }
  function genCode() { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.random() * a.length | 0]; return s; }
  function saveName() { myName = ($('#iName').value || '').trim().slice(0, 14) || ('Player ' + rid(2).toUpperCase()); myName = cleanName(myName); if (myName === 'Player') myName = 'Player ' + rid(2).toUpperCase(); $('#iName').value = myName; ls.set('de-name', myName); ls.set('de-hue', myHue); syncProf(); }
  function syncProf() { if (window.SOCIAL && SOCIAL.signedIn) SOCIAL.profile({ name: myName, hue: myHue, av: myAv }); }
  function updateNetNote() {
    const ok = !!NET.room, n = $('#netNote');
    n.textContent = ok ? (window.__cloud ? '' : window.__standalone ? 'Online rooms ready. Host a game and send friends the invite link.' + (window.__inApp ? ' Tip: you\u2019re in ' + window.__inApp + '\u2019s built-in browser. For a steadier connection tap \u2022\u2022\u2022 and open this page in Safari or Chrome.' : '') : 'Online rooms ready. Friends join with your room code.') : NET.failed ? (window.__standalone ? 'Online play couldn\u2019t load. Check your connection and reload. ' : '') + 'Online play isn\u2019t available in this view. Open the invite in a browser, signed in to claude.ai with the email the game was shared to. Bots still work here.' : 'Connecting to the online lobby…';
    $('#bCreate').disabled = !ok; $('#bJoin').disabled = !ok; $('#bQuick').disabled = !ok;
  }
  function setupMenu() {
    {
      const C = window.DE_CONFIG || {}, nat = window.ADS && ADS.native;
      $('#bCopy').textContent = (nat || canText()) ? 'Text invite' : 'Copy invite';
      $('#bInfo').onclick = $('#bInfoG').onclick = showInfo;
    }
    $('#lAvPick').onclick = e => {
      const b = e.target.closest('button'); if (!b || !S) return; myAv = +b.dataset.av; ls.set('de-av', myAv); syncProf();
      const P = S.p.find(p => p.id === myPid); if (!P) return;
      if (mode === 'host') { P.av = DE.freeAvatar(S, myAv, P); commit(); } else { setPres({ av: myAv }); }
    };
    const fan = [D.findIndex(d => d.a === 'brk'), D.findIndex(d => d.t === 'p' && d.c === 'db'), D.findIndex(d => d.t === 'm' && d.v === 10), D.findIndex(d => d.t === 'w' && d.multi), D.findIndex(d => d.a === 'no')];
    $('#mFan').innerHTML = fan.map((id, i) => { const o = i - 2; return `<div class="fc" style="transform:translate(-50%,-50%) translateX(${o * 26}%) translateY(${Math.abs(o) * 7}%) rotate(${o * 11}deg);z-index:${5 - Math.abs(o)}"><img alt="" src="${ART.faceURL(id)}"></div>`; }).join('');
    document.body.appendChild($('#toasts'));
    // Title screen tabs (Play · Locker · Friends) and the Locker. The round avatar at the top left opens the Locker.
    LOCKER.init({
      me: () => ({ name: myName, hue: myHue, av: myAv }),
      nameInput: v => { syncMe(); },
      setName: () => { saveName(); applyLoadout(); },
      setAv: i => { myAv = i | 0; ls.set('de-av', myAv); syncProf(); },
      setHue: h => { myHue = h | 0; ls.set('de-hue', myHue); syncProf(); },
      taken: () => { const t = new Set(); if (S && S.ph === 'lobby' && mode !== 'menu') S.p.forEach(P => { if (P.id !== myPid) t.add(P.av | 0); }); return t; },
      inLobby: () => mode !== 'menu',
      close: () => setProf(false),
      changed: k => { if (k === 'quickchat' || k === 'all') fillQuick(); applyLoadout(); syncMe(); ls.set('de-loadout-at', String(Date.now())); backupSoon(); },
      avImg, hsl, HUES, tap: () => SND.play('tap'), sound: k => SND.play(k),
      // hear a pack before equipping it
      trySound(pack, k) { SND.ensure(); const was = SND.pack; SND.pack = pack; SND.play(k); SND.pack = was; }, toast: m => toast(m),
    });
    if (window.PROFILE) PROFILE.init({
      avImg, hsl, tap: () => SND.play('tap'), toast: m => toast(m), pick: o => pick(o),
      me: () => ({ name: myName, hue: myHue, av: myAv }),
      fc: () => myFc(), signedIn: () => !!(window.SOCIAL && SOCIAL.signedIn),
      friends: () => (window.SOCIAL && SOCIAL.state && SOCIAL.state.friends) || [],
      friendBadge: () => (window.SOCIAL && SOCIAL.state && (SOCIAL.state.inReq || []).length) || 0,
      openTab: t => { setTab(t); },
      info: () => showInfo(),
      rules: () => showRules(),
      redeemed: () => { SND.play('set'); backupSoon(0); },
      version: () => 'Deal Estate' + ((window.DE_CONFIG || {}).lab ? ' Lab' : '') + ' \u00b7 ' + ((document.querySelector('script[src*="app.js"]') || {}).src || '').replace(/.*v=/, ''),
      settings: () => ({ botLv, botN, snd: SND.on, chatPop: CHAT.pops, blocked: CHAT.blockedNames.size, ...PREF }),
      setSetting: (k, v) => {
        if (k === 'botLv') { botLv = v; ls.set('de-lv', v); redrawPractice(); }
        else if (k === 'botN') { botN = v; ls.set('de-bots', v); redrawPractice(); }
        else if (k === 'snd') { SND.on = !!v; ls.set('de-snd', v ? '1' : '0'); const b = $('#bSnd'); if (b) b.setAttribute('aria-checked', SND.on); SND.ensure(); }
        else if (k === 'chatPop') { CHAT.pops = !!v; ls.set('de-chatpop', v ? '1' : '0'); const b = $('#bChatOn'); if (b) b.setAttribute('aria-checked', CHAT.pops); }
        else if (k in PREF) { PREF[k] = !!v; ls.set({ confirmEnd: 'de-confirm-end', emoOthers: 'de-emo-others', invites: 'de-invites', rmotion: 'de-rmotion' }[k], v ? '1' : '0'); if (k === 'rmotion') applyMotion(); }
      },
      blocked: async () => {
        for (;;) {
          const names = [...CHAT.blockedNames];
          if (!names.length) { toast('No blocked players'); return; }
          const v = await pick({ title: 'Blocked players', sub: 'Their chat and emotes are hidden. Tap a name to unblock.', buttons: names.slice(-30).reverse().map(n => ({ label: n, right: 'Unblock', value: n })) });
          if (!v) return;
          CHAT.blockedNames.delete(v); saveBlocks(); toast(v + ' unblocked');
        }
      },
      closed: () => { },
    });
    setProf = (on, tab) => {
      if (!on) { if (!$('#locker').hidden || !$('#friends').hidden) { saveName(); LOCKER.close(); $('#friends').hidden = true; } if (mode === 'menu') setTab('play'); else render(); SCENE.setPaused && SCENE.setPaused(false); return; }
      setTab(tab === 'fr' ? 'friends' : 'locker');
    };
    $('#mtabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; SND.play('tap'); setTab(b.dataset.tab); };
    $('#paneFr').onclick = onFriendsClick;
    $('#paneFr').onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'frCode') { e.preventDefault(); onFriendsClick({ target: $('[data-fa=add]') }); } };
    $('#friends').addEventListener('click', e => { if (e.target.id === 'frDone') setProf(false); });
    $('#bUser').onclick = () => { SND.play('tap'); if (window.PROFILE) PROFILE.open(); else setTab('locker'); };
    $('#bLobbyLocker').onclick = () => { SND.play('tap'); setTab('locker'); };
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && mode !== 'menu' && (!$('#locker').hidden || !$('#friends').hidden)) setProf(false); });
    $('#iName').value = myName; syncMe(); setTab('play');
    // Practice card: opens the selector; its Play button starts right away with the last choices.
    redrawPractice = () => { $('#botSum').innerHTML = (botN + 1) + ' players \u00b7 ' + DE.LV[botLv] + ' <u>Change</u>'; if (!$('#prac').hidden) drawPrac(); };
    redrawPractice();
    $('#bBots').onclick = () => { SND.play('tap'); setPrac(true); };
    $('#pracX').onclick = () => { SND.play('tap'); setPrac(false); };
    const setBots = n => { botN = n; ls.set('de-bots', botN); redrawPractice(); SND.play('tap'); };
    $('#botCount').onclick = e => { const b = e.target.closest('button'); if (b) setBots(+b.dataset.n); };
    $('#botLv').onclick = e => { const b = e.target.closest('button'); if (!b) return; botLv = +b.dataset.lv; ls.set('de-lv', botLv); redrawPractice(); SND.play('tap'); };
    // an empty seat adds a bot; a seated bot leaves, unless it is the only one
    $('#pracSeats').onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.seat;
      if (i >= botN) { crew.splice(botN, 0, crew.splice(i, 1)[0]); setBots(botN + 1); }
      else if (botN > 1) { crew.push(crew.splice(i, 1)[0]); setBots(botN - 1); }
      else toast('You need at least one bot to play');
    };
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheetRes && !$('#prac').hidden) setPrac(false); });
    if (!myName) setTimeout(() => { if (mode === 'menu' && $('#locker').hidden) { setTab('locker'); $('#iName').focus(); } }, 400);
    const m = /^#r-([a-z0-9]{4,6})$/i.exec(location.hash || '');
    if (m) { $('#iCode').value = m[1].toUpperCase(); const j = $('#joinHint'); j.style.display = ''; j.textContent = 'You’re invited to room ' + m[1].toUpperCase() + '. Press Join to hop in.'; }
    // The app was closed in the middle of a game: offer to go back to it (the seat is kept for this player id).
    if (!m) { let lr = null; try { lr = JSON.parse(ls.get('de-last-room') || 'null'); } catch (e) { }
      if (lr && /^[A-Z0-9]{4,6}$/.test(lr.c) && Date.now() - lr.t < 3 * 3600e3) setTimeout(async () => {
        if (mode !== 'menu') return;
        const v = await pick({ title: 'Back to your game?', sub: 'You were in room ' + lr.c + ' when the game closed. Your seat is kept while the game is running.', buttons: [{ label: 'Rejoin room ' + lr.c, cls: 'pri', value: 1 }], closeLabel: 'Not now' });
        if (v && mode === 'menu') joinRoom(lr.c); else if (!v) ls.set('de-last-room', '');
      }, 900); }
    $('#bQuick').onclick = () => startQuickPlay();
    $('#bQpCancel').onclick = () => leave();
    // Searching alone for a while: offer a game with bots now instead of waiting for another player.
    $('#bQpBots').onclick = () => {
      if (!qp || qp.phase !== 'search' || mode !== 'qp') return;
      if (qp.h) qp.h.cancel(); qp = null;
      startPractice(Math.max(1, QPC.tableSize - 1), DE.botLevel({ bot: 1, lv: QPC.botLevel }));
    };
    $('#bCreate').onclick = async () => {
      if (!await agreeTerms()) return;
      saveName(); code = genCode(); mode = 'host';
      S = DE.newGame(code, myPid); DE.addPlayer(S, myPid, myName, myHue, 0, myAv); dressMe(S.p[0]); lastLogN = 0;
      await joinNet(code); setPres({ st: null }); try { location.hash = 'r-' + code.toLowerCase(); } catch (e) { }
      commit();
    };
    $('#bJoin').onclick = () => {
      const c = ($('#iCode').value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (c.length < 4) { toast('Enter the room code your friend sent', 'err'); $('#iCode').focus(); return; }
      joinRoom(c);
    };
    $('#iCode').onkeydown = e => { if (e.key === 'Enter') $('#bJoin').click(); };
    const playPractice = async bots => {
      if (!ls.get('de-coached') && !STATS.all().length) {
        ls.set('de-coached', '1');
        const v = await pick({ title: 'First game?', sub: 'Play a guided game against two Easy bots, with tips as you go.', buttons: [{ label: 'Play with tips', cls: 'pri', value: 'tips' }, { label: 'No thanks, just play', value: 'plain' }] });
        if (v === 'tips') { startPractice(2, 0); COACH.start(); COACH.check(); return; }
        if (!v) return;
      }
      startPractice(botN, botLv, bots);
    };
    $('#bBotsGo').onclick = () => playPractice();
    $('#pracGo').onclick = () => { const bots = crew.slice(0, botN); setPrac(false); playPractice(bots); };
    $('#coach').onclick = e => { const b = e.target.closest('[data-co]'); if (!b) return; $('#coach').hidden = true; if (b.dataset.co === 'off') COACH.stop(); else setTimeout(() => COACH.check(), 400); };
    $('#bAddBot').onclick = () => { if (mode !== 'host' || !S) return; const used = S.p.map(p => p.n); const nm = BOTS.find(n => !used.includes(n)) || 'Bot'; const hu = HUES.find(h => !S.p.some(p => p.hu === h)) || 0; if (DE.addPlayer(S, 'bot' + rid(5), nm, hu, 1, null, botLv)) dressBot(S.p[S.p.length - 1]); commit(); };
    $('#bInvFr').onclick = () => { SND.play('tap'); inviteSheet(); };
    $('#lPlayers').onclick = e => {
      const af = e.target.closest('[data-addf]'); if (af) { addFriendCode(af.dataset.addf, af); return; }
      const lb = e.target.closest('[data-lvp]');
      if (lb) { if (mode !== 'host' || !S || S.ph !== 'lobby') return; const P = S.p[+lb.dataset.lvp]; if (!P || !P.bot) return; P.lv = (DE.botLevel(P) + 1) % 3; botLv = P.lv; ls.set('de-lv', botLv); commit(); return; }
      const b = e.target.closest('[data-kick]'); if (!b || mode !== 'host') return; const P = S.p[+b.dataset.kick]; if (!P || P.id === myPid) return; if (!P.bot) kicked.add(P.id); S.p.splice(+b.dataset.kick, 1); commit(); };
    $('#bStart').onclick = () => { if (!isHost()) return; prevHand = new Set(); const e = DE.start(S); if (e) toast(e, 'err'); else commit(); };
    $('#bCopy').onclick = () => {
      // Text invite, like other apps' invite buttons: open Messages with a short note that carries the room code.
      // The iOS app shows the Messages sheet over the game, so the room stays live while the host sends it.
      const C = window.DE_CONFIG || {}, c = (code || '').toUpperCase();
      shareText('Join my Deal Estate game! Room code: ' + c + (C.appStoreUrl ? '\n' + C.appStoreUrl : ''), 'Invite copied: room ' + c, 'Room code: ' + c);
    };
    $('#bLeave').onclick = leave;
    $('#bQuitGame').onclick = async () => { const v = await pick({ title: 'Leave this game?', sub: mode === 'host' ? 'Another player will take over hosting.' : mode === 'local' ? 'This practice game will end.' : 'You can rejoin with the same room code from this tab.', buttons: [{ label: 'Leave', cls: 'pri', value: 1 }] }); if (v) leave(); };
    $('#bEnd').onclick = endTurn;
    $('#bRes').onclick = () => { winHidden = false; if (S) renderWin(); };
    $('#bMine').onclick = () => viewPlayer(seat());
    $('#chips').onclick = e => { const b = e.target.closest('.chip'); if (b) viewPlayer(+b.dataset.p); };
    $('#hand').onclick = e => { const b = e.target.closest('.hc'); if (b) onHandCard(+b.dataset.id); };
    $('#status').onclick = e => { const b = e.target.closest('[data-afk]'); if (b) { b.disabled = true; askAfk(b.dataset.afk); } };
    $('#bRules').onclick = showRules; $('#bLog').onclick = showHistory;
    const cam = $('#bCam'); cam.setAttribute('aria-checked', SCENE.auto !== false); cam.onclick = () => { const v = !SCENE.auto; SCENE.setAuto(v); cam.setAttribute('aria-checked', v); toast(v ? 'Camera follows the action' : 'Camera is yours: drag to orbit, scroll to zoom'); };
    const snd = $('#bSnd'); snd.setAttribute('aria-checked', SND.on); snd.onclick = () => { SND.on = !SND.on; ls.set('de-snd', SND.on ? '1' : '0'); snd.setAttribute('aria-checked', SND.on); SND.ensure(); SND.play('tap'); };
    $('#win').onclick = async e => {
      const id = e.target.id;
      if ((id === 'bAgain' || id === 'bQuit' || id === 'bQpAgain') && window.ADS) await ADS.breakpoint();
      if (id === 'bQpAgain') { await leave(); startQuickPlay(); return; }   // natural break: at most one full-screen ad
      if (id === 'bSame' && S && S.qp && S.ph === 'over') {
        if (onServer()) { gameSend({ t: 'again' }); e.target.disabled = true; return; }
        if (mode === 'host') { S.ph = 'lobby'; S.p = S.p.filter(P => (P.bot && !P.left) || P.id === myPid || NET.peers.some(x => x.presence.pid === P.id)); S.p.forEach(P => { P.h = []; P.b = []; P.s = []; P.afk = 0; }); S.deck = []; S.disc = []; S.pend = null; S.win = -1; S.roll = null; S.turn = 0; S.plays = 0; prevHand = new Set(); winHidden = false; qpFillAndStart(true); }
        return;
      }
      if (id === 'bAgain' && isHost() && S && S.ph === 'over') {
        if (mode === 'local') { prevHand = new Set(); DE.start(S); commit(); }
        else { S.ph = 'lobby'; S.p.forEach(P => { P.h = []; P.b = []; P.s = []; }); S.deck = []; S.disc = []; S.pend = null; S.win = -1; S.roll = null; S.turn = 0; S.plays = 0; prevHand = new Set(); commit(); }
      }
      if (id === 'bLook') { winHidden = true; renderWin(); }
      if (id === 'bQuit') leave();
    };
    setupChat();
    addEventListener('resize', () => { if (S && S.ph !== 'lobby' && mode !== 'menu') { const keep = prevHand; renderHand(); prevHand = keep; } });
  }
  // ---------------- account, friends & invites ----------------
  // Lives in the profile panel (avatar at the top left), Friends tab. Accounts are Sign in with Apple only.
  let setProf = () => { };
  let curTab = 'play', lastMode = 'menu', redrawPractice = () => { };
  // which title-screen tab is showing; from a lobby the Locker and Friends open full screen with a Done button
  function setTab(t) {
    curTab = t;
    const inMenu = mode === 'menu';
    const lk = t === 'locker', fr = t === 'friends';
    if (lk) { if ($('#locker').hidden) LOCKER.open(); } else LOCKER.close();
    $('#friends').hidden = !fr;
    if (fr) { const pg = $('#friends .lk-page'); let d = $('#frDone'); if (!inMenu && !d) { d = document.createElement('button'); d.id = 'frDone'; d.className = 'gold'; d.textContent = 'Done'; d.style.cssText = 'float:right;min-height:38px'; pg.prepend(d); } if (d) d.hidden = inMenu; renderFriends(); }
    document.querySelectorAll('#mtabs [data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
    document.body.classList.toggle('mtabs-on', inMenu);
    if (SCENE.setPaused) SCENE.setPaused(lk || fr);
    socialBadge();
  }
  // the top-left avatar, the Locker's dot and anything else that shows the player's look
  function syncMe() {
    if (!$('#bUserAv')) return;
    $('#bUserAv').src = avImg(myAv); $('#bUser').style.borderColor = hsl(myHue);
    if (window.LOCKER) { LOCKER.refresh(); }
    socialBadge();
  }
  // the room hears about loadout changes: the host writes them into the game, a guest sends them in presence
  function applyLoadout() {
    if (!S || mode === 'menu') { showRoom(); syncMe(); return; }
    const P = S.p.find(x => x.id === myPid);
    if (mode === 'local' || mode === 'host') {
      if (P && S.ph === 'lobby') { P.av = DE.freeAvatar(S, myAv, P); P.n = cleanName(myName); P.hu = myHue; }
      if (P) dressMe(P);
      if (mode === 'host' || S.ph === 'lobby') commit(); else render();
    } else if (mode === 'client') setPres({ name: myName, hue: myHue, av: myAv, lo: myLo() });
  }
  const myLo = () => LOADOUT.seat();
  function dressMe(P) { Object.assign(P, LOADOUT.seat()); if (isHost()) Object.assign(S, LOADOUT.room()); }
  // bots get a random look so practice games show off the cosmetics
  function dressBot(P) { Object.assign(P, LOADOUT.botSeat()); }
  const sentInv = new Set();      // friends invited to the current room
  const APPLE_LOGO = '<svg viewBox="0 0 17 20" aria-hidden="true"><path d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9C3.6 4.8 1.9 5.8 1 7.4c-1.9 3.3-.5 8.1 1.3 10.8.9 1.3 2 2.7 3.4 2.7 1.3-.1 1.9-.9 3.5-.9s2.1.9 3.5.8c1.4 0 2.4-1.3 3.2-2.6 1-1.5 1.4-2.9 1.4-3-.1 0-2.8-1-2.8-4.2zM11.6 3c.7-.9 1.2-2 1.1-3.2-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.1 1.1.1 2.3-.6 3-1.5z"/></svg>';
  const fmtCode = c => c ? c.slice(0, 3) + ' ' + c.slice(3) : '';
  const isNative = () => !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
  // Messages sheet in the app, the share sheet or Messages on phones, the clipboard elsewhere.
  async function shareText(body, copied, fallback) {
    const cap = window.Capacitor;
    const copy = () => { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(body).then(() => toast(copied)).catch(() => toast(fallback)); else toast(fallback); };
    const sms = () => { location.href = 'sms:' + (/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? '&' : '?') + 'body=' + encodeURIComponent(body); };
    if (isNative()) {
      let r = null;
      try { const TI = cap.registerPlugin ? cap.registerPlugin('TextInvite') : cap.Plugins && cap.Plugins.TextInvite; if (TI) r = await TI.send({ body }); } catch (e) { r = null; }
      if (r && r.status === 'sent') { toast('Sent'); return; }
      if (r && (r.status === 'cancelled' || r.status === 'failed')) return;
      if (!r) { sms(); return; } // older app build without the plugin: hand off to the Messages app
      if (navigator.share) { try { await navigator.share({ text: body }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      copy(); return;
    }
    if (canText()) { sms(); return; }
    copy();
  }
  // Join a room by code from anywhere: the join box, a friend's invite, or a friend's lobby.
  async function joinRoom(c, why) {
    c = String(c || '').toUpperCase();
    if (mode !== 'menu') {
      if (code === c && (mode === 'host' || mode === 'client')) { setProf(false); return; }
      const v = await pick({ title: 'Leave this ' + (S && S.ph !== 'lobby' ? 'game' : mode === 'qp' ? 'search' : 'room') + '?', sub: why || ('You’ll join room ' + c + '.'), buttons: [{ label: 'Leave and join', cls: 'pri', value: 1 }] });
      if (!v) return; await leave();
    }
    if (!NET.room) { toast('Online play isn’t ready yet. Check your connection.', 'err'); return; }
    if (!await agreeTerms()) return;
    setProf(false);
    saveName(); code = c; mode = 'client'; S = null; lastLogN = 0;
    await joinNet(code); try { location.hash = 'r-' + code.toLowerCase(); } catch (e) { }
    render();
  }
  // Watch a friend's game: a seat-less view with no hands shown. A server game is watched from the server;
  // a hosted game by joining its room, where the host doesn't seat anyone once the game is running.
  async function watchGame(room, gid, name) {
    if (mode !== 'menu') { const v = await pick({ title: 'Leave this ' + (S && S.ph !== 'lobby' ? 'game' : 'room') + '?', sub: 'You’ll watch ' + name + '’s game.', buttons: [{ label: 'Leave and watch', cls: 'pri', value: 1 }] }); if (!v) return; await leave(); }
    if (!NET.room) { toast('Online play isn’t ready yet. Check your connection.', 'err'); return; }
    setProf(false); saveName(); code = String(room).toUpperCase(); mode = 'client'; S = null; lastLogN = 0;
    if (gid && /^[a-z0-9]{20}$/.test(gid) && window.DE_SRV && DE_SRV.games) gameOpen(gid, '');
    await joinNet(code); ls.set('de-last-room', ''); toast('Watching ' + name + '’s game'); render();
  }
  const friendOf = aid => SOCIAL.state && SOCIAL.state.friends.find(f => f.aid === aid);
  // "Add friend" next to a signed-in player in a lobby or at the table
  function addFriendBtn(P) {
    if (!window.SOCIAL || !SOCIAL.signedIn || !SOCIAL.state || P.bot || P.id === myPid) return '';
    const pr = (NET.peers.find(x => x.presence && x.presence.pid === P.id) || {}).presence || {};
    const fc = typeof pr.fc === 'string' && /^[A-Z0-9]{6}$/.test(pr.fc) ? pr.fc : '';
    if (!fc || fc === SOCIAL.me.code) return '';
    const st = SOCIAL.state;
    if (st.friends.some(f => f.code === fc)) return '';
    if (st.outReq.some(r => r.code === fc)) addFriendCode.sent.add(fc);
    const asked = addFriendCode.sent.has(fc);
    return `<button class="addf" data-addf="${fc}" ${asked ? 'disabled' : ''} aria-label="Add ${esc(P.n)} as a friend">${asked ? 'Requested' : '+ Friend'}</button>`;
  }
  function addFriendCode(fc, btn) {
    if (!SOCIAL.signedIn) { setProf(true, 'fr'); return; }
    SOCIAL.add(fc); addFriendCode.sent.add(fc); SND.play('tap');
    if (btn) { btn.disabled = true; btn.textContent = 'Requested'; }
  }
  addFriendCode.sent = new Set();
  function stText(f) {
    if (!f.on) return 'Offline';
    return f.st === 'lobby' ? 'In a room lobby' : f.st === 'game' ? 'Playing a game' : f.st === 'qp' ? 'Looking for a Quick Play game' : 'Online';
  }
  const inMyLobby = () => (mode === 'host' || mode === 'client') && S && S.ph === 'lobby' && !S.qp && code;
  function friendRow(f) {
    const myRoom = inMyLobby();
    let act = '';
    if (f.on && f.st === 'game' && f.room && f.room !== code) act = `<button class="ghost" data-fa="watch" data-room="${esc(f.room)}" data-g="${esc(f.g || '')}" data-n="${esc(f.name)}">Watch</button>`;
    else if (f.on && f.st === 'lobby' && f.room && f.room !== code) act = `<button class="gold" data-fa="join" data-room="${esc(f.room)}" data-n="${esc(f.name)}">Join</button>`;
    else if (myRoom && f.on && f.room !== code) act = sentInv.has(f.aid + ':' + code) ? '<button class="ghost" disabled>Invited</button>' : `<button class="gold" data-fa="inv" data-aid="${esc(f.aid)}">Invite</button>`;
    else if (myRoom && !f.on) act = sentInv.has(f.aid + ':' + code) ? '<button class="ghost" disabled>Invited</button>' : `<button class="ghost" data-fa="inv" data-aid="${esc(f.aid)}">Invite</button>`;
    return `<li><span class="fr-av"><img alt="" src="${avImg(f.av)}" style="border-color:${hsl(f.hue)}"><i class="${f.on ? (f.st === 'game' || f.st === 'qp' ? 'busy' : 'on') : ''}"></i></span><span class="fr-nm"><b>${esc(f.name)}</b><small class="${f.on ? 'on' : ''}">${stText(f)}</small></span>${act}<button class="more" data-fa="more" data-aid="${esc(f.aid)}" aria-label="More for ${esc(f.name)}">&middot;&middot;&middot;</button></li>`;
  }
  function renderFriends() {
    const el = $('#paneFr'); if (!el || $('#friends').hidden) return;
    if (!window.SOCIAL || !SOCIAL.available) { el.innerHTML = '<div class="fr-hero"><h3>Play with friends</h3><p>Friends live in the Deal Estate app for iPhone. Sign in there with your Apple ID to add friends, see who’s online and invite them in one tap.</p></div>'; return; }
    if (AGE.minor) { el.innerHTML = '<p class="fr-empty">' + MINOR_MSG + '</p>'; return; }
    const keep = $('#frCode') ? $('#frCode').value : '';
    if (!SOCIAL.signedIn) {
      const btn = SOCIAL.busy ? '<button class="apple" disabled>Signing in…</button>'
        : SOCIAL.canApple() ? `<button class="apple" data-fa="apple">${APPLE_LOGO}<span>Sign in with Apple</span></button>`
          : SOCIAL.devAuth ? '<button class="apple" data-fa="dev">Sign in (test account)</button>'
            : '<p class="fr-empty">Friends live in the Deal Estate app for iPhone. Sign in there with your Apple ID.</p>';
      el.innerHTML = `<div class="fr-hero"><div class="fr-avs"><img alt="" src="${avImg(1)}"><img alt="" src="${avImg(myAv)}"><img alt="" src="${avImg(3)}"></div><h3>Play with friends</h3><p>Add friends with a code, see who’s online and invite them to your table in one tap.</p></div>${btn}<p class="fr-fine">Deal Estate only gets a private ID from Apple. We never see your email or real name. Friends see your player name, avatar and when you’re online.</p>`;
      return;
    }
    const st = SOCIAL.state || { me: SOCIAL.me, friends: [], inReq: [], outReq: [] };
    const fr = st.friends.slice().sort((a, b) => (b.on - a.on) || a.name.localeCompare(b.name));
    const online = fr.filter(f => f.on).length;
    let h = `<div class="fr-card"><div class="fr-code"><div><small>Your friend code</small><b>${fmtCode(st.me.code)}</b></div><button class="ghost" data-fa="share">Share</button></div>
      <div class="fr-add"><input id="frCode" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Friend’s code" aria-label="Friend’s code" value="${esc(keep)}"><button class="gold" data-fa="add">Add</button></div></div>`;
    if (st.inReq.length) h += `<p class="fr-h">Friend requests</p><ul class="fr-list">${st.inReq.map(r => `<li class="req"><span class="fr-av"><img alt="" src="${avImg(r.av)}" style="border-color:${hsl(r.hue)}"></span><span class="fr-nm"><b>${esc(r.name)}</b><small>Wants to be friends</small></span><button class="gold" data-fa="accept" data-aid="${esc(r.aid)}">Accept</button><button class="x" data-fa="decline" data-aid="${esc(r.aid)}" data-n="${esc(r.name)}" aria-label="Decline ${esc(r.name)}">&times;</button></li>`).join('')}</ul>`;
    h += `<p class="fr-h">Friends${fr.length ? `<span>${online} online</span>` : ''}</p>`;
    h += fr.length ? `<ul class="fr-list">${fr.map(friendRow).join('')}</ul>` : '<p class="fr-empty">No friends yet. Share your code, or tap + Friend next to a player in a room.</p>';
    if (st.outReq.length) h += `<p class="fr-h">Requests you sent</p><ul class="fr-list">${st.outReq.map(r => `<li><span class="fr-av"><img alt="" src="${avImg(r.av)}" style="border-color:${hsl(r.hue)}"></span><span class="fr-nm"><b>${esc(r.name)}</b><small>Waiting for them to accept</small></span><button class="ghost" data-fa="cancel" data-aid="${esc(r.aid)}">Cancel</button></li>`).join('')}</ul>`;
    const bl = st.blocked || [];
    if (bl.length) h += `<p class="fr-h">Blocked</p><ul class="fr-list">${bl.map(r => `<li><span class="fr-av"><img alt="" src="${avImg(r.av)}" style="border-color:${hsl(r.hue)}"></span><span class="fr-nm"><b>${esc(r.name)}</b><small>Can’t send you requests or invites</small></span><button class="ghost" data-fa="unblock" data-aid="${esc(r.aid)}" data-n="${esc(r.name)}">Unblock</button></li>`).join('')}</ul>`;
    h += `<div class="fr-foot"><span>Signed in with Apple</span><button data-fa="out">Sign out</button><button class="del" data-fa="del">Delete account</button></div>`;
    if (SOCIAL.conn !== 'on') h += '<p class="fr-conn">Reconnecting…</p>';
    const foc = document.activeElement && document.activeElement.id === 'frCode';
    el.innerHTML = h;
    if (foc) { const i = $('#frCode'); i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) { } }
  }
  async function onFriendsClick(e) {
    const b = e.target && e.target.closest && e.target.closest('[data-fa]'); if (!b || b.disabled) return;
    if (AGE.minor) return;
    const a = b.dataset.fa, aid = b.dataset.aid; SND.play('tap');
    if (a === 'apple') { saveName(); SOCIAL.signInApple({ name: myName, hue: myHue, av: myAv }); }
    else if (a === 'dev') { saveName(); SOCIAL.signInDev(myName + '-' + myPid, { name: myName, hue: myHue, av: myAv }); }
    else if (a === 'add') { const i = $('#frCode'); const c = (i.value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) { toast('Friend codes have 6 letters and numbers', 'err'); i.focus(); return; } SOCIAL.add(c); i.value = ''; }
    else if (a === 'share') { const c = SOCIAL.me.code; shareText('Add me as a friend in Deal Estate! My friend code is ' + c + ((window.DE_CONFIG || {}).appStoreUrl ? '\n' + DE_CONFIG.appStoreUrl : ''), 'Friend code copied', 'Your friend code: ' + c); }
    else if (a === 'accept') SOCIAL.accept(aid);
    else if (a === 'decline') {
      const v = await pick({ title: b.dataset.n || 'Friend request', sub: 'Blocking stops their requests and invites. They aren’t told.', buttons: [{ label: 'Decline', cls: 'pri', value: 'd' }, { label: 'Decline and block', value: 'b' }] });
      if (v === 'd') SOCIAL.decline(aid);
      else if (v === 'b') { SOCIAL.block({ aid }); toast((b.dataset.n || 'Player') + ' blocked'); }
    }
    else if (a === 'unblock') { const r = ((SOCIAL.state && SOCIAL.state.blocked) || []).find(x => x.aid === aid); if (r && r.code) { CHAT.blockedCodes.delete(r.code); saveBlocks(); } SOCIAL.unblock({ aid }); toast((b.dataset.n || 'Player') + ' unblocked'); }
    else if (a === 'cancel') SOCIAL.cancel(aid);
    else if (a === 'join') joinRoom(b.dataset.room, 'You’ll join ' + b.dataset.n + '’s room.');
    else if (a === 'watch') watchGame(b.dataset.room, b.dataset.g, b.dataset.n);
    else if (a === 'inv') { if (inMyLobby()) { SOCIAL.invite(aid, code); sentInv.add(aid + ':' + code); renderFriends(); } }
    else if (a === 'more') {
      const f = friendOf(aid); if (!f) return;
      const v = await pick({ title: f.name, sub: stText(f), buttons: [{ label: 'Remove friend', cls: 'pri', value: 'rm' }, { label: 'Block', value: 'bl' }] });
      if (v === 'rm') { SOCIAL.remove(aid); toast(f.name + ' was removed from your friends'); }
      if (v === 'bl') { SOCIAL.block({ aid }); toast(f.name + ' blocked. They can’t send you requests or invites'); }
    }
    else if (a === 'out') SOCIAL.signOut();
    else if (a === 'del') {
      const v = await pick({ title: 'Delete your account?', sub: 'This permanently deletes your friend code, friends list and requests from our server. Your player name and avatar stay on this device, and you can still play. To also unlink Sign in with Apple, open iPhone Settings, tap your name, then Sign-In & Security, then Sign in with Apple.', buttons: [{ label: 'Delete account', cls: 'pri', value: 1 }] });
      if (v) SOCIAL.deleteAccount();
    }
  }
  // Lobby: "Invite friends" lists friends, online first, each with one tap to invite.
  function inviteSheet() {
    if (!SOCIAL.signedIn) { setProf(true, 'fr'); return; }
    const draw = () => {
      const fr = ((SOCIAL.state && SOCIAL.state.friends) || []).slice().sort((a, b) => (b.on - a.on) || a.name.localeCompare(b.name));
      return '<div class="sheet-fr">' + (fr.length ? '<ul class="fr-list">' + fr.map(f => `<li><span class="fr-av"><img alt="" src="${avImg(f.av)}" style="border-color:${hsl(f.hue)}"><i class="${f.on ? (f.st === 'game' || f.st === 'qp' ? 'busy' : 'on') : ''}"></i></span><span class="fr-nm"><b>${esc(f.name)}</b><small class="${f.on ? 'on' : ''}">${f.room === code ? 'In this room' : stText(f)}</small></span>${f.room === code ? '' : sentInv.has(f.aid + ':' + code) ? '<button class="ghost" disabled>Invited</button>' : `<button class="${f.on ? 'gold' : 'ghost'}" data-inv="${esc(f.aid)}">Invite</button>`}</li>`).join('') + '</ul>' : '<p class="fr-empty">No friends yet. Open your profile’s Friends tab to add some with a friend code.</p>') + '</div>';
    };
    pick({ title: 'Invite friends', sub: 'Room ' + code + '. Friends who are online get it right away.', html: draw(), closeLabel: 'Done', kind: 'friends', onClick: b => {
      if (b.dataset.inv && inMyLobby()) { SOCIAL.invite(b.dataset.inv, code); sentInv.add(b.dataset.inv + ':' + code); b.disabled = true; b.className = 'ghost'; b.textContent = 'Invited'; }
    } });
  }
  // A friend's invite: a card drops in at the top of the screen, wherever you are.
  const invShown = new Map();
  function showInvite(m) {
    const f = m.from || {}; if (!f.aid || !/^[A-Z0-9]{4,6}$/.test(m.room || '')) return;
    if (code === m.room && mode !== 'menu') { SOCIAL.seen(f.aid); return; }
    const old = invShown.get(f.aid); if (old) old.remove();
    const el = document.createElement('div'); el.className = 'inv'; el.setAttribute('role', 'alert');
    el.innerHTML = `<img alt="" src="${avImg(f.av)}" style="border-color:${hsl(f.hue)}"><div><b>${esc(cleanName(f.name))} invited you</b><small>Room ${esc(m.room)}</small></div><button class="gold" data-j>Join</button><button class="x" data-x aria-label="Dismiss">&times;</button>`;
    const close = () => { invShown.delete(f.aid); el.classList.add('out'); setTimeout(() => el.remove(), 260); };
    el.onclick = e => {
      if (e.target.closest('[data-j]')) { SND.play('tap'); SOCIAL.seen(f.aid); close(); joinRoom(m.room, 'You’ll join ' + cleanName(f.name) + '’s room.'); }
      else if (e.target.closest('[data-x]')) { SOCIAL.seen(f.aid); close(); }
    };
    $('#invites').appendChild(el); invShown.set(f.aid, el);
    setTimeout(() => { if (invShown.get(f.aid) === el) close(); }, 60000);
    SND.play('chat');
  }
  function socialBadge() {
    if (!$('#userBadge')) return;
    const n = window.SOCIAL && SOCIAL.available ? SOCIAL.pendingCount() : 0;
    const t = n > 9 ? '9+' : String(n);
    const nw = window.LOADOUT && LOADOUT.anyNew();
    $('#userBadge').hidden = !n && !nw; $('#userBadge').textContent = n ? t : ''; $('#userBadge').classList.toggle('dot', !n);
    $('#frBadge').hidden = !n; $('#frBadge').textContent = t;
    if ($('#lkDot')) $('#lkDot').hidden = !nw;
    $('#bUser').setAttribute('aria-label', 'Profile' + (nw ? ', new items' : '') + (n ? ', ' + n + ' friend request' + (n > 1 ? 's' : '') : ''));
  }
  // Back up stats and the Locker to the account (signed in only), and bring them back on a new phone or after a
  // reinstall. Stats from both sides are merged; for the Locker the newer copy wins.
  let backupT = null;
  async function backupSync() {
    if (!window.SOCIAL || !SOCIAL.signedIn || !SOCIAL.load) return;
    const st = await SOCIAL.load('stats'); if (st && st.v && window.STATS && STATS.merge) { const n = STATS.merge(st.v); if (n) toast(n + ' game' + (n === 1 ? '' : 's') + ' from your account added to your stats'); }
    // redeemed promo codes travel with the Locker backup; both sides' codes are kept, whichever copy is newer
    const lo = await SOCIAL.load('locker'); if (lo && lo.v && window.CODES) { try { CODES.merge(JSON.parse(lo.v).codes); } catch (e) { } }
    const mine = +(ls.get('de-loadout-at') || 0);
    if (lo && lo.v && lo.at > mine && window.LOADOUT && LOADOUT.restore(lo.v)) { ls.set('de-loadout-at', String(lo.at)); applyLoadout(); syncMe(); }
    backupSoon(0);
  }
  const lockerBackup = () => { const o = JSON.parse(LOADOUT.dump()); if (window.CODES) o.codes = CODES.dump(); return JSON.stringify(o); };
  function backupSoon(ms) {
    clearTimeout(backupT);
    backupT = setTimeout(() => { if (!window.SOCIAL || !SOCIAL.signedIn) return; if (window.STATS && STATS.dump) SOCIAL.save('stats', STATS.dump()); if (window.LOADOUT && LOADOUT.dump) SOCIAL.save('locker', lockerBackup()); }, ms == null ? 5000 : ms);
  }
  if (window.STATS && STATS.on) STATS.on(() => backupSoon());
  function setupSocial() {
    if (!window.SOCIAL || !SOCIAL.available) return;
    SOCIAL.on('change', () => {
      // players blocked from the Friends tab (or another device) are kept out of Quick Play and chat here too
      const bl = SOCIAL.state && SOCIAL.state.blocked;
      if (bl) { let ch = false; bl.forEach(r => { if (r.code && !CHAT.blockedCodes.has(r.code)) { CHAT.blockedCodes.add(r.code); ch = true; } }); if (ch) saveBlocks(); }
      socialBadge(); renderFriends();
      if (sheetKind === 'friends' && sheetRes) inviteSheet();
      if (NET.nr) { const fc = myFc(); if (fc !== NET.fcSent) { NET.fcSent = fc; setPres({ fc }); } }
      if (S && mode !== 'menu' && (!S || S.ph === 'lobby')) renderLobby();
    });
    SOCIAL.on('adopt', me => {
      // signing back in on a new device brings your player back
      myName = cleanName(me.name); myHue = me.hue | 0; myAv = me.av | 0;
      ls.set('de-name', myName); ls.set('de-hue', myHue); ls.set('de-av', myAv);
      $('#iName').value = myName; syncMe();
    });
    SOCIAL.on('auth', a => { if (a.first) toast('Signed in. Share your friend code to add friends'); backupSync(); });
    SOCIAL.on('invite', m => { if (!AGE.minor && PREF.invites) showInvite(m); });
    SOCIAL.on('note', m => { toast(m.msg); if (m.kind === 'req') SND.play('chat'); });
    SOCIAL.on('err', msg => toast(msg, 'err'));
    if (!AGE.minor) SOCIAL.start({ name: myName, hue: myHue, av: myAv });
    socialBadge();
  }

  // ---------------- practice selector ----------------
  // Four bots wait in `crew`; the first botN are seated, and those are the ones you play against.
  const PRAC_SEATS = [[29, 15], [71, 15], [11, 56], [89, 56]];
  let crew = [], seated = new Set();
  function newCrew() {
    const names = DE.shuffle(BOTS.slice()), hues = DE.shuffle(HUES.slice(0, 8).filter(h => h !== myHue));
    return DE.shuffle(AV.LIST.map((_, i) => i).filter(i => i !== myAv)).slice(0, 4).map((av, i) => ({ n: names[i], hu: hues[i], av }));
  }
  function setPrac(on) {
    const el = $('#prac'); if (el.hidden === !on) return;
    if (on) { crew = newCrew(); seated = new Set(); }
    el.hidden = !on; document.body.classList.toggle('prac-on', on);
    if (on) { drawPrac(); el.scrollTop = 0; $('#pracGo').focus({ preventScroll: true }); } else if (mode === 'menu') $('#bBots').focus({ preventScroll: true });
  }
  function drawPrac() {
    $('#prac').dataset.lv = botLv;
    $('#pracN').textContent = botN + 1;
    $('#pracHint').textContent = LV_HINT[botLv];
    const at = ([x, y]) => `style="left:${x}%;top:${y}%"`;
    $('#pracSeats').innerHTML = crew.map((b, i) => i < botN
      ? `<button type="button" class="pr-seat${seated.has(b.av) ? '' : ' in'}" data-seat="${i}" ${at(PRAC_SEATS[i])} aria-label="${esc(b.n)}, tap to remove"><i><img alt="" src="${avImg(b.av)}"></i><span>${esc(b.n)}</span></button>`
      : `<button type="button" class="pr-seat open" data-seat="${i}" ${at(PRAC_SEATS[i])} aria-label="Add a bot"><i>+</i></button>`).join('')
      + `<div class="pr-seat me" ${at([50, 86])}><i><img alt="" src="${avImg(myAv)}"></i><span>You</span></div>`;
    seated = new Set(crew.slice(0, botN).map(b => b.av));
    $('#botCount').innerHTML = [2, 3, 4, 5].map(n => `<button type="button" data-n="${n - 1}" aria-pressed="${n - 1 === botN}" aria-label="${n} players">${n}</button>`).join('');
    $('#botLv').innerHTML = DE.LV.map((n, i) => `<button type="button" data-lv="${i}" aria-pressed="${i === botLv}"><em aria-hidden="true">${[0, 1, 2].map(k => `<i${k <= i ? ' class="on"' : ''}></i>`).join('')}</em>${n}</button>`).join('');
  }
  // Offline game against bots (the practice selector, or "Play with bots now" from a Quick Play search).
  function startPractice(n, lv, bots) {
    saveName(); mode = 'local'; code = 'PRACTICE';
    S = DE.newGame(code, myPid); DE.addPlayer(S, myPid, myName, myHue, 0, myAv); dressMe(S.p[0]);
    (bots || newCrew()).slice(0, n).forEach((b, i) => { if (DE.addPlayer(S, 'bot' + i, b.n, b.hu, 1, b.av, lv)) dressBot(S.p[S.p.length - 1]); });
    lastLogN = 0; prevHand = new Set(); DE.start(S); commit();
  }

  // ---------------- quick play ----------------
  function startQuickPlay(note) {
    if (!NET.room) { toast('Online play isn\u2019t ready yet. Check your connection.', 'err'); return; }
    saveName(); mode = 'qp'; S = null; code = null;
    qp = { phase: 'search', players: [], endsAt: 0, t0: Date.now(), note: note || '' };
    const q = qp;
    q.h = MATCH.search(NET.room, { pid: myPid, name: myName, hue: myHue, av: myAv, fc: myFc() || '', bn: [...CHAT.blockedNames], bc: [...CHAT.blockedCodes] }, {
      onUpdate(u) { if (qp !== q) return; const fresh = u.phase === 'count' && q.phase === 'count' && u.endsAt > q.endsAt + 1500; q.phase = u.phase; q.players = u.players; q.endsAt = u.endsAt || 0; if (u.phase === 'count') q.note = ''; if (fresh) SND.play('turn'); else if (u.phase === 'count') SND.play('tap'); render(); },
      onMatch(m) { if (qp !== q) return; q.h = null; qpJoin(q, m); },
      onError(e) { if (qp !== q) return; q.note = e + '. Retrying\u2026'; render(); setTimeout(() => { if (qp === q && mode === 'qp') startQuickPlay(); }, 3000); },
    });
    render();
  }
  async function qpJoin(q, m) {
    q.phase = 'join'; q.joinAt = Date.now(); q.host = m.host; code = m.code; lastLogN = 0; prevHand = new Set();
    if (m.game && window.DE_SRV && DE_SRV.games) {
      // the server runs this game; the room is still joined for chat, emotes and the Locker looks
      mode = 'client'; S = null; gameOpen(m.game.gid, m.game.tok); await joinNet(code); render();
    } else if (m.host) {
      mode = 'host'; S = DE.newGame(code, myPid); S.qp = { ids: m.ids.slice(0, 5) }; DE.addPlayer(S, myPid, myName, myHue, 0, myAv); dressMe(S.p[0]);
      await joinNet(code); setPres({ st: null }); commit();
    } else { mode = 'client'; S = null; await joinNet(code); render(); }
    SND.play('go');
  }
  async function qpRequeue(msg) {
    gameClose();
    const old = qp; if (old && old.h) old.h.cancel(); qp = null;
    if (mode === 'host' || mode === 'client') await leaveNet();
    startQuickPlay(msg);
  }
  // Host of a matched room: once everyone arrives (or after a short grace), fill the empty seats with bots and deal.
  function qpFillAndStart(again) {
    const humans = S.p.filter(P => !P.bot);
    if (humans.length < 2 && !again) return qpRequeue('The other player didn\u2019t make it. Searching again\u2026');
    const names = DE.shuffle(BOTS.filter(n => !S.p.some(P => P.n === n)));
    while (S.p.length < Math.max(QPC.tableSize, humans.length)) {
      const hu = HUES.find(h => !S.p.some(P => P.hu === h)); const id = 'bot' + rid(5);
      if (!DE.addPlayer(S, id, names.shift() || 'Bot', hu == null ? 0 : hu, 1)) break;
      S.p[S.p.length - 1].lv = DE.botLevel({ bot: 1, lv: QPC.botLevel }); dressBot(S.p[S.p.length - 1]);
    }
    prevHand = new Set(); const e = DE.start(S); if (e) { toast(e, 'err'); return; }
    qp = null; commit();
  }
  setInterval(() => {
    if (!qp) return;
    if (qp.phase === 'count' && mode === 'qp') renderQp();
    if (qp.phase !== 'join') return;
    const wait = Date.now() - qp.joinAt;
    if (mode === 'host' && S && S.qp && S.ph === 'lobby') {
      const all = S.qp.ids.every(id => S.p.some(P => P.id === id));
      if ((all && wait > 800) || wait > 8000) qpFillAndStart();
    } else if (mode === 'client') {
      if (S && S.ph !== 'lobby') { qp = null; return; }
      if (!S && wait > 10000) qpRequeue('Couldn\u2019t reach that game. Searching again\u2026');
    }
  }, 250);
  function renderQp() {
    const q = qp || { phase: 'join', players: [] };
    const ring = $('#qpRing'), arc = $('#qpArc'), C = 364.4;
    let players = q.players || [], msg, note = q.note || '', num = '';
    if (q.phase === 'count') {
      const left = Math.max(0, q.endsAt - Date.now()), sec = Math.ceil(left / 1000);
      num = String(sec); msg = (players.length > 1 ? (players.length - 1) + ' player' + (players.length > 2 ? 's' : '') + ' found' : 'Player found') + '.\nStarting in ' + sec + '\u2026';   // two fixed lines, so the layout doesn't jump as the digits change
      ring.classList.remove('search'); qpArcLoop();
      if (!note) note = players.length < QPC.tableSize ? 'Bots fill the empty seats. Anyone else who joins now resets the timer.' : 'Table full!';
    } else if (q.phase === 'join' || (S && S.qp)) {
      msg = 'Starting game\u2026'; ring.classList.add('search'); arc.style.strokeDashoffset = '0';
      if (S) players = S.p.map(P => ({ pid: P.id, name: P.n, hue: P.hu, av: P.av, bot: P.bot }));
    } else {
      const s = Math.floor((Date.now() - q.t0) / 1000);
      msg = 'Searching for players\u2026'; ring.classList.add('search'); arc.style.strokeDashoffset = '0';
      if (!note) note = 'The game starts as soon as another player is found' + (s >= 10 ? ' \u00b7 ' + (s >= 60 ? Math.floor(s / 60) + 'm ' : '') + (s % 60) + 's' : '') + '.';
    }
    $('#qpNum').textContent = num; $('#qpMsg').textContent = msg; $('#qpNote').textContent = note;
    const rows = players.map(p => `<li><img class="avi" alt="" src="${avImg(p.av)}" style="border-color:${hsl(p.hue)}"><span>${esc(cleanName(p.name))}</span>${p.pid === myPid ? '<span class="tagx">you</span>' : ''}${p.bot ? '<span class="tagx">bot</span>' : ''}</li>`);
    // once "Play with bots now" shows, drop the empty seat rows so Cancel stays on screen on small iPhones
    const offerBots = q.phase === 'search' && mode === 'qp' && Date.now() - (q.t0 || Date.now()) >= QPC.botsAfterSec * 1000;
    const empty = offerBots ? 0 : Math.max(0, QPC.tableSize - players.length);
    for (let i = 0; i < empty; i++) rows.push(`<li class="empty"><i class="avi" style="display:block"></i><span>${q.phase === 'count' || q.phase === 'join' ? 'Bot (if no one joins)' : 'Searching\u2026'}</span></li>`);
    // only touch the list when it changed: rebuilding the avatars every tick made them (and the ring) flicker on iPhone
    const list = $('#qpPlayers'), html = rows.join(''); if (list.dataset.h !== html) { list.innerHTML = html; list.dataset.h = html; }
    $('#bQpCancel').style.display = q.phase === 'join' ? 'none' : '';
    $('#bQpBots').hidden = !offerBots;
  }
  // The countdown ring drains smoothly every frame while the countdown screen is up (no CSS transition chasing ticks).
  let qpArcRaf = 0;
  function qpArcLoop() {
    if (qpArcRaf) return;
    const C = 364.4, arc = $('#qpArc');
    const step = () => {
      if (!qp || qp.phase !== 'count' || $('#qp').style.display === 'none') { qpArcRaf = 0; return; }
      const left = Math.max(0, qp.endsAt - Date.now());
      arc.style.strokeDashoffset = (C * (1 - Math.min(1, left / (QPC.countdownSec * 1000)))).toFixed(1);
      qpArcRaf = requestAnimationFrame(step);
    };
    step();
  }
  // the searching timer ticks once a second
  setInterval(() => { if (qp && qp.phase === 'search' && mode === 'qp') renderQp(); }, 1000);

  async function leave() {
    COACH.stop();
    closeSheet(null); setMenu(false); setChat(false); chatReset(); $('#win').classList.remove('on');
    if (qp && qp.h) qp.h.cancel(); qp = null;
    if (window.STATS && S && (S.ph === 'play' || S.ph === 'roll') && seat() >= 0) STATS.quit(S);
    // Leaving a running Quick Play game: a bot takes the seat. Tell the room first, then go.
    if (S && S.qp && (S.ph === 'play' || S.ph === 'roll') && (mode === 'host' || mode === 'client') && seat() >= 0) {
      if (onServer()) gameSend({ t: 'quit' });
      else if (mode === 'host') { if (botTakeover(myPid)) commit(); } else setPres({ quit: code });
      await new Promise(r => setTimeout(r, 600));
    }
    gameClose();
    if (mode === 'host' || mode === 'client') await leaveNet();
    mode = 'menu'; S = null; code = null; ls.set('de-last-room', '');
    try { history.replaceState(null, '', location.pathname); } catch (e) { try { location.hash = ''; } catch (e2) { } }
    $('#joinHint').style.display = 'none';
    render();
  }
  function showRules() {
    setTimeout(() => { const g = $('#bGuided'); if (g) g.onclick = async () => { closeSheet(null); if (mode !== 'menu') { const v = await pick({ title: 'Leave this game?', sub: 'You’ll start a guided practice game.', buttons: [{ label: 'Leave and start', cls: 'pri', value: 1 }] }); if (!v) return; await leave(); } startPractice(2, 0); COACH.start(); COACH.check(); }; }, 0);
    pick({
      title: 'How to play', closeLabel: 'Got it', html: `<div class="rules">
      <p><button class="pri" id="bGuided" type="button">Play a guided game with tips</button></p>
      <p><b>Goal:</b> be the first to own <b>three complete property sets</b> of different colors.</p>
      <h3>Your turn</h3><ul><li>Draw 2 cards (5 if your hand is empty).</li><li>Play up to <b>3 cards</b>: bank money, lay down properties, or play actions.</li><li>End your turn with no more than 7 cards; discard the extra.</li><li>Moving a wild card between your colors is free.</li></ul>
      <h3>Money and paying</h3><ul><li>Money and action cards can be banked for their value. Properties can’t.</li><li>When you owe, pay from your bank and table properties, never from your hand. No change is given.</li><li>If you can’t cover it, you pay everything you have. The Rainbow Wild has no cash value.</li></ul>
      <h3>Sets and rent</h3><ul><li>Each color needs a set size shown on its card (2 to 4). Rent grows with each card you own.</li><li>A two-color Rent card charges <b>every</b> player. The any-color Rent charges one player.</li><li>Double Rent doubles a Rent card you play and counts as a play. You can stack two.</li><li>House adds $3M, Hotel adds $4M, on complete sets (not Transit or Utilities).</li></ul>
      <h3>Actions</h3><ul><li><b>Swipe:</b> take one property not in a complete set.</li><li><b>Swap:</b> trade one of your loose properties for one of theirs.</li><li><b>Hostile Takeover:</b> take a complete set, buildings included.</li><li><b>Collect Debt:</b> one player pays $5M. <b>Party Time!:</b> everyone pays $2M.</li><li><b>Payday:</b> draw 2 more cards.</li><li><b>Nope!:</b> cancel an action against you. Nopes can be Noped back.</li></ul>
      <h3>Test cards</h3><ul><li><b>Pickpocket:</b> take one random card from a player’s hand.</li><li><b>Hand Swap:</b> trade your whole hand for another player’s.</li><li><b>Skip:</b> the next player loses their next turn. With 2 players, you go again.</li><li><b>Reverse:</b> turn order flips direction (3+ players).</li><li>All four can be Noped except Reverse.</li></ul>
      <h3>Online</h3><p><b>Quick Play</b> matches you with other players. Once someone is found, a short countdown starts (it restarts if another player joins), then bots fill any empty seats. Or create a room and send the code to friends.</p><p>The game keeps going if someone drops: after a short time away, a bot plays their moves until they return. If a player leaves, a bot takes their seat.</p>
      <h3>Bots</h3><p>Pick Easy, Medium or Hard before you play. In an online lobby the host can tap a bot’s level to change it. Easy plays every card as it comes. Medium plans each play and pays without giving up its best sets. Hard plans its whole turn, holds loose properties back so they can’t be swiped, keeps cash in the bank as a shield, counts the Nope! cards already played and goes after whoever is closest to winning.</p></div>`
    });
  }

  window.__deDebug = () => ({ S, mode, seat: seat(), code, sheetKind, render });
  // ---------------- boot ----------------
  (async () => {
    $('#loadmsg').textContent = 'Loading fonts';
    try { await Promise.race([Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.load('700 16px "Nunito"'), document.fonts.load('800 16px "Nunito"')]), new Promise(r => setTimeout(r, 3500))]); } catch (e) { }
    ART.reset(); CARDBACKS.reprint(); FINISH.reprint();
    $('#loadmsg').textContent = 'Building the city';
    try { SCENE.init($('#stage')); }
    catch (e) {
      console.warn('3D unavailable', e);
      window.SCENE = { layout() { }, focus() { }, setFocus() { }, setAuto() { }, burst() { }, coins() { }, react() { }, rollDie() { }, clearDice() { }, setMenu() { }, celebrate() { }, auto: false };
      document.body.style.background = 'radial-gradient(circle at 50% 40%,#1f7a52,#0b2230)';
    }
    $('#loading').remove();
    applyMotion(); if (window.STATS) STATS.boot(id => !!(S && S.gid === id));
    setupMenu(); render(); updateNetNote(); initRoom(); setupSocial(); ageApply(false); ageCheck();
  })();
})();
