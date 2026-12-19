# Demo game `tvvdbxkdx6` (Zcash testnet)

A real 8-player game, played with the host server in this repository on 19 December 2026.

| | |
|---|---|
| Players | Aibek, Dana, Erlan, Madina, Nurlan, Saule, Timur, Zhanna |
| Roles | 2 mafia, 1 doctor, 1 sheriff, 4 civilians |
| COMMIT | block 4762900 · [`f69d241087cf5b9c600bc7102072bef9e8c7fd4aaa8d21e6887284b2e49c5425`](https://testnet.zecblock.com/tx/f69d241087cf5b9c600bc7102072bef9e8c7fd4aaa8d21e6887284b2e49c5425) |
| Beacon | block 4762901 · hash `000057c10909d60066959cfe1e5e80cafd7d60aa492b8cd39fb27fb43b11bc1e` |
| DEAL | block 4762906 · [`27dce0e85341f164b781d398527d9787b76443e373b7b14f329a05a5a65bd2c4`](https://testnet.zecblock.com/tx/27dce0e85341f164b781d398527d9787b76443e373b7b14f329a05a5a65bd2c4) |
| REVEAL | block 4762910 · [`7083780b2206210d6959290fc4cafb24efb9dd7ed328f2c0cd2293536c4597d1`](https://testnet.zecblock.com/tx/7083780b2206210d6959290fc4cafb24efb9dd7ed328f2c0cd2293536c4597d1) |

## Ledger viewing key

This key can only read the game ledger (COMMIT, DEAL and REVEAL records). It cannot spend, and it cannot read the private role memos sent to players.

```
uviewtest1rlgfjmv6vnhfwk420pmgmscqk5ckyyeesc4vlyp7n5mn6zsnr6vg4rvxv5u37wumsduumr7c7f2rxgr4g9pg3pwec4fzaqxjen9808s2uzzaye4h5wf8trn3jl6rw0qa2zfmyxhug0qmsplmy5043tw2ya56ghsfs7yz6ujg6ke4vjp784v9lhypdjrqxwn0ypm7rs6wewsww92an9f5xn4t9a56v8tzc2u9yu5s4ejvkuca0glr258zxlvks28smmse4px645gjyd7pzjwk6nds2m3t00qygvcry9l7k4m027s4edwa46qlwwpjv59hczwq65eyswzs3z5rhr7t3xncaw8hfxw7xkum3vmearg9pq85nmumek7ntwgqpat9h2z8acm4u2pzjhsnh0q3hj0xzv3ecne208f9xlwy8zk6ve3j7gx82t9hsptuxn390dptdtn6kt520krs5l32se8yg529wwhwq6hlkw754w6lcq5dpctzkaay
```

## Card codes three players received

Each code is a player's own opened card. The role memos themselves stay encrypted to the players' wallets.

```
TMF1CARD:tvvdbxkdx6:0:civilian:Y9wOC5WyZy1uIZvrfwFh8Q:NecU8Iz5Xaduyqzn7FiXEx5Lmiwd7fUrMFzBXJnyHMM.qVTLlPadKOSMt63_CznVUWOe3PEhh0_PrJk6ScwImbE.Hmm_0o7KPE0xmomYT5AtT-4nJOVZgQG0E-U1VZylEZc
TMF1CARD:tvvdbxkdx6:1:civilian:_yBOfdzbEIFHSPQvBAAkPA:LT08AXam0FwTvKkEpSet7c_CSwdAjfQaoTih52Y0saU.qVTLlPadKOSMt63_CznVUWOe3PEhh0_PrJk6ScwImbE.Hmm_0o7KPE0xmomYT5AtT-4nJOVZgQG0E-U1VZylEZc
TMF1CARD:tvvdbxkdx6:2:sheriff:emK8lpbwtt24zWXIHjBjYQ:VZr_kSpwWFUYLCDhfTGrl_-VTXGzQZVDGtMfO_SINtc.4aBlfDrlA0W3ny0AG57Jjp68cUZOfXex-jsRtzmNjDw.Hmm_0o7KPE0xmomYT5AtT-4nJOVZgQG0E-U1VZylEZc
```

## Audit it yourself

After `npm install`, with no server and no host data:

```bash
node cli/verify.mjs --game tvvdbxkdx6 --from 4762895 --key uviewtest1rlgfjmv6vnhfwk420pmgmscqk5ckyyeesc4vlyp7n5mn6zsnr6vg4rvxv5u37wumsduumr7c7f2rxgr4g9pg3pwec4fzaqxjen9808s2uzzaye4h5wf8trn3jl6rw0qa2zfmyxhug0qmsplmy5043tw2ya56ghsfs7yz6ujg6ke4vjp784v9lhypdjrqxwn0ypm7rs6wewsww92an9f5xn4t9a56v8tzc2u9yu5s4ejvkuca0glr258zxlvks28smmse4px645gjyd7pzjwk6nds2m3t00qygvcry9l7k4m027s4edwa46qlwwpjv59hczwq65eyswzs3z5rhr7t3xncaw8hfxw7xkum3vmearg9pq85nmumek7ntwgqpat9h2z8acm4u2pzjhsnh0q3hj0xzv3ecne208f9xlwy8zk6ve3j7gx82t9hsptuxn390dptdtn6kt520krs5l32se8yg529wwhwq6hlkw754w6lcq5dpctzkaay --card TMF1CARD:tvvdbxkdx6:0:civilian:Y9wOC5WyZy1uIZvrfwFh8Q:NecU8Iz5Xaduyqzn7FiXEx5Lmiwd7fUrMFzBXJnyHMM.qVTLlPadKOSMt63_CznVUWOe3PEhh0_PrJk6ScwImbE.Hmm_0o7KPE0xmomYT5AtT-4nJOVZgQG0E-U1VZylEZc --card TMF1CARD:tvvdbxkdx6:1:civilian:_yBOfdzbEIFHSPQvBAAkPA:LT08AXam0FwTvKkEpSet7c_CSwdAjfQaoTih52Y0saU.qVTLlPadKOSMt63_CznVUWOe3PEhh0_PrJk6ScwImbE.Hmm_0o7KPE0xmomYT5AtT-4nJOVZgQG0E-U1VZylEZc --card TMF1CARD:tvvdbxkdx6:2:sheriff:emK8lpbwtt24zWXIHjBjYQ:VZr_kSpwWFUYLCDhfTGrl_-VTXGzQZVDGtMfO_SINtc.4aBlfDrlA0W3ny0AG57Jjp68cUZOfXex-jsRtzmNjDw.Hmm_0o7KPE0xmomYT5AtT-4nJOVZgQG0E-U1VZylEZc
```

Output on 19 December 2026:

```
✓ single-commit   1 COMMIT record(s) on the ledger
✓ single-deal     1 DEAL record(s) on the ledger
✓ single-reveal   1 REVEAL record(s) on the ledger
✓ mined           COMMIT at 4762900, DEAL at 4762906, REVEAL at 4762910
✓ secret-format   revealed secret is 32 bytes
✓ commit-opens    H(gameId, secret, setup) equals the COMMIT value
✓ beacon-height   DEAL used block 4762901; rules require 4762901 (COMMIT block + 1)
✓ beacon-hash     chain hash 000057c10909d600… matches DEAL
✓ order           beacon 4762901 < DEAL 4762906 <= REVEAL 4762910
✓ deal-root       cards re-dealt from secret + beacon give the published Merkle root
✓ role-counts     mafia 2/2, doctor 1/1, sheriff 1/1, civilian 4/4
✓ card-0          seat 1 (Aibek) received "civilian", matches the deal
✓ card-1          seat 2 (Dana) received "civilian", matches the deal
✓ card-2          seat 3 (Erlan) received "sheriff", matches the deal

Recomputed deal:
   1. Aibek            civilian
   2. Dana             civilian
   3. Erlan            sheriff
   4. Madina           civilian
   5. Nurlan           doctor
   6. Saule            civilian
   7. Timur            mafia
   8. Zhanna           mafia

HONEST GAME: every check passed.
```

Try a forged claim: change `civilian` to `sheriff` in the first card code. The `card-0` check then fails ("seat 1 (Aibek) received \"sheriff\", but the deal says \"civilian\"") and the exit code is 1.
