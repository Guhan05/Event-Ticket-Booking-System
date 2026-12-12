import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { EVENT_CATEGORIES } from '@/types'
import type { Event } from '@/types'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { Skeleton } from '@/components/ui/Skeleton'
import { Toast } from '@/components/ui/Toast'
import { errorMessage, formatDateTime, formatPrice } from '@/lib/format'

const PAGE_SIZE = 20

interface EventForm {
  event_code: string
  name: string
  venue: string
  category: string
  starts_at: string
  ticket_price: string
  total_seats: string
}

const EMPTY_FORM: EventForm = {
  event_code: '',
  name: '',
  venue: '',
  category: 'concert',
  starts_at: '',
  ticket_price: '',
  total_seats: '',
}

/** Convert an ISO timestamp into the value expected by datetime-local. */
function toDateTimeInput(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

/** Reject the payload when a required field is empty, mirroring the API rules. */
function validateForm(form: EventForm, isEdit: boolean): string[] {
  const messages: string[] = []
  if (!isEdit && !/^[A-Za-z0-9_-]{3,50}$/.test(form.event_code)) {
    messages.push('Event code must be 3-50 characters using letters, numbers, - or _.')
  }
  if (!form.name.trim()) messages.push('Name is required.')
  if (!form.venue.trim()) messages.push('Venue is required.')
  if (!form.starts_at) messages.push('Start date and time are required.')
  else if (new Date(form.starts_at).getTime() <= Date.now()) {
    messages.push('Start date and time must be in the future.')
  }
  const price = Number(form.ticket_price)
  if (form.ticket_price === '' || !Number.isFinite(price) || price < 0) {
    messages.push('Ticket price must be a number of 0 or more.')
  }
  const seats = Number(form.total_seats)
  if (!Number.isInteger(seats) || seats < 1) {
    messages.push('Total seats must be a whole number of at least 1.')
  }
  return messages
}

/** Flatten FastAPI 422 details into readable messages. */
function describeValidationError(details: unknown): string | null {
  if (!Array.isArray(details)) return null
  const messages = details
    .map((issue) => {
      const location = Array.isArray((issue as { loc?: unknown[] }).loc)
        ? ((issue as { loc: unknown[] }).loc as unknown[]).join('.')
        : ''
      const message = (issue as { msg?: string }).msg ?? 'invalid value'
      return location ? `${location}: ${message}` : message
    })
    .filter(Boolean)
  return messages.length ? `Validation failed - ${messages.join('; ')}` : null
}

export function Admin() {
  const { api } = useAuth()
  const [events, setEvents] = useState<Event[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [modal, setModal] = useState<'create' | 'edit' | 'seats' | null>(null)
  const [form, setForm] = useState<EventForm>(EMPTY_FORM)
  const [selected, setSelected] = useState<Event | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [seatsToAdd, setSeatsToAdd] = useState('10')
  const [toast, setToast] = useState<string | null>(null)

  const loadEvents = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const data = await api.get<{ items: Event[]; total: number }>(
        `/api/events/search?include_past=true&sort=starts_at_desc&limit=${PAGE_SIZE}&offset=${offset}`,
      )
      setEvents(data.items)
      setTotal(data.total)
    } catch (err: unknown) {
      setLoadError(errorMessage(err, 'Failed to load events.'))
    } finally {
      setIsLoading(false)
    }
  }, [api, offset])

  useEffect(() => {
    void loadEvents()
  }, [loadEvents])

  const openCreate = () => {
    setForm(EMPTY_FORM)
    setFormError(null)
    setSelected(null)
    setModal('create')
  }

  const openEdit = (event: Event) => {
    setForm({
      event_code: event.event_code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      starts_at: toDateTimeInput(event.starts_at),
      ticket_price: event.ticket_price,
      total_seats: String(event.total_seats),
    })
    setFormError(null)
    setSelected(event)
    setModal('edit')
  }

  const openAddSeats = (event: Event) => {
    setSelected(event)
    setSeatsToAdd('10')
    setFormError(null)
    setModal('seats')
  }

  const handleMutationError = (err: unknown, fallback: string) => {
    const apiErr = err as { message?: string; code?: string; details?: unknown }
    setFormError(describeValidationError(apiErr.details) ?? apiErr.message ?? fallback)
  }

  const submitCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    const messages = validateForm(form, false)
    if (messages.length) {
      setFormError(messages.join(' '))
      return
    }
    setIsSubmitting(true)
    setFormError(null)
    try {
      await api.post('/api/events', {
        event_code: form.event_code,
        name: form.name,
        venue: form.venue,
        category: form.category,
        starts_at: new Date(form.starts_at).toISOString(),
        ticket_price: Number(form.ticket_price),
        total_seats: Number(form.total_seats),
      })
      setModal(null)
      setToast(`Event "${form.name}" created.`)
      setOffset(0)
      await loadEvents()
    } catch (err: unknown) {
      handleMutationError(err, 'Could not create the event.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting || !selected) return
    const messages = validateForm(form, true)
    if (messages.length) {
      setFormError(messages.join(' '))
      return
    }
    setIsSubmitting(true)
    setFormError(null)
    try {
      await api.put(`/api/events/${selected.id}`, {
        event_code: form.event_code,
        name: form.name,
        venue: form.venue,
        category: form.category,
        starts_at: new Date(form.starts_at).toISOString(),
        ticket_price: Number(form.ticket_price),
        total_seats: Number(form.total_seats),
      })
      setModal(null)
      setToast(`Event "${form.name}" updated.`)
      await loadEvents()
    } catch (err: unknown) {
      handleMutationError(err, 'Could not update the event.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const submitAddSeats = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting || !selected) return
    const seats = Number(seatsToAdd)
    if (!Number.isInteger(seats) || seats < 1) {
      setFormError('Seats must be a whole number of at least 1.')
      return
    }
    setIsSubmitting(true)
    setFormError(null)
    try {
      await api.post(`/api/events/${selected.id}/add-seats`, { seats })
      setModal(null)
      setToast(`${seats} seats added to "${selected.name}".`)
      await loadEvents()
    } catch (err: unknown) {
      handleMutationError(err, 'Could not add seats.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async (event: Event) => {
    if (isSubmitting) return
    const confirmed = window.confirm(
      `Delete "${event.name}"? Events with existing bookings cannot be deleted.`,
    )
    if (!confirmed) return
    setIsSubmitting(true)
    setFormError(null)
    try {
      await api.del(`/api/events/${event.id}`)
      setToast(`Event "${event.name}" deleted.`)
      await loadEvents()
    } catch (err: unknown) {
      setToast(errorMessage(err, 'Could not delete the event.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const formFields = (isEdit: boolean) => (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block font-medium text-slate-700">Event code</span>
          <input
            className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500"
            value={form.event_code}
            onChange={(e) => setForm({ ...form, event_code: e.target.value })}
            required
          />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block font-medium text-slate-700">Name</span>
          <input
            className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block font-medium text-slate-700">Venue</span>
          <input
            className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500"
            value={form.venue}
            onChange={(e) => setForm({ ...form, venue: e.target.value })}
            required
          />
        </label>
        <Select
          label="Category"
          value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value })}
        >
          {EVENT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category[0].toUpperCase() + category.slice(1)}
            </option>
          ))}
        </Select>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Starts at</span>
          <input
            type="datetime-local"
            className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500"
            value={form.starts_at}
            onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
            required
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Ticket price</span>
          <input
            type="number"
            min="0"
            step="0.01"
            className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500"
            value={form.ticket_price}
            onChange={(e) => setForm({ ...form, ticket_price: e.target.value })}
            required
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Total seats</span>
          <input
            type="number"
            min="1"
            step="1"
            className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500"
            value={form.total_seats}
            onChange={(e) => setForm({ ...form, total_seats: e.target.value })}
            required
          />
        </label>
      </div>
      {formError && (
        <p
          className="mt-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
          role="alert"
        >
          {formError}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setModal(null)}>
          Cancel
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {isEdit ? 'Update event' : 'Create event'}
        </Button>
      </div>
    </>
  )

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create events, edit details, add seats and remove cancelled events.
          </p>
        </div>
        <Button onClick={openCreate}>Create event</Button>
      </div>

      {loadError && (
        <div
          className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          role="alert"
        >
          {loadError}
          <Button variant="ghost" size="sm" className="ml-2" onClick={() => void loadEvents()}>
            Retry
          </Button>
        </div>
      )}

      {isLoading && (
        <div className="space-y-3" aria-busy="true">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      )}

      {!isLoading && !loadError && events.length === 0 && (
        <EmptyState
          title="No events yet"
          hint="Create your first event to start selling tickets."
          action={<Button onClick={openCreate}>Create event</Button>}
        />
      )}

      {!isLoading && !loadError && events.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">All events</caption>
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Code</th>
                  <th scope="col" className="px-4 py-3">Name</th>
                  <th scope="col" className="px-4 py-3">Venue</th>
                  <th scope="col" className="px-4 py-3">Category</th>
                  <th scope="col" className="px-4 py-3">Starts</th>
                  <th scope="col" className="px-4 py-3">Price</th>
                  <th scope="col" className="px-4 py-3">Seats</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {event.event_code}
                    </td>
                    <td className="px-4 py-3 text-slate-900">{event.name}</td>
                    <td className="px-4 py-3 text-slate-600">{event.venue}</td>
                    <td className="px-4 py-3">
                      <Badge variant={event.category}>{event.category}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatDateTime(event.starts_at)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      ${formatPrice(event.ticket_price)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {event.seats_available} / {event.total_seats}
                    </td>
                    <td className="px-4 py-3">
                      {event.is_sold_out ? (
                        <Badge variant="sold_out">Sold out</Badge>
                      ) : event.has_started ? (
                        <Badge variant="started">Started</Badge>
                      ) : (
                        <Badge variant="confirmed">Active</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => openEdit(event)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openAddSeats(event)}
                        >
                          Add seats
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={() => void handleDelete(event)}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-sm text-slate-600">
              Showing {offset + 1}-{Math.min(offset + PAGE_SIZE, total)} of {total} events
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={offset === 0}
                onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset((value) => value + PAGE_SIZE)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <Modal
        isOpen={modal === 'create'}
        onClose={() => setModal(null)}
        title="Create event"
      >
        <form onSubmit={submitCreate} noValidate>
          {formFields(false)}
        </form>
      </Modal>

      <Modal isOpen={modal === 'edit'} onClose={() => setModal(null)} title="Edit event">
        <form onSubmit={submitEdit} noValidate>
          {formFields(true)}
        </form>
      </Modal>

      <Modal
        isOpen={modal === 'seats'}
        onClose={() => setModal(null)}
        title={selected ? `Add seats to "${selected.name}"` : 'Add seats'}
      >
        <form onSubmit={submitAddSeats} noValidate>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Seats to add</span>
            <input
              type="number"
              min="1"
              step="1"
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500"
              value={seatsToAdd}
              onChange={(e) => setSeatsToAdd(e.target.value)}
            />
          </label>
          <p className="mt-2 text-xs text-slate-500">
            Both the total capacity and the remaining availability increase by this amount.
          </p>
          {formError && (
            <p
              className="mt-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              role="alert"
            >
              {formError}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Add seats
            </Button>
          </div>
        </form>
      </Modal>

      {toast && <Toast message={toast} type="success" onClose={() => setToast(null)} />}
    </div>
  )
}