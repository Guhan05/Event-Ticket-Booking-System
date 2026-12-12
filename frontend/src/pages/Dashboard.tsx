import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { EventCard } from '../components/EventCard'
import { SearchBar } from '../components/SearchBar'
import { BookingModal } from '../components/BookingModal'

export function Dashboard() {
  const { user, api } = useAuth()
  const [events, setEvents] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchParams, setSearchParams] = useState({
    name: '',
    venue: '',
    category: '',
    date_from: '',
    date_to: '',
    min_price: '',
    max_price: '',
  })
  const [offset, setOffset] = useState(0)
  const [total, setTotal] = useState(0)
  const [openBooking, setOpenBooking] = useState<{ id: string; seats_available: number } | null>(null)

  useEffect(() => {
    fetchEvents()
  }, [searchParams, offset, api])

  async function fetchEvents() {
    try {
      setIsLoading(true)
      const params = new URLSearchParams()
      if (searchParams.name) params.set('name', searchParams.name)
      if (searchParams.venue) params.set('venue', searchParams.venue)
      if (searchParams.category) params.set('category', searchParams.category)
      if (searchParams.date_from) params.set('date_from', searchParams.date_from)
      if (searchParams.date_to) params.set('date_to', searchParams.date_to)
      if (searchParams.min_price) params.set('min_price', searchParams.min_price)
      if (searchParams.max_price) params.set('max_price', searchParams.max_price)
      params.set('limit', '20')
      params.set('offset', offset.toString())

      const data = await api.get<{ items: any[]; total: number; limit: number; offset: number }>(
        `/api/events/search?${params.toString()}`
      )
      setEvents(data.items)
      setTotal(data.total)
    } catch (err: unknown) {
      const apiErr = err as { message?: string }
      setError(apiErr.message || 'Failed to load events')
    } finally {
      setIsLoading(false)
    }
  }

  const handleBook = (eventId: string, seatsAvailable: number) => {
    setOpenBooking({ id: eventId, seats_available: seatsAvailable })
  }

  const handleBookingComplete = () => {
    setOpenBooking(null)
    fetchEvents()
  }

  if (isLoading) {
    return <div className="loading">Loading events...</div>
  }

  if (error) {
    return (
      <div className="error-state">
        <h2>Error loading events</h2>
        <p>{error}</p>
        <button onClick={() => { setError(null); fetchEvents() }}>Retry</button>
      </div>
    )
  }

  return (
    <div className="dashboard-page">
      <div className="dashboard-header">
        <h1>Events</h1>
        <div className="user-info">
          <span>Welcome, {user?.full_name}</span>
          <button onClick={() => { /* logout handled by navbar */ }}>Logout</button>
        </div>
      </div>

      <SearchBar
        value={searchParams}
        onChange={setSearchParams}
        onSearch={fetchEvents}
      />

      <div className="events-grid">
        {events.length === 0 ? (
          <div className="empty-state">
            <p>No events found.</p>
          </div>
        ) : (
          events.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              onBook={handleBook}
            />
          ))
        )}
        <div className="pagination">
          <button
            disabled={offset === 0}
            onClick={() => setOffset(offset - 20)}
          >
            Previous
          </button>
          <span>Page {Math.floor(offset / 20) + 1} of {Math.ceil(total / 20)}</span>
          <button
            disabled={offset + 20 >= total}
            onClick={() => setOffset(offset + 20)}
          >
            Next
          </button>
        </div>
      </div>

      {openBooking && (
        <BookingModal
          eventId={openBooking.id}
          seatsAvailable={openBooking.seats_available}
          onClose={() => setOpenBooking(null)}
          onComplete={handleBookingComplete}
        />
      )}
    </div>
  )
}