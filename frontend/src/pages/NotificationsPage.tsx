import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, cx, EmptyState, PageHeader, QueryState } from '../components/ui'
import { api, type Page } from '../lib/api'
import { timeAgo } from '../lib/format'

type Notification = {
  id: string
  title: string
  body: string
  link: string | null
  read_at: string | null
  created_at: string
}

export function NotificationsPage() {
  const [size, setSize] = useState(20)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const list = useQuery({
    queryKey: ['notifications', size],
    queryFn: () =>
      api.get<Page<Notification> & { unread: number }>(`/notifications?page_size=${size}`),
  })
  const markRead = useMutation({
    mutationFn: (id?: string) =>
      api.post(`/notifications/read${id ? `?notification_id=${id}` : ''}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  function open(item: Notification) {
    if (!item.read_at) markRead.mutate(item.id)
    if (item.link) navigate(item.link)
  }

  return (
    <>
      <PageHeader title="Notifications">
        <Button
          variant="secondary"
          disabled={!list.data?.unread}
          loading={markRead.isPending}
          onClick={() => markRead.mutate(undefined)}
        >
          Mark all as read
        </Button>
      </PageHeader>
      <Card>
        <QueryState query={list}>
          {(data) =>
            data.total === 0 ? (
              <EmptyState title="Nothing yet">Updates will appear here.</EmptyState>
            ) : (
              <>
                <ul className="-m-5 divide-y divide-line">
                  {data.items.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => open(item)}
                        className="flex w-full cursor-pointer gap-3 px-5 py-4 text-left hover:bg-hover"
                      >
                        <span
                          aria-label={item.read_at ? 'Read' : 'Unread'}
                          className={cx(
                            'mt-2 size-2 shrink-0 rounded-full',
                            item.read_at ? 'bg-transparent' : 'bg-accent',
                          )}
                        />
                        <span className="min-w-0 flex-1">
                          <span className={cx('block', !item.read_at && 'font-bold')}>
                            {item.title}
                          </span>
                          <span className="block text-muted">{item.body}</span>
                        </span>
                        <span className="shrink-0 text-sm text-muted">
                          {timeAgo(item.created_at)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {data.total > data.items.length && size < 100 && (
                  <div className="mt-8 text-center">
                    <Button variant="secondary" onClick={() => setSize(100)}>
                      Show older
                    </Button>
                  </div>
                )}
              </>
            )
          }
        </QueryState>
      </Card>
    </>
  )
}
