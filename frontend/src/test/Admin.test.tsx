import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Admin } from '@/pages/Admin'
import type { Event } from '@/types'

const { apiStub } = vi.hoisted(() => ({
  apiStub: { get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() },
}))

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    api: apiStub,
    user: { id: '1', email: 'admin@e.com', full_name: 'Admin', role: 'admin' },
    token: 'tok',
    isAuthenticated: true,
    isAdmin: true,
  }),
}))

const renderAdmin = () =>
  render(
    <MemoryRouter>
      <Admin />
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
    event_code: 'GALA01',
    name: 'Charity Gala',
    venue: 'Town Hall',
    category: 'conference',
    starts_at: '2027-08-01T18:00:00Z',
    ticket_price: '120.00',
    total_seats: 20,
    seats_available: 0,
    is_sold_out: true,
    has_started: false,
  },
]

const openCreateModal = async () => {
  fireEvent.click(screen.getByRole('button', { name: /create event/i }))
  return screen.getByRole('dialog')
}

const fillCreateForm = (dialog: HTMLElement) => {
  fireEvent.change(within(dialog).getByLabelText(/event code/i), {
    target: { value: 'NEW01' },
  })
  fireEvent.change(within(dialog).getByLabelText(/^name$/i), {
    target: { value: 'Jazz Night' },
  })
  fireEvent.change(within(dialog).getByLabelText(/venue/i), {
    target: { value: 'Blue Note' },
  })
  fireEvent.change(within(dialog).getByLabelText(/starts at/i), {
    target: { value: '2027-09-10T19:30' },
  })
  fireEvent.change(within(dialog).getByLabelText(/ticket price/i), {
    target: { value: '35.50' },
  })
  fireEvent.change(within(dialog).getByLabelText(/total seats/i), {
    target: { value: '75' },
  })
}

describe('Admin dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiStub.get.mockResolvedValue({ items: EVENTS, total: 2, limit: 20, offset: 0 })
    apiStub.post.mockResolvedValue({})
    apiStub.put.mockResolvedValue({})
    apiStub.del.mockResolvedValue(undefined)
  })

  it('lists events with seat counts including past events', async () => {
    renderAdmin()

    await waitFor(() => {
      expect(screen.getByText('Aurora Live')).toBeTruthy()
    })
    expect(screen.getByText('40 / 100')).toBeTruthy()
    expect(apiStub.get).toHaveBeenCalledWith(
      expect.stringContaining('/api/events/search?include_past=true'),
    )
  })

  it('shows an empty state when there are no events', async () => {
    apiStub.get.mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 })
    renderAdmin()

    await waitFor(() => {
      expect(screen.getByText(/no events yet/i)).toBeTruthy()
    })
  })

  it('validates the create form before calling the API', async () => {
    renderAdmin()
    await waitFor(() => expect(screen.getByText('Aurora Live')).toBeTruthy())

    const dialog = await openCreateModal()
    fireEvent.click(within(dialog).getByRole('button', { name: /create event/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/event code must be 3-50/i)
    })
    expect(apiStub.post).not.toHaveBeenCalled()
  })

  it('creates an event with an ISO start date', async () => {
    renderAdmin()
    await waitFor(() => expect(screen.getByText('Aurora Live')).toBeTruthy())

    const dialog = await openCreateModal()
    fillCreateForm(dialog)
    fireEvent.click(within(dialog).getByRole('button', { name: /create event/i }))

    await waitFor(() => {
      expect(apiStub.post).toHaveBeenCalledWith('/api/events', {
        event_code: 'NEW01',
        name: 'Jazz Night',
        venue: 'Blue Note',
        category: 'concert',
        starts_at: new Date('2027-09-10T19:30').toISOString(),
        ticket_price: 35.5,
        total_seats: 75,
      })
    })
    await waitFor(() => {
      expect(screen.getByText(/Jazz Night" created/i)).toBeTruthy()
    })
  })

  it('prefills the edit form with the selected event', async () => {
    renderAdmin()
    await waitFor(() => expect(screen.getByText('Aurora Live')).toBeTruthy())

    fireEvent.click(screen.getAllByRole('button', { name: /edit/i })[0])
    const dialog = screen.getByRole('dialog')

    expect(within(dialog).getByLabelText(/event code/i)).toHaveValue('CONCERT01')
    expect(within(dialog).getByLabelText(/^name$/i)).toHaveValue('Aurora Live')
    expect(within(dialog).getByLabelText(/total seats/i)).toHaveValue(100)
  })

  it('sends an update with the edited values', async () => {
    renderAdmin()
    await waitFor(() => expect(screen.getByText('Aurora Live')).toBeTruthy())

    fireEvent.click(screen.getAllByRole('button', { name: /edit/i })[0])
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/ticket price/i), {
      target: { value: '59.00' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: /update event/i }))

    await waitFor(() => {
      expect(apiStub.put).toHaveBeenCalledWith(
        '/api/events/e1',
        expect.objectContaining({ ticket_price: 59 }),
      )
    })
  })

  it('adds seats to an event', async () => {
    renderAdmin()
    await waitFor(() => expect(screen.getByText('Aurora Live')).toBeTruthy())

    fireEvent.click(screen.getAllByRole('button', { name: /add seats/i })[0])
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/seats to add/i), {
      target: { value: '25' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: /add seats/i }))

    await waitFor(() => {
      expect(apiStub.post).toHaveBeenCalledWith('/api/events/e1/add-seats', { seats: 25 })
    })
  })

  it('deletes an event after confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderAdmin()
    await waitFor(() => expect(screen.getByText('Aurora Live')).toBeTruthy())

    fireEvent.click(screen.getAllByRole('button', { name: /delete/i })[0])

    await waitFor(() => {
      expect(apiStub.del).toHaveBeenCalledWith('/api/events/e1')
    })
  })

  it('reports the backend error when creation fails', async () => {
    apiStub.post.mockRejectedValue(
      Object.assign(new Error('Event code already exists'), {
        status: 409,
        code: 'EVENT_CODE_EXISTS',
      }),
    )
    renderAdmin()
    await waitFor(() => expect(screen.getByText('Aurora Live')).toBeTruthy())

    const dialog = await openCreateModal()
    fillCreateForm(dialog)
    fireEvent.click(within(dialog).getByRole('button', { name: /create event/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/already exists/i)
    })
  })
})