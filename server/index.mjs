// Fair Mafia host server: a small HTTP API + static UI. No framework.
//   npm start            -> http://localhost:8787
// Env: PORT, DATA_DIR (default ./data), DEMO_SEATS (default 8), ZCASH_LIGHTWALLETD

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPLORER_TX, openHost, readLedgerWithViewingKey, blockHash, tipHeight } from '../lib/chain.mjs';
import { GameStore, createEngine } from '../lib/game.mjs';
import { verifyGame } from '../lib/verify.mjs';
import { b64u, buildDeal, cardCode, verifyCard, ROLES, MIN_PLAYERS, MAX_PLAYERS } from '../lib/protocol.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PORT = Number(process.env.PORT ?? 8787);
const DATA = process.env.DATA_DIR ?? join(ROOT, 'data');
const SEATS = Number(process.env.DEMO_SEATS ?? 8);

console.log('Opening host wallet (first start creates it and can take a minute)...');
const host = await openHost(join(DATA, 'host'), { seats: SEATS });
const store = new GameStore(DATA);
const engine = createEngine(host, store);
engine.resumeAll();

// Keep the wallet scanning in the background so balances and inboxes stay fresh.
let lastSync = null;
(async function syncLoop() {
  for (;;) {
    try { lastSync = { ...(await host.sync()), at: new Date().toISOString() }; } catch (e) { lastSync = { error: e.message, at: new Date().toISOString() }; }
    await new Promise((r) => setTimeout(r, 20_000));
  }
})();

const routes = [];
const route = (method, pattern, fn) => routes.push({ method, re: new RegExp(`^${pattern}$`), fn });

route('GET', '/api/status', async () => ({
  network: 'testnet',
  tip: await tipHeight().catch(() => null),
  sync: lastSync,
  balance: await host.balance(),
  hostAddress: await host.address('host'),
  ledgerAddress: await host.address('ledger'),
  ledgerViewingKey: await host.ledgerViewingKey(),
  ledgerBirthday: host.accounts.ledger.birthdayHeight,
  explorerTx: EXPLORER_TX,
  demoSeats: SEATS,
  roles: ROLES,
  limits: { minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS },
}));

route('GET', '/api/games', async () => store.list().map(publicGame));
route('POST', '/api/games', async (body) => publicGame(await engine.create(body)));
route('GET', '/api/games/([a-z0-9]+)', async (_, [id]) => publicGame(must(store.get(id))));
route('POST', '/api/games/([a-z0-9]+)/reveal', async (_, [id]) => publicGame(engine.reveal(id)));

// A demo player's phone: what that player's own wallet decrypts. Only for demo seats.
route('GET', '/api/seats/([0-9]+)/inbox', async (_, [n]) => {
  const k = Number(n);
  if (k >= SEATS) throw httpError(404, 'no such demo wallet');
  const memos = await host.memosFor(`seat-${k}`);
  return {
    address: await host.address(`seat-${k}`),
    cards: memos.filter((m) => m.memo.kind === 'role').map((m) => ({
      txid: m.txid, height: m.height, gameId: m.memo.gameId, seat: m.memo.seat, role: m.memo.role,
      code: cardCode.enc(m.memo), raw: m.text,
    })),
  };
});

// Check a role claim made at the table: "I am the sheriff, here is my card code".
route('POST', '/api/check-card', async ({ code }) => {
  const card = cardCode.dec(code);
  const game = must(store.get(card.gameId));
  if (!game.deal?.root) throw httpError(409, 'this game has not been dealt yet');
  const ok = verifyCard(card, b64u.dec(game.deal.root));
  return { ok, gameId: card.gameId, seat: card.seat, name: game.setup.players[card.seat], role: card.role, root: game.deal.root };
});

// Independent verification: reads the ledger ONLY through the published viewing key
// in a fresh in-memory wallet, then recomputes everything with lib/verify.mjs.
route('POST', '/api/verify', async ({ gameId, viewingKey, fromHeight, cards = [] }) => {
  const game = store.get(gameId);
  const ufvk = viewingKey || await host.ledgerViewingKey();
  const from = Number(fromHeight || (game?.commit?.height ?? host.accounts.ledger.birthdayHeight));
  const ledger = await readLedgerWithViewingKey(ufvk, from);
  const playerCards = cards.map((c) => cardCode.dec(c));
  const v = await verifyGame({ gameId, ledger, blockHash, playerCards });
  return { ...v, ledgerRecords: ledger.filter((r) => r.memo.gameId === gameId).map((r) => ({ txid: r.txid, height: r.height, kind: r.memo.kind, text: r.text })), scannedFrom: from };
});

function publicGame(g) {
  const { timeline, ...rest } = g;
  return {
    ...rest,
    busy: engine.busy(g.id),
    // roles stay hidden until the host secret is revealed
    seats: g.seats.map((s) => ({ seat: s.seat, name: s.name, demoSeat: s.demoSeat, address: s.address ? `${s.address.slice(0, 14)}…${s.address.slice(-6)}` : null })),
    // after REVEAL the secret is public, so the roles are too
    revealedRoles: g.state === 'revealed' ? buildDeal(g.setup, store.secret(g.id), g.deal.beaconHash).roles : null,
    timeline,
  };
}

function must(x) { if (!x) throw httpError(404, 'not found'); return x; }
function httpError(status, message) { return Object.assign(new Error(message), { status }); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const PUBLIC = join(ROOT, 'public');

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) {
      const r = routes.find((x) => x.method === req.method && x.re.test(url.pathname));
      if (!r) throw httpError(404, 'unknown endpoint');
      let body = {};
      if (req.method === 'POST') {
        let raw = '';
        for await (const chunk of req) { raw += chunk; if (raw.length > 64_000) throw httpError(413, 'body too large'); }
        body = raw ? JSON.parse(raw) : {};
      }
      const out = await r.fn(body, url.pathname.match(r.re).slice(1));
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(out, (k, v) => (typeof v === 'bigint' ? v.toString() : v instanceof Uint8Array ? b64u.enc(v) : v)));
      return;
    }
    const file = normalize(join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(PUBLIC)) throw httpError(403, 'forbidden');
    const data = await readFile(file).catch(() => readFile(join(PUBLIC, 'index.html')));
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/html; charset=utf-8' });
    res.end(data);
  } catch (e) {
    const status = e.status ?? (e instanceof SyntaxError ? 400 : 500);
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: e.message }));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Fair Mafia host on http://localhost:${PORT}`));

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await host.close().catch(() => {}); process.exit(0); });
