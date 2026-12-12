import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'

export function Admin() {
  const { api } = useAuth()
  const [events, setEvents] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showAddSeatsModal, setShowAddSeatsModal] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState<any>(null)

  // Form state
  const [formData, setFormData] = useState({
    event_code: '',
    name: '',
    venue: '',
    category: 'concert',
    starts_at: '',
    ticket_price: '',
    total_seats: '',
  })
  const [addSeatsValue, setAddSeatsValue] = useState('')

  useEffect(() => {
    fetchEvents()
  }, [api])

  async function fetchEvents() {
    try {
      setIsLoading(true)
      const data = await api.get<{ items: any[]; total: number }>('/api/events?limit=100&offset=0')
      setEvents(data.items)
    } catch (err: unknown) {
      const apiErr = err as { message?: string }
      setError(apiErr.message || 'Failed to load events')
    } finally {
      setIsLoading(false)
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    try {
      await api.post('/api/events', {
        event_code: formData.event_code,
        name: formData.name,
        venue: formData.venue,
        category: formData.category,
        starts_at: formData.starts_at,
        ticket_price: parseFloat(formData.ticket_price),
        total_seats: parseInt(formData.total_seats),
      })
      setShowCreateModal(false)
      setFormData({ event_code: '', name: '', venue: '', category: 'concert', starts_at: '', ticket_price: '', total_seats: '' })
      await fetchEvents()
    } catch (err: unknown) {
      const apiErr = err as { message?: string }
      setError(apiErr.message || 'Create failed')
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedEvent) return
    try {
      await api.put(`/api/events/${selectedEvent.id}`, {
        event_code: formData.event_code,
        name: formData.name,
        venue: formData.venue,
        category: formData.category,
        starts_at: formData.starts_at,
        ticket_price: parseFloat(formData.ticket_price),
        total_seats: parseInt(formData.total_seats),
      })
      setShowEditModal(false)
      setSelectedEvent(null)
      await fetchEvents()
    } catch (err: unknown) {
      const apiErr = err as { message?: string }
      setError(apiErr.message || 'Update failed')
    }
  }

  async function handleDelete(eventId: string) {
    if (!window.confirm('Are you sure you want to delete this event?')) return
    try {
      await api.del(`/api/events/${eventId}`)
      await fetchEvents()
    } catch (err: unknown) {
      const apiErr = err as { message?: string }
      setError(apiErr.message || 'Delete failed')
    }
  }

  async function handleAddSeats(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedEvent) return
    try {
      await api.post(`/api/events/${selectedEvent.id}/add-seats`, { seats: parseInt(addSeatsValue) })
      setShowAddSeatsModal(false)
      setSelectedEvent(null)
      setAddSeatsValue('')
      await fetchEvents()
    } catch (err: unknown) {
      const apiErr = err as { message?: string }
      setError(apiErr.message || 'Add seats failed')
    }
  }

  if (isLoading) {
    return <div className="loading">Loading events...</div>
  }

  return (
    <div className="admin-page">
      <h1>Admin - Event Management</h1>

      {error && <div className="error">{error}</div>}

      <button onClick={() => setShowCreateModal(true)} className="create-button">
        + Create Event
      </button>

      <div className="events-table">
        <table>
          <thead>
            <tr>
              <th>Event Code</th>
              <th>Name</th>
              <th>Venue</th>
              <th>Category</th>
              <th>Starts At</th>
              <th>Price</th>
              <th>Seats</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id}>
                <td>{event.event_code}</td>
                <td>{event.name}</td>
                <td>{event.venue}</td>
                <td>{event.category}</td>
                <td>{new Date(event.starts_at).toLocaleString()}</td>
                <td>${parseFloat(event.ticket_price).toFixed(2)}</td>
                <td>{event.seats_available} / {event.total_seats}</td>
                <td>
                  {event.seats_available === 0 ? 'Sold out' : event.has_started ? 'Started' : 'Active'}
                </td>
                <td>
                  <button onClick={() => { setSelectedEvent(event); setShowEditModal(true) }}>Edit</button>
                  <button onClick={() => { setSelectedEvent(event); setShowAddSeatsModal(true) }}>Add Seats</button>
                  <button onClick={() => handleDelete(event.id)} className="delete-button">Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Create Event</h2>
            <form onSubmit={handleCreate}>
              <div className="form-group">
                <label>Event Code</label>
                <input type="text" value={formData.event_code} onChange={(e) => setFormData({ ...formData, event_code: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Name</label>
                <input type="text" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Venue</label>
                <input type="text" value={formData.venue} onChange={(e) => setFormData({ ...formData, venue: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Category</label>
                <select value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })}>
                  <option value="concert">Concert</option>
                  <option value="conference">Conference</option>
                  <option value="sports">Sports</option>
                  <option value="theatre">Theatre</option>
                </select>
              </div>
              <div className="form-group">
                <label>Starts At</label>
                <input type="datetime-local" value={formData.starts_at} onChange={(e) => setFormData({ ...formData, starts_at: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Ticket Price</label>
                <input type="number" value={formData.ticket_price} onChange={(e) => setFormData({ ...formData, ticket_price: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Total Seats</label>
                <input type="number" value={formData.total_seats} onChange={(e) => setFormData({ ...formData, total_seats: e.target.value })} required />
              </div>
              <button type="submit">Create Event</button>
              <button type="button" onClick={() => setShowCreateModal(false)}>Cancel</button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && selectedEvent && (
        <div className="modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Edit Event</h2>
            <form onSubmit={handleUpdate}>
              <div className="form-group">
                <label>Event Code</label>
                <input type="text" value={formData.event_code || selectedEvent.event_code} onChange={(e) => setFormData({ ...formData, event_code: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Name</label>
                <input type="text" value={formData.name || selectedEvent.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Venue</label>
                <input type="text" value={formData.venue || selectedEvent.venue} onChange={(e) => setFormData({ ...formData, venue: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Category</label>
                <select value={formData.category || selectedEvent.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })}>
                  <option value="concert">Concert</option>
                  <option value="conference">Conference</option>
                  <option value="sports">Sports</option>
                  <option value="theatre">Theatre</option>
                </select>
              </div>
              <div className="form-group">
                <label>Starts At</label>
                <input type="datetime-local" value={formData.starts_at || new Date(selectedEvent.starts_at).toISOString().slice(0, 16)} onChange={(e) => setFormData({ ...formData, starts_at: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Ticket Price</label>
                <input type="number" value={formData.ticket_price || selectedEvent.ticket_price} onChange={(e) => setFormData({ ...formData, ticket_price: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Total Seats</label>
                <input type="number" value={formData.total_seats || selectedEvent.total_seats} onChange={(e) => setFormData({ ...formData, total_seats: e.target.value })} required />
              </div>
              <button type="submit">Update Event</button>
              <button type="button" onClick={() => setShowEditModal(false)}>Cancel</button>
            </form>
          </div>
        </div>
      )}

      {/* Add Seats Modal */}
      {showAddSeatsModal && selectedEvent && (
        <div className="modal-overlay" onClick={() => setShowAddSeatsModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add Seats - {selectedEvent.name}</h2>
            <form onSubmit={handleAddSeats}>
              <div className="form-group">
                <label>Number of seats to add</label>
                <input type="number" value={addSeatsValue} onChange={(e) => setAddSeatsValue(e.target.value)} required />
              </div>
              <button type="submit">Add Seats</button>
              <button type="button" onClick={() => setShowAddSeatsModal(false)}>Cancel</button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}