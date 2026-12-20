/** Thin rings spreading from one point, behind the black panels. */
export function Rings({ className, count, first, step }: { className: string; count: number; first: number; step: number }) {
  const size = 2 * (first + step * (count - 1));
  return (
    <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className={className} fill="none">
      {Array.from({ length: count }, (_, i) => (
        <circle key={i} cx={size / 2} cy={size / 2} r={first + step * i - 0.5} stroke="currentColor" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
