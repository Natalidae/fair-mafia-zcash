// Zcash testnet layer, on @zcashlabs/zcash.js.
//
// One wallet database holds the host's accounts, all from one mnemonic:
//   index 0  "host"    pays fees, sends every record
//   index 1  "ledger"  public bulletin board: receives COMMIT / DEAL / REVEAL.
//                      Its full viewing key is published, so anyone can read
//                      those memos. It never spends, so the key shows nothing else.
//   index 2+ "seat-N"  demo player wallets, so the whole flow can be shown on
//                      one machine. Real players give their own testnet address.
//
// Role memos go from "host" straight to each player address. They are encrypted
// to the player, so neither the ledger key nor anyone else can read them.

import {
  accountIndex, createLightClient, createWalletClient, resolveBirthday, viewing, formatZec,
} from '@zcashlabs/zcash.js';
import { generateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseMemo } from './protocol.mjs';

export const ENDPOINT = process.env.ZCASH_LIGHTWALLETD ?? 'https://testnet.zec.rocks:443';
export const NETWORK = 'testnet';
export const EXPLORER_TX = 'https://testnet.zecblock.com/tx/';
export const ADDRESS_REQUEST = Object.freeze({ format: 'unified', transparent: 'omit', sapling: 'omit', ironwood: 'require' });
/** Amount carried by each record output (the SDK refuses zero-value payments): 0.00001 TAZ. */
export const RECORD_AMOUNT = 1000n;
export const CONFIRMATIONS = Number(process.env.CONFIRMATIONS ?? 1);

const HOST = 0; const LEDGER = 1; const SEAT0 = 2;

let lightPromise;
export function light() {
  lightPromise ??= createLightClient(ENDPOINT, { network: NETWORK });
  return lightPromise;
}

export async function blockHash(height) {
  const state = await (await light()).getTreeState({ height });
  if (state.point.height !== height) throw new Error(`server returned block ${state.point.height}, asked ${height}`);
  return String(state.point.hash);
}

export async function tipHeight() {
  return (await (await light()).getTip()).height;
}

/** A previous process may still be releasing the database lock for a moment. */
async function openWithRetry(open, tries = 15) {
  for (let i = 1; ; i++) {
    try { return await open(); } catch (e) {
      if (e?.code !== 'STORAGE_BUSY' || i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

/** Opens (and on first run creates) the host wallet in `dir`. */
export async function openHost(dir, { seats = 8 } = {}) {
  mkdirSync(dir, { recursive: true });
  const phrasePath = join(dir, 'host.mnemonic');
  if (!existsSync(phrasePath)) writeFileSync(phrasePath, generateMnemonic(wordlist, 256), { mode: 0o600 });
  const phrase = readFileSync(phrasePath, 'utf8').trim();
  const mnemonic = () => new TextEncoder().encode(phrase);

  const wallet = await openWithRetry(() => createWalletClient(ENDPOINT, {
    network: NETWORK,
    storage: { kind: 'node-filesystem', path: join(dir, 'wallet') },
    // Testnet demo speed: spend own change after 1 confirmation instead of 3,
    // so DEAL can follow COMMIT one block later. Raise for real-money use.
    confirmations: { trusted: CONFIRMATIONS, untrusted: CONFIRMATIONS, allowZeroConfirmationShielding: false },
  }));

  const names = ['host', 'ledger', ...Array.from({ length: seats }, (_, i) => `seat-${i}`)];
  let existing = await wallet.accounts.list();
  let birthday;
  for (let i = existing.length; i < names.length; i++) {
    birthday ??= await resolveBirthday({ light: await light(), firstScanHeight: (await tipHeight()) - 5 });
    const m = mnemonic();
    try {
      const r = await wallet.accounts.import({ mnemonic: m, accountIndex: accountIndex(i), birthday, name: names[i] });
      await r.signer.dispose();
    } finally { m.fill(0); }
  }
  existing = await wallet.accounts.list();
  const byName = Object.fromEntries(existing.map((a) => [a.name, a]));

  // The host account signs; nothing else ever needs to.
  const m = mnemonic();
  let signer;
  try { signer = await wallet.accounts.restoreSigner({ accountId: byName.host.id, mnemonic: m }); } finally { m.fill(0); }
  const binding = await wallet.accounts.attachSigner({ accountId: byName.host.id, signer });
  if (binding.state !== 'ready') throw new Error('host signer is not ready');

  const addressCache = new Map();
  let ledgerUfvk = null;
  // The wallet database has one owner: run every wallet call one at a time.
  let queue = Promise.resolve();
  const locked = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };
  const api = {
    wallet,
    accounts: byName,
    seatCount: seats,

    async address(name) {
      if (!addressCache.has(name)) {
        const a = await locked(() => wallet.addresses.next({ accountId: byName[name].id, request: ADDRESS_REQUEST }));
        addressCache.set(name, a.address);
      }
      return addressCache.get(name);
    },

    /** Full viewing key of the ledger account: safe to publish, it only ever receives game records. */
    async ledgerViewingKey() {
      if (ledgerUfvk) return ledgerUfvk;
      // A memory signer answers only for its own account, so derive the ledger one briefly.
      const m = mnemonic();
      let ledgerSigner;
      try {
        await queue;
        ledgerSigner = await wallet.accounts.restoreSigner({ accountId: byName.ledger.id, mnemonic: m });
        const descriptor = await ledgerSigner.getAccount({ network: wallet.network, selector: { kind: 'derived', accountIndex: accountIndex(LEDGER) } });
        ledgerUfvk = await viewing.export({ account: descriptor, format: 'ufvk', acknowledge: 'discloses-viewing-authority' });
        return ledgerUfvk;
      } finally {
        m.fill(0);
        await ledgerSigner?.dispose();
      }
    },

    sync() {
      return locked(async () => {
        const s = await wallet.sync();
        return { height: s.scan?.fullyScannedHeight ?? null, done: s.targetReached };
      });
    },

    async balance() {
      const b = await locked(() => wallet.getBalance({ accountId: byName.host.id }));
      if (!b.amounts) return null;
      return { total: formatZec(b.amounts.total), spendable: formatZec(b.amounts.ironwood.spendable), pending: formatZec(b.amounts.ironwood.pendingSpendability + b.amounts.ironwood.changePendingConfirmation) };
    },

    /**
     * One transaction, many memo outputs. Returns the txid once broadcast.
     * @param {Array<{ to: string, memo: string, amount?: bigint }>} outputs
     */
    sendMemos(outputs, idempotencyKey) {
      return locked(() => sendNow(outputs, idempotencyKey));
    },

    /** Polls until txid is in a block; returns { txid, height }. */
    async waitMined(txid, { timeoutMs = 20 * 60_000, everyMs = 10_000 } = {}) {
      const start = Date.now();
      for (;;) {
        const h = await locked(async () => {
          await wallet.sync();
          const tx = await wallet.getTransaction({ txid });
          return tx?.accounts?.find((a) => a.minedHeight != null)?.minedHeight ?? null;
        });
        if (h != null) return { txid, height: h };
        if (Date.now() - start > timeoutMs) throw new Error(`transaction ${txid} not mined after ${timeoutMs / 1000}s`);
        await new Promise((r) => setTimeout(r, everyMs));
      }
    },

    /** TMF1 memos received by an account, with their transaction and height. */
    memosFor(name) {
      return locked(() => readMemos(wallet, byName[name].id));
    },

    async close() {
      await queue;
      try { await binding.dispose(); } finally {
        try { await signer.dispose(); } finally { await wallet.close(); }
      }
    },
  };
  return api;

  async function hasPendingChange() {
    const b = await wallet.getBalance({ accountId: byName.host.id });
    const iw = b.amounts?.ironwood;
    return Boolean(iw && (iw.changePendingConfirmation > 0n || iw.pendingSpendability > 0n));
  }

  async function sendNow(outputs, idempotencyKey) {
      const payments = outputs.map((o) => ({ to: o.to, amount: o.amount ?? RECORD_AMOUNT, memo: { text: o.memo } }));
      let pending;
      for (let attempt = 1; ; attempt++) {
        await wallet.sync();
        try {
          pending = await wallet.send({
            accountId: byName.host.id,
            ...(payments.length === 1 ? payments[0] : { payments }),
            ...(idempotencyKey ? { idempotencyKey } : {}),
          });
          break;
        } catch (e) {
          // A new block between sync and proposal: sync again and retry.
          if (e?.code === 'SYNC_REQUIRED' && attempt < 5) continue;
          // Our own change from the previous record is still unconfirmed: wait for the next block.
          if (e?.code === 'INSUFFICIENT_FUNDS' && attempt < 40 && await hasPendingChange()) {
            await new Promise((r) => setTimeout(r, 10_000));
            continue;
          }
          throw e;
        }
      }
      const snap = await pending.snapshot();
      const txid = snap.steps.map((st) => st.txid).filter(Boolean).map(String).at(-1) ?? null;
      return { txid, pending };
  }
}

/** Read all TMF1 memos an account received. Works for view-only accounts too. */
export async function readMemos(wallet, accountId) {
  const out = [];
  let cursor;
  do {
    const page = await wallet.getHistory({ accountId, ...(cursor ? { cursor } : {}), limit: 100 });
    for (const entry of page.items) {
      const tx = await wallet.getTransaction({ txid: entry.txid });
      for (const o of tx?.outputs ?? []) {
        if (!o.receivingAccountIds?.includes(accountId) || o.memo?.kind !== 'text') continue;
        let parsed = null;
        try { parsed = parseMemo(o.memo.text); } catch { parsed = null; }
        if (parsed) out.push({ txid: String(entry.txid), height: entry.minedHeight ?? null, memo: parsed, text: o.memo.text });
      }
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return out;
}

/**
 * Independent verifier wallet: imports only the published ledger viewing key into
 * a throwaway in-memory wallet, scans from `fromHeight`, and returns the records.
 */
export async function readLedgerWithViewingKey(ufvk, fromHeight) {
  const wallet = await createWalletClient(ENDPOINT, { network: NETWORK, storage: { kind: 'memory' } });
  try {
    const birthday = await resolveBirthday({ light: await light(), firstScanHeight: fromHeight });
    const account = await wallet.accounts.import({ viewingKey: ufvk, birthday, viewOnly: true, name: 'ledger (view only)' });
    const s = await wallet.sync();
    if (!s.targetReached) throw new Error('view-only scan stopped early');
    return await readMemos(wallet, account.id);
  } finally {
    await wallet.close();
  }
}

export const seatName = (i) => `seat-${i}`;
export const SEAT_ACCOUNT_OFFSET = SEAT0;
export const HOST_ACCOUNT = HOST;
