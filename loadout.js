/* Deal Estate — the catalog: every look a player can pick, which ones are earned, what this player has equipped, and the
   short form of it that the rest of the room receives. */
(function () {
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  try { localStorage.removeItem('de-codes'); } catch (e) { }   // left on some devices by a feature that is gone
  const slug = id => String(id).split('.').pop();
  // every kind the locker shows. wire = the seat field that carries it to the room; room = the host's pick is used for everyone
  const KINDS = [
    { k: 'avatar', sec: 'me', name: 'Avatar' }, { k: 'color', sec: 'me', name: 'Color' }, { k: 'accessory', sec: 'me', name: 'Accessory' }, { k: 'nameplate', sec: 'me', name: 'Nameplate', wire: 'np' },
    { k: 'emote', sec: 'moves', name: 'Emotes' }, { k: 'reaction', sec: 'moves', name: 'Reactions', wire: 'rx' }, { k: 'celebration', sec: 'moves', name: 'Celebration', wire: 'cl' }, { k: 'victory', sec: 'moves', name: 'Victory', wire: 'vs' },
    { k: 'table', sec: 'table', name: 'Table', room: 'tb' }, { k: 'skyline', sec: 'table', name: 'Skyline', room: 'sk' }, { k: 'dice', sec: 'table', name: 'Dice', wire: 'dc' }, { k: 'buildings', sec: 'table', name: 'Buildings', wire: 'bl' },
    { k: 'cardback', sec: 'cards', name: 'Card back', wire: 'cb' }, { k: 'cardfinish', sec: 'cards', name: 'Card finish', wire: 'fn' }, { k: 'sounds', sec: 'cards', name: 'Sounds' }, { k: 'quickchat', sec: 'cards', name: 'Quick chat' },
  ];
  const SECS = [{ s: 'me', name: 'Me', note: 'seen by everyone' }, { s: 'moves', name: 'Moves', note: 'how you play, win and gloat' }, { s: 'table', name: 'World', note: 'table and skyline show when you host' }, { s: 'cards', name: 'Cards & sound', note: 'sounds are only for you' }];
  const NONE = { id: 'none', name: 'None', blurb: 'Leave this slot empty' };
  const ACC = ['hat', 'face', 'neck', 'back'];
  const row = x => ({ id: x.id, name: x.name, blurb: x.blurb });
  // table and dice ids are stored without their prefix; the classic of each kind comes first
  const TFIRST = ['default', 'money', 'pizza', 'sushi', 'pool'], tables = TABLES.LIST.map(t => ({ id: slug(t.id), name: t.name, blurb: t.blurb }));
  const ITEMS = {
    table: TFIRST.map(id => tables.find(t => t.id === id)).concat(tables.filter(t => !TFIRST.includes(t.id))),
    dice: DICE.LIST.map(d => ({ id: slug(d.id), name: d.name, blurb: d.blurb })),
    emote: EMOTES.LIST.map(row), reaction: REACTIONS.LIST.map(row), celebration: CELEBRATE.LIST.map(row), nameplate: PLATES.LIST.map(row),
    hat: [NONE].concat(ACCESSORIES.HATS.map(row)), face: [NONE].concat(ACCESSORIES.EYES.map(row)), neck: [NONE].concat(ACCESSORIES.NECK.map(row)), back: [NONE].concat(ACCESSORIES.BACK.map(row)),
    skyline: SKYLINES.LIST.map(row), buildings: BUILDINGS.LIST.map(row), cardback: CARDBACKS.LIST.map(row), cardfinish: FINISH.LIST.map(row), sounds: SOUNDS.LIST.map(row), quickchat: QUICKCHAT.LIST.map(row),
    victory: [
      { id: 'default', name: 'Classic', blurb: 'The original win screen' },
      { id: 'sold', name: 'SOLD!', blurb: 'Going once, going twice… stamped' },
      { id: 'hr', name: 'Home Run!', blurb: 'Night game, LED scoreboard, fireworks' },
      { id: 'ph', name: 'Penthouse', blurb: 'Brass doors open on the top floor' },
      { id: 'bp', name: 'Block Party', blurb: 'Spray paint and string lights' },
      { id: 'hs', name: 'Home Sweet Home', blurb: 'Cross-stitched and framed' },
    ].concat(VICTORIES.LIST.map(row)),
  };
  // Some looks are earned by playing. Progress comes from this device's stats (stats.js), which the account backs up.
  // Anything already equipped stays equipped. Add ?unlockall=1 to the page address to try everything (testing).
  const UNLOCK = {
    victory: { sold: ['wins', 1], hr: ['wins', 5], ph: ['wins', 15], bp: ['people', 3], hs: ['games', 25] },
    dice: { gold: ['wins', 3], cash: ['rent', 100], neon: ['nopes', 10], disco: ['games', 40] },
    hat: { tophat: ['games', 10], crown: ['wins', 10], baron: ['hard', 3] },
    neck: { chain: ['wins', 8], medal: ['rent', 250] },
    nameplate: { gold: ['wins', 5], marquee: ['steals', 15], diamond: ['wins', 20] },
  };
  const GOAL = { wins: n => 'Win ' + n + (n === 1 ? ' game' : ' games'), people: n => 'Win ' + n + ' games with other people', hard: n => 'Beat Hard bots ' + n + ' times',
    games: n => 'Play ' + n + ' games', rent: n => 'Collect $' + n + 'M in total', steals: n => 'Steal ' + n + ' properties', nopes: n => 'Play ' + n + ' Nope! cards' };
  let prog = null, progAt = 0;
  function progress() {
    if (prog && Date.now() - progAt < 2000) return prog;
    const g = (window.STATS && STATS.all ? STATS.all() : []).filter(x => x.r !== 'nc'), wins = g.filter(x => x.r === 'win'), sum = k => g.reduce((t, x) => t + (x[k] | 0), 0);
    prog = { games: g.length, wins: wins.length, people: wins.filter(x => x.m !== 'bots').length, hard: wins.filter(x => x.m === 'bots' && x.lv === 2).length, rent: sum('ri'), steals: sum('st'), nopes: sum('np') };
    progAt = Date.now(); return prog;
  }
  const allOpen = /[?&]unlockall=1/.test(location.search);
  // null when the look is free to use (always, by playing, or because the owner gave this account every item), else { goal, have, need }
  function lockOf(k, id) {
    const u = !allOpen && UNLOCK[k] && UNLOCK[k][id]; if (!u || (window.SOCIAL && SOCIAL.allItems && SOCIAL.allItems())) return null;
    const have = progress()[u[0]] || 0; if (have >= u[1]) return null;
    return { goal: GOAL[u[0]](u[1]), have, need: u[1] };
  }
  // the kinds with one equipped item each, and what a new player (or an unknown id) gets
  const DEF = { hat: 'none', face: 'none', neck: 'none', back: 'none' };
  KINDS.forEach(K => { if (ITEMS[K.k] && K.k !== 'emote') DEF[K.k] = ITEMS[K.k][0].id; }); DEF.dice = 'ivory';
  const SEAT = KINDS.filter(K => K.wire), ONE = Object.keys(DEF);
  const valid = (k, id) => !!(ITEMS[k] && ITEMS[k].some(i => i.id === id));
  const clean = (k, id) => valid(k, id) ? id : DEF[k];
  const WHEEL = 8;
  const cleanWheel = w => { const out = []; for (let i = 0; i < WHEEL; i++) { const id = Array.isArray(w) ? w[i] : null; out.push(valid('emote', id) && !out.includes(id) ? id : null); } return out; };
  function load() {
    let o = {}; try { o = JSON.parse(ls.get('de-loadout') || '{}') || {}; } catch (e) { o = {}; }
    const L = { wheel: o.wheel ? cleanWheel(o.wheel) : ['rain', 'clap', 'nope', 'mic', 'sweat', null, null, null], looks: Array.isArray(o.looks) ? o.looks.slice(0, 3) : [], look: typeof o.look === 'number' ? o.look : -1 };
    ONE.forEach(k => { L[k] = clean(k, o[k]); });
    return L;
  }
  let L = load();
  const save = () => ls.set('de-loadout', JSON.stringify(L));
  let seen; try { seen = new Set(JSON.parse(ls.get('de-seen') || '[]')); } catch (e) { seen = new Set(); }
  const isNew = (k, id) => !!ITEMS[k] && id !== DEF[k] && !seen.has(k + '.' + id);
  const LOADOUT = {
    KINDS, SECS, ITEMS, DEF, WHEEL, valid, clean, cleanWheel,
    get: k => k === 'wheel' ? L.wheel.slice() : L[k],
    set(k, v) { if (k === 'wheel') L.wheel = cleanWheel(v); else { if (lockOf(k, v) && L[k] !== v) return false; L[k] = clean(k, v); } L.look = -1; save(); return true; },
    lockOf, progress, UNLOCK,
    all: () => JSON.parse(JSON.stringify(L)),
    looks: () => L.looks.slice(), look: () => L.look,
    saveLook(i, extra) { const lk = Object.assign({ wheel: L.wheel.slice() }, extra || {}); ONE.forEach(k => { lk[k] = L[k]; }); if (i == null || i < 0 || i >= L.looks.length) { if (L.looks.length >= 3) L.looks.shift(); L.looks.push(lk); L.look = L.looks.length - 1; } else { L.looks[i] = lk; L.look = i; } save(); return L.look; },
    // a look saved before a kind existed leaves that kind as it is
    useLook(i) { const lk = L.looks[i]; if (!lk) return null; ONE.forEach(k => { if (lk[k] != null) L[k] = clean(k, lk[k]); }); L.wheel = cleanWheel(lk.wheel); L.look = i; save(); return lk; },
    isNew, kindNew: k => (ITEMS[k] || []).some(i => isNew(k, i.id)), anyNew: () => Object.keys(ITEMS).some(k => (ITEMS[k] || []).some(i => isNew(k, i.id))),
    // opening a picker once clears its NEW marks
    seeAll(k) { let n = 0; (ITEMS[k] || []).forEach(i => { const key = k + '.' + i.id; if (!seen.has(key)) { seen.add(key); n++; } }); if (n) ls.set('de-seen', JSON.stringify([...seen])); },
    markSeen(k, id) { const key = k + '.' + id; if (seen.has(key)) return; seen.add(key); ls.set('de-seen', JSON.stringify([...seen])); },
    ACC,
    // the player's accessories as { hat, face, neck, back }
    fit: () => ({ hat: L.hat, face: L.face, neck: L.neck, back: L.back }),
    // wire form of a fit, [hat, face, neck, back], and the other way; anything unknown becomes an empty slot
    cleanAc: a => ACC.map((k, i) => clean(k, Array.isArray(a) ? a[i] : null)),
    fitOf: a => { const c = Array.isArray(a) ? a : []; return { hat: c[0], face: c[1], neck: c[2], back: c[3] }; },
    // what the room sees of this player, one short id per kind (dc dice, vs victory, np nameplate, …) plus ac = accessories
    seat() { const o = { ac: ACC.map(k => L[k]) }; SEAT.forEach(K => { o[K.wire] = L[K.k]; }); return o; },
    // the same from another player, with anything unknown replaced
    cleanSeat(lo) { const o = { ac: LOADOUT.cleanAc(lo.ac) }; SEAT.forEach(K => { o[K.wire] = clean(K.k, lo[K.wire]); }); return o; },
    // a bot's outfit: something loud most of the time, but not in every slot
    botSeat() { const pick = (k, p) => Math.random() < p ? LOADOUT.random(k) : DEF[k], o = { ac: ACC.map(k => pick(k, k === 'back' ? .35 : .55)) }; SEAT.forEach(K => { o[K.wire] = pick(K.k, K.k === 'cardfinish' ? .5 : .8); }); return o; },
    // from the host, for the whole room: the table and the skyline
    room: () => ({ tb: L.table, sk: L.skyline }),
    random(k) { const a = ITEMS[k]; return a[Math.random() * a.length | 0].id; },
    // a random look this player may use (Randomize in the Locker)
    randomOpen(k) { const a = ITEMS[k].filter(i => !lockOf(k, i.id)); return a[Math.random() * a.length | 0].id; },
    // everything as one string, for the account backup, and back
    dump: () => JSON.stringify(L), restore(str) { try { const o = JSON.parse(str); if (o && typeof o === 'object') { ls.set('de-loadout', JSON.stringify(o)); L = load(); save(); return true; } } catch (e) { } return false; },
  };
  window.LOADOUT = LOADOUT;
})();
