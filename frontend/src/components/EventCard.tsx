interface EventCardProps {
  event: any
  onBook: (eventId: string, seatsAvailable: number) => void
}

export function EventCard({ event, onBook }: EventCardProps) {
  const handleBook = () => {
    onBook(event.id, event.seats_available)
  }

  return (
    <div className="event-card">
      <div className="event-card-header">
        <h2>{event.name}</h2>
        <span className={`category-badge ${event.category}`}>{event.category}</span>
      </div>
      <div className="event-card-body">
        <p><strong>Venue:</strong> {event.venue}</p>
        <p><strong>Date:</strong> {new Date(event.starts_at).toLocaleString()}</p>
        <p><strong>Price:</strong> ${parseFloat(event.ticket_price).toFixed(2)}</p>
        <p><strong>Seats available:</strong> {event.seats_available} of {event.total_seats}</p>
      </div>
      <div className="event-card-footer">
        <button
          onClick={handleBook}
          disabled={event.seats_available === 0 || event.has_started}
          className={`book-button ${event.seats_available === 0 || event.has_started ? 'disabled' : ''}`}
        >
          {event.seats_available === 0 ? 'Sold out' : event.has_started ? 'Started' : 'Book'}
        </button>
      </div>
    </div>
  )
}