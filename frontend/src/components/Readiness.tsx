/** A ring that fills up. The number in the middle is the share of the core skills. */
export function ReadinessRing({ value, size = 120 }: { value: number; size?: number }) {
  const length = 2 * Math.PI * 42
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={`${value}% ready`}
      className="shrink-0"
    >
      <circle cx="50" cy="50" r="42" fill="none" stroke="var(--hover)" strokeWidth="10" />
      <circle
        cx="50"
        cy="50"
        r="42"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="10"
        strokeLinecap={value > 0 ? 'round' : 'butt'}
        strokeDasharray={`${(value / 100) * length} ${length}`}
        transform="rotate(-90 50 50)"
      />
      <text x="50" y="58" textAnchor="middle" fontSize="24" fontWeight="800" fill="var(--ink)">
        {value}%
      </text>
    </svg>
  )
}
