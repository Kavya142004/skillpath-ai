import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileUp, X } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../components/toast'
import { Button, Card, cx, FormError, Input, PageHeader, QueryState, Textarea } from '../components/ui'
import { api } from '../lib/api'
import { levels, useProfile, useSkills, type Profile, type Skill } from '../lib/skills'

export function SkillsPage() {
  const profile = useProfile()
  const skills = useSkills()
  return (
    <QueryState query={skills}>
      {(all) => (
        <QueryState query={profile}>{(data) => <SkillsForm profile={data} skills={all} />}</QueryState>
      )}
    </QueryState>
  )
}

function SkillsForm({ profile, skills }: { profile: Profile; skills: Skill[] }) {
  const client = useQueryClient()
  const toast = useToast()
  const [chosen, setChosen] = useState<Record<string, number>>(
    Object.fromEntries(profile.skills.map((s) => [s.id, s.level])),
  )
  const [hours, setHours] = useState(String(profile.hours_per_week))
  const [search, setSearch] = useState('')
  const save = useMutation({
    mutationFn: () =>
      api.put<Profile>('/profile', {
        career: profile.career,
        hours_per_week: Number(hours),
        skills: Object.entries(chosen).map(([id, level]) => ({ id, level })),
      }),
    onSuccess: () => {
      client.invalidateQueries()
      toast.success('Skills saved')
    },
  })

  function toggle(id: string) {
    const next = { ...chosen }
    if (id in next) delete next[id]
    else next[id] = 2
    setChosen(next)
  }
  function addFound(ids: string[]) {
    const added = ids.filter((id) => !(id in chosen))
    setChosen({ ...chosen, ...Object.fromEntries(added.map((id) => [id, 2])) })
    toast.success(
      ids.length === 0 ? 'No known skill found' : `${ids.length} skills found, ${added.length} are new. Check them and save.`,
    )
  }

  const mine = skills.filter((s) => s.id in chosen)
  const areas = [...new Set(skills.map((s) => s.area))]
  const matches = (s: Skill) => s.name.toLowerCase().includes(search.toLowerCase())
  return (
    <>
      <PageHeader title="My skills" subtitle="Everything else in SkillPath is calculated from this list.">
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          Save skills
        </Button>
      </PageHeader>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Card title="Choose what you know">
          <Input label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
          {areas.map((area) => {
            const visible = skills.filter((s) => s.area === area && matches(s))
            if (visible.length === 0) return null
            return (
              <div key={area} className="mt-6">
                <h3 className="mb-2.5 text-sm font-bold text-muted">{area}</h3>
                <div className="flex flex-wrap gap-2">
                  {visible.map((skill) => (
                    <button
                      key={skill.id}
                      type="button"
                      aria-pressed={skill.id in chosen}
                      onClick={() => toggle(skill.id)}
                      className={cx(
                        'cursor-pointer rounded-full border px-3.5 py-1.5 font-medium',
                        skill.id in chosen
                          ? 'border-accent bg-accent text-on-accent'
                          : 'border-line-strong hover:bg-hover',
                      )}
                    >
                      {skill.name}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </Card>
        <div className="space-y-5">
          <ResumeImport onFound={addFound} />
          <Card title={`My list (${mine.length})`}>
            {mine.length === 0 && <p className="text-muted">Nothing chosen yet.</p>}
            <ul className="-my-2 divide-y divide-line">
              {mine.map((skill) => (
                <li key={skill.id} className="flex items-center gap-2 py-2">
                  <span className="flex-1 font-medium">{skill.name}</span>
                  <select
                    aria-label={`Level of ${skill.name}`}
                    value={chosen[skill.id]}
                    onChange={(e) => setChosen({ ...chosen, [skill.id]: Number(e.target.value) })}
                    className="rounded-full border border-line bg-surface px-3 py-1 text-sm"
                  >
                    {levels.map((name, i) => (
                      <option key={name} value={i + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove ${skill.name}`}
                    onClick={() => toggle(skill.id)}
                    className="cursor-pointer rounded-full p-1.5 hover:bg-hover"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Time to learn">
            <Input
              label="Hours per week"
              type="number"
              min={1}
              max={60}
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              hint="Used to calculate the weeks in your plan."
            />
          </Card>
          <FormError>{save.error?.message}</FormError>
        </div>
      </div>
    </>
  )
}

function ResumeImport({ onFound }: { onFound: (skills: string[]) => void }) {
  const [text, setText] = useState('')
  const extract = useMutation({
    mutationFn: (file: File | null) => {
      const form = new FormData()
      if (file) form.append('file', file)
      else form.append('text', text)
      return api.post<{ skills: string[] }>('/profile/extract', form)
    },
    onSuccess: (result) => {
      onFound(result.skills)
      setText('')
    },
  })
  return (
    <Card title="Read them from your resume">
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong px-4 py-5 font-semibold hover:bg-hover">
        <FileUp className="size-5" /> Choose a PDF
        <input
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) extract.mutate(file)
            e.target.value = ''
          }}
        />
      </label>
      <div className="mt-4 space-y-3">
        <Textarea
          label="Or paste text"
          className="min-h-20"
          maxLength={50000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          hint="Your resume is read once and not saved."
        />
        <FormError>{extract.error?.message}</FormError>
        <Button
          small
          variant="secondary"
          disabled={text.trim() === ''}
          loading={extract.isPending}
          onClick={() => extract.mutate(null)}
        >
          Find skills
        </Button>
      </div>
    </Card>
  )
}
