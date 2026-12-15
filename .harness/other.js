import { budget, forwardFor } from '../functions/lib/cost.js';
export const initializeApp = () => ({});
export const getAuth = () => ({ currentUser: null });
export const onAuthStateChanged = (_a, cb) => { setTimeout(() => cb(null), 10); return () => {}; };
export const signInWithEmailAndPassword = async () => {}, sendPasswordResetEmail = async () => {}, signOut = async () => {};
export const getFunctions = () => ({});
const curve = { m: [118, 121, 117, 112, 104], q: [115, 99, 109, 117], y: [108, 100, 94, 91, null] };
export const httpsCallable = (_f, name) => async (data) => {
  if (name === 'budgetProfile') { const months = Array.from({ length: data.years * 12 }, (_, i) => new Date(Date.UTC(2027, i, 1)).toISOString().slice(0, 7)); return { data: { trade: '2026-12-14', uplift: 8.1, fee: 0.2, rows: budget(data.monthly, months, (ym) => forwardFor(curve, '2026-12-14', ym), 8.3) } }; }
  const mwh = 3900;
  return { data: data.profile.kind === 'gas' ? { mwh, cost: mwh * 31, perMWh: 31, byMonth: { '2025-01': 9000 }, series: 'TTF', confidence: 'official' }
    : { mwh, cost: mwh * 120, perMWh: 120, dam: mwh * 110, u: [mwh * 3, mwh * 2, mwh * 4.8], fee: data.fee ?? 0.2, estMWh: 12, byMonth: { '2025-01': 40000, '2025-02': 38000 }, perMWhParts: { dam: 110, u1: 3, u2: 2, u3: 4.8, fee: data.fee ?? 0.2 }, strict: { mwh: 3000, cost: 3000 * 119, dam: 3000 * 109, u: [9000, 6000, 14400], fee: 600, perMWh: 119 } } };
};
