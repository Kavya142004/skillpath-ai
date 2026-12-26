import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, CircleDashed, CircleHelp, FileUp, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useToast } from '../components/toast'
import { Badge, Button, Card, EmptyState, FormError, Input, Modal, PageHeader, QueryState, Textarea } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { formatDate } from '../lib/format'
import { useSkills } from '../lib/skills'

type Job = {
  id: string
  title: string
  created_at: string
  match: number | null
  skills: { id: string; known: boolean; similar: string | null }[]
}
type ComparedLine = { requirement: string; line: string | null; fit: 'good' | 'maybe' | 'none'; missing: string[] }

export function JobsPage() {
  const client = useQueryClient()
  const toast = useToast()
  const { nameOf } = useSkills()
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [compared, setCompared] = useState<Job | null>(null)
  const jobs = useQuery({ queryKey: ['jobs'], queryFn: () => api.get<Job[]>('/jobs') })
  const refresh = () => client.invalidateQueries({ queryKey: ['jobs'] })
  const check = useMutation({
    mutationFn: () => api.post<Job>('/jobs', { title, text }),
    onSuccess: () => {
      setTitle('')
      setText('')
      refresh()
    },
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/jobs/${id}`),
    onSuccess: refresh,
    onError: toast.error,
  })
  const fields = check.error instanceof ApiError ? check.error.fields : {}
  function submit(event: FormEvent) {
    event.preventDefault()
    check.mutate()
  }
  return (
    <>
      <PageHeader title="Job check" subtitle="Paste a job description and see which skills you have and which are missing." />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.3fr]">
        <Card title="New job">
          <form onSubmit={submit} className="space-y-4">
            <Input label="Job title" required minLength={2} maxLength={120} value={title} error={fields.title} onChange={(e) => setTitle(e.target.value)} />
            <Textarea label="Job description" required minLength={50} maxLength={20000} className="min-h-52" value={text} error={fields.text} onChange={(e) => setText(e.target.value)} />
            {Object.keys(fields).length === 0 && <FormError>{check.error?.message}</FormError>}
            <Button type="submit" loading={check.isPending}>
              Check this job
            </Button>
          </form>
        </Card>
        <QueryState query={jobs}>
          {(data) => (
            <div className="space-y-4">
              {data.length === 0 && (
                <Card>
                  <EmptyState title="No jobs checked yet" />
                </Card>
              )}
              {data.map((job) => (
                <Card key={job.id}>
                  <div className="flex items-start gap-4">
                    <div className="flex-1">
                      <h2 className="text-lg font-bold">{job.title}</h2>
                      <p className="text-sm text-muted">{formatDate(job.created_at)}</p>
                    </div>
                    <p className="text-3xl font-extrabold tabular-nums">{job.match}%</p>
                    <button
                      type="button"
                      aria-label={`Delete ${job.title}`}
                      onClick={() => remove.mutate(job.id)}
                      className="cursor-pointer rounded-full p-2 text-muted hover:bg-hover"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <SkillLine title="You have" tone="success" names={job.skills.filter((s) => s.known).map((s) => nameOf(s.id))} />
                  <SkillLine
                    title="Similar"
                    tone="warning"
                    names={job.skills.filter((s) => s.similar).map((s) => `${nameOf(s.id)} (you know ${nameOf(s.similar!)})`)}
                  />
                  <SkillLine title="Missing" tone="neutral" names={job.skills.filter((s) => !s.known && !s.similar).map((s) => nameOf(s.id))} />
                  <Button small variant="secondary" className="mt-5" onClick={() => setCompared(job)}>
                    Compare with my resume
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </QueryState>
      </div>
      {compared && <Compare job={compared} onClose={() => setCompared(null)} />}
    </>
  )
}

const fits = {
  good: { icon: CircleCheck, text: 'Fits', color: 'text-success-ink' },
  maybe: { icon: CircleHelp, text: 'Maybe', color: 'text-warning-ink' },
  none: { icon: CircleDashed, text: 'Not found', color: 'text-muted' },
}

/** Every requirement of the job with the line of the resume that is closest in meaning. */
function Compare({ job, onClose }: { job: Job; onClose: () => void }) {
  const { nameOf } = useSkills()
  const [text, setText] = useState('')
  const compare = useMutation({
    mutationFn: (file: File | null) => {
      const form = new FormData()
      if (file) form.append('file', file)
      else form.append('text', text)
      return api.post<{ lines: ComparedLine[] }>(`/jobs/${job.id}/compare`, form)
    },
  })
  const lines = compare.data?.lines
  return (
    <Modal title={`${job.title} and your resume`} onClose={onClose}>
      {lines ? (
        <>
          <ul className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
            {lines.map(({ requirement, line, fit, missing }) => {
              const { icon: Icon, text: label, color } = fits[fit]
              return (
                <li key={requirement} className="flex gap-3">
                  <Icon aria-label={label} className={`mt-0.5 size-5 shrink-0 ${color}`} />
                  <div className="min-w-0">
                    <p className="font-semibold">{requirement}</p>
                    <p className="text-muted">{line ? `Your resume: ${line}` : 'No line of your resume is similar.'}</p>
                    {missing.length > 0 && <p className="text-sm text-warning-ink">Not in your resume: {missing.map(nameOf).join(', ')}</p>}
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-4 text-sm text-muted">
            The lines are matched by meaning, not by equal words. This can be wrong, so use it as a list of points to improve and not as a result.
          </p>
        </>
      ) : (
        <div className="space-y-4">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong px-4 py-5 font-semibold hover:bg-hover">
            <FileUp className="size-5" /> Choose your resume (PDF)
            <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && compare.mutate(e.target.files[0])} />
          </label>
          <Textarea
            label="Or paste the text"
            className="min-h-32"
            maxLength={50000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            hint="Your resume is read once and not saved."
          />
          <FormError>{compare.error?.message}</FormError>
          <Button loading={compare.isPending} disabled={text.trim().length < 20} onClick={() => compare.mutate(null)}>
            Compare
          </Button>
        </div>
      )}
    </Modal>
  )
}

function SkillLine({ title, names, tone }: { title: string; names: string[]; tone: 'success' | 'warning' | 'neutral' }) {
  if (names.length === 0) return null
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <span className="w-20 text-sm text-muted">{title}</span>
      {names.map((name) => (
        <Badge key={name} tone={tone}>
          {name}
        </Badge>
      ))}
    </div>
  )
}
