'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {
  createPool, contribute, confirmContribution, verifyReceipt,
  publicStats, paymentIntent,
} = require('./pool');

const pools = new Map();
const demo = createPool({
  name: 'Kas Komunitas (demo)', goal: '500', token: 'USDT',
  payAddress: 'D'.repeat(180), organizer: 'Bendahara komunitas',
});
for (const amount of ['120', '30.5', '75', '200']) {
  const { record } = contribute(demo, { amount });
  confirmContribution(demo, record.id);
}
pools.set(demo.id, demo);

function json(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html')));
    }
    if (req.method === 'GET' && url.pathname === '/api/pools') {
      return json(res, 200, [...pools.values()].map(publicStats));
    }
    if (req.method === 'POST' && url.pathname === '/api/pools') {
      const pool = createPool(await readBody(req));
      pools.set(pool.id, pool);
      return json(res, 201, publicStats(pool));
    }
    const m = url.pathname.match(/^\/api\/pools\/([\w-]+)\/(contribute|verify|intent)$/);
    if (req.method === 'POST' && m) {
      const pool = pools.get(m[1]);
      if (!pool) return json(res, 404, { error: 'pool not found' });
      const body = await readBody(req);
      if (m[2] === 'contribute') {
        const { record, receiptCode } = contribute(pool, body);
        return json(res, 201, {
          contributionId: record.id, receiptCode,
          intent: paymentIntent(pool, body.amount),
          note: 'Keep the receipt code; it proves your contribution without revealing who you are.',
        });
      }
      if (m[2] === 'verify') {
        return json(res, 200, { valid: verifyReceipt(pool, body.receiptCode, body.amount) });
      }
      return json(res, 200, paymentIntent(pool, body.amount));
    }
    return json(res, 404, { error: 'not found' });
  } catch (err) {
    return json(res, 400, { error: err.message });
  }
});

const port = process.env.PORT || 8787;
if (require.main === module) {
  server.listen(port, () => console.log(`KasRahasia at http://localhost:${port}`));
}
module.exports = server;
