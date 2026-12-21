/* Deal Estate — the Profile: opened from the avatar at the top left of the title screen.
   Pages: home, stats (All / Online / Mixed / Bots), match history, records & rivals (and a friend's card), settings,
   stats & data. Numbers come from STATS (stats.js). app.js owns the player, the settings it already had and the
   Friends and Locker tabs, and passes hooks in PROFILE.init. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  let H = null;
  const root = () => $('#profile');
  const ST = { stack: ['home'], tab: 'online', range: 'all', n: 0, era: null, hist: { mode: 'all', wins: false, n: 0, more: 0 }, recMode: 'online', rival: null, fresh: new Set(), homeMode: null, code: '', codeMsg: null, codeBusy: false };
  const MN = { online: 'Online', mixed: 'Mixed', bots: 'Bots', all: 'All' };
  const LVN = ['Easy', 'Medium', 'Hard'];
  const edge = e => e == null ? '\u2014' : e.toFixed(2) + '\u00d7';
  const pct = x => Math.round(x * 100) + '%';
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const md = m => `<span class="pf-md ${m}">${MN[m]}</span>`;
  const ic = {
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 20V11M12 20V4M19 20v-6"/></svg>',
    hist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    cup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M8 4h8v4a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 12v4M8.5 20h7l-1-4h-5z"/></svg>',
    fr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.8a3.3 3.3 0 0 1 0 6.4M18.5 14.8c1.6.8 2.7 2.5 3 5.2"/></svg>',
    lk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M12 3v18"/></svg>',
    set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
    rules: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M12 6.5C10 5 7 4.5 3.5 4.5v13c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-13C17 4.5 14 5 12 6.5zM12 6.5v13"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".7" fill="currentColor"/></svg>',
  };

  // ---------------- small pieces ----------------
  const bar = (title, home) => `<div class="pf-bar">${home ? '<button class="pf-x" data-act="close" aria-label="Close">&#10005;</button>' : '<button class="pf-x" data-act="back" aria-label="Back">&#8249;</button>'}<h2>${title}</h2>${home ? `<button class="pf-ic" data-go="settings" aria-label="Settings">${ic.gear}</button>` : ''}</div>`;
  const seg = (items, on, act) => `<div class="pf-seg" role="tablist">${items.map(([v, l]) => `<button type="button" role="tab" data-${act}="${v}" aria-selected="${v === on}">${l}</button>`).join('')}</div>`;
  const chips = (items, act) => `<div class="pf-chips">${items.map(([v, l, on]) => `<button type="button" data-${act}="${v}" aria-pressed="${!!on}">${l}</button>`).join('')}</div>`;
  const tiles = (arr, cls) => `<div class="pf-tiles ${cls || ''}">${arr.map(([v, l, g]) => `<div class="pf-tile${g ? ' g' : ''}"><b>${v}</b><small>${l}</small></div>`).join('')}</div>`;
  const h3 = (t, em) => `<h3 class="pf-h3">${t}${em ? `<em>${em}</em>` : ''}</h3>`;
  const row = (o) => `<button type="button" class="pf-li" ${o.go ? `data-go="${o.go}"` : ''} ${o.act ? `data-act="${o.act}"` : ''}>${o.icon ? `<span class="gl">${o.icon}</span>` : ''}<span class="t">${o.t}${o.s ? `<small>${o.s}</small>` : ''}</span><span class="v">${o.v || ''}</span><span class="chev">&rsaquo;</span></button>`;
  const tg = (k, on, t, s) => `<div class="pf-li nc"><span class="t">${t}${s ? `<small>${s}</small>` : ''}</span><button type="button" class="pf-tg" role="switch" aria-checked="${!!on}" data-tg="${k}" aria-label="${esc(t)}"></button></div>`;
  const mini = (k, opts, on, t, s) => `<div class="pf-li nc"><span class="t">${t}${s ? `<small>${s}</small>` : ''}</span><span class="pf-mini" role="group" aria-label="${esc(t)}">${opts.map(([v, l]) => `<button type="button" data-mini="${k}" data-v="${v}" aria-pressed="${String(v) === String(on)}">${l}</button>`).join('')}</span></div>`;
  const resTag = r => `<span class="pf-res ${r}">${{ win: 'WIN', loss: 'LOSS', left: 'LEFT', nc: 'NO CONTEST' }[r]}</span>`;
  const avi = (av, hu, sz) => `<img class="pf-av" alt="" src="${H.avImg(av | 0)}" style="width:${sz}px;height:${sz}px;border-color:${H.hsl(hu | 0)}">`;
  const empty = t => `<div class="pf-empty">${t}</div>`;

  function formStrip(list) {
    if (!list.length) return empty('No games yet. Play one and it shows up here.');
    return `<div class="pf-form" aria-label="Last ${list.length} games, newest on the right">${list.map(g => g.r === 'win' ? '<i class="w">W</i>' : g.r === 'left' ? '<i class="x">LEFT</i>' : '<i class="l">L</i>').join('')}</div>`;
  }
  function edgeLine(weeks) {
    const pts = weeks.map((w, i) => ({ i, e: w.edge })).filter(p => p.e != null);
    if (pts.length < 2) return '';
    const W = 340, Ht = 120, x0 = 34, lo = 0.25, hi = Math.max(1.75, ...pts.map(p => p.e)) , y = e => 8 + (1 - (Math.min(e, hi) - lo) / (hi - lo)) * 92, x = i => x0 + i * ((W - x0 - 10) / 11);
    const last = pts[pts.length - 1];
    const mon = weeks.map((w, i) => ({ i, m: new Date(w.at).toLocaleString(undefined, { month: 'short' }) })).filter((w, i, a) => i === 0 || w.m !== a[i - 1].m);
    return `<svg class="pf-line" viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Edge over the last 12 weeks, now ${edge(last.e)}">
      <g class="ax"><text x="0" y="${y(1) + 4}">1.0\u00d7</text><text x="0" y="${y(hi) + 8}">${hi.toFixed(1)}\u00d7</text></g>
      <line x1="${x0}" x2="${W}" y1="${y(1)}" y2="${y(1)}" class="fair"/><text class="ax" x="${x0 + 2}" y="${y(1) + 13}">fair share</text>
      <polyline points="${pts.map(p => x(p.i) + ',' + y(p.e)).join(' ')}"/>
      <circle cx="${x(last.i)}" cy="${y(last.e)}" r="5"/>
      <text class="now" x="${Math.min(x(last.i), W - 8)}" y="${Math.max(14, y(last.e) - 10)}" text-anchor="end">${edge(last.e)} now</text>
      <g class="ax">${mon.map(m => `<text x="${x(m.i)}" y="${Ht - 2}">${m.m}</text>`).join('')}</g></svg>`;
  }
  function sizeRows(bySize) {
    return bySize.map(r => { const f = 1 / r.n, good = r.edge == null || r.edge >= 1; return `<button type="button" class="pf-box pf-size" data-size="${r.n}">
      <div class="top"><b>${r.n} players</b><span>${plural(r.games, 'game')} &middot; ${plural(r.wins, 'win')}</span><b class="e${good ? ' g' : ''}">${edge(r.edge)}</b></div>
      <div class="track"><i class="fill${good ? '' : ' lo'}" style="width:${Math.min(100, r.rate * 100)}%"></i><i class="tick" style="left:${f * 100}%"></i></div>
      <div class="cap"><span>win rate <b>${pct(r.rate)}</b></span><span>fair share ${pct(f)}</span></div></button>`; }).join('');
  }
  function hero(v) {
    const big = edge(v.edge);
    const line = v.edge == null ? `${plural(v.games, 'game')} so far. Edge shows after ${STATS.MIN_EDGE} games.`
      : `You won <b>${v.wins}</b> ${v.wins === 1 ? 'game' : 'games'}. Your fair share was <b>${v.fair.toFixed(1)}</b>.<br>${v.edge >= 1 ? `That\u2019s ${Math.round((v.edge - 1) * 100)}% more wins than an average player.` : `That\u2019s ${Math.round((1 - v.edge) * 100)}% fewer wins than an average player.`}`;
    return `<div class="pf-box pf-hero"><div class="lbl">Edge${v.edge != null && v.small ? ' <i class="sm" title="Small sample">&#9679; small sample</i>' : ''}</div><div class="big">${big}</div><p>${line}</p>
      <div class="sub"><span>Win rate <b>${pct(v.rate)}</b></span><span>Fair share <b>${pct(v.fairRate)}</b></span><span>Games <b>${v.games}</b></span></div></div>`;
  }

  // ---------------- pages ----------------
  function leadMode() {
    const p = ls.get('de-stats-lead') || 'online';
    if (p !== 'most') return p;
    const a = STATS.activity({}).byMode.sort((x, y) => y.games - x.games); return a[0] && a[0].games ? a[0].m : 'online';
  }
  function pageHome() {
    const me = H.me(), m = ST.homeMode || leadMode(), v = STATS.view({ mode: m }), fc = H.fc(), fb = H.friendBadge();
    const st = v.streak.now ? v.streak.kind + v.streak.now : '\u2014';
    return bar('Profile', true) + `<div class="pf-pad"><div class="pf-box pf-id">${avi(me.av, me.hue, 84)}<div class="nm"><b>${esc(me.name || 'Player')}</b>
      <small>${fc ? `Friend code <span>${esc(fc)}</span>` : 'Sign in on the Friends tab to get a friend code'}</small>
      <div class="pf-row"><span class="pf-md ok">Saved on this device</span><button type="button" class="pf-md gold" data-act="locker">Edit look</button></div></div></div></div>
      <h3 class="pf-h3">Your numbers<button type="button" class="pf-em" data-act="homemode" aria-label="Switch mode">${MN[m]} &middot; all time &#9662;</button></h3>
      ${tiles([[v.games, 'Games'], [v.wins, 'Wins'], [edge(v.edge), 'Edge', 1], [st, 'Streak']])}
      ${h3('Last 10 games', 'newest on the right')}<div class="pf-pad">${formStrip(STATS.form(m, 10))}</div>
      <div class="pf-list" style="margin-top:14px">
      ${row({ go: 'stats', icon: ic.stats, t: 'Stats', v: 'Online, Mixed, Bots' })}
      ${row({ go: 'history', icon: ic.hist, t: 'Match history', v: plural(STATS.history({}).length, 'game') })}
      ${row({ go: 'records', icon: ic.cup, t: 'Records &amp; rivals' })}
      ${row({ act: 'friends', icon: ic.fr, t: 'Friends', v: fb ? `<span class="pf-badge">${fb}</span>` : '' })}
      ${row({ act: 'locker', icon: ic.lk, t: 'Locker', v: 'look, emotes, table' })}
      ${row({ go: 'settings', icon: ic.set, t: 'Settings' })}
      ${row({ act: 'rules', icon: ic.rules, t: 'How to play' })}
      ${row({ act: 'info', icon: ic.info, t: 'Help &amp; privacy' })}</div>`;
  }

  function pageStats() {
    const t = ST.tab;
    let h = bar('Stats') + seg([['all', 'All'], ['online', 'Online'], ['mixed', 'Mixed'], ['bots', 'Bots']], t, 'tab');
    const rng = [['30d', 'Last 30 days', ST.range === '30d'], ['season', STATS.seasonName(Date.now()), ST.range === 'season'], ['all', 'All time', ST.range === 'all']];
    if (t === 'all') {
      h += chips(rng, 'range');
      const a = STATS.activity({ range: ST.range }); const tot = a.byMode.reduce((s, x) => s + x.games, 0);
      if (!tot) return h + empty('No games in this time range yet.');
      const hrs = a.secs >= 3600 ? Math.round(a.secs / 3600) + 'h' : Math.max(1, Math.round(a.secs / 60)) + 'm';
      h += `<div style="height:12px"></div>` + tiles([[tot, 'Games'], [hrs, 'Played'], [a.dayStreak + (a.dayStreak === 1 ? ' day' : ' days'), 'Best streak']], 't3');
      h += h3('Where you play', 'games') + `<div class="pf-pad"><div class="pf-split">${a.byMode.filter(x => x.games).map(x => `<i class="${x.m}" style="flex:${x.games}"></i>`).join('')}</div><div class="pf-row sp" style="margin-top:8px">${a.byMode.map(x => `<span class="pf-md ${x.m}">${MN[x.m]} ${x.games}</span>`).join('')}</div></div>`;
      const mx = Math.max(1, ...a.weeks);
      h += h3('Games per week', 'last 12 weeks') + `<div class="pf-pad"><div class="pf-weeks">${a.weeks.map((n, i) => `<i style="height:${Math.max(n ? 6 : 2, n / mx * 100)}%"${i === 11 ? ' class="now"' : ''} title="${n}"></i>`).join('')}</div></div>`;
      return h + `<p class="pf-note">Win rates and Edge stay in their own tabs, so bot games never mix with games against people.</p>`;
    }
    const eras = STATS.eras(t), curE = STATS.era(t);
    const sizeC = t === 'bots' || t === 'online' || t === 'mixed' ? [[0, 'Any size', !ST.n]].concat([2, 3, 4, 5].map(n => [n, n + 'P', ST.n === n])) : [];
    h += chips(rng.concat(), 'range') + chips(sizeC, 'size');
    if (eras.length) h += chips([[curE, 'Current', ST.era == null || ST.era === curE]].concat(eras.map(e => [e.e, 'Record ' + e.e + ' (' + new Date(e.from).toLocaleDateString(undefined, { month: 'short', year: '2-digit' }) + '\u2013' + new Date(e.to).toLocaleDateString(undefined, { month: 'short', year: '2-digit' }) + ')', ST.era === e.e])), 'era');
    const v = STATS.view({ mode: t, range: ST.range, n: ST.n || 0, era: ST.era == null ? null : ST.era });
    if (!v.games) return h + empty(t === 'bots' ? 'No bot games here yet. Start one from Practice vs bots.' : t === 'mixed' ? 'No mixed games here yet. Quick Play tables that bots fill count here.' : 'No online games here yet. Play Quick Play or host a room with friends.');
    h += `<div class="pf-pad" style="margin-top:12px">${hero(v)}</div>`;
    const line = edgeLine(v.weeks); if (line && ST.range === 'all') h += h3('Edge over time', 'last 12 weeks') + `<div class="pf-pad">${line}</div>`;
    if (t === 'bots') {
      const lv = v.byLv.filter(x => x.games);
      h += h3('By difficulty') + `<div class="pf-pad">${lv.map(x => `<div class="pf-box pf-lv"><i class="sw l${x.lv}"></i><div class="t"><b>${LVN[x.lv]} bots</b><small>${plural(x.games, 'game')} &middot; ${plural(x.wins, 'win')} &middot; ${pct(x.rate)}</small></div><div class="e"><b>${edge(x.edge)}</b><small>Edge</small></div></div>`).join('')}</div>`;
      if (!ST.n) h += h3('Difficulty &times; table size', 'win rate') + `<div class="pf-pad"><div class="pf-box pf-grid"><span></span>${[2, 3, 4, 5].map(n => `<span class="hd">${n}P</span>`).join('')}${v.byLv.map(x => `<span class="rl">${LVN[x.lv]}</span>` + x.grid.map(r => r == null ? '<span class="c na">\u2013</span>' : `<span class="c" style="--a:${(r * .75 + .1).toFixed(2)}">${pct(r)}</span>`).join('')).join('')}</div></div>`;
      const M = v.byLv[1], Hd = v.byLv[2];
      if (M.games >= 10 && M.rate >= .6 && Hd.games < 10) h += `<div class="pf-pad" style="margin-top:12px"><div class="pf-box pf-tip"><b>&#9733;</b><p><b>Ready for Hard?</b> You win ${pct(M.rate)} against Medium bots. Hard bots plan around what they can see on the table.</p></div></div>`;
    }
    h += h3('How you play', 'per game') + tiles([['$' + v.per.ri.toFixed(1) + 'M', 'Collected'], [v.per.st.toFixed(1), 'Steals'], [v.per.np.toFixed(1), 'Nopes'], [v.turnsToWin ? Math.round(v.turnsToWin) : '\u2013', 'Turns to win']]);
    if (v.first.games && v.later.games) h += h3('Going first', 'who rolled highest') + `<div class="pf-pad"><div class="pf-box pf-two"><div><b>${pct(v.first.rate)}</b><small>win rate going first (${v.first.games})</small></div><div><b>${pct(v.later.rate)}</b><small>going later (${v.later.games})</small></div></div></div>`;
    if (t === 'mixed' && v.byHumans.length) h += h3('By people at the table', 'not counting you') + `<div class="pf-list">${v.byHumans.map(x => `<div class="pf-li nc"><span class="t">${x.others} other ${x.others === 1 ? 'person' : 'people'}</span><span class="v r">${plural(x.games, 'game')}<b>${edge(x.edge)}</b></span></div>`).join('')}</div>`;
    if (!ST.n && v.bySize.length) {
      h += h3('By table size', 'bar = win rate &middot; tick = fair share') + `<div class="pf-pad">${sizeRows(v.bySize)}</div>`;
      const ok = v.bySize.filter(x => x.edge != null);
      if (ok.length >= 2) {
        const best = ok.reduce((a, b) => b.edge > a.edge ? b : a), worst = ok.reduce((a, b) => b.edge < a.edge ? b : a);
        h += `<div class="pf-pad"><div class="pf-box pf-ins"><b>Best at ${best.n} players</b><p>You win ${best.edge >= 1 ? Math.round((best.edge - 1) * 100) + '% more' : Math.round((1 - best.edge) * 100) + '% less'} than fair at ${best.n}-player tables.${worst.edge < 1 ? ` ${worst.n}-player games are your weak spot (${edge(worst.edge)}).` : ''}</p></div></div>`;
      }
    }
    if (v.placed >= 5 && t !== 'bots') {
      const tot = v.places.reduce((a, b) => a + b, 0) || 1, cls = ['p1', 'p2', 'p3', 'p4'];
      h += h3('Where you finish', 'by sets, then money') + `<div class="pf-pad"><div class="pf-box"><div class="pf-split">${v.places.map((n, i) => n ? `<i class="${cls[i]}" style="flex:${n}"></i>` : '').join('')}</div><div class="pf-row sp cap">${v.places.map((n, i) => `<span>${['1st', '2nd', '3rd', '4th+'][i]} ${Math.round(n / tot * 100)}%</span>`).join('')}</div></div></div>`;
    }
    return h + `<p class="pf-note">Games count when they finish. Leaving a running game counts as a loss${t === 'bots' ? ' online, but not against bots' : ''}. If another player leaves, a bot takes their seat and your game still counts.</p>`;
  }

  function dayLabel(t) {
    const d = new Date(t), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === now.toDateString()) return 'Today';
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }
  function detail(g) {
    const left = (g.o || []).filter(o => o.l && !o.b);
    if (g.r === 'nc') return 'Ended before everyone had 2 turns. Not counted.';
    if (g.r === 'left') return 'You left on turn ' + Math.max(1, g.t) + (g.m === 'bots' ? '. Not counted as a loss.' : '. Counted as a loss.');
    if (left.length && g.m !== 'bots') return esc(left[0].n) + ' left' + (left.length > 1 ? ' (and ' + (left.length - 1) + ' more)' : '') + '. Still counts.';
    const mins = Math.max(1, Math.round((g.d || 0) / 60));
    if (g.m === 'bots') return (g.lv >= 0 ? LVN[g.lv] + ' bots &middot; ' : '') + plural(g.t, 'turn') + ' &middot; ' + mins + 'm';
    if (g.m === 'mixed') return (g.h - 1) + ' other ' + (g.h - 1 === 1 ? 'person' : 'people') + ' + ' + plural(g.n - g.h, 'bot') + ' &middot; ' + mins + 'm';
    return plural(g.t, 'turn') + ' &middot; ' + mins + 'm' + (g.pl > 1 ? ' &middot; finished ' + ['', '1st', '2nd', '3rd', '4th', '5th'][g.pl] : '');
  }
  function pageHistory() {
    const f = ST.hist, showBots = ls.get('de-hist-bots') !== '0';
    let h = bar('Match history') + chips([['all', 'All', f.mode === 'all' && !f.wins && !f.n], ['online', 'Online', f.mode === 'online'], ['mixed', 'Mixed', f.mode === 'mixed']].concat(showBots ? [['bots', 'Bots', f.mode === 'bots']] : []).concat([['wins', 'Wins', f.wins]]).concat([2, 3, 4, 5].map(n => ['n' + n, n + 'P', f.n === n])), 'hf');
    const list = STATS.history({ mode: f.mode, wins: f.wins, n: f.n, bots: showBots || f.mode === 'bots' ? undefined : false });
    if (!list.length) return h + empty('No games match. Finished games, and games you left, show up here.');
    const lim = 60 + f.more * 100, shown = list.slice(0, lim);
    let day = '';
    h += shown.map(g => {
      const dl = dayLabel(g.at); let s = '';
      if (dl !== day) { s += (day ? '</div>' : '') + `<div class="pf-sec">${dl}</div><div class="pf-list">`; day = dl; }
      return s + `<div class="pf-li nc pf-game"><div class="t"><div class="pf-row">${resTag(g.r)}<span class="pf-md ${g.m}">${MN[g.m]} &middot; ${g.n}P</span><span class="tm">${new Date(g.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></div>
        <small>${detail(g)}</small><div class="pf-stack">${(g.o || []).map(o => avi(o.av, o.hu, 24)).join('')}${g.sets ? `<span class="sets">${g.sets} ${g.sets === 1 ? 'set' : 'sets'}</span>` : ''}</div></div></div>`;
    }).join('') + '</div>';
    if (list.length > lim) h += `<div class="pf-pad"><button type="button" class="pf-more" data-act="more">Show more (${list.length - lim})</button></div>`;
    return h;
  }

  function pageRecords() {
    const m = ST.recMode;
    let h = bar('Records &amp; rivals') + seg([['online', 'Online'], ['mixed', 'Mixed'], ['bots', 'Bots']], m, 'rec');
    const b = STATS.bests(m).filter(x => x.v);
    h += h3('Personal bests') + (b.length ? `<div class="pf-tiles t2">${b.map(x => `<div class="pf-tile best"><b>${x.v}</b><span>${x.l}</span><small>${x.s}</small></div>`).join('')}</div>` : empty('Win a game and your records start here.'));
    const fr = H.friends(), codes = fr.map(f => f.code).filter(Boolean);
    h += h3('Rivals', 'head to head with friends');
    if (!H.signedIn()) return h + empty('Sign in on the Friends tab and add friends. Your record against each one shows up here.');
    const R = STATS.rivals(codes);
    if (!R.length) return h + empty('Play a game with a friend and your head-to-head record shows up here.');
    h += `<div class="pf-list">${R.map(r => { const f = fr.find(x => x.code === r.fc) || {}; return `<button type="button" class="pf-li" data-rival="${esc(r.fc)}">${avi(f.av != null ? f.av : r.av, f.hue != null ? f.hue : r.hu, 34)}<span class="t">${esc(f.name || r.n)}${r.nemesis ? ' <span class="pf-res left">NEMESIS</span>' : ''}<small>${plural(r.games, 'game')} together</small></span><span class="v"><b class="${r.w > r.l ? 'up' : r.w < r.l ? 'dn' : ''}">${r.w}\u2013${r.l}</b></span><span class="chev">&rsaquo;</span></button>`; }).join('')}</div>`;
    return h + `<p class="pf-note">Wins and losses count games one of you won. Nemesis marks the friend who beats you most, after 5 games together.</p>`;
  }
  function pageRival() {
    const fc = ST.rival, f = H.friends().find(x => x.code === fc), r = STATS.rivals([fc])[0];
    const name = (f && f.name) || (r && r.n) || 'Friend';
    let h = bar(esc(name));
    const status = f ? (f.on ? (f.st === 'game' ? 'In a game' : f.st === 'qp' ? 'Looking for a game' : f.st === 'lobby' ? 'In a lobby' : 'Online') : 'Offline') : '';
    h += `<div class="pf-friend">${avi(f ? f.av : r ? r.av : 0, f ? f.hue : r ? r.hu : 0, 110)}<b>${esc(name)}</b><small class="${f && f.on ? 'on' : ''}">${status}</small></div>`;
    if (!r) return h + empty('No games together yet.');
    const games = STATS.rivalGames(fc);
    const last = games.slice(0, 5), lastTwo = games.slice(0, 2).every(g => g.r === 'win');
    h += `<div class="pf-pad"><div class="pf-box pf-h2h"><div class="lbl">You vs ${esc(name)}</div><div class="big"><span>${r.w}</span> <i>\u2013</i> ${r.l}</div><small>${plural(r.games, 'game')} together${games.length >= 2 && lastTwo ? ' &middot; you won the last 2' : ''}</small></div></div>`;
    h += h3('Recent games together') + `<div class="pf-list">${last.map(g => { const o = (g.o || []).find(x => x.fc === fc) || {}; return `<div class="pf-li nc pf-game"><div class="t"><div class="pf-row">${resTag(g.r)}<span class="pf-md ${g.m}">${MN[g.m]} &middot; ${g.n}P</span><span class="tm">${dayLabel(g.at)}</span></div><small>${g.r === 'win' ? 'You won' : o.p === 1 ? esc(name) + ' won' : 'Someone else won'}${o.p > 1 && g.r === 'win' ? ', ' + esc(name) + ' finished ' + ['', '1st', '2nd', '3rd', '4th', '5th'][o.p] : ''}</small></div></div>`; }).join('')}</div>`;
    return h;
  }

  // promo codes (codes.js)
  const CODE_MSG = { empty: 'Type a code first.', unknown: 'That code doesn\u2019t work. Check the spelling and try again.', early: 'That code isn\u2019t live yet.',
    expired: 'That code has ended.', already: 'You already redeemed that code.', error: 'That didn\u2019t work. Please try again.' };
  function codeBox() {
    if (!window.CODES) return '';
    const m = ST.codeMsg, got = CODES.redeemed();
    return `<div class="pf-sec">Promo codes</div>
      <div class="pf-pad"><form class="pf-box pf-code" id="pfCode" autocomplete="off"><label for="pfCodeIn">Have a code? It unlocks items in your Locker.</label>
        <div class="pf-coderow"><input id="pfCodeIn" value="${esc(ST.code)}" maxlength="40" placeholder="Enter code" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-describedby="pfCodeMsg">
        <button type="submit" class="pf-btn" ${ST.codeBusy ? 'disabled' : ''}>Redeem</button></div>
        <p id="pfCodeMsg" role="status" class="${m && m.ok ? 'ok' : 'bad'}">${m ? esc(m.text) : ''}</p>
        ${got.map(r => `<div class="pf-codegot"><span aria-hidden="true">&#10003;</span> ${esc(r.label)}<small>redeemed ${esc(new Date(r.at).toLocaleDateString())}</small></div>`).join('')}
        ${got.length ? '<button type="button" class="pf-em" data-act="locker">Open the Locker</button>' : ''}</form></div>`;
  }
  async function onCode(e) {
    if (e.target.id !== 'pfCode') return;
    e.preventDefault(); if (ST.codeBusy) return;
    H.tap(); ST.codeBusy = true; e.target.querySelector('[type=submit]').disabled = true;
    const r = await CODES.redeem(ST.code);
    ST.codeBusy = false; ST.codeMsg = { ok: r.ok, text: r.ok ? 'Code redeemed. ' + r.label + '!' : CODE_MSG[r.why] };
    if (r.ok) { ST.code = ''; H.redeemed(); }
    const pg = ST.stack[ST.stack.length - 1]; if (pg !== 'settings') return;
    draw(true); const i = $('#pfCodeIn'); if (i && !r.ok) i.focus();
  }

  function pageSettings() {
    const s = H.settings();
    return bar('Settings') +
      `<div class="pf-sec">Gameplay</div><div class="pf-list">
        ${mini('botLv', [[0, 'Easy'], [1, 'Medium'], [2, 'Hard']], s.botLv, 'Practice bots')}
        ${mini('botN', [[1, '2'], [2, '3'], [3, '4'], [4, '5']], s.botN, 'Practice table size', 'players, you included')}
        ${tg('confirmEnd', s.confirmEnd, 'Confirm End turn', 'asks first when you still have plays left')}</div>
      <div class="pf-sec">Sound</div><div class="pf-list">${tg('snd', s.snd, 'Sound effects')}</div>
      <div class="pf-sec">Chat &amp; friends</div><div class="pf-list">
        ${tg('chatPop', s.chatPop, 'Chat pop-ups', 'new messages pop up over the table')}
        ${tg('emoOthers', s.emoOthers, 'Show other players\u2019 emotes')}
        ${tg('invites', s.invites, 'Game invites from friends')}
        ${row({ act: 'blocked', t: 'Blocked players', v: String(s.blocked) })}</div>
      <div class="pf-sec">Display</div><div class="pf-list">${tg('rmotion', s.rmotion, 'Reduce motion', 'always; when off, follows your device setting')}</div>
      ${codeBox()}
      <div class="pf-sec">Profile</div><div class="pf-list">
        ${row({ go: 'data', t: 'Stats &amp; data' })}
        ${row({ act: 'friends', t: 'Friends &amp; account', v: H.signedIn() ? 'Apple' : 'Sign in' })}
        ${row({ act: 'rules', t: 'How to play' })}
        ${row({ act: 'info', t: 'Help, terms &amp; privacy' })}</div>
      <p class="pf-note c">${esc(H.version())}</p>`;
  }
  function pageData() {
    const lead = ls.get('de-stats-lead') || 'online';
    let h = bar('Stats &amp; data');
    h += `<div class="pf-sec">My profile leads with</div><div class="pf-pad">${seg([['online', 'Online'], ['mixed', 'Mixed'], ['bots', 'Bots'], ['most', 'Most played']], lead, 'lead')}</div>`;
    h += `<div class="pf-list" style="margin-top:10px">${tg('histBots', ls.get('de-hist-bots') !== '0', 'Bot games in match history')}</div>`;
    const counts = STATS.activity({}).byMode;
    h += `<div class="pf-sec">Fresh start</div><div class="pf-pad"><div class="pf-box"><b class="pf-bt">Start a new record</b><p class="pf-p">Your current numbers for the modes you pick are saved as an older record, and those modes start again at zero. Old records stay in Stats and in Match history.</p>
      <div class="pf-row" style="margin-top:10px">${STATS.MODES.map(m => `<button type="button" class="pf-md ${m} pick" data-fresh="${m}" aria-pressed="${ST.fresh.has(m)}">${MN[m]}${ST.fresh.has(m) ? ' &#10003;' : ''}</button>`).join('')}</div>
      <button type="button" class="pf-btn" data-act="fresh" ${ST.fresh.size ? '' : 'disabled'}>Start a new record</button></div></div>`;
    h += `<div class="pf-sec">Your data</div><div class="pf-list">${row({ act: 'csv', t: 'Export my stats', s: 'a spreadsheet of every game (CSV)' })}${row({ act: 'json', t: 'Export as JSON', s: 'everything, for backups' })}</div>`;
    h += `<p class="pf-note">${counts.reduce((s, x) => s + x.games, 0)} games are saved on this device only. They aren\u2019t backed up to an account yet, so deleting the app or clearing this site\u2019s data erases them. Export a copy to keep one.</p>`;
    return h;
  }

  const PAGES = { home: pageHome, stats: pageStats, history: pageHistory, records: pageRecords, rival: pageRival, settings: pageSettings, data: pageData };
  function draw(keepScroll) {
    const el = root(); if (!el || el.hidden) return;
    const pg = ST.stack[ST.stack.length - 1], top = el.scrollTop;
    el.innerHTML = `<div class="pf-page" data-page="${pg}">${PAGES[pg]()}</div>`;
    el.scrollTop = keepScroll ? top : 0;
  }
  const go = p => { ST.code = ''; ST.codeMsg = null; ST.stack.push(p); draw(); };
  const back = () => { if (ST.stack.length > 1) { ST.stack.pop(); draw(); } else close(); };

  function download(name, text, type) {
    const blob = new Blob([text], { type });
    try {
      const file = new File([blob], name, { type });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) { navigator.share({ files: [file], title: 'Deal Estate stats' }).catch(() => { }); return; }
    } catch (e) { }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  async function onClick(e) {
    const b = e.target.closest('button'); if (!b || !root().contains(b)) return;
    const d = b.dataset;
    if (d.act || d.go || d.tab || d.range || d.size || d.hf || d.rec || d.rival || d.tg || d.mini || d.lead || d.fresh || d.era) H.tap();
    if (d.go) return go(d.go);
    if (d.tab) { ST.tab = d.tab; ST.n = 0; ST.era = null; return draw(true); }
    if (d.range) { ST.range = d.range; return draw(true); }
    if (d.size != null && d.size !== '') { const n = +d.size; ST.n = ST.n === n ? 0 : n; return draw(true); }
    if (d.era) { ST.era = +d.era === STATS.era(ST.tab) ? null : +d.era; return draw(true); }
    if (d.hf) { const f = ST.hist; f.more = 0; if (d.hf === 'all') { f.mode = 'all'; f.wins = false; f.n = 0; } else if (d.hf === 'wins') f.wins = !f.wins; else if (d.hf[0] === 'n') { const n = +d.hf.slice(1); f.n = f.n === n ? 0 : n; } else f.mode = f.mode === d.hf ? 'all' : d.hf; return draw(true); }
    if (d.rec) { ST.recMode = d.rec; return draw(true); }
    if (d.rival) { ST.rival = d.rival; return go('rival'); }
    if (d.lead) { ls.set('de-stats-lead', d.lead); ST.homeMode = null; return draw(true); }
    if (d.fresh) { ST.fresh.has(d.fresh) ? ST.fresh.delete(d.fresh) : ST.fresh.add(d.fresh); return draw(true); }
    if (d.tg) {
      const on = b.getAttribute('aria-checked') !== 'true';
      if (d.tg === 'histBots') ls.set('de-hist-bots', on ? '1' : '0'); else H.setSetting(d.tg, on);
      b.setAttribute('aria-checked', on); return;
    }
    if (d.mini) { H.setSetting(d.mini, +d.v); b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); return; }
    switch (d.act) {
      case 'close': return close();
      case 'back': return back();
      case 'locker': close(); return H.openTab('locker');
      case 'friends': close(); return H.openTab('friends');
      case 'info': return H.info();
      case 'rules': return H.rules();
      case 'more': ST.hist.more++; return draw(true);
      case 'homemode': { const order = ['online', 'mixed', 'bots'], m = ST.homeMode || leadMode(); ST.homeMode = order[(order.indexOf(m) + 1) % 3]; return draw(true); }
      case 'blocked': await H.blocked(); return draw(true);
      case 'csv': return download('deal-estate-stats.csv', STATS.exportData('csv'), 'text/csv');
      case 'json': return download('deal-estate-stats.json', STATS.exportData('json'), 'application/json');
      case 'fresh': {
        const ms = [...ST.fresh]; if (!ms.length) return;
        const v = await H.pick({ title: 'Start a new record?', sub: 'Your ' + ms.map(m => MN[m]).join(', ') + ' numbers are saved as an older record and start again at zero. Nothing is deleted.', buttons: [{ label: 'Start a new record', cls: 'pri', value: 1 }] });
        if (!v) return;
        STATS.freshStart(ms); ST.fresh.clear(); H.toast('New record started'); return draw(true);
      }
    }
  }

  function open(page) {
    const el = root(); if (!el) return;
    ST.stack = ['home']; if (page && page !== 'home') ST.stack.push(page);
    ST.homeMode = null; ST.code = ''; ST.codeMsg = null; el.hidden = false; document.body.classList.add('pf-on'); draw();
  }
  function close() { const el = root(); if (!el || el.hidden) return; el.hidden = true; el.innerHTML = ''; document.body.classList.remove('pf-on'); H.closed && H.closed(); }
  function init(hooks) {
    H = hooks; const el = root(); if (!el) return;
    el.addEventListener('click', onClick);
    el.addEventListener('submit', onCode);
    el.addEventListener('input', e => { if (e.target.id === 'pfCodeIn') ST.code = e.target.value; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden && !document.querySelector('#sheet.on')) back(); });
    STATS.on(() => draw(true));
  }
  window.PROFILE = { init, open, close, refresh: () => draw(true), isOpen: () => !!root() && !root().hidden };
})();
