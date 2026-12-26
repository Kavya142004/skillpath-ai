import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DataTable, SearchBox } from '../components/DataTable'
import { useToast } from '../components/toast'
import { Badge, Button, Card, PageHeader, Select } from '../components/ui'
import { api, query, type Page, type User } from '../lib/api'
import { useUser } from '../lib/auth'
import { formatDate, formatDateTime, label } from '../lib/format'
import { useFilters } from '../lib/hooks'
import { roles } from '../navigation'

const roleOptions = roles.map((role) => ({ value: role, label: label(role) }))

export function AdminUsersPage() {
  const me = useUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { get, setFilter } = useFilters()
  const params = query({ q: get('q'), role: get('role'), page: get('page') })
  const users = useQuery({
    queryKey: ['admin-users', params],
    queryFn: () => api.get<Page<User>>(`/admin/users${params}`),
    placeholderData: keepPreviousData,
  })
  const update = useMutation({
    mutationFn: ({ id, ...changes }: { id: string; role?: string; is_active?: boolean }) =>
      api.patch(`/admin/users/${id}`, changes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      toast.success('User updated.')
    },
    onError: toast.error,
  })

  return (
    <>
      <PageHeader title="Users" subtitle="Change roles or turn off access." />
      <Card>
        <div className="mb-4 flex flex-wrap gap-3">
          <SearchBox
            value={get('q')}
            onChange={(value) => setFilter('q', value)}
            placeholder="Search name or email"
          />
          <Select
            label="Role"
            hideLabel
            value={get('role')}
            onChange={(event) => setFilter('role', event.target.value)}
            options={[{ value: '', label: 'All roles' }, ...roleOptions]}
          />
        </div>
        <div className="-mx-5 -mb-5 border-t border-line">
          <DataTable
            query={users}
            rowKey={(user) => user.id}
            onPage={(page) => setFilter('page', String(page))}
            empty="No users match these filters"
            columns={[
              {
                header: 'User',
                cell: (user) => (
                  <>
                    <p className="font-semibold">{user.full_name}</p>
                    <p className="text-sm text-muted">{user.email}</p>
                  </>
                ),
              },
              {
                header: 'Role',
                cell: (user) => (
                  <Select
                    label={`Role of ${user.full_name}`}
                    hideLabel
                    disabled={user.id === me.id}
                    value={user.role}
                    onChange={(event) => update.mutate({ id: user.id, role: event.target.value })}
                    options={roleOptions}
                  />
                ),
              },
              {
                header: 'Status',
                cell: (user) => (
                  <Badge tone={user.is_active ? 'success' : 'neutral'}>
                    {user.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                ),
              },
              { header: 'Joined', cell: (user) => formatDate(user.created_at) },
              { header: 'Last sign-in', cell: (user) => formatDateTime(user.last_login_at) },
              {
                header: 'Access',
                cell: (user) => (
                  <Button
                    small
                    variant="secondary"
                    disabled={user.id === me.id}
                    onClick={() => update.mutate({ id: user.id, is_active: !user.is_active })}
                  >
                    {user.is_active ? 'Deactivate' : 'Activate'}
                  </Button>
                ),
              },
            ]}
          />
        </div>
      </Card>
    </>
  )
}

type AuditEntry = {
  id: number
  action: string
  target: string
  detail: Record<string, unknown>
  created_at: string
  actor: { full_name: string } | null
}

export function AuditPage() {
  const { get, setFilter } = useFilters()
  const params = query({ q: get('q'), page: get('page') })
  const entries = useQuery({
    queryKey: ['audit', params],
    queryFn: () => api.get<Page<AuditEntry>>(`/admin/audit${params}`),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <PageHeader title="Audit log" subtitle="Important changes and who made them." />
      <Card>
        <SearchBox
          value={get('q')}
          onChange={(value) => setFilter('q', value)}
          placeholder="Search action or target"
        />
        <div className="-mx-5 -mb-5 mt-4 border-t border-line">
          <DataTable
            query={entries}
            rowKey={(entry) => entry.id}
            onPage={(page) => setFilter('page', String(page))}
            empty="No entries match"
            columns={[
              { header: 'Time', cell: (e) => formatDateTime(e.created_at) },
              { header: 'User', cell: (e) => e.actor?.full_name ?? 'System' },
              { header: 'Action', cell: (e) => <code className="text-sm">{e.action}</code> },
              { header: 'Target', cell: (e) => e.target, className: 'break-all' },
              {
                header: 'Details',
                className: 'text-sm text-muted',
                cell: (e) =>
                  Object.entries(e.detail)
                    .map(([key, value]) => `${label(key)}: ${value}`)
                    .join(', ') || '-',
              },
            ]}
          />
        </div>
      </Card>
    </>
  )
}
