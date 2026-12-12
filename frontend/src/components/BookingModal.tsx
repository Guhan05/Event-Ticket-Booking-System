import { useState } from 'react'
import { useAuth } from '../context/AuthContext'

interface BookingModalProps {
  eventId: string
  seatsAvailable: number
  onClose: () => void
  onComplete: () => void
}

export function BookingModal({ eventId, seatsAvailable, onClose, onComplete }: BookingModalProps) {
  const [quantity, setQuantity] = useState(1)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { api } = useAuth()

  const maxQuantity = Math.min(seatsAvailable, 10000)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setIsLoading(true)

    try {
      await api.post(`/api/events/${eventId}/book`, { tickets: quantity })
      setIsLoading(false)
      onClose()
      onComplete()
    } catch (err: unknown) {
      const apiErr = err as { message?: string; code?: string }
      setError(apiErr.message || 'Booking failed')
      setIsLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Book Tickets</h2>
        {error && <div className="error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Number of tickets</label>
            <input
              type="number"
              value={quantity}
              min={1}
              max={maxQuantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(maxQuantity, parseInt(e.target.value) || 1)))}
              required
            />
            <span>Max: {maxQuantity}</span>
          </div>
          <button type="submit" disabled={isLoading}>
            {isLoading ? 'Booking...' : 'Confirm booking'}
          </button>
        </form>
        <button type="button" onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}