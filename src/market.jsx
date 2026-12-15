// Pieces shared by the market pages: month documents, period controls, the "to date" table and the intraday panel.
import { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase.js';
import { useT, loc } from './i18n.js';
import LineChart from './Chart.jsx';
import { byPeriod, mean, shift, toDate } from './stats.js';

const pad2 = (n) => String(n).padStart(2, '0');
export const ymOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
export const monthsBack = (n) => { const d = new Date(); return Array.from({ length: n }, (_, i) => ymOf(new Date(d.getFullYear(), d.getMonth() - (n - 1 - i), 1))); };
export const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? '-' : v.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d }));
export const sign = (v, d = 2) => (v == null || !Number.isFinite(v) ? '-' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v), d)}`);

// Texts used on several market pages.
const S = {
  en: { r_q: '15 minutes', r_h: 'Hourly', r_d: 'Daily', r_w: 'Weekly', r_m: 'Monthly', r_qq: 'Quarterly', r_y: 'Yearly',
    p_d: 'Latest day', p_w: 'Week to date', p_m: 'Month to date', p_q: 'Quarter to date', p_y: 'Year to date',
    prev_d: 'previous day', prev_w: 'previous week', prev_m: 'previous month', prev_q: 'previous quarter', prev_y: 'previous year',
    period: 'Period', value: 'Average', before: 'Period before', change: 'Change', intraday: 'Inside the day', intradaySub: 'Seven days up to the date you pick, in 15-minute or hourly steps.', upTo: 'Up to',
    noQuarters: 'No 15-minute values are stored for these days yet.', table: 'Price table', tableSub: 'Simple averages in €/MWh; each period is compared with the one before it.' },
  el: { r_q: '15λεπτα', r_h: 'Ωριαία', r_d: 'Ημερήσια', r_w: 'Εβδομαδιαία', r_m: 'Μηνιαία', r_qq: 'Τριμηνιαία', r_y: 'Ετήσια',
    p_d: 'Τελευταία ημέρα', p_w: 'Εβδομάδα έως σήμερα', p_m: 'Μήνας έως σήμερα', p_q: 'Τρίμηνο έως σήμερα', p_y: 'Έτος έως σήμερα',
    prev_d: 'προηγούμενη ημέρα', prev_w: 'προηγούμενη εβδομάδα', prev_m: 'προηγούμενος μήνας', prev_q: 'προηγούμενο τρίμηνο', prev_y: 'προηγούμενο έτος',
    period: 'Περίοδος', value: 'Μέσος όρος', before: 'Προηγούμενη περίοδος', change: 'Μεταβολή', intraday: 'Μέσα στην ημέρα', intradaySub: 'Επτά ημέρες έως την ημερομηνία που επιλέγετε, ανά 15λεπτο ή ώρα.', upTo: 'Έως',
    noQuarters: 'Δεν έχουν αποθηκευτεί ακόμη 15λεπτες τιμές για αυτές τις ημέρες.', table: 'Πίνακας τιμών', tableSub: 'Απλοί μέσοι όροι σε €/MWh· κάθε περίοδος συγκρίνεται με την προηγούμενή της.' },
};
export const useS = (table) => { const t = useT(); return (k) => (table[t.lang] || table.en)[k] ?? table.en[k] ?? k; };
export const useM = () => useS(S);

// Reads market/{feed}/{sub}/{YYYY-MM} for the last n months. null while loading; missing months are undefined.
export function useMonthDocs(feed, sub, n) {
  const [docs, setDocs] = useState(null);
  useEffect(() => {
    let live = true;
    const months = monthsBack(n);
    Promise.all(months.map((m) => getDoc(doc(db, 'market', feed, sub, m)).then((s) => s.data(), () => undefined)))
      .then((data) => live && setDocs({ months, data }));
    return () => { live = false; };
  }, [feed, sub, n]);
  return docs;
}

export const Seg = ({ value, set, opts }) => <div className="seg">{opts.map(([k, l]) => <button type="button" key={k} className={value === k ? 'on' : ''} onClick={() => set(k)}>{l}</button>)}</div>;
// Chart resolution: a select, so only the range stays as visible buttons.
export const Res = ({ value, set, opts }) => { const t = useT(); return <select className="res" aria-label={t('resolution')} value={value} onChange={(e) => set(e.target.value)}>{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>; };
// Period options for a chart, e.g. periodOpts(m, 'dwmqy')
export const periodOpts = (m, keys) => [...keys].map((k) => [k, m(k === 'q' ? 'r_qq' : `r_${k}`)]);
export const Skeleton = () => <div className="kpis">{[0, 1, 2].map((i) => <div key={i} className="kpi skeleton" />)}</div>;

// One line per series, averaged per period. series: [{ label, color, val(day) }]
export const periodChart = (days, series, res) => {
  const rs = series.map((s) => byPeriod(days, s.val, res));
  return { labels: rs[0]?.labels || [], datasets: series.map((s, i) => ({ label: s.label, data: rs[i].data, color: s.color })) };
};

// Latest day, week, month, quarter and year to date for one or more series, each with the change on the period before.
export function ToDateTable({ days, cols, digits = 2 }) {
  const m = useM();
  const rows = useMemo(() => cols.map((c) => toDate(days, c.val)), [days, cols]);
  return (
    <div className="scroll">
      <table>
        <thead><tr><th>{m('period')}</th>{cols.map((c) => <th key={c.label} className="num" colSpan="3">{c.label}</th>)}</tr></thead>
        <tbody>
          {['d', 'w', 'm', 'q', 'y'].map((res, i) => (
            <tr key={res}>
              <td><b>{m(`p_${res}`)}</b><div className="fine">{rows[0][i].key} · {m('change')}: {m(`prev_${res}`)}</div></td>
              {rows.map((r, j) => {
                const { cur, prev } = r[i], d = cur != null && prev != null ? cur - prev : null;
                return [
                  <td key={`${j}v`} className="num"><b>{fmt(cur, digits)}</b></td>,
                  <td key={`${j}d`} className="num">{sign(d, digits)}</td>,
                  <td key={`${j}p`} className="num">{d != null && prev ? <span className={`delta ${d >= 0 ? 'up' : 'down'}`}>{sign((d / prev) * 100, 1)}%</span> : '-'}</td>,
                ];
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Seven days in 15-minute or hourly steps. load(days, res) → Promise<{ labels, datasets }>, res: 'q' | 'h'.
export function Intraday({ last, load, unit = '€/MWh', quarters = true }) {
  const m = useM();
  const [end, setEnd] = useState(last);
  const [res, setRes] = useState('h');
  const [chart, setChart] = useState(null);
  useEffect(() => {
    if (!end) return;
    let live = true;
    load(Array.from({ length: 7 }, (_, i) => shift(end, i - 6)), res).then((c) => live && setChart(c), () => live && setChart({ labels: [], datasets: [] }));
    return () => { live = false; };
  }, [end, res, load]);
  const empty = chart && !chart.datasets.some((d) => d.data.some((v) => v != null));
  return (
    <section className="panel">
      <div className="row panel-head"><div className="grow"><h2>{m('intraday')}</h2><div className="fine">{m('intradaySub')}</div></div></div>
      <div className="row controls">
        {quarters && <Seg value={res} set={setRes} opts={[['q', m('r_q')], ['h', m('r_h')]]} />}
        <span className="grow" />
        <label className="row">{m('upTo')} <input type="date" value={end || ''} max={last} onChange={(e) => e.target.value && setEnd(e.target.value)} /></label>
      </div>
      {!chart ? <div className="kpi skeleton" /> : empty ? <div className="empty">{m('noQuarters')}</div> : <LineChart plain unit={unit} {...chart} />}
    </section>
  );
}

const stamp = (day, h, q) => `${day.slice(8)}/${day.slice(5, 7)} ${pad2(h)}:${pad2(q * 15)}`;
// Quarter-hour arrays per day → chart points; hourly = average of the four quarters.
export function intradayPoints(days, get, res) {
  const labels = [], data = [];
  for (const day of days) for (let h = 0; h < 24; h++) {
    if (res === 'h') { labels.push(stamp(day, h, 0)); data.push(mean([0, 1, 2, 3].map((q) => get(day, h * 4 + q)))); }
    else for (let q = 0; q < 4; q++) { labels.push(stamp(day, h, q)); data.push(get(day, h * 4 + q) ?? null); }
  }
  return { labels, data };
}

// IPTO day documents hold 96 quarter-hour values per field. fields: [[key, label, color]] or a function of the day doc.
export const iptoIntraday = (fields) => async (days, res) => {
  const docs = Object.fromEntries(await Promise.all(days.map((d) => getDoc(doc(db, 'market', 'ipto', 'days', d)).then((s) => [d, s.data()]))));
  const out = fields.map(([key, label, color]) => ({ label, color, borderWidth: 1.4, ...intradayPoints(days, (d, i) => (typeof key === 'function' ? key(docs[d], i) : docs[d]?.[key]?.[i]), res) }));
  return { labels: out[0].labels, datasets: out.map(({ labels, ...d }) => d) };
};
