/** Types mirroring the FastAPI backend schemas (app/schemas/*). */

export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre'

export interface Event {
  id: string
  event_code: string
  name: string
  venue: string
  category: EventCategory
  /** ISO-8601 datetime */
  starts_at: string
  /** Serialized decimal string, e.g. "19.99" */
  ticket_price: string
  total_seats: number
  seats_available: number
  is_sold_out: boolean
  has_started: boolean
}

export interface Paginated<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export interface EventSummary {
  id: string
  event_code: string
  name: string
  venue: string
  category: EventCategory
  starts_at: string
  ticket_price: string
  total_seats: number
  seats_available: number
  is_sold_out: boolean
  has_started: boolean
}

export type BookingStatus = 'confirmed' | 'cancelled'

export interface Booking {
  id: string
  event_id: string
  user_id: string
  tickets: number
  ticket_price_at_booking: string
  total_price: string
  booking_time: string
  status: BookingStatus
  cancelled_at: string | null
  created_at: string
  updated_at: string
  /** Present on bookings/me and cancel responses. */
  event?: EventSummary
  /** True when the booking may still be cancelled. */
  can_cancel?: boolean
}

export interface User {
  id: string
  email: string
  full_name: string
  role: 'user' | 'admin'
  created_at: string
}

export interface LoginResponse {
  access_token: string
  token_type: string
  expires_in: number
}

export const EVENT_CATEGORIES: EventCategory[] = [
  'concert',
  'conference',
  'sports',
  'theatre',
]

/** Sort options supported by GET /api/events/search. */
export const EVENT_SORTS = [
  'starts_at_asc',
  'starts_at_desc',
  'price_asc',
  'price_desc',
  'name_asc',
  'name_desc',
] as const

export type EventSort = (typeof EVENT_SORTS)[number]

/** Filter values used by the events search bar. */
export interface EventFilters {
  name: string
  venue: string
  category: string
  date_from: string
  date_to: string
  min_price: string
  max_price: string
  sort: EventSort
}

export const EMPTY_FILTERS: EventFilters = {
  name: '',
  venue: '',
  category: '',
  date_from: '',
  date_to: '',
  min_price: '',
  max_price: '',
  sort: 'starts_at_asc',
}