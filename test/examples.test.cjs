'use strict';
/* Every example shown in README.md is executed here, so the documented output stays true. */
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const T = require('..');
const root = path.join(__dirname, '..');
const SAMPLE = 'ASTZhdik2LPYs9ipINmF2KvYp9mEINin2YTYqtis2KfYsdmK2KkCDzMwMDAwMDAwMDAwMDAwMwMUMjAyNi0xMi0xN1QxMDozMDowMFoEBjExNS4wMAUFMTUuMDA=';

// 1. QR reader (README "Quick start")
assert.strictEqual(T.qr.sample(), SAMPLE);
const d = T.qr.decode(SAMPLE);
assert.ok(d.ok);
assert.strictEqual(d.fields[2].text, '300000000000003');
assert.strictEqual(d.fields[3].text, '2026-12-17T10:30:00Z');
assert.strictEqual(d.fields[4].text, '115.00');
assert.strictEqual(d.fields[5].text, '15.00');
assert.strictEqual(d.fields[1].bytes, 36);            // Arabic seller name: 19 characters, 36 UTF-8 bytes
const levels = T.qr.check(d).map((c) => c.level);
assert.deepStrictEqual(levels, ['ok', 'ok', 'ok', 'warn', 'info']);   // Phase 1 layout -> one warning

// 2. CLI qr (README "CLI")
const out = JSON.parse(execFileSync(process.execPath, [path.join(root, 'cli.js'), 'qr', SAMPLE], { encoding: 'utf8' }));
assert.strictEqual(out.fields[2].text, '300000000000003');
assert.strictEqual(out.checks.length, 5);

// 3. Wave checker with a fixed date (README "Wave")
const w = T.wave.evaluate({ vat: 'yes', kind: 'both', revenue: { 2024: '240000' } }, new Date('2026-12-22T12:00:00+03:00'));
assert.strictEqual(w.wave, 25);
assert.strictEqual(w.deadline, '2027-02-01');

// 4. Customer cleaner on examples/customers.csv (README "Customer list")
const r = T.customers.process(fs.readFileSync(path.join(root, 'examples', 'customers.csv'), 'utf8'));
assert.ok(r.ok);
assert.strictEqual(r.inputRows, 3);
assert.strictEqual(r.records.length, 2);
assert.strictEqual(r.duplicates, 1);
assert.strictEqual(r.records[0].mobile, '+966551234567');
assert.ok(r.issues.length >= 2);                        // bad mobile + bad VAT on the third row are reported, not hidden

// 5. Bad input is refused, not guessed
assert.strictEqual(T.qr.decode('not a qr!').ok, false);
console.log('examples ok');
