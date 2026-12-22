#!/usr/bin/env node
'use strict';
/* ksa-einvoice qr <base64>        read a ZATCA e-invoice QR
   ksa-einvoice wave 2024=240000   which Phase 2 wave, deadline, days left
   ksa-einvoice clean file.csv     clean customer list -> stdout CSV */
const fs = require('fs');
const T = require('./index.js');
const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'qr') {
  const d = T.qr.decode(rest.join(''));
  console.log(JSON.stringify(d.ok ? { fields: d.fields, checks: T.qr.check(d) } : d, null, 1));
  process.exit(d.ok ? 0 : 1);
} else if (cmd === 'wave') {
  const revenue = {};
  rest.forEach((kv) => { const [y, v] = kv.split('='); revenue[Number(y)] = v; });
  console.log(JSON.stringify(T.wave.evaluate({ vat: 'yes', kind: 'both', revenue }), null, 1));
} else if (cmd === 'clean') {
  const r = T.customers.process(fs.readFileSync(rest[0], 'utf8'));
  if (!r.ok) { console.error(r.error); process.exit(1); }
  process.stdout.write(T.customers.toCSV(r.records));
  console.error(JSON.stringify({ rows: r.inputRows, kept: r.records.length, duplicates: r.duplicates, issues: r.issues.length }));
} else {
  console.error('usage: ksa-einvoice qr <base64> | wave 2024=240000 [2025=...] | clean customers.csv');
  process.exit(2);
}
