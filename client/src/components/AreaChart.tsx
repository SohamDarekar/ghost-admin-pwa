import { useId, useMemo, useState } from 'react';
import { formatDate, formatNumber } from '../lib/format';

export interface Point {
  date: string;
  value: number;
}

/** Lightweight SVG area chart: 20% fill, tap/drag to inspect, hidden data table for VoiceOver. */
export function AreaChart({ data, label, height = 160 }: { data: Point[]; label: string; height?: number }) {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const W = 340;
  const H = height;
  const PAD = 6;

  const { path, area, xs, ys } = useMemo(() => {
    if (data.length < 2) return { path: '', area: '', xs: [] as number[], ys: [] as number[] };
    const vals = data.map((d) => d.value);
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    const xs = data.map((_, i) => (i / (data.length - 1)) * W);
    const ys = vals.map((v) => PAD + (1 - (v - min) / (max - min)) * (H - PAD * 2));
    const path = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${ys[i].toFixed(1)}`).join('');
    return { path, area: `${path}L${W},${H}L0,${H}Z`, xs, ys };
  }, [data, H]);

  if (data.length < 2) return <p className="muted chart-empty">Not enough data for this range yet.</p>;

  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * W;
    let best = 0;
    xs.forEach((px, i) => {
      if (Math.abs(px - x) < Math.abs(xs[best] - x)) best = i;
    });
    setActive(best);
  };
  const shown = active ?? data.length - 1;

  return (
    <figure className="chart" aria-labelledby={`${id}-cap`}>
      {/* Readout only while inspecting, so the headline number isn't repeated. */}
      <figcaption id={`${id}-cap`} className={`chart-readout${active === null ? ' idle' : ''}`} aria-live="polite">
        {active === null ? (
          <span className="chart-readout-date">Tap the chart to see a day</span>
        ) : (
          <>
            <span className="chart-readout-value">{formatNumber(data[shown].value)}</span>
            <span className="chart-readout-date">{formatDate(data[shown].date)}</span>
          </>
        )}
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="chart-svg"
        role="img"
        aria-label={`${label}: from ${formatNumber(data[0].value)} on ${formatDate(data[0].date)} to ${formatNumber(data[data.length - 1].value)} on ${formatDate(data[data.length - 1].date)}`}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerMove={(e) => (e.buttons || e.pointerType === 'mouse') && pick(e.clientX, e.currentTarget)}
        onPointerLeave={() => setActive(null)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && setTimeout(() => setActive(null), 1500)}
      >
        <path d={area} className="chart-area" />
        <path d={path} className="chart-line" vectorEffect="non-scaling-stroke" />
        {active !== null && (
          <>
            <line x1={xs[active]} x2={xs[active]} y1={0} y2={H} className="chart-cursor" vectorEffect="non-scaling-stroke" />
            <circle cx={xs[active]} cy={ys[active]} r={4} className="chart-dot" />
          </>
        )}
      </svg>
      <div className="chart-axis" aria-hidden>
        <span>{formatDate(data[0].date, { day: 'numeric', month: 'short' })}</span>
        <span>{formatDate(data[data.length - 1].date, { day: 'numeric', month: 'short' })}</span>
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th>Date</th>
            <th>Value</th>
          </tr>
        </thead>
        <tbody>
          {data.filter((_, i) => data.length < 40 || i % Math.ceil(data.length / 30) === 0 || i === data.length - 1).map((d) => (
            <tr key={d.date}>
              <td>{formatDate(d.date)}</td>
              <td>{d.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
