import { useState } from 'react'

interface SearchBarProps {
  value: any
  onChange: (value: any) => void
  onSearch: () => void
}

export function SearchBar({ value, onChange, onSearch }: SearchBarProps) {
  const [showFilters, setShowFilters] = useState(false)

  return (
    <div className="search-bar">
      <button
        onClick={() => setShowFilters(!showFilters)}
        className="filter-toggle"
      >
        {showFilters ? '◁ Filters' : '▷ Filters'}
      </button>
      {showFilters && (
        <div className="filters-panel">
          <div className="filter-group">
            <label>Name</label>
            <input
              type="text"
              placeholder="Event name"
              value={value.name || ''}
              onChange={(e) => onChange({ ...value, name: e.target.value })}
            />
          </div>
          <div className="filter-group">
            <label>Venue</label>
            <input
              type="text"
              placeholder="Venue"
              value={value.venue || ''}
              onChange={(e) => onChange({ ...value, venue: e.target.value })}
            />
          </div>
          <div className="filter-group">
            <label>Category</label>
            <select
              value={value.category || ''}
              onChange={(e) => onChange({ ...value, category: e.target.value })}
            >
              <option value="">Any</option>
              <option value="concert">Concert</option>
              <option value="conference">Conference</option>
              <option value="sports">Sports</option>
              <option value="theatre">Theatre</option>
            </select>
          </div>
          <div className="filter-group">
            <label>Date from</label>
            <input
              type="datetime-local"
              value={value.date_from || ''}
              onChange={(e) => onChange({ ...value, date_from: e.target.value })}
            />
          </div>
          <div className="filter-group">
            <label>Date to</label>
            <input
              type="datetime-local"
              value={value.date_to || ''}
              onChange={(e) => onChange({ ...value, date_to: e.target.value })}
            />
          </div>
          <div className="filter-group">
            <label>Min price</label>
            <input
              type="number"
              value={value.min_price || ''}
              onChange={(e) => onChange({ ...value, min_price: e.target.value })}
            />
          </div>
          <div className="filter-group">
            <label>Max price</label>
            <input
              type="number"
              value={value.max_price || ''}
              onChange={(e) => onChange({ ...value, max_price: e.target.value })}
            />
          </div>
          <div className="filter-actions">
            <button onClick={onSearch}>Search</button>
            <button onClick={() => {
              onChange({
                name: '', venue: '', category: '', date_from: '', date_to: '',
                min_price: '', max_price: ''
              })
              onSearch()
            }}>Clear</button>
          </div>
        </div>
      )}
    </div>
  )
}