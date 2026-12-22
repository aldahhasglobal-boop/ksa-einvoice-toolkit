'use strict';
const assert = require('assert');
const T = require('..');
const s = T.qr.sample();
const d = T.qr.decode(s);
assert.ok(d.ok && d.tags.length === 5);
assert.strictEqual(T.wave.evaluate({ vat: 'yes', revenue: { 2024: '240000' } }, new Date('2026-12-17T12:00:00+03:00')).wave, 25);
assert.strictEqual(T.customers.process('Name,Phone\nAli,0551234567\n').records[0].mobile, '+966551234567');
console.log('toolkit ok');
