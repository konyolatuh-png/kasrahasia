'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Tiny atomic JSON store so pools survive a server restart.
// Pools contain only amounts + hash commitments — never identities,
// wallets, receipt codes, or keys — so the file is safe to back up.
function loadPools(file) {
  if (!file || !fs.existsSync(file)) return new Map();
  const raw = fs.readFileSync(file, 'utf8').trim();
  if (!raw) return new Map();
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('store file must contain a JSON array of pools');
  return new Map(data.map((pool) => [pool.id, pool]));
}

function savePools(file, pools) {
  if (!file) return;
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify([...pools.values()], null, 2) + '\n');
  fs.renameSync(tmp, file); // atomic on the same filesystem
}

module.exports = { loadPools, savePools };
