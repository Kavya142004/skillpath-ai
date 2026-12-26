import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, Check, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ReadinessRing } from '../components/Readiness'
import { StudyForm } from '../components/StudyForm'
import { useToast } from '../components/toast'
import { Button, buttonClass, Card, cx, EmptyState, Modal, PageHeader, QueryState } from '../components/ui'
import { api, downloadFile } from '../lib/api'
import { useProfile, type Plan, type Step } from '../lib/skills'

export function PlanPage() {
  const client = useQueryClient()
  const toast = useToast()
  const profile = useProfile()
  const [asking, setAsking] = useState(false)
  const plan = useQuery({ queryKey: ['plan'], queryFn: () => api.get<Plan | null>('/plan') })
  const refresh = (data: Plan) => {
    client.setQueryData(['plan'], data)
    for (const key of ['dashboard', 'profile', 'careers', 'career']) client.invalidateQueries({ queryKey: [key] })
  }
  const create = useMutation({
    mutationFn: () => api.post<Plan>('/plan'),
    onSuccess: refresh,
    onError: toast.error,
    onSettled: () => setAsking(false),
  })
  const change = useMutation({
    mutationFn: (v: { id: string; status: Step['status'] }) =>
      api.patch<Plan>(`/plan/steps/${v.id}`, { status: v.status }),
    onSuccess: refresh,
    onError: toast.error,
  })

  return (
    <QueryState query={plan}>
      {(data) =>
        data === null ? (
          <>
            <PageHeader title="Learning plan" />
            <Card>
              {profile.data?.career ? (
                <EmptyState
                  title="No plan yet"
                  action={
                    <Button loading={create.isPending} onClick={() => create.mutate()}>
                      Create my plan
                    </Button>
                  }
                >
                  We compare your skills with your career goal and put the missing ones in order.
                </EmptyState>
              ) : (
                <EmptyState
                  title="Choose a career goal first"
                  action={
                    <Link to="/app/careers" className={buttonClass()}>
                      Compare careers
                    </Link>
                  }
                />
              )}
            </Card>
          </>
        ) : (
          <>
            <PageHeader
              title={data.career_name}
              subtitle={
                data.weeks_left
                  ? `About ${data.weeks_left} weeks left with ${data.hours_per_week} hours per week.`
                  : 'You reached the last stop.'
              }
            >
              {data.weeks_left > 0 && (
                <Button variant="secondary" onClick={() => downloadFile('/plan/calendar.ics', 'learning-plan.ics').catch(toast.error)}>
                  <CalendarPlus className="size-4" /> Add to calendar
                </Button>
              )}
              <Button variant="secondary" onClick={() => setAsking(true)}>
                Make a new plan
              </Button>
            </PageHeader>
            <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
              <ol className="rounded-card border border-line bg-surface p-5 sm:p-7">
                {data.steps.map((step, i) => (
                  <Station
                    key={step.id}
                    step={step}
                    last={i === data.steps.length - 1}
                    busy={change.isPending}
                    onChange={(status) => change.mutate({ id: step.id, status })}
                  />
                ))}
              </ol>
              <div className="space-y-5">
                <Card>
                  <div className="flex items-center gap-5">
                    <ReadinessRing value={data.readiness} size={96} />
                    <p className="text-muted">
                      You started with {data.start_readiness}%. Every finished stop adds a skill to your list.
                    </p>
                  </div>
                </Card>
                <Card title="I studied">
                  <StudyForm key={data.steps.find((s) => s.status !== 'done')?.skill} steps={data.steps} />
                </Card>
              </div>
            </div>
            {asking && (
              <Modal title="Make a new plan" onClose={() => setAsking(false)}>
                <p>
                  The new plan uses your current skills and goal and replaces this one. Your skills and study
                  time stay.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setAsking(false)}>
                    Cancel
                  </Button>
                  <Button loading={create.isPending} onClick={() => create.mutate()}>
                    Replace plan
                  </Button>
                </div>
              </Modal>
            )}
          </>
        )
      }
    </QueryState>
  )
}

/** One stop on the line. The line is colored up to the first stop that is not finished. */
function Station({
  step,
  last,
  busy,
  onChange,
}: {
  step: Step
  last: boolean
  busy: boolean
  onChange: (status: Step['status']) => void
}) {
  const done = step.status === 'done'
  const weeks =
    step.start_week === step.end_week ? `Week ${step.start_week}` : `Weeks ${step.start_week} to ${step.end_week}`
  return (
    <li className="relative flex gap-5 pb-8 last:pb-0">
      {!last && (
        <span
          className={cx('absolute bottom-0 left-3 top-3 w-2 -translate-x-1/2', done ? 'bg-accent' : 'bg-line')}
        />
      )}
      <span
        className={cx(
          'relative z-10 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-4',
          done ? 'border-accent bg-accent text-on-accent' : 'bg-surface',
          step.status === 'doing' ? 'border-accent' : !done && 'border-line-strong',
        )}
      >
        {done && <Check className="size-4" strokeWidth={4} />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className={cx('text-lg font-bold', done && 'text-muted')}>{step.name}</h2>
          <span className="text-sm text-muted">{done ? 'Finished' : weeks}</span>
        </div>
        <p className="text-muted">{step.reason}.</p>
        {!done && (
          <>
            <p className="mt-2">
              <b>Try this:</b> {step.project}.
            </p>
            <p className="mt-1 text-sm text-muted">
              {step.hours_spent > 0 && `${step.hours_spent} of `}about {step.hours} hours
            </p>
          </>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {!done && (
            <a href={step.link} target="_blank" rel="noreferrer" className={buttonClass('secondary', true)}>
              Course <ExternalLink className="size-3.5" />
            </a>
          )}
          {step.status === 'todo' && (
            <Button small variant="secondary" disabled={busy} onClick={() => onChange('doing')}>
              Start
            </Button>
          )}
          {step.status === 'doing' && (
            <Button small disabled={busy} onClick={() => onChange('done')}>
              I learned it
            </Button>
          )}
          {done && (
            <Button small variant="ghost" disabled={busy} onClick={() => onChange('doing')}>
              Open again
            </Button>
          )}
        </div>
      </div>
    </li>
  )
}
