// The Locker's catalog: every kind has plenty to choose from, ids are safe to send and never clash, and what one
// player sends is understood (and cleaned) by another. Runs the real files with a stand-in for the browser.
const fs = require('fs'), path = require('path'), vm = require('vm'), root = path.join(__dirname, '..');
let bad = 0; const ok = (name, pass, more) => { console.log((pass ? 'ok   ' : 'FAIL ') + name + (pass || !more ? '' : ': ' + more)); if (!pass) bad++; };
const store = {}, noop = () => { }, any = new Proxy(function () { }, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : any, apply: () => any, construct: () => any, set: () => true });
const ctx = { console, performance, setTimeout, clearTimeout, requestAnimationFrame: noop, location: { search: '' }, navigator: { userAgent: 'test', maxTouchPoints: 0 }, matchMedia: () => ({ matches: false }), addEventListener: noop, devicePixelRatio: 1,
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } }, document: { createElement: () => any, querySelector: () => null, addEventListener: noop, body: any, head: any } };
ctx.window = ctx.self = ctx.globalThis = ctx; vm.createContext(ctx);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), chain = /const files = \[([^\]]+)\]/.exec(html)[1].match(/[\w.-]+\.js/g), upTo = chain.slice(0, chain.indexOf('loadout.js') + 1);
['vendor/three.lab.min.js', 'engine.js', ...upTo].forEach(f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }));
const { LOADOUT: LO, AV, COLORS, QUICKCHAT, DE } = ctx;
const web = fs.readFileSync(path.join(root, 'scripts/build-web.mjs'), 'utf8');
ok('the iOS build ships every game file', chain.every(f => web.includes("'" + f + "'")), chain.filter(f => !web.includes("'" + f + "'")).join(', '));
ok('ten characters, and the engine seats all of them', AV.LIST.length === 10 && DE.NAV === 10);
ok('20+ colors, all different', COLORS.LIST.length >= 20 && new Set(COLORS.LIST.map(c => c.id)).size === COLORS.LIST.length && COLORS.LIST.every(c => Number.isInteger(c.id) && c.id >= 0 && c.id < 360));
let total = AV.LIST.length + COLORS.LIST.length;
Object.keys(LO.ITEMS).forEach(k => {
  const L = LO.ITEMS[k], real = L.filter(i => i.id !== 'none'), ids = new Set(L.map(i => i.id)), names = new Set(L.map(i => i.name)); total += real.length;
  ok(k + ': ' + real.length + ' to choose from', real.length >= 10 && ids.size === L.length && names.size === L.length, 'ids ' + ids.size + ', names ' + names.size + ' of ' + L.length);
  const odd = L.filter(i => !/^[a-z0-9-]{1,20}$/i.test(i.id) || !i.name || !i.blurb); if (odd.length) ok(k + ': every item has a short id, a name and a line of text', false, odd.map(i => i.id).join(', '));
});
ok('every kind in the Locker has items', LO.KINDS.every(K => ['avatar', 'color', 'accessory'].includes(K.k) || LO.ITEMS[K.k]));
ok('any player can equip every look', Object.keys(LO.DEF).every(k => LO.ITEMS[k].every(i => { LO.set(k, i.id); return LO.get(k) === i.id; })));
ok('quick chat: nine lines a pack, short enough to send', QUICKCHAT.LIST.every(q => q.say.length === 9 && q.say.every(t => t.length <= 40)));
const long = { ac: LO.ACC.map(k => LO.ITEMS[k].reduce((a, b) => b.id.length > a.length ? b.id : a, '')) }; LO.KINDS.filter(K => K.wire).forEach(K => { long[K.wire] = LO.ITEMS[K.k].reduce((a, b) => b.id.length > a.length ? b.id : a, ''); });
ok('the longest outfit still fits the server limit of 600 characters', JSON.stringify(long).length < 600);
ok('an outfit arrives as it was sent', JSON.stringify(LO.cleanSeat(long)) === JSON.stringify(LO.cleanSeat(LO.cleanSeat(long))) && LO.cleanSeat(long).cb === long.cb && String(LO.cleanSeat(long).ac) === String(long.ac));
const junk = LO.cleanSeat({ dc: '<b>', vs: 5, ac: 'x', cb: 'constructor', fn: '__proto__' });
ok('unknown looks fall back to the classic ones', junk.dc === 'ivory' && junk.vs === 'default' && junk.cb === 'default' && junk.fn === 'default' && String(junk.ac) === 'none,none,none,none');
const srv = fs.readFileSync(path.join(root, 'server/src/index.js'), 'utf8'), list = /\[([^\]]+)\]\.forEach\(k => \{ if \(typeof lo\[k\]/.exec(srv)[1];
ok('the game server passes on every seat look', LO.KINDS.filter(K => K.wire).every(K => list.includes("'" + K.wire + "'")));
ok('a look saved before the new kinds existed still loads', (() => { store['de-loadout'] = JSON.stringify({ table: 'pizza', dice: 'gold', looks: [{ table: 'sushi', dice: 'ivory' }], look: 0 }); LO.restore(store['de-loadout']); LO.set('skyline', 'beach'); LO.useLook(0); return LO.get('table') === 'sushi' && LO.get('skyline') === 'beach' && LO.get('cardback') === 'default'; })());
// taken out on request: these must stay gone, and a player who still has one equipped or saved goes back to the default
const GONE = { hat: ['frost', 'hothead', 'roof', 'pineapple', 'deer', 'laurel', 'cone', 'bulb', 'cake'], face: ['vr', 'sleep'], neck: ['cans', 'camera', 'vip', 'floatie', 'donut'], back: ['mech', 'royal', 'sale', 'open'], dice: ['town', 'chip', 'denim', 'candy'],
  table: ['marble', 'donut', 'haunt', 'circuit', 'chess', 'blueprint', 'metro'], skyline: ['chess', 'garden'],
  cardback: ['blueprint', 'gingham', 'dragon', 'bubblegum', 'camo', 'zebra', 'eightball', 'vinyl', 'lava'],
  cardfinish: ['rose', 'holo', 'prism', 'glitter', 'lava', 'frost', 'ocean', 'scales', 'oil', 'comic', 'petals'], buildings: ['mushroom', 'haunted', 'crystal', 'farm', 'cake', 'reef', 'clock'],
  celebration: ['royal', 'aurora', 'paws', 'ghosts', 'popcorn', 'notes', 'snow', 'butterflies', 'hearts'] };
ok('removed items are gone from the Locker', Object.keys(GONE).every(k => GONE[k].every(id => !LO.valid(k, id))));
ok('a player who had a removed item on gets the default instead, and so does a saved look', Object.keys(GONE).every(k => GONE[k].every(id => { LO.restore(JSON.stringify({ [k]: id, looks: [{ [k]: id }], look: 0 })); const a = LO.get(k); LO.useLook(0); return a === LO.DEF[k] && LO.get(k) === LO.DEF[k]; })));
console.log(bad ? bad + ' catalog checks failed' : 'All catalog checks passed: ' + total + ' looks');
process.exit(bad ? 1 : 0);
