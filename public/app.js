// Fair Mafia UI. Plain ES module, no build step.

const ROLE_EMOJI = { mafia: '🔪', doctor: '💉', sheriff: '⭐', civilian: '🙂' };
const DEMO_NAMES = ['Aibek', 'Dana', 'Erlan', 'Madina', 'Nurlan', 'Saule', 'Timur', 'Zhanna', 'Arman', 'Kamila', 'Ruslan', 'Aigerim'];

const T = {
  en: {
    tagline: "The host can't cheat. Roles are sealed on Zcash.",
    'tab.host': 'Host', 'tab.phone': 'Player phone', 'tab.claim': 'Check a claim', 'tab.audit': 'Audit a game',
    'host.new': 'New game', 'host.newHelp': 'Add players. Leave the address empty to give a player one of the demo wallets on this machine.',
    'host.add': '+ Player', 'host.demo': 'Fill 8 demo players', 'host.roles': 'Roles', 'host.start': 'Seal roles on Zcash', 'host.games': 'Games',
    name: 'Name', address: 'Testnet address (empty = demo wallet)',
    mafia: 'Mafia', doctor: 'Doctor', sheriff: 'Sheriff', civilian: 'Civilian',
    sum: (n, m) => `${n} roles for ${m} players`,
    'phone.wallet': 'Wallet', 'phone.help': "This screen shows what a player's own Zcash wallet decrypts. Only this wallet can read its role memo.",
    'claim.title': '"I\'m the sheriff!" — prove it', 'claim.help': 'In Mafia anyone can lie about their role. Here a player can open only their own sealed card. The table checks it against the root that was published on Zcash before the game. Other roles stay secret.',
    'claim.check': 'Check card',
    'audit.title': 'Audit a finished game', 'audit.help': "The auditor starts an empty wallet, imports only the ledger's public viewing key, scans the chain and recomputes the whole deal. It never uses the host's database.",
    'audit.game': 'Game ID', 'audit.key': 'Ledger viewing key', 'audit.cards': 'Card codes players received (optional, one per line)', 'audit.run': 'Verify',
    foot: 'Zcash testnet · shielded memos · MIT',
    noGames: 'No games yet.', spendable: 'spendable now', balance: 'Host balance', tip: 'Testnet block', synced: 'Wallet synced to', ledger: 'Public ledger',
    s1: '1 · Commit', s1d: 'Host secret is hashed and published before anyone knows the roles.',
    s2: '2 · Beacon', s2d: 'Next block hash = randomness nobody controlled.',
    s3: '3 · Deal', s3d: 'One transaction: card root to the ledger + an encrypted memo to each player.',
    s4: '4 · Reveal', s4d: 'After the game the secret is published. Anyone can re-deal and compare.',
    waiting: 'waiting for a block…', block: 'block', tx: 'tx',
    endGame: 'End game and reveal', auditThis: 'Audit this game', seatsHidden: 'Roles are hidden until the reveal.',
    demoWallet: (n) => `demo wallet #${n}`, ownWallet: 'own wallet',
    noCards: 'No role memos yet. They arrive when the DEAL transaction is mined.',
    tap: 'Hold to look', yourRole: 'Your role', seat: 'seat', game: 'game',
    cardCode: 'Card code (share only to prove your role)', copy: 'Copy',
    valid: (n, r) => `✓ Valid: ${n} really is ${r}.`, invalid: '✗ Forged card: it does not match the sealed deal.',
    verifying: 'Scanning testnet with the viewing key only… (about a minute)',
    honest: '✓ Honest game: every check passed.', cheated: '✗ Something does not add up. See failed checks.',
    records: 'Ledger records found', dealt: 'Recomputed deal', events: 'Timeline', checks: 'Checks',
  },
  ru: {
    tagline: 'Ведущий не может мухлевать. Роли запечатаны в Zcash.',
    'tab.host': 'Ведущий', 'tab.phone': 'Телефон игрока', 'tab.claim': 'Проверить заявку', 'tab.audit': 'Аудит игры',
    'host.new': 'Новая игра', 'host.newHelp': 'Добавьте игроков. Без адреса игрок получит один из демо-кошельков на этом компьютере.',
    'host.add': '+ Игрок', 'host.demo': '8 демо-игроков', 'host.roles': 'Роли', 'host.start': 'Запечатать роли в Zcash', 'host.games': 'Игры',
    name: 'Имя', address: 'Адрес testnet (пусто = демо-кошелёк)',
    mafia: 'Мафия', doctor: 'Доктор', sheriff: 'Шериф', civilian: 'Мирный',
    sum: (n, m) => `${n} ролей на ${m} игроков`,
    'phone.wallet': 'Кошелёк', 'phone.help': 'Это то, что расшифровывает собственный Zcash-кошелёк игрока. Прочитать memo с ролью может только он.',
    'claim.title': '«Я шериф!» — докажи', 'claim.help': 'В Мафии любой может соврать о своей роли. Здесь игрок открывает только свою запечатанную карту, а стол сверяет её с корнем, опубликованным в Zcash до начала игры. Остальные роли остаются тайной.',
    'claim.check': 'Проверить карту',
    'audit.title': 'Аудит завершённой игры', 'audit.help': 'Аудитор создаёт пустой кошелёк, импортирует только публичный viewing key журнала, сканирует цепочку и заново пересчитывает раздачу. База ведущего не используется.',
    'audit.game': 'ID игры', 'audit.key': 'Viewing key журнала', 'audit.cards': 'Коды карт, полученные игроками (необязательно, по одному в строке)', 'audit.run': 'Проверить',
    foot: 'Zcash testnet · shielded memo · MIT',
    noGames: 'Игр пока нет.', spendable: 'доступно сейчас', balance: 'Баланс ведущего', tip: 'Блок testnet', synced: 'Кошелёк синхронизирован до', ledger: 'Публичный журнал',
    s1: '1 · Коммит', s1d: 'Хеш секрета ведущего публикуется до того, как кто-либо знает роли.',
    s2: '2 · Маяк', s2d: 'Хеш следующего блока — случайность, которую никто не контролировал.',
    s3: '3 · Раздача', s3d: 'Одна транзакция: корень карт в журнал + зашифрованное memo каждому игроку.',
    s4: '4 · Раскрытие', s4d: 'После игры секрет публикуется. Любой может пересдать и сравнить.',
    waiting: 'ждём блок…', block: 'блок', tx: 'tx',
    endGame: 'Завершить игру и раскрыть', auditThis: 'Проверить эту игру', seatsHidden: 'Роли скрыты до раскрытия.',
    demoWallet: (n) => `демо-кошелёк #${n}`, ownWallet: 'свой кошелёк',
    noCards: 'Memo с ролью пока нет. Оно придёт, когда транзакция раздачи попадёт в блок.',
    tap: 'Удерживай, чтобы посмотреть', yourRole: 'Твоя роль', seat: 'место', game: 'игра',
    cardCode: 'Код карты (показывай только чтобы доказать роль)', copy: 'Копировать',
    valid: (n, r) => `✓ Верно: ${n} действительно ${r}.`, invalid: '✗ Поддельная карта: не совпадает с запечатанной раздачей.',
    verifying: 'Сканирую testnet только по viewing key… (около минуты)',
    honest: '✓ Честная игра: все проверки пройдены.', cheated: '✗ Что-то не сходится. Смотри проваленные проверки.',
    records: 'Записи в журнале', dealt: 'Пересчитанная раздача', events: 'Хронология', checks: 'Проверки',
  },
};

let lang = localStorage.getItem('lang') || (navigator.language?.startsWith('ru') ? 'ru' : 'en');
const t = (k, ...a) => { const v = T[lang][k] ?? T.en[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (s, a = 8, b = 6) => (s && s.length > a + b + 1 ? `${s.slice(0, a)}…${s.slice(-b)}` : s ?? '');

async function api(path, body) {
  const res = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

let status = null;
let currentGame = null;

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
  renderRoles(); renderPlayers(); renderStatus(); loadGames(); if (currentGame) renderGame(currentGame);
}
document.querySelectorAll('[data-lang]').forEach((b) => b.onclick = () => { lang = b.dataset.lang; localStorage.setItem('lang', lang); applyLang(); });

// ---- tabs
document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => showTab(b.dataset.tab));
function showTab(name) {
  document.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x.dataset.tab === name));
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x.id === `tab-${name}`));
  if (name === 'phone') loadInbox();
  location.hash = name;
}

// ---- status bar
async function loadStatus() {
  try { status = await api('/api/status'); } catch (e) { status = { error: e.message }; }
  renderStatus();
  if (status?.ledgerViewingKey && !$('#auditKey').value) $('#auditKey').value = status.ledgerViewingKey;
}
function renderStatus() {
  const el = $('#statusbar');
  if (!status) { el.innerHTML = '<span class="spinner"></span>'; return; }
  if (status.error) { el.innerHTML = `<span><span class="dot off"></span>${esc(status.error)}</span>`; return; }
  el.innerHTML = `
    <span><span class="dot"></span>Zcash testnet</span>
    <span>${t('tip')}: <b>${status.tip ?? '?'}</b></span>
    <span>${t('synced')}: <b>${status.sync?.height ?? '…'}</b></span>
    <span>${t('balance')}: <b>${status.balance?.total ?? '?'} TAZ</b>${status.balance && status.balance.spendable !== status.balance.total ? ` <span class="muted">(${status.balance.spendable} ${t('spendable')})</span>` : ''}</span>
    <span>${t('ledger')}: <b class="mono" title="${esc(status.ledgerAddress)}">${esc(short(status.ledgerAddress, 12, 6))}</b></span>`;
}

// ---- new game form
let players = [];
const roleCounts = { mafia: 2, doctor: 1, sheriff: 1, civilian: 4 };
function renderPlayers() {
  $('#players').innerHTML = players.map((p, i) => `
    <div class="player">
      <span class="n">${i + 1}</span>
      <input data-i="${i}" data-f="name" value="${esc(p.name)}" placeholder="${t('name')}" maxlength="16">
      <input data-i="${i}" data-f="address" value="${esc(p.address)}" placeholder="${t('address')}">
      <button type="button" data-del="${i}" aria-label="remove">✕</button>
    </div>`).join('');
  $('#players').querySelectorAll('input').forEach((inp) => inp.oninput = () => { players[inp.dataset.i][inp.dataset.f] = inp.value; renderSum(); });
  $('#players').querySelectorAll('[data-del]').forEach((b) => b.onclick = () => { players.splice(Number(b.dataset.del), 1); renderPlayers(); });
  renderSum();
}
function renderRoles() {
  $('#roles').innerHTML = Object.keys(roleCounts).map((r) => `
    <label><span class="emoji">${ROLE_EMOJI[r]}</span>${t(r)}
      <input type="number" min="0" max="12" data-role="${r}" value="${roleCounts[r]}"></label>`).join('');
  $('#roles').querySelectorAll('input').forEach((inp) => inp.oninput = () => { roleCounts[inp.dataset.role] = Number(inp.value); renderSum(); });
}
function renderSum() {
  const n = Object.values(roleCounts).reduce((a, b) => a + b, 0);
  $('#roleSum').textContent = t('sum', n, players.length);
  $('#roleSum').style.color = n === players.length ? '' : 'var(--red)';
}
$('#addPlayer').onclick = () => { players.push({ name: '', address: '' }); renderPlayers(); };
$('#fillDemo').onclick = () => {
  players = DEMO_NAMES.slice(0, 8).map((name) => ({ name, address: '' }));
  Object.assign(roleCounts, { mafia: 2, doctor: 1, sheriff: 1, civilian: 4 });
  renderRoles(); renderPlayers();
};
$('#newgame').onsubmit = async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true; $('#newgameErr').textContent = '';
  try {
    const g = await api('/api/games', { players: players.map((p) => ({ name: p.name.trim(), address: p.address.trim() || null })), roles: roleCounts });
    await loadGames(); openGame(g.id);
  } catch (err) { $('#newgameErr').textContent = err.message; } finally { btn.disabled = false; }
};

// ---- games
async function loadGames() {
  let list = [];
  try { list = await api('/api/games'); } catch { /* status bar shows it */ }
  $('#games').innerHTML = list.length ? list.map((g) => `
    <div class="gamerow" data-id="${g.id}">
      <span><b class="mono">${g.id}</b> · ${g.setup.players.length} 👤</span>
      <span class="pill ${g.state} ${g.busy ? 'busy' : ''}">${g.state}</span>
    </div>`).join('') : `<p class="muted">${t('noGames')}</p>`;
  $('#games').querySelectorAll('[data-id]').forEach((r) => r.onclick = () => openGame(r.dataset.id));
}

let pollTimer = null;
async function openGame(id) {
  clearTimeout(pollTimer);
  try { currentGame = await api(`/api/games/${id}`); } catch (e) { return; }
  renderGame(currentGame);
  if (currentGame.busy || ['committing', 'committed', 'dealing', 'revealing'].includes(currentGame.state)) {
    pollTimer = setTimeout(() => { openGame(id); loadGames(); loadStatus(); }, 5000);
  }
}

function txLink(txid) {
  if (!txid) return '';
  return `<a href="${status?.explorerTx ?? 'https://testnet.zecblock.com/tx/'}${txid}" target="_blank" rel="noopener" class="mono">${short(txid, 10, 6)}</a>`;
}

function renderGame(g) {
  const el = $('#game');
  el.classList.remove('hidden');
  const order = ['committing', 'committed', 'dealing', 'playing', 'revealing', 'revealed'];
  const at = order.indexOf(g.state);
  const stepState = (doneAt, nowAt) => (at >= doneAt ? 'done' : nowAt.includes(at) ? 'now' : '');
  const sp = (on) => (on && g.busy ? '<span class="spinner"></span>' : '');
  el.innerHTML = `
    <div class="row" style="justify-content:space-between;align-items:center">
      <h2>${t('game')} <span class="mono">${g.id}</span> <span class="pill ${g.state} ${g.busy ? 'busy' : ''}">${g.state}</span></h2>
      <div class="row">
        ${g.state === 'playing' ? `<button class="danger" id="revealBtn">${t('endGame')}</button>` : ''}
        ${g.state === 'revealed' ? `<button class="primary" id="auditThis" style="margin:0">${t('auditThis')}</button>` : ''}
      </div>
    </div>
    ${g.error ? `<p class="err">${esc(g.error)}</p>` : ''}
    <div class="steps">
      <div class="step ${stepState(1, [0])}"><b>${t('s1')}</b><span class="muted small">${t('s1d')}</span>
        <div class="small">${sp(at === 0)}${g.commit ? `${t('tx')} ${txLink(g.commit.txid)}<br>${g.commit.height ? `${t('block')} ${g.commit.height}` : t('waiting')}` : ''}</div></div>
      <div class="step ${stepState(2, [1])}"><b>${t('s2')}</b><span class="muted small">${t('s2d')}</span>
        <div class="small">${sp(at === 1)}${g.deal ? `${t('block')} ${g.deal.beaconHeight}<br><span class="mono">${short(g.deal.beaconHash, 12, 6)}</span>` : g.commit?.height ? `${t('block')} ${g.commit.height + 1}: ${t('waiting')}` : ''}</div></div>
      <div class="step ${stepState(3, [2])}"><b>${t('s3')}</b><span class="muted small">${t('s3d')}</span>
        <div class="small">${sp(at === 2)}${g.deal?.txid ? `${t('tx')} ${txLink(g.deal.txid)}<br>${g.deal.height ? `${t('block')} ${g.deal.height}` : t('waiting')}` : ''}</div></div>
      <div class="step ${stepState(5, [4])}"><b>${t('s4')}</b><span class="muted small">${t('s4d')}</span>
        <div class="small">${sp(at === 4)}${g.reveal ? `${t('tx')} ${txLink(g.reveal.txid)}<br>${g.reveal.height ? `${t('block')} ${g.reveal.height}` : t('waiting')}` : ''}</div></div>
    </div>
    <div class="seats">${g.seats.map((s) => `
      <div class="seat"><b>${s.seat + 1}. ${esc(s.name)}</b>
        <div class="muted small">${s.demoSeat != null ? t('demoWallet', s.demoSeat) : `${t('ownWallet')} <span class="mono">${esc(s.address)}</span>`}</div>
        <div class="role">${g.revealedRoles ? `${ROLE_EMOJI[g.revealedRoles[s.seat]]} ${t(g.revealedRoles[s.seat])}` : '🂠'}</div></div>`).join('')}
    </div>
    ${g.revealedRoles ? '' : `<p class="muted small">${t('seatsHidden')}</p>`}
    <h3>${t('events')}</h3>
    <ul class="timeline">${g.timeline.slice().reverse().map((e) => `
      <li><time>${new Date(e.at).toLocaleTimeString()}</time><span>${esc(e.text)} ${e.txid ? txLink(e.txid) : ''}</span></li>`).join('')}</ul>`;
  const rb = $('#revealBtn'); if (rb) rb.onclick = async () => { rb.disabled = true; try { await api(`/api/games/${g.id}/reveal`, {}); } catch (e) { alert(e.message); } openGame(g.id); };
  const ab = $('#auditThis'); if (ab) ab.onclick = () => { $('#auditGame').value = g.id; showTab('audit'); runAudit(); };
}

// ---- phone
async function loadInbox() {
  const sel = $('#seatSel');
  if (!sel.options.length) {
    const n = status?.demoSeats ?? 8;
    sel.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i}">${t('demoWallet', i)}</option>`).join('');
    sel.onchange = loadInbox;
  }
  $('#inbox').innerHTML = '<p><span class="spinner"></span></p>';
  try {
    const box = await api(`/api/seats/${sel.value}/inbox`);
    const cards = box.cards.slice().sort((a, b) => (b.height ?? Infinity) - (a.height ?? Infinity));
    $('#inbox').innerHTML = `<p class="small muted mono">${esc(short(box.address, 14, 8))}</p>` + (cards.length ? cards.map((c) => `
      <div class="rolecard ${c.role}">
        <div class="cover"><span class="big">🂠</span><b>${t('tap')}</b><span class="small muted">${t('game')} ${c.gameId} · ${t('seat')} ${c.seat + 1}</span></div>
        <div class="muted small">${t('yourRole')}</div>
        <div class="big">${ROLE_EMOJI[c.role]}</div>
        <div class="rname">${t(c.role)}</div>
        <div class="small muted">${t('game')} ${c.gameId} · ${t('seat')} ${c.seat + 1} · ${t('block')} ${c.height ?? '…'}</div>
      </div>
      <label><span>${t('cardCode')}</span>
        <div class="copy"><input readonly value="${esc(c.code)}"><button type="button" data-copy="${esc(c.code)}">${t('copy')}</button></div></label>`).join('')
      : `<p class="muted">${t('noCards')}</p>`);
    $('#inbox').querySelectorAll('.rolecard').forEach((card) => {
      const open = () => card.classList.add('open'); const close = () => card.classList.remove('open');
      card.addEventListener('pointerdown', open); card.addEventListener('pointerup', close); card.addEventListener('pointerleave', close);
    });
    $('#inbox').querySelectorAll('[data-copy]').forEach((b) => b.onclick = () => navigator.clipboard?.writeText(b.dataset.copy));
  } catch (e) { $('#inbox').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}

// ---- claim
$('#claimBtn').onclick = async () => {
  const out = $('#claimOut'); out.innerHTML = '<span class="spinner"></span>';
  try {
    const r = await api('/api/check-card', { code: $('#claimCode').value });
    out.innerHTML = `<div class="verdict ${r.ok ? 'ok' : 'bad'}">${r.ok ? t('valid', esc(r.name), `${ROLE_EMOJI[r.role]} ${t(r.role)}`) : t('invalid')}</div>
      <dl class="kv" style="margin-top:.75rem"><dt>${t('game')}</dt><dd class="mono">${r.gameId}</dd><dt>${t('seat')}</dt><dd>${r.seat + 1} · ${esc(r.name)}</dd><dt>root</dt><dd class="mono">${r.root}</dd></dl>`;
  } catch (e) { out.innerHTML = `<div class="verdict bad">${esc(e.message)}</div>`; }
};

// ---- audit
$('#auditBtn').onclick = runAudit;
async function runAudit() {
  const out = $('#auditOut'); out.innerHTML = `<p><span class="spinner"></span>${t('verifying')}</p>`;
  $('#auditBtn').disabled = true;
  try {
    const cards = $('#auditCards').value.split('\n').map((s) => s.trim()).filter(Boolean);
    const r = await api('/api/verify', { gameId: $('#auditGame').value.trim(), viewingKey: $('#auditKey').value.trim(), cards });
    out.innerHTML = `
      <div class="verdict ${r.ok ? 'ok' : 'bad'}">${r.ok ? t('honest') : t('cheated')}</div>
      <h3>${t('checks')}</h3>
      <ul class="checks">${r.checks.map((c) => `<li><span class="${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '✗'}</span><span><b>${esc(c.id)}</b> — ${esc(c.detail)}</span></li>`).join('')}</ul>
      ${r.result ? `<h3>${t('dealt')}</h3><div class="seats">${r.result.seats.map((s) => `<div class="seat"><b>${s.seat + 1}. ${esc(s.name)}</b><div class="role">${ROLE_EMOJI[s.role]} ${t(s.role)}</div></div>`).join('')}</div>` : ''}
      <h3>${t('records')}</h3>
      <ul class="timeline">${r.ledgerRecords.map((x) => `<li><time>${t('block')} ${x.height}</time><span class="mono small">${esc(x.text.slice(0, 90))}${x.text.length > 90 ? '…' : ''} ${txLink(x.txid)}</span></li>`).join('')}</ul>`;
  } catch (e) { out.innerHTML = `<div class="verdict bad">${esc(e.message)}</div>`; } finally { $('#auditBtn').disabled = false; }
}

// ---- boot
players = DEMO_NAMES.slice(0, 8).map((name) => ({ name, address: '' }));
applyLang();
loadStatus();
setInterval(loadStatus, 20000);
const start = location.hash.slice(1);
if (['host', 'phone', 'claim', 'audit'].includes(start)) showTab(start);
