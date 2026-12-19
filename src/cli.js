'use strict';
const fs = require('node:fs');
const {
  createPool, contribute, confirmContribution, verifyReceipt,
  publicStats, organizerReport, toCsv, paymentIntent,
} = require('./pool');

const DEMO_PAY_ADDRESS = 'D'.repeat(180); // demo only; use a real AnomaPay Pay Address

function demo() {
  const pool = createPool({
    name: 'Kas Komunitas (demo)', goal: '500', token: 'USDT',
    payAddress: DEMO_PAY_ADDRESS, organizer: 'Bendahara komunitas',
  });
  const receipts = [];
  for (const amount of ['120', '30.5', '75', '200']) {
    const { record, receiptCode } = contribute(pool, { amount });
    confirmContribution(pool, record.id);
    receipts.push({ amount, receiptCode });
  }
  console.log('=== KasRahasia demo (sample data) ===');
  console.log('Public dashboard (aggregate only):');
  console.log(JSON.stringify(publicStats(pool), null, 2));
  console.log('\nPayment intent handed to AnomaPay:');
  console.log(JSON.stringify(paymentIntent(pool, '25'), null, 2));
  const first = receipts[0];
  console.log(`\nReceipt check for ${first.amount} USDT contribution:`,
    verifyReceipt(pool, first.receiptCode, first.amount) ? 'VALID' : 'INVALID');
  console.log('\nOrganizer CSV (amounts only, no identities):');
  process.stdout.write(toCsv(pool));
}

function main() {
  const [cmd, file] = process.argv.slice(2);
  if (!cmd || cmd === 'demo') return demo();
  if (cmd === 'stats' && file) {
    const pool = JSON.parse(fs.readFileSync(file, 'utf8'));
    console.log(JSON.stringify(publicStats(pool), null, 2));
    return;
  }
  if (cmd === 'report' && file) {
    const pool = JSON.parse(fs.readFileSync(file, 'utf8'));
    console.log(JSON.stringify(organizerReport(pool), null, 2));
    return;
  }
  console.log('Usage: node src/cli.js [demo] | stats <pool.json> | report <pool.json>');
}

main();
