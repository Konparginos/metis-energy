// Period maths shared by the market pages: averages per day, week, month, quarter, year and "to date" comparisons.
export const mean = (a) => { const v = a.filter((x) => x != null && Number.isFinite(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
export const shift = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

// Period a day belongs to. d: the day, w: the Monday of its week, m: YYYY-MM, q: YYYY-Qn, y: YYYY.
export function periodOf(day, res) {
  if (res === 'd') return day;
  if (res === 'w') return shift(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  if (res === 'm') return day.slice(0, 7);
  if (res === 'q') return `${day.slice(0, 4)}-Q${Math.ceil(+day.slice(5, 7) / 3)}`;
  return day.slice(0, 4);
}

// days: sorted 'YYYY-MM-DD'; val(day) → number | null. Returns the average per period, in order.
export function byPeriod(days, val, res) {
  const by = new Map();
  for (const d of days) { const k = periodOf(d, res); if (!by.has(k)) by.set(k, []); by.get(k).push(val(d)); }
  const labels = [...by.keys()];
  return { labels, data: labels.map((k) => mean(by.get(k))) };
}

// Latest day, week, month, quarter and year to date, each next to the period before it.
export const toDate = (days, val) => ['d', 'w', 'm', 'q', 'y'].map((res) => {
  const { labels, data } = byPeriod(days.filter((d) => val(d) != null), val, res), i = labels.length - 1;
  return { res, key: labels[i], cur: data[i] ?? null, prev: i > 0 ? data[i - 1] : null };
});

// Peak hours: Monday to Friday 08:00-20:00 CET, i.e. 09:00-21:00 Athens time (the EEX peak definition).
export const isPeak = (hk) => { const h = hk % 24, wd = new Date(hk * 36e5).getUTCDay(); return wd >= 1 && wd <= 5 && h >= 9 && h < 21; };

