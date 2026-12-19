// Game orchestrator: drives one game through COMMIT -> beacon -> DEAL -> play -> REVEAL,
// persisting every step so a restart resumes where it stopped.

import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import {
  BEACON_DELAY, b64u, buildDeal, commitment, memo, normalizeSetup,
} from './protocol.mjs';
import { blockHash, tipHeight } from './chain.mjs';

export const STATES = ['committing', 'committed', 'dealing', 'playing', 'revealing', 'revealed'];
const ACTIVE = ['committing', 'committed', 'dealing', 'revealing'];

export class GameStore {
  constructor(dir) {
    this.dir = dir;
    mkdirSync(join(dir, 'games'), { recursive: true });
    mkdirSync(join(dir, 'secrets'), { recursive: true, mode: 0o700 });
  }

  path(id) { return join(this.dir, 'games', `${id}.json`); }
  secretPath(id) { return join(this.dir, 'secrets', `${id}.key`); }

  list() {
    return readdirSync(join(this.dir, 'games')).filter((f) => f.endsWith('.json'))
      .map((f) => this.get(f.slice(0, -5))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  get(id) {
    if (!/^[a-z0-9]{6,16}$/.test(id) || !existsSync(this.path(id))) return null;
    return JSON.parse(readFileSync(this.path(id), 'utf8'));
  }

  save(game) {
    game.updatedAt = new Date().toISOString();
    const tmp = `${this.path(game.id)}.tmp`;
    writeFileSync(tmp, JSON.stringify(game, null, 2));
    renameSync(tmp, this.path(game.id));
    return game;
  }

  /** The host's secret never leaves this file until REVEAL. */
  secret(id) { return new Uint8Array(readFileSync(this.secretPath(id))); }
  storeSecret(id, secret) { writeFileSync(this.secretPath(id), secret, { mode: 0o600, flag: 'wx' }); }
}

export function newGameId() {
  // 10 chars of [a-z0-9]
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  return [...randomBytes(10)].map((b) => alphabet[b % alphabet.length]).join('');
}

/**
 * @param {ReturnType<typeof import('./chain.mjs').openHost>} host  opened host wallet
 * @param {GameStore} store
 */
export function createEngine(host, store, { log = console.log } = {}) {
  const running = new Map();

  function event(game, text, extra = {}) {
    game.timeline.push({ at: new Date().toISOString(), text, ...extra });
    store.save(game);
    log(`[${game.id}] ${text}`);
  }

  async function seatAddress(seat) {
    return seat.address ?? host.address(`seat-${seat.demoSeat}`);
  }

  /** Create a game and start it. players: [{ name, address? }] (no address = demo wallet) */
  async function create({ players, roles }) {
    const id = newGameId();
    const setup = normalizeSetup({ gameId: id, players: players.map((p) => p.name), roles });
    if (players.filter((p) => !p.address).length > host.seatCount) {
      throw new Error(`only ${host.seatCount} demo wallets are available; give the other players a testnet address`);
    }
    let demo = 0;
    const seats = players.map((p, i) => ({
      seat: i, name: setup.players[i],
      address: p.address?.trim() || null,
      demoSeat: p.address?.trim() ? null : demo++,
    }));
    const secret = new Uint8Array(randomBytes(32));
    store.storeSecret(id, secret);
    const game = store.save({
      id, createdAt: new Date().toISOString(), state: 'committing', setup, seats,
      ledgerAddress: await host.address('ledger'),
      commit: null, deal: null, reveal: null, error: null, timeline: [],
    });
    event(game, 'Game created; host secret generated and kept offline');
    run(id);
    return game;
  }

  function run(id) {
    if (running.has(id)) return running.get(id);
    const p = step(id).then((g) => { if (g?.error) { g.error = null; store.save(g); } }).catch((e) => {
      const game = store.get(id);
      if (game) { game.error = e.message; event(game, `Error: ${e.message} (will retry)`); }
      setTimeout(() => { const g = store.get(id); if (g && ACTIVE.includes(g.state)) run(id); }, 30_000);
    }).finally(() => running.delete(id));
    running.set(id, p);
    return p;
  }

  async function send(game, outputs, key) {
    const { txid } = await host.sendMemos(outputs, `${game.id}-${key}`);
    if (!txid) throw new Error(`${key} was not broadcast`);
    return txid;
  }

  // Each phase: send once (the txid is saved before waiting), then wait for the block.
  // After a restart a saved txid is only waited for, never sent again: a second
  // COMMIT or DEAL would make the game fail verification.
  async function step(id) {
    let game = store.get(id);
    const secret = store.secret(id);

    if (game.state === 'committing') {
      if (!game.commit?.txid) {
        const value = commitment(id, secret, game.setup);
        const text = memo.commit(game.setup, value);
        event(game, 'Sending COMMIT to the public ledger');
        const txid = await send(game, [{ to: game.ledgerAddress, memo: text }], 'commit');
        game = store.get(id);
        game.commit = { txid, memo: text, value: b64u.enc(value), height: null };
        event(game, 'COMMIT broadcast; waiting for a block', { txid });
      }
      const mined = await host.waitMined(game.commit.txid);
      game = store.get(id);
      game.commit.height = mined.height;
      game.state = 'committed';
      event(game, `COMMIT mined in block ${mined.height}; roles will be shuffled with block ${mined.height + BEACON_DELAY}`, { txid: mined.txid });
    }

    if (game.state === 'committed') {
      const beaconHeight = game.commit.height + BEACON_DELAY;
      while ((await tipHeight()) < beaconHeight) await sleep(10_000);
      const beaconHash = await blockHash(beaconHeight);
      const deal = buildDeal(game.setup, secret, beaconHash);
      const outputs = [{ to: game.ledgerAddress, memo: memo.deal(id, beaconHeight, beaconHash, deal.root) }];
      for (const seat of game.seats) outputs.push({ to: await seatAddress(seat), memo: memo.role(deal.cards[seat.seat]) });
      game = store.get(id);
      game.deal = { beaconHeight, beaconHash, root: b64u.enc(deal.root), txid: null, height: null };
      game.state = 'dealing';
      event(game, `Beacon block ${beaconHeight} is ${beaconHash.slice(0, 12)}…; dealing ${game.seats.length} sealed role cards in one transaction`);
      const txid = await send(game, outputs, 'deal');
      game = store.get(id);
      game.deal.txid = txid;
      event(game, 'DEAL broadcast: ledger root + one encrypted memo per player', { txid });
    }

    if (game.state === 'dealing') {
      if (!game.deal?.txid) throw new Error('DEAL was interrupted before broadcast; start a new game');
      const mined = await host.waitMined(game.deal.txid);
      game = store.get(id);
      game.deal.height = mined.height;
      game.state = 'playing';
      event(game, `DEAL mined in block ${mined.height}. Players can open their cards. Play!`, { txid: mined.txid });
    }

    if (game.state === 'revealing') {
      if (!game.reveal?.txid) {
        event(game, 'Sending REVEAL: the host secret becomes public');
        const txid = await send(game, [{ to: game.ledgerAddress, memo: memo.reveal(id, secret) }], 'reveal');
        game = store.get(id);
        game.reveal = { txid, height: null };
        event(game, 'REVEAL broadcast; waiting for a block', { txid });
      }
      const mined = await host.waitMined(game.reveal.txid);
      game = store.get(id);
      game.reveal.height = mined.height;
      game.state = 'revealed';
      event(game, `REVEAL mined in block ${mined.height}. Anyone can now verify the whole game.`, { txid: mined.txid });
    }
    return store.get(id);
  }

  function reveal(id) {
    const game = store.get(id);
    if (!game) throw new Error('no such game');
    if (game.state !== 'playing') throw new Error(`cannot reveal a game in state "${game.state}"`);
    game.state = 'revealing';
    event(game, 'Host ended the game');
    run(id);
    return store.get(id);
  }

  function resumeAll() {
    for (const g of store.list()) if (ACTIVE.includes(g.state)) run(g.id);
  }

  return { create, reveal, run, resumeAll, busy: (id) => running.has(id) };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
