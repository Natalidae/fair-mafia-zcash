// Fair Mafia protocol, version 1 ("TMF1").
//
// Pure functions only: no network, no wallet. Everything a verifier needs to
// recompute a game from its public records lives here, so the same code runs
// in the host server, the CLI verifier and the tests.
//
// Flow
//   1. COMMIT  host picks a 32-byte secret S and publishes
//              commit = H("commit", gameId, S, setupHash) together with the
//              setup (seat names, role counts) in a shielded memo to the game's
//              public ledger address.
//   2. BEACON  the hash of the first block AFTER the commit block is the public
//              randomness. Nobody knows it when the commit is made, and the
//              miner who produces it does not know S.
//   3. DEAL    seed = H("seed", S, beaconHash). Roles are shuffled with seed.
//              Each seat gets a salted card; the Merkle root of all cards goes
//              to the ledger, and each player's own card + proof goes to that
//              player's address in an encrypted memo (only they can read it).
//   4. REVEAL  after the game the host publishes S. Anyone re-runs steps 1-3
//              and checks every record.

import { createHash, timingSafeEqual } from 'node:crypto';

export const VERSION = 'TMF1';
export const ROLES = Object.freeze(['mafia', 'doctor', 'sheriff', 'civilian']);
export const MAX_MEMO_BYTES = 512;
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 12;
export const MAX_NAME_LENGTH = 16;
/** The beacon is the block this many blocks after the block that mined COMMIT. */
export const BEACON_DELAY = 1;

const enc = new TextEncoder();

// ---------- small helpers ----------

function bytes(x) {
  if (x instanceof Uint8Array) return x;
  if (typeof x === 'string') return enc.encode(x);
  if (typeof x === 'number') {
    if (!Number.isInteger(x) || x < 0 || x > 0xffffffff) throw new Error(`bad integer ${x}`);
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, x);
    return b;
  }
  throw new Error('unsupported hash input');
}

/** Domain-separated SHA-256. Every part is length-prefixed, so ("ab","c") != ("a","bc"). */
export function H(label, ...parts) {
  const h = createHash('sha256');
  const tag = enc.encode(`${VERSION}/${label}`);
  h.update(bytes(tag.length)).update(tag);
  for (const p of parts) {
    const b = bytes(p);
    h.update(bytes(b.length)).update(b);
  }
  return new Uint8Array(h.digest());
}

export const b64u = {
  enc: (b) => Buffer.from(b).toString('base64url'),
  dec: (s) => {
    if (typeof s !== 'string' || !/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('bad base64url');
    return new Uint8Array(Buffer.from(s, 'base64url'));
  },
};

export function equalBytes(a, b) {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

// ---------- setup ----------

/**
 * Validate and normalise a game setup.
 * @param {{ gameId: string, players: string[], roles: { mafia:number, doctor:number, sheriff:number, civilian:number } }} setup
 */
export function normalizeSetup(setup) {
  const gameId = String(setup.gameId ?? '');
  if (!/^[a-z0-9]{6,16}$/.test(gameId)) throw new Error('gameId must be 6-16 lowercase letters or digits');
  const players = (setup.players ?? []).map((p) => String(p).trim());
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new Error(`a game needs ${MIN_PLAYERS}-${MAX_PLAYERS} players`);
  }
  for (const p of players) {
    if (!p || [...p].length > MAX_NAME_LENGTH || /[|\n\r]/.test(p)) {
      throw new Error(`player name "${p}" must be 1-${MAX_NAME_LENGTH} characters without "|"`);
    }
  }
  if (new Set(players.map((p) => p.toLowerCase())).size !== players.length) throw new Error('player names must be unique');
  const counts = ROLES.map((r) => Number(setup.roles?.[r] ?? 0));
  if (counts.some((c) => !Number.isInteger(c) || c < 0)) throw new Error('role counts must be whole numbers');
  if (counts.reduce((a, b) => a + b, 0) !== players.length) throw new Error('role counts must add up to the number of players');
  if (counts[0] < 1) throw new Error('a game needs at least one mafia');
  if (counts[0] * 2 >= players.length) throw new Error('mafia must be fewer than half of the players');
  return { gameId, players, roles: Object.fromEntries(ROLES.map((r, i) => [r, counts[i]])) };
}

/** Canonical compact JSON of a setup, as stored in the COMMIT memo. */
export function setupJson(setup) {
  const s = normalizeSetup(setup);
  return JSON.stringify({ p: s.players, r: ROLES.map((r) => s.roles[r]) });
}

export function parseSetupJson(gameId, json) {
  const o = JSON.parse(json);
  if (!o || !Array.isArray(o.p) || !Array.isArray(o.r) || o.r.length !== ROLES.length) throw new Error('bad setup json');
  return normalizeSetup({ gameId, players: o.p, roles: Object.fromEntries(ROLES.map((r, i) => [r, o.r[i]])) });
}

export function setupHash(setup) {
  const s = normalizeSetup(setup);
  return H('setup', s.gameId, setupJson(s));
}

// ---------- commit / beacon / seed ----------

export function commitment(gameId, secret, setup) {
  if (!(secret instanceof Uint8Array) || secret.length !== 32) throw new Error('secret must be 32 bytes');
  return H('commit', gameId, secret, setupHash(setup));
}

export function seedFrom(secret, beaconHashHex) {
  if (!/^[0-9a-f]{64}$/.test(beaconHashHex)) throw new Error('beacon must be a 64-hex block hash');
  return H('seed', secret, beaconHashHex);
}

/** Uniform integer in [0, n) from a deterministic stream; rejection sampling avoids modulo bias. */
function makeRng(seed) {
  let counter = 0;
  let pool = new Uint8Array(0);
  let pos = 0;
  const nextU32 = () => {
    if (pos + 4 > pool.length) { pool = H('rng', seed, counter++); pos = 0; }
    const v = new DataView(pool.buffer, pool.byteOffset + pos, 4).getUint32(0);
    pos += 4;
    return v;
  };
  return (n) => {
    const limit = Math.floor(0x100000000 / n) * n;
    for (;;) { const v = nextU32(); if (v < limit) return v % n; }
  };
}

/** Deterministic Fisher-Yates deal: returns the role of each seat, in seat order. */
export function dealRoles(setup, seed) {
  const s = normalizeSetup(setup);
  const deck = ROLES.flatMap((r) => Array(s.roles[r]).fill(r));
  const rand = makeRng(seed);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// ---------- cards and Merkle tree ----------

export function saltFor(secret, seat) {
  return H('salt', secret, seat).slice(0, 16);
}

export function cardLeaf(gameId, seat, role, salt) {
  if (!ROLES.includes(role)) throw new Error(`unknown role ${role}`);
  return H('leaf', gameId, seat, role, salt);
}

const ZERO = new Uint8Array(32);
const node = (l, r) => H('node', l, r);

function levels(leaves) {
  let size = 1;
  while (size < leaves.length) size *= 2;
  let level = [...leaves, ...Array(size - leaves.length).fill(ZERO)];
  const all = [level];
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) next.push(node(level[i], level[i + 1]));
    level = next;
    all.push(level);
  }
  return all;
}

export function merkleRoot(leaves) {
  const all = levels(leaves);
  return all[all.length - 1][0];
}

export function merkleProof(leaves, index) {
  const all = levels(leaves);
  const proof = [];
  let i = index;
  for (let d = 0; d < all.length - 1; d++) {
    proof.push(all[d][i ^ 1]);
    i >>= 1;
  }
  return proof;
}

export function verifyMerkle(leaf, index, proof, root) {
  let h = leaf;
  let i = index;
  for (const sib of proof) {
    h = i & 1 ? node(sib, h) : node(h, sib);
    i >>= 1;
  }
  return equalBytes(h, root);
}

/** Everything the host derives once the beacon is known. */
export function buildDeal(setup, secret, beaconHashHex) {
  const s = normalizeSetup(setup);
  const seed = seedFrom(secret, beaconHashHex);
  const roles = dealRoles(s, seed);
  const salts = roles.map((_, seat) => saltFor(secret, seat));
  const leaves = roles.map((role, seat) => cardLeaf(s.gameId, seat, role, salts[seat]));
  const root = merkleRoot(leaves);
  const cards = roles.map((role, seat) => ({
    gameId: s.gameId, seat, name: s.players[seat], role, salt: salts[seat], proof: merkleProof(leaves, seat),
  }));
  return { seed, roles, root, cards };
}

/** A player proves their role to the table: only their own card is opened. */
export function verifyCard(card, root) {
  const leaf = cardLeaf(card.gameId, card.seat, card.role, card.salt);
  return verifyMerkle(leaf, card.seat, card.proof, root);
}

// ---------- memos ----------
// Text memos, "|"-separated, always under 512 bytes.
//   TMF1|C|<gameId>|<commit>|<setup json>
//   TMF1|D|<gameId>|<beaconHeight>|<beaconHash>|<cards root>
//   TMF1|R|<gameId>|<seat>|<role>|<salt>|<proof, "." separated>      (private, to the player)
//   TMF1|X|<gameId>|<secret>

function checkSize(text) {
  const n = enc.encode(text).length;
  if (n > MAX_MEMO_BYTES) throw new Error(`memo is ${n} bytes, over ${MAX_MEMO_BYTES}`);
  return text;
}

export const memo = {
  commit: (setup, commit) => checkSize([VERSION, 'C', setup.gameId, b64u.enc(commit), setupJson(setup)].join('|')),
  deal: (gameId, beaconHeight, beaconHash, root) => checkSize([VERSION, 'D', gameId, beaconHeight, beaconHash, b64u.enc(root)].join('|')),
  role: (card) => checkSize([VERSION, 'R', card.gameId, card.seat, card.role, b64u.enc(card.salt), card.proof.map(b64u.enc).join('.')].join('|')),
  reveal: (gameId, secret) => checkSize([VERSION, 'X', gameId, b64u.enc(secret)].join('|')),
};

/** Parse any TMF1 memo. Returns null for memos that are not ours. Throws on malformed TMF1 memos. */
export function parseMemo(text) {
  if (typeof text !== 'string' || !text.startsWith(`${VERSION}|`)) return null;
  const f = text.split('|');
  const [, kind, gameId] = f;
  switch (kind) {
    case 'C': {
      // Setup JSON may itself contain "|"-free text only (names are validated), so rejoin is unnecessary.
      if (f.length !== 5) throw new Error('bad COMMIT memo');
      const setup = parseSetupJson(gameId, f[4]);
      return { kind: 'commit', gameId, commit: b64u.dec(f[3]), setup };
    }
    case 'D': {
      if (f.length !== 6 || !/^\d+$/.test(f[3]) || !/^[0-9a-f]{64}$/.test(f[4])) throw new Error('bad DEAL memo');
      return { kind: 'deal', gameId, beaconHeight: Number(f[3]), beaconHash: f[4], root: b64u.dec(f[5]) };
    }
    case 'R': {
      if (f.length !== 7 || !/^\d+$/.test(f[3]) || !ROLES.includes(f[4])) throw new Error('bad ROLE memo');
      return {
        kind: 'role', gameId, seat: Number(f[3]), role: f[4], salt: b64u.dec(f[5]),
        proof: f[6] ? f[6].split('.').map(b64u.dec) : [],
      };
    }
    case 'X': {
      if (f.length !== 4) throw new Error('bad REVEAL memo');
      return { kind: 'reveal', gameId, secret: b64u.dec(f[3]) };
    }
    default:
      throw new Error(`unknown TMF1 memo kind ${kind}`);
  }
}

/** Shareable "I am the sheriff" proof: a player's opened card as one short string. */
export const cardCode = {
  enc: (card) => ['TMF1CARD', card.gameId, card.seat, card.role, b64u.enc(card.salt), card.proof.map(b64u.enc).join('.')].join(':'),
  dec: (s) => {
    const f = String(s).trim().split(':');
    if (f.length !== 6 || f[0] !== 'TMF1CARD' || !/^\d+$/.test(f[2]) || !ROLES.includes(f[3])) throw new Error('not a TMF1 card code');
    return { gameId: f[1], seat: Number(f[2]), role: f[3], salt: b64u.dec(f[4]), proof: f[5] ? f[5].split('.').map(b64u.dec) : [] };
  },
};
