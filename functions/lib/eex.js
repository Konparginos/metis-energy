// EEX Group DataSource File Cloud: end-of-day settlement prices (internal-usage subscription).
// Files: https://filecloud.eex-group.com/spr/YYYY/MM/<File>_YYYYMMDD.csv.gz, Bearer token from the DataSource Hub.
// One request per month (".../spr/YYYY/MM?download" returns a .tar of that month's files): EEX allows 250 downloads per 30 min.
import { gunzipSync } from 'node:zlib';

// Which contract feeds which Metis series. pick: 'front' = nearest maturity, 'dec' = nearest December.
// Environmental products (EUA carbon, Guarantees of Origin) were dropped from the platform in Nov 2026.
export const EEX_SERIES = [
  { id: 'ttf', file: 'SettlementNATGASDerivatives_TTF_Future', code: 'G3BM', pick: 'front', name: 'TTF natural gas (EEX front month)', unit: '€/MWh' },
  { id: 'gr_month', file: 'SettlementPOWERDerivatives_GR_Future', code: 'FFBM', pick: 'front', name: 'Greek power base, front month (EEX)', unit: '€/MWh' },
  { id: 'gr_year', file: 'SettlementPOWERDerivatives_GR_Future', code: 'FFBY', pick: 'front', name: 'Greek power base, front year (EEX)', unit: '€/MWh' },
];

// Full forward strips for the Forward curves page and the budget: every month, quarter and year contract per trade day.
// ponytail: quarter and year short codes (FFBQ, G3BQ, G3BY) follow EEX's naming next to the month codes in use above;
// a code missing from the subscription simply leaves that part of the strip empty.
export const EEX_CURVES = [
  { id: 'gr', file: 'SettlementPOWERDerivatives_GR_Future', codes: { m: 'FFBM', q: 'FFBQ', y: 'FFBY' } },
  { id: 'ttf', file: 'SettlementNATGASDerivatives_TTF_Future', codes: { m: 'G3BM', q: 'G3BQ', y: 'G3BY' } },
];
const STRIP = { m: [5, 1], q: [4, 3], y: [5, 12] }; // contracts shown, months per contract

// Settlement file text → { 'YYYY-MM-DD': { m: [M+1..M+5], q: [Q+1..Q+4], y: [Y+1..Y+5] } }, null where not quoted.
// Maturity is the first delivery month (YYYYMM); the latest Tm wins, as in settlementFor.
export function curvesFor(csv, codes) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const col = Object.fromEntries(head.split(',').map((h, i) => [h.trim(), i]));
  const kindOf = Object.fromEntries(Object.entries(codes).map(([k, c]) => [c, k]));
  const seen = {}; // day → "kind|maturityIndex" → { px, tm }
  for (const line of lines) {
    const c = line.split(','), kind = kindOf[c[col.ShortCode]];
    const px = Number(c[col.Px]), mat = c[col.Maturity], day = c[col.TrdDate], tm = c[col.Tm] || '';
    if (!kind || !Number.isFinite(px) || !/^\d{6}$/.test(mat) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const key = `${kind}|${+mat.slice(0, 4) * 12 + +mat.slice(4) - 1}`, cur = (seen[day] ||= {})[key];
    if (!cur || tm >= cur.tm) seen[day][key] = { px, tm };
  }
  const out = {};
  for (const [day, px] of Object.entries(seen)) {
    const t = +day.slice(0, 4) * 12 + +day.slice(5, 7) - 1;
    out[day] = Object.fromEntries(Object.entries(STRIP).map(([k, [n, span]]) => [k, Array.from({ length: n }, (_, i) => px[`${k}|${(Math.floor(t / span) + i + 1) * span}`]?.px ?? null)]));
  }
  return out;
}

// Files in a ustar/GNU tar archive: 512-byte header (name at 0, octal size at 124), data padded to 512.
export function untar(buf) {
  const out = [];
  for (let at = 0; at + 512 <= buf.length;) {
    const name = buf.toString('utf8', at, at + 100).replace(/\0.*$/s, '');
    if (!name) break;
    const size = parseInt(buf.toString('ascii', at + 124, at + 136).replace(/\0.*$/s, '').trim() || '0', 8);
    const type = String.fromCharCode(buf[at + 156] || 48);
    if (type === '0' || type === '\0') out.push({ name, data: buf.subarray(at + 512, at + 512 + size) });
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

// Settlement file text → { 'YYYY-MM-DD': { maturity, px } } for one contract code, choosing the maturity by `pick`.
// EEX republishes a corrected price as an extra row (UpdtAct CHANGE, later Tm): the latest Tm wins.
// Several files may be passed joined together; their repeated header lines never match a ShortCode.
export function settlementFor(csv, code, pick) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const col = Object.fromEntries(head.split(',').map((h, i) => [h.trim(), i]));
  const out = {};
  for (const line of lines) {
    const c = line.split(',');
    if (c[col.ShortCode] !== code) continue;
    const px = Number(c[col.Px]), mat = c[col.Maturity], day = c[col.TrdDate], tm = c[col.Tm] || '';
    if (!Number.isFinite(px) || !/^\d{6}$/.test(mat) || (pick === 'dec' && !mat.endsWith('12'))) continue;
    const cur = out[day];
    if (!cur || mat < cur.maturity || (mat === cur.maturity && tm >= cur.tm)) out[day] = { maturity: mat, px, tm };
  }
  return out;
}

// Reads a month's tar and returns { seriesId: { 'YYYY-MM-DD': px } } for the given date range.
// All of a product's files are parsed together, so a correction published in a later day's file is weighed
// against the original rows instead of overwriting that day with whatever maturity it happens to carry.
export function pricesFromTar(tar, from, to, curves) {
  const texts = {};
  for (const { name, data } of untar(tar)) {
    const base = name.split('/').pop();
    const m = /^(.+)_(\d{4})(\d{2})(\d{2})\.csv(\.gz)?$/.exec(base);
    if (!m) continue;
    const day = `${m[2]}-${m[3]}-${m[4]}`;
    if (day < from || day > to) continue;
    if (![...EEX_SERIES, ...EEX_CURVES].some((s) => s.file === m[1])) continue;
    (texts[m[1]] ||= []).push((m[5] ? gunzipSync(data) : data).toString('utf8').trim());
  }
  // curves ({}): also filled with { 'YYYY-MM-DD': { gr: strip, ttf: strip } }
  if (curves) for (const c of EEX_CURVES) if (texts[c.file]) for (const [d, strip] of Object.entries(curvesFor(texts[c.file].join('\n'), c.codes))) if (d >= from && d <= to) (curves[d] ||= {})[c.id] = strip;
  const out = {};
  for (const s of EEX_SERIES) {
    if (!texts[s.file]) continue;
    for (const [d, { px }] of Object.entries(settlementFor(texts[s.file].join('\n'), s.code, s.pick))) (out[s.id] ||= {})[d] = px;
  }
  return out;
}

// Merges daily prices into a series' points. Daily values replace the month's single monthly value (e.g. the prototype's),
// so charts and gas pricing average the real settlements instead of mixing them with an old estimate.
export function mergeDaily(points = {}, daily) {
  const next = { ...points, ...daily };
  for (const ym of new Set(Object.keys(daily).map((d) => d.slice(0, 7)))) delete next[ym];
  return next;
}
