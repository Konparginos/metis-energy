// Bill check: the client drops the supplier's bill (PDF), the figures are read in the browser, corrected by hand
// where needed, and the regulated charges are recalculated from the tariffs Metis keeps in Admin → Formula & template.
// ponytail: the PDF itself is not stored (no Storage bucket needed); only the confirmed figures are saved.
// ponytail: bill layouts differ per supplier, so the reader is best-effort text matching and every field stays editable.
import { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { UploadSimple, Trash, CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { db } from './firebase.js';
import { parseNum } from '../functions/lib/cost.js';
import { checkBill, markOk, readBillText } from './bill.js';
import { useT, loc } from './i18n.js';
import { Seg, fmt, sign, useS } from './market.jsx';

const S = {
  en: { drop: 'Choose your supplier\'s bill', orDrop: 'or drop it here.', hint: 'PDF. It is read inside your browser and is not uploaded.', reading: 'Reading the bill…', unread: 'The PDF has no readable text (a scan?). Type the figures below.',
    read: 'Read from the bill. Check each figure and correct it where needed.', supplier: 'Supplier', number: 'Bill number', mark: 'MARK (AADE)', from: 'Period from', to: 'Period to', volt: 'Voltage', mv: 'Medium', lv: 'Low',
    kwh: 'Consumption (kWh)', kw: 'Billed power (kW)', price: 'Contract energy price (€/MWh), optional', energy: 'Energy charge', totalBilled: 'Total on the bill (€)',
    line: 'Charge', basis: 'Tariff', expected: 'Expected (€)', billed: 'On the bill (€)', diff: 'Difference', total: 'Total', save: 'Save check', saved: 'Saved checks', none: 'No saved checks yet.',
    noTariffs: 'Metis has not entered the regulated tariffs yet, so only the MARK and the total can be checked for now.',
    markGood: 'The MARK has the form of an AADE registration number.', markBad: 'This is not a valid MARK: AADE numbers have 15 digits and start with 400.', markNone: 'No MARK found on the bill. Every invoice sent to myDATA carries one.',
    markNote: 'This checks the form of the number. Confirming it in AADE\'s records needs the company\'s own myDATA access.', qr: 'Open the AADE page from the bill\'s QR code',
    ok: 'matches', off: 'differs', tol: 'Differences under €1 or 0.5% count as a match.', b_mwh: '€/MWh', b_kw: '€/kW per month', b_pct: '% of the lines above', b_fixed: '€ per month', days: 'days' },
  el: { drop: 'Επιλέξτε τον λογαριασμό του προμηθευτή σας', orDrop: 'ή σύρετέ τον εδώ.', hint: 'PDF. Διαβάζεται μέσα στον browser σας και δεν ανεβαίνει πουθενά.', reading: 'Ανάγνωση λογαριασμού…', unread: 'Το PDF δεν έχει αναγνώσιμο κείμενο (σαρωμένο;). Συμπληρώστε τα στοιχεία παρακάτω.',
    read: 'Διαβάστηκαν από τον λογαριασμό. Ελέγξτε κάθε στοιχείο και διορθώστε όπου χρειάζεται.', supplier: 'Προμηθευτής', number: 'Αριθμός λογαριασμού', mark: 'ΜΑΡΚ (ΑΑΔΕ)', from: 'Περίοδος από', to: 'Περίοδος έως', volt: 'Τάση', mv: 'Μέση', lv: 'Χαμηλή',
    kwh: 'Κατανάλωση (kWh)', kw: 'Χρεωστέα ισχύς (kW)', price: 'Τιμή ενέργειας σύμβασης (€/MWh), προαιρετικό', energy: 'Χρέωση ενέργειας', totalBilled: 'Σύνολο λογαριασμού (€)',
    line: 'Χρέωση', basis: 'Τιμολόγιο', expected: 'Αναμενόμενο (€)', billed: 'Στον λογαριασμό (€)', diff: 'Διαφορά', total: 'Σύνολο', save: 'Αποθήκευση ελέγχου', saved: 'Αποθηκευμένοι έλεγχοι', none: 'Δεν υπάρχουν αποθηκευμένοι έλεγχοι.',
    noTariffs: 'Η Metis δεν έχει καταχωρίσει ακόμη τα ρυθμιζόμενα τιμολόγια, οπότε προς το παρόν ελέγχονται μόνο το ΜΑΡΚ και το σύνολο.',
    markGood: 'Το ΜΑΡΚ έχει τη μορφή αριθμού καταχώρησης ΑΑΔΕ.', markBad: 'Δεν είναι έγκυρο ΜΑΡΚ: οι αριθμοί της ΑΑΔΕ έχουν 15 ψηφία και ξεκινούν με 400.', markNone: 'Δεν βρέθηκε ΜΑΡΚ στον λογαριασμό. Κάθε τιμολόγιο που διαβιβάζεται στο myDATA έχει ένα.',
    markNote: 'Ελέγχεται η μορφή του αριθμού. Η επιβεβαίωση στα αρχεία της ΑΑΔΕ απαιτεί πρόσβαση myDATA της ίδιας της εταιρείας.', qr: 'Άνοιγμα της σελίδας ΑΑΔΕ από το QR του λογαριασμού',
    ok: 'συμφωνεί', off: 'διαφέρει', tol: 'Διαφορές κάτω από 1 € ή 0,5% θεωρούνται συμφωνία.', b_mwh: '€/MWh', b_kw: '€/kW ανά μήνα', b_pct: '% των παραπάνω γραμμών', b_fixed: '€ ανά μήνα', days: 'ημέρες' },
};
const EMPTY = { supplier: '', number: '', mark: '', from: '', to: '', volt: 'mv', kwh: '', kw: '', price: '', total: '', billed: {}, qr: '' };

async function pdfText(file) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let text = '';
  for (let i = 1; i <= Math.min(pdf.numPages, 12); i++) {
    const page = await pdf.getPage(i);
    text += `${(await page.getTextContent()).items.map((x) => x.str).join(' ')}\n`;
    for (const a of await page.getAnnotations()) if (a.url) text += ` ${a.url}\n`; // link behind the QR code, when the PDF has one
  }
  return text;
}

export default function Bills({ cid, uid, canEdit }) {
  const t = useT(), s = useS(S);
  const [tariffs, setTariffs] = useState([]);
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState('');
  const [over, setOver] = useState(false);
  const [bills, setBills] = useState([]);
  useEffect(() => onSnapshot(doc(db, 'config', 'tariffs'), (x) => setTariffs(x.data()?.rows || []), () => {}), []);
  useEffect(() => onSnapshot(query(collection(db, 'companies', cid, 'bills'), orderBy('createdAt', 'desc')), (x) => setBills(x.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}), [cid]);

  const onFile = async (file) => {
    if (!file) return;
    setMsg(s('reading')); setF(null);
    try {
      const found = readBillText(await pdfText(file));
      setF({ ...EMPTY, ...found, name: file.name });
      setMsg(Object.keys(found).length ? s('read') : s('unread'));
    } catch { setF({ ...EMPTY, name: file.name }); setMsg(s('unread')); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const num = (v) => { const n = parseNum(v); return typeof n === 'number' && !Number.isNaN(n) ? n : null; };
  const input = useMemo(() => f && { from: f.from, to: f.to, volt: f.volt, kwh: num(f.kwh), kw: num(f.kw), price: num(f.price), total: num(f.total), billed: Object.fromEntries(Object.entries(f.billed).map(([k, v]) => [k, num(v)])) }, [f]);
  const r = useMemo(() => input && checkBill(input, tariffs), [input, tariffs]);
  const save = async () => {
    await addDoc(collection(db, 'companies', cid, 'bills'), { supplier: f.supplier, number: f.number, mark: f.mark, markOk: markOk(f.mark), ...input, expected: r.expected, billedTotal: r.billed, diff: r.diff, createdBy: uid, createdAt: serverTimestamp() });
    setF(null); setMsg('');
  };
  const verdict = (d, base) => (d == null ? null : Math.abs(d) < Math.max(1, Math.abs(base || 0) * 0.005)
    ? <span className="badge ok">{s('ok')}</span> : <span className="badge bad">{s('off')} {sign(d)}</span>);

  return (
    <>
      {canEdit && (
        <section className="panel">
          <label className={`drop${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onFile(e.dataTransfer.files[0]); }}>
            <UploadSimple size={26} className="drop-icon" />
            <span><b>{s('drop')}</b> {s('orDrop')}</span>
            <span className="fine">{s('hint')}</span>
            <input type="file" className="vh" accept="application/pdf,.pdf" onChange={(e) => onFile(e.target.files[0])} />
          </label>
          {msg && <p className="fine" style={{ marginTop: 12 }} role="status">{msg}</p>}
          {f && (
            <div className="enter">
              <div className="grid2">
                <label>{s('supplier')}<input value={f.supplier} onChange={set('supplier')} /></label>
                <label>{s('number')}<input value={f.number} onChange={set('number')} /></label>
                <label>{s('from')}<input type="date" value={f.from} onChange={set('from')} /></label>
                <label>{s('to')}<input type="date" value={f.to} onChange={set('to')} /></label>
                <label>{s('kwh')}<input inputMode="decimal" value={f.kwh} onChange={set('kwh')} /></label>
                <label>{s('kw')}<input inputMode="decimal" value={f.kw} onChange={set('kw')} /></label>
                <label>{s('price')}<input inputMode="decimal" value={f.price} onChange={set('price')} /></label>
                <label>{s('totalBilled')}<input inputMode="decimal" value={f.total} onChange={set('total')} /></label>
                <label>{s('mark')}<input inputMode="numeric" value={f.mark} onChange={set('mark')} /></label>
              </div>
              <div className="row controls"><span className="fine">{s('volt')}</span><Seg value={f.volt} set={(v) => setF({ ...f, volt: v })} opts={[['mv', s('mv')], ['lv', s('lv')]]} /></div>

              <p className={f.mark && markOk(f.mark) ? 'fine' : 'notice'}>
                {f.mark && markOk(f.mark) ? <CheckCircle size={16} weight="fill" color="var(--ok)" /> : <WarningCircle size={16} weight="fill" color="var(--danger)" />}{' '}
                {!f.mark ? s('markNone') : markOk(f.mark) ? s('markGood') : s('markBad')} {s('markNote')}
                {/^https:\/\/[a-z0-9.-]*aade\.gr\//i.test(f.qr) && <> <a href={f.qr} target="_blank" rel="noreferrer">{s('qr')}</a></>}
              </p>

              {!tariffs.length && <p className="notice">{s('noTariffs')}</p>}
              <div className="scroll">
                <table>
                  <thead><tr><th>{s('line')}</th><th>{s('basis')}</th><th className="num">{s('expected')}</th><th className="num">{s('billed')}</th><th>{s('diff')}</th></tr></thead>
                  <tbody>
                    {r.lines.map((l) => (
                      <tr key={l.name}>
                        <td>{l.key === 'energy' ? s('energy') : l.name}</td>
                        <td className="fine">{l.key === 'energy' ? (input.price != null ? `${fmt(input.price)} €/MWh` : '-') : `${l.rate.toLocaleString(loc(), { maximumFractionDigits: 4 })} ${s(`b_${l.basis}`)}`}</td>
                        <td className="num">{fmt(l.expected)}</td>
                        <td className="num"><input inputMode="decimal" aria-label={`${l.name} ${s('billed')}`} style={{ width: 120, textAlign: 'right' }} value={f.billed[l.key] ?? ''} onChange={(e) => setF({ ...f, billed: { ...f.billed, [l.key]: e.target.value } })} /></td>
                        <td>{verdict(l.diff, l.expected)}</td>
                      </tr>
                    ))}
                    <tr className="total"><th colSpan="2">{s('total')}{r.days ? ` · ${r.days} ${s('days')}` : ''}</th><th className="num">{fmt(r.expected)}</th><th className="num">{fmt(input.total)}</th><th>{verdict(r.diff, r.expected)}</th></tr>
                  </tbody>
                </table>
              </div>
              <p className="fine">{s('tol')} {t('notAdvice')}</p>
              <button onClick={save}>{s('save')}</button>
            </div>
          )}
        </section>
      )}

      <h2 style={{ marginTop: 8 }}>{s('saved')}</h2>
      {!bills.length && <div className="empty">{s('none')}</div>}
      {bills.length > 0 && (
        <section className="panel"><div className="scroll">
          <table>
            <thead><tr><th>{s('supplier')}</th><th>{s('from')} → {s('to')}</th><th className="num">kWh</th><th className="num">{s('totalBilled')}</th><th>{s('diff')}</th><th>{s('mark')}</th><th /></tr></thead>
            <tbody>{bills.map((b) => (
              <tr key={b.id}>
                <td><b>{b.supplier || '-'}</b><div className="fine">{b.number}</div></td><td className="num">{b.from} → {b.to}</td><td className="num">{fmt(b.kwh, 0)}</td><td className="num">{fmt(b.total)}</td>
                <td>{verdict(b.diff, b.expected)}</td><td><span className={`badge ${b.markOk ? 'ok' : 'bad'}`}>{b.mark || '-'}</span></td>
                <td>{canEdit && <button className="link danger icon" aria-label={t('delete')} onClick={() => deleteDoc(doc(db, 'companies', cid, 'bills', b.id))}><Trash size={16} /></button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div></section>
      )}
    </>
  );
}
