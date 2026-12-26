import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { DevicesCard } from '../components/DevicesCard'
import { useToast } from '../components/toast'
import { Button, Card, Checkbox, FormError, Input, PageHeader, Select } from '../components/ui'
import { api, ApiError, setSession, type User } from '../lib/api'
import { useAuth, useUser } from '../lib/auth'
import { formatDate, label } from '../lib/format'

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Profile and settings" />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <ProfileCard />
          <DevicesCard />
        </div>
        <div className="space-y-6">
          <PreferencesCard />
          <PasswordCard />
        </div>
      </div>
    </>
  )
}

function useSaveProfile() {
  const { updateUser } = useAuth()
  const toast = useToast()
  return useMutation({
    mutationFn: (changes: Partial<User>) => api.patch<User>('/me', changes),
    onSuccess: (user) => {
      updateUser(user)
      toast.success('Settings saved.')
    },
    onError: toast.error,
  })
}

function ProfileCard() {
  const user = useUser()
  const [name, setName] = useState(user.full_name)
  const save = useSaveProfile()
  const error = save.error as ApiError | null
  function onSubmit(event: FormEvent) {
    event.preventDefault()
    save.mutate({ full_name: name })
  }
  return (
    <Card title="Profile">
      <form onSubmit={onSubmit} className="space-y-4">
        <Input
          label="Full name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={error?.fields.full_name}
        />
        <Button type="submit" loading={save.isPending} disabled={name.trim() === user.full_name}>
          Save name
        </Button>
      </form>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-line pt-5">
        <dt className="text-muted">Email</dt>
        <dd className="break-all">{user.email}</dd>
        <dt className="text-muted">Role</dt>
        <dd>{label(user.role)}</dd>
        <dt className="text-muted">Member since</dt>
        <dd>{formatDate(user.created_at)}</dd>
      </dl>
    </Card>
  )
}

function PreferencesCard() {
  const user = useUser()
  const save = useSaveProfile()
  return (
    <Card title="Preferences">
      <div className="space-y-5">
        <Select
          label="Theme"
          value={user.theme}
          onChange={(event) => save.mutate({ theme: event.target.value as User['theme'] })}
          options={[
            { value: 'system', label: 'Same as device' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
        <Checkbox
          label="In-app notifications"
          hint="Tell me when something I follow changes."
          checked={user.notifications_enabled}
          onChange={(event) => save.mutate({ notifications_enabled: event.target.checked })}
        />
      </div>
    </Card>
  )
}

function PasswordCard() {
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const change = useMutation({
    mutationFn: () =>
      api.post<{ access_token: string; user: User }>('/me/password', {
        current_password: current,
        new_password: next,
      }),
    onSuccess: (session) => {
      setSession(session)
      setCurrent('')
      setNext('')
      toast.success('Password changed. Your other devices were signed out.')
    },
  })
  const error = change.error as ApiError | null
  return (
    <Card title="Password">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          change.mutate()
        }}
      >
        <FormError>{error?.message}</FormError>
        <Input
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
        />
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters."
          value={next}
          onChange={(event) => setNext(event.target.value)}
          error={error?.fields.new_password}
        />
        <Button type="submit" loading={change.isPending} disabled={!current || next.length < 10}>
          Change password
        </Button>
      </form>
    </Card>
  )
}
