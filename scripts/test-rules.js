// Checks the classic rules, one card and one rule at a time: rent (with Houses, Hotels and Double Rent), Nope! back
// and forth, paying with properties, wilds, Swipe and Swap limits, Hostile Takeover, Payday, the 7-card hand limit,
// an empty hand drawing 5, the win, and what each player may see of the others (DE.viewFor).
// usage: node scripts/test-rules.js
const DE = require('../engine.js');
const { D } = DE;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.error('FAIL: ' + msg); } else console.log('ok   ' + msg); };
const ids = pred => D.filter(pred).map(d => d.id);
const prop = (c, k = 0) => ids(d => d.t === 'p' && d.c === c)[k];
const act = (a, k = 0) => ids(d => d.t === 'a' && d.a === a)[k];
const money = v => ids(d => d.t === 'm' && d.v === v);

// A 2- or 3-player game in the play phase with empty hands and tables; player 0 to move.
function table(n = 2) {
  const S = DE.newGame('R', 'h');
  for (let i = 0; i < n; i++) DE.addPlayer(S, 'p' + i, 'P' + i, 0, 0);
  DE.start(S);
  S.ph = 'play'; S.roll = null; S.turn = 0; S.plays = 0; S.dir = 1;
  S.p.forEach(P => { P.h = []; P.b = []; P.s = []; });
  S.deck = D.map(d => d.id); S.disc = [];
  return S;
}
// take a card out of the deck and put it in a hand / bank / on the table
const take = (S, id) => { S.deck = S.deck.filter(x => x !== id); return id; };
const hand = (S, pi, ...xs) => xs.forEach(id => S.p[pi].h.push(take(S, id)));
const bank = (S, pi, ...xs) => xs.forEach(id => S.p[pi].b.push(take(S, id)));
const lay = (S, pi, c, ...xs) => { xs.forEach(id => { take(S, id); S.p[pi].s.push({ c, k: [id], h: null, t: null }); }); DE.normalize(S.p[pi]); };
const setOfC = (P, c) => P.s.find(s => s.c === c);

// ---- rent ----
{
  const S = table(3);
  lay(S, 0, 'gr', prop('gr', 0), prop('gr', 1));
  ok(DE.rentFor(S.p[0], 'gr') === 4, 'rent: two Green properties charge $4M');
  lay(S, 0, 'gr', prop('gr', 2));
  ok(DE.rentFor(S.p[0], 'gr') === 7, 'rent: a full Green set charges $7M');
  hand(S, 0, act('house'), act('hotel'));
  const si = S.p[0].s.findIndex(s => s.c === 'gr');
  ok(DE.apply(S, 0, { k: 'play', id: act('hotel'), si }) !== null, 'build: a Hotel needs a House first');
  ok(DE.apply(S, 0, { k: 'play', id: act('house'), si }) === null && DE.rentFor(S.p[0], 'gr') === 10, 'build: a House adds $3M');
  ok(DE.apply(S, 0, { k: 'play', id: act('hotel'), si }) === null && DE.rentFor(S.p[0], 'gr') === 14, 'build: a Hotel adds $4M more');
  const T = table(2); lay(T, 0, 'rr', ...ids(d => d.t === 'p' && d.c === 'rr')); hand(T, 0, act('house'));
  ok(DE.apply(T, 0, { k: 'play', id: act('house'), si: 0 }) !== null, 'build: no Houses on Transit');
}
{
  const S = table(3);
  lay(S, 0, 'rd', prop('rd', 0), prop('rd', 1));   // $3M
  const rent = ids(d => d.t === 'r' && !d.multi && d.cs.includes('rd'))[0];
  hand(S, 0, rent, act('dbl'));
  ok(DE.apply(S, 0, { k: 'play', id: rent, c: 'rd', dbl: [act('dbl')] }) === null, 'rent: two-colour rent with Double Rent');
  ok(S.pend && S.pend.tg.length === 2 && S.pend.amt === 6 && S.plays === 2, 'rent: everyone owes $6M and it used two plays');
  // player 1 pays with a property, player 2 has nothing
  lay(S, 1, 'gr', prop('gr', 0));
  const w1 = DE.waiting(S).find(w => w.who === 1);
  ok(DE.apply(S, 1, { k: 'ok', tgi: w1.tgi, pay: [] }) !== null, 'pay: you must pay what you can');
  ok(DE.apply(S, 1, { k: 'ok', tgi: w1.tgi, pay: [prop('gr', 0)] }) === null && setOfC(S.p[0], 'gr'), 'pay: a property paid goes to the collector\u2019s table');
  const w2 = DE.waiting(S).find(w => w.who === 2);
  ok(DE.apply(S, 2, { k: 'ok', tgi: w2.tgi, pay: [] }) === null && !S.pend, 'pay: a player with nothing pays nothing');
}
{
  const S = table(2);
  lay(S, 0, 'lb', prop('lb', 0));
  const any = ids(d => d.t === 'r' && d.multi)[0];
  hand(S, 0, any);
  ok(DE.apply(S, 0, { k: 'play', id: any, c: 'lb' }) !== null, 'rent: any-colour rent needs a player to charge');
  ok(DE.apply(S, 0, { k: 'play', id: any, c: 'lb', tp: 1 }) === null && S.pend.tg.length === 1 && S.pend.amt === 1, 'rent: any-colour rent charges one player');
}

// ---- Nope! ----
{
  const S = table(2);
  hand(S, 0, act('debt'), act('no', 0)); hand(S, 1, act('no', 1));
  bank(S, 1, ...money(5).slice(0, 1));
  DE.apply(S, 0, { k: 'play', id: act('debt'), tp: 1 });
  ok(DE.apply(S, 1, { k: 'no', tgi: 0 }) === null, 'nope: the target says Nope!');
  ok(DE.waiting(S)[0].who === 0, 'nope: now the attacker may Nope back');
  ok(DE.apply(S, 0, { k: 'no', tgi: 0 }) === null && DE.waiting(S)[0].who === 1, 'nope: Noped back, the target must answer again');
  ok(DE.apply(S, 1, { k: 'no', tgi: 0 }) !== null, 'nope: no Nope! left in hand, so no Nope');
  ok(DE.apply(S, 1, { k: 'ok', tgi: 0, pay: S.p[1].b.slice() }) === null && DE.bankTotal(S.p[0]) === 5, 'nope: the debt is paid after all');
}

// ---- Swipe, Swap, Hostile Takeover ----
{
  const S = table(2);
  lay(S, 1, 'or', prop('or', 0), prop('or', 1), prop('or', 2)); lay(S, 1, 'pk', prop('pk', 0));
  hand(S, 0, act('sly'), act('swap'), act('brk'));
  ok(DE.apply(S, 0, { k: 'play', id: act('sly'), tp: 1, tc: prop('or', 0) }) !== null, 'swipe: not from a complete set');
  ok(DE.apply(S, 0, { k: 'play', id: act('sly'), tp: 1, tc: prop('pk', 0) }) === null, 'swipe: a loose property can be swiped');
  DE.apply(S, 1, { k: 'ok', tgi: 0 });
  ok(setOfC(S.p[0], 'pk') && !setOfC(S.p[1], 'pk'), 'swipe: the property changes hands');
  ok(DE.apply(S, 0, { k: 'play', id: act('swap'), tp: 1, tc: prop('or', 1), mc: prop('pk', 0) }) !== null, 'swap: not from a complete set');
  S.p[1].s.find(s => s.c === 'or').h = take(S, act('house'));
  ok(DE.apply(S, 0, { k: 'play', id: act('brk'), tp: 1, si: S.p[1].s.findIndex(s => s.c === 'or') }) === null, 'takeover: a complete set can be taken');
  DE.apply(S, 1, { k: 'ok', tgi: 0 });
  const got = setOfC(S.p[0], 'or');
  ok(got && got.k.length === 3 && got.h != null && !setOfC(S.p[1], 'or'), 'takeover: the set moves with its House');
  hand(S, 0, money(3)[0]); DE.apply(S, 0, { k: 'play', id: money(3)[0], as: 'bank' });
  ok(S.plays === 3, 'plays: three cards played (a refused card doesn\u2019t count)');
  hand(S, 0, act('go'));
  ok(DE.apply(S, 0, { k: 'play', id: act('go') }) !== null, 'plays: no fourth play in a turn');
}

// ---- paying when short: Rainbow Wilds go too ----
{
  const [rb1, rb2] = ids(d => d.t === 'w' && d.multi), london = prop('db', 0);
  const on = (P, id) => P.s.some(s => s.k.includes(id));
  // player 0 collects $5M from player 1, whose table is set up by `lay1`; returns the answer to paying `pay`
  const debt = (lay1, pay) => {
    const S = table(2); lay1(S); hand(S, 0, act('debt'));
    DE.apply(S, 0, { k: 'play', id: act('debt'), tp: 1 });
    const w = DE.waiting(S).find(x => x.who === 1);
    return { S, err: DE.apply(S, 1, { k: 'ok', tgi: w.tgi, pay: pay || DE.choosePay(S, 1, 5) }) };
  };
  let r = debt(S => lay(S, 1, 'db', london, rb1));
  ok(r.err === null && !r.S.p[1].s.length && on(r.S.p[0], london) && on(r.S.p[0], rb1), 'short: owing $5M with London and a Rainbow Wild loses both');
  ok(r.S.log.some(e => e.m === 'P1 pays $4M and a Rainbow Wild to P0'), 'short: the log names the Rainbow Wild');
  r = debt(S => { lay(S, 1, 'db', london, rb1); bank(S, 1, money(1)[0]); });
  ok(r.err === null && on(r.S.p[1], rb1) && !on(r.S.p[1], london), 'short: paying exactly $5M keeps the Rainbow Wild');
  r = debt(S => { lay(S, 1, 'db', london, rb1); bank(S, 1, money(5)[0]); });
  ok(r.err === null && on(r.S.p[1], rb1) && on(r.S.p[1], london), 'short: a bank that covers it keeps both');
  r = debt(S => { lay(S, 1, 'gr', rb1); lay(S, 1, 'rd', rb2); });
  ok(r.err === null && !r.S.p[1].s.length && on(r.S.p[0], rb1) && on(r.S.p[0], rb2), 'short: with only Rainbow Wilds, both go');
  r = debt(S => { lay(S, 1, 'db', london, rb1); bank(S, 1, money(1)[0]); }, [london]);
  ok(r.err !== null && on(r.S.p[1], london), 'short: $4M is refused while $5M is there to pay');
  const wild = ids(d => d.t === 'w' && !d.multi && d.cs.includes('db'))[0];
  r = debt(S => lay(S, 1, 'db', london, wild), [london]);
  ok(r.err !== null, 'short: a two-colour wild counts, so London alone is refused');
}

// ---- wilds ----
{
  const S = table(2);
  const w = ids(d => d.t === 'w' && !d.multi && d.cs.includes('rd') && d.cs.includes('ye'))[0];
  hand(S, 0, w);
  ok(DE.apply(S, 0, { k: 'play', id: w, c: 'gr' }) !== null, 'wild: only one of its own colours');
  ok(DE.apply(S, 0, { k: 'play', id: w, c: 'rd' }) === null && setOfC(S.p[0], 'rd'), 'wild: played as Red');
  ok(DE.apply(S, 0, { k: 'move', id: w, c: 'ye' }) === null && setOfC(S.p[0], 'ye') && S.plays === 1, 'wild: moving it is free');
  const rb = ids(d => d.t === 'w' && d.multi)[0];
  ok(DE.payables(S.p[0]).indexOf(rb) < 0 && D[rb].v === 0, 'wild: the rainbow wild has no money value');
}

// ---- Payday, hand limit, empty hand, win ----
{
  const S = table(2);
  hand(S, 0, act('go'));
  const before = S.p[0].h.length;
  DE.apply(S, 0, { k: 'play', id: act('go') });
  ok(S.p[0].h.length === before + 1, 'payday: play it, draw 2');
  for (let k = 0; k < 9; k++) hand(S, 0, money(1).concat(money(2))[k] != null ? money(1).concat(money(2))[k] : S.deck[0]);
  const over = S.p[0].h.length - 7;
  ok(DE.apply(S, 0, { k: 'end' }) !== null, 'hand limit: over 7 cards, you must discard');
  ok(DE.apply(S, 0, { k: 'end', disc: S.p[0].h.slice(0, over) }) === null && S.p[0].h.length === 7, 'hand limit: discard down to 7');
  ok(S.turn === 1 && S.p[1].h.length === 5, 'turn: a player with no cards draws 5');
}
{
  const S = table(2);
  lay(S, 0, 'br', prop('br', 0), prop('br', 1)); lay(S, 0, 'db', prop('db', 0), prop('db', 1)); lay(S, 0, 'ut', prop('ut', 0));
  hand(S, 0, prop('ut', 1));
  DE.apply(S, 0, { k: 'play', id: prop('ut', 1) });
  ok(S.ph === 'over' && S.win === 0, 'win: three complete sets of different colours');
  const T = table(2);
  const wb = ids(d => d.t === 'w' && d.cs.includes('lb') && d.cs.includes('br'))[0];
  lay(T, 0, 'lb', ...ids(d => d.t === 'p' && d.c === 'lb')); lay(T, 0, 'lb', wb, ...ids(d => d.t === 'w' && d.multi));
  ok(DE.fullColors(T.p[0]).length === 1, 'win: two sets of the same colour count once');
}

// ---- what each seat sees ----
{
  const S = table(3);
  hand(S, 0, act('go')); hand(S, 1, act('sly'), act('brk')); bank(S, 2, ...money(10));
  const V = DE.viewFor(S, 0);
  ok(V.p[0].h[0] === act('go'), 'view: my own hand is shown');
  ok(V.p[1].h.length === 2 && V.p[1].h.every(x => x === -1), 'view: another hand shows only how many cards');
  ok(V.deck.length === S.deck.length && V.deck.every(x => x === -1), 'view: the draw pile shows only its size');
  ok(V.p[2].b[0] === money(10)[0], 'view: banks are face up');
  ok(DE.viewFor(S, -1).p.every(P => P.h.every(x => x === -1)), 'view: a spectator sees no hands');
}

console.log(fails ? fails + ' check(s) failed' : 'all rules checks passed');
process.exit(fails ? 1 : 0);
