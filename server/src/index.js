/* Deal Estate online backend (Cloudflare Workers + Durable Objects).

   /room/<id>   WebSocket. One Room object per game room. It relays each player's presence to the others.
                The id is a hash the app derives from the room code, and presence arrives already encrypted
                with a key made from the code, so the server never sees room codes, names or moves.
   /match       WebSocket. One Matchmaker object holds the Quick Play queue and runs the countdowns.
   /social      WebSocket. One Social object holds accounts (Sign in with Apple), friends and invites.
   /admin       The owner's page for unlocking every item on chosen accounts (admin.js). Off without ADMIN_KEY.
   /health      JSON status, used by the deploy smoke test. */
import { DurableObject } from 'cloudflare:workers';
import DEmod from '../../engine.js';
import { admin } from './admin.js';
// The rules engine is the same file the app runs. It sets module.exports when bundled, or globalThis.DE.
const DE = DEmod && DEmod.apply ? DEmod : globalThis.DE;

const VERSION = '2';
const json = (o, status = 200, extra) => new Response(JSON.stringify(o), { status, headers: Object.assign({ 'content-type': 'application/json', 'cache-control': 'no-store' }, extra || {}) });
const TE = new TextEncoder();
const b64url = u => { let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64url = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const sha256 = async s => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', TE.encode(s))));
const randId = (n, a = 'abcdefghijkmnpqrstuvwxyz23456789') => { const r = crypto.getRandomValues(new Uint8Array(n)); let s = ''; for (let i = 0; i < n; i++) s += a[r[i] % a.length]; return s; };
const send = (ws, o) => { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch (e) { } };
const parse = m => { if (typeof m !== 'string' || m.length > 65536) return null; try { const o = JSON.parse(m); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } };

// Name filter, the same as the app's (App Store guideline 1.2): names are the only text friends see outside a room. Words are checked one at a time so real names that only contain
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
const hasBad = t => words(t).some(isBadWord) || BAD_IN.test(String(t).toLowerCase().replace(/[\s._\-*]/g, '').replace(/[0134578@$!]/g, c => LEET[c]));
const cleanName = n => { n = String(n || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim().slice(0, 14); return !n || hasBad(n) ? 'Player' : n; };
const cleanHue = h => Math.max(0, Math.min(359, h | 0));
const cleanAv = a => Math.max(0, Math.min(31, a | 0));

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, '') || '/';
    // games: 1 tells the app this server can run Quick Play games itself (env GAMES = '1'); lab: 1 marks the lab server.
    // the app reads /health from its own web page to choose a server, so it must be readable from any site
    if (p === '/' || p === '/health') return json(Object.assign({ ok: true, service: 'deal-estate', v: VERSION, sid: 1 }, env.GAMES === '1' ? { games: 1 } : {}, env.LAB === '1' ? { lab: 1 } : {}), 200, { 'access-control-allow-origin': '*' });
    const ws = (req.headers.get('Upgrade') || '').toLowerCase() === 'websocket';
    let m;
    if ((m = /^\/room\/([a-f0-9]{32})$/.exec(p))) {
      if (!ws) return json({ error: 'websocket only' }, 426);
      return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
    }
    if ((m = /^\/game\/([a-z0-9]{20})$/.exec(p))) {
      if (!ws) return json({ error: 'websocket only' }, 426);
      if (env.GAMES !== '1' || !env.GAME) return json({ error: 'games are off on this server' }, 404);
      return env.GAME.get(env.GAME.idFromName(m[1])).fetch(req);
    }
    if (p === '/match') { if (!ws) return json({ error: 'websocket only' }, 426); return env.MATCH.get(env.MATCH.idFromName('global')).fetch(req); }
    if (p === '/social') { if (!ws) return json({ error: 'websocket only' }, 426); return env.SOCIAL.get(env.SOCIAL.idFromName('global')).fetch(req); }
    if (p === '/admin' || p === '/admin/items') { const r = await admin(req, env, p, env.SOCIAL.get(env.SOCIAL.idFromName('global'))); if (r) return r; }
    return json({ error: 'not found' }, 404);
  },
};

/* ------------------------------------------------------------------------------------------------
   Room: a presence relay. Each socket is one player (peer id chosen by the app, stable across reconnects).
   client -> {t:'p', d}            d: the player's whole presence, encrypted by the app (opaque here)
   server -> {t:'hi', me, peers:[{i,d}]}, {t:'p', i, d}, {t:'bye', i}, {t:'resync'}
   'ping' is answered with 'pong' without waking the object. Presence lives in memory only; if the object
   was evicted while idle, it asks the players to send theirs again (resync), so nothing is ever stored. */
const MAX_PEERS = 12, MAX_PRES = 24000;
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.pres = new Map();
    this.asked = new Set();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  idOf(ws) { try { return (ws.deserializeAttachment() || {}).i || null; } catch (e) { return null; } }
  live() { return this.ctx.getWebSockets().filter(w => w.readyState === 1 || w.readyState === 0); }
  async fetch(req) {
    // A player proves who they are with a secret (s) that only their own app knows; everyone else sees only
    // the id made from it, so nobody can connect as someone else and push them out of the room.
    // Older apps send their id (i) in the clear, which still works.
    const q = new URL(req.url).searchParams, sec = q.get('s') || '';
    let i = q.get('i') || '';
    if (sec) { if (!/^[A-Za-z0-9_-]{16,64}$/.test(sec)) return json({ error: 'bad secret' }, 400); i = 's' + (await sha256('peer:' + sec)).replace(/[^a-z0-9]/g, '').slice(0, 16); }
    else if (i[0] === 's') return json({ error: 'bad peer id' }, 400);   // ids starting with s come only from a secret
    if (!/^[a-z0-9]{4,24}$/.test(i)) return json({ error: 'bad peer id' }, 400);
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [i]);
    server.serializeAttachment({ i });
    // the same player reconnecting (app came back from the background): drop the stale socket quietly
    for (const old of this.ctx.getWebSockets(i)) if (old !== server) { try { old.serializeAttachment({ i, replaced: 1 }); old.close(4000, 'replaced'); } catch (e) { } }
    const others = this.live().filter(w => w !== server && this.idOf(w) !== i);
    const ids = new Set(others.map(w => this.idOf(w)));
    if (ids.size >= MAX_PEERS) { server.close(4001, 'room full'); return new Response(null, { status: 101, webSocket: client }); }
    send(server, { t: 'hi', me: i, peers: [...ids].filter(x => this.pres.has(x)).map(x => ({ i: x, d: this.pres.get(x) })) });
    this.resync(others);
    return new Response(null, { status: 101, webSocket: client });
  }
  // after an eviction the map is empty: ask anyone whose presence we lost to send it again
  resync(sockets) {
    for (const w of sockets) { const id = this.idOf(w); if (id && !this.pres.has(id) && !this.asked.has(id)) { this.asked.add(id); send(w, { t: 'resync' }); } }
  }
  webSocketMessage(ws, msg) {
    const i = this.idOf(ws); if (!i) return;
    const m = parse(msg); if (!m) return;
    if (m.t === 'p' && typeof m.d === 'string' && m.d.length <= MAX_PRES) {
      this.pres.set(i, m.d); this.asked.delete(i);
      const out = JSON.stringify({ t: 'p', i, d: m.d });
      const all = this.live();
      for (const w of all) if (w !== ws && this.idOf(w) !== i) send(w, out);
      if (this.pres.size < all.length) this.resync(all.filter(w => w !== ws));
    }
  }
  gone(ws) {
    let a = {}; try { a = ws.deserializeAttachment() || {}; } catch (e) { }
    try { ws.close(1000, 'bye'); } catch (e) { }
    if (!a.i || a.replaced) return;
    if (this.ctx.getWebSockets(a.i).some(w => w !== ws && (w.readyState === 1 || w.readyState === 0))) return;
    this.pres.delete(a.i); this.asked.delete(a.i);
    const out = JSON.stringify({ t: 'bye', i: a.i });
    for (const w of this.live()) if (w !== ws) send(w, out);
  }
  webSocketClose(ws) { this.gone(ws); }
  webSocketError(ws) { this.gone(ws); }
}

/* ------------------------------------------------------------------------------------------------
   Matchmaker: the single source of truth for Quick Play.
   client -> {t:'search', pid, name, hue, av, fc?, lo?, bp?:[player ids], bc?:[friend codes], bn?:[names]}
             bp/bc: players this one blocked (bn, names, is still read from older apps)
   server -> {t:'state', phase:'search'|'count', players:[{pid,name,hue,av}], endsInMs, waiting}
             {t:'match', code, host, ids, hostPid, game?:{gid, tok}}
   Rules: searchers queue in arrival order, in tables of QP_TABLE. Two players who blocked each other (either way)
   are never put at the same table. A lone player waits. Once a table has two humans a countdown runs; each new
   human restarts it. When it ends, or the table is full, the table goes to a fresh room. On a server with
   GAMES = '1' the server runs that game itself (Game object below) and each player gets a seat token; otherwise
   the first player hosts it on their device and fills empty seats with bots. Closing the socket cancels.
   Sockets hibernate: each searcher's details live on their socket, the countdowns in storage, the clock in an alarm,
   so the object costs nothing while people wait, and a restart or deploy doesn't drop the queue. */
export class Matchmaker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.COUNT = Math.min(15, Math.max(5, +env.QP_COUNTDOWN_SEC || 12)) * 1000;
    this.TABLE = Math.min(5, Math.max(2, +env.QP_TABLE || 4));
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async fetch(req) {
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({});
    return new Response(null, { status: 101, webSocket: client });
  }
  entry(ws) { try { const a = ws.deserializeAttachment() || {}; return a.pid ? a : null; } catch (e) { return null; } }
  queue() {
    const out = [];
    for (const ws of this.ctx.getWebSockets()) { if (ws.readyState !== 1) continue; const e = this.entry(ws); if (e && !e.gone) out.push(Object.assign({ ws }, e)); }
    return out.sort((a, b) => a.t - b.t || (a.pid < b.pid ? -1 : 1));
  }
  async webSocketMessage(ws, msg) {
    const m = parse(msg); if (!m) return;
    if (m.t !== 'search' || this.entry(ws) || typeof m.pid !== 'string' || !/^[a-z0-9]{4,24}$/.test(m.pid)) return;
    // the same player searching again from a new socket replaces the old one
    for (const e of this.queue()) if (e.pid === m.pid) { try { e.ws.serializeAttachment({ gone: 1 }); e.ws.close(4000, 'replaced'); } catch (x) { } }
    const list = (v, f) => (Array.isArray(v) ? v : []).slice(0, 200).filter(x => typeof x === 'string').map(f).filter(Boolean);
    const lo = m.lo && typeof m.lo === 'object' ? JSON.parse(JSON.stringify(m.lo)) : null;
    ws.serializeAttachment({ pid: m.pid, name: cleanName(m.name), hue: cleanHue(m.hue), av: cleanAv(m.av), t: Date.now(), last: '',
      fc: typeof m.fc === 'string' && /^[A-Z0-9]{6}$/.test(m.fc) ? m.fc : '',
      bp: list(m.bp, x => /^[a-z0-9]{4,24}$/.test(x) ? x : ''), bc: list(m.bc, x => /^[A-Z0-9]{6}$/.test(x) ? x : ''),
      bn: list(m.bn, x => { const n = cleanName(x); return n === 'Player' ? '' : n; }),
      lo: lo && JSON.stringify(lo).length < 600 ? lo : null });
    await this.step();
  }
  async webSocketClose(ws) { try { ws.serializeAttachment({ gone: 1 }); } catch (e) { } await this.step(); }
  async webSocketError(ws) { await this.webSocketClose(ws); }
  async alarm() { await this.step(); }
  async step() {
    const now = Date.now(), prof = e => ({ pid: e.pid, name: e.name, hue: e.hue, av: e.av });
    const dl = (await this.ctx.storage.get('dl')) || {};
    const next = {}; let soonest = Infinity;
    for (const g of this.tables()) {
      const lead = g[0].pid, ids = g.map(e => e.pid);
      if (g.length < 2) { g.forEach(e => this.tell(e, { t: 'state', phase: 'search', players: [prof(e)], waiting: g.length })); continue; }
      const prev = dl[lead];
      const added = !prev || ids.some(id => !prev.ids.includes(id));
      const at = added ? now + this.COUNT : prev.at;
      if (g.length >= this.TABLE || now >= at - 50) { await this.go(g); return this.step(); }
      next[lead] = { at, ids }; soonest = Math.min(soonest, at);
      g.forEach(e => this.tell(e, { t: 'state', phase: 'count', players: g.map(prof), endsInMs: at - now }));
    }
    await this.ctx.storage.put('dl', next);
    if (soonest < Infinity) await this.ctx.storage.setAlarm(soonest); else await this.ctx.storage.deleteAlarm();
  }
  // Seat the queue in arrival order: each player joins the first table with room and nobody they blocked
  // (or who blocked them); otherwise they start a new table. Blocks go by player id and friend code.
  tables() {
    const out = [];
    const has = (l, x) => !!x && l.includes(x);
    const clash = (a, b) => has(a.bp, b.pid) || has(b.bp, a.pid) || has(a.bc, b.fc) || has(b.bc, a.fc) || has(a.bn, b.name) || has(b.bn, a.name);
    for (const e of this.queue()) {
      const g = out.find(t => t.length < this.TABLE && !t.some(x => clash(x, e)));
      if (g) g.push(e); else out.push([e]);
    }
    return out;
  }
  // resend the countdown only when the group changes or the clock moved (keeps clients in sync, stays quiet)
  tell(e, o) {
    const k = JSON.stringify([o.phase, (o.players || []).map(p => p.pid), o.endsInMs ? Math.round((Date.now() + o.endsInMs) / 500) : 0]);
    if (k === e.last) return;
    send(e.ws, o);
    try { const a = e.ws.deserializeAttachment() || {}; a.last = k; e.ws.serializeAttachment(a); } catch (x) { }
  }
  async go(g) {
    const code = randId(6, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'), ids = g.map(e => e.pid);
    g.forEach(e => { try { e.ws.serializeAttachment({ gone: 1 }); } catch (x) { } });
    const dl = (await this.ctx.storage.get('dl')) || {}; delete dl[g[0].pid]; await this.ctx.storage.put('dl', dl);
    let game = null;
    if (this.env.GAMES === '1' && this.env.GAME) {
      // the server runs this game: make it, with a secret seat token for each player
      const gid = randId(20), toks = g.map(() => randId(24));
      const seats = await Promise.all(g.map(async (e, k) => ({ pid: e.pid, name: e.name, hue: e.hue, av: e.av, lo: e.lo, th: await sha256('seat:' + toks[k]) })));
      try {
        const r = await this.env.GAME.get(this.env.GAME.idFromName(gid)).fetch('https://game/init', { method: 'POST', body: JSON.stringify({ code, seats, table: this.TABLE, botLevel: this.env.QP_BOT_LEVEL || 'medium' }) });
        if (r.ok) game = { gid, toks };
      } catch (x) { console.error('game init', x && x.stack || x); }
    }
    g.forEach((e, k) => {
      send(e.ws, Object.assign({ t: 'match', code, host: !game && k === 0, ids, hostPid: game ? '' : g[0].pid }, game ? { game: { gid: game.gid, tok: game.toks[k] } } : {}));
      const w = e.ws; setTimeout(() => { try { w.close(1000, 'matched'); } catch (x) { } }, 1500);
    });
  }
}

/* ------------------------------------------------------------------------------------------------
   Game: one Quick Play game, run by the server (only on a server with GAMES = '1'). The server holds the deck
   and every hand, checks every move with the same rules engine the app uses, plays the bots, and sends each
   player only what they may see: their own hand, the face-up cards, and how many cards everyone else holds.
   So no device can read another player's cards or change the game, and a phone going to the background
   never pauses the table.
   Matchmaker -> POST /init {code, seats:[{pid,name,hue,av,lo,th}], table, botLevel}   th: hash of the seat token
   client -> /game/<gid>?t=<seat token>  (a player)   or  ?w=1  (watching; sees no hands)
   client -> {t:'mv', n, m}   a move, numbered (n) so a resend after a reconnect is never played twice
             {t:'quit'}       leaving for good: a bot takes the seat
             {t:'afk', pid}   the player who must act has done nothing for a minute: a bot plays for them until they're back
             {t:'again'}      after the game: play again with this table
   server -> {t:'st', s}      the game as this player may see it (s.now: server clock, s.seat: their seat)
             {t:'err', n, e}  a move that was refused, and why
             {t:'bye', why}   'requeue' (too few players arrived) or 'gone' */
const BOT_NAMES = ['Penny', 'Rex', 'Mabel', 'Otto', 'Ivy', 'Duke', 'Juno'], GAME_HUES = [4, 28, 48, 140, 190, 215, 265, 320];
const START_WAIT = 8000, DROP_MS = 10000, AFK_MS = 60000, AGAIN_MS = 15000, IDLE_END = 10 * 60 * 1000;
export class Game extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.S = null; this.meta = null;
    ctx.blockConcurrencyWhile(async () => { this.S = (await ctx.storage.get('S')) || null; this.meta = (await ctx.storage.get('meta')) || null; });
  }
  async save() { await this.ctx.storage.put({ S: this.S, meta: this.meta }); }
  att(ws) { try { return ws.deserializeAttachment() || {}; } catch (e) { return {}; } }
  socks() { return this.ctx.getWebSockets().filter(w => w.readyState === 1); }
  online(pid) { return this.socks().some(w => this.att(w).pid === pid); }
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === 'POST' && url.pathname === '/init') {
      if (this.S) return json({ error: 'exists' }, 409);
      const b = await req.json();
      const S = DE.newGame(String(b.code || ''), 'server');
      S.srv = 1; S.qp = { ids: b.seats.map(x => x.pid) };
      b.seats.slice(0, 5).forEach(x => {
        if (!DE.addPlayer(S, x.pid, cleanName(x.name), cleanHue(x.hue), 0, cleanAv(x.av))) return;
        const P = S.p[S.p.length - 1], lo = x.lo || {};
        ['dc', 'vs', 'np', 'rx', 'cl', 'bl', 'cb', 'fn'].forEach(k => { if (typeof lo[k] === 'string' && lo[k].length < 40) P[k] = lo[k]; });
        if (Array.isArray(lo.ac)) P.ac = lo.ac.slice(0, 6).map(v => String(v).slice(0, 40));
        P.away = 1; P.awayAt = Date.now();
      });
      this.S = S;
      this.meta = { seats: b.seats.map(x => ({ pid: x.pid, th: x.th })), table: Math.min(5, Math.max(2, b.table | 0 || 4)), lv: b.botLevel || 'medium', startBy: Date.now() + START_WAIT, actAt: Date.now(), again: null, last: Date.now() };
      await this.save(); await this.plan();
      return json({ ok: true });
    }
    if ((req.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return json({ error: 'websocket only' }, 426);
    if (!this.S) return json({ error: 'no such game' }, 404);
    let pid = '';
    const tok = url.searchParams.get('t');
    if (tok) {
      const th = await sha256('seat:' + tok), seat = this.meta.seats.find(x => x.th === th);
      if (!seat) return json({ error: 'bad seat' }, 403);
      pid = seat.pid;
    } else if (url.searchParams.get('w') !== '1') return json({ error: 'token or w=1' }, 400);
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(pid ? { pid } : { watch: 1 });
    // an older socket for the same seat (the app came back from the background) is closed quietly
    if (pid) for (const w of this.socks()) if (w !== server && this.att(w).pid === pid) { try { w.serializeAttachment({ old: 1 }); w.close(4000, 'replaced'); } catch (e) { } }
    const P = pid && this.S.p.find(x => x.id === pid);
    if (P && P.away) { P.away = 0; delete P.awayAt; await this.save(); }
    this.sendTo(server);
    this.push(server);
    await this.plan();
    return new Response(null, { status: 101, webSocket: client });
  }
  view(ws) {
    const a = this.att(ws), S = this.S, seat = a.pid ? S.p.findIndex(P => P.id === a.pid) : -1;
    const V = DE.viewFor(S, seat);
    V.ack = a.pid ? { [a.pid]: (S.ack || {})[a.pid] || 0 } : {};
    V.now = Date.now(); V.actAt = this.meta.actAt; V.again = this.meta.again ? { by: this.meta.again.by, at: this.meta.again.at } : null;
    return V;
  }
  sendTo(ws) { send(ws, { t: 'st', s: this.view(ws) }); }
  push(skip) { for (const w of this.socks()) if (w !== skip && !this.att(w).old) this.sendTo(w); }
  changed() { this.S.v = (this.S.v || 0) + 1; this.meta.actAt = Date.now(); this.meta.last = Date.now(); }
  seatOf(ws) { const a = this.att(ws); return a.pid ? this.S.p.findIndex(P => P.id === a.pid) : -1; }
  async webSocketMessage(ws, msg) {
    const m = parse(msg); if (!m || !this.S) return;
    const S = this.S, pi = this.seatOf(ws), P = S.p[pi];
    if (!P) return;   // watchers only listen
    this.meta.last = Date.now();
    if (m.t === 'mv') {
      const n = m.n | 0; S.ack = S.ack || {};
      if (!n || n <= (S.ack[P.id] || 0)) return this.sendTo(ws);   // already played
      S.ack[P.id] = n;
      if (P.afk) { P.afk = 0; DE_log(S, P.n + ' is back', pi, 'back'); }
      const e = DE.apply(S, pi, m.m);
      if (e) send(ws, { t: 'err', n, e });
      this.changed(); await this.save(); this.push(); return this.plan();
    }
    if (m.t === 'quit') { if (this.takeover(pi)) { this.changed(); await this.save(); this.push(); } return this.plan(); }
    if (m.t === 'afk') {
      const T = S.p.findIndex(Q => Q.id === m.pid), Q = S.p[T];
      if (!Q || Q.bot || Q.afk || T === pi || S.ph !== 'play' || Date.now() - this.meta.actAt < AFK_MS - 1500 || !this.mustAct().includes(T)) return;
      Q.afk = 1; DE_log(S, 'A bot is playing for ' + Q.n + ' until they\u2019re back', T, 'afk');
      this.changed(); await this.save(); this.push(); return this.plan();
    }
    if (m.t === 'again') {
      if (S.ph !== 'over') return;
      const A = this.meta.again || (this.meta.again = { by: [], at: Date.now() + AGAIN_MS });
      if (!A.by.includes(P.id)) A.by.push(P.id);
      const humans = S.p.filter(Q => !Q.bot && this.online(Q.id)).map(Q => Q.id);
      if (humans.every(id => A.by.includes(id))) A.at = Date.now();
      await this.save(); this.push(); return this.plan();
    }
  }
  async webSocketClose(ws) {
    const a = this.att(ws); try { ws.close(1000, 'bye'); } catch (e) { }
    if (!a.pid || a.old || !this.S || this.online(a.pid)) return;
    const P = this.S.p.find(x => x.id === a.pid);
    if (P && !P.bot && !P.away) { P.away = 1; P.awayAt = Date.now(); this.S.v++; await this.save(); this.push(); }
    await this.plan();
  }
  async webSocketError(ws) { await this.webSocketClose(ws); }
  takeover(pi) {
    const S = this.S, P = S.p[pi];
    if (!P || P.bot || S.ph === 'lobby' || S.ph === 'over') return false;
    P.bot = 1; P.lv = DE.botLevel({ bot: 1, lv: this.meta.lv }); P.away = 0; P.afk = 0; P.left = 1;
    DE_log(S, P.n + ' left. A bot took over their seat', pi, 'left');
    return true;
  }
  mustAct() {
    const S = this.S;
    if (S.ph === 'roll') return DE.rollWaiting(S);
    if (S.ph !== 'play') return [];
    return S.pend ? [...new Set(DE.waiting(S).map(w => w.who))] : [S.turn];
  }
  auto(pi, now) { const P = this.S.p[pi]; return !!P && (P.bot || P.afk || (P.away && now - (P.awayAt || 0) >= DROP_MS)); }
  fillAndStart() {
    const S = this.S, here = S.p.filter(P => !P.bot && this.online(P.id));
    if (here.length < 2 && !this.meta.again) return false;
    S.p = S.p.filter(P => P.bot || this.online(P.id));
    const names = DE.shuffle(BOT_NAMES.filter(n => !S.p.some(P => P.n === n)));
    while (S.p.length < Math.max(this.meta.table, 2)) {
      const hu = GAME_HUES.find(h => !S.p.some(P => P.hu === h));
      if (!DE.addPlayer(S, 'bot' + randId(5), names.shift() || 'Bot', hu == null ? 0 : hu, 1)) break;
      S.p[S.p.length - 1].lv = DE.botLevel({ bot: 1, lv: this.meta.lv });
    }
    const e = DE.start(S); if (e) { console.error('start', e); return false; }
    this.meta.startBy = 0;
    return true;
  }
  // the one clock for everything: start, bots, players who dropped or went quiet, play again, cleanup
  async alarm() {
    const S = this.S; if (!S) return;
    const now = Date.now();
    if (S.ph === 'lobby' && this.meta.startBy) {
      const all = S.p.every(P => P.bot || this.online(P.id));
      if (all || now >= this.meta.startBy) {
        if (!this.fillAndStart()) { for (const w of this.socks()) { send(w, { t: 'bye', why: 'requeue' }); try { w.close(1000, 'requeue'); } catch (e) { } } this.meta.startBy = 0; this.meta.last = 0; await this.save(); return this.plan(); }
        this.changed(); await this.save(); this.push(); return this.plan();
      }
    }
    if (S.ph === 'over' && this.meta.again && now >= this.meta.again.at) {
      const keep = new Set(this.meta.again.by);
      S.p = S.p.filter(P => P.bot ? !P.left : keep.has(P.id) && this.online(P.id));
      S.ph = 'lobby'; S.p.forEach(P => { P.h = []; P.b = []; P.s = []; P.afk = 0; }); S.deck = []; S.disc = []; S.pend = null; S.win = -1; S.roll = null; S.turn = 0; S.plays = 0;
      this.fillAndStart(); this.meta.again = null;
      DE_log(S, 'Same table, new game!', -1, 'again');
      this.changed(); await this.save(); this.push(); return this.plan();
    }
    if (S.ph === 'play' || S.ph === 'roll') {
      for (const pi of this.mustAct()) {
        if (!this.auto(pi, now)) continue;
        const mv = DE.botMove(S, pi); if (!mv) continue;
        const e = DE.apply(S, pi, mv);
        if (e && !S.pend && S.turn === pi) DE.apply(S, pi, { k: 'end', disc: S.p[pi].h.slice(0, Math.max(0, S.p[pi].h.length - 7)) });
        this.changed(); await this.save(); this.push();
        break;
      }
    }
    return this.plan();
  }
  // set the alarm for the next thing that has to happen
  async plan() {
    const S = this.S; if (!S) return;
    const now = Date.now(); let at = Infinity;
    if (S.ph === 'lobby' && this.meta.startBy) at = S.p.every(P => P.bot || this.online(P.id)) ? now + 800 : this.meta.startBy;
    if (S.ph === 'over' && this.meta.again) at = Math.min(at, this.meta.again.at);
    if (S.ph === 'play' || S.ph === 'roll') for (const pi of this.mustAct()) {
      const P = S.p[pi]; if (!P) continue;
      if (this.auto(pi, now)) at = Math.min(at, now + (S.ph === 'roll' ? 1100 : S.pend ? 800 : 1050));
      else if (P.away && !P.bot) at = Math.min(at, (P.awayAt || now) + DROP_MS);
    }
    // everyone gone: forget the game ten minutes after the last thing happened
    if (!this.socks().length) {
      if (now - (this.meta.last || 0) >= IDLE_END) { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); this.S = null; this.meta = null; return; }
      at = Math.min(at, (this.meta.last || now) + IDLE_END);
    }
    if (at < Infinity) await this.ctx.storage.setAlarm(Math.max(now + 50, at));
  }
}
// the same move-log entry the engine writes
function DE_log(S, m, pi, k) { S.ln = (S.ln || 0) + 1; S.log.push({ n: S.ln, m, p: pi == null ? -1 : pi, k: k || '', x: 0 }); if (S.log.length > 7) S.log.shift(); }

/* ------------------------------------------------------------------------------------------------
   Social: accounts, friends and invites, over one socket per signed-in app.
   Privacy: Apple gives a stable user id per app. We store only a salted hash of it, never an email or a real
   name. A friend sees your player name, color, avatar and whether you're online. Nobody else sees anything.

   client -> {t:'auth', tok} | {t:'apple', idt, code} | {t:'dev', sub} (local testing only)
             {t:'prof', name, hue, av}            {t:'status', st:'menu'|'qp'|'lobby'|'game', room}
             {t:'add', code}  {t:'accept'|'decline'|'cancel'|'remove', aid}  {t:'invite', aid, room}
             {t:'block', aid | code}  {t:'unblock', aid | code}   (state.blocked lists the players you blocked)
             {t:'signout'}  {t:'delete'}
   server -> {t:'authed', tok?, me}  {t:'authfail', why}  {t:'state', me, friends, inReq, outReq}
             {t:'invite', from, room, at}  {t:'note', msg}  {t:'err', msg}  {t:'deleted'} */
const MAX_FRIENDS = 200, MAX_OUT = 30, INVITE_TTL = 10 * 60 * 1000;
// A sign-in lasts 180 days from the last time the app used it; older sessions are deleted.
const SESSION_TTL = 180 * 24 * 3600 * 1000;
const MAX_SAVE = 400000;   // one saved blob (stats or Locker) per account and kind
const FC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
let appleKeys = null, appleKeysAt = 0;
async function appleJwks() {
  if (appleKeys && Date.now() - appleKeysAt < 3600e3) return appleKeys;
  const r = await fetch('https://appleid.apple.com/auth/keys'); if (!r.ok) throw new Error('apple keys ' + r.status);
  appleKeys = (await r.json()).keys || []; appleKeysAt = Date.now(); return appleKeys;
}
async function verifyAppleToken(idt, env) {
  const parts = String(idt || '').split('.'); if (parts.length !== 3) throw new Error('malformed token');
  const hdr = JSON.parse(new TextDecoder().decode(unb64url(parts[0]))), pl = JSON.parse(new TextDecoder().decode(unb64url(parts[1])));
  const auds = String(env.APPLE_CLIENT_IDS || 'com.dealestate.game').split(',').map(s => s.trim()).filter(Boolean);
  if (pl.iss !== 'https://appleid.apple.com') throw new Error('wrong issuer');
  if (!auds.includes(pl.aud)) throw new Error('wrong audience');
  if (!pl.exp || pl.exp * 1000 < Date.now() - 60e3) throw new Error('expired');
  if (hdr.alg !== 'RS256' || !pl.sub) throw new Error('bad token');
  let jwk = (await appleJwks()).find(k => k.kid === hdr.kid);
  if (!jwk) { appleKeys = null; jwk = (await appleJwks()).find(k => k.kid === hdr.kid); }
  if (!jwk) throw new Error('unknown key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64url(parts[2]), TE.encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('bad signature');
  return { sub: String(pl.sub), aud: pl.aud, nonce: pl.nonce ? String(pl.nonce) : '' };
}
// Optional: with a Sign in with Apple key in the secrets, keep a refresh token so deleting the account can revoke it.
const appleRevokeOn = env => !!(env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY);
async function appleClientSecret(env, clientId) {
  const pem = String(env.APPLE_PRIVATE_KEY).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const h = b64url(TE.encode(JSON.stringify({ alg: 'ES256', kid: env.APPLE_KEY_ID }))), p = b64url(TE.encode(JSON.stringify({ iss: env.APPLE_TEAM_ID, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: clientId })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, TE.encode(h + '.' + p)));
  return h + '.' + p + '.' + b64url(sig);
}
async function appleForm(path, env, clientId, fields) {
  const body = new URLSearchParams(Object.assign({ client_id: clientId, client_secret: await appleClientSecret(env, clientId) }, fields));
  const r = await fetch('https://appleid.apple.com/auth/' + path, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
  return r.ok ? (path === 'token' ? r.json() : {}) : Promise.reject(new Error('apple ' + path + ' ' + r.status));
}

export class Social extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.rate = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
        CREATE TABLE IF NOT EXISTS accounts (aid TEXT PRIMARY KEY, subh TEXT UNIQUE NOT NULL, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, hue INTEGER NOT NULL, av INTEGER NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL, aud TEXT, rt TEXT);
        CREATE TABLE IF NOT EXISTS sessions (th TEXT PRIMARY KEY, aid TEXT NOT NULL, created INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS sessions_aid ON sessions(aid);
        CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL, b TEXT NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (a, b));
        CREATE TABLE IF NOT EXISTS requests (fa TEXT NOT NULL, ta TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (fa, ta));
        CREATE INDEX IF NOT EXISTS requests_ta ON requests(ta);
        CREATE TABLE IF NOT EXISTS invites (ta TEXT NOT NULL, fa TEXT NOT NULL, room TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (ta, fa));
        CREATE TABLE IF NOT EXISTS blocks (a TEXT NOT NULL, b TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b));
        CREATE INDEX IF NOT EXISTS blocks_b ON blocks(b);
        CREATE TABLE IF NOT EXISTS saves (aid TEXT NOT NULL, k TEXT NOT NULL, v TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (aid, k));
        CREATE TABLE IF NOT EXISTS allitems (aid TEXT PRIMARY KEY, at INTEGER NOT NULL);`);
      let pep = this.sql.exec('SELECT v FROM meta WHERE k = ?', 'pepper').toArray()[0];
      if (!pep) { pep = { v: b64url(crypto.getRandomValues(new Uint8Array(32))) }; this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?)', 'pepper', pep.v); }
      this.pepper = pep.v;
    });
  }
  one(q, ...a) { return this.sql.exec(q, ...a).toArray()[0] || null; }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  att(ws) { try { return ws.deserializeAttachment() || {}; } catch (e) { return {}; } }
  socketsOf(aid) { return this.ctx.getWebSockets().filter(w => w.readyState === 1 && this.att(w).aid === aid); }
  // Who is online and where, built once per message and reused for every friend list sent while handling it.
  onlineMap() {
    if (this._on) return this._on;
    const m = this._on = new Map();
    for (const w of this.ctx.getWebSockets()) {
      if (w.readyState !== 1) continue; const a = this.att(w); if (!a.aid) continue;
      const cur = m.get(a.aid), rank = { game: 3, lobby: 2, qp: 1, menu: 0 };
      if (!cur || (rank[a.st] || 0) > (rank[cur.st] || 0)) m.set(a.aid, { st: a.st || 'menu', room: a.room || '', g: a.g || '' });
    }
    return m;
  }
  async fetch() {
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({});
    return new Response(null, { status: 101, webSocket: client });
  }
  pub(a) { return { aid: a.aid, name: a.name, hue: a.hue, av: a.av }; }
  // all: 1 when the owner gave this account every item. Only the player's own app is told, never their friends.
  me(a) { return Object.assign({ aid: a.aid, code: a.code, name: a.name, hue: a.hue, av: a.av }, this.one('SELECT 1 AS x FROM allitems WHERE aid = ?', a.aid) ? { all: 1 } : {}); }
  // called by admin.js, after it has checked the key
  allItemsList() { return this.all('SELECT x.name, x.code FROM allitems g JOIN accounts x ON x.aid = g.aid ORDER BY g.at DESC'); }
  setAllItems(code, on) {
    const a = this.one('SELECT aid, name, code FROM accounts WHERE code = ?', String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')); if (!a) return null;
    if (on) this.sql.exec('INSERT OR IGNORE INTO allitems (aid, at) VALUES (?, ?)', a.aid, Date.now()); else this.sql.exec('DELETE FROM allitems WHERE aid = ?', a.aid);
    this._on = null; this.push(a.aid);
    return { name: a.name, code: a.code };
  }
  stateFor(aid) {
    const a = this.one('SELECT * FROM accounts WHERE aid = ?', aid); if (!a) return null;
    const on = this.onlineMap();
    const friends = this.all('SELECT x.aid, x.code, x.name, x.hue, x.av, x.seen FROM friends f JOIN accounts x ON x.aid = f.b WHERE f.a = ? ORDER BY x.name COLLATE NOCASE', aid)
      .map(x => { const o = on.get(x.aid); return Object.assign(this.pub(x), { code: x.code, on: !!o, st: o ? o.st : '', room: o && (o.st === 'lobby' || o.st === 'game') ? o.room : '', g: o && o.st === 'game' ? o.g : '' }); });
    const inReq = this.all('SELECT x.aid, x.name, x.hue, x.av, r.at FROM requests r JOIN accounts x ON x.aid = r.fa WHERE r.ta = ? ORDER BY r.at DESC', aid).map(x => Object.assign(this.pub(x), { at: x.at }));
    const outReq = this.all('SELECT x.aid, x.code, x.name, x.hue, x.av, r.at FROM requests r JOIN accounts x ON x.aid = r.ta WHERE r.fa = ? ORDER BY r.at DESC', aid).map(x => Object.assign(this.pub(x), { code: x.code, at: x.at }));
    const blocked = this.all('SELECT x.aid, x.code, x.name, x.hue, x.av FROM blocks k JOIN accounts x ON x.aid = k.b WHERE k.a = ? ORDER BY k.at DESC', aid).map(x => Object.assign(this.pub(x), { code: x.code }));
    return { t: 'state', me: this.me(a), friends, inReq, outReq, blocked };
  }
  push(aid) { const ss = this.socketsOf(aid); if (!ss.length) return; const st = JSON.stringify(this.stateFor(aid)); ss.forEach(w => send(w, st)); }
  pushFriends(aid) { this.all('SELECT b FROM friends WHERE a = ?', aid).forEach(r => this.push(r.b)); }
  newCode() { for (;;) { const c = randId(6, FC); if (!this.one('SELECT 1 AS x FROM accounts WHERE code = ?', c)) return c; } }
  async session(aid) { const tok = b64url(crypto.getRandomValues(new Uint8Array(32))); this.sql.exec('INSERT INTO sessions (th, aid, created) VALUES (?, ?, ?)', await sha256(tok), aid, Date.now()); return tok; }
  // sign in or create the account for one Apple user id
  async signIn(sub, aud, prof, code) {
    const subh = await sha256(this.pepper + ':' + sub), now = Date.now();
    let a = this.one('SELECT * FROM accounts WHERE subh = ?', subh), fresh = false;
    if (!a) {
      fresh = true;
      a = { aid: 'a' + randId(15), subh, code: this.newCode(), name: cleanName(prof && prof.name), hue: cleanHue(prof && prof.hue), av: cleanAv(prof && prof.av), created: now, seen: now };
      this.sql.exec('INSERT INTO accounts (aid, subh, code, name, hue, av, created, seen, aud) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', a.aid, subh, a.code, a.name, a.hue, a.av, now, now, aud || '');
    }
    if (code && aud && appleRevokeOn(this.env)) {
      try { const r = await appleForm('token', this.env, aud, { code, grant_type: 'authorization_code' }); if (r && r.refresh_token) this.sql.exec('UPDATE accounts SET rt = ?, aud = ? WHERE aid = ?', r.refresh_token, aud, a.aid); } catch (e) { console.warn('apple token exchange', e.message); }
    }
    return { a, tok: await this.session(a.aid), fresh };
  }
  async authed(ws, a, tok, fresh) {
    const prev = this.att(ws);
    ws.serializeAttachment({ aid: a.aid, st: prev.st || 'menu', room: prev.room || '' }); this._on = null;
    this.sql.exec('UPDATE accounts SET seen = ? WHERE aid = ?', Date.now(), a.aid);
    send(ws, { t: 'authed', tok: tok || undefined, fresh: tok ? !!fresh : undefined, me: this.me(a) });
    send(ws, this.stateFor(a.aid));
    // invites that arrived while the app was closed, if still fresh
    const now = Date.now();
    this.sql.exec('DELETE FROM invites WHERE at < ?', now - INVITE_TTL);
    for (const v of this.all('SELECT i.room, i.at, x.aid, x.name, x.hue, x.av FROM invites i JOIN accounts x ON x.aid = i.fa WHERE i.ta = ?', a.aid)) send(ws, { t: 'invite', from: this.pub(v), room: v.room, at: v.at });
    this.pushFriends(a.aid);
  }
  limited(key, ms) {
    const now = Date.now(), t = this.rate.get(key) || 0; if (now - t < ms) return true; this.rate.set(key, now);
    // prune only entries older than any limit (10 s), so a busy minute never resets everyone's limits at once
    if (this.rate.size > 5000) for (const [k, v] of this.rate) if (now - v > 10000) this.rate.delete(k);
    return false;
  }
  async webSocketMessage(ws, msg) {
    this._on = null;
    const m = parse(msg); if (!m || typeof m.t !== 'string') return;
    const me = this.att(ws).aid;
    try {
      if (m.t === 'auth') {
        const th = typeof m.tok === 'string' && m.tok.length < 100 ? await sha256(m.tok) : '';
        const s = th ? this.one('SELECT aid, created FROM sessions WHERE th = ?', th) : null;
        const now = Date.now();
        if (Math.random() < 0.02) this.sql.exec('DELETE FROM sessions WHERE created < ?', now - SESSION_TTL);
        if (s && s.created < now - SESSION_TTL) { this.sql.exec('DELETE FROM sessions WHERE th = ?', th); return send(ws, { t: 'authfail', why: 'signed-out' }); }
        const a = s && this.one('SELECT * FROM accounts WHERE aid = ?', s.aid);
        if (!a) return send(ws, { t: 'authfail', why: 'signed-out' });
        this.sql.exec('UPDATE sessions SET created = ? WHERE th = ?', now, th);   // rolling: each use renews it
        return this.authed(ws, a);
      }
      if (m.t === 'apple') {
        if (this.limited('apple:' + (m.idt || '').slice(-16), 2000)) return;
        let v; try { v = await verifyAppleToken(m.idt, this.env); } catch (e) { return send(ws, { t: 'authfail', why: 'apple: ' + e.message }); }
        // the token must carry the hash of the one-time value this app just sent (older app builds send none)
        if (v.nonce || this.env.REQUIRE_NONCE === '1') {
          const nh = typeof m.nonce === 'string' && m.nonce.length < 200 ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', TE.encode(m.nonce)))].map(b => b.toString(16).padStart(2, '0')).join('') : '';
          if (!nh || nh !== v.nonce) return send(ws, { t: 'authfail', why: 'apple: nonce' });
        }
        const r = await this.signIn(v.sub, v.aud, m.prof, typeof m.code === 'string' ? m.code : '');
        return this.authed(ws, r.a, r.tok, r.fresh);
      }
      if (m.t === 'dev') {
        if (this.env.DEV_AUTH !== '1' || typeof m.sub !== 'string') return send(ws, { t: 'authfail', why: 'dev sign-in is off' });
        const r = await this.signIn('dev:' + m.sub.slice(0, 40), '', m.prof, '');
        return this.authed(ws, r.a, r.tok, r.fresh);
      }
      if (!me) return send(ws, { t: 'authfail', why: 'signed-out' });
      const a = this.one('SELECT * FROM accounts WHERE aid = ?', me);
      if (!a) { ws.serializeAttachment({}); return send(ws, { t: 'authfail', why: 'deleted' }); }
      switch (m.t) {
        case 'prof': {
          const n = cleanName(m.name), h = cleanHue(m.hue), v = cleanAv(m.av);
          if (n === a.name && h === a.hue && v === a.av) return;
          this.sql.exec('UPDATE accounts SET name = ?, hue = ?, av = ? WHERE aid = ?', n, h, v, me);
          this.push(me); this.pushFriends(me); return;
        }
        case 'status': {
          const st = ['menu', 'qp', 'lobby', 'game'].includes(m.st) ? m.st : 'menu';
          // friends see the room code in a lobby (to join) and in a game (to watch); g is a server game's id
          const room = (st === 'lobby' || st === 'game') && typeof m.room === 'string' && /^[A-Z0-9]{4,6}$/.test(m.room) ? m.room : '';
          const g = st === 'game' && typeof m.g === 'string' && /^[a-z0-9]{20}$/.test(m.g) ? m.g : '';
          const cur = this.att(ws); if (cur.st === st && (cur.room || '') === room && (cur.g || '') === g) return;
          ws.serializeAttachment({ aid: me, st, room, g }); this._on = null; this.pushFriends(me); return;
        }
        case 'add': {
          const code = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (this.limited('add:' + me, 1500)) return send(ws, { t: 'err', msg: 'One moment, then try again.' });
          const b = code.length === 6 && this.one('SELECT * FROM accounts WHERE code = ?', code);
          if (!b) return send(ws, { t: 'err', msg: 'No player has that friend code.' });
          if (b.aid === me) return send(ws, { t: 'err', msg: 'That’s your own friend code.' });
          if (this.one('SELECT 1 AS x FROM blocks WHERE a = ? AND b = ?', me, b.aid)) return send(ws, { t: 'err', msg: 'You blocked ' + b.name + '. Unblock them in Friends first.' });
          // blocked by them: look the same as a sent request, without sending anything
          if (this.one('SELECT 1 AS x FROM blocks WHERE a = ? AND b = ?', b.aid, me)) return send(ws, { t: 'note', msg: 'Friend request sent to ' + b.name + '.' });
          if (this.one('SELECT 1 AS x FROM friends WHERE a = ? AND b = ?', me, b.aid)) return send(ws, { t: 'note', msg: b.name + ' is already your friend.' });
          if (this.one('SELECT 1 AS x FROM requests WHERE fa = ? AND ta = ?', b.aid, me)) return this.befriend(me, b.aid, ws);
          if (this.all('SELECT 1 AS x FROM requests WHERE fa = ?', me).length >= MAX_OUT) return send(ws, { t: 'err', msg: 'You have too many requests waiting. Cancel some first.' });
          if (this.all('SELECT 1 AS x FROM friends WHERE a = ?', me).length >= MAX_FRIENDS) return send(ws, { t: 'err', msg: 'Your friends list is full.' });
          this.sql.exec('INSERT OR IGNORE INTO requests (fa, ta, at) VALUES (?, ?, ?)', me, b.aid, Date.now());
          send(ws, { t: 'note', msg: 'Friend request sent to ' + b.name + '.' });
          this.push(me); this.push(b.aid);
          this.socketsOf(b.aid).forEach(w => send(w, { t: 'note', msg: a.name + ' sent you a friend request.', kind: 'req' }));
          return;
        }
        case 'accept': {
          if (!this.one('SELECT 1 AS x FROM requests WHERE fa = ? AND ta = ?', m.aid, me)) return this.push(me);
          return this.befriend(me, m.aid, ws);
        }
        case 'decline': this.sql.exec('DELETE FROM requests WHERE fa = ? AND ta = ?', String(m.aid), me); this.push(me); this.push(String(m.aid)); return;
        case 'cancel': this.sql.exec('DELETE FROM requests WHERE fa = ? AND ta = ?', me, String(m.aid)); this.push(me); this.push(String(m.aid)); return;
        case 'remove': {
          const b = String(m.aid);
          this.sql.exec('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', me, b, b, me);
          this.sql.exec('DELETE FROM invites WHERE (ta = ? AND fa = ?) OR (ta = ? AND fa = ?)', me, b, b, me);
          this.push(me); this.push(b); return;
        }
        case 'invite': {
          const b = String(m.aid), room = String(m.room || '').toUpperCase();
          if (!/^[A-Z0-9]{4,6}$/.test(room)) return;
          if (!this.one('SELECT 1 AS x FROM friends WHERE a = ? AND b = ?', me, b)) return send(ws, { t: 'err', msg: 'You can only invite friends.' });
          if (this.limited('inv:' + me + ':' + b + ':' + room, 8000)) return send(ws, { t: 'note', msg: 'Invite already sent.' });
          const at = Date.now();
          this.sql.exec('INSERT OR REPLACE INTO invites (ta, fa, room, at) VALUES (?, ?, ?, ?)', b, me, room, at);
          const to = this.socketsOf(b);
          to.forEach(w => send(w, { t: 'invite', from: this.pub(a), room, at }));
          const f = this.one('SELECT name FROM accounts WHERE aid = ?', b);
          return send(ws, { t: 'note', msg: to.length ? 'Invite sent to ' + f.name + '.' : f.name + ' is offline. They’ll see your invite when they open the game in the next 10 minutes.' });
        }
        case 'block': case 'unblock': {
          const b = typeof m.code === 'string' ? (this.one('SELECT aid FROM accounts WHERE code = ?', m.code.toUpperCase()) || {}).aid : String(m.aid || '');
          if (!b || b === me || !this.one('SELECT 1 AS x FROM accounts WHERE aid = ?', b)) return;
          if (m.t === 'unblock') { this.sql.exec('DELETE FROM blocks WHERE a = ? AND b = ?', me, b); this.push(me); return; }
          if (this.all('SELECT 1 AS x FROM blocks WHERE a = ?', me).length >= 500) return send(ws, { t: 'err', msg: 'Your blocked list is full.' });
          this.sql.exec('INSERT OR IGNORE INTO blocks (a, b, at) VALUES (?, ?, ?)', me, b, Date.now());
          this.sql.exec('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', me, b, b, me);
          this.sql.exec('DELETE FROM requests WHERE (fa = ? AND ta = ?) OR (fa = ? AND ta = ?)', me, b, b, me);
          this.sql.exec('DELETE FROM invites WHERE (ta = ? AND fa = ?) OR (ta = ? AND fa = ?)', me, b, b, me);
          this.push(me); this.push(b); return;
        }
        // Back up stats and the Locker to the account, so a new phone or a reinstall gets them back.
        case 'save': {
          const k = ['stats', 'locker'].includes(m.k) ? m.k : null;
          if (!k || typeof m.v !== 'string' || m.v.length > MAX_SAVE) return send(ws, { t: 'err', msg: 'That backup is too big.' });
          if (this.limited('save:' + me + ':' + k, 4000)) return;
          const at = Date.now();
          this.sql.exec('INSERT OR REPLACE INTO saves (aid, k, v, at) VALUES (?, ?, ?, ?)', me, k, m.v, at);
          return send(ws, { t: 'saved', k, at });
        }
        case 'load': {
          const k = ['stats', 'locker'].includes(m.k) ? m.k : null; if (!k) return;
          const r = this.one('SELECT v, at FROM saves WHERE aid = ? AND k = ?', me, k);
          return send(ws, { t: 'loaded', k, v: r ? r.v : null, at: r ? r.at : 0 });
        }
        case 'seen': this.sql.exec('DELETE FROM invites WHERE ta = ? AND fa = ?', me, String(m.aid)); return;
        case 'signout': {
          if (typeof m.tok === 'string') this.sql.exec('DELETE FROM sessions WHERE th = ?', await sha256(m.tok));
          ws.serializeAttachment({}); this._on = null; send(ws, { t: 'authfail', why: 'signed-out' }); this.pushFriends(me); return;
        }
        case 'delete': return this.deleteAccount(a, ws);
      }
    } catch (e) {
      console.error('social', m.t, e && e.stack || e);
      send(ws, { t: 'err', msg: 'Something went wrong. Try again.' });
    }
  }
  befriend(me, b, ws) {
    const now = Date.now();
    this.sql.exec('DELETE FROM requests WHERE (fa = ? AND ta = ?) OR (fa = ? AND ta = ?)', me, b, b, me);
    this.sql.exec('INSERT OR IGNORE INTO friends (a, b, since) VALUES (?, ?, ?)', me, b, now);
    this.sql.exec('INSERT OR IGNORE INTO friends (a, b, since) VALUES (?, ?, ?)', b, me, now);
    const A = this.one('SELECT name FROM accounts WHERE aid = ?', me), B = this.one('SELECT name FROM accounts WHERE aid = ?', b);
    if (ws && B) send(ws, { t: 'note', msg: 'You and ' + B.name + ' are now friends.' });
    if (A) this.socketsOf(b).forEach(w => send(w, { t: 'note', msg: A.name + ' accepted your friend request.' }));
    this.push(me); this.push(b);
  }
  async deleteAccount(a, ws) {
    if (a.rt && a.aud && appleRevokeOn(this.env)) { try { await appleForm('revoke', this.env, a.aud, { token: a.rt, token_type_hint: 'refresh_token' }); } catch (e) { console.warn('apple revoke', e.message); } }
    const friends = this.all('SELECT b FROM friends WHERE a = ?', a.aid).map(r => r.b);
    const asked = this.all('SELECT fa AS x FROM requests WHERE ta = ? UNION SELECT ta AS x FROM requests WHERE fa = ?', a.aid, a.aid).map(r => r.x);
    this.sql.exec('DELETE FROM friends WHERE a = ? OR b = ?', a.aid, a.aid);
    this.sql.exec('DELETE FROM requests WHERE fa = ? OR ta = ?', a.aid, a.aid);
    this.sql.exec('DELETE FROM invites WHERE fa = ? OR ta = ?', a.aid, a.aid);
    this.sql.exec('DELETE FROM blocks WHERE a = ? OR b = ?', a.aid, a.aid);
    this.sql.exec('DELETE FROM sessions WHERE aid = ?', a.aid);
    this.sql.exec('DELETE FROM saves WHERE aid = ?', a.aid);
    this.sql.exec('DELETE FROM allitems WHERE aid = ?', a.aid);
    this.sql.exec('DELETE FROM accounts WHERE aid = ?', a.aid);
    for (const w of this.socketsOf(a.aid)) { w.serializeAttachment({}); send(w, { t: 'deleted' }); }
    [...new Set(friends.concat(asked))].forEach(b => this.push(b));
  }
  webSocketClose(ws) { this._on = null; const a = this.att(ws); try { ws.close(1000, 'bye'); } catch (e) { } if (a.aid) { ws.serializeAttachment({}); this._on = null; this.pushFriends(a.aid); } }
  webSocketError(ws) { this.webSocketClose(ws); }
}
