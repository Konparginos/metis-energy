// Forward curves page (Greek power base, TTF gas), laid out like the dashboard on the landing page:
// headline figures, today's curve M+1..Y+5, history of the contracts you pick, settlement table, curve evolution.
// Data: EEX end-of-day settlements stored per trade day in market/fwd/months (see functions/lib/eex.js).
import { useMemo, useState } from 'react';
import { useT } from './i18n.js';
import LineChart from './Chart.jsx';
import { Num } from './motion.jsx';
import { Conf } from './MarketModule.jsx';
import { Seg, Skeleton, fmt, sign, useMonthDocs, useS } from './market.jsx';
import { mean } from './stats.js';

const S = {
  en: { gr: 'Greek power', ttf: 'Natural gas (TTF)', m1: 'M+1 settlement', dod: 'on the day before', month: 'Change over 1 month', from: 'from', range: '52-week range (M+1)', shape: 'Curve shape (Y+1 vs M+1)',
    backw: 'Backwardation', contango: 'Contango', meter: 'Buyometer reading', meterSub: (p, v) => `${p} is ${Math.abs(v).toFixed(1)}% ${v < 0 ? 'below' : 'above'} its 90-day average.`,
    curve: 'Forward curve', curveSub: 'Settlement per contract, €/MWh', hist: 'Historical prices', histSub: 'Daily settlement, €/MWh. Click a table row to add or remove a contract.',
    table: 'Market prices', product: 'Contract', settle: 'Settlement', d1: 'Day', w1: 'Week', mo1: 'Month', evo: 'Curve evolution', today: 'Latest', wAgo: '1 week ago', mAgo: '1 month ago', yAgo: '1 year ago',
    none: 'No forward curves are stored yet. They are collected every day from EEX once the access token is saved; older days can be backfilled in Admin → Data feeds.',
    roll: 'M+1, Q+1 and Y+1 always mean the next month, quarter and year, so each line moves to a new contract when the calendar rolls.', source: 'EEX end-of-day settlement' },
  el: { gr: 'Ελληνικό ρεύμα', ttf: 'Φυσικό αέριο (TTF)', m1: 'Τιμή εκκαθάρισης M+1', dod: 'από την προηγούμενη ημέρα', month: 'Μεταβολή 1 μήνα', from: 'από', range: 'Εύρος 52 εβδομάδων (M+1)', shape: 'Σχήμα καμπύλης (Y+1 έναντι M+1)',
    backw: 'Backwardation', contango: 'Contango', meter: 'Ένδειξη Buyometer', meterSub: (p, v) => `Το ${p} είναι ${Math.abs(v).toFixed(1)}% ${v < 0 ? 'κάτω' : 'πάνω'} από τον μέσο όρο 90 ημερών.`,
    curve: 'Καμπύλη προθεσμιακών', curveSub: 'Εκκαθάριση ανά συμβόλαιο, €/MWh', hist: 'Ιστορικές τιμές', histSub: 'Ημερήσια εκκαθάριση, €/MWh. Πατήστε μια γραμμή του πίνακα για να προσθέσετε ή να αφαιρέσετε συμβόλαιο.',
    table: 'Τιμές αγοράς', product: 'Συμβόλαιο', settle: 'Εκκαθάριση', d1: 'Ημέρα', w1: 'Εβδομάδα', mo1: 'Μήνας', evo: 'Εξέλιξη καμπύλης', today: 'Τελευταία', wAgo: 'Πριν 1 εβδομάδα', mAgo: 'Πριν 1 μήνα', yAgo: 'Πριν 1 έτος',
    none: 'Δεν έχουν αποθηκευτεί ακόμη καμπύλες προθεσμιακών. Συλλέγονται καθημερινά από το EEX μόλις αποθηκευτεί το access token· παλαιότερες ημέρες συμπληρώνονται από Διαχείριση → Ροές δεδομένων.',
    roll: 'Τα M+1, Q+1 και Y+1 σημαίνουν πάντα τον επόμενο μήνα, τρίμηνο και έτος, άρα κάθε γραμμή περνά σε νέο συμβόλαιο όταν αλλάζει το ημερολόγιο.', source: 'Τιμές εκκαθάρισης EEX (τέλος ημέρας)' },
};
const IDS = [...[1, 2, 3, 4, 5].map((i) => `M+${i}`), ...[1, 2, 3, 4].map((i) => `Q+${i}`), ...[1, 2, 3, 4, 5].map((i) => `Y+${i}`)];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SERIES = ['--power', '--gas', '--imb', '--s4', '--s5'];
// Buyometer colours from the brand book: Terracotta, Sun Ochre, Signal Grey, Light Aegean, Aegean.
export const SIG_COLOR = ['#B54A2F', '#E3A23B', '#A7B3B5', '#5CC2D1', '#1F7A8C'];
export const SIG_WORD = ['Strong sell', 'Sell', 'Neutral', 'Buy', 'Strong buy'];

const at = (strip, id) => strip?.[id[0].toLowerCase()]?.[+id.slice(2) - 1] ?? null;
// Delivery period behind a relative contract, seen from the trade day: M+1 on 15 Dec 2026 is Jan-27.
export function contractName(id, day) {
  const y = +day.slice(0, 4), mo = +day.slice(5, 7) - 1, i = +id.slice(2);
  if (id[0] === 'M') { const d = new Date(y, mo + i, 1); return `${MON[d.getMonth()]}-${String(d.getFullYear()).slice(2)}`; }
  if (id[0] === 'Q') { const k = Math.floor(mo / 3) + i; return `Q${(k % 4) + 1}-${String(y + Math.floor(k / 4)).slice(2)}`; }
  return `Cal-${String(y + i).slice(2)}`;
}

// { days: sorted trade days, get(day, id) } for 'gr' | 'ttf'; null while loading.
export function useForward(product, months = 13) {
  const docs = useMonthDocs('fwd', 'months', months);
  return useMemo(() => {
    if (!docs) return null;
    const all = Object.assign({}, ...docs.data.map((d) => d?.days || {}));
    const days = Object.keys(all).filter((d) => all[d][product]).sort();
    return { days, get: (day, id) => at(all[day]?.[product], id) };
  }, [docs, product]);
}

// Five-step reading from the Y+1 discount to its 90-day (63 trading days) average: cheap means buy.
// ponytail: one mechanical rule; replace with Metis' methodology when it is delivered.
export function buyometer(f) {
  const y1 = f.days.slice(-63).map((d) => f.get(d, 'Y+1')), last = y1.at(-1), avg = mean(y1);
  if (last == null || !avg) return null;
  const vs = (last / avg - 1) * 100;
  return { vs, signal: vs <= -6 ? 4 : vs <= -2 ? 3 : vs < 2 ? 2 : vs < 6 ? 1 : 0 };
}

// Compact meter for the Buy or wait page; renders nothing while there is no curve (or no access to it).
export function Buyometer() {
  const s = useS(S), t = useT();
  const gr = useForward('gr', 4), ttf = useForward('ttf', 4);
  const rows = [['gr', gr], ['ttf', ttf]].map(([k, f]) => [k, f?.days.length ? buyometer(f) : null, f]).filter((x) => x[1]);
  if (!rows.length) return null;
  return (
    <div className="kpis">
      {rows.map(([k, b, f]) => (
        <div key={k} className="kpi">
          <div className="k">{s('meter')} · {s(k)} {contractName('Y+1', f.days.at(-1))}</div>
          <Meter signal={b.signal} />
          <div className="d">{(S[t.lang] || S.en).meterSub(`Y+1`, b.vs)}</div>
        </div>
      ))}
    </div>
  );
}

export const Meter = ({ signal }) => (
  <div className="meter" role="img" aria-label={SIG_WORD[signal]}>
    <div className="meter-bar">{SIG_COLOR.map((c, i) => <span key={c} style={{ background: c, opacity: i === signal ? 1 : 0.28 }} />)}</div>
    <b style={{ color: signal === 2 ? 'var(--muted)' : SIG_COLOR[signal] }}>{SIG_WORD[signal].toUpperCase()}</b>
  </div>
);

export default function Forward() {
  const t = useT(), s = useS(S);
  const [product, setProduct] = useState('gr');
  const [range, setRange] = useState('1Y');
  const [picked, setPicked] = useState(['M+1', 'Q+1', 'Y+1']);
  const f = useForward(product);
  if (!f) return <Skeleton />;
  const tabs = <Seg value={product} set={setProduct} opts={[['gr', s('gr')], ['ttf', s('ttf')]]} />;
  if (!f.days.length) return <>{tabs}<div className="empty" style={{ marginTop: 12 }}>{s('none')}</div></>;

  const n = f.days.length, last = f.days[n - 1], back = (k) => f.days[Math.max(0, n - 1 - k)];
  const px = (id, day = last) => f.get(day, id);
  const m1 = px('M+1'), m1Prev = px('M+1', back(1)), m1Month = px('M+1', back(21)), y1 = px('Y+1');
  const m1All = f.days.map((d) => px('M+1', d)).filter((v) => v != null);
  const shape = y1 != null && m1 != null ? y1 - m1 : null;
  const b = buyometer(f);
  const from = { '1M': n - 21, '3M': n - 63, '6M': n - 126, '1Y': 0 }[range];
  const days = f.days.slice(Math.max(0, from));
  const quoted = IDS.filter((id) => px(id) != null);
  const toggle = (id) => setPicked((p) => (p.includes(id) ? (p.length > 1 ? p.filter((x) => x !== id) : p) : [...p, id].slice(-5)));
  const chg = (id, k) => { const a = px(id), o = px(id, back(k)); return a != null && o != null ? a - o : null; };
  const name = s(product);

  return (
    <>
      <div className="row controls">{tabs}<span className="grow" /><Conf value={t('official')} /><span className="fine">{s('source')} · {last}</span></div>
      <div className="kpis stagger">
        <div className="kpi hero"><div className="k">{name} · {s('m1')} ({contractName('M+1', last)})</div><div className="v"><Num value={m1} digits={2} suffix="€/MWh" /></div>
          <div className="d">{sign(m1 != null && m1Prev != null ? m1 - m1Prev : null)} {s('dod')}</div></div>
        <div className="kpi"><div className="k">{s('month')}</div><div className="v">{m1 != null && m1Month ? `${sign((m1 / m1Month - 1) * 100, 1)}%` : '-'}</div><div className="d">{s('from')} {fmt(m1Month)}</div></div>
        <div className="kpi"><div className="k">{s('range')}</div><div className="v">{m1All.length ? `${fmt(Math.min(...m1All), 0)} – ${fmt(Math.max(...m1All), 0)}` : '-'}<small>€/MWh</small></div></div>
        <div className="kpi"><div className="k">{s('shape')}</div><div className="v">{shape == null ? '-' : shape < 0 ? s('backw') : s('contango')}</div><div className="d">{sign(shape)} €/MWh</div></div>
        {b && <div className="kpi"><div className="k">{s('meter')} · {contractName('Y+1', last)}</div><Meter signal={b.signal} /><div className="d">{(S[t.lang] || S.en).meterSub('Y+1', b.vs)}</div></div>}
      </div>

      <div className="charts2">
        <LineChart title={s('curve')} sub={`${name} · ${last}`} unit="€/MWh" allTicks labels={quoted.map((id) => [id, contractName(id, last)])}
          datasets={[{ label: name, data: quoted.map((id) => px(id)), color: '--power', pointRadius: 3.5, pointBackgroundColor: '#E3A23B', pointBorderColor: '#E3A23B', borderWidth: 2.4 }]} />
        <LineChart title={s('evo')} sub={name} unit="€/MWh" allTicks labels={quoted}
          datasets={[[s('today'), 0, '--power'], [s('wAgo'), 5, '--gas'], [s('mAgo'), 21, '--imb'], [s('yAgo'), 260, '--s4']].filter(([, k]) => k < n).map(([label, k, color]) => ({ label, color, data: quoted.map((id) => px(id, back(k))), pointRadius: 2.5, borderWidth: k ? 1.6 : 2.4 }))} />
      </div>

      <section className="panel">
        <div className="row panel-head">
          <div className="grow"><h2>{s('hist')}</h2><div className="fine">{s('histSub')}</div></div>
          <Seg value={range} set={setRange} opts={['1M', '3M', '6M', '1Y'].map((k) => [k, k])} />
        </div>
        <LineChart plain unit="€/MWh" name={`${name} ${s('hist')}`} labels={days} datasets={picked.map((id, i) => ({ label: id, data: days.map((d) => px(id, d)), color: SERIES[i % 5], spanGaps: true }))} />
        <p className="fine">{s('roll')}</p>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>{s('table')}</h2><div className="fine">€/MWh · {last}</div></div>
        <div className="scroll">
          <table className="pick">
            <thead><tr><th>{s('product')}</th><th className="num">{s('settle')}</th>{['d1', 'w1', 'mo1'].map((k) => <th key={k} className="num">Δ {s(k)}</th>)}</tr></thead>
            <tbody>{quoted.map((id) => {
              const i = picked.indexOf(id);
              return (
                <tr key={id} className={i >= 0 ? 'on' : ''} onClick={() => toggle(id)} tabIndex={0} aria-pressed={i >= 0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle(id))}>
                  <td><i className="dot" style={{ display: 'inline-block', marginRight: 8, background: i >= 0 ? `var(${SERIES[i % 5]})` : 'var(--line-strong)' }} /><b>{id}</b> <span className="fine">{contractName(id, last)}</span></td>
                  <td className="num"><b>{fmt(px(id))}</b></td>
                  {[1, 5, 21].map((k) => { const c = chg(id, k); return <td key={k} className="num">{c == null ? '-' : <span className={`delta ${c >= 0 ? 'up' : 'down'}`}>{sign(c)}</span>}</td>; })}
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        <p className="fine">{t('notAdvice')}</p>
      </section>
    </>
  );
}
