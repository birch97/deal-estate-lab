/* Deal Estate — launch settings. Change these before an App Store build; nothing else needs editing.
   Loaded first by index.html, in both the website and the iOS app. */
window.DE_CONFIG = {
  // LAB BUILD: a test copy of the game for trying new cards. Keeps its rooms, saved games and Quick Play queue
  // apart from the live game, so testers here are never matched with players on the live site.
  lab: true,

  // Public web address of the game. Invite links shared from the iOS app point here,
  // so friends without the app can still join from Safari.
  publicUrl: 'https://birch97.github.io/deal-estate-lab/',
  // App Store page, once the app is live. When set, text invites add it under the room code
  // so friends without the app can get it. Leave empty until then.
  appStoreUrl: '',
  privacyUrl: 'https://birch97.github.io/deal-estate-lab/privacy.html',
  supportUrl: 'https://birch97.github.io/deal-estate-lab/support.html',
  termsUrl: 'https://birch97.github.io/deal-estate-lab/terms.html',

  // Support inbox: shown on the support, privacy and terms pages, and where player and ad reports go.
  // Required for the App Store (guideline 1.2 needs a way to reach you and to report abuse).
  contact: { email: 'dealestateonline@gmail.com' },

  // The game's own server (Cloudflare Workers + Durable Objects, code in server/). Online rooms, Quick Play,
  // accounts and friends all go through it. Leave empty to fall back to the public MQTT relays below
  // (no accounts or friends then). Every player must use the same setting.
  server: 'https://deal-estate.dealestateonline.workers.dev',
  // The lab's own server (worker "deal-estate-lab", deployed by .github/workflows/deploy-lab-server.yml). When it
  // answers, the lab uses it for everything online and Quick Play games run on it with hidden hands. Until then
  // the lab uses `server` above, as before. Add ?liveserver=1 to the page address to force the live server.
  labServer: 'https://deal-estate-lab.dealestateonline.workers.dev',

  // Fallback room relays (MQTT over secure WebSockets), used only when `server` is empty. The two public test brokers work for friends-and-family play,
  // but their operators offer no uptime promise. Before launch, put your own broker first
  // (see docs/BACKEND.md), e.g. 'wss://<your-id>.emqxsl.com:8084/mqtt'. Every player must use the same list.
  relays: ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'],
  // Credentials for your own broker, if it requires them (leave empty for the public test brokers).
  relayUser: '',
  relayPass: '',

  // Quick Play matchmaking. A lone player keeps searching until a second human is found. Then a countdown runs,
  // restarting each time another human joins, and when it ends the host fills the empty seats with bots.
  quickPlay: {
    countdownSec: 12,      // 5 to 15. With `server` set, the server's QP_COUNTDOWN_SEC (server/wrangler.jsonc) runs the clock; keep the two equal
    tableSize: 4,          // seats per Quick Play game (2 to 5); a full table of humans starts right away
    botLevel: 'medium',    // bots that fill empty seats and take over for players who leave
    dropTakeoverSec: 10,   // a player who loses connection mid-game is played by a bot after this long (they can come back)
    botsAfterSec: 20,      // a player searching alone this long is offered "Play with bots now"
  },

  // Ads (iOS app only; the website never shows ads). Off for now: see `enabled` below. The ids are Google's official TEST ids,
  // which always serve test ads. Replace them with your real AdMob ids before submitting,
  // and set the same app id as GADApplicationIdentifier in ios/App/App/Info.plist.
  ads: {
    // MASTER SWITCH. false = no ads of any kind (not even test ads), and no consent or tracking prompts.
    // Flip to true when you're ready to launch with ads.
    enabled: false,
    testing: true,                                         // set to false for the App Store build
    appId: 'ca-app-pub-3940256099942544~1458002511',
    banner: 'ca-app-pub-3940256099942544/2934735716',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
    interstitialEveryGames: 1,                              // show at most one after every N finished games
    interstitialMinGapSec: 180,                             // and never more often than this
    // Highest ad content rating allowed (Apple 2.5.18: ads must suit the app's age rating).
    // Match it to the age rating you pick in App Store Connect: 4+ 'General', 9+ 'ParentalGuidance', 13+ 'Teen'.
    maxAdContentRating: 'Teen',
  },
};
