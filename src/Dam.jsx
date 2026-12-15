// Day-ahead market page, per the Dashboard Design: executive summary, price chart, to-date table,
// realised base and peak averages by week, month, quarter and year, and the peak/base ratio.
import { useCallback, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase.js';
import { useT } from './i18n.js';
import LineChart from './Chart.jsx';
import { Num } from './motion.jsx';
import { Conf } from './MarketModule.jsx';
import { Intraday, Res, Seg, Skeleton, ToDateTable, fmt, intradayPoints, periodChart, periodOpts, sign, useM, useMonthDocs, useS } from './market.jsx';
import { byPeriod, isPeak, mean, shift } from './stats.js';

const S = {
  en: { latest: 'Day-ahead, latest day', vsPrev: 'on the day before', month: 'Change over 4 weeks', monthSub: 'same weekday, was', week: 'Average this week', weekSub: 'last week', range: '52-week range of weekly averages', rangeSub: 'this week sits at',
    chart: 'Day-ahead price', chartSub: 'Greek clearing price, base load, €/MWh', base: 'Base', peak: 'Peak', low: 'Lowest hour', high: 'Highest hour',
    avgs: 'Realised averages', avgsSub: 'Base: every hour. Peak: Monday to Friday, 09:00 to 21:00 Athens time.', ratio: 'Peak / base ratio', ratioSub: 'Above 1 means working hours cost more than the day as a whole.',
    internal: 'Part of this history is licensed for Metis internal use only.', r1: '1 year', r2: '2 years' },
  el: { latest: 'Day-ahead, τελευταία ημέρα', vsPrev: 'από την προηγούμενη ημέρα', month: 'Μεταβολή 4 εβδομάδων', monthSub: 'ίδια ημέρα της εβδομάδας, ήταν', week: 'Μέσος όρος εβδομάδας', weekSub: 'προηγούμενη εβδομάδα', range: 'Εύρος 52 εβδομάδων (εβδομαδιαίοι μέσοι)', rangeSub: 'η τρέχουσα εβδομάδα βρίσκεται στο',
    chart: 'Τιμή Day-ahead', chartSub: 'Ελληνική τιμή εκκαθάρισης, φορτίο βάσης, €/MWh', base: 'Βάση', peak: 'Αιχμή', low: 'Φθηνότερη ώρα', high: 'Ακριβότερη ώρα',
    avgs: 'Πραγματοποιημένοι μέσοι όροι', avgsSub: 'Βάση: όλες οι ώρες. Αιχμή: Δευτέρα έως Παρασκευή, 09:00 έως 21:00 ώρα Αθήνας.', ratio: 'Λόγος αιχμής / βάσης', ratioSub: 'Πάνω από 1 σημαίνει ότι οι εργάσιμες ώρες κοστίζουν περισσότερο από το σύνολο της ημέρας.',
    internal: 'Μέρος του ιστορικού έχει άδεια μόνο για εσωτερική χρήση της Metis.', r1: '1 έτος', r2: '2 έτη' },
};

const dayOf = (hk) => new Date(hk * 36e5).toISOString().slice(0, 10);
const hk0 = (day) => Date.parse(`${day}T00:00:00Z`) / 36e5;

// Daily base and peak averages from the hourly prices. Shared with the Supply cost page.
export function useDam(months = 25) {
  const docs = useMonthDocs('dam', 'months', months);
  return useMemo(() => {
    if (!docs) return null;
    const hours = Object.assign({}, ...docs.data.map((d) => d?.hours || {}));
    const by = {};
    for (const [k, p] of Object.entries(hours)) { const d = (by[dayOf(+k)] ||= { all: [], peak: [] }); d.all.push(p); if (isPeak(+k)) d.peak.push(p); }
    // A day counts once most of its hours are in (the last delivery hour lands on the next date).
    const days = Object.keys(by).filter((d) => by[d].all.length >= 20).sort();
    const daily = Object.fromEntries(days.map((d) => [d, { base: mean(by[d].all), peak: mean(by[d].peak), lo: Math.min(...by[d].all), hi: Math.max(...by[d].all) }]));
    return { hours, days, daily, internal: docs.data.some((d) => d?.licence === 'internal'), source: docs.data.findLast((d) => d?.source)?.source };
  }, [docs]);
}

export default function Dam() {
  const t = useT(), s = useS(S), m = useM();
  const d = useDam();
  const [res, setRes] = useState('d');
  const [range, setRange] = useState(365);
  const [avgRes, setAvgRes] = useState('m');

  // 15-minute prices live in their own month documents; hourly ones are already in memory.
  const load = useCallback(async (days, r) => {
    let get;
    if (r === 'h') get = (day, i) => (i % 4 ? null : d.hours[hk0(day) + i / 4]);
    else {
      const yms = [...new Set(days.map((x) => x.slice(0, 7)))];
      const q = Object.assign({}, ...await Promise.all(yms.map((ym) => getDoc(doc(db, 'market', 'dam', 'quarters', ym)).then((x) => x.data()?.q || {}))));
      get = (day, i) => q[hk0(day) * 4 + i];
    }
    const p = intradayPoints(days, get, r);
    return { labels: p.labels, datasets: [{ label: s('base'), color: '--power', borderWidth: 1.4, data: p.data }] };
  }, [d, t.lang]);

  if (!d) return <Skeleton />;
  if (!d.days.length) return <div className="empty">{t('noData')}</div>;

  const base = (day) => d.daily[day]?.base, peak = (day) => d.daily[day]?.peak;
  const last = d.days.at(-1), prev = d.days.at(-2), ago = shift(last, -28);
  const weeks = byPeriod(d.days.filter((x) => x > shift(last, -364)), base, 'w');
  const wk = weeks.data.at(-1), wkPrev = weeks.data.at(-2), lo = Math.min(...weeks.data), hi = Math.max(...weeks.data);
  const shown = d.days.filter((x) => x > shift(last, -range));
  const chart = res === 'd'
    ? { labels: shown, datasets: [
      { label: '_max', data: shown.map((x) => d.daily[x].hi), color: '--power', band: true },
      { label: '_min', data: shown.map((x) => d.daily[x].lo), color: '--power', borderWidth: 0 },
      { label: s('base'), data: shown.map(base), color: '--power' }] }
    : periodChart(shown, [{ label: s('base'), color: '--power', val: base }], res);
  const series = [{ label: s('base'), color: '--power', val: base }, { label: s('peak'), color: '--imb', val: peak }];
  const ratio = byPeriod(d.days, (x) => (peak(x) != null && base(x) ? peak(x) / base(x) : null), avgRes);
  const delta = (cur, old) => (cur != null && old ? <span className={`delta ${cur >= old ? 'up' : 'down'}`}>{sign((cur / old - 1) * 100, 1)}%</span> : null);

  return (
    <>
      <div className="kpis stagger">
        <div className="kpi hero"><div className="k">{s('latest')}</div><div className="v"><Num value={base(last)} digits={2} suffix="€/MWh" /></div>
          <div className="d">{last} · {sign(base(last) - base(prev))} {s('vsPrev')}</div></div>
        <div className="kpi"><div className="k">{s('month')}</div><div className="v">{base(ago) ? `${sign((base(last) / base(ago) - 1) * 100, 1)}%` : '-'}</div>
          <div className="d">{s('monthSub')} {fmt(base(ago))}</div></div>
        <div className="kpi"><div className="k">{s('week')}</div><div className="v"><Num value={wk} digits={2} suffix="€/MWh" /></div>
          <div className="d">{s('weekSub')} {fmt(wkPrev)} {delta(wk, wkPrev)}</div></div>
        <div className="kpi"><div className="k">{s('range')}</div><div className="v">{fmt(lo, 0)} – {fmt(hi, 0)}<small>€/MWh</small></div>
          <div className="d">{s('rangeSub')} {hi > lo ? Math.round(((wk - lo) / (hi - lo)) * 100) : 0}%</div></div>
      </div>

      <section className="panel">
        <div className="row panel-head">
          <div className="grow"><h2>{s('chart')}</h2><div className="fine">{s('chartSub')} · {d.source}</div></div>
          <Conf value={d.internal ? 'internal' : t('official')} />
        </div>
        {d.internal && <p className="notice">{s('internal')}</p>}
        <div className="row controls">
          <Res value={res} set={setRes} opts={periodOpts(m, 'dwmqy')} />
          <span className="grow" />
          <Seg value={range} set={setRange} opts={[[365, s('r1')], [730, s('r2')]]} />
        </div>
        <LineChart plain unit="€/MWh" name={s('chart')} {...chart} />
      </section>

      <Intraday last={last} load={load} />

      <section className="panel">
        <div className="panel-head"><h2>{m('table')}</h2><div className="fine">{m('tableSub')}</div></div>
        <ToDateTable days={d.days} cols={series} />
      </section>

      <section className="panel">
        <div className="row panel-head">
          <div className="grow"><h2>{s('avgs')}</h2><div className="fine">{s('avgsSub')}</div></div>
          <Seg value={avgRes} set={setAvgRes} opts={periodOpts(m, 'wmqy')} />
        </div>
        <div className="charts2">
          <LineChart type={avgRes === 'w' ? 'line' : 'bar'} title={s('base')} unit="€/MWh" {...periodChart(d.days, [series[0]], avgRes)} />
          <LineChart type={avgRes === 'w' ? 'line' : 'bar'} title={s('peak')} unit="€/MWh" {...periodChart(d.days, [series[1]], avgRes)} />
        </div>
        <LineChart title={s('ratio')} sub={s('ratioSub')} labels={ratio.labels} datasets={[{ label: s('ratio'), data: ratio.data, color: '--gas' }]} />
      </section>
    </>
  );
}
