import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { BookingModal } from '@/components/BookingModal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { Toast } from '@/components/ui/Toast'
import { formatDateTime, formatPrice, errorMessage } from '@/lib/format'
import type { Event } from '@/types'

export function EventDetails() {
  const { eventId } = useParams<{ eventId: string }>()
  const { api } = useAuth()
  const [event, setEvent] = useState<Event | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const loadEvent = useCallback(async () => {
    if (!eventId) return
    setIsLoading(true)
    setError(null)
    try {
      setEvent(await api.get<Event>(`/api/events/${eventId}`))
    } catch (err: unknown) {
      setError(errorMessage(err, 'Failed to load this event.'))
    } finally {
      setIsLoading(false)
    }
  }, [api, eventId])

  useEffect(() => {
    void loadEvent()
  }, [loadEvent])

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6" aria-busy="true">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="mt-4 h-4 w-1/3" />
        <Skeleton className="mt-8 h-40 w-full" />
      </div>
    )
  }

  if (error || !event) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center" role="alert">
          <h1 className="text-lg font-semibold text-rose-800">Event unavailable</h1>
          <p className="mt-1 text-sm text-rose-700">{error ?? 'Event not found.'}</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="secondary" onClick={() => void loadEvent()}>
              Try again
            </Button>
            <Link
              to="/dashboard"
              className="rounded-md px-4 py-2 text-sm font-medium text-indigo-600 hover:bg-indigo-50"
            >
              Back to events
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const bookable = !event.has_started && event.seats_available > 0

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link
        to="/dashboard"
        className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
      >
        &larr; All events
      </Link>

      <article className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {event.event_code}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{event.name}</h1>
            <p className="mt-1 text-sm text-slate-600">{event.venue}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Badge variant={event.category}>{event.category}</Badge>
            {event.is_sold_out ? (
              <Badge variant="sold_out">Sold out</Badge>
            ) : event.has_started ? (
              <Badge variant="started">Already started</Badge>
            ) : (
              <Badge variant="confirmed">On sale</Badge>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Starts
            </dt>
            <dd className="mt-1 text-sm text-slate-900">{formatDateTime(event.starts_at)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Ticket price
            </dt>
            <dd className="mt-1 text-lg font-semibold text-slate-900">
              ${formatPrice(event.ticket_price)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Seats available
            </dt>
            <dd className="mt-1 text-sm text-slate-900">
              {event.seats_available} of {event.total_seats}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Availability
            </dt>
            <dd className="mt-1 text-sm text-slate-900">
              {event.is_sold_out
                ? 'Sold out'
                : event.has_started
                  ? 'Event has started'
                  : 'Tickets on sale'}
            </dd>
          </div>
        </dl>

        <div className="border-t border-slate-100 p-6">
          <Button
            disabled={!bookable}
            onClick={() => setBookingOpen(true)}
            className="w-full sm:w-auto"
          >
            {event.is_sold_out ? 'Sold out' : event.has_started ? 'Event started' : 'Book tickets'}
          </Button>
        </div>
      </article>

      {bookingOpen && (
        <BookingModal
          eventId={event.id}
          eventName={event.name}
          seatsAvailable={event.seats_available}
          ticketPrice={event.ticket_price}
          onClose={() => setBookingOpen(false)}
          onComplete={() => {
            setToast(`Booked tickets for ${event.name}.`)
            setBookingOpen(false)
            void loadEvent()
          }}
        />
      )}

      {toast && <Toast message={toast} type="success" onClose={() => setToast(null)} />}
    </div>
  )
}