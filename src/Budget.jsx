// Budget: a saved profile's monthly consumption over the coming years, priced on today's forward curve.
// The calculation runs on the server (budgetProfile), like the cost formula.
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { call, db } from './firebase.js';
import { aggregate } from '../functions/lib/cost.js';
import { useT } from './i18n.js';
import LineChart from './Chart.jsx';
import { Num } from './motion.jsx';
import { sampleRows } from './CostModule.jsx';
import { Seg, Skeleton, fmt, useS } from './market.jsx';

const S = {
  en: { profile: 'Profile', sample: 'Sample profile', years: 'Years ahead', perYear: 'Budget per year', year: 'Year', mwh: 'MWh', avg: 'Average €/MWh', cost: 'Budget (€)', contracts: 'Priced on', monthly: 'Budget per month',
    total: 'Total budget', open: 'MWh without a forward price (not budgeted)',
    noteE: (d, u, f) => `Forward prices: EEX settlement of ${d}, Greek power base. Added per MWh: €${u} average uplift of the last 12 months and €${f} regulator fee. Losses, regulated charges and taxes are not included.`,
    noteG: (d) => `Forward prices: EEX settlement of ${d}, TTF. Transport, regulated charges and taxes are not included.`,
    shape: 'Each future month uses the average of that calendar month in the profile.' },
  el: { profile: 'Προφίλ', sample: 'Δείγμα', years: 'Έτη μπροστά', perYear: 'Προϋπολογισμός ανά έτος', year: 'Έτος', mwh: 'MWh', avg: 'Μέση τιμή €/MWh', cost: 'Προϋπολογισμός (€)', contracts: 'Τιμολόγηση με', monthly: 'Προϋπολογισμός ανά μήνα',
    total: 'Συνολικός προϋπολογισμός', open: 'MWh χωρίς προθεσμιακή τιμή (εκτός προϋπολογισμού)',
    noteE: (d, u, f) => `Προθεσμιακές τιμές: εκκαθάριση EEX της ${d}, ελληνικό ρεύμα βάσης. Προστίθενται ανά MWh: ${u} € μέσο Uplift 12 μηνών και ${f} € τέλος διαχειριστή. Δεν περιλαμβάνονται απώλειες, ρυθμιζόμενες χρεώσεις και φόροι.`,
    noteG: (d) => `Προθεσμιακές τιμές: εκκαθάριση EEX της ${d}, TTF. Δεν περιλαμβάνονται μεταφορά, ρυθμιζόμενες χρεώσεις και φόροι.`,
    shape: 'Κάθε μελλοντικός μήνας χρησιμοποιεί τον μέσο όρο του ίδιου ημερολογιακού μήνα του προφίλ.' },
};

export default function Budget({ cid }) {
  const t = useT(), s = useS(S), L = S[t.lang] || S.en;
  const [profiles, setProfiles] = useState(null);
  const [pid, setPid] = useState('');
  const [years, setYears] = useState(3);
  const [state, setState] = useState({});
  useEffect(() => onSnapshot(query(collection(db, 'companies', cid, 'profiles'), orderBy('createdAt', 'desc')),
    (x) => setProfiles(x.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setProfiles([])), [cid]);
  const samples = useMemo(() => ['electricity', 'gas'].map((kind) => ({ id: `sample-${kind}`, name: `${s('sample')} · ${t(kind)}`, kind, monthly: aggregate(sampleRows(kind)).monthly })), [t]);
  const list = profiles?.length ? profiles : samples;
  const p = list.find((x) => x.id === pid) || list[0];

  useEffect(() => {
    if (!profiles || !p) return;
    let live = true;
    setState({ busy: true });
    call('budgetProfile')({ cid, kind: p.kind || 'electricity', monthly: p.monthly, years })
      .then((r) => live && setState({ r: r.data }), (e) => live && setState({ err: e.message }));
    return () => { live = false; };
  }, [cid, p?.id, years, profiles]);

  if (!profiles) return <Skeleton />;
  const { r, err, busy } = state;
  const byYear = {};
  for (const x of r?.rows || []) { const y = (byYear[x.ym.slice(0, 4)] ||= { mwh: 0, cost: 0, open: 0, ids: new Set() }); if (x.cost == null) y.open += x.mwh; else { y.mwh += x.mwh; y.cost += x.cost; y.ids.add(x.contract); } }
  const ys = Object.keys(byYear), total = ys.reduce((a, y) => a + byYear[y].cost, 0), open = ys.reduce((a, y) => a + byYear[y].open, 0);
  const gas = p.kind === 'gas';

  return (
    <>
      <div className="row controls">
        <label>{s('profile')} <select value={p.id} onChange={(e) => setPid(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{x.name} ({t(x.kind || 'electricity')})</option>)}</select></label>
        <span className="grow" />
        <span className="fine">{s('years')}</span><Seg value={years} set={setYears} opts={[1, 2, 3, 4, 5].map((k) => [k, k])} />
      </div>
      {busy && <Skeleton />}
      {err && <p className="notice">{err}</p>}
      {r && (
        <div className="enter">
          <div className="kpis stagger">
            <div className="kpi hero"><div className="k">{s('total')} · {ys[0]}–{ys.at(-1)}</div><div className="v"><Num value={total} prefix="€ " /></div></div>
            {ys.slice(0, 3).map((y) => <div key={y} className="kpi"><div className="k">{y}</div><div className="v"><Num value={byYear[y].cost} prefix="€ " /></div><div className="d">{fmt(byYear[y].mwh ? byYear[y].cost / byYear[y].mwh : null)} €/MWh</div></div>)}
          </div>
          <section className="panel">
            <h2>{s('perYear')}</h2>
            <div className="scroll">
              <table>
                <thead><tr><th>{s('year')}</th><th className="num">{s('mwh')}</th><th className="num">{s('avg')}</th><th className="num">{s('cost')}</th><th>{s('contracts')}</th></tr></thead>
                <tbody>
                  {ys.map((y) => <tr key={y}><td><b>{y}</b></td><td className="num">{fmt(byYear[y].mwh, 0)}</td><td className="num">{fmt(byYear[y].mwh ? byYear[y].cost / byYear[y].mwh : null)}</td><td className="num">{fmt(byYear[y].cost, 0)}</td><td className="fine">{[...byYear[y].ids].join(', ')}</td></tr>)}
                  <tr className="total"><th colSpan="3">{s('total')}</th><th className="num">{fmt(total, 0)}</th><th /></tr>
                </tbody>
              </table>
            </div>
            {open > 0.5 && <p className="fine">{s('open')}: {fmt(open, 0)}</p>}
            <LineChart type="bar" title={s('monthly')} unit="€" labels={r.rows.map((x) => x.ym)} datasets={[{ label: '€', data: r.rows.map((x) => x.cost), color: gas ? '--gas' : '--power' }]} />
            <p className="fine">{gas ? L.noteG(r.trade) : L.noteE(r.trade, fmt(r.uplift), fmt(r.fee))} {s('shape')} {t('notAdvice')}</p>
          </section>
        </div>
      )}
    </>
  );
}
