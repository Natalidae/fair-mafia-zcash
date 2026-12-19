#!/usr/bin/env node
// Standalone auditor. Needs no host database and no spending key.
//
//   node cli/verify.mjs --game <id> --key <ledger viewing key> --from <height> [--card TMF1CARD:...]...
//
// It opens an empty in-memory wallet, imports only the ledger's viewing key,
// scans testnet from --from, reads the game's records, fetches the beacon block
// from the chain and recomputes the deal. Exit code 0 = honest game.

import { parseArgs } from 'node:util';
import { readLedgerWithViewingKey, blockHash } from '../lib/chain.mjs';
import { verifyGame } from '../lib/verify.mjs';
import { cardCode } from '../lib/protocol.mjs';

const { values } = parseArgs({
  options: {
    game: { type: 'string' },
    key: { type: 'string' },
    from: { type: 'string' },
    card: { type: 'string', multiple: true, default: [] },
    json: { type: 'boolean', default: false },
  },
});
if (!values.game || !values.key || !values.from) {
  console.error('usage: node cli/verify.mjs --game <id> --key <ufvk> --from <height> [--card <code>]...');
  process.exit(2);
}

const ledger = await readLedgerWithViewingKey(values.key, Number(values.from));
const v = await verifyGame({
  gameId: values.game, ledger, blockHash, playerCards: values.card.map((c) => cardCode.dec(c)),
});

if (values.json) {
  console.log(JSON.stringify(v, null, 2));
} else {
  for (const c of v.checks) console.log(`${c.ok ? '✓' : '✗'} ${c.id.padEnd(15)} ${c.detail}`);
  if (v.result) {
    console.log('\nRecomputed deal:');
    for (const s of v.result.seats) console.log(`  ${String(s.seat + 1).padStart(2)}. ${s.name.padEnd(16)} ${s.role}`);
  }
  console.log(`\n${v.ok ? 'HONEST GAME: every check passed.' : 'FAILED: see the ✗ lines above.'}`);
}
process.exit(v.ok ? 0 : 1);
