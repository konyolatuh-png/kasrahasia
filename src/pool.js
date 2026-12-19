'use strict';
const crypto = require('node:crypto');

const MICRO = 1000000n; // amounts tracked in micro-units (6 decimals) as BigInt

function parseAmount(value) {
  const s = String(value).trim();
  if (!/^\d+(\.\d{1,6})?$/.test(s)) throw new Error(`invalid amount: ${value}`);
  const [whole, frac = ''] = s.split('.');
  const micro = BigInt(whole) * MICRO + BigInt((frac + '000000').slice(0, 6));
  if (micro <= 0n) throw new Error('amount must be positive');
  return micro;
}

function formatAmount(micro) {
  const whole = micro / MICRO;
  const frac = String(micro % MICRO).padStart(6, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}

function isPlausiblePayAddress(addr) {
  // AnomaPay Pay Addresses encode four public keys (see docs.anoma.net).
  // Full validation uses isValidPayAddress() from @anomaorg/anoma-app-sdk
  // in the browser; here we only reject obvious non-addresses.
  return typeof addr === 'string' && addr.length >= 80 && addr.length <= 300 && !/\s/.test(addr);
}

function createPool({ name, goal, token = 'USDT', payAddress, organizer = '', deadline = null }) {
  if (!name || !String(name).trim()) throw new Error('pool name required');
  if (!isPlausiblePayAddress(payAddress)) throw new Error('a valid AnomaPay Pay Address is required');
  let deadlineIso = null;
  if (deadline) {
    const t = Date.parse(deadline);
    if (Number.isNaN(t)) throw new Error('deadline must be an ISO date/time');
    deadlineIso = new Date(t).toISOString();
  }
  return {
    id: crypto.randomBytes(6).toString('hex'),
    name: String(name).trim(),
    goalMicro: parseAmount(goal).toString(),
    token: String(token).toUpperCase(),
    chain: 'BNB Smart Chain',
    chainId: 56,
    payAddress,
    organizer: String(organizer || ''),
    deadline: deadlineIso,
    closedAt: null,
    createdAt: new Date().toISOString(),
    contributions: [],
  };
}

function isClosed(pool, now = new Date()) {
  if (pool.closedAt) return true;
  return Boolean(pool.deadline) && now.getTime() >= Date.parse(pool.deadline);
}

function closePool(pool) {
  if (!pool.closedAt) pool.closedAt = new Date().toISOString();
  return pool;
}

function commitmentFor(poolId, amountMicro, receiptCode) {
  return crypto.createHash('sha256').update(`${poolId}|${amountMicro}|${receiptCode}`).digest('hex');
}

// A contribution records only an amount and a hash commitment.
// No contributor name, wallet, or identity is ever stored.
function contribute(pool, { amount, status = 'pledged' } = {}) {
  if (isClosed(pool)) throw new Error('pool is closed');
  const amountMicro = parseAmount(amount);
  const receiptCode = crypto.randomBytes(9).toString('base64url');
  const record = {
    id: crypto.randomBytes(6).toString('hex'),
    amountMicro: amountMicro.toString(),
    commitment: commitmentFor(pool.id, amountMicro.toString(), receiptCode),
    status,
    createdAt: new Date().toISOString(),
  };
  pool.contributions.push(record);
  // receiptCode is returned once to the contributor and never stored.
  return { record, receiptCode };
}

function confirmContribution(pool, contributionId) {
  const record = pool.contributions.find((c) => c.id === contributionId);
  if (!record) throw new Error('contribution not found');
  record.status = 'confirmed';
  return record;
}

function verifyReceipt(pool, receiptCode, amount) {
  const amountMicro = parseAmount(amount).toString();
  const commitment = commitmentFor(pool.id, amountMicro, receiptCode);
  return pool.contributions.some((c) => c.commitment === commitment);
}

// Public view: aggregate only. Individual amounts and identities stay hidden.
function publicStats(pool) {
  const confirmed = pool.contributions.filter((c) => c.status === 'confirmed');
  const total = confirmed.reduce((sum, c) => sum + BigInt(c.amountMicro), 0n);
  const goal = BigInt(pool.goalMicro);
  const percent = goal === 0n ? 0 : Number((total * 10000n) / goal) / 100;
  return {
    id: pool.id,
    name: pool.name,
    token: pool.token,
    chain: pool.chain,
    chainId: pool.chainId,
    goal: formatAmount(goal),
    collected: formatAmount(total),
    remaining: formatAmount(goal > total ? goal - total : 0n),
    percent: Math.min(percent, 100),
    contributorCount: confirmed.length,
    reached: total >= goal,
    deadline: pool.deadline || null,
    closed: isClosed(pool),
  };
}

// Organizer view: amounts for bookkeeping, still no identities.
function organizerReport(pool) {
  return {
    ...publicStats(pool),
    contributions: pool.contributions.map((c) => ({
      id: c.id,
      amount: formatAmount(BigInt(c.amountMicro)),
      status: c.status,
      createdAt: c.createdAt,
    })),
  };
}

function toCsv(pool) {
  const rows = [['contribution_id', 'amount', 'token', 'status', 'created_at']];
  for (const c of organizerReport(pool).contributions) {
    rows.push([c.id, c.amount, pool.token, c.status, c.createdAt]);
  }
  return rows.map((r) => r.join(',')).join('\n') + '\n';
}

// Settlement handoff: the contributor pays the organizer's Pay Address
// through AnomaPay (shielded transfer on BNB Smart Chain). KasRahasia
// never custodies funds and never sees a wallet or private key.
function paymentIntent(pool, amount) {
  const amountMicro = parseAmount(amount);
  return {
    app: 'AnomaPay',
    handoffUrl: 'https://anomapay.app/',
    chain: pool.chain,
    chainId: pool.chainId,
    token: pool.token,
    amount: formatAmount(amountMicro),
    payAddress: pool.payAddress,
    poolId: pool.id,
    poolName: pool.name,
    note: 'Pay this Pay Address inside AnomaPay; the shielded transfer hides sender, receiver and amount on-chain.',
  };
}

module.exports = {
  parseAmount, formatAmount, isPlausiblePayAddress, createPool,
  isClosed, closePool,
  contribute, confirmContribution, verifyReceipt, publicStats,
  organizerReport, toCsv, paymentIntent,
};
