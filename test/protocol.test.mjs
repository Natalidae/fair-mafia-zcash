import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  ROLES, H, buildDeal, cardCode, commitment, dealRoles, memo, merkleProof, merkleRoot, normalizeSetup,
  parseMemo, seedFrom, verifyCard, verifyMerkle, MAX_MEMO_BYTES, MAX_PLAYERS,
} from '../lib/protocol.mjs';
import { verifyGame } from '../lib/verify.mjs';

const setup = {
  gameId: 'astana01',
  players: ['Aibek', 'Dana', 'Erlan', 'Madina', 'Nurlan', 'Saule', 'Timur', 'Zhanna'],
  roles: { mafia: 2, doctor: 1, sheriff: 1, civilian: 4 },
};
const secret = new Uint8Array(32).fill(7);
const beacon = 'ab'.repeat(32);

test('hash is domain separated and length prefixed', () => {
  assert.notDeepEqual(H('x', 'ab', 'c'), H('x', 'a', 'bc'));
  assert.notDeepEqual(H('x', 'a'), H('y', 'a'));
});

test('setup validation rejects bad games', () => {
  assert.throws(() => normalizeSetup({ ...setup, players: ['a', 'b', 'c'] }), /players/);
  assert.throws(() => normalizeSetup({ ...setup, roles: { ...setup.roles, civilian: 3 } }), /add up/);
  assert.throws(() => normalizeSetup({ ...setup, roles: { mafia: 4, doctor: 0, sheriff: 0, civilian: 4 } }), /fewer than half/);
  assert.throws(() => normalizeSetup({ ...setup, players: [...setup.players.slice(1), 'dana'] }), /unique/);
  assert.throws(() => normalizeSetup({ ...setup, players: ['A|B', ...setup.players.slice(1)] }), /without/);
  assert.throws(() => normalizeSetup({ ...setup, gameId: 'Bad Id' }), /gameId/);
});

test('deal is deterministic and keeps the role counts', () => {
  const seed = seedFrom(secret, beacon);
  const a = dealRoles(setup, seed);
  assert.deepEqual(a, dealRoles(setup, seed));
  for (const r of ROLES) assert.equal(a.filter((x) => x === r).length, setup.roles[r]);
});

test('a different beacon or secret gives a different deal', () => {
  const base = dealRoles(setup, seedFrom(secret, beacon)).join();
  let changed = 0;
  for (let i = 0; i < 20; i++) {
    if (dealRoles(setup, seedFrom(secret, i.toString(16).padStart(64, '0'))).join() !== base) changed++;
  }
  assert.ok(changed >= 18, `only ${changed}/20 beacons changed the deal`);
});

test('shuffle is close to uniform: each seat is mafia about 2/8 of the time', () => {
  const N = 4000;
  const mafiaAt = Array(8).fill(0);
  for (let i = 0; i < N; i++) {
    dealRoles(setup, H('t', i)).forEach((r, seat) => { if (r === 'mafia') mafiaAt[seat]++; });
  }
  for (const n of mafiaAt) assert.ok(Math.abs(n / N - 0.25) < 0.035, `seat mafia rate ${n / N}`);
});

test('merkle proofs verify for every leaf and fail when tampered', () => {
  for (const size of [1, 2, 3, 5, 8, 12]) {
    const leaves = Array.from({ length: size }, (_, i) => H('leaf-test', i));
    const root = merkleRoot(leaves);
    for (let i = 0; i < size; i++) {
      const proof = merkleProof(leaves, i);
      assert.ok(verifyMerkle(leaves[i], i, proof, root));
      if (size > 1) assert.ok(!verifyMerkle(leaves[i], (i + 1) % size, proof, root));
    }
  }
});

test('a player card proves its role, a forged card does not', () => {
  const { cards, root } = buildDeal(setup, secret, beacon);
  for (const c of cards) assert.ok(verifyCard(c, root));
  const c = cards[0];
  const fake = ROLES.find((r) => r !== c.role);
  assert.ok(!verifyCard({ ...c, role: fake }, root), 'claiming another role must fail');
  const roundTrip = cardCode.dec(cardCode.enc(c));
  assert.ok(verifyCard(roundTrip, root));
});

test('memos round-trip and fit in 512 bytes for the largest game', () => {
  const big = {
    gameId: 'zzzzzzzzzzzzzzzz',
    players: Array.from({ length: MAX_PLAYERS }, (_, i) => `Player-name-${String(i).padStart(4, '0')}`),
    roles: { mafia: 3, doctor: 1, sheriff: 1, civilian: MAX_PLAYERS - 5 },
  };
  const s = randomBytes(32);
  const c = commitment(big.gameId, s, big);
  const deal = buildDeal(big, s, beacon);
  const texts = [
    memo.commit(normalizeSetup(big), c),
    memo.deal(big.gameId, 4762900, beacon, deal.root),
    ...deal.cards.map(memo.role),
    memo.reveal(big.gameId, s),
  ];
  for (const t of texts) {
    assert.ok(new TextEncoder().encode(t).length <= MAX_MEMO_BYTES, `${t.length}: ${t.slice(0, 30)}`);
    assert.equal(parseMemo(t).gameId, big.gameId);
  }
  const role = parseMemo(texts[2]);
  assert.ok(verifyCard(role, deal.root));
  assert.equal(parseMemo('hello'), null);
  assert.throws(() => parseMemo('TMF1|Q|x'), /unknown/);
});

// ----- full verifier -----

function honestLedger({ commitHeight = 100 } = {}) {
  const s = normalizeSetup(setup);
  const beaconHeight = commitHeight + 1;
  const deal = buildDeal(s, secret, beacon);
  const ledger = [
    { txid: 'c'.repeat(64), height: commitHeight, memo: parseMemo(memo.commit(s, commitment(s.gameId, secret, s))) },
    { txid: 'd'.repeat(64), height: beaconHeight + 1, memo: parseMemo(memo.deal(s.gameId, beaconHeight, beacon, deal.root)) },
    { txid: 'e'.repeat(64), height: beaconHeight + 20, memo: parseMemo(memo.reveal(s.gameId, secret)) },
  ];
  const chain = { [beaconHeight]: beacon };
  return { ledger, deal, blockHash: async (h) => chain[h] ?? '00'.repeat(32) };
}

test('verifier passes an honest game', async () => {
  const { ledger, deal, blockHash } = honestLedger();
  const cards = deal.cards.map((c) => parseMemo(memo.role(c)));
  const v = await verifyGame({ gameId: setup.gameId, ledger, blockHash, playerCards: cards });
  assert.ok(v.ok, JSON.stringify(v.checks.filter((c) => !c.ok)));
  assert.equal(v.result.seats.length, 8);
});

test('verifier catches a host who swaps one player card', async () => {
  const { ledger, deal, blockHash } = honestLedger();
  const cards = deal.cards.map((c) => parseMemo(memo.role(c)));
  const victim = cards.findIndex((c) => c.role === 'civilian');
  cards[victim] = { ...cards[victim], role: 'mafia' };
  const v = await verifyGame({ gameId: setup.gameId, ledger, blockHash, playerCards: cards });
  assert.ok(!v.ok);
  assert.deepEqual(v.checks.filter((c) => !c.ok).map((c) => c.id), [`card-${victim}`]);
});

test('verifier catches a wrong secret, a fake beacon and a late beacon', async () => {
  {
    const { ledger, blockHash } = honestLedger();
    ledger[2] = { ...ledger[2], memo: { ...ledger[2].memo, secret: new Uint8Array(32).fill(9) } };
    const v = await verifyGame({ gameId: setup.gameId, ledger, blockHash });
    assert.ok(v.checks.find((c) => c.id === 'commit-opens').ok === false);
  }
  {
    const { ledger } = honestLedger();
    const v = await verifyGame({ gameId: setup.gameId, ledger, blockHash: async () => 'cd'.repeat(32) });
    assert.ok(v.checks.find((c) => c.id === 'beacon-hash').ok === false);
  }
  {
    // the host waits for a "nicer" block: beacon is not commit+1
    const { ledger, blockHash } = honestLedger();
    ledger[1] = { ...ledger[1], memo: { ...ledger[1].memo, beaconHeight: 105 } };
    const v = await verifyGame({ gameId: setup.gameId, ledger, blockHash });
    assert.ok(v.checks.find((c) => c.id === 'beacon-height').ok === false);
  }
});

test('verifier refuses a game with two commits (re-roll attempt)', async () => {
  const { ledger, blockHash } = honestLedger();
  ledger.push({ ...ledger[0], txid: 'f'.repeat(64), height: 99 });
  const v = await verifyGame({ gameId: setup.gameId, ledger, blockHash });
  assert.ok(!v.ok);
  assert.equal(v.checks.find((c) => c.id === 'single-commit').ok, false);
});
