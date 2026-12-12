import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { BookingModal } from '@/components/BookingModal'

const { apiStub } = vi.hoisted(() => ({
  apiStub: { get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() },
}))

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ api: apiStub }),
}))

const BOOKING = {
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
}

const renderModal = (props: Partial<React.ComponentProps<typeof BookingModal>> = {}) => {
  const onClose = vi.fn()
  const onComplete = vi.fn()
  render(
    <BookingModal
      eventId="e1"
      eventName="Aurora Live"
      seatsAvailable={10}
      ticketPrice="49.99"
      onClose={onClose}
      onComplete={onComplete}
      {...props}
    />,
  )
  return { onClose, onComplete }
}

describe('BookingModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiStub.post.mockResolvedValue(BOOKING)
  })

  it('books the selected number of tickets', async () => {
    const { onComplete } = renderModal()

    fireEvent.click(screen.getByRole('button', { name: /increase ticket quantity/i }))
    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }))

    await waitFor(() => {
      expect(apiStub.post).toHaveBeenCalledWith('/api/events/e1/book', { tickets: 2 })
    })
    expect(onComplete).toHaveBeenCalled()
  })

  it('shows the booking confirmation with the reference and total', async () => {
    renderModal()

    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }))

    await waitFor(() => {
      expect(screen.getByText(/booking confirmed/i)).toBeTruthy()
    })
    expect(screen.getByText('b1')).toBeTruthy()
    expect(screen.getByText('$99.98')).toBeTruthy()
  })

  it('shows the backend error when booking is refused', async () => {
    apiStub.post.mockRejectedValue(
      Object.assign(new Error('Only 5 seats available'), { status: 409 }),
    )
    renderModal({ seatsAvailable: 5 })

    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/only 5 seats available/i)
    })
  })

  it('refuses to book a sold out event', () => {
    renderModal({ seatsAvailable: 0 })
    expect(screen.getByRole('alert').textContent).toMatch(/sold out/i)
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled()
  })

  it('clamps the quantity to the seats available', () => {
    renderModal({ seatsAvailable: 3 })
    const increase = screen.getByRole('button', { name: /increase ticket quantity/i })

    fireEvent.click(increase)
    fireEvent.click(increase)
    fireEvent.click(increase)

    expect(screen.getByLabelText(/number of tickets/i)).toHaveValue(3)
    expect(increase).toBeDisabled()
  })

  it('prevents a duplicate submission while the request is in flight', async () => {
    let resolve: (value: unknown) => void = () => {}
    apiStub.post.mockImplementation(() => new Promise((r) => (resolve = r)))
    renderModal()

    const submit = screen.getByRole('button', { name: /confirm booking/i })
    fireEvent.click(submit)
    fireEvent.click(submit)

    expect(apiStub.post).toHaveBeenCalledTimes(1)
    resolve(BOOKING)
    await waitFor(() => expect(screen.getByText(/booking confirmed/i)).toBeTruthy())
  })

  it('closes when the dialog is dismissed', () => {
    const { onClose } = renderModal()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('renders inside a labelled dialog', () => {
    renderModal()
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/book tickets/i)).toBeTruthy()
  })
})