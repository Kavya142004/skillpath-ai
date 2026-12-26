import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Badge, cx, PageHeader, QueryState } from '../components/ui'
import { api } from '../lib/api'
import { useProfile, useSkills, type Career } from '../lib/skills'

export function CareersPage() {
  const profile = useProfile()
  const { nameOf } = useSkills()
  const careers = useQuery({ queryKey: ['careers'], queryFn: () => api.get<Career[]>('/careers') })
  return (
    <>
      <PageHeader
        title="Careers"
        subtitle="Match compares you with 22,352 developers. Ready is the share of the core skills that you know."
      />
      <QueryState query={careers}>
        {(data) => (
          <>
            {data[0].match === null && (
              <p className="mb-5 rounded-2xl bg-accent-soft px-5 py-3 text-accent-ink">
                Add at least three skills to see how well each career fits.
              </p>
            )}
            <ul className="grid gap-4 md:grid-cols-2">
              {data.map((career, i) => (
                <li key={career.id}>
                  <Link
                    to={`/app/careers/${career.id}`}
                    className={cx(
                      'flex h-full flex-col rounded-card border bg-surface p-5 hover:border-accent',
                      career.id === profile.data?.career ? 'border-2 border-accent' : 'border-line',
                    )}
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="text-lg font-bold">{career.name}</span>
                      {career.id === profile.data?.career ? (
                        <Badge tone="accent">Your goal</Badge>
                      ) : (
                        i === 0 && career.match !== null && <Badge tone="success">Best match</Badge>
                      )}
                    </span>
                    <span className="mt-1 text-muted">{career.about}</span>
                    <span className="mt-2 text-sm">{career.top_skills.map(nameOf).join(', ')}</span>
                    <span className="mt-auto grid grid-cols-2 gap-5 pt-5">
                      <Meter label="Match" value={career.match === null ? null : Math.round(career.match * 100)} color="var(--series-1)" />
                      <Meter label="Ready" value={career.readiness} color="var(--accent)" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </QueryState>
    </>
  )
}

function Meter({ label, value, color }: { label: string; value: number | null; color: string }) {
  return (
    <span>
      <span className="flex justify-between text-sm">
        <span className="text-muted">{label}</span>
        <b className="tabular-nums">{value === null ? '-' : `${value}%`}</b>
      </span>
      <span className="mt-1.5 block h-2 rounded-full bg-hover">
        <span className="block h-2 rounded-full" style={{ width: `${value ?? 0}%`, background: color }} />
      </span>
    </span>
  )
}
