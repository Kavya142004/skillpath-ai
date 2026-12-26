// Small wrapper around fetch. It adds the access token to every request and gets
// a new one when the old one has expired.

export type User = {
  id: string
  email: string
  full_name: string
  role: string
  is_active: boolean
  theme: 'system' | 'light' | 'dark'
  notifications_enabled: boolean
  created_at: string
  last_login_at: string | null
}

export type Page<T> = { items: T[]; total: number; page: number; page_size: number }
type Session = { access_token: string; user: User }

export class ApiError extends Error {
  status: number
  fields: Record<string, string>

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

// The access token is kept only in memory. Scripts from other sites cannot read it
// and it disappears when the tab is closed.
let accessToken: string | null = null
let refreshing: Promise<User | null> | null = null

export function setSession(session: Session | null) {
  accessToken = session ? session.access_token : null
}

async function requestNewSession(): Promise<User | null> {
  const before = accessToken
  // Another tab may have used the cookie a moment ago, so try one more time.
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch('/api/v1/auth/refresh', { method: 'POST' })
    if (response.ok) {
      const session: Session = await response.json()
      setSession(session)
      return session.user
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 300))
  }
  // Not when the user signed in while we were waiting
  if (accessToken === before) setSession(null)
  return null
}

export function refreshSession(): Promise<User | null> {
  // If many requests fail together, they all wait for the same refresh call.
  if (!refreshing) {
    refreshing = requestNewSession().finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

function send(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {}
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  const isForm = body instanceof FormData
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  return fetch(`/api/v1${path}`, {
    method,
    headers,
    body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
  })
}

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  let response: Response
  try {
    response = await send(method, path, body)
    if (response.status === 401 && accessToken) {
      const user = await refreshSession()
      if (user) response = await send(method, path, body)
      else window.dispatchEvent(new Event('session-expired'))
    }
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    const error = data?.error
    throw new ApiError(response.status, error?.message ?? 'Something went wrong.', error?.fields)
  }
  return response
}

async function json<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await request(method, path, body)
  return response.status === 204 ? (undefined as T) : response.json()
}

export const api = {
  get: <T>(path: string) => json<T>('GET', path),
  post: <T>(path: string, body?: unknown) => json<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown) => json<T>('PATCH', path, body),
  put: <T>(path: string, body?: unknown) => json<T>('PUT', path, body),
  delete: <T>(path: string) => json<T>('DELETE', path),
  blob: async (path: string) => (await request('GET', path)).blob(),
}

/** Turns {page: 2, q: ''} into "?page=2", leaving out empty values. */
export function query(params: Record<string, string | number | boolean | null | undefined>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== '' && value !== null && value !== undefined && value !== false) {
      search.set(key, String(value))
    }
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export async function downloadFile(path: string, filename: string) {
  const url = URL.createObjectURL(await api.blob(path))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
