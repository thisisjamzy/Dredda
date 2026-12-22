'use client';

import { useState, type PointerEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { amount, axisLabel, axisTicks, useHiddenAmounts, type AnalyticsChart, unit } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './AnalyticsCards.module.css';

const W = 368;
const H = 160;
const LEFT = 40;
const RIGHT = 360;
const TOP = 10;
const BASE = 132;

type Tip = { x: number; title: string; lines: string[] };
type Scale = { y: (v: number) => number; ticks: number[] };

function scaleFor(max: number): Scale {
  const ticks = axisTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  return { ticks, y: (v) => BASE - (Math.max(0, v) / top) * (BASE - TOP) };
}

/** The grid, the axis and what is pointed at. The figures are also in a table for screen readers. */
function Frame({ scale, label, count, centre, tip, children, table }: { scale: Scale; label: string; count: number; centre: (i: number) => number; tip: (i: number) => Tip | null; children: (active: number | null) => ReactNode; table: ReactNode }) {
  const [hidden] = useHiddenAmounts();
  const [active, setActive] = useState<number | null>(null);
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < count; i += 1) if (Math.abs(centre(i) - x) < Math.abs(centre(best) - x)) best = i;
    setActive(count ? best : null);
  };
  const shown = active === null || hidden ? null : tip(active);
  const width = shown ? Math.max(shown.title.length, ...shown.lines.map((l) => l.length)) * 6 + 20 : 0;
  const left = shown ? Math.min(Math.max(shown.x - width / 2, LEFT - 8), W - width) : 0;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.plot} aria-hidden onPointerMove={point} onPointerDown={point} onPointerLeave={() => setActive(null)}>
        {scale.ticks.map((t) => (
          <g key={t}>
            <line x1={LEFT - 4} x2={W} y1={scale.y(t)} y2={scale.y(t)} className={styles.grid} />
            {!hidden && (
              <text x="0" y={scale.y(t) + 4} className={styles.axis}>
                {axisLabel(t)}
              </text>
            )}
          </g>
        ))}
        {children(active)}
        {shown && (
          <g className={styles.tip}>
            <rect x={left} y="0" width={width} height={22 + shown.lines.length * 16} rx="8" className={styles.tipBox} />
            <text x={left + 10} y="16" className={styles.tipTitle}>
              {shown.title}
            </text>
            {shown.lines.map((l, i) => (
              <text key={l} x={left + 10} y={32 + i * 16} className={styles.tipLine}>
                {l}
              </text>
            ))}
          </g>
        )}
      </svg>
      {!hidden && (
        // A table ignores the hidden size, so its wrapper carries it.
        <div className="visually-hidden">
          <table>
            <caption>{label}</caption>
            {table}
          </table>
        </div>
      )}
    </div>
  );
}

function Legend({ items }: { items: { name: string; mark: string }[] }) {
  return (
    <ul className={styles.legend}>
      {items.map((i) => (
        <li key={i.name}>
          <span className={`${styles.key} ${i.mark}`} />
          {i.name}
        </li>
      ))}
    </ul>
  );
}

/** A bar rounded at its top only, standing on the line or on the bar below it. */
const barPath = (x: number, w: number, y: number, base = BASE, top = true) => {
  const r = top ? Math.min(4, w / 2, Math.max(0, base - y)) : 0;
  return `M${x} ${base} V${y + r} Q${x} ${y} ${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${base} Z`;
};

function Bars({ chart, label }: { chart: Extract<AnalyticsChart, { kind: 'bars' }>; label: string }) {
  const { slots, names, tones } = chart;
  const column = chart.columns ?? names.map((_, k) => k);
  /** What stands under value k in its bar, and whether anything stands on it. */
  const under = (values: number[], k: number) => values.reduce((sum, v, j) => (j < k && column[j] === column[k] ? sum + Math.max(0, v) : sum), 0);
  const isTop = (values: number[], k: number) => !values.some((v, j) => j > k && column[j] === column[k] && v > 0);
  const scale = scaleFor(Math.max(0, ...slots.flatMap((s) => s.values.map((v, k) => under(s.values, k) + v))));
  const step = (RIGHT - LEFT) / slots.length;
  const n = Math.max(...column) + 1;
  const bar = Math.min(24, (step * 0.72 - (n - 1) * 2) / n);
  const centre = (i: number) => LEFT + step * (i + 0.5);
  return (
    <>
      <Frame
        scale={scale}
        label={label}
        count={slots.length}
        centre={centre}
        tip={(i) => ({ x: centre(i), title: slots[i].long, lines: slots[i].values.map((v, k) => `${names[k]} ${amount(v)}`) })}
        table={
          <tbody>
            {slots.map((s) => (
              <tr key={s.long}>
                <th scope="row">{s.long}</th>
                {s.values.map((v, k) => (
                  <td key={k}>
                    {names[k]} {amount(v)} {unit()}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        }
      >
        {(active) =>
          slots.map((s, i) => (
            <g key={s.long}>
              {s.values.map((v, k) => {
                const x = centre(i) - (n * bar + (n - 1) * 2) / 2 + column[k] * (bar + 2);
                const base = under(s.values, k);
                return v > 0 ? (
                  <motion.path
                    key={k}
                    d={barPath(x, bar, scale.y(base + v), scale.y(base), isTop(s.values, k))}
                    className={`${styles[tones[k]]} ${s.current || active === i ? '' : styles.faint}`}
                    initial={{ scaleY: 0, originY: 1 }}
                    animate={{ scaleY: 1, originY: 1 }}
                    transition={spring}
                  />
                ) : null;
              })}
              <text x={centre(i)} y={H - 8} textAnchor="middle" className={s.current ? styles.axisNow : styles.axis}>
                {s.label}
              </text>
            </g>
          ))
        }
      </Frame>
      {names.length > 1 && <Legend items={names.map((name, k) => ({ name, mark: styles[`${tones[k]}Key`] }))} />}
    </>
  );
}

const linePath = (points: [number, number][]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');

function Lines({ chart, label }: { chart: Extract<AnalyticsChart, { kind: 'lines' }>; label: string }) {
  const { days, now, before, labels, names } = chart;
  const scale = scaleFor(Math.max(0, ...now, ...before));
  const x = (i: number) => LEFT + (i / Math.max(1, days - 1)) * (RIGHT - LEFT);
  const at = (list: number[]) => list.map((v, i): [number, number] => [x(i), scale.y(v)]);
  const last = now.length - 1;
  return (
    <>
      <Frame
        scale={scale}
        label={label}
        count={days}
        centre={x}
        tip={(i) => ({ x: x(i), title: `Day ${i + 1}`, lines: [now[i] === undefined ? '' : `${names[0]} ${amount(now[i])}`, before[i] === undefined ? '' : `${names[1]} ${amount(before[i])}`].filter(Boolean) })}
        table={
          <tbody>
            {labels.map((l) => (
              <tr key={l.day}>
                <th scope="row">Day {l.day}</th>
                <td>{now[l.day - 1] === undefined ? 'Not reached yet' : `${names[0]} ${amount(now[l.day - 1])} ${unit()}`}</td>
                <td>{before[l.day - 1] === undefined ? '' : `${names[1]} ${amount(before[l.day - 1])} ${unit()}`}</td>
              </tr>
            ))}
          </tbody>
        }
      >
        {(active) => (
          <>
            {active !== null && <line x1={x(active)} x2={x(active)} y1={TOP} y2={BASE} className={styles.cross} />}
            <path d={linePath(at(before))} className={styles.lineBefore} />
            <motion.path d={linePath(at(now))} className={styles.lineNow} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5 }} />
            {last >= 0 && <circle cx={x(last)} cy={scale.y(now[last])} r="4" className={styles.dot} />}
            {labels.map((l, i) => (
              <text key={l.day} x={x(l.day - 1)} y={H - 8} textAnchor={i === labels.length - 1 ? 'end' : 'middle'} className={styles.axis}>
                {l.label}
              </text>
            ))}
          </>
        )}
      </Frame>
      <Legend
        items={[
          { name: names[0], mark: styles.redKey },
          { name: names[1], mark: styles.dashKey },
        ]}
      />
    </>
  );
}

function Trend({ chart, label }: { chart: Extract<AnalyticsChart, { kind: 'trend' }>; label: string }) {
  const { points, name } = chart;
  const scale = scaleFor(Math.max(0, ...points.map((p) => p.value)));
  const x = (i: number) => LEFT + 6 + (i / Math.max(1, points.length - 1)) * (RIGHT - LEFT - 16);
  const last = points.length - 1;
  return (
    <Frame
      scale={scale}
      label={label}
      count={points.length}
      centre={x}
      tip={(i) => ({ x: x(i), title: points[i].long, lines: [`${name} ${amount(points[i].value)}`] })}
      table={
        <tbody>
          {points.map((p) => (
            <tr key={p.long}>
              <th scope="row">{p.long}</th>
              <td>{amount(p.value)} {unit()}</td>
            </tr>
          ))}
        </tbody>
      }
    >
      {(active) => (
        <>
          <motion.path d={linePath(points.map((p, i) => [x(i), scale.y(p.value)]))} className={styles.lineNow} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5 }} />
          {[last, active].map((i, k) => i !== null && i >= 0 && <circle key={k} cx={x(i)} cy={scale.y(points[i].value)} r="4" className={styles.dot} />)}
          {points.map((p, i) => (
            <text key={p.long} x={x(i)} y={H - 8} textAnchor="middle" className={i === last ? styles.axisNow : styles.axis}>
              {p.label}
            </text>
          ))}
        </>
      )}
    </Frame>
  );
}

/** A flat bar split into lengths, each a share of the whole. */
function Track({ parts, mark }: { parts: { from: number; to: number; className: string }[]; mark?: number }) {
  return (
    <svg className={mark === undefined ? styles.track : styles.trackTall} aria-hidden>
      <rect x="0" width="100%" y={mark === undefined ? 0 : 4} height={mark === undefined ? '100%' : 14} rx="6" className={styles.trackBack} />
      {parts.map((p, i) => p.to > p.from && <motion.rect key={i} x={`${p.from * 100}%`} y={mark === undefined ? 0 : 4} height={mark === undefined ? '100%' : 14} rx="6" className={p.className} initial={{ width: '0%' }} animate={{ width: `${(p.to - p.from) * 100}%` }} transition={spring} />)}
      {mark !== undefined && <line x1={`${mark * 100}%`} x2={`${mark * 100}%`} y1="0" y2="22" className={styles.mark} />}
    </svg>
  );
}

function Shares({ rows }: { rows: { name: string; value: number }[] }) {
  const [hidden] = useHiddenAmounts();
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className={styles.shares}>
      {rows.map((r) => (
        <li key={r.name}>
          <span className={styles.shareRow}>
            <span>{r.name}</span>
            <span>{hidden ? '••••••' : amount(r.value)}</span>
          </span>
          <Track parts={[{ from: 0, to: r.value / top, className: styles.red }]} />
        </li>
      ))}
    </ul>
  );
}

export function Plot({ chart, label }: { chart: AnalyticsChart; label: string }) {
  const [hidden] = useHiddenAmounts();
  const say = (n: number) => (hidden ? '••••••' : amount(n));
  if (chart.kind === 'bars') return <Bars chart={chart} label={label} />;
  if (chart.kind === 'lines') return <Lines chart={chart} label={label} />;
  if (chart.kind === 'trend') return <Trend chart={chart} label={label} />;
  if (chart.kind === 'shares') return <Shares rows={chart.rows} />;
  if (chart.kind === 'split') {
    // Planned grey, not planned pale red, emergencies red (build brief B2).
    const ordinary = Math.max(0, chart.unplanned - chart.emergency);
    const total = chart.planned + chart.unplanned;
    const parts = [
      { value: chart.planned, className: styles.grey },
      { value: ordinary, className: chart.emergency > 0.5 ? styles.pale : styles.red },
      { value: chart.emergency, className: styles.solid },
    ].filter((x) => x.value > 0.5);
    const gap = 0.005;
    let at = 0;
    const track =
      total > 0
        ? parts.map((x, i) => {
            const from = at;
            at += x.value / total;
            return { from: i === 0 ? from : from + gap, to: i === parts.length - 1 ? at : at - gap, className: x.className };
          })
        : [];
    return (
      <div>
        <Track parts={track} />
        <Legend
          items={[
            { name: `Planned ${say(chart.planned)}`, mark: styles.greyKey },
            ...(chart.emergency > 0.5
              ? [
                  { name: `Not planned ${say(ordinary)}`, mark: styles.paleKey },
                  { name: `Emergencies* ${say(chart.emergency)}`, mark: styles.solidKey },
                ]
              : [{ name: `Unplanned ${say(chart.unplanned)}`, mark: styles.redKey }]),
          ]}
        />
      </div>
    );
  }
  const of = (n: number) => (chart.total > 0 ? Math.min(1, n / chart.total) : 0);
  return (
    <div className={styles.progress}>
      <p className={styles.shareRow}>
        <span className={styles.note}>Came in</span>
        <span className={styles.note}>{chart.label}</span>
      </p>
      <Track parts={[{ from: 0, to: of(chart.value), className: styles.grey }]} mark={of(chart.byNow)} />
      <p className={styles.shareRow}>
        <span>{say(chart.value)}</span>
        <span>{say(chart.total)}</span>
      </p>
      <Legend items={[{ name: 'Expected by today', mark: styles.blackKey }]} />
    </div>
  );
}
