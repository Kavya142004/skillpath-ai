import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

/** Waits until the user stops typing, so we do not call the API on every key press. */
export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/** Keeps table filters in the URL, so a filtered page can be shared or reloaded. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  function setFilter(name: string, value: string) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (value) next.set(name, value)
        else next.delete(name)
        if (name !== 'page') next.delete('page')
        return next
      },
      { replace: true },
    )
  }
  return { get: (name: string) => params.get(name) ?? '', setFilter }
}
