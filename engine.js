/* Deal Estate — rules engine, deck and bots. Pure logic, runs in browser and Node. */
(function (root) {
  'use strict';

  // Each property card is a real world location. `loc` holds the place data so later features
  // (maps, flags, travel themes) can build on it; `names` is derived from it for the deck.
  // `place` names a set that is all one country.
  const COL = {
    br: { n: 'Brown', hex: '#8a5530', sz: 2, r: [1, 2], v: 1, place: 'Portugal', loc: [
      { nm: 'Lisbon', country: 'Portugal', cc: 'PT' }, { nm: 'Porto', country: 'Portugal', cc: 'PT' }] },
    lb: { n: 'Sky', hex: '#63c6ef', sz: 3, r: [1, 2, 3], v: 1, loc: [
      { nm: 'Mexico City', country: 'Mexico', cc: 'MX' }, { nm: 'Buenos Aires', country: 'Argentina', cc: 'AR' }, { nm: 'Rio de Janeiro', country: 'Brazil', cc: 'BR' }] },
    pk: { n: 'Pink', hex: '#e2549a', sz: 3, r: [1, 2, 4], v: 2, loc: [
      { nm: 'Cairo', country: 'Egypt', cc: 'EG' }, { nm: 'Istanbul', country: 'Türkiye', cc: 'TR' }, { nm: 'Marrakesh', country: 'Morocco', cc: 'MA' }] },
    or: { n: 'Orange', hex: '#f08a24', sz: 3, r: [1, 3, 5], v: 2, loc: [
      { nm: 'Sydney', country: 'Australia', cc: 'AU' }, { nm: 'Tokyo', country: 'Japan', cc: 'JP' }, { nm: 'Seoul', country: 'South Korea', cc: 'KR' }] },
    rd: { n: 'Red', hex: '#dc3434', sz: 3, r: [2, 3, 6], v: 3, place: 'Italy', loc: [
      { nm: 'Rome', country: 'Italy', cc: 'IT' }, { nm: 'Milan', country: 'Italy', cc: 'IT' }, { nm: 'Venice', country: 'Italy', cc: 'IT' }] },
    ye: { n: 'Yellow', hex: '#f4cd25', sz: 3, r: [2, 4, 6], v: 3, loc: [
      { nm: 'Paris', country: 'France', cc: 'FR' }, { nm: 'Barcelona', country: 'Spain', cc: 'ES' }, { nm: 'Amsterdam', country: 'Netherlands', cc: 'NL' }] },
    gr: { n: 'Green', hex: '#26985a', sz: 3, r: [2, 4, 7], v: 4, place: 'USA', loc: [
      { nm: 'New York', country: 'USA', cc: 'US' }, { nm: 'Los Angeles', country: 'USA', cc: 'US' }, { nm: 'Chicago', country: 'USA', cc: 'US' }] },
    db: { n: 'Navy', hex: '#2747a8', sz: 2, r: [3, 8], v: 4, loc: [
      { nm: 'London', country: 'United Kingdom', cc: 'GB' }, { nm: 'Dubai', country: 'UAE', cc: 'AE' }] },
    rr: { n: 'Transit', hex: '#33302e', sz: 4, r: [1, 2, 3, 4], v: 2, loc: [
      { nm: 'JFK Airport', country: 'USA', cc: 'US', kind: 'air' }, { nm: 'Channel Tunnel', country: 'UK–France', kind: 'rail' },
      { nm: 'Panama Canal', country: 'Panama', cc: 'PA', kind: 'sea' }, { nm: 'Paris Metro', country: 'France', cc: 'FR', kind: 'metro' }] },
    ut: { n: 'Utility', hex: '#8fc7a0', sz: 2, r: [1, 2], v: 2, loc: [
      { nm: 'Hoover Dam', country: 'USA', cc: 'US' }, { nm: 'Suez Canal', country: 'Egypt', cc: 'EG' }] },
  };
  Object.values(COL).forEach(C => { C.names = C.loc.map(l => l.nm); });
  const CK = Object.keys(COL);
  const NOBUILD = { rr: 1, ut: 1 };

  const ACT = {
    brk: { n: 'Hostile Takeover', v: 5, d: 'Take a complete property set from any player, buildings included.' },
    no: { n: 'Nope!', v: 4, d: 'Cancel an action played against you. Can be Noped back.' },
    sly: { n: 'Swipe', v: 3, d: 'Take one property from any player. Not from a complete set.' },
    swap: { n: 'Swap', v: 3, d: 'Trade one of your properties for one of another player’s. Not from complete sets.' },
    debt: { n: 'Collect Debt', v: 3, d: 'One player of your choice pays you $5M.' },
    bday: { n: 'Party Time!', v: 2, d: 'Every other player pays you $2M.' },
    go: { n: 'Payday', v: 1, d: 'Draw 2 extra cards.' },
    house: { n: 'House', v: 3, d: 'Add to a complete set. Rent +$3M. Not on Transit or Utilities.' },
    hotel: { n: 'Hotel', v: 4, d: 'Add to a complete set that has a House. Rent +$4M.' },
    dbl: { n: 'Double Rent', v: 1, d: 'Play with a Rent card to double the rent. Counts as a play.' },
    // Test cards (not in the classic deck)
    pick: { n: 'Pickpocket', v: 3, d: 'Take one random card from the hand of a player you choose.' },
    hswap: { n: 'Hand Swap', v: 5, d: 'Swap your whole hand with the hand of a player you choose.' },
    skip: { n: 'Skip', v: 4, d: 'The next player loses their next turn. They can Nope it.' },
    rev: { n: 'Reverse', v: 1, d: 'Turn order flips direction. Needs 3 or more players.' },
  };

  // ---------- deck ----------
  // The classic 106: 20 money, 28 properties, 11 property wilds, 13 rent (3 any-color + 2 of each two-color pair)
  // and 34 actions. The four test cards (Pickpocket, Hand Swap, Skip, Reverse) add 9 more, for 115.
  const D = [];
  function add(n, o) { for (let i = 0; i < n; i++) D.push(Object.assign({ id: D.length }, o)); }
  [[1, 6], [2, 5], [3, 3], [4, 3], [5, 2], [10, 1]].forEach(([v, n]) => add(n, { t: 'm', v }));
  CK.forEach(c => COL[c].loc.forEach((l, li) => add(1, { t: 'p', c, v: COL[c].v, nm: l.nm, li })));
  [[['db', 'gr'], 4], [['gr', 'rr'], 4], [['ut', 'rr'], 2], [['lb', 'rr'], 4], [['lb', 'br'], 1], [['pk', 'or'], 2], [['pk', 'or'], 2], [['rd', 'ye'], 3], [['rd', 'ye'], 3]]
    .forEach(([cs, v]) => add(1, { t: 'w', cs, v }));
  add(2, { t: 'w', cs: CK.slice(), v: 0, multi: 1 });
  add(3, { t: 'r', cs: CK.slice(), v: 3, multi: 1 });
  [['gr', 'db'], ['rd', 'ye'], ['pk', 'or'], ['lb', 'br'], ['rr', 'ut']].forEach(cs => add(2, { t: 'r', cs, v: 1 }));
  [['brk', 2], ['no', 3], ['sly', 3], ['swap', 3], ['debt', 3], ['bday', 3], ['go', 10], ['house', 3], ['hotel', 2], ['dbl', 2],
    ['pick', 3], ['hswap', 2], ['skip', 2], ['rev', 2]]
    .forEach(([a, n]) => add(n, { t: 'a', a, v: ACT[a].v }));
  const CLASSIC = 106;
  if (D.length !== CLASSIC + 9) throw new Error('deck size ' + D.length);
  const COPIES = a => D.filter(d => d.t === 'a' && d.a === a).length;

  function cardName(id) {
    const d = D[id];
    if (d.t === 'm') return '$' + d.v + 'M';
    if (d.t === 'p') return d.nm;
    if (d.t === 'w') return d.multi ? 'Rainbow Wild' : COL[d.cs[0]].n + '/' + COL[d.cs[1]].n + ' Wild';
    if (d.t === 'r') return d.multi ? 'Any-color Rent' : COL[d.cs[0]].n + '/' + COL[d.cs[1]].n + ' Rent';
    return ACT[d.a].n;
  }
  // A property as it sits on someone's table, with its colour: "Rome (Red)", or "Red/Yellow Wild (as Red)" for a wild.
  function propName(p, id) {
    const st = p && setOf(p, id), d = D[id];
    if (!st || (d.t !== 'p' && d.t !== 'w')) return cardName(id);
    return cardName(id) + ' (' + (d.t === 'w' ? 'as ' : '') + COL[st.c].n + ')';
  }

  // ---------- helpers ----------
  function shuffle(a, rnd) { rnd = rnd || Math.random; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const isFull = s => s.k.length >= COL[s.c].sz;
  function fullColors(p) { const o = {}; p.s.forEach(s => { if (isFull(s)) o[s.c] = 1; }); return Object.keys(o); }
  function bankTotal(p) { return p.b.reduce((t, id) => t + D[id].v, 0); }
  function setOf(p, id) { return p.s.find(s => s.k.includes(id)); }
  function inFullSet(p, id) { const s = setOf(p, id); return !!(s && isFull(s)); }
  function rentFor(p, c) {
    let best = 0;
    p.s.forEach(s => {
      if (s.c !== c || !s.k.length) return;
      const n = Math.min(s.k.length, COL[c].sz);
      let r = COL[c].r[n - 1];
      if (isFull(s)) { if (s.h != null) r += 3; if (s.t != null) r += 4; }
      best = Math.max(best, r);
    });
    return best;
  }
  function payables(p) {
    const out = p.b.slice();
    p.s.forEach(s => { s.k.forEach(id => { if (D[id].v > 0) out.push(id); }); if (s.h != null) out.push(s.h); if (s.t != null) out.push(s.t); });
    return out;
  }
  function assetTotal(p) { return payables(p).reduce((t, id) => t + D[id].v, 0); }

  // rebuild one player's sets: chunk cards per color into full sets, keep buildings on full ones
  function normalize(p) {
    const byC = {}; const bh = {}; const bt = {};
    p.s.forEach(s => {
      (byC[s.c] = byC[s.c] || []).push(...s.k);
      if (s.h != null) (bh[s.c] = bh[s.c] || []).push(s.h);
      if (s.t != null) (bt[s.c] = bt[s.c] || []).push(s.t);
    });
    const out = [];
    const order = [];
    p.s.forEach(s => { if (!order.includes(s.c)) order.push(s.c); });
    order.forEach(c => {
      const cards = byC[c] || []; const sz = COL[c].sz;
      // non-multi first so a set is anchored by real properties
      cards.sort((a, b) => (D[a].multi ? 1 : 0) - (D[b].multi ? 1 : 0));
      const hs = bh[c] || [], ts = bt[c] || [];
      for (let i = 0; i < cards.length; i += sz) {
        const s = { c, k: cards.slice(i, i + sz), h: null, t: null };
        if (isFull(s) && !NOBUILD[c]) {
          if (hs.length) s.h = hs.shift();
          if (s.h != null && ts.length) s.t = ts.shift();
        }
        out.push(s);
      }
      hs.concat(ts).forEach(id => p.b.push(id)); // orphaned buildings fall to the bank
    });
    p.s = out.filter(s => s.k.length);
  }
  function addProp(p, id, c) { p.s.push({ c, k: [id], h: null, t: null }); normalize(p); }
  function bestColor(p, id) {
    const d = D[id];
    if (d.t === 'p') return d.c;
    let best = d.cs[0], bs = -1;
    d.cs.forEach(c => {
      const have = p.s.filter(s => s.c === c).reduce((t, s) => t + s.k.length, 0);
      const need = COL[c].sz;
      const sc = have >= need ? -1 + have / 10 : have + COL[c].r[Math.min(have, need - 1)] / 10;
      if (sc > bs) { bs = sc; best = c; }
    });
    return best;
  }
  function removeCard(p, id) {
    let i = p.h.indexOf(id); if (i >= 0) { p.h.splice(i, 1); return 'h'; }
    i = p.b.indexOf(id); if (i >= 0) { p.b.splice(i, 1); return 'b'; }
    for (const s of p.s) {
      i = s.k.indexOf(id); if (i >= 0) { s.k.splice(i, 1); return 's'; }
      if (s.h === id) { s.h = null; return 'bh'; }
      if (s.t === id) { s.t = null; return 'bt'; }
    }
    return null;
  }

  // ---------- state ----------
  function newGame(code, host) {
    return { v: 1, code, ph: 'lobby', p: [], deck: [], disc: [], turn: 0, dir: 1, skips: {}, plays: 0, pend: null, log: [], ln: 0, win: -1, ack: {}, host };
  }
  const NAV = 10;
  function freeAvatar(S, want, skip) {
    const used = S.p.filter(p => p !== skip).map(p => p.av);
    want = want | 0;
    if (want >= 0 && want < NAV && !used.includes(want)) return want;
    for (let i = 0; i < NAV; i++) if (!used.includes(i)) return i;
    return 0;
  }
  // lv is a bot's difficulty: 0 Easy, 1 Medium, 2 Hard
  function addPlayer(S, id, n, hu, bot, av, lv) {
    if (S.ph !== 'lobby' || S.p.length >= 5 || S.p.some(p => p.id === id)) return false;
    const P = { id, n: String(n || 'Player').slice(0, 14), hu: hu | 0, av: freeAvatar(S, av == null ? -1 : av), bot: bot ? 1 : 0, away: 0, h: [], b: [], s: [] };
    if (bot) { P.lv = lv == null ? 1 : lv; P.lv = botLevel(P); }
    S.p.push(P);
    return true;
  }
  function log(S, m, pi, k, x) { S.ln++; S.log.push({ n: S.ln, m, p: pi == null ? -1 : pi, k: k || '', x: x == null ? 0 : x }); if (S.log.length > 7) S.log.shift(); }
  function draw(S, pi, n) {
    const p = S.p[pi]; let got = 0;
    for (let i = 0; i < n; i++) {
      if (!S.deck.length) {
        if (!S.disc.length) break;
        S.deck = shuffle(S.disc.splice(0)); log(S, 'Discards shuffled into a new draw pile', -1, 'shuf');
      }
      p.h.push(S.deck.pop()); got++;
    }
    return got;
  }
  function start(S) {
    if (S.ph !== 'lobby' && S.ph !== 'over') return 'Game already running';
    if (S.p.length < 2) return 'Need at least 2 players';
    S.p.forEach(p => { p.h = []; p.b = []; p.s = []; p.k = [0, 0, 0, 0, 0]; });
    S.deck = shuffle(D.map(d => d.id)); S.disc = []; S.pend = null; S.win = -1; S.plays = 0;
    S.gid = Math.random().toString(36).slice(2, 10); S.fp = -1;
    S.ph = 'roll'; S.turn = 0; S.dir = 1; S.skips = {};
    S.roll = { need: S.p.map((_, i) => i), r: {}, round: 1, tie: [] };
    log(S, 'New game! Roll the die to see who goes first', -1, 'start');
    return null;
  }
  function rollDie(S, pi) {
    const R = S.roll;
    if (!R || !R.need.includes(pi)) return 'You don\u2019t need to roll';
    if (R.r[pi] != null) return 'You already rolled';
    const v = 1 + Math.floor(Math.random() * 6);
    R.r[pi] = v;
    log(S, S.p[pi].n + ' rolls a ' + v, pi, 'dice', v);
    if (R.need.every(i => R.r[i] != null)) {
      const hi = Math.max(...R.need.map(i => R.r[i]));
      const top = R.need.filter(i => R.r[i] === hi);
      if (top.length > 1) {
        R.tie = top.slice(); R.prev = Object.assign({}, R.r);
        log(S, 'Tie on ' + hi + '! ' + top.map(i => S.p[i].n).join(' and ') + ' roll again', -1, 'tie', hi);
        R.need = top; R.r = {}; R.round++;
      } else {
        const w = top[0];
        S.p.forEach((p, i) => draw(S, i, 5));
        S.ph = 'play'; S.turn = w; S.roll = null; S.fp = w;
        log(S, S.p[w].n + ' rolled highest and goes first!', w, 'first', hi);
        beginTurn(S);
      }
    }
    return null;
  }
  function rollWaiting(S) { return S.ph === 'roll' && S.roll ? S.roll.need.filter(i => S.roll.r[i] == null) : []; }
  function beginTurn(S) {
    const p = S.p[S.turn]; S.plays = 0; kAdd(S, p, 0, 1);
    const n = draw(S, S.turn, p.h.length ? 2 : 5);
    log(S, p.n + ' draws ' + n, S.turn, 'turn');
  }
  // per-seat stat counters for the profile stats: [turns, collected $M, paid $M, steals, nopes]
  // bot simulations (S._sim) share these arrays with the real game, so they never count
  function kAdd(S, p, i, v) { if (!p || S._sim) return; if (!Array.isArray(p.k)) p.k = [0, 0, 0, 0, 0]; p.k[i] += v; }
  function checkWin(S) {
    if (S.ph !== 'play') return;
    const order = S.p.map((_, i) => (S.turn + i) % S.p.length);
    for (const i of order) if (fullColors(S.p[i]).length >= 3) {
      S.ph = 'over'; S.win = i; S.pend = null; log(S, S.p[i].n + ' wins with three complete sets!', i, 'win'); return;
    }
  }
  function noteComplete(S, pi, before) {
    const after = fullColors(S.p[pi]);
    after.forEach(c => { if (!before.includes(c)) log(S, S.p[pi].n + ' completes the ' + COL[c].n + ' set!', pi, 'set', c); });
  }

  const PEND_WORD = { pay: 'pay', sly: 'Swipe', swap: 'Swap', brk: 'Hostile Takeover', pick: 'Pickpocket', hswap: 'Hand Swap', skip: 'Skip' };

  // ---------- actions ----------
  // returns error string or null; mutates S
  function apply(S, pi, m) {
    if (!m || typeof m !== 'object') return 'Bad move';
    const P = S.p[pi];
    if (!P) return 'Not a player';
    if (S.ph === 'roll') return m.k === 'roll' ? rollDie(S, pi) : 'Roll the die first';
    if (S.ph !== 'play') return 'Game is not running';
    if (m.k === 'no' || m.k === 'ok') return respond(S, pi, m);
    if (S.turn !== pi) return 'Not your turn';
    if (S.pend) return 'Waiting for others to respond';
    const before = fullColors(P);
    let e = null;
    if (m.k === 'play') e = play(S, pi, m);
    else if (m.k === 'move') e = moveWild(S, pi, m);
    else if (m.k === 'end') e = endTurn(S, pi, m);
    else e = 'Unknown move';
    if (!e) { if (S.ph === 'play' && S.turn === pi) noteComplete(S, pi, before); checkWin(S); }
    return e;
  }

  function moveWild(S, pi, m) {
    const P = S.p[pi]; const id = m.id | 0; const d = D[id];
    if (!d || d.t !== 'w') return 'Not a wild card';
    const s = setOf(P, id); if (!s) return 'You don’t have that card on the table';
    if (!d.cs.includes(m.c)) return 'That wild can’t be that color';
    if (s.c === m.c) return null;
    s.k.splice(s.k.indexOf(id), 1);
    P.s.push({ c: m.c, k: [id], h: null, t: null }); normalize(P);
    log(S, P.n + ' moves a wild to ' + COL[m.c].n, pi, 'move');
    return null;
  }

  function endTurn(S, pi, m) {
    const P = S.p[pi];
    const over = P.h.length - 7;
    if (over > 0) {
      const ds = Array.isArray(m.disc) ? m.disc.map(x => x | 0) : [];
      if (ds.length !== over || new Set(ds).size !== over || !ds.every(id => P.h.includes(id))) return 'Discard ' + over + ' card' + (over > 1 ? 's' : '');
      ds.forEach(id => { P.h.splice(P.h.indexOf(id), 1); S.disc.push(id); });
      log(S, P.n + ' discards ' + over, pi, 'disc');
    }
    S.turn = nextSeat(S, S.turn);
    // Skip cards: a skipped player's turn passes straight on. With 2 players that means you go again.
    for (let guard = 0; S.skips && S.skips[S.turn] > 0 && guard < 20; guard++) {
      S.skips[S.turn]--; log(S, S.p[S.turn].n + ' is skipped!', S.turn, 'skipped');
      S.turn = nextSeat(S, S.turn);
    }
    beginTurn(S);
    return null;
  }
  // the seat after `i` in the current direction of play
  function nextSeat(S, i) { const n = S.p.length, d = S.dir === -1 ? -1 : 1; return ((i + d) % n + n) % n; }

  function play(S, pi, m) {
    const P = S.p[pi]; const id = m.id | 0; const d = D[id];
    if (!d || !P.h.includes(id)) return 'That card isn’t in your hand';
    if (S.plays >= 3) return 'No plays left this turn';
    const others = S.p.map((_, i) => i).filter(i => i !== pi);
    const tp = m.tp | 0; const T = S.p[tp];
    const validTarget = () => T && tp !== pi;
    if (m.as === 'bank') {
      if (d.t === 'p' || d.t === 'w') return 'Properties can’t go in the bank';
      P.h.splice(P.h.indexOf(id), 1); P.b.push(id); S.plays++;
      log(S, P.n + ' banks ' + cardName(id) + (d.t === 'm' ? '' : ' as $' + d.v + 'M'), pi, 'bank');
      return null;
    }
    if (d.t === 'm') return 'Money can only be banked';
    if (d.t === 'p' || d.t === 'w') {
      const c = d.t === 'p' ? d.c : m.c;
      if (d.t === 'w' && !d.cs.includes(c)) return 'Pick a color for the wild';
      P.h.splice(P.h.indexOf(id), 1); addProp(P, id, c); S.plays++;
      log(S, P.n + ' plays ' + (d.t === 'p' ? d.nm : 'a wild as ' + COL[c].n), pi, 'prop');
      return null;
    }
    const discard = () => { P.h.splice(P.h.indexOf(id), 1); S.disc.push(id); };
    if (d.t === 'r') {
      const c = m.c; if (!d.cs.includes(c)) return 'Pick a color this rent card covers';
      const base = rentFor(P, c); if (!base) return 'You have no ' + COL[c].n + ' properties';
      let dbl = Array.isArray(m.dbl) ? [...new Set(m.dbl.map(x => x | 0))] : [];
      if (!dbl.every(x => P.h.includes(x) && D[x].t === 'a' && D[x].a === 'dbl')) return 'Bad Double Rent';
      if (S.plays + 1 + dbl.length > 3) return 'Not enough plays left for that';
      if (d.multi && !validTarget()) return 'Pick a player to charge';
      discard(); dbl.forEach(x => { P.h.splice(P.h.indexOf(x), 1); S.disc.push(x); });
      S.plays += 1 + dbl.length;
      const amt = base * Math.pow(2, dbl.length);
      const tg = d.multi ? [tp] : others;
      S.pend = { k: 'pay', by: pi, card: id, amt, c, tg: tg.map(p => ({ p, amt, n: 0, turn: 't', done: 0 })) };
      log(S, P.n + ' charges ' + (d.multi ? T.n : 'everyone') + ' $' + amt + 'M ' + COL[c].n + ' rent' + (dbl.length ? ' (doubled' + (dbl.length > 1 ? ' twice' : '') + ')' : ''), pi, 'rent', amt);
      return null;
    }
    // action cards
    const a = d.a;
    if (a === 'no' || a === 'dbl') return a === 'no' ? 'Nope! is played in response. You can bank it.' : 'Double Rent is played with a Rent card.';
    if (a === 'go') { discard(); S.plays++; draw(S, pi, 2); log(S, P.n + ' plays Payday and draws 2', pi, 'go'); return null; }
    if (a === 'house' || a === 'hotel') {
      const s = P.s[m.si | 0];
      if (!s || !isFull(s) || NOBUILD[s.c]) return 'Pick a complete set (not Transit or Utilities)';
      if (a === 'house' && s.h != null) return 'That set already has a House';
      if (a === 'hotel' && (s.h == null || s.t != null)) return 'A Hotel needs a set with a House and no Hotel';
      P.h.splice(P.h.indexOf(id), 1); if (a === 'house') s.h = id; else s.t = id; S.plays++;
      log(S, P.n + ' builds a ' + ACT[a].n + ' on ' + COL[s.c].n, pi, 'build');
      return null;
    }
    if (a === 'debt') {
      if (!validTarget()) return 'Pick a player';
      discard(); S.plays++;
      S.pend = { k: 'pay', by: pi, card: id, amt: 5, tg: [{ p: tp, amt: 5, n: 0, turn: 't', done: 0 }] };
      log(S, P.n + ' sends a debt collector to ' + T.n + ' for $5M', pi, 'debt', 5);
      return null;
    }
    if (a === 'bday') {
      discard(); S.plays++;
      S.pend = { k: 'pay', by: pi, card: id, amt: 2, tg: others.map(p => ({ p, amt: 2, n: 0, turn: 't', done: 0 })) };
      log(S, P.n + ' throws a party! Everyone pays $2M', pi, 'bday', 2);
      return null;
    }
    if (a === 'sly') {
      if (!validTarget()) return 'Pick a player';
      const tc = m.tc | 0; if (!setOf(T, tc) || inFullSet(T, tc)) return 'Pick a property not in a complete set';
      discard(); S.plays++;
      S.pend = { k: 'sly', by: pi, card: id, tc, tg: [{ p: tp, n: 0, turn: 't', done: 0 }] };
      log(S, P.n + ' tries to Swipe ' + propName(T, tc) + ' from ' + T.n, pi, 'sly');
      return null;
    }
    if (a === 'swap') {
      if (!validTarget()) return 'Pick a player';
      const tc = m.tc | 0, mc = m.mc | 0;
      if (!setOf(T, tc) || inFullSet(T, tc)) return 'Pick their property not in a complete set';
      if (!setOf(P, mc) || inFullSet(P, mc)) return 'Pick your property not in a complete set';
      discard(); S.plays++;
      S.pend = { k: 'swap', by: pi, card: id, tc, mc, tg: [{ p: tp, n: 0, turn: 't', done: 0 }] };
      log(S, P.n + ' offers a Swap: ' + propName(P, mc) + ' for ' + T.n + '’s ' + propName(T, tc), pi, 'swap');
      return null;
    }
    if (a === 'brk') {
      if (!validTarget()) return 'Pick a player';
      const s = T.s[m.si | 0]; if (!s || !isFull(s)) return 'Pick a complete set';
      discard(); S.plays++;
      S.pend = { k: 'brk', by: pi, card: id, key: s.k[0], c: s.c, tg: [{ p: tp, n: 0, turn: 't', done: 0 }] };
      log(S, P.n + ' attempts a Hostile Takeover of ' + T.n + '’s ' + COL[s.c].n + ' set!', pi, 'brk');
      return null;
    }
    if (a === 'pick') {
      if (!validTarget()) return 'Pick a player';
      if (!T.h.length) return T.n + ' has no cards in hand';
      discard(); S.plays++;
      S.pend = { k: 'pick', by: pi, card: id, tg: [{ p: tp, n: 0, turn: 't', done: 0 }] };
      log(S, P.n + ' tries to pickpocket ' + T.n, pi, 'pick');
      return null;
    }
    if (a === 'hswap') {
      if (!validTarget()) return 'Pick a player';
      discard(); S.plays++;
      S.pend = { k: 'hswap', by: pi, card: id, tg: [{ p: tp, n: 0, turn: 't', done: 0 }] };
      log(S, P.n + ' wants to swap hands with ' + T.n + '!', pi, 'hswap');
      return null;
    }
    if (a === 'skip') {
      const nx = nextSeat(S, pi);
      discard(); S.plays++;
      S.pend = { k: 'skip', by: pi, card: id, tg: [{ p: nx, n: 0, turn: 't', done: 0 }] };
      log(S, P.n + ' plays Skip on ' + S.p[nx].n, pi, 'skip');
      return null;
    }
    if (a === 'rev') {
      if (S.p.length < 3) return 'Reverse does nothing with 2 players. You can bank it.';
      discard(); S.plays++; S.dir = S.dir === -1 ? 1 : -1;
      log(S, P.n + ' reverses the turn order! ' + S.p[nextSeat(S, pi)].n + ' is up next', pi, 'rev');
      return null;
    }
    return 'Unknown card';
  }

  // who must answer right now: list of {tgi, who}
  function waiting(S) {
    if (!S.pend) return [];
    return S.pend.tg.map((t, i) => ({ tgi: i, who: t.done ? -1 : (t.turn === 't' ? t.p : S.pend.by), t })).filter(x => x.who >= 0);
  }

  function respond(S, pi, m) {
    const pd = S.pend; if (!pd) return 'Nothing to respond to';
    const i = m.tgi | 0; const t = pd.tg[i];
    if (!t || t.done) return 'Already answered';
    const who = t.turn === 't' ? t.p : pd.by;
    if (who !== pi) return 'Not yours to answer';
    const P = S.p[pi];
    if (m.k === 'no') {
      const nid = P.h.find(id => D[id].t === 'a' && D[id].a === 'no');
      if (nid == null) return 'You have no Nope! card';
      P.h.splice(P.h.indexOf(nid), 1); S.disc.push(nid);
      t.n++; t.turn = t.turn === 't' ? 'a' : 't'; kAdd(S, P, 4, 1);
      log(S, P.n + ' says Nope!' + (t.n > 1 ? ' (again!)' : ''), pi, 'no');
      return null;
    }
    // ok
    if (t.turn === 'a') { t.done = 1; log(S, S.p[pd.by].n + '’s action on ' + S.p[t.p].n + ' is cancelled', t.p, 'cancel'); }
    else {
      const before = fullColors(S.p[pd.by]);
      const e = resolveFor(S, pd, t, m); if (e) return e;
      t.done = 1;
      noteComplete(S, pd.by, before);
    }
    if (pd.tg.every(x => x.done)) S.pend = null;
    checkWin(S);
    return null;
  }

  function resolveFor(S, pd, t, m) {
    const A = S.p[pd.by], T = S.p[t.p];
    if (pd.k === 'pay') {
      const ids = Array.isArray(m.pay) ? [...new Set(m.pay.map(x => x | 0))] : [];
      const pay = payables(T);
      if (!ids.every(id => pay.includes(id))) return 'You can’t pay with that';
      const sum = ids.reduce((s, id) => s + D[id].v, 0);
      const rest = pay.filter(id => !ids.includes(id));
      if (sum < t.amt && rest.length) return 'Pick at least $' + t.amt + 'M';
      // remove buildings first so set integrity is preserved during removal
      ids.forEach(id => {
        const where = removeCard(T, id);
        if (where === 'b' || where === 'bh' || where === 'bt') A.b.push(id);
        else if (where === 's') A.s.push({ c: bestColor(A, id), k: [id], h: null, t: null });
      });
      normalize(T); normalize(A); if (sum) { kAdd(S, A, 1, sum); kAdd(S, T, 2, sum); }
      log(S, T.n + (ids.length ? ' pays $' + sum + 'M to ' + A.n : ' has nothing to pay ' + A.n), t.p, 'paid', pd.by);
      return null;
    }
    if (pd.k === 'sly') {
      if (!setOf(T, pd.tc) || inFullSet(T, pd.tc)) { log(S, 'The Swipe fizzles', t.p, 'cancel'); return null; }
      const c = setOf(T, pd.tc).c, tcN = propName(T, pd.tc); removeCard(T, pd.tc); normalize(T);
      addProp(A, pd.tc, D[pd.tc].cs ? (D[pd.tc].cs.includes(c) ? c : bestColor(A, pd.tc)) : D[pd.tc].c);
      log(S, A.n + ' swipes ' + tcN + ' from ' + T.n, pd.by, 'stole'); kAdd(S, A, 3, 1);
      return null;
    }
    if (pd.k === 'swap') {
      if (!setOf(T, pd.tc) || inFullSet(T, pd.tc) || !setOf(A, pd.mc) || inFullSet(A, pd.mc)) { log(S, 'The Swap fizzles', t.p, 'cancel'); return null; }
      const tcC = setOf(T, pd.tc).c, mcC = setOf(A, pd.mc).c, tcN = propName(T, pd.tc), mcN = propName(A, pd.mc);
      removeCard(T, pd.tc); removeCard(A, pd.mc); normalize(T); normalize(A);
      addProp(A, pd.tc, D[pd.tc].cs ? (D[pd.tc].cs.includes(tcC) ? tcC : bestColor(A, pd.tc)) : D[pd.tc].c);
      addProp(T, pd.mc, D[pd.mc].cs ? (D[pd.mc].cs.includes(mcC) ? mcC : bestColor(T, pd.mc)) : D[pd.mc].c);
      log(S, A.n + ' swaps ' + mcN + ' for ' + T.n + '’s ' + tcN, pd.by, 'stole'); kAdd(S, A, 3, 1);
      return null;
    }
    if (pd.k === 'brk') {
      const si = T.s.findIndex(s => s.k.includes(pd.key) && isFull(s));
      if (si < 0) { log(S, 'The takeover fizzles', t.p, 'cancel'); return null; }
      const s = T.s.splice(si, 1)[0]; A.s.push(s); normalize(A); normalize(T);
      log(S, A.n + ' takes over ' + T.n + '’s ' + COL[s.c].n + ' set!', pd.by, 'stole'); kAdd(S, A, 3, 1);
      return null;
    }
    if (pd.k === 'pick') {
      if (!T.h.length) { log(S, 'The Pickpocket comes up empty', t.p, 'cancel'); return null; }
      if (S._sim) {
        // a simulation can't know which card it would get: the thief gains one unknown card
        T.h.splice(Math.floor(Math.random() * T.h.length), 1); A.hx = (A.hx || 0) + 1; return null;
      }
      const id = T.h.splice(Math.floor(Math.random() * T.h.length), 1)[0]; A.h.push(id);
      log(S, A.n + ' pickpockets a card from ' + T.n, pd.by, 'picked', { c: id, t: t.p }); kAdd(S, A, 3, 1);
      return null;
    }
    if (pd.k === 'hswap') {
      if (S._sim) {
        // in a simulation both players end up holding cards the evaluator can't see
        const a = A.h.length + (A.hx || 0), b = T.h.length + (T.hx || 0);
        A.h = []; T.h = []; A.hx = b; T.hx = a; return null;
      }
      const h = A.h; A.h = T.h; T.h = h;
      log(S, A.n + ' and ' + T.n + ' swap hands!', pd.by, 'hswapped', t.p);
      return null;
    }
    if (pd.k === 'skip') {
      S.skips = S.skips || {}; S.skips[t.p] = (S.skips[t.p] || 0) + 1;
      log(S, T.n + ' will lose their next turn', t.p, 'skipset');
      return null;
    }
    return 'Bad pending';
  }

  // ---------- bots ----------
  function choosePay(S, pi, amt) {
    const P = S.p[pi];
    const bank = P.b.slice();
    const bt = bankTotal(P);
    if (bt >= amt) {
      // best subset of bank minimizing overpay (bank is small)
      if (bank.length <= 14) {
        let best = null, bs = 1e9;
        for (let mask = 1; mask < (1 << bank.length); mask++) {
          let s = 0, c = 0; for (let j = 0; j < bank.length; j++) if (mask & (1 << j)) { s += D[bank[j]].v; c++; }
          if (s >= amt && (s - amt) * 10 + c < bs) { bs = (s - amt) * 10 + c; best = mask; }
        }
        return bank.filter((_, j) => best & (1 << j));
      }
      const sorted = bank.sort((a, b) => D[b].v - D[a].v); const out = []; let s = 0;
      for (const id of sorted) { if (s >= amt) break; out.push(id); s += D[id].v; }
      return out;
    }
    const out = bank.slice(); let s = bt;
    const props = payables(P).filter(id => !bank.includes(id));
    props.sort((a, b) => (inFullSet(P, a) ? 10 : 0) + D[a].v - ((inFullSet(P, b) ? 10 : 0) + D[b].v));
    for (const id of props) { if (s >= amt) break; out.push(id); s += D[id].v; }
    return out;
  }
  function hasNo(P) { return P.h.some(id => D[id].t === 'a' && D[id].a === 'no'); }
  // Easy bot: the original fixed-priority player. Plays every property at once and rarely plans ahead.
  function easyMove(S, pi) {
    const P = S.p[pi];
    if (S.ph === 'roll') return rollWaiting(S).includes(pi) ? { k: 'roll' } : null;
    if (S.ph !== 'play') return null;
    if (S.pend) {
      const w = waiting(S).find(x => x.who === pi); if (!w) return null;
      const pd = S.pend, t = w.t;
      if (t.turn === 't') {
        const big = pd.k === 'brk' || pd.k === 'sly' || pd.k === 'swap' || pd.k === 'hswap' || (pd.k === 'skip' && fullColors(P).length >= 2) || (t.amt >= 4 && assetTotal(P) > 0);
        if (hasNo(P) && big) return { k: 'no', tgi: w.tgi };
        return { k: 'ok', tgi: w.tgi, pay: pd.k === 'pay' ? choosePay(S, pi, t.amt) : [] };
      }
      const worth = pd.k === 'brk' || pd.k === 'hswap' || (pd.k === 'pay' && t.amt >= 4);
      if (hasNo(P) && worth) return { k: 'no', tgi: w.tgi };
      return { k: 'ok', tgi: w.tgi };
    }
    if (S.turn !== pi) return null;
    const hand = P.h.slice();
    const of = (pred) => hand.filter(id => pred(D[id]));
    const act = a => of(d => d.t === 'a' && d.a === a);
    const opp = S.p.map((_, i) => i).filter(i => i !== pi);
    if (S.plays < 3) {
      // 1 payday
      if (act('go').length && hand.length <= 8) return { k: 'play', id: act('go')[0] };
      // 2 takeover
      if (act('brk').length) {
        let best = null, bv = -1;
        opp.forEach(i => S.p[i].s.forEach((s, si) => { if (isFull(s)) { const v = COL[s.c].r[COL[s.c].sz - 1] + (s.h != null ? 3 : 0) + (s.t != null ? 4 : 0) + (fullColors(P).includes(s.c) ? -6 : 0); if (v > bv) { bv = v; best = { tp: i, si }; } } }));
        if (best) return { k: 'play', id: act('brk')[0], tp: best.tp, si: best.si };
      }
      // 2b hand swap: trade a thin hand for a fat one
      if (act('hswap').length) {
        const mine = hand.length - 1, tp = opp.slice().sort((a, b) => S.p[b].h.length - S.p[a].h.length)[0];
        if (tp != null && S.p[tp].h.length >= mine + 3) return { k: 'play', id: act('hswap')[0], tp };
      }
      // 3 properties
      const pr = of(d => d.t === 'p');
      if (pr.length) return { k: 'play', id: pr[0] };
      const wl = of(d => d.t === 'w' && !d.multi);
      if (wl.length) return { k: 'play', id: wl[0], c: bestColor(P, wl[0]) };
      const ml = of(d => d.t === 'w' && d.multi);
      if (ml.length && P.s.some(s => !isFull(s))) {
        const s = P.s.filter(s => !isFull(s)).sort((a, b) => (COL[b.c].sz - b.k.length === 1 ? 10 : 0) - (COL[a.c].sz - a.k.length === 1 ? 10 : 0) + COL[b.c].r[COL[b.c].sz - 1] - COL[a.c].r[COL[a.c].sz - 1])[0];
        return { k: 'play', id: ml[0], c: s.c };
      }
      // 4 buildings
      for (const a of ['hotel', 'house']) if (act(a).length) {
        const si = P.s.findIndex(s => isFull(s) && !NOBUILD[s.c] && (a === 'house' ? s.h == null : s.h != null && s.t == null));
        if (si >= 0) return { k: 'play', id: act(a)[0], si };
      }
      // 5 swipe
      if (act('sly').length) {
        let best = null, bv = -1;
        opp.forEach(i => S.p[i].s.forEach(s => { if (!isFull(s)) s.k.forEach(id => { const mine = P.s.some(x => x.c === s.c && !isFull(x)); const v = D[id].v + (mine ? 5 : 0); if (v > bv) { bv = v; best = { tp: i, tc: id }; } }); }));
        if (best) return { k: 'play', id: act('sly')[0], tp: best.tp, tc: best.tc };
      }
      // 5b pickpocket whoever holds the most cards
      if (act('pick').length) {
        const tp = opp.filter(i => S.p[i].h.length).sort((a, b) => S.p[b].h.length - S.p[a].h.length)[0];
        if (tp != null) return { k: 'play', id: act('pick')[0], tp };
      }
      // 6 rent
      const rents = of(d => d.t === 'r');
      if (rents.length) {
        let best = null, bv = 0;
        rents.forEach(id => D[id].cs.forEach(c => { const r = rentFor(P, c) * (D[id].multi ? 1 : Math.max(1, opp.length * 0.8)); if (r > bv) { bv = r; best = { id, c }; } }));
        if (best && bv >= 2) {
          const m = { k: 'play', id: best.id, c: best.c, dbl: [] };
          const dl = act('dbl');
          if (dl.length && S.plays < 2 && rentFor(P, best.c) >= 3) m.dbl = [dl[0]];
          if (D[best.id].multi) m.tp = opp.slice().sort((a, b) => assetTotal(S.p[b]) - assetTotal(S.p[a]))[0];
          return m;
        }
      }
      // 7 debt / party
      if (act('debt').length) { const tp = opp.slice().sort((a, b) => assetTotal(S.p[b]) - assetTotal(S.p[a]))[0]; if (assetTotal(S.p[tp]) > 0) return { k: 'play', id: act('debt')[0], tp }; }
      if (act('bday').length && opp.some(i => assetTotal(S.p[i]) > 0)) return { k: 'play', id: act('bday')[0] };
      // 8 swap if it completes a set
      if (act('swap').length) {
        const mine = []; P.s.forEach(s => { if (!isFull(s)) s.k.forEach(id => mine.push({ id, c: s.c, need: COL[s.c].sz - s.k.length })); });
        let best = null;
        opp.forEach(i => S.p[i].s.forEach(s => { if (!isFull(s)) s.k.forEach(id => {
          const want = P.s.find(x => x.c === s.c && !isFull(x) && COL[x.c].sz - x.k.length === 1);
          if (want) { const give = mine.filter(x => x.c !== s.c).sort((a, b) => b.need - a.need)[0]; if (give && !best) best = { tp: i, tc: id, mc: give.id }; }
        }); }));
        if (best) return { k: 'play', id: act('swap')[0], tp: best.tp, tc: best.tc, mc: best.mc };
      }
      // 8b skip the next player when they are close to winning; reverse to dodge a leader sitting next to me
      if (act('skip').length && (fullColors(S.p[nextSeat(S, pi)]).length >= 2 || S.p.length === 2)) return { k: 'play', id: act('skip')[0] };
      if (act('rev').length && S.p.length > 2) {
        const n = S.p.length, d = S.dir === -1 ? -1 : 1, after = S.p[((pi + d) % n + n) % n], before = S.p[((pi - d) % n + n) % n];
        if (fullColors(after).length > fullColors(before).length) return { k: 'play', id: act('rev')[0] };
      }
      // 9 bank
      const money = of(d => d.t === 'm').sort((a, b) => D[b].v - D[a].v);
      if (money.length) return { k: 'play', id: money[0], as: 'bank' };
      if (bankTotal(P) < 6) {
        const junk = of(d => (d.t === 'r') || (d.t === 'a' && !['no', 'brk', 'hswap'].includes(d.a))).sort((a, b) => D[b].v - D[a].v);
        if (junk.length) return { k: 'play', id: junk[0], as: 'bank' };
      }
    }
    const over = P.h.length - 7;
    const disc = over > 0 ? P.h.slice().sort((a, b) => keepScore(a) - keepScore(b)).slice(0, over) : [];
    return { k: 'end', disc };
  }
  function keepScore(id) { const d = D[id]; if (d.t === 'p' || d.t === 'w') return 50 + d.v; if (d.t === 'a' && (d.a === 'no' || d.a === 'brk' || d.a === 'hswap')) return 60; return d.v; }

  // ---------- Medium and Hard bots ----------
  // Both score whole positions instead of following a fixed card order. They only use what a person at the
  // table could know: their own hand, everything face up, the discard pile and how many cards each player holds.
  // Medium looks one play ahead. Hard plans its whole turn (up to three plays), holds loose properties back when
  // they are likely to be swiped, keeps cash in the bank as a shield, counts the Nope and steal cards already
  // seen, and goes after whoever is closest to winning.
  const LV = ['Easy', 'Medium', 'Hard'];
  // P.lv is 0, 1 or 2 (names like 'hard' are accepted too). Bots from older saves play Easy; a person who is away gets Medium.
  function botLevel(P) {
    if (!P) return 1;
    let v = P.lv; if (typeof v === 'string') v = LV.findIndex(n => n.toLowerCase() === v.toLowerCase());
    return v != null && v >= 0 ? Math.max(0, Math.min(2, v | 0)) : (P.bot ? 0 : 1);
  }
  const CFG = [null,
    { depth: 1, beam: 1, risk: 0, nopeOdds: 0, lead: 0.45, rest: 0.15, noise: 2.2, hold: 0.62, wild: 0, shield: 6 },
    { depth: 3, beam: 5, risk: 1, nopeOdds: 1, lead: 0.85, rest: 0.3, noise: 0, hold: 0.62, wild: 1, shield: 9 }];

  // Copy only what a simulation needs. The draw pile is left empty so a simulated Payday cannot peek at it.
  function simClone(S) {
    return Object.assign({}, S, {
      p: S.p.map(P => Object.assign({}, P, { h: P.h.slice(), b: P.b.slice(), s: P.s.map(s => ({ c: s.c, k: s.k.slice(), h: s.h, t: s.t })) })),
      deck: [], disc: [], log: [], roll: null, ack: {},
      pend: S.pend ? JSON.parse(JSON.stringify(S.pend)) : null, _adj: S._adj || 0, _sim: 1,
      skips: Object.assign({}, S.skips || {}),
    });
  }
  // a scratch copy of one player's table, for what-if checks
  function tableCopy(P) { return { s: P.s.map(s => ({ c: s.c, k: s.k.slice(), h: s.h, t: s.t })), b: [], h: [] }; }
  const countIn = (ids, pred) => ids.reduce((n, id) => n + (pred(D[id]) ? 1 : 0), 0);
  const isA = a => d => d.t === 'a' && d.a === a;
  // What the bot can infer about hidden cards: how many Nope and steal cards are still unaccounted for.
  function knowledge(S, pi) {
    const P = S.p[pi];
    const pool = S.deck.length + S.p.reduce((n, Q, i) => n + (i === pi ? 0 : Q.h.length), 0);
    const seen = S.disc.concat(P.h);
    return {
      pool: Math.max(1, pool),
      nopes: Math.max(0, COPIES('no') - countIn(seen, isA('no'))),
      steals: Math.max(0, COPIES('sly') + COPIES('swap') - countIn(seen, d => d.t === 'a' && (d.a === 'sly' || d.a === 'swap'))),
      takeovers: Math.max(0, COPIES('brk') - countIn(seen, isA('brk'))),
    };
  }
  // chance that a player holding n hidden cards has at least one of k copies in a pool of size N
  function pHolds(k, n, N) { if (k <= 0 || n <= 0) return 0; let q = 1; for (let i = 0; i < n; i++) q *= Math.max(0, 1 - k / Math.max(1, N - i)); return 1 - q; }

  const FULLV = [0, 26, 62];
  // Value of a player's table. `risk` (0..1) discounts loose properties that an opponent could swipe.
  function tableScore(P, risk) {
    const fc = fullColors(P); if (fc.length >= 3) return 1000;
    let sc = FULLV[fc.length];
    const bestPart = {};
    P.s.forEach(s => {
      const C = COL[s.c];
      if (isFull(s)) { sc += C.r[C.sz - 1] * 0.6 + (s.h != null ? 3 : 0) + (s.t != null ? 4 : 0); return; }
      if (fc.includes(s.c)) { sc += s.k.length * 0.8; return; }
      bestPart[s.c] = Math.max(bestPart[s.c] || 0, s.k.length);
    });
    Object.keys(bestPart).forEach(c => {
      const C = COL[c], n = bestPart[c], need = C.sz - n, ratio = n / C.sz;
      let v = 16 * ratio * ratio + (need === 1 ? 3.5 : 0) + C.r[n - 1] * 0.35;
      sc += v * (1 - risk * (need === 1 ? 1.2 : 0.8));
    });
    return sc;
  }
  function bankVal(b, shield) { return Math.min(b, shield) * 1.15 + Math.max(0, b - shield) * 0.55; }
  // value of one card kept in hand
  function handCardVal(S, pi, id, ctx) {
    const P = S.p[pi], d = D[id], nOpp = S.p.length - 1;
    if (d.t === 'm') return d.v * 0.5;
    if (d.t === 'p' || d.t === 'w') {
      const Q = tableCopy(P);
      const before = tableScore(Q, 0); addProp(Q, id, bestColor(Q, id));
      return Math.max(0.5, (Math.min(tableScore(Q, 0), 200) - before)) * ctx.cfg.hold;
    }
    if (d.t === 'r') {
      let best = 0; d.cs.forEach(c => { best = Math.max(best, rentFor(P, c)); });
      return 0.6 + best * (d.multi ? 1 : nOpp) * 0.35;
    }
    switch (d.a) {
      case 'no': return 5.2;
      case 'brk': return S.p.some((Q, i) => i !== pi && Q.s.some(isFull)) ? 8 : 4;
      case 'sly': return 3; case 'swap': return 2.4; case 'debt': return 2.6;
      case 'bday': return 0.8 + 0.6 * nOpp; case 'go': return 2.2; case 'dbl': return 1.2;
      case 'house': case 'hotel': return P.s.some(s => isFull(s) && !NOBUILD[s.c]) ? 2.2 : 1;
      case 'pick': return S.p.some((Q, i) => i !== pi && Q.h.length) ? 2.6 : 1.4;
      case 'hswap': { let most = 0; S.p.forEach((Q, i) => { if (i !== pi) most = Math.max(most, Q.h.length); }); return 1.5 + Math.max(0, most - P.h.length) * 0.9; }
      case 'skip': return 2.8; case 'rev': return S.p.length > 2 ? 1 : 0.5;
    }
    return d.v * 0.5;
  }
  // Score the position for player `me`. Own hand counts (best 7 cards, since the rest would be discarded).
  function evalState(S, me, ctx) {
    if (S.ph === 'over') return S.win === me ? 1e4 : -1e4;
    const cfg = ctx.cfg, P = S.p[me];
    let mine = tableScore(P, cfg.risk ? ctx.risk : 0) + bankVal(bankTotal(P), cfg.shield);
    const hv = P.h.map(id => handCardVal(S, me, id, ctx)).sort((a, b) => b - a);
    hv.slice(0, 7).forEach(v => { mine += v; });
    // cards a simulation knows are in hand but not which (Pickpocket, Hand Swap), at the value of an average draw
    if (P.hx) mine += Math.min(P.hx, Math.max(0, 7 - Math.min(7, hv.length))) * 2.2;
    const sk = S.skips || {};
    if (sk[me] > 0) mine -= 9 * sk[me];
    const opp = [];
    S.p.forEach((Q, i) => {
      if (i === me) return;
      let v = tableScore(Q, 0) + bankVal(bankTotal(Q), 8) * 0.6 + (Q.h.length + (Q.hx || 0)) * 1.1;
      if (sk[i] > 0) v -= (6 + 0.12 * v) * sk[i]; // a lost turn hurts more the closer they are to winning
      opp.push(v);
    });
    let lead = 0, sum = 0; opp.forEach(v => { lead = Math.max(lead, v); sum += v; });
    const rest = opp.length > 1 ? (sum - lead) / (opp.length - 1) : 0;
    return mine - cfg.lead * lead - cfg.rest * rest + (S._adj || 0);
  }

  // Let pending actions in a simulation play out: targets pay the way a plain player would and never Nope.
  function simResolve(S) {
    for (let guard = 0; S.pend && guard < 12; guard++) {
      const w = waiting(S)[0]; if (!w) { S.pend = null; break; }
      const pay = S.pend.k === 'pay' && w.t.turn === 't' ? choosePay(S, w.who, w.t.amt) : [];
      if (respond(S, w.who, { k: 'ok', tgi: w.tgi, pay })) { S.pend = null; break; }
    }
  }

  // All sensible moves for `pi` right now. Identical cards are tried once.
  function genMoves(S, pi, ctx) {
    const P = S.p[pi], out = [], seen = new Set();
    const opp = S.p.map((_, i) => i).filter(i => i !== pi);
    const push = (sig, m) => { if (!seen.has(sig)) { seen.add(sig); out.push(m); } };
    if (S.plays < 3) P.h.forEach(id => {
      const d = D[id];
      const key = d.t === 'm' ? 'm' + d.v : d.t === 'a' ? 'a' + d.a : d.t === 'r' ? 'r' + d.cs.join('') : 'c' + id;
      if (d.t !== 'p' && d.t !== 'w') push('b' + (d.t === 'm' ? key : 'v' + d.v + key), { k: 'play', id, as: 'bank' });
      if (d.t === 'p') push(key, { k: 'play', id });
      else if (d.t === 'w') {
        const cs = d.multi ? d.cs.filter(c => P.s.some(s => s.c === c && !isFull(s))) : d.cs;
        cs.forEach(c => push(key + c, { k: 'play', id, c }));
      } else if (d.t === 'r') {
        const dl = P.h.filter(x => isA('dbl')(D[x]));
        d.cs.forEach(c => {
          if (!rentFor(P, c)) return;
          for (let nd = 0; nd <= Math.min(dl.length, 2 - S.plays); nd++) {
            (d.multi ? opp : [0]).forEach(tp => { if (!d.multi || assetTotal(S.p[tp]) > 0) push(key + c + nd + '/' + tp, { k: 'play', id, c, dbl: dl.slice(0, nd), tp }); });
          }
        });
      } else if (d.t === 'a') {
        if (d.a === 'go') push(key, { k: 'play', id });
        else if (d.a === 'house' || d.a === 'hotel') P.s.forEach((s, si) => {
          if (isFull(s) && !NOBUILD[s.c] && (d.a === 'house' ? s.h == null : s.h != null && s.t == null)) push(key + si, { k: 'play', id, si });
        });
        else if (d.a === 'debt') opp.forEach(tp => { if (assetTotal(S.p[tp]) > 0) push(key + tp, { k: 'play', id, tp }); });
        else if (d.a === 'bday') { if (opp.some(i => assetTotal(S.p[i]) > 0)) push(key, { k: 'play', id }); }
        else if (d.a === 'pick') opp.forEach(tp => { if (S.p[tp].h.length) push(key + tp, { k: 'play', id, tp }); });
        else if (d.a === 'hswap') opp.forEach(tp => push(key + tp, { k: 'play', id, tp }));
        else if (d.a === 'skip') push(key, { k: 'play', id });
        else if (d.a === 'rev') { if (S.p.length > 2) push(key, { k: 'play', id }); }
        else if (d.a === 'brk') opp.forEach(tp => S.p[tp].s.forEach((s, si) => { if (isFull(s)) push(key + tp + '/' + si, { k: 'play', id, tp, si }); }));
        else if (d.a === 'sly') opp.forEach(tp => S.p[tp].s.forEach(s => { if (!isFull(s)) s.k.forEach(tc => push(key + tc, { k: 'play', id, tp, tc })); }));
        else if (d.a === 'swap') {
          // give away my least useful loose card, take the card that helps me most
          const mineLoose = []; P.s.forEach(s => { if (!isFull(s)) s.k.forEach(mc => mineLoose.push({ mc, w: s.k.length / COL[s.c].sz + D[mc].v / 20 })); });
          mineLoose.sort((a, b) => a.w - b.w);
          const theirs = []; opp.forEach(tp => S.p[tp].s.forEach(s => { if (!isFull(s)) s.k.forEach(tc => {
            const have = P.s.filter(x => x.c === s.c && !isFull(x)).reduce((n, x) => Math.max(n, x.k.length), 0);
            theirs.push({ tp, tc, w: have / COL[s.c].sz + s.k.length / COL[s.c].sz * 0.4 + D[tc].v / 20 });
          }); }));
          theirs.sort((a, b) => b.w - a.w);
          theirs.slice(0, 6).forEach(T => mineLoose.slice(0, 3).forEach(M => push(key + T.tc + '/' + M.mc, { k: 'play', id, tp: T.tp, tc: T.tc, mc: M.mc })));
        }
      }
    });
    // Re-colouring a wild is free: only consider it when it finishes a set, so it can never loop.
    if (ctx.cfg.wild) {
      const nFull = fullColors(P).length;
      P.s.forEach(s => s.k.forEach(id => {
        const d = D[id]; if (d.t !== 'w') return;
        d.cs.forEach(c => {
          if (c === s.c || !P.s.some(x => x.c === c)) return;
          const Q = tableCopy(P);
          const qs = Q.s.find(x => x.k.includes(id)); qs.k.splice(qs.k.indexOf(id), 1); Q.s.push({ c, k: [id], h: null, t: null }); normalize(Q);
          if (fullColors(Q).length > nFull) push('w' + id + c, { k: 'move', id, c });
        });
      }));
    }
    return out;
  }

  // Apply one move to a copy and score it, letting any action it starts resolve.
  function tryMove(S, pi, m, ctx) {
    const c = simClone(S);
    if (apply(c, pi, m)) return null;
    if (m.k === 'play' && D[m.id].t === 'a' && D[m.id].a === 'go') c._adj += 4.4 + (S.plays === 0 ? 0.4 : 0); // two unseen cards
    if (m.k === 'play' && D[m.id].t === 'a' && D[m.id].a === 'rev') {
      // Reverse: worth it when the player who would go next is more of a threat than the one behind me
      const n = S.p.length, d = S.dir === -1 ? -1 : 1, nxt = S.p[((pi + d) % n + n) % n], prv = S.p[((pi - d) % n + n) % n];
      c._adj += (tableScore(nxt, 0) - tableScore(prv, 0)) * 0.12 - 0.6;
    }
    if (c.pend) {
      const tg = c.pend.tg.map(t => t.p);
      let p = 0;
      if (ctx.cfg.nopeOdds && ctx.know.nopes && tg.length === 1) p = pHolds(ctx.know.nopes, S.p[tg[0]].h.length, ctx.know.pool) * 0.85;
      if (p > 0) {
        const cancelled = simClone(c); cancelled.pend = null;
        const vc = evalState(cancelled, pi, ctx);
        simResolve(c);
        const vr = evalState(c, pi, ctx);
        if (c.ph === 'over') return { st: c, v: vr * (1 - p) + vc * p };
        c._adj += p * (vc - vr);
      } else simResolve(c);
    }
    return { st: c, v: evalState(c, pi, ctx) + (ctx.cfg.noise ? (Math.random() - 0.5) * ctx.cfg.noise : 0) };
  }

  // Plan the rest of the turn with a small beam search and return its first move.
  function planTurn(S, pi, ctx) {
    const cfg = ctx.cfg;
    let best = { first: null, v: evalState(simClone(S), pi, ctx) };
    let beam = [{ st: S, first: null }];
    for (let depth = 0; depth < cfg.depth && beam.length; depth++) {
      const next = [];
      for (const node of beam) {
        if (node.st.ph !== 'play') continue;
        for (const m of genMoves(node.st, pi, ctx)) {
          const r = tryMove(node.st, pi, m, ctx); if (!r) continue;
          const n = { st: r.st, first: node.first || m, v: r.v };
          next.push(n);
          if (n.v > best.v + 1e-6) best = n;
        }
      }
      next.sort((a, b) => b.v - a.v); beam = next.slice(0, cfg.beam);
    }
    return best.first;
  }

  // Pay a debt losing as little as possible: try several payment sets and keep the best-scoring one.
  function smartPay(S, pi, amt, ctx) {
    const P = S.p[pi], all = payables(P);
    const total = all.reduce((t, id) => t + D[id].v, 0);
    if (total <= amt) return all;
    const cands = [choosePay(S, pi, amt)];
    // how much each card is worth to me
    const base = tableScore(P, 0);
    const loss = {};
    all.forEach(id => {
      if (P.b.includes(id)) { loss[id] = D[id].v * 1.0; return; }
      const Q = tableCopy(P);
      removeCard(Q, id); normalize(Q);
      loss[id] = Math.max(0.1, base - tableScore(Q, 0));
    });
    const greedy = (order) => {
      const out = []; let s = 0;
      for (const id of order) { if (s >= amt) break; out.push(id); s += D[id].v; }
      // drop anything no longer needed, most valuable first
      out.slice().sort((a, b) => loss[b] - loss[a]).forEach(id => { if (s - D[id].v >= amt) { out.splice(out.indexOf(id), 1); s -= D[id].v; } });
      return out;
    };
    cands.push(greedy(all.slice().sort((a, b) => loss[a] / D[a].v - loss[b] / D[b].v)));
    cands.push(greedy(all.slice().sort((a, b) => loss[a] - loss[b])));
    all.filter(id => D[id].v >= amt).sort((a, b) => loss[a] - loss[b]).slice(0, 3).forEach(id => cands.push([id]));
    let best = cands[0], bv = -Infinity;
    const w = waiting(S).find(x => x.who === pi);
    cands.forEach(pay => {
      const sum = pay.reduce((t, id) => t + D[id].v, 0); if (sum < amt) return;
      let v;
      if (w && S.pend) { const c = simClone(S); if (respond(c, pi, { k: 'ok', tgi: w.tgi, pay })) return; v = evalState(c, pi, ctx); }
      else v = -pay.reduce((t, id) => t + loss[id], 0);
      if (v > bv) { bv = v; best = pay; }
    });
    return best;
  }

  // Answer an action: pay, hand over, or Nope it, whichever leaves the better position.
  function smartRespond(S, pi, w, ctx) {
    const pd = S.pend, t = w.t, P = S.p[pi];
    if (t.turn === 't') {
      const pay = pd.k === 'pay' ? smartPay(S, pi, t.amt, ctx) : [];
      const ok = { k: 'ok', tgi: w.tgi, pay };
      if (!hasNo(P)) return ok;
      const a = simClone(S); respond(a, pi, ok); const vOk = evalState(a, pi, ctx);
      const b = simClone(S); respond(b, pi, { k: 'no', tgi: w.tgi });
      // the attacker may Nope back if they still could hold one
      const back = ctx.cfg.nopeOdds ? pHolds(Math.max(0, ctx.know.nopes - 1), S.p[pd.by].h.length, ctx.know.pool) * 0.7 : 0;
      respond(b, pd.by, { k: 'ok', tgi: w.tgi }); const vNo = evalState(b, pi, ctx);
      const exp = vNo * (1 - back) + Math.min(vOk, evalState(a, pi, ctx) - 5) * back;
      return exp > vOk + 0.5 ? { k: 'no', tgi: w.tgi } : ok;
    }
    // my action was Noped: Nope back if the action is worth more than the card
    if (!hasNo(P)) return { k: 'ok', tgi: w.tgi };
    const a = simClone(S); respond(a, pi, { k: 'ok', tgi: w.tgi }); simResolve(a); const vOk = evalState(a, pi, ctx);
    const b = simClone(S); respond(b, pi, { k: 'no', tgi: w.tgi }); simResolve(b); const vNo = evalState(b, pi, ctx);
    return vNo > vOk + 0.5 ? { k: 'no', tgi: w.tgi } : { k: 'ok', tgi: w.tgi };
  }

  function discardPick(S, pi, ctx) {
    const P = S.p[pi], over = P.h.length - 7; if (over <= 0) return [];
    return P.h.map(id => ({ id, v: handCardVal(S, pi, id, ctx) })).sort((a, b) => a.v - b.v).slice(0, over).map(x => x.id);
  }

  function botMove(S, pi) {
    const P = S.p[pi]; if (!P) return null;
    const lv = botLevel(P);
    if (!lv) return easyMove(S, pi);
    if (S.ph === 'roll') return rollWaiting(S).includes(pi) ? { k: 'roll' } : null;
    if (S.ph !== 'play') return null;
    const know = knowledge(S, pi), cfg = CFG[lv];
    // Chance that an opponent is holding a Swipe or Swap for a loose property left on the table.
    const nOpp = S.p.length - 1, oppHand = S.p.reduce((n, Q, i) => n + (i === pi ? 0 : Q.h.length), 0) / Math.max(1, nOpp);
    const risk = Math.min(0.75, pHolds(know.steals, Math.round(oppHand) + 2, know.pool) * (1 + 0.35 * (nOpp - 1)) * cfg.risk);
    const ctx = { cfg, know, risk };
    if (S.pend) {
      const w = waiting(S).find(x => x.who === pi); if (!w) return null;
      return smartRespond(S, pi, w, ctx);
    }
    if (S.turn !== pi) return null;
    const m = S.plays < 3 || cfg.wild ? planTurn(S, pi, ctx) : null;
    if (m) return m;
    return { k: 'end', disc: discardPick(S, pi, ctx) };
  }

  // What one seat is allowed to see: its own hand, everything face up, and only the size of the draw pile and of
  // everyone else's hand (hidden cards are -1). seat -1 is a spectator. Used by the game server for each player.
  function viewFor(S, seat) {
    const V = JSON.parse(JSON.stringify(S));
    V.p.forEach((P, i) => { if (i !== seat) P.h = P.h.map(() => -1); });
    V.deck = V.deck.map(() => -1);
    const me = seat >= 0 && S.p[seat] ? seat : -9;
    // a pickpocketed card is named only to the thief and the victim
    V.log.forEach(e => { if (e.k === 'picked' && e.x && typeof e.x === 'object' && e.p !== me && e.x.t !== me) e.x = { c: -1, t: e.x.t }; });
    delete V.ack; V.seat = seat;
    return V;
  }
  const API = { COL, CK, ACT, D, NOBUILD, cardName, propName, shuffle, isFull, fullColors, bankTotal, setOf, inFullSet, rentFor, payables, assetTotal, normalize,
    newGame, addPlayer, freeAvatar, NAV, start, apply, waiting, rollWaiting, botMove, nextSeat, CLASSIC, viewFor, choosePay, PEND_WORD, LV, botLevel, easyMove, _CFG: CFG };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DE = API;
})(typeof window !== 'undefined' ? window : globalThis);
