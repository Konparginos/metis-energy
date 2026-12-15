// Market data collection. Every write goes through writeVersioned, so earlier values stay under versions/.
//   market/{feed}                     run status shown in Admin → Data sources
//   market/ipto/days/{YYYY-MM-DD}     96 quarter-hour values per field, + versions/
//   market/ipto/months/{YYYY-MM}      { days: { date: daily summary } } for charts and pricing
//   market/dam/months/{YYYY-MM}       { hours: { hourKey: €/MWh } } + versions/
//   market/dam/quarters/{YYYY-MM}     { q: { quarterKey: €/MWh } } 15-minute day-ahead prices (from Oct 2025)
//   market/fwd/months/{YYYY-MM}       { days: { tradeDay: { gr|ttf: { m: [5], q: [4], y: [5] } } } } forward strips
//   series/{id}                       admin-managed series (TTF, EUA, GoO, forwards …) + versions/
import ExcelJS from 'exceljs';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { parseImbabe, summarizeDay, fileVersion, parseEntsoeA44, parseHenexResults, henexResultLinks } from './parsers.js';
import { parseSeriesCSV } from './cost.js';
import { EEX_SERIES, mergeDaily, pricesFromTar } from './eex.js';

const db = () => getFirestore();
const DAY = 864e5;
export const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

const stable = (v) => (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && typeof v.toMillis !== 'function'
  ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`
  : Array.isArray(v) ? `[${v.map(stable).join(',')}]` : JSON.stringify(v));
const content = ({ version, updatedAt, feed, ...rest } = {}) => stable(rest); // feed = run status, not data

// Writes data; when it differs from what is stored, the old document is archived as versions/{n}.
export async function writeVersioned(ref, data) {
  const prev = (await ref.get()).data();
  if (prev && content(prev) === content(data)) return false;
  const batch = db().batch();
  if (prev) batch.set(ref.collection('versions').doc(String(prev.version || 1)), prev);
  batch.set(ref, { ...data, version: (prev?.version || 0) + 1, updatedAt: FieldValue.serverTimestamp() });
  await batch.commit();
  return true;
}

// Runs a feed and records the outcome for the admin panel.
export async function track(feed, fn) {
  const ref = db().doc(`market/${feed}`);
  try {
    const summary = await fn();
    await ref.set({ lastRun: FieldValue.serverTimestamp(), ok: true, error: null, summary, lastOk: FieldValue.serverTimestamp() }, { merge: true });
    return summary;
  } catch (e) {
    await ref.set({ lastRun: FieldValue.serverTimestamp(), ok: false, error: String(e.message || e).slice(0, 500) }, { merge: true });
    throw e;
  }
}

async function get(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${res.status} from ${url.split('?')[0]}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

// IPTO weekly IMBABE files (imbalance price, mFRR, uplift accounts 1-3). Public, official.
export async function runIpto(from, to) {
  const latest = new Map(); // one entry per week, highest file version wins
  for (let a = Date.parse(from); a <= Date.parse(to); a += 60 * DAY) {
    const b = Math.min(a + 59 * DAY, Date.parse(to));
    const files = await (await get(`https://www.admie.gr/getOperationMarketFilewRange?dateStart=${isoDay(a)}&dateEnd=${isoDay(b)}&FileCategory=IMBABE`)).json();
    for (const f of files || []) {
      const name = f.file_path.split('/').pop(), week = name.slice(0, 8), v = fileVersion(name);
      if (!latest.has(week) || latest.get(week).v < v) latest.set(week, { url: f.file_path, name, v });
    }
  }
  let filesRead = 0, daysChanged = 0;
  for (const { url, name, v } of latest.values()) {
    const seen = db().doc(`market/ipto/files/${name}`);
    if ((await seen.get()).exists) continue;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await (await get(url)).arrayBuffer()));
    const rows = [];
    wb.worksheets[0].eachRow((r) => rows.push(r.values));
    const months = {};
    for (const [day, data] of Object.entries(parseImbabe(rows))) {
      if (await writeVersioned(db().doc(`market/ipto/days/${day}`), { ...data, source: name, fileVersion: v })) daysChanged++;
      (months[day.slice(0, 7)] ||= {})[day] = summarizeDay(data);
    }
    for (const [ym, days] of Object.entries(months)) await db().doc(`market/ipto/months/${ym}`).set({ days }, { merge: true });
    await seen.set({ url, version: v, at: FieldValue.serverTimestamp() });
    filesRead++;
  }
  return { weeksListed: latest.size, filesRead, daysChanged };
}

// HEnEx Day-ahead results: the official Greek clearing price, public files, no token needed.
// The publications page lists the last 7 days; each file is read once per version (market/henex/files/{name}).
export async function runHenex(from, to) {
  const page = await (await get('https://www.enexgroup.gr/web/guest/markets-publications-el-day-ahead-market')).text();
  const links = henexResultLinks(page).filter((l) => l.day >= from && l.day <= to);
  if (!links.length && !henexResultLinks(page).length) throw new Error('No Results files found on the HEnEx page: its layout may have changed.');
  const hours = {}, quarters = {};
  let filesRead = 0;
  for (const l of links) {
    const name = `${l.day.replace(/-/g, '')}_EL-DAM_Results_EN_v${String(l.version).padStart(2, '0')}`;
    const seen = db().doc(`market/henex/files/${name}`);
    if ((await seen.get()).exists) continue;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await (await get(l.url)).arrayBuffer()));
    const rows = [];
    wb.worksheets[0].eachRow((r) => rows.push(r.values.slice(1)));
    Object.assign(hours, parseHenexResults(rows, quarters));
    await seen.set({ url: l.url, at: FieldValue.serverTimestamp() });
    filesRead++;
  }
  const saved = Object.keys(hours).length ? await saveDamHours(hours, 'HEnEx Day-ahead results (EL-DAM)', 'official') : { hours: 0, monthsChanged: 0 };
  await saveDamQuarters(quarters);
  return { listed: links.length, filesRead, ...saved };
}

// ENTSO-E Transparency day-ahead prices for the Greek bidding zone. Needs the API token saved in Admin.
const ymdhm = (ms) => new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 12);
export async function runEntsoe(from, to) {
  const token = (await db().doc('secrets/entsoe').get()).data()?.value;
  if (!token) throw new Error('ENTSO-E API token missing: add it in Admin → Data sources.');
  const hours = {}, quarters = {};
  for (let a = Date.parse(from); a < Date.parse(to); a += 30 * DAY) {
    const b = Math.min(a + 30 * DAY, Date.parse(to));
    const res = await fetch(`https://web-api.tp.entsoe.eu/api?documentType=A44&contract_MarketAgreement.type=A01&in_Domain=10YGR-HTSO-----Y&out_Domain=10YGR-HTSO-----Y&periodStart=${ymdhm(a)}&periodEnd=${ymdhm(b)}&securityToken=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(60_000) });
    const xml = await res.text();
    if (/No matching data/i.test(xml)) continue;
    if (!res.ok || !xml.includes('<Period>')) throw new Error(`ENTSO-E ${res.status}: ${xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200)}`);
    Object.assign(hours, parseEntsoeA44(xml, quarters));
  }
  await saveDamQuarters(quarters);
  return saveDamHours(hours, 'ENTSO-E Transparency (A44, Greece)', 'official');
}

// 15-minute day-ahead prices, one document per month (about 3,000 values). Latest feed wins; not versioned.
export async function saveDamQuarters(quarters) {
  const byMonth = {};
  for (const [qk, p] of Object.entries(quarters)) (byMonth[isoDay(Math.floor(+qk / 4) * 36e5).slice(0, 7)] ||= {})[qk] = p;
  for (const [ym, q] of Object.entries(byMonth)) await db().doc(`market/dam/quarters/${ym}`).set({ q }, { merge: true });
}

// Merges hourly day-ahead prices ({ localHourKey: €/MWh }) into market/dam/months, versioned.
// licence: 'official' | 'internal' (internal = licensed for Metis' internal use only, flagged in the UI).
export async function saveDamHours(hours, source, licence, note = null) {
  const byMonth = {};
  for (const [hk, p] of Object.entries(hours)) (byMonth[isoDay(+hk * 36e5).slice(0, 7)] ||= {})[hk] = p;
  let monthsChanged = 0;
  for (const [ym, h] of Object.entries(byMonth)) {
    const ref = db().doc(`market/dam/months/${ym}`);
    const prev = (await ref.get()).data() || {};
    // A month counts as official only when every hour in it came from an official feed.
    const covers = Object.keys(prev.hours || {}).every((k) => k in h);
    const lic = licence === 'internal' || (prev.licence === 'internal' && !covers) ? 'internal' : 'official';
    if (await writeVersioned(ref, { hours: { ...(prev.hours || {}), ...h }, source, licence: lic, note })) monthsChanged++;
  }
  return { hours: Object.keys(hours).length, monthsChanged };
}

// EEX end-of-day settlements (TTF, EUA, GO, Greek power forwards) from the EEX Group DataSource File Cloud.
// Needs the File Cloud access token (DataSource Hub → Access Token, valid one year) saved in Admin → Data sources.
// Internal-usage subscription: Metis staff only, which is what this platform is.
export async function runEex(from, to) {
  const token = (await db().doc('secrets/eex').get()).data()?.value;
  if (!token) throw new Error('EEX File Cloud access token missing: add it in Admin → Data sources.');
  const found = {}, curves = {};
  for (let d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const ym = d.toISOString().slice(0, 7);
    const res = await fetch(`https://filecloud.eex-group.com/spr/${ym.slice(0, 4)}/${ym.slice(5)}?download`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(120_000) });
    if (res.status === 404) continue; // month not published yet
    if (res.status === 401 || res.status === 403) throw new Error(`EEX File Cloud ${res.status}: token expired or not valid for these products. Create a new one in the DataSource Hub.`);
    if (!res.ok) throw new Error(`EEX File Cloud ${res.status} for ${ym}: ${(await res.text()).slice(0, 200)}`);
    for (const [id, days] of Object.entries(pricesFromTar(Buffer.from(await res.arrayBuffer()), from, to, curves))) Object.assign(found[id] ||= {}, days);
  }
  const byMonth = {};
  for (const [day, c] of Object.entries(curves)) (byMonth[day.slice(0, 7)] ||= {})[day] = c;
  for (const [ym, days] of Object.entries(byMonth)) await db().doc(`market/fwd/months/${ym}`).set({ days }, { merge: true });
  const out = { curveDays: Object.keys(curves).length };
  for (const s of EEX_SERIES) {
    const daily = found[s.id];
    if (!daily) { out[s.id] = 'no data (not in the subscription?)'; continue; }
    const ref = db().doc(`series/${s.id}`);
    const prev = (await ref.get()).data() || {};
    const { version, updatedAt, feed, ...base } = prev;
    const changed = await writeVersioned(ref, {
      name: s.name, unit: s.unit, freq: 'daily', licence: 'display', ...base,
      source: `EEX settlement, ${s.code} (${s.pick === 'dec' ? 'nearest December' : 'front contract'})`, confidence: 'official', note: null,
      points: mergeDaily(prev.points, daily),
    });
    out[s.id] = `${Object.keys(daily).length} days${changed ? '' : ', unchanged'}`;
  }
  return out;
}

// Admin-managed series. A series with a URL is fetched daily; the URL must return "date;value" lines.
// An optional header (e.g. "Authorization: Bearer …") is kept in secrets/series_{id}.
export async function saveSeries(id, meta, points, replace) {
  const ref = db().doc(`series/${id}`);
  const prev = (await ref.get()).data() || {};
  const { version, updatedAt, ...base } = prev;
  return writeVersioned(ref, { ...base, ...meta, points: replace ? points : { ...(prev.points || {}), ...points } });
}

export async function runUrlSeries() {
  const out = {};
  for (const s of (await db().collection('series').get()).docs) {
    const { url } = s.data();
    if (!url) continue;
    try {
      const header = (await db().doc(`secrets/series_${s.id}`).get()).data()?.value;
      const headers = header && header.includes(':') ? { [header.split(':')[0].trim()]: header.slice(header.indexOf(':') + 1).trim() } : {};
      const points = parseSeriesCSV(await (await get(url, { headers })).text());
      if (!Object.keys(points).length) throw new Error('No "date;value" rows in the response.');
      out[s.id] = (await saveSeries(s.id, {}, points, false)) ? 'updated' : 'unchanged';
      await s.ref.set({ feed: { ok: true, lastRun: FieldValue.serverTimestamp(), error: null } }, { merge: true });
    } catch (e) {
      out[s.id] = `error: ${e.message}`;
      await s.ref.set({ feed: { ok: false, lastRun: FieldValue.serverTimestamp(), error: String(e.message).slice(0, 300) } }, { merge: true });
    }
  }
  return out;
}
