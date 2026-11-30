import { useState } from 'react'
import { Search, X } from 'lucide-react'

export function GooeyInput({
  value,
  onChange,
  onClear,
}: {
  value: string
  onChange: (value: string) => void
  onClear: () => void
}) {
  const [focused, setFocused] = useState(false)

  return (
    <div className={`gooey-input ${focused || value ? 'is-open' : ''}`}>
      <svg className="gooey-filter" aria-hidden="true">
        <filter id="shivora-gooey">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
          <feColorMatrix
            in="blur"
            mode="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
            result="goo"
          />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </svg>
      <Search size={17} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Find a starting point"
        aria-label="Filter conversation starters"
      />
      {value && (
        <button type="button" onClick={onClear} aria-label="Clear starter search">
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
