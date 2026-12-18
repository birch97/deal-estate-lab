# Deal Estate Lab

**Test copy of Deal Estate** for trying new cards before they go into the live game. Play it at https://birch97.github.io/deal-estate-lab/ .
The live game stays in [birch97/deal-estate](https://github.com/birch97/deal-estate). This copy keeps its own rooms, saved games and Quick Play queue (`lab: true` in `config.js`), so testers here never land in a live game.

## Test cards

| Card | Copies | Bank value | What it does |
|---|---|---|---|
| Pickpocket | 3 | $3M | Take one random card from the hand of a player you choose. Can be Noped. |
| Hand Swap | 2 | $5M | Swap your whole hand with a player you choose. Can be Noped. |
| Skip | 2 | $4M | The next player loses their next turn. With 2 players you go again. Can be Noped. |
| Reverse | 2 | $1M | Turn order flips direction. Needs 3+ players (bank it in a 2-player game). |

The deck is the classic 106 cards plus these 9, for 115. `npm run test:cards` checks the deck, the deal and every test card.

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
