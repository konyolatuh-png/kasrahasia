'use strict';
process.env.KASRAHASIA_DATA = ''; // in-memory only
process.env.KASRAHASIA_ADMIN_TOKEN = 'test-admin-token';
const test = require('node:test');
const assert = require('node:assert/strict');
const server = require('../src/server');

const PAY = 'A'.repeat(180);

async function call(base, method, path, body, token) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { 'x-admin-token': token } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
}

test('organizer API: confirm/close/report require the admin token', async (t) => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;

  const created = await call(base, 'POST', '/api/pools', {
    name: 'Kas uji', goal: '100', token: 'USDT', payAddress: PAY,
  });
  assert.equal(created.status, 201);
  const poolId = created.body.id;

  const contrib = await call(base, 'POST', `/api/pools/${poolId}/contribute`, { amount: '40' });
  assert.equal(contrib.status, 201);
  const contributionId = contrib.body.contributionId;

  // Pledged does not count yet, and strangers cannot confirm or read amounts.
  let pools = (await call(base, 'GET', '/api/pools')).body;
  assert.equal(pools.find((p) => p.id === poolId).collected, '0');
  assert.equal((await call(base, 'POST', `/api/pools/${poolId}/confirm`, { contributionId })).status, 401);
  assert.equal((await call(base, 'POST', `/api/pools/${poolId}/confirm`, { contributionId }, 'salah')).status, 401);
  assert.equal((await call(base, 'GET', `/api/pools/${poolId}/report`)).status, 401);
  assert.equal((await call(base, 'GET', `/api/pools/${poolId}/report.csv`)).status, 401);

  // With the token, confirm makes it count; report/CSV stay amounts-only.
  const confirmed = await call(base, 'POST', `/api/pools/${poolId}/confirm`, { contributionId }, 'test-admin-token');
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.stats.collected, '40');
  const report = await call(base, 'GET', `/api/pools/${poolId}/report`, undefined, 'test-admin-token');
  assert.equal(report.body.contributions[0].amount, '40');
  assert.ok(!JSON.stringify(report.body).includes(contrib.body.receiptCode));
  const csv = await call(base, 'GET', `/api/pools/${poolId}/report.csv`, undefined, 'test-admin-token');
  assert.match(csv.body, /,40,USDT,confirmed,/);

  // Rejecting a spam pledge needs the token too, and its receipt stops verifying.
  const spam = await call(base, 'POST', `/api/pools/${poolId}/contribute`, { amount: '999' });
  assert.equal((await call(base, 'POST', `/api/pools/${poolId}/reject`,
    { contributionId: spam.body.contributionId })).status, 401);
  const rejected = await call(base, 'POST', `/api/pools/${poolId}/reject`,
    { contributionId: spam.body.contributionId }, 'test-admin-token');
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.status, 'rejected');
  assert.equal(rejected.body.stats.collected, '40');
  const verify = await call(base, 'POST', `/api/pools/${poolId}/verify`,
    { receiptCode: spam.body.receiptCode, amount: '999' });
  assert.deepEqual(verify.body, { valid: false, status: 'rejected', amount: '999' });

  // Close stops new contributions.
  const closed = await call(base, 'POST', `/api/pools/${poolId}/close`, {}, 'test-admin-token');
  assert.equal(closed.body.closed, true);
  assert.equal((await call(base, 'POST', `/api/pools/${poolId}/contribute`, { amount: '1' })).status, 400);
});
