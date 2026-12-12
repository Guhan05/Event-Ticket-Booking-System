import type { EventFilters } from '@/types'

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/**
 * Convert a filter value into a backend-compatible ISO datetime.
 * `datetime-local` and `date` inputs produce naive values which the API now
 * treats as UTC.
 */
function toIso(value: string, endOfDay: boolean): string | undefined {
  if (!value) return undefined
  if (DATE_ONLY.test(value)) {
    return endOfDay ? `${value}T23:59:59` : `${value}T00:00:00`
  }
  return new Date(value).toISOString()
}

/** Build the query string for GET /api/events/search. */
export function buildSearchQuery(
  filters: EventFilters,
  pagination: { limit: number; offset: number },
): string {
  const params = new URLSearchParams()
  if (filters.name.trim()) params.set('name', filters.name.trim())
  if (filters.venue.trim()) params.set('venue', filters.venue.trim())
  if (filters.category) params.set('category', filters.category)
  const dateFrom = toIso(filters.date_from, false)
  if (dateFrom) params.set('date_from', dateFrom)
  const dateTo = toIso(filters.date_to, true)
  if (dateTo) params.set('date_to', dateTo)
  if (filters.min_price) params.set('min_price', filters.min_price)
  if (filters.max_price) params.set('max_price', filters.max_price)
  if (filters.sort) params.set('sort', filters.sort)
  params.set('limit', String(pagination.limit))
  params.set('offset', String(pagination.offset))
  return params.toString()
}