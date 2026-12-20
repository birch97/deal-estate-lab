// Checks the stats recorder's counting rules and the Edge math (stats.js), without a browser.
const assert = require('assert');
const store = {};
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.window = global;
global.DE = require('../engine.js');
require('../stats.js');
const ok = m => console.log('ok  ', m);
let n = 0;
function game(seats) { // seats: 'h' person, 'b' bot; seat 0 is me
  const S = DE.newGame('ROOM' + (n++), 'me');
  seats.forEach((k, i) => DE.addPlayer(S, i ? 'p' + i : 'me', 'P' + i, 0, k === 'b' ? 1 : 0, null, 1));
  DE.start(S); return S;
}
const turns = (S, t) => S.p.forEach(P => { P.k[0] = t; });
const last = () => STATS.all()[STATS.all().length - 1];

let S = game(['h', 'h', 'h']); STATS.track(S, 0, {}); turns(S, 3); S.ph = 'over'; S.win = 0; STATS.track(S, 0, {});
assert.strictEqual(last().m, 'online'); assert.strictEqual(last().r, 'win'); ok('all people: online, win recorded');

S = game(['h', 'h', 'b', 'b']); STATS.track(S, 0, {}); turns(S, 3); S.p[1].bot = 1; S.p[1].left = 1; STATS.track(S, 0, {}); S.ph = 'over'; S.win = 2; STATS.track(S, 0, {});
assert.strictEqual(last().m, 'mixed'); assert.strictEqual(last().h, 2); assert.strictEqual(last().r, 'loss'); ok('people + bots: mixed, a takeover keeps the mode');

S = game(['h', 'h', 'h']); STATS.track(S, 0, {}); S.p[2].bot = 1; S.p[2].left = 1; turns(S, 4); S.ph = 'over'; S.win = 0; STATS.track(S, 0, {});
assert.strictEqual(last().m, 'online'); assert.strictEqual(last().r, 'win'); assert.strictEqual(last().o[1].l, 1); ok('someone leaves, a bot takes over: still online, the win counts');

S = game(['h', 'b', 'b']); STATS.track(S, 0, { local: true }); turns(S, 1); STATS.quit(S);
assert.strictEqual(last().m, 'bots'); assert.strictEqual(last().r, 'nc'); ok('leaving before everyone had 2 turns: no contest');

S = game(['h', 'h']); STATS.track(S, 0, {}); turns(S, 3); STATS.track(S, 0, {}); STATS.quit(S);
assert.strictEqual(last().r, 'left'); const leftId = last().id;
S.ph = 'over'; S.win = 0; STATS.track(S, 0, {}); assert.strictEqual(STATS.all().filter(g => g.id === leftId).length, 1); ok('you leave: left, and coming back later never counts it twice');

S = game(['h', 'h']); STATS.track(S, 0, {}); turns(S, 3); STATS.track(S, 0, {});
const S2 = game(['h', 'h', 'h']); STATS.track(S2, 0, {});
assert.strictEqual(last().id, S.gid); assert.strictEqual(last().r, 'left'); ok('a pending game becomes left when a new game starts');

let v = STATS.view({ mode: 'online' });
assert.strictEqual(v.games, 4); assert.strictEqual(v.wins, 2);  // 2 wins and 2 left games, which count as losses
ok('online view: left counts as a loss (' + v.wins + ' wins in ' + v.games + ')');

// Edge: 38 two-player, 41 three-player, 35 four-player, 28 five-player games -> fair share 47.0; 56 wins -> 1.19
store['de-stats'] = JSON.stringify({ v: 1, era: { online: 1, mixed: 1, bots: 1 }, eras: [], g: [] });
delete require.cache[require.resolve('../stats.js')]; require('../stats.js');
const g = []; let i = 0; const add = (np, k, w) => { for (let j = 0; j < k; j++) g.push({ id: 'e' + i++, at: Date.now() - i * 1000, m: 'online', n: np, h: np, lv: -1, r: j < w ? 'win' : 'loss', e: 1, o: [] }); };
add(2, 38, 22); add(3, 41, 17); add(4, 35, 12); add(5, 28, 5);
store['de-stats'] = JSON.stringify({ v: 1, era: { online: 1, mixed: 1, bots: 1 }, eras: [], g });
delete require.cache[require.resolve('../stats.js')]; require('../stats.js');
v = STATS.view({ mode: 'online' });
assert.strictEqual(v.games, 142); assert.ok(Math.abs(v.fair - 47.0167) < 0.01); assert.strictEqual(v.edge.toFixed(2), '1.19'); ok('Edge: 56 wins over a fair share of 47.0 = 1.19x');
STATS.freshStart(['online']); assert.strictEqual(STATS.view({ mode: 'online' }).games, 0); assert.strictEqual(STATS.view({ mode: 'online', era: 1 }).games, 142); ok('fresh start archives the old record');
console.log('All stats checks passed');
