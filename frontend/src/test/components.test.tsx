import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DataTable } from '../components/DataTable'
import { AuthProvider } from '../lib/auth'
import { RegisterPage } from '../pages/AuthPages'

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(new Response('{}', { status: 401 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

function renderPage(page: React.ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AuthProvider>{page}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('register form shows errors and does not call the API', async () => {
  renderPage(<RegisterPage />)
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'wrong' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument()
  expect(screen.getByText('Use at least 10 characters.')).toBeInTheDocument()
  expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
  const urls = fetchMock.mock.calls.map((call) => call[0])
  expect(urls).not.toContain('/api/v1/auth/register')
})

const columns = [{ header: 'Name', cell: (row: { name: string }) => row.name }]
const base = { error: null, isFetching: false, refetch: () => undefined }

test('table shows rows and moves between pages', () => {
  const onPage = vi.fn()
  const data = { items: [{ name: 'Pothole' }], total: 45, page: 2, page_size: 20 }
  render(
    <DataTable
      columns={columns}
      query={{ ...base, data }}
      rowKey={(row) => row.name}
      onPage={onPage}
      empty="Nothing"
    />,
  )
  expect(screen.getByText('Pothole')).toBeInTheDocument()
  expect(screen.getByText('21 to 40 of 45')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(onPage).toHaveBeenCalledWith(3)
})

test('table shows the error state with a retry button', () => {
  const refetch = vi.fn()
  render(
    <DataTable
      columns={columns}
      query={{ ...base, data: undefined, error: new Error('Server is down'), refetch }}
      rowKey={(row) => row.name}
      onPage={() => undefined}
      empty="Nothing"
    />,
  )
  expect(screen.getByRole('alert')).toHaveTextContent('Server is down')
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(refetch).toHaveBeenCalled()
})
