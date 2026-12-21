/* Deal Estate — promo codes, entered in Profile > Settings > Promo codes.
   Each code opens some locked looks (or all of them) without earning them.

   Codes are kept here only as hashes, because this file is public: anyone can read it, nobody should find a code in it.
   To add one, run  npm run code:new -- <the code>  and paste the line it prints into LIST:
     id      a short name that never changes; it is what a player's device remembers
     hash    from the script
     label   what the player reads after redeeming, and in their list of codes
     opens   '*' for every look, now and later, or some of them: { hat: ['crown'], dice: ['gold', 'neon'] }
     from    (optional) first moment it can be redeemed, with a time zone: '2027-02-14T00:00:00Z'
     until   (optional) the moment it stops being redeemable
   A look opened by a code stays open after `until`. Deleting an entry from LIST takes back what it opened.

   This is a check on the player's own device, with the device's clock. That is enough for looks that can also be
   earned for free. Anything sold for money must be checked by the server or the App Store instead. */
(function () {
  'use strict';
  const LIST = [
    { id: 'master', hash: '381240f7263afa1701c4ee2c2084a93da8fb18cff39be084e2697fff4c110f82', label: 'Every item unlocked', opens: '*' },
  ];
  const KEY = 'de-codes', SALT = 'dealestate/codes/v1', ROUNDS = 100000;
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  // phones add capitals and spaces by themselves, so only the letters and numbers count
  const norm = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
  async function hash(code) {
    const TE = new TextEncoder(), base = await crypto.subtle.importKey('raw', TE.encode(norm(code)), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: TE.encode(SALT), iterations: ROUNDS, hash: 'SHA-256' }, base, 256);
    return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
  }

  /** One set of codes and what this device has redeemed. The game uses the one made from LIST; tests make their own. */
  function make(list, now) {
    now = now || Date.now;
    const byId = id => list.find(c => c.id === id);
    const tidy = a => { const seen = new Set(); return (Array.isArray(a) ? a : []).filter(r => r && typeof r.id === 'string' && !seen.has(r.id) && seen.add(r.id)).map(r => ({ id: r.id, at: +r.at || 0 })); };
    let got; try { got = tidy(JSON.parse(ls.get(KEY) || '[]')); } catch (e) { got = []; }
    const save = () => ls.set(KEY, JSON.stringify(got));
    const has = id => got.some(r => r.id === id);
    return {
      /** Try a code. Resolves to { ok, why, label }; why is 'empty', 'unknown', 'early', 'expired', 'already' or 'error'. */
      async redeem(text) {
        if (!norm(text)) return { ok: false, why: 'empty' };
        let h; try { h = await hash(text); } catch (e) { return { ok: false, why: 'error' }; }
        const c = list.find(x => x.hash === h), t = now();
        if (!c) return { ok: false, why: 'unknown' };
        if (has(c.id)) return { ok: false, why: 'already', label: c.label };
        if (c.from && t < Date.parse(c.from)) return { ok: false, why: 'early' };
        if (c.until && t >= Date.parse(c.until)) return { ok: false, why: 'expired' };
        got.push({ id: c.id, at: t }); save();
        return { ok: true, label: c.label };
      },
      /** Does a redeemed code open this look? */
      opens: (kind, id) => got.some(r => { const c = byId(r.id); return !!c && (c.opens === '*' || ((c.opens || {})[kind] || []).includes(id)); }),
      /** Redeemed codes that still exist, for Settings. */
      redeemed: () => got.filter(r => byId(r.id)).map(r => ({ id: r.id, at: r.at, label: byId(r.id).label })),
      /** For the account backup: what was redeemed, and adding what another device redeemed. merge returns how many were new. */
      dump: () => got.map(r => ({ id: r.id, at: r.at })),
      merge(a) { const more = tidy(a).filter(r => !has(r.id)); if (more.length) { got = got.concat(more); save(); } return more.length; },
    };
  }
  window.CODES = Object.assign(make(LIST), { LIST, make, hash, norm });
})();
