import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { EventCard } from '@/components/EventCard'
import { SearchBar } from '@/components/SearchBar'
import { BookingModal } from '@/components/BookingModal'
import { EmptyState } from '@/components/ui/EmptyState'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { Toast } from '@/components/ui/Toast'
import { buildSearchQuery } from '@/lib/filters'
import { errorMessage } from '@/lib/format'
import { EMPTY_FILTERS } from '@/types'
import type { Event, EventFilters } from '@/types'

const PAGE_SIZE = 20

export function Dashboard() {
  const { api } = useAuth()
  const [filters, setFilters] = useState<EventFilters>(EMPTY_FILTERS)
  const [appliedFilters, setAppliedFilters] = useState<EventFilters>(EMPTY_FILTERS)
  const [offset, setOffset] = useState(0)
  const [events, setEvents] = useState<Event[]>([])
  const [total, setTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [booking, setBooking] = useState<{
    id: string
    name: string
    seats_available: number
    ticket_price: string
  } | null>(null)

  const query = useMemo(
    () => buildSearchQuery(appliedFilters, { limit: PAGE_SIZE, offset }),
    [appliedFilters, offset],
  )

  const loadEvents = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const data = await api.get<{ items: Event[]; total: number }>(
        `/api/events/search?${query}`,
      )
      setEvents(data.items)
      setTotal(data.total)
    } catch (err: unknown) {
      setError(errorMessage(err, 'Failed to load events.'))
    } finally {
      setIsLoading(false)
    }
  }, [api, query])

  useEffect(() => {
    void loadEvents()
  }, [loadEvents])

  const hasFilters =
    appliedFilters.name !== '' ||
    appliedFilters.venue !== '' ||
    appliedFilters.category !== '' ||
    appliedFilters.date_from !== '' ||
    appliedFilters.date_to !== '' ||
    appliedFilters.min_price !== '' ||
    appliedFilters.max_price !== ''

  const startBooking = (id: string, seatsAvailable: number) => {
    const event = events.find((item) => item.id === id)
    setBooking({
      id,
      seats_available: seatsAvailable,
      name: event?.name ?? '',
      ticket_price: event?.ticket_price ?? '0',
    })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Discover events</h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse upcoming events and book your tickets.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void loadEvents()}>
          Refresh
        </Button>
      </div>

      <div className="mb-8">
        <SearchBar
          value={filters}
          onApply={(next) => {
            setFilters(next)
            setAppliedFilters(next)
            setOffset(0)
          }}
          onReset={() => {
            setFilters(EMPTY_FILTERS)
            setAppliedFilters(EMPTY_FILTERS)
            setOffset(0)
          }}
          resultCount={isLoading ? undefined : total}
        />
      </div>

      {isLoading && (
        <div
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
        >
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="rounded-xl border border-slate-200 bg-white p-5">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="mt-3 h-4 w-1/3" />
              <Skeleton className="mt-6 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-5/6" />
              <Skeleton className="mt-6 h-9 w-full" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && error && (
        <div
          className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center"
          role="alert"
        >
          <h2 className="text-lg font-semibold text-rose-800">Could not load events</h2>
          <p className="mt-1 text-sm text-rose-700">{error}</p>
          <Button className="mt-4" onClick={() => void loadEvents()}>
            Try again
          </Button>
        </div>
      )}

      {!isLoading && !error && events.length === 0 && (
        <EmptyState
          title="No events found"
          hint={
            hasFilters
              ? 'No events match your filters. Try widening your search.'
              : 'There are no upcoming events right now. Please check back later.'
          }
          action={
            hasFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setFilters(EMPTY_FILTERS)
                  setAppliedFilters(EMPTY_FILTERS)
                  setOffset(0)
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      )}

      {!isLoading && !error && events.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard key={event.id} event={event} onBook={startBooking} />
            ))}
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-3 sm:flex-row">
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

      {booking && (
        <BookingModal
          eventId={booking.id}
          eventName={booking.name}
          seatsAvailable={booking.seats_available}
          ticketPrice={booking.ticket_price}
          onClose={() => setBooking(null)}
          onComplete={() => {
            // The modal shows the confirmation; refresh the seat counts behind it.
            setToast(`Booked tickets for ${booking.name || 'the event'}.`)
            void loadEvents()
          }}
        />
      )}

      {toast && (
        <Toast message={toast} type="success" onClose={() => setToast(null)} />
      )}
    </div>
  )
}