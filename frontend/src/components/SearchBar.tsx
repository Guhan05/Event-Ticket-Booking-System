import { useState } from 'react'
import { EVENT_CATEGORIES, EVENT_SORTS, EMPTY_FILTERS } from '@/types'
import type { EventFilters, EventSort } from '@/types'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'

interface SearchBarProps {
  value: EventFilters
  /** Called with the complete filter set when the user applies the search. */
  onApply: (filters: EventFilters) => void
  /** Called when the user clears every filter. */
  onReset: () => void
  resultCount?: number
}

const SORT_LABELS: Record<EventSort, string> = {
  starts_at_asc: 'Start date (earliest first)',
  starts_at_desc: 'Start date (latest first)',
  price_asc: 'Ticket price (low to high)',
  price_desc: 'Ticket price (high to low)',
  name_asc: 'Name (A-Z)',
  name_desc: 'Name (Z-A)',
}

export function SearchBar({ value, onApply, onReset, resultCount }: SearchBarProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<EventFilters>(value)
  // Derived-from-props sync (React's "adjust state during render" pattern) so a
  // reset from the parent updates the inputs without an effect.
  const [syncedValue, setSyncedValue] = useState<EventFilters>(value)
  if (value !== syncedValue) {
    setSyncedValue(value)
    setDraft(value)
  }

  const update = <K extends keyof EventFilters>(key: K, next: EventFilters[K]) => {
    setDraft((current) => ({ ...current, [key]: next }))
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onApply(draft)
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <Input
            label="Search events"
            type="search"
            name="name"
            placeholder="Event name or keyword"
            value={draft.name}
            onChange={(e) => update('name', e.target.value)}
          />
        </div>
        <div className="sm:w-56">
          <Select
            label="Sort by"
            value={draft.sort}
            onChange={(e) => update('sort', e.target.value as EventSort)}
          >
            {EVENT_SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {SORT_LABELS[sort]}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex gap-2">
          <Button type="submit">Search</Button>
          <Button type="button" variant="secondary" onClick={() => setOpen((v) => !v)}>
            {open ? 'Fewer filters' : 'Filters'}
          </Button>
        </div>
      </form>

      {open && (
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Venue"
            value={draft.venue}
            placeholder="Any venue"
            onChange={(e) => update('venue', e.target.value)}
          />
          <Select
            label="Category"
            value={draft.category}
            onChange={(e) => update('category', e.target.value)}
          >
            <option value="">Any category</option>
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category[0].toUpperCase() + category.slice(1)}
              </option>
            ))}
          </Select>
          <Input
            label="From"
            type="date"
            value={draft.date_from}
            onChange={(e) => update('date_from', e.target.value)}
          />
          <Input
            label="To"
            type="date"
            value={draft.date_to}
            onChange={(e) => update('date_to', e.target.value)}
          />
          <Input
            label="Min price"
            type="number"
            min="0"
            step="0.01"
            value={draft.min_price}
            onChange={(e) => update('min_price', e.target.value)}
          />
          <Input
            label="Max price"
            type="number"
            min="0"
            step="0.01"
            value={draft.max_price}
            onChange={(e) => update('max_price', e.target.value)}
          />
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {typeof resultCount === 'number'
            ? `${resultCount} event${resultCount === 1 ? '' : 's'} match your filters`
            : 'Search by name, then refine with filters.'}
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setDraft(EMPTY_FILTERS)
            onReset()
          }}
        >
          Reset filters
        </Button>
      </div>
    </section>
  )
}