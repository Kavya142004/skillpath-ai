import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import type { Step } from '../lib/skills'
import { useToast } from './toast'
import { Button, FormError, Input, Select } from './ui'

const today = () => new Date().toLocaleDateString('en-CA') // gives YYYY-MM-DD in local time

export function StudyForm({ steps }: { steps: Step[] }) {
  const client = useQueryClient()
  const toast = useToast()
  const open = steps.filter((s) => s.status !== 'done')
  const current = open.find((s) => s.status === 'doing') ?? open[0]
  const [skill, setSkill] = useState(current?.skill ?? '')
  const [day, setDay] = useState(today)
  const [minutes, setMinutes] = useState('60')
  const save = useMutation({
    mutationFn: () => api.post('/study-logs', { skill_id: skill, day, minutes: Number(minutes) }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['dashboard'] })
      client.invalidateQueries({ queryKey: ['plan'] })
      toast.success('Study time saved')
    },
  })
  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }
  if (open.length === 0) return <p className="text-muted">Every step of your plan is done.</p>
  return (
    <form onSubmit={submit} className="space-y-4">
      <Select
        label="Skill"
        value={skill}
        onChange={(e) => setSkill(e.target.value)}
        options={open.map((s) => ({ value: s.skill, label: s.name }))}
      />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Day" type="date" required max={today()} value={day} onChange={(e) => setDay(e.target.value)} />
        <Input
          label="Minutes"
          type="number"
          required
          min={5}
          max={720}
          step={5}
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
      </div>
      <FormError>{save.error?.message}</FormError>
      <Button type="submit" loading={save.isPending}>
        Save study time
      </Button>
    </form>
  )
}
