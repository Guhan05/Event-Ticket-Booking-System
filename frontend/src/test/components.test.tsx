import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { EventCard } from '@/components/EventCard'
import { SearchBar } from '@/components/SearchBar'
import { Navbar } from '@/components/Navbar'
import { EmptyState } from '@/components/ui/EmptyState'
import { buildSearchQuery } from '@/lib/filters'
import { EMPTY_FILTERS } from '@/types'
import type { Event, EventFilters } from '@/types'

const { authValue } = vi.hoisted(() => ({
  authValue: {
    user: null as null | { id: string; email: string; full_name: string; role: string },
    logout: vi.fn(),
  },
}))

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => authValue,
}))

const UPCOMING_EVENT: Event = {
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
}

const STARTED_EVENT: Event = {
  ...UPCOMING_EVENT,
  id: 'e2',
  name: 'Past Gig',
  seats_available: 5,
  has_started: true,
}

describe('EventCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the event details and links to the detail page', () => {
    render(
      <MemoryRouter>
        <EventCard event={UPCOMING_EVENT} onBook={() => {}} />
      </MemoryRouter>,
    )

    expect(screen.getByText('Aurora Live')).toBeTruthy()
    expect(screen.getByText('CONCERT01')).toBeTruthy()
    expect(screen.getByText('Wembley Arena')).toBeTruthy()
    expect(screen.getByText('$49.99')).toBeTruthy()
    expect(screen.getByRole('link', { name: /details/i }).getAttribute('href')).toBe('/events/e1')
  })

  it('requests booking when the book button is clicked', () => {
    const onBook = vi.fn()
    render(
      <MemoryRouter>
        <EventCard event={UPCOMING_EVENT} onBook={onBook} />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Book' }))
    expect(onBook).toHaveBeenCalledWith('e1', 40)
  })

  it('disables booking once the event has started', () => {
    render(
      <MemoryRouter>
        <EventCard event={STARTED_EVENT} onBook={() => {}} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('button', { name: /started/i })).toBeDisabled()
  })
})

describe('SearchBar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('applies the draft filters and reveals extra filters', () => {
    const onApply = vi.fn()
    render(<SearchBar value={EMPTY_FILTERS} onApply={onApply} onReset={() => {}} />)

    expect(screen.queryByLabelText(/venue/i)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    expect(screen.getByLabelText(/venue/i)).toBeTruthy()

    fireEvent.change(screen.getByLabelText(/search events/i), {
      target: { value: 'jazz' },
    })
    fireEvent.change(screen.getByLabelText(/sort by/i), { target: { value: 'price_desc' } })
    fireEvent.click(screen.getByRole('button', { name: /^search$/i }))

    expect(onApply).toHaveBeenCalledWith({ ...EMPTY_FILTERS, name: 'jazz', sort: 'price_desc' })
  })

  it('resets every filter', () => {
    const onReset = vi.fn()
    render(
      <SearchBar
        value={{ ...EMPTY_FILTERS, name: 'jazz' }}
        onApply={() => {}}
        onReset={onReset}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /reset filters/i }))
    expect(onReset).toHaveBeenCalled()
  })
})

describe('Navbar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the admin link only for admins', () => {
    authValue.user = { id: '1', email: 'u@e.com', full_name: 'User', role: 'user' }
    const { unmount } = render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('link', { name: /admin/i })).toBeNull()
    unmount()

    authValue.user = { id: '1', email: 'a@e.com', full_name: 'Admin', role: 'admin' }
    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: /admin/i })).toBeTruthy()
  })

  it('logs out', () => {
    authValue.user = { id: '1', email: 'u@e.com', full_name: 'User', role: 'user' }
    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: /log out/i }))
    expect(authValue.logout).toHaveBeenCalled()
  })
})

describe('EmptyState', () => {
  it('renders the title, hint and action', () => {
    render(<EmptyState title="Nothing here" hint="Try later" action={<button>Retry</button>} />)

    expect(screen.getByText('Nothing here')).toBeTruthy()
    expect(screen.getByText('Try later')).toBeTruthy()
    expect(screen.getByRole('button', { name: /retry/i })).toBeTruthy()
  })
})

describe('buildSearchQuery', () => {
  it('only includes the filters that are set', () => {
    const query = buildSearchQuery(
      { ...EMPTY_FILTERS, name: 'rock', category: 'concert', max_price: '50' },
      { limit: 10, offset: 20 },
    )
    const params = new URLSearchParams(query)

    expect(params.get('name')).toBe('rock')
    expect(params.get('category')).toBe('concert')
    expect(params.get('max_price')).toBe('50')
    expect(params.get('venue')).toBeNull()
    expect(params.get('date_from')).toBeNull()
    expect(params.get('limit')).toBe('10')
    expect(params.get('offset')).toBe('20')
  })

  it('converts date inputs to ISO datetimes', () => {
    const params = new URLSearchParams(
      buildSearchQuery(
        { ...EMPTY_FILTERS, date_from: '2027-01-01', date_to: '2027-12-31' } as EventFilters,
        { limit: 20, offset: 0 },
      ),
    )
    expect(params.get('date_from')).toBe('2027-01-01T00:00:00')
    expect(params.get('date_to')).toBe('2027-12-31T23:59:59')
  })

  it('trims whitespace from text filters', () => {
    const params = new URLSearchParams(
      buildSearchQuery({ ...EMPTY_FILTERS, name: '  rock  ' }, { limit: 20, offset: 0 }),
    )
    expect(params.get('name')).toBe('rock')
  })
})