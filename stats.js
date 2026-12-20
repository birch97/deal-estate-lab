/* Deal Estate — player stats: one small record per game, kept on this device, and every number worked out from them.
   Modes are fixed by who sat down when the game started: online (every seat a person), mixed (you, another person
   and at least one bot) and bots (only you and bots). A bot that later takes over a seat never changes the mode.
   Counting rules:
   - someone else leaves: a bot takes the seat, your result counts as normal
   - you leave a running game: 'left', a loss in online and mixed (not in bots)
   - you drop and come back to the same game: nothing changes (the game stays pending until it ends or you start another)
   - the game ends before everyone has had 2 turns: 'nc' (no contest), in history but not in stats
   Edge = wins / fair share, where fair share adds 1/players for every game. 1.00 is average.
   app.js calls STATS.track(S, seatIndex, ctx) on every render and STATS.quit(S) when the player leaves. */
(function () {
  'use strict';
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } } };
  const KEY = 'de-stats', CUR = 'de-stats-cur', MAX = 3000;
  const MODES = ['online', 'mixed', 'bots'];
  const MIN_EDGE = 10, SMALL = 30;

  let DB = null, cur = null;
  function load() {
    if (DB) return DB;
    try { DB = JSON.parse(ls.get(KEY) || 'null'); } catch (e) { DB = null; }
    if (!DB || !Array.isArray(DB.g)) DB = { v: 1, g: [], era: { online: 1, mixed: 1, bots: 1 }, eras: [] };
    if (!DB.era) DB.era = { online: 1, mixed: 1, bots: 1 };
    if (!Array.isArray(DB.eras)) DB.eras = [];
    try { cur = JSON.parse(ls.get(CUR) || 'null'); } catch (e) { cur = null; }
    return DB;
  }
  const save = () => { if (DB.g.length > MAX) DB.g = DB.g.slice(-MAX); ls.set(KEY, JSON.stringify(DB)); };
  const saveCur = () => ls.set(CUR, cur ? JSON.stringify(cur) : null);
  const listeners = new Set();
  const fire = rec => listeners.forEach(f => { try { f(rec); } catch (e) { console.warn(e); } });

  // ---------------- recording ----------------
  function modeOf(S, local) {
    const n = S.p.length, humans = S.p.filter(P => !P.bot || P.left).length;
    if (local || humans <= 1) return { m: 'bots', n, h: 1 };
    return { m: humans === n ? 'online' : 'mixed', n, h: humans };
  }
  function lvOf(S, me) {
    const lv = S.p.filter((P, i) => i !== me && P.bot && !P.left).map(P => window.DE ? DE.botLevel(P) : (P.lv | 0));
    if (!lv.length) return -1;
    const c = [0, 0, 0]; lv.forEach(v => c[v]++); return c.indexOf(Math.max(...c));
  }
  const turnsAll = S => S.p.reduce((t, P) => t + ((P.k && P.k[0]) || 0), 0);
  function standings(S) {
    const D = window.DE;
    const score = P => (D ? D.fullColors(P).length : 0) * 1000 + (D ? D.assetTotal(P) : 0);
    const order = S.p.map((P, i) => i).sort((a, b) => (b === S.win) - (a === S.win) || score(S.p[b]) - score(S.p[a]));
    const place = []; order.forEach((pi, r) => { place[pi] = r + 1; });
    return place;
  }
  function snapshot(S, me, ctx) {
    const P = S.p[me], k = P.k || [0, 0, 0, 0, 0];
    cur.t = k[0]; cur.ri = k[1]; cur.ro = k[2]; cur.st = k[3]; cur.np = k[4];
    cur.ta = turnsAll(S); cur.seen = Date.now();
    if (S.fp >= 0) cur.f = S.fp === me ? 1 : 0;
    const was = {}; (cur.o || []).forEach(o => { if (o.fc) was[o.id] = o.fc; });
    cur.o = S.p.map((Q, i) => i === me ? null : { id: String(Q.id || '').slice(0, 20), n: String(Q.n || '').slice(0, 16), av: Q.av | 0, hu: Q.hu | 0, b: Q.bot && !Q.left ? 1 : 0, l: Q.left ? 1 : 0, lv: Q.bot ? (window.DE ? DE.botLevel(Q) : 1) : -1, fc: (ctx && ctx.fc && !Q.bot ? ctx.fc(Q.id) : '') || was[Q.id] || '' }).filter(Boolean);
  }
  function finish(r, S, me) {
    if (!cur || cur.done) return null;
    const D = window.DE, n = cur.n;
    if (r !== 'win' && r !== 'loss') r = (cur.ta || 0) < 2 * n ? 'nc' : 'left';
    const rec = { id: cur.id, at: Date.now(), d: Math.max(0, Math.round((Date.now() - cur.t0) / 1000)), m: cur.m, n, h: cur.h, lv: cur.lv, r,
      f: cur.f | 0, t: cur.t | 0, ri: cur.ri | 0, ro: cur.ro | 0, st: cur.st | 0, np: cur.np | 0, tb: cur.tb || '', e: load().era[cur.m] || 1, o: cur.o || [] };
    if (S && me >= 0 && (r === 'win' || r === 'loss')) {
      const pl = standings(S); rec.pl = pl[me]; rec.sets = D ? D.fullColors(S.p[me]).length : 0;
      let j = 0; S.p.forEach((Q, i) => { if (i === me) return; if (rec.o[j]) { rec.o[j].p = pl[i]; rec.o[j].l = Q.left ? 1 : rec.o[j].l; } j++; });
    }
    cur.done = 1; saveCur(); cur = null; saveCur();
    if (!DB.g.some(g => g.id === rec.id)) { DB.g.push(rec); save(); fire(rec); }
    return rec;
  }
  // Called on every render while in a game.
  function track(S, me, ctx) {
    load();
    if (!S || me < 0 || !S.gid || !S.p[me]) return;
    if (S.ph !== 'roll' && S.ph !== 'play' && S.ph !== 'over') return;
    if (!cur || cur.id !== S.gid) {
      if (DB.g.some(g => g.id === S.gid)) return;           // already recorded (left, then came back)
      if (S.ph === 'over') return;                           // never saw this game being played
      if (cur && !cur.done) finish('left');                  // a different game started: the old one was abandoned
      const md = modeOf(S, ctx && ctx.local);
      cur = { id: S.gid, t0: Date.now(), m: md.m, n: md.n, h: md.h, lv: lvOf(S, me), tb: S.tb || '' };
    }
    if (cur.done) return;
    const before = cur.ta;
    snapshot(S, me, ctx);
    if (S.ph === 'over' && S.win >= 0) { finish(S.win === me ? 'win' : 'loss', S, me); return; }
    if (before !== cur.ta || !cur.saved) { cur.saved = 1; saveCur(); }
  }
  // The player leaves a running game (or the app found a stale pending game).
  function quit(S) { load(); if (!cur || cur.done) return null; if (S && S.gid !== cur.id) return null; return finish('left'); }
  // At boot: a pending game from before the app closed. If the player isn't back in it shortly, it counts as left.
  function boot(stillIn) {
    load(); if (!cur || cur.done) return;
    setTimeout(() => { if (cur && !cur.done && !stillIn(cur.id)) finish('left'); }, 2 * 60 * 1000);
  }

  // ---------------- views ----------------
  const counts = (g, m) => g.r === 'win' || g.r === 'loss' || (g.r === 'left' && m !== 'bots');
  function quarter(t) { const d = new Date(t); return d.getFullYear() * 4 + Math.floor(d.getMonth() / 3); }
  function seasonName(t) { const d = new Date(t); return 'Q' + (Math.floor(d.getMonth() / 3) + 1) + ' ' + d.getFullYear(); }
  function select(o) {
    load(); o = o || {};
    const now = Date.now(), q = quarter(now);
    return DB.g.filter(g => (!o.mode || o.mode === 'all' || g.m === o.mode)
      && (o.era == null ? (g.e || 1) === (DB.era[g.m] || 1) : (g.e || 1) === o.era)
      && (!o.n || g.n === o.n)
      && (!o.range || o.range === 'all' || (o.range === '30d' ? now - g.at < 30 * 864e5 : quarter(g.at) === q)));
  }
  function edgeOf(list, mode) {
    const c = list.filter(g => counts(g, mode || g.m));
    const wins = c.filter(g => g.r === 'win').length, fair = c.reduce((s, g) => s + 1 / g.n, 0);
    return { games: c.length, wins, fair, edge: c.length >= MIN_EDGE && fair > 0 ? wins / fair : null, small: c.length < SMALL, rate: c.length ? wins / c.length : 0, fairRate: c.length ? fair / c.length : 0 };
  }
  function streaks(list, mode) {
    const c = list.filter(g => counts(g, mode || g.m)).sort((a, b) => a.at - b.at);
    let best = 0, run = 0; c.forEach(g => { run = g.r === 'win' ? run + 1 : 0; best = Math.max(best, run); });
    let now = 0, kind = ''; for (let i = c.length - 1; i >= 0; i--) { const w = c[i].r === 'win'; if (!kind) kind = w ? 'W' : 'L'; if ((kind === 'W') !== w) break; now++; }
    return { best, now, kind };
  }
  function view(o) {
    const list = select(o), mode = o && o.mode;
    const E = edgeOf(list, mode), c = list.filter(g => counts(g, mode || g.m)), wins = c.filter(g => g.r === 'win');
    const per = k => c.length ? c.reduce((s, g) => s + (g[k] || 0), 0) / c.length : 0;
    const bySize = [2, 3, 4, 5].map(n => Object.assign({ n }, edgeOf(c.filter(g => g.n === n), mode))).filter(x => x.games);
    const byLv = [0, 1, 2].map(lv => Object.assign({ lv }, edgeOf(c.filter(g => g.lv === lv), mode), { grid: [2, 3, 4, 5].map(n => { const x = c.filter(g => g.lv === lv && g.n === n); return x.length ? x.filter(g => g.r === 'win').length / x.length : null; }) }));
    const byHumans = [2, 3, 4, 5].map(h => Object.assign({ others: h - 1 }, edgeOf(c.filter(g => g.h === h), mode))).filter(x => x.games);
    const first = c.filter(g => g.f), later = c.filter(g => !g.f);
    const losses = c.filter(g => g.pl > 1), places = [1, 2, 3, 4].map(p => c.filter(g => p < 4 ? g.pl === p : g.pl >= 4).length);
    // Edge per week for the last 12 weeks (null when that week had no games)
    const wk = 7 * 864e5, end = Date.now(), weeks = [];
    for (let i = 11; i >= 0; i--) {
      const lo = end - (i + 1) * wk, hi = end - i * wk;
      const upTo = c.filter(g => g.at < hi); const e = edgeOf(upTo, mode);
      weeks.push({ at: hi, edge: upTo.length >= MIN_EDGE && e.fair ? e.wins / e.fair : null, games: c.filter(g => g.at >= lo && g.at < hi).length });
    }
    return Object.assign(E, { list, wins: E.wins, per: { ri: per('ri'), st: per('st'), np: per('np') }, turnsToWin: wins.length ? wins.reduce((s, g) => s + g.t, 0) / wins.length : 0,
      bySize, byLv, byHumans, first: edgeOf(first, mode), later: edgeOf(later, mode), places, placed: c.filter(g => g.pl).length, losses: losses.length, weeks, streak: streaks(list, mode) });
  }
  function activity(o) {
    const list = select(Object.assign({}, o, { mode: 'all' }));
    const played = list.reduce((s, g) => s + (g.d || 0), 0);
    const days = [...new Set(list.map(g => new Date(g.at).toDateString()))].map(d => new Date(d).getTime()).sort((a, b) => a - b);
    let best = days.length ? 1 : 0, run = 1; for (let i = 1; i < days.length; i++) { const gap = Math.round((days[i] - days[i - 1]) / 864e5); run = gap === 1 ? run + 1 : 1; best = Math.max(best, run); }
    const wk = 7 * 864e5, end = Date.now(), weeks = []; for (let i = 11; i >= 0; i--) weeks.push(list.filter(g => g.at >= end - (i + 1) * wk && g.at < end - i * wk).length);
    return { games: list.filter(g => g.r !== 'nc').length, secs: played, dayStreak: best, byMode: MODES.map(m => ({ m, games: list.filter(g => g.m === m && g.r !== 'nc').length })), weeks };
  }
  function form(mode, k) { return select({ mode }).filter(g => g.r !== 'nc').slice(-(k || 10)); }
  function bests(mode) {
    const list = select({ mode }), c = list.filter(g => counts(g, mode)), wins = c.filter(g => g.r === 'win');
    const by = (arr, f) => arr.reduce((b, g) => (b == null || f(g) > f(b) ? g : b), null);
    const fast = wins.reduce((b, g) => (!b || (g.t && g.t < b.t) ? g : b), null);
    const rent = by(c, g => g.ri), steal = by(c, g => g.st);
    const out = [];
    const st = streaks(list, mode); if (st.best) out.push({ v: st.best, l: 'Longest win streak', s: st.best === 1 ? 'game' : 'games in a row' });
    if (fast && fast.t) out.push({ v: fast.t + ' turns', l: 'Fastest win', s: fast.n + ' players' });
    if (rent && rent.ri) out.push({ v: '$' + rent.ri + 'M', l: 'Most collected', s: 'in one game' });
    if (steal && steal.st) out.push({ v: steal.st, l: 'Most steals', s: 'in one game' });
    if (mode === 'bots') { const hw = wins.filter(g => g.lv === 2).length; out.push({ v: hw, l: 'Wins vs Hard bots', s: 'all time' }); }
    else { const big = wins.filter(g => g.n === 5).length; out.push({ v: big, l: '5-player wins', s: 'the hardest tables' }); }
    const a = activity({}); if (a.dayStreak) out.push({ v: a.dayStreak + (a.dayStreak === 1 ? ' day' : ' days'), l: 'Days in a row', s: 'played' });
    return out;
  }
  // Head to head with people who had a friend code at the table. fcs: friends' codes to keep (others are dropped).
  function rivals(fcs) {
    load(); const keep = fcs ? new Set(fcs) : null, map = new Map();
    DB.g.forEach(g => {
      if (g.m === 'bots' || g.r === 'nc') return;
      (g.o || []).forEach(o => {
        if (!o.fc || o.b || (keep && !keep.has(o.fc))) return;
        const r = map.get(o.fc) || { fc: o.fc, n: o.n, av: o.av, hu: o.hu, games: 0, w: 0, l: 0, last: 0, lastW: '' };
        r.games++; if (g.r === 'win') r.w++; else if (o.p === 1) r.l++;
        if (g.at > r.last) { r.last = g.at; r.n = o.n; r.av = o.av; r.hu = o.hu; }
        map.set(o.fc, r);
      });
    });
    const list = [...map.values()].sort((a, b) => b.games - a.games);
    let nem = null; list.forEach(r => { if (r.games >= 5 && r.l > r.w && (!nem || r.l - r.w > nem.l - nem.w)) nem = r; }); if (nem) nem.nemesis = 1;
    return list;
  }
  function rivalGames(fc) { load(); return DB.g.filter(g => g.m !== 'bots' && g.r !== 'nc' && (g.o || []).some(o => o.fc === fc)).sort((a, b) => b.at - a.at); }
  function history(f) {
    load(); f = f || {};
    return DB.g.filter(g => (!f.mode || f.mode === 'all' || g.m === f.mode) && (!f.wins || g.r === 'win') && (!f.n || g.n === f.n) && (f.bots !== false || g.m !== 'bots')).slice().reverse();
  }
  // Fresh start: the current numbers for these modes become an archived record and the mode starts at zero.
  function freshStart(modes) {
    load(); const now = Date.now();
    modes.forEach(m => {
      const e = DB.era[m] || 1, gs = DB.g.filter(g => g.m === m && (g.e || 1) === e);
      if (!gs.length) return;
      DB.eras.push({ m, e, from: gs[0].at, to: gs[gs.length - 1].at, games: gs.length });
      DB.era[m] = e + 1;
    });
    save();
  }
  function eras(m) { load(); return DB.eras.filter(x => x.m === m); }
  function exportData(kind) {
    load();
    if (kind === 'csv') {
      const head = ['id', 'ended', 'mode', 'players', 'people', 'bot_level', 'result', 'place', 'went_first', 'my_turns', 'collected_m', 'paid_m', 'steals', 'nopes', 'seconds', 'record'];
      const lv = ['easy', 'medium', 'hard'];
      return [head.join(',')].concat(DB.g.map(g => [g.id, new Date(g.at).toISOString(), g.m, g.n, g.h, g.lv >= 0 ? lv[g.lv] : '', g.r, g.pl || '', g.f ? 'yes' : 'no', g.t, g.ri, g.ro, g.st, g.np, g.d, g.e || 1].join(','))).join('\n');
    }
    return JSON.stringify({ app: 'Deal Estate', exported: new Date().toISOString(), games: DB.g, records: DB.eras }, null, 1);
  }
  const pending = () => { load(); return cur && !cur.done ? cur : null; };
  // Account backup: the whole record as a string, and merging a backup from another device into this one.
  // Games are matched by id and time, so merging twice never counts a game twice.
  const dump = () => JSON.stringify(load());
  function merge(str) {
    let o = null; try { o = JSON.parse(str); } catch (e) { return 0; }
    if (!o || !Array.isArray(o.g)) return 0;
    load(); const have = new Set(DB.g.map(g => g.id + '@' + g.at)); let n = 0;
    o.g.forEach(g => { if (g && g.id && g.at && !have.has(g.id + '@' + g.at)) { DB.g.push(g); have.add(g.id + '@' + g.at); n++; } });
    if (Array.isArray(o.eras)) { const he = new Set(DB.eras.map(e => JSON.stringify(e))); o.eras.forEach(e => { if (!he.has(JSON.stringify(e))) DB.eras.push(e); }); }
    if (o.era) MODES.forEach(m => { DB.era[m] = Math.max(DB.era[m] || 1, o.era[m] || 1); });
    if (n) { DB.g.sort((a, b) => a.at - b.at); save(); fire(null); }
    return n;
  }

  window.STATS = { MODES, MIN_EDGE, SMALL, dump, merge, track, quit, boot, pending, view, activity, form, bests, rivals, rivalGames, history, freshStart, eras, exportData, seasonName,
    era: m => (load().era[m] || 1), all: () => load().g, on: f => { listeners.add(f); return () => listeners.delete(f); } };
})();
