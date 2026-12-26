import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { LineChart } from '../components/charts'
import { ReadinessRing } from '../components/Readiness'
import { StudyForm } from '../components/StudyForm'
import { Badge, buttonClass, Card, EmptyState, PageHeader, QueryState } from '../components/ui'
import { api } from '../lib/api'
import { useUser } from '../lib/auth'
import { formatDate } from '../lib/format'
import type { Plan } from '../lib/skills'

type Dashboard = {
  career: string | null
  career_name: string | null
  readiness: number | null
  known_skills: number
  hours_per_week: number
  streak: number
  weeks: { start: string; hours: number }[]
  plan: Plan | null
}

export function DashboardPage() {
  const user = useUser()
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<Dashboard>('/dashboard') })
  return (
    <>
      <PageHeader title={`Hello, ${user.full_name.split(' ')[0]}`} />
      <QueryState query={dashboard}>
        {(data) => {
          if (data.known_skills === 0)
            return (
              <Start title="Start with your skills" text="Choose what you know already, or upload your resume and we find the skills in it." to="/app/skills" button="Add my skills" />
            )
          if (!data.career || data.readiness === null)
            return (
              <Start title="Choose a career goal" text={`You have ${data.known_skills} skills. See which careers fit and choose one.`} to="/app/careers" button="Compare careers" />
            )
          const next = data.plan?.steps.find((s) => s.status !== 'done')
          return (
            <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
              <div className="space-y-5">
                <Card>
                  <div className="flex flex-wrap items-center gap-6">
                    <ReadinessRing value={data.readiness} />
                    <div className="min-w-52 flex-1">
                      <p className="text-muted">Your goal</p>
                      <p className="text-2xl font-extrabold tracking-tight">{data.career_name}</p>
                      <p className="mt-1 text-muted">
                        {data.plan && data.readiness > data.plan.start_readiness
                          ? `Up from ${data.plan.start_readiness}% when you started this plan.`
                          : 'Share of the core skills that you know.'}
                      </p>
                      <Link to={`/app/careers/${data.career}`} className="mt-2 inline-block font-semibold text-accent-ink hover:underline">
                        See the skills
                      </Link>
                    </div>
                  </div>
                </Card>
                {next ? (
                  <Card title="Next stop" action={<Badge tone="accent">{next.status === 'doing' ? 'In progress' : 'Not started'}</Badge>}>
                    <p className="text-xl font-bold">{next.name}</p>
                    <p className="mt-1 text-muted">{next.reason}.</p>
                    <div className="mt-4 h-2 rounded-full bg-hover">
                      <div className="h-2 rounded-full bg-accent" style={{ width: `${Math.min((next.hours_spent / next.hours) * 100, 100)}%` }} />
                    </div>
                    <p className="mt-2 text-sm text-muted">
                      {next.hours_spent} of about {next.hours} hours
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <a href={next.link} target="_blank" rel="noreferrer" className={buttonClass()}>
                        Open the course
                      </a>
                      <Link to="/app/plan" className={buttonClass('secondary')}>
                        Whole plan
                      </Link>
                    </div>
                  </Card>
                ) : (
                  <Start title={data.plan ? 'Plan finished' : 'No plan yet'} text="Get a plan with the skills you are missing, in a sensible order." to="/app/plan" button="Open learning plan" />
                )}
              </div>
              <div className="space-y-5">
                <Card title="Study time" action={<Badge tone={data.streak ? 'success' : 'neutral'}>{data.streak} days in a row</Badge>}>
                  <LineChart
                    height={200}
                    labels={data.weeks.map((w) => formatDate(w.start).slice(0, 6))}
                    format={(v) => `${v} h`}
                    summary="Hours per week and the goal"
                    series={[
                      { name: 'Hours per week', color: 'var(--series-1)', values: data.weeks.map((w) => w.hours) },
                      { name: 'Your goal', color: 'var(--line-strong)', values: data.weeks.map(() => data.hours_per_week) },
                    ]}
                  />
                </Card>
                {data.plan && (
                  <Card title="I studied">
                    <StudyForm key={next?.skill} steps={data.plan.steps} />
                  </Card>
                )}
              </div>
            </div>
          )
        }}
      </QueryState>
    </>
  )
}

function Start(props: { title: string; text: string; to: string; button: string }) {
  return (
    <Card>
      <EmptyState
        title={props.title}
        action={
          <Link to={props.to} className={buttonClass()}>
            {props.button}
          </Link>
        }
      >
        {props.text}
      </EmptyState>
    </Card>
  )
}
