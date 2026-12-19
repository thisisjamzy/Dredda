type Props = {
  values: number[];
  /** CSS colours, one per value, from the chart tokens. */
  colors: string[];
  label: string;
  className?: string;
};

/** A plain pie, starting at twelve o'clock, going clockwise. */
export function PieChart({ values, colors, label, className }: Props) {
  const total = values.reduce((s, v) => s + v, 0);
  let angle = -Math.PI / 2;
  const point = (a: number) => `${50 + 50 * Math.cos(a)} ${50 + 50 * Math.sin(a)}`;
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={label} className={className}>
      {total <= 0 ? (
        <circle cx="50" cy="50" r="50" fill="var(--color-tonal)" />
      ) : values.length === 1 || values.filter((v) => v > 0).length === 1 ? (
        <circle cx="50" cy="50" r="50" fill={colors[values.findIndex((v) => v > 0)]} />
      ) : (
        values.map((v, i) => {
          const start = angle;
          angle += (v / total) * Math.PI * 2;
          const large = angle - start > Math.PI ? 1 : 0;
          return <path key={i} d={`M50 50 L${point(start)} A50 50 0 ${large} 1 ${point(angle)} Z`} fill={colors[i % colors.length]} stroke="var(--color-bg-page)" strokeWidth="0.6" />;
        })
      )}
    </svg>
  );
}
