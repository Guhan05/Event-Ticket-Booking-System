import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'

export function Bookings() {
  const { api } = useAuth()
  const [bookings, setBookings] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [offset, setOffset] = useState(0)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    fetchBookings()
  }, [api, offset])

  async function fetchBookings() {
    try {
      setIsLoading(true)
      const params = new URLSearchParams()
      params.set('limit', '20')
      params.set('offset', offset.toString())

      const data = await api.get<{ items: any[]; total: number; limit: number; offset: number }>(
        `/api/bookings/me?${params.toString()}`
      )
      setBookings(data.items)
      setTotal(data.total)
    } catch (err: unknown) {
      const apiErr = err as { message?: string }
      setError(apiErr.message || 'Failed to load bookings')
    } finally {
      setIsLoading(false)
    }
  }

  async function handleCancel(bookingId: string) {
    if (!window.confirm('Are you sure you want to cancel this booking?')) return

    try {
      await api.post(`/api/bookings/${bookingId}/cancel`, {})
      await fetchBookings()
    } catch (err: unknown) {
      const apiErr = err as { message?: string }
      setError(apiErr.message || 'Cancel failed')
    }
  }

  if (isLoading) {
    return <div className="loading">Loading bookings...</div>
  }

  if (error) {
    return (
      <div className="error-state">
        <h2>Error loading bookings</h2>
        <p>{error}</p>
        <button onClick={() => { setError(null); fetchBookings() }}>Retry</button>
      </div>
    )
  }

  return (
    <div className="bookings-page">
      <h1>My Bookings</h1>

      {bookings.length === 0 ? (
        <div className="empty-state">
          <p>No bookings found.</p>
        </div>
      ) : (
        <>
          <div className="bookings-list">
            {bookings.map((booking) => (
              <div key={booking.id} className="booking-card">
                <div className="booking-header">
                  <h3>{booking.event?.name || 'Unknown Event'}</h3>
                  <span className={`status-badge ${booking.status}`}>{booking.status}</span>
                </div>
                <div className="booking-details">
                  <p><strong>Event:</strong> {booking.event?.name}</p>
                  <p><strong>Venue:</strong> {booking.event?.venue}</p>
                  <p><strong>Date:</strong> {new Date(booking.event?.starts_at).toLocaleString()}</p>
                  <p><strong>Tickets:</strong> {booking.tickets}</p>
                  <p><strong>Price per ticket:</strong> ${parseFloat(booking.ticket_price_at_booking).toFixed(2)}</p>
                  <p><strong>Total:</strong> ${parseFloat(booking.total_price).toFixed(2)}</p>
                  <p><strong>Booked:</strong> {new Date(booking.booking_time).toLocaleString()}</p>
                  {booking.cancelled_at && (
                    <p><strong>Cancelled:</strong> {new Date(booking.cancelled_at).toLocaleString()}</p>
                  )}
                </div>
                <div className="booking-actions">
                  {booking.status === 'confirmed' && booking.can_cancel && (
                    <button
                      onClick={() => handleCancel(booking.id)}
                      className="cancel-button"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="pagination">
            <button disabled={offset === 0} onClick={() => setOffset(offset - 20)}>
              Previous
            </button>
            <span>Page {Math.floor(offset / 20) + 1} of {Math.ceil(total / 20)}</span>
            <button disabled={offset + 20 >= total} onClick={() => setOffset(offset + 20)}>
              Next
            </button>
          </div>
        </>
      )}
    </div>
  )
}