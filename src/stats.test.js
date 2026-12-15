import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byPeriod, isPeak, periodOf, toDate } from './stats.js';

test('periods, to-date comparison and peak hours', () => {
  assert.equal(periodOf('2026-12-15', 'w'), '2026-12-14'); // Tuesday → its Monday
  assert.equal(periodOf('2026-12-13', 'w'), '2026-12-07'); // Sunday closes the week
  assert.equal(periodOf('2026-12-15', 'q'), '2026-Q4');
  const v = { '2026-11-30': 10, '2026-12-01': 20, '2026-12-02': 40 };
  assert.deepEqual(byPeriod(Object.keys(v), (d) => v[d], 'm'), { labels: ['2026-11', '2026-12'], data: [10, 30] });
  assert.deepEqual(toDate(Object.keys(v), (d) => v[d])[0], { res: 'd', key: '2026-12-02', cur: 40, prev: 20 });
  assert.equal(isPeak(Date.UTC(2026, 11, 15, 9) / 36e5), true);
  assert.equal(isPeak(Date.UTC(2026, 11, 13, 12) / 36e5), false); // Sunday
});
