import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkBill, markOk, parseTariffs, readBillText } from './bill.js';

test('MARK form', () => {
  assert.equal(markOk('400001234567890'), true);
  assert.equal(markOk('40000123456789'), false);
  assert.equal(markOk('500001234567890'), false);
});

test('bill text: MARK, period, consumption, power, total, AADE link', () => {
  const r = readBillText('ΠΕΡΙΟΔΟΣ ΚΑΤΑΝΑΛΩΣΗΣ 01/11/2026 - 30/11/2026  Συνολική Κατανάλωση: 125.430 kWh  Χρεωστέα Ισχύς 450 kW\nΜ.ΑΡ.Κ.: 400001234567890 Συνολικό ποσό πληρωμής € 21.345,67 https://mydatapi.aade.gr/myDATA/TimologioQR/QRInfo?q=abc');
  assert.deepEqual(r, { mark: '400001234567890', qr: 'https://mydatapi.aade.gr/myDATA/TimologioQR/QRInfo?q=abc', from: '2026-11-01', to: '2026-11-30', kwh: '125430', kw: '450', total: '21345.67' });
  assert.deepEqual(readBillText('scan without text'), {});
});

test('regulated charges recomputed line by line', () => {
  const tariffs = parseTariffs('Network energy;mwh;10;20\nNetwork power;kw;2;3\nLevy;pct;10;10\nbroken line');
  assert.equal(tariffs.length, 3);
  const months = 30 / (365 / 12);
  const r = checkBill({ from: '2026-11-01', to: '2026-11-30', volt: 'mv', kwh: 100000, kw: 100, price: 100, total: 12500, billed: { energy: 10000, 'Network energy': 1100 } }, tariffs);
  assert.equal(r.days, 30);
  assert.deepEqual(r.lines.map((l) => Math.round(l.expected * 100)), [10000, 1000, 200 * months, (11000 + 200 * months) * 0.1].map((x) => Math.round(x * 100)));
  assert.equal(r.lines[1].diff, 100);
  assert.equal(Math.round(r.expected), Math.round((11000 + 200 * months) * 1.1));
  // No contract price: the billed energy charge carries the total; nothing at all for a line → no total.
  assert.equal(checkBill({ volt: 'lv', kwh: 1000, billed: { energy: 150 } }, [tariffs[0]]).expected, 170);
  assert.equal(checkBill({ volt: 'lv', kwh: 1000, billed: {} }, [tariffs[0]]).expected, null);
});
