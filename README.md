# Fair Mafia: the host can't cheat

**Category V: Games & Entertainment** · Zcash Build Weekend Kazakhstan 2026 · Zcash **testnet**

Mafia is played by millions in Kazakhstan and around the world, in clubs, at universities and in Telegram groups. The weak point is always the same: **the host deals the roles**. The host can give a friend the sheriff card, put two strong players on the same mafia team, or quietly change who was who when the game ends. Players have no way to check.

Fair Mafia removes that trust. The roles are **sealed on Zcash before the game**. They are shuffled with a **block hash that nobody controlled**, and each player gets theirs in a **shielded memo that only their own wallet can decrypt**. After the game, anyone can re-deal the whole game from public data and compare.

A new rule falls out of it: **a player can prove their role at the table** ("I'm the sheriff!") by opening only their own sealed card. Everyone else's role stays secret.

---

## 1. Team

Solo project.

- Name: Asel Sagynbek (Асель Сагынбек)
- Role: everything: idea, product, protocol design, development with Claude Code, testing on testnet, demo video

## 2. Project Description

**What problem does it solve?**
In Mafia, Werewolf and similar hidden-role games, the host knows everything and players must simply trust them. In club tournaments with prizes, and in online Mafia, a dishonest host or a buggy bot decides the game. Today there is no way to show that the roles were dealt at random and never changed.

**Who is it for?**
Mafia clubs and tournament organisers, university game clubs, Telegram Mafia bots, and players who want to check the host.

**How does it work?**

```
 host                          Zcash testnet                          players
  │  secret S (32 bytes)
  │── COMMIT memo ───────────▶ ledger address: H(gameId, S, setup) + setup
  │                            mined in block h
  │                            block h+1 hash = beacon (randomness nobody controlled)
  │  seed = H(S, beacon) → Fisher–Yates shuffle → salted cards → Merkle root
  │── DEAL tx (one transaction, N+1 shielded outputs):
  │      ├─ memo to ledger: beacon height + hash, Merkle root of all cards
  │      └─ memo to each player: role + salt + Merkle proof ───────────▶ only that wallet decrypts it
  │                     … the game is played …
  │                                              "I'm the sheriff" → card code → checked against root
  │── REVEAL memo ───────────▶ ledger: S
  ▼
 auditor: empty wallet + ledger viewing key → reads COMMIT/DEAL/REVEAL → recomputes everything
```

The app has four screens (English and Russian):

| Screen | What it does |
|---|---|
| **Host** | Enter players (their own testnet address or a demo wallet) and role counts, then press *Seal roles on Zcash*. Shows the four on-chain steps with explorer links and a timeline. After the reveal it shows every role. |
| **Player phone** | What a player's own wallet decrypts: hold the card to peek at your role. Gives a *card code* for proving your role. |
| **Check a claim** | Paste a player's card code. The table checks it against the Merkle root published before the game. A forged role fails. |
| **Audit a game** | Imports only the published ledger viewing key into an empty wallet, scans testnet and recomputes the game. |

A standalone command-line auditor (`cli/verify.mjs`) does the same audit with no server.

## 3. Zcash Integration

**How does the project use Zcash?**

| Zcash feature | Used for |
|---|---|
| **Shielded memos** (ZIP 302) | All four record types (`COMMIT`, `DEAL`, `ROLE`, `REVEAL`) are text memos in shielded outputs. |
| **Multi-output transactions** | One `DEAL` transaction carries the public Merkle root *and* a private role memo for every player. Every card is delivered in the same block, atomically. |
| **Encryption to the recipient** | Each `ROLE` memo is encrypted to that player's address. The ledger key, other players and anyone else without that wallet's keys cannot read it. |
| **Full viewing keys** (ZIP 32 / ZIP 316) | The ledger account only *receives* records and never spends. Its UFVK is published so anyone can read `COMMIT/DEAL/REVEAL`, and it reveals nothing else. |
| **Block hashes** | The hash of block *COMMIT height + 1* is the shuffle beacon: unknown when the host commits, and not controlled by the host. |
| **Mined heights** | They give the order: COMMIT < beacon < DEAL ≤ REVEAL. Each step is checked against chain heights, not server clocks. |

**Which Zcash tools, libraries or protocols does it use?**
- [`@zcashlabs/zcash.js` 2.0.1](https://www.npmjs.com/package/@zcashlabs/zcash.js): the wallet (WASM Rust engine, local proving), shielded sends with memos, history, viewing-key export and import, light client.
- lightwalletd `testnet.zec.rocks` (ECC LightWalletD v0.7.0 on Zebra 8.0.0).
- Ironwood shielded pool (testnet, NU8), unified addresses, UFVK.
- Testnet faucet `faucet.testnet.valargroup.dev`; explorer `testnet.zecblock.com`.

**What information remains private, and who can access it?**

| Information | Who can see it | When |
|---|---|---|
| A player's role | That player's wallet | From the DEAL block |
| All roles | The host (as in any Mafia game) | From the DEAL block |
| All roles | Everyone | After REVEAL |
| Game setup (seat names, role counts), commitment, beacon, Merkle root | Anyone with the ledger viewing key | From the block they are mined in |
| Player addresses | The host. The chain shows only shielded outputs | Never published |
| Amounts and the host's balance | The host. The ledger key does not cover the host account | Never published |

Seat names are published in the COMMIT memo so the audit can name the seats. Use nicknames if that matters.

## 4. Installation

- **Prerequisites:** Node.js 22.3+ on Linux or macOS (the persistent Node wallet uses `flock`). Internet access to `testnet.zec.rocks:443` and, on the first send, `download.z.cash` (Sapling proving parameters, about 51 MB, checked against pinned SHA-256s).
- **Dependencies:** `@zcashlabs/zcash.js@2.0.1`, `@scure/bip39@2.4.0`. Nothing else: the server uses `node:http`, and the UI is plain HTML and JS with no build step.
- **Installation steps:**

```bash
git clone https://github.com/Natalidae/fair-mafia-zcash.git
```

```bash
cd fair-mafia-zcash
```

```bash
npm install
```

`npm install` runs `scripts/patch-sdk.mjs`, which makes two small, idempotent changes to the SDK (see *Known issues*).

## 5. Running the Project

- **Configuration requirements:** none for testnet. Optional environment variables:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8787` | HTTP port |
| `DATA_DIR` | `./data` | Wallet, mnemonic, games and host secrets (git-ignored) |
| `DEMO_SEATS` | `8` | Number of demo player wallets |
| `CONFIRMATIONS` | `1` | Confirmations before spending own change (testnet speed) |
| `ZCASH_LIGHTWALLETD` | `https://testnet.zec.rocks:443` | lightwalletd endpoint |

- **Commands to run the project:**

```bash
npm start
```

Open http://localhost:8787. On first start the host wallet is created in `data/host/`, with a new 24-word mnemonic in `data/host/host.mnemonic` (file mode 600). The status bar shows the host balance.

**Fund the host once.** Take `hostAddress` from http://localhost:8787/api/status and request 0.125 TAZ at https://faucet.testnet.valargroup.dev. One game costs about 0.0006 TAZ in fees, so one faucet payout covers about 200 games.

## 6. Testing

**Automated tests** (pure protocol, no network):

```bash
npm test
```

Expected: `# pass 12` and `# fail 0`. They cover hashing domain separation, setup validation, deterministic dealing and role counts, shuffle uniformity (4,000 deals), Merkle proofs for 1–12 players, forged role claims, and memo sizes for the largest game (12 players, 16-character names, all under 512 bytes). They also check that the verifier catches each kind of cheating: a swapped card, a wrong secret, a fake beacon, a late beacon (the host waiting for a "nicer" block) and a second COMMIT (a re-roll).

**End-to-end on testnet** (about 5 minutes, mostly waiting for blocks):

1. `npm start`, open http://localhost:8787, and fund the host if the balance is 0.
2. **Host** tab: press *Fill 8 demo players*, then *Seal roles on Zcash*. Watch the steps: COMMIT mined, beacon block, DEAL mined. Each step links to the explorer.
3. **Player phone** tab: pick a demo wallet and hold the card to see the role. Copy the card code.
4. **Check a claim** tab: paste the code, and it shows **Valid**. Change the role word in the code (for example `civilian` to `sheriff`), and it shows **Forged card**.
5. **Host** tab: press *End game and reveal*. After the REVEAL block, the seats show every role.
6. **Audit a game** tab: press *Verify*. Expected: **Honest game** and every check green.
7. Independent auditor, with no server database involved:

```bash
node cli/verify.mjs --game <game id> --key <ledger viewing key from /api/status> --from <COMMIT block - 5> --card <card code>
```

Expected: `HONEST GAME: every check passed.` and exit code 0.

**A real game on testnet that you can audit right now** (details and the ledger viewing key in [`docs/demo-game.md`](docs/demo-game.md)):

| Step | Block | Transaction |
|---|---|---|
| COMMIT | 4762900 | [`f69d2410…9c5425`](https://testnet.zecblock.com/tx/f69d241087cf5b9c600bc7102072bef9e8c7fd4aaa8d21e6887284b2e49c5425) |
| Beacon | 4762901 | block hash `000057c10909d600…11bc1e` |
| DEAL | 4762906 | [`27dce0e8…5bd2c4`](https://testnet.zecblock.com/tx/27dce0e85341f164b781d398527d9787b76443e373b7b14f329a05a5a65bd2c4) (9 shielded outputs in one transaction) |
| REVEAL | 4762910 | [`7083780b…4597d1`](https://testnet.zecblock.com/tx/7083780b2206210d6959290fc4cafb24efb9dd7ed328f2c0cd2293536c4597d1) |

## 7. Project Limitations

**Trust model: what it proves and what it does not.**
- ✅ The roles were fixed before the randomness existed, and the host could not pick the randomness.
- ✅ Every player received exactly the role the public deal gives them, and nobody changed it afterwards.
- ✅ A player can prove their own role to the table without revealing anyone else's.
- ⚠️ **The host still knows every role during the game**, as in normal Mafia, because the host runs the nights. Fair Mafia stops *rigged deals and changed results*. It does not stop a host from leaking roles to a friend. Removing the host entirely would need threshold or MPC dealing, which is future work.
- ⚠️ **Abort and retry:** a host who dislikes the beacon could abandon the game and start a new one. Every COMMIT is public on the ledger, so abandoned games are visible to everyone, and clubs can require one COMMIT per table per evening.
- ⚠️ The beacon is a single block hash. A miner could in theory grind it. Grinding a block to change a Mafia deal costs far more than it gains. The delay (`BEACON_DELAY`) can be raised, or several block hashes combined.

**Incomplete features:**
- Night actions and day votes are run by the host as usual. They are not recorded on chain.
- Players can bring their own wallet only if it can receive **Ironwood** testnet memos. Otherwise the host uses the built-in demo wallets, which is what the demo video shows. Sapling-only addresses are not supported, because the SDK's default policy spends only Ironwood funds.
- No mainnet mode. Testnet only; the code has not been audited.

**Known issues:**
- `@zcashlabs/zcash.js` 2.0.1 does not yet list lightwallet protocol `v0.7.0`, which `testnet.zec.rocks` now reports (the SDK knows `v0.7.0-pq.1`). `scripts/patch-sdk.mjs` adds `v0.7.0` to the accepted list; the SDK's own source comment says the messages it uses are unchanged. The script also lets the Node gRPC client honour `https_proxy` and `grpc_proxy` (no effect when they are not set).
- The SDK refuses zero-value payments, so each record output carries 1,000 zatoshi (0.00001 TAZ).
- The host wallet spends change after 1 confirmation (`CONFIRMATIONS=1`) so the DEAL can follow the beacon block quickly. Use more for anything of value.
- If the server stops between building and broadcasting the DEAL, that game cannot resume and a new game must be started. A COMMIT or DEAL that was already broadcast is never sent twice.

---

### Repository map

```
lib/protocol.mjs   pure protocol: commitment, beacon seed, shuffle, salted cards, Merkle tree, memo formats
lib/verify.mjs     pure verifier: one check per rule, plus one per player card shown
lib/chain.mjs      Zcash layer on zcash.js: host/ledger/seat accounts, batched memo sends, memo reading, view-only scan
lib/game.mjs       resumable game engine (COMMIT → beacon → DEAL → REVEAL)
server/index.mjs   HTTP API + static UI (node:http)
public/            UI (EN / RU)
cli/verify.mjs     standalone auditor
test/              node:test suite
```

### Memo formats (all under 512 bytes)

```
TMF1|C|<gameId>|<commit b64url>|{"p":[seat names],"r":[mafia,doctor,sheriff,civilian]}
TMF1|D|<gameId>|<beacon height>|<beacon hash hex>|<cards Merkle root b64url>
TMF1|R|<gameId>|<seat>|<role>|<salt b64url>|<Merkle proof b64url, "." separated>     (private, to the player)
TMF1|X|<gameId>|<secret b64url>
```

All hashes are SHA-256 with domain separation (`TMF1/<label>`) and length-prefixed fields. The shuffle is Fisher–Yates driven by a SHA-256 counter stream, with rejection sampling so there is no modulo bias.

### What was built during the Build Weekend, and AI use

Everything in this repository was written during Zcash Build Weekend (19–20 December 2026); nothing was reused from earlier projects. The team designed the protocol and the product. **Claude Code (Anthropic) was used heavily as a coding assistant**: it wrote most of the code, the tests and the first draft of this README, and ran the testnet experiments with the team. Third-party code is used only through the npm dependencies listed above, under their licenses.

### License

MIT
