// Recompute a finished game from its public records and report every check.
// Pure: the caller supplies the ledger records (decrypted with the published
// viewing key) and a function that returns the real chain hash of a block.

import {
  BEACON_DELAY, ROLES, buildDeal, commitment, equalBytes, b64u, verifyCard, normalizeSetup,
} from './protocol.mjs';

/**
 * @param {object} input
 * @param {string} input.gameId
 * @param {Array<{ memo: object, height: number|null, txid: string }>} input.ledger  parsed TMF1 memos seen on the ledger
 * @param {(height:number) => Promise<string>} input.blockHash  real chain hash at a height (hex)
 * @param {Array<object>} [input.playerCards]  role memos that players received privately (optional)
 * @returns {Promise<{ ok: boolean, checks: Array<{ id:string, ok:boolean, detail:string }>, result?: object }>}
 */
export async function verifyGame({ gameId, ledger, blockHash, playerCards = [] }) {
  const checks = [];
  const check = (id, ok, detail) => { checks.push({ id, ok: Boolean(ok), detail }); return Boolean(ok); };
  const mine = ledger.filter((r) => r.memo?.gameId === gameId);
  const of = (kind) => mine.filter((r) => r.memo.kind === kind);
  const commits = of('commit'); const deals = of('deal'); const reveals = of('reveal');

  // 1. exactly one of each record, all mined
  check('single-commit', commits.length === 1, `${commits.length} COMMIT record(s) on the ledger`);
  check('single-deal', deals.length === 1, `${deals.length} DEAL record(s) on the ledger`);
  check('single-reveal', reveals.length === 1, `${reveals.length} REVEAL record(s) on the ledger`);
  if (commits.length !== 1 || deals.length !== 1 || reveals.length !== 1) return finish();
  const [c] = commits; const [d] = deals; const [x] = reveals;
  if (!check('mined', [c, d, x].every((r) => Number.isInteger(r.height)),
    `COMMIT at ${c.height ?? 'unmined'}, DEAL at ${d.height ?? 'unmined'}, REVEAL at ${x.height ?? 'unmined'}`)) return finish();

  const setup = normalizeSetup(c.memo.setup);
  const secret = x.memo.secret;
  if (!check('secret-format', secret.length === 32, `revealed secret is ${secret.length} bytes`)) return finish();

  // 2. the revealed secret opens the commitment made before the game
  check('commit-opens', equalBytes(commitment(gameId, secret, setup), c.memo.commit),
    'H(gameId, secret, setup) equals the COMMIT value');

  // 3. the beacon is the block right after COMMIT, and it is the real chain block
  const expected = c.height + BEACON_DELAY;
  check('beacon-height', d.memo.beaconHeight === expected,
    `DEAL used block ${d.memo.beaconHeight}; rules require ${expected} (COMMIT block + ${BEACON_DELAY})`);
  let chainHash = null;
  try { chainHash = await blockHash(d.memo.beaconHeight); } catch (e) { chainHash = null; }
  check('beacon-hash', chainHash === d.memo.beaconHash,
    chainHash ? `chain hash ${chainHash.slice(0, 16)}… ${chainHash === d.memo.beaconHash ? 'matches' : 'differs from'} DEAL` : 'could not read the beacon block from the chain');

  // 4. ordering: DEAL could only be built after the beacon existed; REVEAL after the deal
  check('order', d.height > d.memo.beaconHeight && x.height >= d.height,
    `beacon ${d.memo.beaconHeight} < DEAL ${d.height} <= REVEAL ${x.height}`);

  // 5. re-deal from scratch and compare with the published card root
  const deal = buildDeal(setup, secret, d.memo.beaconHash);
  check('deal-root', equalBytes(deal.root, d.memo.root), 'cards re-dealt from secret + beacon give the published Merkle root');
  const counts = Object.fromEntries(ROLES.map((r) => [r, deal.roles.filter((x2) => x2 === r).length]));
  check('role-counts', ROLES.every((r) => counts[r] === setup.roles[r]),
    ROLES.map((r) => `${r} ${counts[r]}/${setup.roles[r]}`).join(', '));

  // 6. every private card a player shows must be the card the deal gave them
  for (const card of playerCards.filter((p) => p.gameId === gameId)) {
    const want = deal.cards[card.seat];
    const same = want && want.role === card.role && equalBytes(want.salt, card.salt) && verifyCard(card, d.memo.root);
    check(`card-${card.seat}`, same,
      `seat ${card.seat + 1} (${setup.players[card.seat] ?? '?'}) received "${card.role}"${same ? ', matches the deal' : `, but the deal says "${want?.role}"`}`);
  }

  return finish({
    setup, beaconHeight: d.memo.beaconHeight, beaconHash: d.memo.beaconHash,
    root: b64u.enc(deal.root),
    seats: deal.roles.map((role, seat) => ({ seat, name: setup.players[seat], role })),
    txids: { commit: c.txid, deal: d.txid, reveal: x.txid },
  });

  function finish(result) {
    return { ok: checks.length > 0 && checks.every((k) => k.ok), checks, result };
  }
}
