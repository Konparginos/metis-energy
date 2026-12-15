import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import { DownloadSimple } from '@phosphor-icons/react';
import logoUrl from './brand/metis_horizontal_notagline_full.svg?url';
import { useT } from './i18n.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const FONT = 'Manrope'; // brand typeface, tabular figures come from the font

const RATIO = 1530 / 371; // the logo file's own proportions
const logo = Object.assign(new Image(), { src: logoUrl });
// Draws the Metis logo across the middle of every chart, inside the canvas, so a screenshot carries it too.
const watermark = { id: 'watermark', afterDraw({ ctx, chartArea: a }) {
  if (!logo.complete || !logo.naturalWidth || !a) return;
  const w = Math.min(a.width * 0.45, a.height * 0.6 * RATIO), h = w / RATIO;
  ctx.save(); ctx.globalAlpha = 0.1; ctx.drawImage(logo, a.left + (a.width - w) / 2, a.top + (a.height - h) / 2, w, h); ctx.restore();
} };

// Saves the chart (already watermarked) as a PNG on white, with its title and the Metis logo in the corner.
async function exportPng(canvas, title) {
  const k = canvas.width / canvas.clientWidth, pad = 20 * k, head = title ? 30 * k : 0;
  const out = Object.assign(document.createElement('canvas'), { width: canvas.width + pad * 2, height: canvas.height + pad * 2 + head + 22 * k });
  const c = out.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, out.width, out.height);
  if (title) { c.fillStyle = '#0B3D4C'; c.font = `600 ${15 * k}px ${FONT}`; c.fillText(title, pad, pad + 14 * k); }
  c.drawImage(canvas, pad, pad + head);
  await logo.decode();
  const ratio = RATIO;
  c.globalAlpha = 0.9; c.drawImage(logo, out.width - pad - 16 * k * ratio, out.height - pad - 12 * k, 16 * k * ratio, 16 * k);
  c.globalAlpha = 1; c.fillStyle = '#6F7F82'; c.font = `${10.5 * k}px ${FONT}`;
  c.fillText(`metis-energy.web.app · ${new Date().toISOString().slice(0, 10)}`, pad, out.height - pad);
  const a = Object.assign(document.createElement('a'), { href: out.toDataURL('image/png'), download: `metis-${(title || 'chart').toLowerCase().replace(/[^a-z0-9α-ω]+/gi, '-').slice(0, 60)}.png` });
  a.click();
}

// datasets: [{ label, data, color: '--css-token', band?: true }]; a band dataset fills down to the next one.
// Labels starting with "_" stay out of the legend and tooltip. `plain` drops the panel frame (for charts inside a panel).
// A bar whose value is a [from, to] pair floats (waterfall); its tooltip shows the step, not the pair.
// name: title used for the exported PNG when the chart has no visible title of its own.
// allTicks: show every x label (a forward curve's contracts) instead of thinning them to six.
export default function LineChart({ title, sub, labels, datasets, unit, type = 'line', plain, small, allTicks, name }) {
  const t = useT();
  const ref = useRef();
  useEffect(() => {
    const css = getComputedStyle(document.documentElement);
    const v = (n) => css.getPropertyValue(n).trim();
    const chart = new Chart(ref.current, {
      type,
      plugins: [watermark],
      data: {
        labels,
        datasets: datasets.map(({ color, band, ...d }) => ({
          borderColor: v(color), backgroundColor: type === 'bar' ? `${v(color)}cc` : `${v(color)}2e`, // hex token + alpha
          borderWidth: type === 'bar' ? 0 : band ? 0 : 1.8, borderRadius: 4, fill: band ? '+1' : false, spanGaps: false, tension: 0.25, ...d,
        })),
      },
      options: {
        animation: reduced() ? false : { duration: 700, easing: 'easeOutQuart' },
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false }, elements: { point: { radius: 0, hoverRadius: 4 } },
        scales: {
          x: { ticks: { color: v('--faint'), maxTicksLimit: allTicks ? 99 : 6, autoSkip: !allTicks, maxRotation: 0, font: { family: FONT, size: 11 } }, grid: { display: false }, border: { color: v('--line') } },
          y: { ticks: { color: v('--faint'), font: { family: FONT, size: 11 } }, grid: { color: v('--line') }, border: { display: false }, title: { display: !!unit, text: unit, color: v('--faint'), font: { family: FONT, size: 11 } } },
        },
        plugins: {
          legend: { display: !small, position: 'top', align: 'end', labels: { color: v('--muted'), boxWidth: 10, boxHeight: 2, font: { family: FONT, size: 12 }, filter: (i) => !i.text.startsWith('_') } },
          tooltip: { backgroundColor: '#0B3D4C', titleColor: '#F6EFE3', bodyColor: '#C9D9DC', padding: 10, cornerRadius: 8, titleFont: { family: FONT }, bodyFont: { family: FONT }, filter: (i) => !i.dataset.label.startsWith('_'),
            callbacks: { label: (i) => (Array.isArray(i.raw) ? ` ${i.dataset.label}: ${(i.raw[1] - i.raw[0]).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : undefined) } },
        },
      },
    });
    let live = true;
    document.fonts?.load(`12px ${FONT}`).then(() => live && chart.update('none'));
    logo.decode().then(() => live && chart.draw(), () => {});
    return () => { live = false; chart.destroy(); };
  }, [labels, datasets, unit, type, small, allTicks]);
  return (
    <figure className={`chart${plain ? ' plain' : ''}${small ? ' small' : ''}`}>
      {title && <figcaption>{title}{sub && <span className="fine"> {sub}</span>}</figcaption>}
      <div className="chart-box"><canvas ref={ref} role="img" aria-label={title || name || unit} /></div>
      {!small && <button type="button" className="link icon chart-dl" onClick={() => exportPng(ref.current, title || name)}><DownloadSimple size={14} />{t('exportPng')}</button>}
    </figure>
  );
}
