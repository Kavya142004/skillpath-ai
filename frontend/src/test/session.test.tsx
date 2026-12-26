import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { AuthProvider, useAuth } from '../lib/auth'

afterEach(() => vi.unstubAllGlobals())

function Status() {
  const { user, login } = useAuth()
  return (
    <button onClick={() => login('a@example.com', 'secret')}>{user?.full_name ?? 'nobody'}</button>
  )
}

test('a late "no session" answer does not sign the user out again', async () => {
  const user = { full_name: 'Asha', theme: 'light' }
  vi.stubGlobal('fetch', (path: string) =>
    Promise.resolve(
      path.endsWith('/auth/login')
        ? new Response(JSON.stringify({ access_token: 'token', user }))
        : new Response('{}', { status: 401 }),
    ),
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Status />
      </AuthProvider>
    </QueryClientProvider>,
  )
  // The page looks for an old session two times with 300 ms between. The user signs in during this time.
  await act(async () => screen.getByRole('button').click())
  expect(await screen.findByText('Asha')).toBeInTheDocument()
  await act(() => new Promise((resolve) => setTimeout(resolve, 400)))
  expect(screen.getByText('Asha')).toBeInTheDocument()
})
