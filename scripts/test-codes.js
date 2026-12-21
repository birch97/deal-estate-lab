// Checks promo codes (codes.js) without a browser, using made-up codes.
const assert = require('assert');
const store = {};
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
global.window = global;
require('../codes.js');
const ok = m => console.log('ok  ', m);
(async () => {
  const ids = new Set();
  CODES.LIST.forEach(c => {
    assert.ok(/^[0-9a-f]{64}$/.test(c.hash), c.id + ': hash'); assert.ok(c.id && !ids.has(c.id), 'ids are unique'); ids.add(c.id);
    assert.ok(c.label && c.opens, c.id + ': label and opens'); ['from', 'until'].forEach(k => assert.ok(!c[k] || Date.parse(c[k]) > 0, c.id + ': ' + k + ' is a date'));
  });
  assert.ok(!CODES.opens('hat', 'crown')); ok('the shipped list is well formed, and nothing is open before a code is redeemed');

  let t = Date.parse('2027-02-14T12:00:00Z');
  const list = [
    { id: 'all', hash: await CODES.hash('testall1'), label: 'All', opens: '*' },
    { id: 'feb', hash: await CODES.hash('testfeb1'), label: 'Crown', opens: { hat: ['crown'] }, from: '2027-02-14T00:00:00Z', until: '2027-02-15T00:00:00Z' },
  ];
  let C = CODES.make(list, () => t);
  assert.strictEqual((await C.redeem('  ')).why, 'empty'); assert.strictEqual((await C.redeem('nope123')).why, 'unknown'); ok('empty and wrong codes are refused');
  t = Date.parse('2027-02-13T23:59:59Z'); assert.strictEqual((await C.redeem('testfeb1')).why, 'early');
  t = Date.parse('2027-02-15T00:00:00Z'); assert.strictEqual((await C.redeem('testfeb1')).why, 'expired'); assert.ok(!C.opens('hat', 'crown')); ok('a limited-time code works only inside its dates');
  t = Date.parse('2027-02-14T00:00:00Z'); assert.ok((await C.redeem('Test Feb1')).ok); ok('capitals and spaces from a phone keyboard are ignored');
  assert.ok(C.opens('hat', 'crown')); assert.ok(!C.opens('hat', 'tophat')); assert.ok(!C.opens('dice', 'gold')); ok('a code opens only what it lists');
  assert.strictEqual((await C.redeem('testfeb1')).why, 'already'); assert.strictEqual(C.redeemed().length, 1); ok('a code counts once');
  t = Date.parse('2028-01-01T00:00:00Z'); C = CODES.make(list, () => t); assert.ok(C.opens('hat', 'crown')); ok('it stays redeemed after a restart and after the code ends');
  assert.ok((await C.redeem('testall1')).ok); assert.ok(C.opens('dice', 'gold') && C.opens('anything', 'later')); ok('a master code opens everything, later items too');
  const dump = C.dump(); store['de-codes'] = '{broken'; C = CODES.make(list, () => t); assert.ok(!C.opens('dice', 'gold'));
  assert.strictEqual(C.merge(dump), 2); assert.strictEqual(C.merge(dump), 0); assert.strictEqual(C.merge('junk'), 0); assert.ok(C.opens('dice', 'gold')); ok('a backup brings codes back, once');
  C = CODES.make(list.slice(1), () => t); assert.ok(!C.opens('dice', 'gold')); assert.ok(C.opens('hat', 'crown')); ok('removing a code from the list takes back what it opened');
  console.log('Codes: all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
