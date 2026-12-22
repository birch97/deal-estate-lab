# Online backend

Online play runs on the game's own server: a Cloudflare Worker with three Durable Objects, in `server/`.
The app points at it with `config.js` → `server`. Clear that setting and the game falls back to the public
MQTT relays (rooms and Quick Play only, no accounts or friends).

| Path | Object | What it does |
|---|---|---|
| `/room/<id>` | `Room`, one per room | Relays each player's presence (game state, moves, chat) to the others. |
| `/match` | `Matchmaker`, one | Holds the Quick Play queue and runs the countdowns. |
| `/social` | `Social`, one | Accounts (Sign in with Apple), friends, requests, online status and invites. |
| `/game/<id>` | `Game`, one per Quick Play game | Lab server only (`GAMES=1`): runs the game itself, sends each seat its own view. |
| `/admin` | `Social` | The owner's page: gives chosen accounts every item. Off without `ADMIN_KEY`. |
| `/health` | | Status JSON for the deploy check and `server-pick.js` (`lab`, `games`, `sid`). |

All of it fits the free Workers plan (SQLite-backed Durable Objects, hibernating WebSockets).

## Privacy

- **Rooms:** the room code never leaves the device. The app stretches it with PBKDF2 into an AES-GCM key and an opaque room id. The server only sees that id and ciphertext, keeps presence in memory only, and forgets it when the room empties.
- **Accounts:** Sign in with Apple with no scopes, so Apple shares no email and no name. The server stores a salted SHA-256 hash of Apple's app-specific user id, the player name, color and avatar, a random friend code, friends, requests and invites (kept 10 minutes). Session tokens are stored hashed.
- **Friends** see each other's player name, avatar and status (online, in a room lobby with its code, in a game, searching). Nobody else sees anything.
- **Delete account** (Friends tab) erases every row for that account at once, including the stats backup.
- **Server-run games (lab):** a Quick Play game on the lab server is not end-to-end encrypted, because the server deals
  the cards and checks the moves. It sees the moves and hands of that game and deletes it 10 minutes after it ends.
  Friend rooms stay encrypted.
- **Backups:** signed-in players' stats and Locker are stored with the account (400 KB at most).
- Sessions last 180 days and renew while in use.

## Quick Play rules

Settings live in `server/wrangler.jsonc` → `vars` (`QP_COUNTDOWN_SEC`, `QP_TABLE`), and the app's `config.js` → `quickPlay` should match.

- A lone player keeps searching until a second human is found. There is no "play with bots now" option.
- Once two are matched, a countdown runs (12 s, 15 s at most). Each new human who joins restarts it.
- When it ends, or the table (4) is full, the group goes to a fresh room. The first player hosts and fills empty seats with Medium bots, labeled as bots.
- A player who leaves is replaced by a bot. A player who drops is played by a bot after `dropTakeoverSec` and gets their seat back on return.

## Lab server

The lab repo deploys its own worker, `deal-estate-lab` (`server/wrangler.jsonc`, vars `LAB=1` and `GAMES=1`), at
`https://deal-estate-lab.dealestateonline.workers.dev`. `.github/workflows/deploy-lab-server.yml` runs the smoke test
locally, deploys, then checks the live lab server. It needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in this
repo's secrets. Until it is deployed, the lab client keeps using the live server.

## All items for chosen players

**Has no effect today:** every Locker item is open to everyone. The flag is kept for the day some items are locked; the
app would then check `SOCIAL.allItems()`.

The owner can unlock every Locker item, now and later, on any account.

1. Once: add a repository secret `ADMIN_KEY` (a random password of 24 characters or more), then run **Deploy lab server**
   from the Actions tab. To change the key, change the secret and run it again.
2. Open `/admin` on the server's address, enter the key and the player's friend code (Friends tab, once signed in).
   The same page lists flagged players and can take the flag back.

An open app hears at once; others see it the next time they connect. It follows the account to a new phone and is erased
with the account. After it is taken back, locked looks can't be picked again, but one already equipped stays on.

- The flag is stored and changed only on the server. Which looks an app shows as locked is still decided on the player's
  device, so anything sold for money needs its own server or App Store check.
- Players must be signed in, which today works only in the iOS app (see "Later" for the website).
- Tell App Review about it in the review notes: Apple doesn't allow undocumented features.

## Deploying

`.github/workflows/deploy-server.yml` deploys on every push to `main` that touches `server/`, then smoke-tests the live address. It needs two **repository** secrets under Settings → Secrets and variables → Actions → *Repository secrets*:

- `CLOUDFLARE_API_TOKEN`: a token made from the "Edit Cloudflare Workers" template.
- `CLOUDFLARE_ACCOUNT_ID`: the account id from the Cloudflare dashboard.

The address is `https://deal-estate.dealestateonline.workers.dev`. You can also run the workflow by hand from the Actions tab.

Local development:

```bash
cd server && npm install
export ADMIN_KEY=local-test-key-0123456789abcdef
printf 'DEV_AUTH=1\nADMIN_KEY=%s\n' "$ADMIN_KEY" > .dev.vars   # test sign-ins, local only; never set DEV_AUTH on the live server
npx wrangler dev                      # http://127.0.0.1:8787
npm run smoke:local                   # rooms, Quick Play, accounts, friends, invites, all-items flag
```

Open the game with `?devauth=1` and point `config.js` → `server` at the local address to try friends in a browser.

## Optional: revoke Apple sign-in when an account is deleted

Apple recommends that deleting an account also revokes the app's Sign in with Apple grant. The server does this when three secrets are set (`npx wrangler secret put <name>` in `server/`):

- `APPLE_TEAM_ID`: your 10-character Team ID.
- `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY`: a key with Sign in with Apple enabled (Certificates, Identifiers & Profiles → Keys), the `.p8` file's contents.

Without them, deleting an account still erases everything on our server; the player can remove the app from Settings → Apple ID → Sign in with Apple.

## Later

- Server-run games in friend rooms, so no one at the table can read other hands.
- **Push notifications** for invites while the app is closed (APNs key plus a small sender in `Social`). Today an invite to an offline friend waits 10 minutes and shows when they open the game.
- **Sign in with Apple on the website** needs a Services ID and a verified domain; add the Services ID to `APPLE_CLIENT_IDS`.
- **Remove-ads purchase.** `ads.js` already skips all ads when `localStorage['de-noads'] === '1'`.
- **Universal links** so invite links open the app.
