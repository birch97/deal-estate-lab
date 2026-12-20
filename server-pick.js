/* Deal Estate: which server to use. Loaded right after config.js.
   The lab has a server of its own (config.js -> labServer, worker "deal-estate-lab"), which can run Quick Play games
   itself so nobody's phone holds other players' cards. Until that server answers, the lab keeps using the live
   game's server (config.js -> server) exactly as before.
     DE_SRV.base    the server address in use        DE_SRV.games  it runs Quick Play games (hidden hands)
     DE_SRV.sid     it takes secret room ids          DE_SRV.lab    it's the lab's own server
     DE_SRV.ready   a promise that settles once the choice is made (at most ~2.5 s after the page loads) */
(function () {
  'use strict';
  const CFG = window.DE_CONFIG || {};
  const S = window.DE_SRV = { base: CFG.server || '', games: false, sid: false, lab: false, ready: null };
  const health = (url, ms) => new Promise(res => {
    if (!url || !window.fetch) return res(null);
    const ctl = window.AbortController ? new AbortController() : null;
    const t = setTimeout(() => { if (ctl) ctl.abort(); res(null); }, ms);
    fetch(url.replace(/\/+$/, '') + '/health', { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(r => r.ok ? r.json() : null).then(j => { clearTimeout(t); res(j); }, () => { clearTimeout(t); res(null); });
  });
  const pick = async () => {
    if (CFG.lab && CFG.labServer && !/[?&]liveserver=1/.test(location.search)) {
      const h = await health(CFG.labServer, 2500);
      if (h && h.ok && h.lab) { S.base = CFG.labServer.replace(/\/+$/, ''); S.games = !!h.games; S.sid = !!h.sid; S.lab = true; return; }
    }
    if (S.base) { const h = await health(S.base, 2500); if (h && h.sid) S.sid = true; }
  };
  S.ready = pick().catch(() => { });
  // the account token is kept per server, so signing in on one never confuses the other
  S.key = k => (S.lab ? k + '-lab' : k);
})();
