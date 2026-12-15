// Cookie banner and Google Analytics. Nothing is loaded and no cookie is set until the visitor accepts.
// The GA4 measurement ID (G-…) is set in Admin → Settings (settings/app.gaId); without it the banner stays hidden.
import { useEffect, useState } from 'react';
import { useT } from './i18n.js';
import { Link, usePath } from './router.jsx';

const KEY = 'cookies'; // 'yes' | 'no'
const read = () => { try { return localStorage.getItem(KEY); } catch { return 'no'; } };
// "Cookie settings" link in the footers: forget the choice and show the banner again.
export const reopenCookies = () => { try { localStorage.removeItem(KEY); } catch { /* private mode */ } dispatchEvent(new Event('cookies')); };

function loadGa(id) {
  if (window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id, { send_page_view: false, anonymize_ip: true });
  document.head.append(Object.assign(document.createElement('script'), { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}` }));
}

export default function Consent({ gaId }) {
  const t = useT();
  const path = usePath();
  const [choice, setChoice] = useState(read);
  useEffect(() => { const on = () => setChoice(read()); addEventListener('cookies', on); return () => removeEventListener('cookies', on); }, []);
  const on = choice === 'yes' && /^G-[A-Z0-9]+$/.test(gaId || '');
  useEffect(() => { if (on) loadGa(gaId); }, [on, gaId]);
  // Page views carry the path only; client ids in admin paths are left out.
  useEffect(() => { if (on) window.gtag('event', 'page_view', { page_path: path.replace(/^(\/admin\/(clients|preview))\/.+/, '$1'), page_location: location.origin + path.replace(/^(\/admin\/(clients|preview))\/.+/, '$1') }); }, [on, path]);
  const set = (v) => { try { localStorage.setItem(KEY, v); } catch { /* private mode */ } setChoice(v); if (v === 'no' && window.gtag) location.reload(); };
  if (choice || !gaId) return null;
  return (
    <div className="cookie" role="dialog" aria-label={t('cookieTitle')}>
      <p><b>{t('cookieTitle')}</b> {t('cookieText')} <Link to="/privacy">{t('privacy')}</Link>.</p>
      <div className="row"><button type="button" className="ghost" onClick={() => set('no')}>{t('cookieNo')}</button><button type="button" onClick={() => set('yes')}>{t('cookieYes')}</button></div>
    </div>
  );
}
