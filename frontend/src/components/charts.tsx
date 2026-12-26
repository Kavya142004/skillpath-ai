// Simple SVG charts. Colors come from CSS variables, so they follow the theme.
import { useState } from 'react'
import { cx } from './ui'

export type Point = { label: string; value: number }

/** Horizontal bars: best for comparing categories with long names. */
export function BarList({
  data,
  format = (value) => value.toLocaleString('en-IN'),
  color = 'var(--series-1)',
}: {
  data: Point[]
  format?: (value: number) => string
  color?: string
}) {
  const max = Math.max(...data.map((d) => d.value), 1e-9)
  return (
    <ul className="space-y-2.5">
      {data.map((item) => (
        <li key={item.label} title={`${item.label}: ${format(item.value)}`}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate">{item.label}</span>
            <span className="tabular-nums text-muted">{format(item.value)}</span>
          </div>
          <div className="h-2 rounded-r bg-hover">
            <div
              className="h-2 rounded-r"
              style={{ width: `${(Math.max(item.value, 0) / max) * 100}%`, background: color }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

export type Series = { name: string; color: string; values: (number | null)[] }

function niceMax(value: number) {
  if (value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  for (const step of [2, 4, 6, 8, 10]) {
    if (value <= step * power) return step * power
  }
  return 10 * power
}

/** Line chart with a crosshair and tooltip. */
export function LineChart({
  labels,
  series,
  height = 220,
  format = (value) => value.toLocaleString('en-IN'),
  max: fixedMax,
  summary,
}: {
  labels: string[]
  series: Series[]
  height?: number
  format?: (value: number) => string
  max?: number
  summary: string
}) {
  const [active, setActive] = useState<number | null>(null)
  const width = 640
  const left = 44
  const right = 26
  const top = 10
  const bottom = 26
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null))
  const max = fixedMax ?? niceMax(Math.max(...all, 0))
  const x = (i: number) =>
    left + (labels.length === 1 ? 0.5 : i / (labels.length - 1)) * (width - left - right)
  const y = (value: number) => top + (1 - value / max) * (height - top - bottom)
  const every = Math.ceil(labels.length / 6)

  function path(values: (number | null)[]) {
    let line = ''
    let started = false
    values.forEach((value, i) => {
      if (value === null) {
        started = false
        return
      }
      line += `${started ? 'L' : 'M'}${x(i).toFixed(1)},${y(value).toFixed(1)}`
      started = true
    })
    return line
  }

  function onMove(event: React.PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const px = ((event.clientX - box.left) / box.width) * width
    const ratio = (px - left) / (width - left - right)
    const index = Math.round(ratio * (labels.length - 1))
    setActive(Math.min(Math.max(index, 0), labels.length - 1))
  }

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-4 text-sm">
          {series.map((s) => (
            <li key={s.name} className="flex items-center gap-2">
              <span className="h-0.5 w-4 rounded" style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block w-full touch-pan-y"
          role="img"
          aria-label={summary}
          onPointerMove={onMove}
          onPointerLeave={() => setActive(null)}
        >
          {[0, 0.5, 1].map((part) => (
            <g key={part}>
              <line
                x1={left}
                x2={width - right}
                y1={y(max * part)}
                y2={y(max * part)}
                stroke="var(--line)"
              />
              <text
                x={left - 8}
                y={y(max * part) + 4}
                textAnchor="end"
                fontSize="12"
                fill="var(--muted)"
              >
                {format(max * part)}
              </text>
            </g>
          ))}
          {labels.map(
            (text, i) =>
              i % every === 0 && (
                <text
                  key={i}
                  x={x(i)}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="12"
                  fill="var(--muted)"
                >
                  {text}
                </text>
              ),
          )}
          {active !== null && (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={top}
              y2={height - bottom}
              stroke="var(--line-strong)"
            />
          )}
          {series.map((s) => (
            <g key={s.name}>
              <path
                d={path(s.values)}
                fill="none"
                stroke={s.color}
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {s.values.map(
                (value, i) =>
                  value !== null &&
                  (i === active || labels.length === 1) && (
                    <circle
                      key={i}
                      cx={x(i)}
                      cy={y(value)}
                      r="4"
                      fill={s.color}
                      stroke="var(--surface)"
                      strokeWidth="2"
                    />
                  ),
              )}
            </g>
          ))}
        </svg>
        {active !== null && (
          <div
            className={cx(
              'pointer-events-none absolute top-1 rounded-control border border-line-strong bg-surface px-3 py-2 text-sm shadow-md',
              active > labels.length / 2 ? 'left-14' : 'right-3',
            )}
          >
            <p className="font-semibold">{labels[active]}</p>
            {series.map((s) => (
              <p key={s.name} className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ background: s.color }} />
                {s.name}: {s.values[active] === null ? '-' : format(s.values[active] as number)}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** One bar split into parts, with the numbers written below it. */
export function StackedBar({ parts }: { parts: (Point & { color: string })[] }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded">
        {total === 0 && <div className="h-full w-full bg-hover" />}
        {parts.map(
          (part) =>
            part.value > 0 && (
              <div
                key={part.label}
                title={`${part.label}: ${part.value}`}
                style={{ width: `${(part.value / total) * 100}%`, background: part.color }}
              />
            ),
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center gap-2">
            <span className="size-2.5 rounded-sm" style={{ background: part.color }} />
            {part.label}
            <span className="font-semibold tabular-nums">{part.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
