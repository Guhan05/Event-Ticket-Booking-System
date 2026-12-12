import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Dashboard } from '@/pages/Dashboard'
import type { Event, Paginated } from '@/types'

// A single stable api object: a fresh object per render would make the memoised
// client inside AuthContext change identity every render and re-trigger effects.
const { apiGet, apiPost, apiStub } = vi.hoisted(() => {
  const apiGet = vi.fn()
  const apiPost = vi.fn()
  return {
    apiGet,
    apiPost,
    apiStub: {
      get: apiGet,
      post: apiPost,
      put: vi.fn(),
      del: vi.fn(),
    },
  }
})

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    api: apiStub,
    user: { id: '1', email: 'u@e.com', full_name: 'User', role: 'user' },
    token: 'tok',
    isAuthenticated: true,
    isAdmin: false,
  }),
}))

const renderDashboard = () =>
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>,
  )

const EVENTS: Event[] = [
  {
    id: 'e1',
    event_code: 'CONCERT01',
    name: 'Aurora Live',
    venue: 'Wembley Arena',
    category: 'concert',
    starts_at: '2027-06-01T19:30:00Z',
    ticket_price: '49.99',
    total_seats: 100,
    seats_available: 40,
    is_sold_out: false,
    has_started: false,
  },
  {
    id: 'e2',
    event_code: 'THEATRE01',
    name: 'Hamlet',
    venue: 'National Theatre',
    category: 'theatre',
    starts_at: '2027-07-01T19:30:00Z',
    ticket_price: '25.00',
    total_seats: 50,
    seats_available: 0,
    is_sold_out: true,
    has_started: false,
  },
]

const page = (items: Event[]): Paginated<Event> => ({
  items,
  total: items.length,
  limit: 20,
  offset: 0,
})

describe('Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiGet.mockResolvedValue(page(EVENTS))
  })

  it('renders the events returned by the API', async () => {
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText('Aurora Live')).toBeTruthy()
    })
    expect(screen.getByText('Wembley Arena')).toBeTruthy()
    expect(screen.getByText('$49.99')).toBeTruthy()
    expect(screen.getByText(/40 of 100 seats available/i)).toBeTruthy()

    const [url] = apiGet.mock.calls[0] as [string]
    expect(url.startsWith('/api/events/search?')).toBe(true)
    expect(url).toContain('sort=starts_at_asc')
    expect(url).toContain('limit=20')
    expect(url).toContain('offset=0')
  })

  it('disables booking for sold out events but keeps bookable ones enabled', async () => {
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText('Hamlet')).toBeTruthy()
    })
    expect(screen.getByRole('button', { name: /sold out/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Book' })).toBeEnabled()
  })

  it('shows an empty state when there are no events', async () => {
    apiGet.mockResolvedValue(page([]))
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText(/no events found/i)).toBeTruthy()
    })
  })

  it('shows an error state and retries when the request fails', async () => {
    apiGet.mockRejectedValueOnce(Object.assign(new Error('Service unavailable'), { status: 503 }))
    renderDashboard()

    await waitFor(() => {
      expect(screen.getByText(/could not load events/i)).toBeTruthy()
    })

    apiGet.mockResolvedValue(page(EVENTS))
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))

    await waitFor(() => {
      expect(screen.getByText('Aurora Live')).toBeTruthy()
    })
    expect(apiGet).toHaveBeenCalledTimes(2)
  })

  it('applies search filters to the API query', async () => {
    renderDashboard()
    await waitFor(() => {
      expect(screen.getByText('Aurora Live')).toBeTruthy()
    })

    fireEvent.change(screen.getByLabelText(/search events/i), {
      target: { value: 'aurora' },
    })
    fireEvent.change(screen.getByLabelText(/sort by/i), {
      target: { value: 'price_desc' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^search$/i }))

    await waitFor(() => {
      expect(apiGet).toHaveBeenLastCalledWith(
        expect.stringContaining('name=aurora'),
      )
    })
    const [lastUrl] = apiGet.mock.calls.at(-1) as [string]
    expect(lastUrl).toContain('sort=price_desc')
  })

  it('books tickets and shows the confirmation', async () => {
    apiPost.mockResolvedValue({
      id: 'b1',
      event_id: 'e1',
      user_id: '1',
      tickets: 2,
      ticket_price_at_booking: '49.99',
      total_price: '99.98',
      booking_time: '2026-12-12T10:00:00Z',
      status: 'confirmed',
      cancelled_at: null,
      created_at: '2026-12-12T10:00:00Z',
      updated_at: '2026-12-12T10:00:00Z',
    })

    renderDashboard()
    await waitFor(() => {
      expect(screen.getByText('Aurora Live')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Book' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /increase ticket quantity/i }))
    fireEvent.click(within(dialog).getByRole('button', { name: /confirm booking/i }))

    await waitFor(() => {
      expect(screen.getByText(/booking confirmed/i)).toBeTruthy()
    })
    expect(apiPost).toHaveBeenCalledWith('/api/events/e1/book', { tickets: 2 })
    expect(screen.getByText('$99.98')).toBeTruthy()
  })

  it('surfaces the backend error when booking fails', async () => {
    apiPost.mockRejectedValue(
      Object.assign(new Error('Not enough seats available'), { status: 409 }),
    )
    renderDashboard()
    await waitFor(() => {
      expect(screen.getByText('Aurora Live')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Book' }))
    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/not enough seats/i)
    })
  })

  it('cannot exceed the available seats when choosing a quantity', async () => {
    apiGet.mockResolvedValue(
      page([{ ...EVENTS[0], id: 'e3', seats_available: 2, name: 'Tiny Show' }]),
    )
    renderDashboard()
    await waitFor(() => {
      expect(screen.getByText('Tiny Show')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Book' }))
    const increase = screen.getByRole('button', { name: /increase ticket quantity/i })
    fireEvent.click(increase)
    fireEvent.click(increase)

    expect(screen.getByLabelText(/number of tickets/i)).toHaveValue(2)
    expect(increase).toBeDisabled()
  })
})
