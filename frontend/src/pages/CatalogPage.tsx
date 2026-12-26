import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useToast } from '../components/toast'
import { Button, Card, FormError, Input, Modal, PageHeader, QueryState } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { useSkills, type Skill } from '../lib/skills'

export function CatalogPage() {
  const skills = useSkills()
  const [editing, setEditing] = useState<Skill | null>(null)
  return (
    <>
      <PageHeader title="Skill catalog" subtitle="Hours, courses and practice projects used in every learning plan." />
      <QueryState query={skills}>
        {(data) => (
          <Card>
            <ul className="-my-3 divide-y divide-line">
              {data.map((skill) => (
                <li key={skill.id} className="flex items-center gap-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{skill.name}</p>
                    <p className="truncate text-sm text-muted">{skill.link}</p>
                  </div>
                  <span className="tabular-nums">{skill.hours} h</span>
                  <Button small variant="ghost" aria-label={`Edit ${skill.name}`} onClick={() => setEditing(skill)}>
                    <Pencil className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </QueryState>
      {editing && <EditSkill skill={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function EditSkill({ skill, onClose }: { skill: Skill; onClose: () => void }) {
  const client = useQueryClient()
  const toast = useToast()
  const [form, setForm] = useState({ hours: String(skill.hours), link: skill.link, project: skill.project })
  const save = useMutation({
    mutationFn: () => api.put(`/skills/${skill.id}`, { ...form, hours: Number(form.hours) }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['skills'] })
      toast.success('Skill saved')
      onClose()
    },
  })
  const fields = save.error instanceof ApiError ? save.error.fields : {}
  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }
  return (
    <Modal title={skill.name} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Hours" type="number" min={1} max={500} required value={form.hours} error={fields.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
        <Input label="Course link" type="url" required value={form.link} error={fields.link} onChange={(e) => setForm({ ...form, link: e.target.value })} />
        <Input label="Practice project" maxLength={200} value={form.project} error={fields.project} onChange={(e) => setForm({ ...form, project: e.target.value })} />
        {Object.keys(fields).length === 0 && <FormError>{save.error?.message}</FormError>}
        <Button type="submit" loading={save.isPending}>
          Save skill
        </Button>
      </form>
    </Modal>
  )
}
