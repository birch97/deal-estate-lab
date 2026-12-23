# Deal Estate Lab

**Test copy of Deal Estate** for trying new cards before they go into the live game. Play it at https://birch97.github.io/deal-estate-lab/ .
The live game stays in [birch97/deal-estate](https://github.com/birch97/deal-estate). This copy keeps its own rooms, saved games and Quick Play queue (`lab: true` in `config.js`), so testers here never land in a live game.

## Test cards

| Card | Copies | Bank value | What it does |
|---|---|---|---|
| Pickpocket | 3 | $3M | Take one random card from the hand of a player you choose. Can be Noped. |
| Skip | 2 | $4M | The next player loses their next turn. With 2 players you go again. Can be Noped. |

The deck is the classic 106 cards plus these 5, for 111. `npm run test:cards` checks the deck, the deal and every test card.

## Profile and stats (lab)

The avatar at the top left of the title screen opens the **Profile**: name and friend code, your headline numbers and
last 10 games, then Stats, Match history, Records & rivals, Friends, Locker, Settings and Help.

- `stats.js`: one record per game, kept on the device (`de-stats`, pending game in `de-stats-cur`). Modes are fixed when
  the game starts: **Online** (every seat a person), **Mixed** (you, another person and a bot) and **Bots**. A bot that
  takes over a seat later never changes the mode.
- Counting: if someone else leaves, a bot takes the seat and your result counts. If you leave a running game it is
  **Left**, a loss in Online and Mixed but not in Bots. Leaving before everyone has had 2 turns is **No contest** and is
  not counted. A game you leave and come back to is never counted twice.
- **Edge** = wins ÷ fair share (1 ÷ players, added up over your games), so 1.00× is average at any table size. It shows
  after 10 games in a view.
- Stats tabs: All (activity only, never a blended win rate), Online, Mixed (by people at the table) and Bots (by
  difficulty, and difficulty × table size). Filters: last 30 days, this season (quarter), all time, 2P to 5P.
- Records & rivals: personal bests, and head to head with friends (matched by friend code) with a Nemesis tag.
- Settings: practice bots and table size, Confirm End turn, sound, chat pop-ups, other players' emotes, game invites,
  blocked players, reduce motion. Stats & data: what the profile leads with, bot games in history, a fresh start that
  archives the old record, and CSV / JSON export.
- `engine.js` keeps per-seat counters in `P.k` (turns, collected, paid, steals, Nopes), a game id `S.gid` and the first
  player `S.fp`. `npm run test:stats` checks the counting rules and the Edge math.
- Signed in, stats and the Locker back up to your account (`STATS.dump` / `merge`, `backupSync` in `app.js`), so a
  new device gets them back. Showing a friend's own stats is not built yet.

## Lab server and server-run Quick Play

The lab has its own server, `deal-estate-lab` (see `docs/BACKEND.md`), with separate accounts and friends from the
live game. `server-pick.js` asks it for `/health` at start-up and uses it only if it answers as the lab; otherwise the
lab falls back to the live server as before. Add `?liveserver=1` to force the live one.

On the lab server, Quick Play games run on the server (`Game` object): each player only receives their own hand
(`DE.viewFor`), moves are checked there, and bots take over drop-outs and idle players. Friend rooms stay
player-hosted (P2P), now with checks that refuse a broken or forged game state.

## Graphics (lab)

`gfx.js` loads before `kit.js` and holds the shader work; everything is still made in code, with no image or model files.

- **Shadows:** PCSS (sharp where things touch, softer with distance) replaces the PCFSoft filter in three's shader chunk.
- **Ambient occlusion:** baked once per model in `GFX.occlude` (called by `KIT.bake(root, ao, floorY)`), plus contact shade under props.
- **Surface detail:** `KIT.mat(..., { grain })` = clay, cloth, wood, rock, metal or none, from one shared noise picture.
- **Skylines:** displaced ground (`LAND`, `rise`), fractal trees (`fractal`, `leafy`), cut-out leaves (`leafTex`, `cards`), carved
  rock (`carve`). `EX` sets each place's haze, mirror, mist, light beams and undergrowth.
- **Water:** `GFX.water` runs ripples and foam along a flow map. **Mirrors:** `GFX.Mirror`, for glossy tables and wet or polished ground.
- **Particles** move in the shader (`GFX.points`). **Bloom** only picks up glowing surfaces, so white cards never glow.
- **Speed:** phones draw one mirror, every other frame. If frames run slow while something moves, `GFX.pace` steps down: no mirrors, then a
  slightly softer picture, then no bloom. Profile > Settings > Graphics has Auto, High and Basic (`de-gfx`).

## New in this round (lab)

- **Board names:** a tag with each player's face and name floats by their properties. The in-game menu has a switch
  for it. The version from before this is kept on the `backup/lab-before-board-names` branch.
- **Guided first game:** the first practice game offers "Play with tips"; How to play (Profile, or the in-game menu) has a button for it too.
- **Practice selector:** Practice vs bots on the title screen opens a table where you seat 1 to 4 bots and pick the
  difficulty; the bots shown are the ones you play. **Play** on the title card starts at once with your last choices.
- **While you were away:** after 20 s or more in the background, a short summary of what changed.
- **Pile counts** in the status bar and in the history sheet.
- **Away from keyboard:** after 60 s without a move on your turn, others can let a bot play for you until you are back.
- **Play again with this table** after a game, and **Back to your game?** on the title screen after a restart.
- **Watch a friend** from the Friends list when they are in a game.
- **Every look is open:** all Locker items are available to every player from the start.
- Name and chat filter catches spaced-out and look-alike spellings.
- A smaller three.js build (`vendor/three.lab.min.js`, about 20% smaller; `npm run build:three`,
  `npm run check:three`).

## Tests

`npm test` runs the rules, cards, stats, brand and three.js checks. `.github/workflows/tests.yml` runs them on every
push and pull request, plus the server smoke test against `wrangler dev`.

---

# Deal Estate

A 3D online property card game for 2 to 5 players, playable in any modern browser.

- Quick Play: get matched with other players online. A countdown starts once a second player is found, and bots fill any empty seats.
- Host a game, text friends the room code, and play together from anywhere.
- Online rooms, Quick Play and friends run on the game's own Cloudflare server (`server/`, Workers + Durable Objects). Room traffic is encrypted end to end with a key made from the room code, so the server only sees an opaque id.
- Friends: sign in with Apple in the profile panel (Friends tab), add friends by code or from a room, see who's online and invite them to your table in one tap.
- Practice offline against bots at Easy, Medium or Hard. The bot logic lives in `engine.js` (`botMove`); Medium and Hard score positions using only what a player at the table could know.

Hosted with GitHub Pages: Settings → Pages → Branch `main` → Save.

## iOS app

The same game ships as an iOS app (Capacitor 9). Version 1.0 has no ads; the ad code can be switched back on later (see the build doc).

```bash
npm install
npm run ios:sync   # copies the game into www/ and syncs ios/
npm run ios:open   # opens Xcode (macOS)
```

- [docs/APP-STORE-BUILD.md](docs/APP-STORE-BUILD.md): build steps and the pre-submission checklist.
- [docs/BACKEND.md](docs/BACKEND.md): the online server, privacy, deploying.

## Locker and cosmetics (lab)

The title screen has bottom tabs: **Play** (Quick Play, Host, Join a room, Practice), **Locker** and **Friends**.
The Locker replaces the old profile popup: sixteen kinds of looks with about 15 to 30 to choose from in each (ten
characters), saved looks and Randomize. `npm run test:catalog` checks the whole catalog.

- `loadout.js`: the catalog. Which kinds exist, their items, the saved loadout (`de-loadout`,
  `de-seen`), and `seat()` / `cleanSeat()` / `room()`, which say what travels to other players. Start here to add a look.
- `kit.js`: the shared art kit (materials, shapes, canvas icons, disposal). `avatars.js`: the characters.
- What each file holds: `tables.js`, `dice.js`, `plates.js` (nameplates), `moves.js` (emotes, reactions, celebrations),
  `wear.js` (hats, eyewear, neckwear, back), `cards.js` (card backs and shader finishes), `buildings.js`,
  `skylines.js`, `sounds.js` (sound packs, quick chat, seat colors). `cosmetics.js` has the cores they plug into.
- `victories.js`: the painted, animated win screens. `victory.js` / `victory.css`: the older HTML ones, and the layer over
  the default win panel. The panel's buttons stay underneath, docked at the bottom.
- `locker.js` / `locker.css`: the Locker screen, its live 3D preview and the small pictures, drawn as they scroll into view.
- Who sees what: the host's table (`S.tb`), skyline (`S.sk`) and card back on the deck are the room's. Each seat's own
  looks travel in the game state (`dc`, `vs`, `np`, `rx`, `cl`, `bl`, `cb`, `fn`, `ac`); emotes go out in presence
  (`emo`) like chat; sounds and quick chat stay on your device. Unknown ids fall back to the default. The game server
  (`server/src/index.js`) copies the same keys, so deploy it after adding a kind.