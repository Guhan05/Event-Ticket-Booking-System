import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { Toast } from '@/components/ui/Toast'
import { formatDateTime, formatPrice, errorMessage } from '@/lib/format'
import type { Booking } from '@/types'

const PAGE_SIZE = 20

export function Bookings() {
  const { api } = useAuth()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<string | null>(null)

  const loadBookings = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const data = await api.get<{ items: Booking[]; total: number }>(
        `/api/bookings/me?limit=${PAGE_SIZE}&offset=${offset}`,
      )
      setBookings(data.items)
      setTotal(data.total)
    } catch (err: unknown) {
      setError(errorMessage(err, 'Failed to load your bookings.'))
    } finally {
      setIsLoading(false)
    }
  }, [api, offset])

  useEffect(() => {
    void loadBookings()
  }, [loadBookings])

  const handleCancel = async (bookingId: string) => {
    if (cancellingId) return
    const confirmed = window.confirm(
      'Cancel this booking? The seats will be returned to the event.',
    )
    if (!confirmed) return

    setCancellingId(bookingId)
    setError(null)
    try {
      const cancelled = await api.post<Booking>(`/api/bookings/${bookingId}/cancel`)
      setBookings((current) =>
        current.map((item) => (item.id === bookingId ? { ...item, ...cancelled } : item)),
      )
      setToast('Booking cancelled.')
      // Refresh counts (seats were returned to the event).
      await loadBookings()
    } catch (err: unknown) {
      setError(errorMessage(err, 'Cancellation failed.'))
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">My bookings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Every booking you have made, including cancelled ones.
        </p>
      </div>

      {error && (
        <div
          className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          role="alert"
        >
          {error}
        </div>
      )}

      {isLoading && (
        <div className="space-y-4" aria-busy="true">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="rounded-xl border border-slate-200 bg-white p-5">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="mt-3 h-4 w-1/2" />
              <Skeleton className="mt-6 h-9 w-28" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && !error && bookings.length === 0 && (
        <EmptyState
          title="No bookings yet"
          hint="When you book tickets for an event they will appear here."
          action={
            <Link
              to="/dashboard"
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Browse events
            </Link>
          }
        />
      )}

      {!isLoading && !error && bookings.length > 0 && (
        <>
          <ul className="space-y-4">
            {bookings.map((booking) => {
              const event = booking.event
              const cancellable = Boolean(booking.can_cancel)
              return (
                <li
                  key={booking.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-slate-900">
                          {event?.name ?? 'Unknown event'}
                        </h2>
                        <Badge
                          variant={
                            booking.status === 'confirmed' ? 'confirmed' : 'cancelled'
                          }
                        >
                          {booking.status}
                        </Badge>
                        {event && <Badge variant={event.category}>{event.category}</Badge>}
                      </div>
                      <dl className="mt-3 grid grid-cols-1 gap-x-8 gap-y-1 text-sm text-slate-600 sm:grid-cols-2">
                        <div className="flex gap-2">
                          <dt className="text-slate-400">Venue</dt>
                          <dd className="text-slate-900">{event?.venue ?? 'Unknown'}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="text-slate-400">Starts</dt>
                          <dd className="text-slate-900">
                            {event ? formatDateTime(event.starts_at) : 'Unknown'}
                          </dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="text-slate-400">Tickets</dt>
                          <dd className="text-slate-900">{booking.tickets}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="text-slate-400">Price paid</dt>
                          <dd className="text-slate-900">
                            ${formatPrice(booking.ticket_price_at_booking)} / ticket
                          </dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="text-slate-400">Total</dt>
                          <dd className="font-semibold text-slate-900">
                            ${formatPrice(booking.total_price)}
                          </dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="text-slate-400">Booked</dt>
                          <dd className="text-slate-900">
                            {formatDateTime(booking.booking_time)}
                          </dd>
                        </div>
                        {booking.cancelled_at && (
                          <div className="flex gap-2">
                            <dt className="text-slate-400">Cancelled</dt>
                            <dd className="text-slate-900">
                              {formatDateTime(booking.cancelled_at)}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
                      {cancellable ? (
                        <Button
                          variant="danger"
                          loading={cancellingId === booking.id}
                          disabled={cancellingId !== null}
                          onClick={() => void handleCancel(booking.id)}
                        >
                          {cancellingId === booking.id ? 'Cancelling...' : 'Cancel booking'}
                        </Button>
                      ) : (
                        <p className="text-xs text-slate-500">
                          {booking.status === 'cancelled'
                            ? 'Cancelled'
                            : event?.has_started
                              ? 'Event has started - cancellation is closed'
                              : 'Cancellation unavailable'}
                        </p>
                      )}
                      {event && (
                        <Link
                          to={`/events/${event.id}`}
                          className="text-sm font-medium text-indigo-600 hover:text-indigo-500"
                        >
                          View event
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="mt-6 flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-sm text-slate-600">
              Showing {offset + 1}-{Math.min(offset + PAGE_SIZE, total)} of {total} bookings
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

      {toast && <Toast message={toast} type="success" onClose={() => setToast(null)} />}
    </div>
  )
}