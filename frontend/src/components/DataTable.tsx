import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { Page } from '../lib/api'
import { useDebounce } from '../lib/hooks'
import { cx, EmptyState, ErrorState, Spinner } from './ui'

export type Column<T> = {
  header: string
  cell: (row: T) => ReactNode
  align?: 'right'
  className?: string
}

type Props<T> = {
  columns: Column<T>[]
  query: {
    data: Page<T> | undefined
    error: unknown
    isFetching: boolean
    refetch: () => unknown
  }
  rowKey: (row: T) => string | number
  onRowClick?: (row: T) => void
  onPage: (page: number) => void
  empty: ReactNode
}

export function DataTable<T>({ columns, query, rowKey, onRowClick, onPage, empty }: Props<T>) {
  const { data, error, isFetching, refetch } = query
  if (!data) return error ? <ErrorState error={error} onRetry={refetch} /> : <Spinner />
  if (data.total === 0) {
    return typeof empty === 'string' ? <EmptyState title={empty} /> : <>{empty}</>
  }

  const pages = Math.max(Math.ceil(data.total / data.page_size), 1)
  const first = (data.page - 1) * data.page_size + 1
  const last = Math.min(data.page * data.page_size, data.total)
  return (
    <div className={cx('transition-opacity', isFetching && 'opacity-60')}>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[15px]">
          <thead>
            <tr className="border-b border-line text-sm text-muted">
              {columns.map((column) => (
                <th
                  key={column.header}
                  scope="col"
                  className={cx(
                    'whitespace-nowrap px-4 py-2.5 font-semibold',
                    column.align === 'right' && 'text-right',
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.items.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick && (() => onRowClick(row))}
                className={cx(
                  'border-b border-line last:border-0',
                  onRowClick && 'cursor-pointer hover:bg-hover',
                )}
              >
                {columns.map((column) => (
                  <td
                    key={column.header}
                    className={cx(
                      'px-4 py-3 align-middle',
                      column.align === 'right' && 'text-right tabular-nums',
                      column.className,
                    )}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer className="flex items-center justify-between gap-4 border-t border-line px-4 py-2.5 text-sm text-muted">
        <span>
          {first} to {last} of {data.total.toLocaleString('en-IN')}
        </span>
        <span className="flex items-center gap-1">
          <PageButton name="Previous page" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>
            <ChevronLeft className="size-5" />
          </PageButton>
          <span className="px-1 tabular-nums">
            Page {data.page} of {pages}
          </span>
          <PageButton name="Next page" disabled={data.page >= pages} onClick={() => onPage(data.page + 1)}>
            <ChevronRight className="size-5" />
          </PageButton>
        </span>
      </footer>
    </div>
  )
}

function PageButton(props: {
  name: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={props.name}
      disabled={props.disabled}
      onClick={props.onClick}
      className="cursor-pointer rounded-control p-1.5 text-ink hover:bg-hover disabled:cursor-default disabled:opacity-35"
    >
      {props.children}
    </button>
  )
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  const [text, setText] = useState(value)
  const debounced = useDebounce(text)
  useEffect(() => {
    if (debounced !== value) onChange(debounced)
    // Only the typed text should trigger a search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])
  return (
    <div className="relative min-w-56 flex-1">
      <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted" aria-hidden />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="h-10 w-full rounded-control border border-line-strong bg-surface pl-9 pr-3 text-[15px] placeholder:text-muted"
      />
    </div>
  )
}
