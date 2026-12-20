'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseAmount, formatAmount, createPool, contribute, confirmContribution,
  rejectContribution, verifyReceipt, verifyReceiptDetailed, publicStats,
  organizerReport, toCsv, paymentIntent, addExpense,
} = require('../src/pool');

const PAY = 'A'.repeat(180); // stand-in Pay Address for logic tests

function demoPool() {
  return createPool({ name: 'Kas RT 05', goal: '500', token: 'USDT', payAddress: PAY });
}

test('amount parsing is exact (BigInt micro-units)', () => {
  assert.equal(parseAmount('1.5'), 1500000n);
  assert.equal(formatAmount(1500000n), '1.5');
  assert.equal(formatAmount(parseAmount('0.000001')), '0.000001');
  assert.throws(() => parseAmount('-5'));
  assert.throws(() => parseAmount('1.1234567'));
  assert.throws(() => parseAmount('abc'));
});

test('pool creation validates name and Pay Address', () => {
  assert.throws(() => createPool({ name: '', goal: '10', payAddress: PAY }));
  assert.throws(() => createPool({ name: 'x', goal: '10', payAddress: '0x1234' }));
  const pool = demoPool();
  assert.equal(pool.chainId, 56);
  assert.equal(pool.token, 'USDT');
});

test('public stats show aggregate only, no individual amounts', () => {
  const pool = demoPool();
  const a = contribute(pool, { amount: '120' });
  const b = contribute(pool, { amount: '30.5' });
  confirmContribution(pool, a.record.id);
  confirmContribution(pool, b.record.id);
  const stats = publicStats(pool);
  assert.equal(stats.collected, '150.5');
  assert.equal(stats.remaining, '349.5');
  assert.equal(stats.percent, 30.1);
  assert.equal(stats.contributorCount, 2);
  assert.equal(stats.reached, false);
  assert.ok(!JSON.stringify(stats).includes('120'));
});

test('pledged contributions do not count until confirmed', () => {
  const pool = demoPool();
  contribute(pool, { amount: '500' });
  assert.equal(publicStats(pool).collected, '0');
  assert.equal(publicStats(pool).reached, false);
});

test('receipt code proves a contribution without identity', () => {
  const pool = demoPool();
  const { receiptCode } = contribute(pool, { amount: '25' });
  assert.equal(verifyReceipt(pool, receiptCode, '25'), true);
  assert.equal(verifyReceipt(pool, receiptCode, '26'), false);
  assert.equal(verifyReceipt(pool, 'wrong-code', '25'), false);
  // the stored record must not contain the receipt code itself
  assert.ok(!JSON.stringify(pool.contributions).includes(receiptCode));
});

test('organizer report and CSV carry amounts but no identities', () => {
  const pool = demoPool();
  const { record } = contribute(pool, { amount: '10' });
  confirmContribution(pool, record.id);
  const report = organizerReport(pool);
  assert.equal(report.contributions[0].amount, '10');
  const csv = toCsv(pool);
  assert.match(csv, /contribution_id,amount,token,status,created_at/);
  assert.match(csv, /,10,USDT,confirmed,/);
});

test('payment intent hands settlement to AnomaPay on BSC', () => {
  const pool = demoPool();
  const intent = paymentIntent(pool, '25');
  assert.equal(intent.app, 'AnomaPay');
  assert.equal(intent.chainId, 56);
  assert.equal(intent.amount, '25');
  assert.equal(intent.payAddress, PAY);
});

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isClosed, closePool } = require('../src/pool');
const { loadPools, savePools } = require('../src/store');

test('pool deadline closes contributions and shows in public stats', () => {
  const past = createPool({
    name: 'Kas lama', goal: '10', payAddress: PAY,
    deadline: '2020-01-01T00:00:00Z',
  });
  assert.equal(isClosed(past), true);
  assert.equal(publicStats(past).closed, true);
  assert.throws(() => contribute(past, { amount: '1' }), /closed/);
  const open = demoPool();
  assert.equal(isClosed(open), false);
  closePool(open);
  assert.throws(() => contribute(open, { amount: '1' }), /closed/);
  assert.throws(() => createPool({ name: 'x', goal: '1', payAddress: PAY, deadline: 'bukan-tanggal' }));
});

test('pools persist to disk and reload without receipt codes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kasrahasia-'));
  const file = path.join(dir, 'pools.json');
  const pool = demoPool();
  const { record, receiptCode } = contribute(pool, { amount: '42' });
  confirmContribution(pool, record.id);
  savePools(file, new Map([[pool.id, pool]]));
  assert.ok(!fs.readFileSync(file, 'utf8').includes(receiptCode));
  const loaded = loadPools(file);
  assert.equal(publicStats(loaded.get(pool.id)).collected, '42');
  assert.equal(verifyReceipt(loaded.get(pool.id), receiptCode, '42'), true);
  assert.equal(loadPools(path.join(dir, 'missing.json')).size, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('organizer can reject a pledge; confirmed money cannot be rejected', () => {
  const pool = demoPool();
  const spam = contribute(pool, { amount: '999' });
  const real = contribute(pool, { amount: '50' });

  // Receipt shows its live status, not just a boolean.
  assert.deepEqual(verifyReceiptDetailed(pool, spam.receiptCode, '999'),
    { valid: true, status: 'pledged', amount: '999' });

  rejectContribution(pool, spam.record.id);
  assert.equal(verifyReceipt(pool, spam.receiptCode, '999'), false);
  assert.equal(verifyReceiptDetailed(pool, spam.receiptCode, '999').status, 'rejected');
  assert.throws(() => confirmContribution(pool, spam.record.id), /rejected/);
  assert.equal(publicStats(pool).collected, '0');

  confirmContribution(pool, real.record.id);
  assert.throws(() => rejectContribution(pool, real.record.id), /confirmed/);
  assert.equal(verifyReceiptDetailed(pool, real.receiptCode, '50').status, 'confirmed');
  assert.equal(publicStats(pool).collected, '50');
  assert.deepEqual(verifyReceiptDetailed(pool, 'bukan-kode', '50'),
    { valid: false, status: null, amount: null });
});

test('expense ledger: public spent/balance, never over confirmed funds', () => {
  const pool = demoPool();
  const a = contribute(pool, { amount: '200' });
  contribute(pool, { amount: '1000' }); // pledged only, must not fund expenses
  assert.throws(() => addExpense(pool, { amount: '1', category: 'ops' }), /exceeds/);
  confirmContribution(pool, a.record.id);
  addExpense(pool, { amount: '75.5', category: 'venue', note: 'sewa aula' });
  const stats = publicStats(pool);
  assert.equal(stats.collected, '200');
  assert.equal(stats.spent, '75.5');
  assert.equal(stats.balance, '124.5');
  assert.equal(stats.expenseCount, 1);
  assert.throws(() => addExpense(pool, { amount: '124.6' }), /exceeds/);
  const report = organizerReport(pool);
  assert.equal(report.expenses[0].category, 'venue');
  assert.equal(report.expenses[0].amount, '75.5');
});
