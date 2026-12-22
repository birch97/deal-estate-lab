// Copies the game into www/ for the iOS app. The website serves the same files straight from the repo root.
import { cpSync, mkdirSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const FILES = ['index.html', 'config.js', 'ads.js', 'net-relay.js', 'server-pick.js', 'net-cloud.js', 'matchmaker.js', 'social.js', 'engine.js', 'art.js', 'kit.js', 'avatars.js', 'codes.js', 'cosmetics.js', 'tables.js', 'dice.js', 'plates.js', 'moves.js', 'wear.js', 'cards.js', 'buildings.js', 'skylines.js', 'sounds.js', 'victories.js', 'victory.js', 'victory.css', 'loadout.js', 'scene.js', 'locker.js', 'locker.css', 'stats.js', 'profile.js', 'profile.css', 'app.js',
  'privacy.html', 'support.html', 'terms.html', 'legal.js', 'icon-180.png', 'icon-192.png', 'vendor'];
execFileSync(process.execPath, ['scripts/check-brand.mjs'], { stdio: 'inherit' });
// Apple guideline 1.2 needs published contact information and a working report route.
{
  const ctx = {}; new Function('window', readFileSync('config.js', 'utf8'))(ctx);
  const c = (ctx.DE_CONFIG && ctx.DE_CONFIG.contact) || {};
  if (!c.email) console.warn('\n*** WARNING: set contact.email in config.js before submitting to the App Store. ***\n' +
    '    Without it the Report buttons have nowhere to send reports.\n');
}
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const f of FILES) { if (!existsSync(f)) throw new Error('missing ' + f); cpSync(f, 'www/' + f, { recursive: true }); }
console.log('www/ ready (' + FILES.length + ' entries)');
