import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { ReadinessRing } from '../components/Readiness'
import { ToastProvider } from '../components/toast'
import { SkillsPage } from '../pages/SkillsPage'

afterEach(() => vi.unstubAllGlobals())

const skill = (id: string, name: string) => ({
  id, name, area: 'Language', needs: [], hours: 10, link: 'https://example.com', project: '',
})

test('ring has a text for screen readers', () => {
  render(<ReadinessRing value={42} />)
  expect(screen.getByRole('img')).toHaveAccessibleName('42% ready')
})

test('skills from a resume are added and saved', async () => {
  const profile = { career: null, hours_per_week: 10, skills: [{ id: 'sql', level: 3 }] }
  const fetchMock = vi.fn(async (url: string, _options?: RequestInit) => {
    const body = url.endsWith('/extract')
      ? { skills: ['sql', 'python'] }
      : url.endsWith('/skills')
        ? [skill('sql', 'SQL'), skill('python', 'Python'), skill('java', 'Java')]
        : profile
    return new Response(JSON.stringify(body))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ToastProvider>
          <SkillsPage />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(await screen.findByRole('button', { name: 'SQL' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.change(screen.getByLabelText('Or paste text'), { target: { value: 'SQL and Python' } })
  fireEvent.click(screen.getByRole('button', { name: 'Find skills' }))
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Python' })).toHaveAttribute('aria-pressed', 'true'),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Save skills' }))
  await waitFor(() => {
    const put = fetchMock.mock.calls.find(([, options]) => options?.method === 'PUT')
    expect(JSON.parse(put?.[1]?.body as string).skills).toEqual([
      { id: 'sql', level: 3 },
      { id: 'python', level: 2 },
    ])
  })
})
