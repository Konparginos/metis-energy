// Bill check logic, free of React and Firebase so it can be tested with node --test.
import { parseNum } from '../functions/lib/cost.js';

// AADE (myDATA) registration number: 15 digits starting with 400. Form only, not a lookup in AADE's records.
export const markOk = (mark) => /^400\d{12}$/.test(String(mark ?? '').trim());

const iso = (d, m, y) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
// Numbers as printed on Greek bills: the dot groups thousands (125.430 kWh), the comma is the decimal mark.
const elNum = (s) => (/^\d{1,3}(\.\d{3})+$/.test(s || '') ? Number(s.replace(/\./g, '')) : parseNum(s));
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, ''); // accents off, so ΚΑΤΑΝΑΛΩΣΗ and Κατανάλωση both match

// Best-effort reading of a Greek electricity bill's text. Returns only what it found; the user confirms every field.
export function readBillText(raw) {
  const text = plain(String(raw || '')).replace(/\s+/g, ' ');
  const out = {};
  const grab = (re) => (text.match(re) || [])[1];
  const mark = grab(/Μ\.? ?ΑΡ\.? ?Κ\.?[^\d]{0,30}(\d{15})/i) || grab(/MARK[^\d]{0,30}(\d{15})/i) || grab(/\b(400\d{12})\b/);
  if (mark) out.mark = mark;
  const qr = (text.match(/https:\/\/[^\s]*aade\.gr\/[^\s]*/i) || [])[0];
  if (qr) out.qr = qr;
  const p = text.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}) ?(?:-|–|εως|to) ?(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/i);
  if (p) { out.from = iso(p[1], p[2], p[3]); out.to = iso(p[4], p[5], p[6]); }
  const num = (re, k) => { const v = elNum(grab(re)); if (typeof v === 'number' && !Number.isNaN(v)) out[k] = String(v); };
  num(/(?:Συνολικη )?Καταναλωση[^\d]{0,40}([\d.,]+) ?kWh/i, 'kwh');
  num(/(?:Χρεωστεα|Συμφωνημενη) Ισχυς[^\d]{0,30}([\d.,]+)/i, 'kw');
  num(/(?:Συνολικο ποσο πληρωμης|Ποσο πληρωμης|Πληρωτεο ποσο|Συνολο πληρωμης|Total (?:amount )?(?:due|payable))[^\d]{0,40}([\d.,]+)/i, 'total');
  return out;
}

// input: { from, to, volt: 'mv' | 'lv', kwh, kw, price (€/MWh), total, billed: { key: € } }
// tariffs: [{ name, basis: 'mwh' | 'kw' | 'fixed' | 'pct', mv, lv }], in bill order.
//   mwh: € per MWh consumed · kw: € per kW of billed power per month · fixed: € per month · pct: % of every line above it.
// A line the check cannot compute (no contract price, say) falls back to the billed amount in the running total.
export function checkBill(input, tariffs = []) {
  const days = input.from && input.to ? Math.round((Date.parse(input.to) - Date.parse(input.from)) / 864e5) + 1 : null;
  const months = days > 0 ? days / (365 / 12) : null, mwh = input.kwh != null ? input.kwh / 1000 : null;
  const mul = (...xs) => (xs.some((x) => x == null) ? null : xs.reduce((a, b) => a * b, 1));
  let run = 0, known = true;
  const line = (key, name, basis, rate, expected) => {
    const billed = input.billed?.[key] ?? null, used = expected ?? billed;
    if (used == null) known = false; else run += used;
    return { key, name, basis, rate, expected, billed, diff: expected != null && billed != null ? billed - expected : null };
  };
  const lines = [line('energy', 'energy', 'mwh', input.price ?? null, mul(mwh, input.price))];
  for (const r of tariffs) {
    const rate = Number(r[input.volt]) || 0;
    const expected = r.basis === 'mwh' ? mul(mwh, rate) : r.basis === 'kw' ? mul(input.kw, rate, months) : r.basis === 'fixed' ? mul(rate, months) : known ? run * rate / 100 : null;
    lines.push(line(r.name, r.name, r.basis, rate, expected));
  }
  const expected = known ? run : null;
  return { days, lines, expected, billed: input.total ?? null, diff: expected != null && input.total != null ? input.total - expected : null };
}

// Admin text ↔ tariff rows: one "name;basis;MV;LV" per line.
export const parseTariffs = (text) => String(text).split(/\r?\n/).map((l) => l.split(';').map((x) => x.trim())).filter((c) => c[0] && ['mwh', 'kw', 'fixed', 'pct'].includes(c[1]))
  .map(([name, basis, mv, lv]) => ({ name, basis, mv: parseNum(mv) || 0, lv: parseNum(lv) || 0 }));
export const formatTariffs = (rows = []) => rows.map((r) => [r.name, r.basis, r.mv, r.lv].join(';')).join('\n');
