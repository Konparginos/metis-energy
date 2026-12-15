// Supply cost page, per the Dashboard Design: network losses (MV, LV), total electricity supply cost for base load,
// and a calculator with a waterfall from the day-ahead price to the total.
// Total €/MWh = day-ahead + Uplift 1 + 2 + 3 + losses + regulator fee; losses = day-ahead × loss factor of the voltage level.
import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase.js';
import { useT } from './i18n.js';
import LineChart from './Chart.jsx';
import { useDam } from './Dam.jsx';
import { monthName } from './insights.jsx';
import { Res, Seg, Skeleton, ToDateTable, fmt, periodChart, periodOpts, useM, useMonthDocs, useS } from './market.jsx';
import { mean, shift } from './stats.js';

const S = {
  en: { mv: 'Medium voltage', lv: 'Low voltage', losses: 'Network losses', lossesSub: 'Cost of the energy lost on the way to your meter: day-ahead price × the loss factor of your voltage level.',
    noFactor: 'Loss factors are not set yet, so losses show as zero. Metis sets them in Admin → Formula & template.', factor: 'loss factor',
    total: 'Total supply cost, base load', totalSub: 'Day-ahead + Uplift 1, 2, 3 + losses + regulator fee, for a flat consumption.', dam: 'Day-ahead', all: 'Total supply cost',
    calc: 'Supply cost calculator', calcSub: 'Pick a month and your volume to see what each part adds.', month: 'Month', volume: 'Volume (MWh)', part: 'Component', share: 'Share', cost: 'Cost (€)',
    loss: 'Losses', fee: 'Regulator fee', water: 'From the day-ahead price to the total', r1: '1 year', r2: '2 years' },
  el: { mv: 'Μέση τάση', lv: 'Χαμηλή τάση', losses: 'Απώλειες δικτύου', lossesSub: 'Κόστος της ενέργειας που χάνεται μέχρι τον μετρητή σας: τιμή Day-ahead × συντελεστής απωλειών της τάσης σας.',
    noFactor: 'Οι συντελεστές απωλειών δεν έχουν οριστεί, γι\' αυτό οι απώλειες εμφανίζονται μηδενικές. Ορίζονται από τη Metis στη Διαχείριση → Τύπος & πρότυπο.', factor: 'συντελεστής απωλειών',
    total: 'Συνολικό κόστος προμήθειας, φορτίο βάσης', totalSub: 'Day-ahead + Uplift 1, 2, 3 + απώλειες + τέλος διαχειριστή, για σταθερή κατανάλωση.', dam: 'Day-ahead', all: 'Συνολικό κόστος προμήθειας',
    calc: 'Υπολογισμός κόστους προμήθειας', calcSub: 'Επιλέξτε μήνα και όγκο για να δείτε τι προσθέτει κάθε σκέλος.', month: 'Μήνας', volume: 'Όγκος (MWh)', part: 'Σκέλος', share: 'Μερίδιο', cost: 'Κόστος (€)',
    loss: 'Απώλειες', fee: 'Τέλος διαχειριστή', water: 'Από την τιμή Day-ahead στο σύνολο', r1: '1 έτος', r2: '2 έτη' },
};
const HEX = ['#0B3D4C', '#1F7A8C', '#5CC2D1', '#E3A23B', '#7D8C52', '#A7B3B5', '#0B3D4C'];

export default function Supply() {
  const t = useT(), s = useS(S), m = useM();
  const dam = useDam();
  const ipto = useMonthDocs('ipto', 'months', 25);
  const [cfg, setCfg] = useState(null);
  const [volt, setVolt] = useState('mv');
  const [res, setRes] = useState('m');
  const [range, setRange] = useState(365);
  const [ym, setYm] = useState('');
  const [mwh, setMwh] = useState(1000);
  useEffect(() => onSnapshot(doc(db, 'config', 'app'), (x) => setCfg(x.data() || {}), () => setCfg({})), []);

  const d = useMemo(() => {
    if (!dam || !ipto || !cfg) return null;
    const up = Object.assign({}, ...ipto.data.map((x) => x?.days || {}));
    const f = { mv: (Number(cfg.lossMV) || 0) / 100, lv: (Number(cfg.lossLV) || 0) / 100 }, fee = Number(cfg.adminFee ?? 0.2);
    const days = dam.days.filter((x) => up[x]?.u1 != null);
    const parts = (day, v) => { const p = dam.daily[day].base, u = up[day]; return [p, u.u1, u.u2, u.u3, p * f[v], fee]; };
    const total = (day, v) => parts(day, v).reduce((a, b) => a + b, 0);
    return { days, parts, total, f, fee, months: [...new Set(days.map((x) => x.slice(0, 7)))].reverse() };
  }, [dam, ipto, cfg]);

  if (!d) return <Skeleton />;
  if (!d.days.length) return <div className="empty">{t('noData')}</div>;
  const shown = d.days.filter((x) => x > shift(d.days.at(-1), -range));
  const loss = (v) => (day) => dam.daily[day].base * d.f[v];
  const month = ym || d.months[0], inMonth = d.days.filter((x) => x.startsWith(month));
  const avg = [0, 1, 2, 3, 4, 5].map((i) => mean(inMonth.map((x) => d.parts(x, volt)[i])));
  const sum = avg.reduce((a, b) => a + b, 0);
  const names = [s('dam'), 'Uplift 1', 'Uplift 2', 'Uplift 3', s('loss'), s('fee')];
  let run = 0;
  const steps = avg.map((v) => [run, (run += v)]);

  return (
    <>
      <div className="row controls">
        <Seg value={volt} set={setVolt} opts={[['mv', s('mv')], ['lv', s('lv')]]} />
        <Res value={res} set={setRes} opts={periodOpts(m, 'dwmqy')} />
        <span className="grow" />
        <Seg value={range} set={setRange} opts={[[365, s('r1')], [730, s('r2')]]} />
      </div>
      {!d.f.mv && !d.f.lv && <p className="notice">{s('noFactor')}</p>}

      <section className="panel">
        <div className="panel-head"><h2>{s('total')}</h2><div className="fine">{s('totalSub')} {s(volt)}.</div></div>
        <LineChart plain unit="€/MWh" name={s('total')} {...periodChart(shown, [{ label: s('all'), color: '--power', val: (x) => d.total(x, volt) }, { label: s('dam'), color: '--gas', val: (x) => dam.daily[x].base }], res)} />
        <ToDateTable days={d.days} cols={[{ label: s('all'), val: (x) => d.total(x, volt) }, { label: s('dam'), val: (x) => dam.daily[x].base }]} />
      </section>

      <section className="panel">
        <div className="panel-head"><h2>{s('losses')}</h2><div className="fine">{s('lossesSub')} {s('mv')}: {fmt(d.f.mv * 100)}% · {s('lv')}: {fmt(d.f.lv * 100)}% ({s('factor')})</div></div>
        <LineChart plain unit="€/MWh" name={s('losses')} {...periodChart(shown, [{ label: s('mv'), color: '--power', val: loss('mv') }, { label: s('lv'), color: '--imb', val: loss('lv') }], res)} />
        <ToDateTable days={d.days} cols={[{ label: s('mv'), val: loss('mv') }, { label: s('lv'), val: loss('lv') }]} />
      </section>

      <section className="panel">
        <div className="panel-head"><h2>{s('calc')}</h2><div className="fine">{s('calcSub')}</div></div>
        <div className="row controls">
          <label>{s('month')} <select value={month} onChange={(e) => setYm(e.target.value)}>{d.months.map((x) => <option key={x} value={x}>{monthName(x, t.lang)}</option>)}</select></label>
          <label>{s('volume')} <input type="number" min="0" step="1" value={mwh} onChange={(e) => setMwh(e.target.value)} style={{ width: 120 }} /></label>
        </div>
        <div className="scroll">
          <table>
            <thead><tr><th>{s('part')}</th><th className="num">€/MWh</th><th className="num">{s('share')}</th><th className="num">{s('cost')}</th></tr></thead>
            <tbody>
              {names.map((n, i) => <tr key={n}><td>{n}</td><td className="num">{fmt(avg[i])}</td><td className="num">{sum ? fmt((avg[i] / sum) * 100, 1) : '-'}%</td><td className="num">{fmt(avg[i] * (+mwh || 0), 0)}</td></tr>)}
              <tr className="total"><th>{s('all')} · {s(volt)}</th><th className="num">{fmt(sum)}</th><th className="num">100%</th><th className="num">{fmt(sum * (+mwh || 0), 0)}</th></tr>
            </tbody>
          </table>
        </div>
        <LineChart type="bar" allTicks title={s('water')} sub={`${monthName(month, t.lang)} · ${s(volt)}`} unit="€/MWh" labels={[...names, s('all')]}
          datasets={[{ label: '€/MWh', data: [...steps, [0, sum]], color: '--power', backgroundColor: HEX, borderRadius: 3 }]} />
        <p className="fine">{t('notAdvice')}</p>
      </section>
    </>
  );
}
