// Stand-in for firebase/firestore with generated data, used only by vite.harness.config.js (never deployed).
const pad = (n) => String(n).padStart(2, '0');
const rnd = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
const dim = (ym) => new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
const today = new Date().toISOString().slice(0, 10);
function fake(path) {
  const p = path.split('/');
  if (path === 'settings/app') return { authRequired: false, homeCompany: 'x', gaId: 'G-TEST123' };
  if (path === 'config/app') return { adminFee: 0.2, lossMV: 2.5, lossLV: 7 };
  if (path === 'config/tariffs') return { rows: [{ name: 'Network energy', basis: 'mwh', mv: 10, lv: 20 }, { name: 'Network power', basis: 'kw', mv: 2, lv: 3 }, { name: 'VAT', basis: 'pct', mv: 6, lv: 6 }] };
  if (path === 'companies/x') return { name: 'Harness Co', modules: { market: true, cost: true, signal: true, advisory: true } };
  if (p[0] === 'market' && p[2] === 'months' && p[1] === 'dam') {
    const hours = {};
    for (let d = 1; d <= dim(p[3]); d++) { const day = `${p[3]}-${pad(d)}`; if (day > today) break; for (let h = 0; h < 24; h++) { const hk = Date.UTC(+p[3].slice(0, 4), +p[3].slice(5) - 1, d, h) / 36e5; hours[hk] = Math.round((90 + 30 * Math.sin(h / 3.8) + 25 * Math.sin(hk / 2000) + 20 * rnd(hk)) * 100) / 100; } }
    return { hours, source: 'Harness', licence: 'official' };
  }
  if (p[0] === 'market' && p[1] === 'dam' && p[2] === 'quarters') { const q = {}; for (let d = 1; d <= dim(p[3]); d++) for (let i = 0; i < 96; i++) { const hk = Date.UTC(+p[3].slice(0, 4), +p[3].slice(5) - 1, d, Math.floor(i / 4)) / 36e5; q[hk * 4 + (i % 4)] = 100 + 20 * rnd(hk * 4 + i); } return { q }; }
  if (p[0] === 'market' && p[1] === 'ipto' && p[2] === 'months') {
    const days = {};
    for (let d = 1; d <= dim(p[3]); d++) { const day = `${p[3]}-${pad(d)}`; if (day > today) break; const k = Date.parse(day) / 864e5; days[day] = { imb: 110 + 40 * rnd(k), imbMin: -50, imbMax: 400, u1: 2 + rnd(k + 1), u2: 1 + rnd(k + 2), u3: 4 + 2 * rnd(k + 3) }; }
    return { days };
  }
  if (p[0] === 'market' && p[1] === 'ipto' && p[2] === 'days') { const a = (o) => Array.from({ length: 96 }, (_, i) => Math.round((o + 3 * rnd(i + o)) * 100) / 100); return { imb: a(100), u1: a(2), u2: a(1), u3: a(4) }; }
  if (p[0] === 'market' && p[1] === 'fwd') {
    const days = {};
    for (let d = 1; d <= dim(p[3]); d++) { const day = `${p[3]}-${pad(d)}`; if (day > today || new Date(day).getUTCDay() % 6 === 0) continue; const k = Date.parse(day) / 864e5, w = 8 * Math.sin(k / 40);
      const strip = (b) => ({ m: [0, 1, 2, 3, 4].map((i) => b + w + i), q: [0, 1, 2, 3].map((i) => b + w - i * 2), y: [0, 1, 2, 3, 4].map((i) => (i === 4 ? null : b - 8 + w / 2 - i * 3)) });
      days[day] = { gr: strip(115), ttf: strip(31) }; }
    return { days };
  }
  return undefined;
}
const docsOf = (path) => (path === 'series' ? [{ id: 'ttf', data: () => ({ licence: 'display', name: 'TTF', unit: '€/MWh', points: { '2026-10': 30, '2026-11': 32, '2026-12': 31 }, confidence: 'official' }) }]
  : path === 'signals' ? [{ id: 's1', data: () => ({ commodity: 'power', signal: 'buy', date: today, horizon: 'Y+1', rationaleEn: 'Harness signal', rationaleEl: 'Σήμα δοκιμής' }) }] : []);
export const doc = (_db, ...path) => ({ path: path.join('/') });
export const collection = doc;
export const query = (c) => c;
export const orderBy = () => null, where = () => null, limit = () => null;
export const serverTimestamp = () => new Date(), arrayUnion = (x) => x;
export const Timestamp = { fromDate: (d) => d };
export const getDoc = async (ref) => ({ data: () => fake(ref.path), exists: () => !!fake(ref.path) });
export const getDocs = async (ref) => ({ docs: docsOf(ref.path) });
export const onSnapshot = (ref, cb) => { setTimeout(() => cb({ data: () => fake(ref.path), docs: docsOf(ref.path), size: 0 }), 30); return () => {}; };
export const addDoc = async () => ({ id: 'new' }), setDoc = async () => {}, updateDoc = async () => {}, deleteDoc = async () => {};
export const getFirestore = () => ({});
export const collectionGroup = collection, getCountFromServer = async () => ({ data: () => ({ count: 0 }) }), deleteField = () => null, increment = (x) => x, writeBatch = () => ({ set() {}, delete() {}, update() {}, commit: async () => {} });
