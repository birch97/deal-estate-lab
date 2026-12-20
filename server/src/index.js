/* Deal Estate online backend (Cloudflare Workers + Durable Objects).

   /room/<id>   WebSocket. One Room object per game room. It relays each player's presence to the others.
                The id is a hash the app derives from the room code, and presence arrives already encrypted
                with a key made from the code, so the server never sees room codes, names or moves.
   /match       WebSocket. One Matchmaker object holds the Quick Play queue and runs the countdowns.
   /social      WebSocket. One Social object holds accounts (Sign in with Apple), friends and invites.
   /health      JSON status, used by the deploy smoke test. */
import { DurableObject } from 'cloudflare:workers';

const VERSION = '1';
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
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
    if (p === '/' || p === '/health') return json({ ok: true, service: 'deal-estate', v: VERSION });
    const ws = (req.headers.get('Upgrade') || '').toLowerCase() === 'websocket';
    let m;
    if ((m = /^\/room\/([a-f0-9]{32})$/.exec(p))) {
      if (!ws) return json({ error: 'websocket only' }, 426);
      return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
    }
    if (p === '/match') { if (!ws) return json({ error: 'websocket only' }, 426); return env.MATCH.get(env.MATCH.idFromName('global')).fetch(req); }
    if (p === '/social') { if (!ws) return json({ error: 'websocket only' }, 426); return env.SOCIAL.get(env.SOCIAL.idFromName('global')).fetch(req); }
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
    const i = new URL(req.url).searchParams.get('i') || '';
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
   client -> {t:'search', pid, name, hue, av, fc?, bn?:[names], bc?:[friend codes]}   bn/bc: players this one blocked
   server -> {t:'state', phase:'search'|'count', players:[{pid,name,hue,av}], endsInMs, waiting}
             {t:'match', code, host, ids, hostPid}
   Rules: searchers queue in arrival order, in tables of QP_TABLE. Two players who blocked each other (either way)
   are never put at the same table. A lone player waits. Once a table has two
   humans a countdown runs; each new human restarts it. When it ends, or the table is full, the table is sent to
   a fresh room (the first player hosts and fills empty seats with bots). Closing the socket cancels. */
export class Matchmaker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.q = [];                 // { ws, pid, name, hue, av, t }
    this.dl = new Map();         // leader pid -> { at, ids }
    this.timer = null;
    this.COUNT = Math.min(15, Math.max(5, +env.QP_COUNTDOWN_SEC || 12)) * 1000;
    this.TABLE = Math.min(5, Math.max(2, +env.QP_TABLE || 4));
  }
  async fetch(req) {
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    server.accept();
    let me = null;
    server.addEventListener('message', ev => {
      if (ev.data === 'ping') { send(server, 'pong'); return; }
      const m = parse(ev.data); if (!m) return;
      if (m.t === 'search' && !me && typeof m.pid === 'string' && /^[a-z0-9]{4,24}$/.test(m.pid)) {
        this.q = this.q.filter(e => { if (e.pid === m.pid) { try { e.ws.close(4000, 'replaced'); } catch (x) { } return false; } return true; });
        const list = (v, f) => new Set((Array.isArray(v) ? v : []).slice(0, 200).filter(x => typeof x === 'string').map(f).filter(Boolean));
        me = { ws: server, pid: m.pid, name: cleanName(m.name), hue: cleanHue(m.hue), av: cleanAv(m.av), t: Date.now(), last: '',
          fc: typeof m.fc === 'string' && /^[A-Z0-9]{6}$/.test(m.fc) ? m.fc : '',
          bn: list(m.bn, x => { const n = cleanName(x); return n === 'Player' ? '' : n; }), bc: list(m.bc, x => /^[A-Z0-9]{6}$/.test(x) ? x : '') };
        this.q.push(me); this.step();
      }
    });
    const bye = () => { if (me) { this.q = this.q.filter(e => e !== me); me = null; this.step(); } };
    server.addEventListener('close', bye); server.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }
  step() {
    clearTimeout(this.timer); this.timer = null;
    const now = Date.now(), prof = e => ({ pid: e.pid, name: e.name, hue: e.hue, av: e.av });
    const next = new Map(); let soonest = Infinity;
    for (const g of this.tables()) {
      const lead = g[0].pid, ids = g.map(e => e.pid);
      if (g.length < 2) { g.forEach(e => this.tell(e, { t: 'state', phase: 'search', players: [prof(e)], waiting: this.q.length })); continue; }
      const prev = this.dl.get(lead);
      const added = !prev || ids.some(id => !prev.ids.includes(id));
      const at = added ? now + this.COUNT : prev.at;
      if (g.length >= this.TABLE || now >= at - 50) { this.go(g); return this.step(); }
      next.set(lead, { at, ids }); soonest = Math.min(soonest, at);
      g.forEach(e => this.tell(e, { t: 'state', phase: 'count', players: g.map(prof), endsInMs: at - now }));
    }
    this.dl = next;
    if (soonest < Infinity) this.timer = setTimeout(() => this.step(), Math.max(20, soonest - Date.now()));
  }
  // Seat the queue in arrival order: each player joins the first table with room and nobody they blocked
  // (or who blocked them); otherwise they start a new table.
  tables() {
    const out = [];
    const clash = (a, b) => a.bn.has(b.name) || b.bn.has(a.name) || (b.fc && a.bc.has(b.fc)) || (a.fc && b.bc.has(a.fc));
    for (const e of this.q) {
      const g = out.find(t => t.length < this.TABLE && !t.some(x => clash(x, e)));
      if (g) g.push(e); else out.push([e]);
    }
    return out;
  }
  // resend the countdown only when the group changes or the clock moved (keeps clients in sync, stays quiet)
  tell(e, o) { const k = JSON.stringify([o.phase, (o.players || []).map(p => p.pid), o.endsInMs ? Math.round((Date.now() + o.endsInMs) / 500) : 0]); if (k !== e.last) { e.last = k; send(e.ws, o); } }
  go(g) {
    const code = randId(6, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'), ids = g.map(e => e.pid);
    this.q = this.q.filter(e => !g.includes(e));
    this.dl.delete(g[0].pid);
    g.forEach((e, k) => { send(e.ws, { t: 'match', code, host: k === 0, ids, hostPid: g[0].pid }); const w = e.ws; setTimeout(() => { try { w.close(1000, 'matched'); } catch (x) { } }, 1500); });
  }
}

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
  return { sub: String(pl.sub), aud: pl.aud };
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
        CREATE INDEX IF NOT EXISTS blocks_b ON blocks(b);`);
      let pep = this.sql.exec('SELECT v FROM meta WHERE k = ?', 'pepper').toArray()[0];
      if (!pep) { pep = { v: b64url(crypto.getRandomValues(new Uint8Array(32))) }; this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?)', 'pepper', pep.v); }
      this.pepper = pep.v;
    });
  }
  one(q, ...a) { return this.sql.exec(q, ...a).toArray()[0] || null; }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  att(ws) { try { return ws.deserializeAttachment() || {}; } catch (e) { return {}; } }
  socketsOf(aid) { return this.ctx.getWebSockets().filter(w => w.readyState === 1 && this.att(w).aid === aid); }
  onlineMap() {
    const m = new Map();
    for (const w of this.ctx.getWebSockets()) {
      if (w.readyState !== 1) continue; const a = this.att(w); if (!a.aid) continue;
      const cur = m.get(a.aid), rank = { game: 3, lobby: 2, qp: 1, menu: 0 };
      if (!cur || (rank[a.st] || 0) > (rank[cur.st] || 0)) m.set(a.aid, { st: a.st || 'menu', room: a.room || '' });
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
  me(a) { return { aid: a.aid, code: a.code, name: a.name, hue: a.hue, av: a.av }; }
  stateFor(aid) {
    const a = this.one('SELECT * FROM accounts WHERE aid = ?', aid); if (!a) return null;
    const on = this.onlineMap();
    const friends = this.all('SELECT x.aid, x.code, x.name, x.hue, x.av, x.seen FROM friends f JOIN accounts x ON x.aid = f.b WHERE f.a = ? ORDER BY x.name COLLATE NOCASE', aid)
      .map(x => { const o = on.get(x.aid); return Object.assign(this.pub(x), { code: x.code, on: !!o, st: o ? o.st : '', room: o && o.st === 'lobby' ? o.room : '' }); });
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
    ws.serializeAttachment({ aid: a.aid, st: prev.st || 'menu', room: prev.room || '' });
    this.sql.exec('UPDATE accounts SET seen = ? WHERE aid = ?', Date.now(), a.aid);
    send(ws, { t: 'authed', tok: tok || undefined, fresh: tok ? !!fresh : undefined, me: this.me(a) });
    send(ws, this.stateFor(a.aid));
    // invites that arrived while the app was closed, if still fresh
    const now = Date.now();
    this.sql.exec('DELETE FROM invites WHERE at < ?', now - INVITE_TTL);
    for (const v of this.all('SELECT i.room, i.at, x.aid, x.name, x.hue, x.av FROM invites i JOIN accounts x ON x.aid = i.fa WHERE i.ta = ?', a.aid)) send(ws, { t: 'invite', from: this.pub(v), room: v.room, at: v.at });
    this.pushFriends(a.aid);
  }
  limited(key, ms) { const now = Date.now(), t = this.rate.get(key) || 0; if (now - t < ms) return true; this.rate.set(key, now); if (this.rate.size > 5000) this.rate.clear(); return false; }
  async webSocketMessage(ws, msg) {
    const m = parse(msg); if (!m || typeof m.t !== 'string') return;
    const me = this.att(ws).aid;
    try {
      if (m.t === 'auth') {
        const s = typeof m.tok === 'string' && m.tok.length < 100 ? this.one('SELECT aid FROM sessions WHERE th = ?', await sha256(m.tok)) : null;
        const a = s && this.one('SELECT * FROM accounts WHERE aid = ?', s.aid);
        if (!a) return send(ws, { t: 'authfail', why: 'signed-out' });
        return this.authed(ws, a);
      }
      if (m.t === 'apple') {
        if (this.limited('apple:' + (m.idt || '').slice(-16), 2000)) return;
        let v; try { v = await verifyAppleToken(m.idt, this.env); } catch (e) { return send(ws, { t: 'authfail', why: 'apple: ' + e.message }); }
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
          const room = st === 'lobby' && typeof m.room === 'string' && /^[A-Z0-9]{4,6}$/.test(m.room) ? m.room : '';
          const cur = this.att(ws); if (cur.st === st && (cur.room || '') === room) return;
          ws.serializeAttachment({ aid: me, st, room }); this.pushFriends(me); return;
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
        case 'seen': this.sql.exec('DELETE FROM invites WHERE ta = ? AND fa = ?', me, String(m.aid)); return;
        case 'signout': {
          if (typeof m.tok === 'string') this.sql.exec('DELETE FROM sessions WHERE th = ?', await sha256(m.tok));
          ws.serializeAttachment({}); send(ws, { t: 'authfail', why: 'signed-out' }); this.pushFriends(me); return;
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
    this.sql.exec('DELETE FROM accounts WHERE aid = ?', a.aid);
    for (const w of this.socketsOf(a.aid)) { w.serializeAttachment({}); send(w, { t: 'deleted' }); }
    [...new Set(friends.concat(asked))].forEach(b => this.push(b));
  }
  webSocketClose(ws) { const a = this.att(ws); try { ws.close(1000, 'bye'); } catch (e) { } if (a.aid) { ws.serializeAttachment({}); this.pushFriends(a.aid); } }
  webSocketError(ws) { this.webSocketClose(ws); }
}
