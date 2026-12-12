import { useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import type { Booking } from '@/types'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { formatPrice } from '@/lib/format'

interface BookingModalProps {
  eventId: string
  eventName?: string
  seatsAvailable: number
  ticketPrice?: string
  onClose: () => void
  onComplete: (booking: Booking) => void
}

const MIN_TICKETS = 1
const MAX_TICKETS = 10_000

export function BookingModal({
  eventId,
  eventName,
  seatsAvailable,
  ticketPrice,
  onClose,
  onComplete,
}: BookingModalProps) {
  const { api } = useAuth()
  const [tickets, setTickets] = useState(1)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<Booking | null>(null)

  const maxTickets = Math.max(MIN_TICKETS, Math.min(seatsAvailable, MAX_TICKETS))
  const total = ticketPrice !== undefined ? Number(ticketPrice) * tickets : undefined
  const soldOut = seatsAvailable < MIN_TICKETS
  const error = apiError ?? (soldOut ? 'This event is sold out.' : null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting || soldOut) return
    setApiError(null)
    setIsSubmitting(true)
    try {
      const booking = await api.post<Booking>(`/api/events/${eventId}/book`, {
        tickets,
      })
      setConfirmation(booking)
      onComplete(booking)
    } catch (err: unknown) {
      const apiErr = err as { message?: string }
      setApiError(apiErr.message || 'Booking failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} title="Book tickets">
      {confirmation ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100">
            <svg
              className="h-6 w-6 text-emerald-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Booking confirmed</h3>
            <p className="mt-1 text-sm text-slate-600">
              {confirmation.tickets} ticket{confirmation.tickets === 1 ? '' : 's'} booked
              {eventName ? ` for ${eventName}` : ''}.
            </p>
          </div>
          <dl className="rounded-lg bg-slate-50 p-4 text-left text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">Booking reference</dt>
              <dd className="font-mono text-xs text-slate-900">{confirmation.id}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Status</dt>
              <dd className="font-medium capitalize text-emerald-700">
                {confirmation.status}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">Total paid</dt>
              <dd className="font-semibold text-slate-900">
                ${formatPrice(confirmation.total_price)}
              </dd>
            </div>
          </dl>
          <Button className="w-full" onClick={onClose}>
            Done
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {eventName && (
            <p className="text-sm text-slate-600">
              Booking for <span className="font-medium text-slate-900">{eventName}</span>
            </p>
          )}

          <div className="rounded-lg border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">Number of tickets</span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isSubmitting || tickets <= MIN_TICKETS}
                  onClick={() => setTickets((q) => Math.max(MIN_TICKETS, q - 1))}
                  aria-label="Decrease ticket quantity"
                >
                  -
                </Button>
                <input
                  type="number"
                  aria-label="Number of tickets"
                  value={tickets}
                  min={MIN_TICKETS}
                  max={maxTickets}
                  readOnly
                  className="w-14 rounded-md border border-slate-200 py-1 text-center font-semibold text-slate-900"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isSubmitting || tickets >= maxTickets}
                  onClick={() => setTickets((q) => Math.min(maxTickets, q + 1))}
                  aria-label="Increase ticket quantity"
                >
                  +
                </Button>
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {seatsAvailable} seat{seatsAvailable === 1 ? '' : 's'} available
            </p>
          </div>

          <dl className="space-y-2 text-sm">
            {ticketPrice !== undefined && (
              <div className="flex justify-between">
                <dt className="text-slate-600">
                  {tickets} x ${formatPrice(ticketPrice)}
                </dt>
                <dd className="font-medium text-slate-900">${formatPrice(total ?? 0)}</dd>
              </div>
            )}
          </dl>

          {error && (
            <p
              className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              role="alert"
            >
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isSubmitting}
              disabled={isSubmitting || seatsAvailable < MIN_TICKETS}
            >
              {isSubmitting ? 'Booking...' : 'Confirm booking'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}