import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BarList } from '../components/charts'
import { ReadinessRing } from '../components/Readiness'
import { useToast } from '../components/toast'
import { Badge, Button, buttonClass, Card, cx, PageHeader, QueryState } from '../components/ui'
import { api } from '../lib/api'
import { formatNumber } from '../lib/format'
import { useProfile, useSkills } from '../lib/skills'

type Salary = { country: string; median_usd: number; people: number }
type CareerDetail = {
  id: string
  name: string
  about: string
  people: number
  readiness: number
  core_skills: { id: string; demand: number; weight: number; known: boolean }[]
  suggestions: { id: string; probability: number; because: string[] }[]
  salaries: Salary[]
  india: Salary | null
}

export function CareerPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()
  const toast = useToast()
  const { nameOf } = useSkills()
  const profile = useProfile()
  const career = useQuery({ queryKey: ['career', id], queryFn: () => api.get<CareerDetail>(`/careers/${id}`) })
  const choose = useMutation({
    mutationFn: async () => {
      await api.put('/profile', { ...profile.data, career: id })
      await api.post('/plan')
    },
    onSuccess: () => {
      client.invalidateQueries()
      navigate('/app/plan')
    },
    onError: toast.error,
  })
  return (
    <QueryState query={career}>
      {(data) => {
        const salaries = [...data.salaries]
        if (data.india && !salaries.some((s) => s.country === 'India')) salaries.push(data.india)
        return (
          <>
            <PageHeader title={data.name} subtitle={data.about}>
              {profile.data?.career === data.id ? (
                <Link to="/app/plan" className={buttonClass()}>
                  Open my plan
                </Link>
              ) : (
                <Button loading={choose.isPending} disabled={!profile.data} onClick={() => choose.mutate()}>
                  Make this my goal
                </Button>
              )}
            </PageHeader>
            <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
              <Card title="Core skills">
                <div className="mb-5 flex items-center gap-5">
                  <ReadinessRing value={data.readiness} size={88} />
                  <p className="text-muted">
                    How many of {formatNumber(data.people)} people in this career use each skill or a
                    similar one. From React, Angular and Vue, for example, you need only one.
                  </p>
                </div>
                <ul className="space-y-3">
                  {data.core_skills.map((skill) => (
                    <li key={skill.id} className="grid grid-cols-[1.25rem_1fr_3rem] items-center gap-3 sm:grid-cols-[1.25rem_11rem_1fr_3rem]">
                      <span
                        className={cx(
                          'flex size-5 items-center justify-center rounded-full border-2',
                          skill.known ? 'border-accent bg-accent text-on-accent' : 'border-line-strong',
                        )}
                      >
                        {skill.known && <Check className="size-3.5" strokeWidth={3} aria-label="You know this" />}
                      </span>
                      <span className={cx('font-medium', !skill.known && 'text-muted')}>{nameOf(skill.id)}</span>
                      <span className="h-2 rounded-full bg-hover max-sm:hidden">
                        <span
                          className="block h-2 rounded-full"
                          style={{ width: `${skill.weight * 100}%`, background: skill.known ? 'var(--accent)' : 'var(--line-strong)' }}
                        />
                      </span>
                      <span className="text-right tabular-nums">{Math.round(skill.weight * 100)}%</span>
                    </li>
                  ))}
                </ul>
              </Card>
              <div className="space-y-5">
                <Card title="Good next skills for you">
                  <ul className="-my-3 divide-y divide-line">
                    {data.suggestions.map((s) => (
                      <li key={s.id} className="py-3">
                        <p className="flex items-center justify-between gap-3">
                          <b>{nameOf(s.id)}</b>
                          <Badge>{Math.round(s.probability * 100)}%</Badge>
                        </p>
                        <p className="text-sm text-muted">
                          {s.because.length
                            ? `Often together with ${s.because.map(nameOf).join(' and ')}`
                            : 'Common in this career'}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-sm text-muted">
                    The number is how many people with this career and your skills also use it.
                  </p>
                </Card>
                <Card title="Median salary per year">
                  <BarList
                    data={salaries.map((s) => ({ label: `${s.country} (${s.people} answers)`, value: s.median_usd }))}
                    format={(v) => `$${Math.round(v / 1000)}k`}
                  />
                  <p className="mt-3 text-sm text-muted">
                    From the survey, all experience levels together. A first job usually pays less.
                  </p>
                </Card>
              </div>
            </div>
          </>
        )
      }}
    </QueryState>
  )
}
