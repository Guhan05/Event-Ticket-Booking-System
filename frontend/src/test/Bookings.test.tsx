import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Bookings } from '@/pages/Bookings'
import type { Booking } from '@/types'

const { apiStub } = vi.hoisted(() => ({
  apiStub: { get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() },
}))

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    api: apiStub,
    user: { id: '1', email: 'u@e.com', full_name: 'User', role: 'user' },
    token: 'tok',
    isAuthenticated: true,
    isAdmin: false,
  }),
}))

const renderBookings = () =>
  render(
    <MemoryRouter>
      <Bookings />
    </MemoryRouter>,
  )

const UPCOMING_BOOKING: Booking = {
  id: 'b1',
  event_id: 'e1',
  user_id: '1',
  tickets: 2,
  ticket_price_at_booking: '49.99',
  total_price: '99.98',
  booking_time: '2026-12-01T10:00:00Z',
  status: 'confirmed',
  cancelled_at: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  event: {
    id: 'e1',
    event_code: 'CONCERT01',
    name: 'Aurora Live',
    venue: 'Wembley Arena',
    category: 'concert',
    starts_at: '2027-06-01T19:30:00Z',
    ticket_price: '49.99',
    total_seats: 100,
    seats_available: 38,
    is_sold_out: false,
    has_started: false,
  },
  can_cancel: true,
}

const STARTED_BOOKING: Booking = {
  ...UPCOMING_BOOKING,
  id: 'b2',
  tickets: 1,
  total_price: '20.00',
  status: 'confirmed',
  can_cancel: false,
  event: {
    ...UPCOMING_BOOKING.event!,
    id: 'e2',
    name: 'Old Gala',
    starts_at: '2020-01-01T19:30:00Z',
    has_started: true,
  },
}

describe('Bookings page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiStub.get.mockResolvedValue({ items: [UPCOMING_BOOKING], total: 1, limit: 20, offset: 0 })
    apiStub.post.mockResolvedValue({
      ...UPCOMING_BOOKING,
      status: 'cancelled',
      cancelled_at: '2026-12-12T10:00:00Z',
      can_cancel: false,
    })
  })

  it('renders the booking with its event details', async () => {
    renderBookings()

    await waitFor(() => {
      expect(screen.getByText('Aurora Live')).toBeTruthy()
    })
    expect(screen.getByText('Wembley Arena')).toBeTruthy()
    expect(screen.getByText('$99.98')).toBeTruthy()
    expect(screen.getByText('$49.99 / ticket')).toBeTruthy()
    expect(screen.getByText('confirmed')).toBeTruthy()
    expect(apiStub.get).toHaveBeenCalledWith('/api/bookings/me?limit=20&offset=0')
  })

  it('shows an empty state when the user has no bookings', async () => {
    apiStub.get.mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 })
    renderBookings()

    await waitFor(() => {
      expect(screen.getByText(/no bookings yet/i)).toBeTruthy()
    })
  })

  it('shows an error state when the request fails', async () => {
    apiStub.get.mockRejectedValue(Object.assign(new Error('Network down'), { status: 0 }))
    renderBookings()

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/network down/i)
    })
  })

  it('cancels a booking and refreshes the list', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderBookings()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /cancel booking/i })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }))

    await waitFor(() => {
      expect(apiStub.post).toHaveBeenCalledWith('/api/bookings/b1/cancel')
    })
    await waitFor(() => {
      expect(screen.getByText(/booking cancelled/i)).toBeTruthy()
    })
    // The list is refetched so seat counts and statuses stay accurate.
    expect(apiStub.get).toHaveBeenCalledTimes(2)
  })

  it('does not cancel when the user dismisses the confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderBookings()
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /cancel booking/i })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }))
    expect(apiStub.post).not.toHaveBeenCalled()
  })

  it('hides the cancel action for bookings that can no longer be cancelled', async () => {
    apiStub.get.mockResolvedValue({
      items: [STARTED_BOOKING],
      total: 1,
      limit: 20,
      offset: 0,
    })
    renderBookings()

    await waitFor(() => {
      expect(screen.getByText('Old Gala')).toBeTruthy()
    })
    expect(screen.queryByRole('button', { name: /cancel booking/i })).toBeNull()
    expect(screen.getByText(/cancellation is closed/i)).toBeTruthy()
  })

  it('surfaces the backend error when cancellation fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    apiStub.post.mockRejectedValue(
      Object.assign(new Error('Event has already started'), { status: 409 }),
    )
    renderBookings()
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /cancel booking/i })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/already started/i)
    })
  })
})