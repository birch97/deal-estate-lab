// Smoke test for the online backend: node test/smoke.mjs <base url> [--dev]
// Checks health, a two-player room relay with reconnect, Quick Play matchmaking, and the social socket.
// --dev also runs accounts, friends and invites with test sign-ins (needs DEV_AUTH=1, local only), and the owner's
// all-items switch (needs ADMIN_KEY in both .dev.vars and this process).
const base = (process.argv[2] || 'http://127.0.0.1:8787').replace(/\/$/, '');
const dev = process.argv.includes('--dev');
const wsBase = base.replace(/^http/, 'ws');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function sock(path) {
  const ws = new WebSocket(wsBase + path); const inbox = []; const waiters = [];
  ws.addEventListener('message', e => { let m; try { m = JSON.parse(e.data); } catch (x) { m = e.data; } inbox.push(m); waiters.slice().forEach(w => w()); });
  const open = new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  return {
    ws, inbox, open,
    send: o => ws.send(typeof o === 'string' ? o : JSON.stringify(o)),
    wait(pred, ms = 6000) {
      return new Promise(res => {
        const t0 = Date.now(); let w;
        const check = () => { const i = inbox.findIndex(pred); if (i >= 0) { const m = inbox.splice(i, 1)[0]; waiters.splice(waiters.indexOf(w), 1); clearTimeout(to); res(m); } };
        w = check; waiters.push(w); const to = setTimeout(() => { waiters.splice(waiters.indexOf(w), 1); res(null); }, ms); check();
      });
    },
    close: () => ws.close(),
  };
}
const hex = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

const h = await fetch(base + '/health').then(r => r.json()).catch(e => ({ e: String(e) }));
ok(h.ok === true, 'health ' + JSON.stringify(h));

// room relay
{
  const room = hex();
  const a = sock('/room/' + room + '?i=aaaa1'); await a.open;
  ok(!!(await a.wait(m => m.t === 'hi')), 'room: first player gets hi');
  a.send({ t: 'p', d: 'cipher-a' });
  await sleep(150);
  const b = sock('/room/' + room + '?i=bbbb2'); await b.open;
  const hi = await b.wait(m => m.t === 'hi');
  ok(hi && hi.peers.some(p => p.i === 'aaaa1' && p.d === 'cipher-a'), 'room: second player sees the first one\'s presence');
  b.send({ t: 'p', d: 'cipher-b' });
  ok(!!(await a.wait(m => m.t === 'p' && m.i === 'bbbb2' && m.d === 'cipher-b')), 'room: presence relayed');
  a.send('ping'); ok((await a.wait(m => m === 'pong')) === 'pong', 'room: ping/pong');
  // b reconnects with the same id: a must not see a bye
  const b2 = sock('/room/' + room + '?i=bbbb2'); await b2.open; await b2.wait(m => m.t === 'hi');
  b2.send({ t: 'p', d: 'cipher-b2' });
  ok(!!(await a.wait(m => m.t === 'p' && m.d === 'cipher-b2')), 'room: reconnect keeps the seat');
  await sleep(300);
  ok(!a.inbox.some(m => m.t === 'bye'), 'room: no bye on reconnect');
  b2.close();
  ok(!!(await a.wait(m => m.t === 'bye' && m.i === 'bbbb2')), 'room: bye when a player leaves');
  a.close(); b.close();
}

// matchmaking
{
  const x = sock('/match'), y = sock('/match'); await x.open; await y.open;
  x.send({ t: 'search', pid: 'smokex' + Date.now() % 1000, name: 'X', hue: 4, av: 1 });
  ok(!!(await x.wait(m => m.t === 'state' && m.phase === 'search')), 'match: lone player searches');
  y.send({ t: 'search', pid: 'smokey' + Date.now() % 1000, name: 'Y', hue: 40, av: 2 });
  const cx = await x.wait(m => m.t === 'state' && m.phase === 'count');
  ok(cx && cx.players.length === 2 && cx.endsInMs > 4000, 'match: countdown starts with two players');
  const mx = await x.wait(m => m.t === 'match', 17000), my = await y.wait(m => m.t === 'match', 2000);
  ok(mx && my && mx.code === my.code && (h.games ? !mx.host && !my.host && mx.game && my.game && mx.game.gid === my.game.gid : mx.host !== my.host), h.games ? 'match: both sent to the same server game' : 'match: both sent to the same room, one host');
  if (h.games && mx && my && mx.game) {
    // the server runs the game: each player sees only their own hand, moves are checked, nobody can play for anyone else
    const gid = mx.game.gid;
    const bad = sock('/game/' + gid + '?t=forged'); await bad.open.catch(() => { });
    ok(!(await bad.wait(m => m.t === 'st', 1500)), 'game: a made-up seat token is refused');
    try { bad.close(); } catch (e) { }
    const gx = sock('/game/' + gid + '?t=' + mx.game.tok), gy = sock('/game/' + gid + '?t=' + my.game.tok);
    await gx.open; await gy.open;
    const rolled = await gx.wait(m => m.t === 'st' && m.s.ph === 'roll', 4000);
    ok(!!rolled && rolled.s.p.length === 4 && rolled.s.p.filter(P => P.bot).length === 2, 'game: starts with both players and two bots');
    let n = 0, sx = rolled && rolled.s, ny = 100;
    const latest = c => { const l = c.inbox.filter(m => m.t === 'st').pop(); return l ? l.s : null; };
    const sent = new Set();
    for (const t0 = Date.now(); Date.now() - t0 < 20000;) {
      const a = latest(gx) || sx, b = latest(gy);
      if (a) sx = a;
      if (sx && sx.ph === 'play') break;
      [[gx, a, () => ++n], [gy, b, () => ++ny]].forEach(([c, st, num]) => {
        if (!st || !st.roll) return; const key = c === gx ? 'x' : 'y';
        if (st.roll.need.includes(st.seat) && st.roll.r[st.seat] == null && !sent.has(key + st.roll.round)) { sent.add(key + st.roll.round); c.send({ t: 'mv', n: num(), m: { k: 'roll' } }); }
      });
      await sleep(150);
    }
    ok(sx && sx.ph === 'play', 'game: dice decide who goes first');
    if (sx && sx.ph === 'play') {
      const mine = sx.p[sx.seat].h, others = sx.p.filter((_, i) => i !== sx.seat);
      ok(mine.length >= 5 && mine.every(id => id >= 0), 'game: my own hand is visible to me');
      ok(others.every(P => P.h.every(id => id === -1)) && sx.deck.every(id => id === -1), 'game: other hands and the deck are hidden');
      const other = sx.p.findIndex((P, i) => i !== sx.seat && !P.bot);
      gx.send({ t: 'mv', n: ++n, m: { k: 'end' } });
      const e = sx.turn !== sx.seat ? await gx.wait(m => m.t === 'err', 3000) : null;
      ok(sx.turn === sx.seat || (e && /turn/i.test(e.e)), 'game: a move out of turn is refused');
      gy.send({ t: 'quit' });
      const q = await gx.wait(m => m.t === 'st' && m.s.p[other] && m.s.p[other].bot, 4000);
      ok(!!q, 'game: a player who quits is replaced by a bot');
    }
    gx.close(); gy.close();
  }
}

// room: a secret id can't be taken over
if (h.sid) {
  const room = hex();
  const a = sock('/room/' + room + '?s=secretsecretsecret01'); await a.open; const hi = await a.wait(m => m.t === 'hi');
  ok(hi && /^s[a-z0-9]{16}$/.test(hi.me), 'room: secret gives a public id');
  const b = sock('/room/' + room + '?i=' + (hi && hi.me)); await b.open.catch(() => { });
  ok(!(await b.wait(m => m.t === 'hi', 1500)), 'room: nobody can connect with someone else\'s public id');
  try { b.close(); } catch (e) { }
  a.close();
}

// match: players who blocked each other are kept apart
{
  const x = sock('/match'), y = sock('/match'); await x.open; await y.open;
  const n = Date.now() % 1000;
  x.send({ t: 'search', pid: 'smokebx' + n, name: 'Blocker', hue: 0, av: 1, bn: ['Pest'] });
  await x.wait(m => m.t === 'state' && m.phase === 'search');
  y.send({ t: 'search', pid: 'smokeby' + n, name: 'Pest', hue: 40, av: 2 });
  await sleep(1200);
  ok(!x.inbox.some(m => m.t === 'state' && m.phase === 'count') && !y.inbox.some(m => m.phase === 'count'), 'match: blocked players not seated together');
  x.close(); y.close(); await sleep(200);
  const u = sock('/match'), v = sock('/match'); await u.open; await v.open;
  u.send({ t: 'search', pid: 'smokebu' + n, name: 'Ann', hue: 0, av: 1, bp: ['smokebv' + n] });
  await u.wait(m => m.t === 'state' && m.phase === 'search');
  v.send({ t: 'search', pid: 'smokebv' + n, name: 'Renamed', hue: 40, av: 2 });
  await sleep(1200);
  ok(!u.inbox.some(m => m.phase === 'count'), 'match: a block by player id survives a rename');
  u.close(); v.close(); await sleep(200);
}

// social
{
  const s = sock('/social'); await s.open;
  s.send({ t: 'auth', tok: 'nope' });
  ok(!!(await s.wait(m => m.t === 'authfail')), 'social: bad session refused');
  s.send({ t: 'apple', idt: 'a.b.c' });
  ok(!!(await s.wait(m => m.t === 'authfail')), 'social: forged Apple token refused');
  s.send({ t: 'dev', sub: 'x' });
  const d = await s.wait(m => m.t === 'authfail' || m.t === 'authed');
  ok(dev ? d && d.t === 'authed' : d && d.t === 'authfail', dev ? 'social: dev sign-in on (local)' : 'social: dev sign-in is off');
  s.close();
}

if (dev) {
  const tag = Date.now().toString(36);
  const A = sock('/social'), B = sock('/social'); await A.open; await B.open;
  A.send({ t: 'dev', sub: 'alice' + tag, prof: { name: 'Alice', hue: 4, av: 1 } });
  B.send({ t: 'dev', sub: 'bob' + tag, prof: { name: 'Bob', hue: 200, av: 2 } });
  const aa = await A.wait(m => m.t === 'authed'), bb = await B.wait(m => m.t === 'authed');
  ok(aa && aa.tok && aa.me.code.length === 6, 'acct: account created with friend code ' + (aa && aa.me.code));
  A.send({ t: 'add', code: bb.me.code });
  ok(!!(await B.wait(m => m.t === 'state' && m.inReq.some(r => r.name === 'Alice'))), 'friends: request arrives');
  B.send({ t: 'accept', aid: aa.me.aid });
  const st = await A.wait(m => m.t === 'state' && m.friends.some(f => f.name === 'Bob' && f.on));
  ok(!!st, 'friends: accepted and online');
  B.send({ t: 'status', st: 'lobby', room: 'ABCDE' });
  ok(!!(await A.wait(m => m.t === 'state' && m.friends.some(f => f.st === 'lobby' && f.room === 'ABCDE'))), 'friends: lobby status visible');
  B.send({ t: 'status', st: 'game', room: 'GAMEX', g: 'abcdefghijkmnpqrstuv' });
  ok(!!(await A.wait(m => m.t === 'state' && m.friends.some(f => f.st === 'game' && f.room === 'GAMEX' && f.g === 'abcdefghijkmnpqrstuv'))), 'friends: a friend in a game can be watched');
  A.send({ t: 'invite', aid: bb.me.aid, room: 'QWERT' });
  const inv = await B.wait(m => m.t === 'invite');
  ok(inv && inv.room === 'QWERT' && inv.from.name === 'Alice', 'invite: delivered live');
  // session resume
  const A2 = sock('/social'); await A2.open; A2.send({ t: 'auth', tok: aa.tok });
  ok(!!(await A2.wait(m => m.t === 'authed' && m.me.aid === aa.me.aid)), 'acct: session resumes');
  A2.send({ t: 'prof', name: 'Alicia', hue: 10, av: 3 });
  ok(!!(await B.wait(m => m.t === 'state' && m.friends.some(f => f.name === 'Alicia'))), 'acct: profile change reaches friends');
  B.close(); await sleep(300);
  ok(!!(await A.wait(m => m.t === 'state' && m.friends.some(f => f.name === 'Bob' && !f.on))), 'friends: offline after close');
  // offline invite is kept
  A.send({ t: 'invite', aid: bb.me.aid, room: 'ZXCVB' });
  await A.wait(m => m.t === 'note');
  const B2 = sock('/social'); await B2.open; B2.send({ t: 'auth', tok: bb.tok });
  ok(!!(await B2.wait(m => m.t === 'invite' && m.room === 'ZXCVB')), 'invite: held for an offline friend');
  // block: friendship ends, requests from the blocked player look sent but never arrive, unblock works
  const C = sock('/social'); await C.open;
  C.send({ t: 'dev', sub: 'carl' + tag, prof: { name: 'Carl', hue: 100, av: 4 } });
  const cc = await C.wait(m => m.t === 'authed');
  B2.send({ t: 'block', aid: aa.me.aid });
  ok(!!(await B2.wait(m => m.t === 'state' && m.friends.length === 0 && m.blocked.some(x => x.aid === aa.me.aid))), 'block: friendship ended, listed as blocked');
  A.send({ t: 'add', code: bb.me.code });
  await A.wait(m => m.t === 'note' && /request sent/.test(m.msg));
  await sleep(300);
  ok(!B2.inbox.some(m => m.t === 'state' && m.inReq.length), 'block: blocked player\'s request never arrives');
  A.send({ t: 'invite', aid: bb.me.aid, room: 'ROOM1' });
  ok(!!(await A.wait(m => m.t === 'err')), 'block: blocked player can\'t invite');
  B2.send({ t: 'add', code: aa.me.code });
  ok(!!(await B2.wait(m => m.t === 'err' && /Unblock/.test(m.msg))), 'block: blocker told to unblock first');
  B2.send({ t: 'unblock', aid: aa.me.aid });
  ok(!!(await B2.wait(m => m.t === 'state' && m.blocked.length === 0)), 'block: unblocked');
  C.send({ t: 'block', code: aa.me.code });
  ok(!!(await C.wait(m => m.t === 'state' && m.blocked.some(x => x.code === aa.me.code))), 'block: by friend code');
  C.close();
  A.send({ t: 'save', k: 'stats', v: '{"v":1,"g":[1,2,3]}' });
  ok(!!(await A.wait(m => m.t === 'saved' && m.k === 'stats')), 'backup: stats saved to the account');
  A2.send({ t: 'load', k: 'stats' });
  const ld = await A2.wait(m => m.t === 'loaded' && m.k === 'stats');
  ok(ld && ld.v === '{"v":1,"g":[1,2,3]}', 'backup: another device gets them back');
  // the owner's all-items switch
  const key = process.env.ADMIN_KEY || '';
  const items = (k, body) => fetch(base + '/admin/items', { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + k }, body: body && JSON.stringify(body) }).then(async r => ({ s: r.status, j: await r.json() }));
  ok(key.length >= 24, 'admin: ADMIN_KEY is set for the test');
  ok(!('all' in aa.me), 'admin: a new account has no flag');
  ok((await items('wrong', { code: aa.me.code, on: true })).s === 401 && (await items('')).s === 401, 'admin: refused without the right key');
  ok((await items(key, { code: 'zzzzzz', on: true })).s === 404 && (await items(key, { code: aa.me.code })).s === 400, 'admin: unknown code and bad request refused');
  A.inbox.length = 0;
  ok((await items(key, { code: aa.me.code.toLowerCase(), on: true })).j.on === true, 'admin: flag set by friend code');
  ok(!!(await A.wait(m => m.t === 'state' && m.me.all === 1)), 'admin: the player\'s open app hears at once');
  ok((await items(key)).j.players.some(p => p.code === aa.me.code), 'admin: listed');
  A.send({ t: 'prof', name: 'Alice', hue: 11, av: 3, all: 1 }); B2.send({ t: 'prof', name: 'Bobby', hue: 1, av: 1, all: 1 });
  const bs = await B2.wait(m => m.t === 'state' && m.me.name === 'Bobby');
  ok(bs && !bs.me.all, 'admin: a player can\'t flag themselves');
  const A4 = sock('/social'); await A4.open; A4.send({ t: 'auth', tok: aa.tok });
  ok(!!(await A4.wait(m => m.t === 'authed' && m.me.all === 1)), 'admin: the flag is there on the next sign-in'); A4.close();
  A.inbox.length = 0; await items(key, { code: aa.me.code, on: false });
  ok(!!(await A.wait(m => m.t === 'state' && !m.me.all)), 'admin: and can be taken back');
  await items(key, { code: aa.me.code, on: true });
  A.send({ t: 'delete' });
  ok(!!(await A.wait(m => m.t === 'deleted')), 'acct: deleted');
  ok(!!(await B2.wait(m => m.t === 'state' && m.friends.length === 0)), 'acct: gone from friends list');
  ok(!(await items(key)).j.players.some(p => p.code === aa.me.code), 'admin: a deleted account leaves the list');
  const A3 = sock('/social'); await A3.open; A3.send({ t: 'auth', tok: aa.tok });
  ok(!!(await A3.wait(m => m.t === 'authfail')), 'acct: old session dead after delete');
  [A, A2, A3, B2].forEach(s => s.close());
}

console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
