import { Link } from 'react-router-dom'
import type { Event } from '@/types'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { formatDateTime, formatPrice } from '@/lib/format'

interface EventCardProps {
  event: Event
  onBook: (eventId: string, seatsAvailable: number) => void
}

export function EventCard({ event, onBook }: EventCardProps) {
  const bookable = !event.has_started && event.seats_available > 0

  return (
    <article className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            <Link to={`/events/${event.id}`} className="hover:text-indigo-700">
              {event.name}
            </Link>
          </h3>
          <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-slate-500">
            {event.event_code}
          </p>
        </div>
        <Badge variant={event.category}>{event.category}</Badge>
      </div>

      <dl className="space-y-2 p-5 text-sm text-slate-600">
        <div className="flex items-center gap-2">
          <dt className="sr-only">Venue</dt>
          <dd>{event.venue}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="sr-only">Start date</dt>
          <dd>{formatDateTime(event.starts_at)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="sr-only">Ticket price</dt>
          <dd className="font-semibold text-slate-900">${formatPrice(event.ticket_price)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="sr-only">Seats available</dt>
          <dd>
            {event.seats_available} of {event.total_seats} seats available
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 p-5">
        {event.is_sold_out ? (
          <Badge variant="sold_out">Sold out</Badge>
        ) : event.has_started ? (
          <Badge variant="started">Already started</Badge>
        ) : (
          <span className="text-xs text-slate-500">Ready to book</span>
        )}
        <div className="flex items-center gap-2">
          <Link
            to={`/events/${event.id}`}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Details
          </Link>
          <Button
            size="sm"
            disabled={!bookable}
            onClick={() => onBook(event.id, event.seats_available)}
          >
            {event.is_sold_out ? 'Sold out' : event.has_started ? 'Started' : 'Book'}
          </Button>
        </div>
      </div>
    </article>
  )
}