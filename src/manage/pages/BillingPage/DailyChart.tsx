/**
 * Actual vs estimate per day (#1068): paired bars on one dollar axis, time
 * left to right. Hover a day for both numbers; the table view next to it
 * (BillingPage) carries the same values. Colors validated with the dataviz
 * checks (light surface): actual #7a3d8f, estimate #d27fae.
 */

import { useEffect, useRef, useState } from 'react';
import { money } from '../ModelUsagePage/usageFormat';
import { B } from './billingCopy';
import s from './BillingPage.module.css';

export const ACTUAL_COLOR = '#7a3d8f';
export const ESTIMATE_COLOR = '#d27fae';

const H = 170;
const PAD = { top: 10, right: 8, bottom: 22, left: 48 };

export interface DayPoint { day: string; actual: number | null; estimate: number }

const dayLabel = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}`;

/** A bar with a rounded data end, anchored to the baseline. */
function bar(x: number, y: number, w: number, h: number) {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** 1-2-5 steps for the dollar axis. */
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

export function DailyChart({ days, showActual }: { days: DayPoint[]; showActual: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const max = niceMax(Math.max(0, ...days.map(d => Math.max(d.actual || 0, d.estimate))));
  const plotW = width - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(1, days.length);
  const series = showActual ? 2 : 1;
  const barW = Math.max(2, Math.min(14, (slot - 6) / series - 2));
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const labelEvery = Math.ceil(days.length / Math.max(1, Math.floor(plotW / 44)));
  const h = hover != null ? days[hover] : null;

  return (
    <div className={s.chart} ref={ref} dir="ltr">
      <div className={s.legend} dir="rtl">
        {showActual && <span className={s.legendItem}><i style={{ background: ACTUAL_COLOR }} />{B.actual}</span>}
        <span className={s.legendItem}><i style={{ background: ESTIMATE_COLOR }} />{B.estimate}</span>
      </div>
      <svg width={width} height={H} role="img" aria-label={B.byDay} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className={s.grid} />
            <text x={PAD.left - 6} y={y(t) + 3} className={s.axis} textAnchor="end">{money(t)}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const x0 = PAD.left + i * slot + (slot - (barW * series + 2 * (series - 1))) / 2;
          return (
            <g key={d.day}>
              {hover === i && <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={plotH} className={s.hoverBand} />}
              {showActual && <path d={bar(x0, y(d.actual || 0), barW, (d.actual || 0) / max * plotH)} fill={ACTUAL_COLOR} />}
              <path d={bar(x0 + (showActual ? barW + 2 : 0), y(d.estimate), barW, d.estimate / max * plotH)} fill={ESTIMATE_COLOR} />
              {i % labelEvery === 0 && <text x={PAD.left + i * slot + slot / 2} y={H - 6} className={s.axis} textAnchor="middle">{dayLabel(d.day)}</text>}
              {/* The hit target: the whole day, taller than any bar. */}
              <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {h && hover != null && (
        <div className={s.tip} dir="rtl" style={{ left: Math.min(width - 150, Math.max(0, PAD.left + hover * slot + slot / 2 - 70)) }}>
          <b>{dayLabel(h.day)}</b>
          {showActual && <span><i style={{ background: ACTUAL_COLOR }} />{B.actual}: {money(h.actual)}</span>}
          <span><i style={{ background: ESTIMATE_COLOR }} />{B.estimate}: {money(h.estimate)}</span>
        </div>
      )}
    </div>
  );
}
