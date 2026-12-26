import { afterEach, expect, test, vi } from 'vitest'
import { api, ApiError, query, setSession } from '../lib/api'

const user = { id: '1' } as never
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  vi.unstubAllGlobals()
  setSession(null)
})

test('query leaves out empty values', () => {
  expect(query({ q: 'a b', page: 2, role: '', x: null, y: undefined })).toBe('?q=a+b&page=2')
  expect(query({})).toBe('')
})

test('sends the access token', async () => {
  const fetchMock = vi.fn().mockResolvedValue(reply(200, { ok: true }))
  vi.stubGlobal('fetch', fetchMock)
  setSession({ access_token: 'abc', user })
  await api.get('/me')
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer abc')
})

test('refreshes an expired token once and repeats the request', async () => {
  let refreshes = 0
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/auth/refresh')) {
      refreshes++
      return reply(200, { access_token: 'new', user })
    }
    const token = (init.headers as Record<string, string>).Authorization
    return token === 'Bearer new' ? reply(200, { ok: true }) : reply(401, {})
  })
  vi.stubGlobal('fetch', fetchMock)
  setSession({ access_token: 'old', user })
  const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')])
  expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }])
  expect(refreshes).toBe(1)
})

test('turns API errors into ApiError with field messages', async () => {
  const body = { error: { message: 'Please check the form.', fields: { email: 'Invalid' } } }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(422, body)))
  const error: ApiError = await api.post('/x', {}).then(
    () => Promise.reject(new Error('should fail')),
    (e) => e,
  )
  expect(error).toBeInstanceOf(ApiError)
  expect(error.status).toBe(422)
  expect(error.fields.email).toBe('Invalid')
})

test('explains a network failure', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('failed')))
  await expect(api.get('/x')).rejects.toThrow('Cannot reach the server')
})
