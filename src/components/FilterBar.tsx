import type { Project } from '../types'
import './FilterBar.css'

export const SEARCH_ID = 'flowboard-search'

interface Props {
  projects: Project[]
  query: string
  onQuery: (q: string) => void
  lane: string // 'all' | 'none' | lane id
  onLane: (lane: string) => void
  /** Number of cards matching the search (null when not searching); announced to screen readers. */
  resultCount: number | null
}

export default function FilterBar({ projects, query, onQuery, lane, onLane, resultCount }: Props) {
  const chips = [
    { key: 'all', label: 'All lanes', color: 'none' },
    ...projects.map((p) => ({ key: p.id, label: p.name, color: p.color })),
    ...(projects.length > 0 ? [{ key: 'none', label: 'No lane', color: 'none' }] : []),
  ]

  return (
    <div className="filter-bar" role="search" aria-label="Filter cards">
      <p className="sr-only" role="status" aria-live="polite">
        {resultCount === null ? '' : `${resultCount} ${resultCount === 1 ? 'card matches' : 'cards match'} your search.`}
      </p>
      <div className="filter-search">
        <input
          id={SEARCH_ID}
          type="search"
          value={query}
          placeholder="Search cards…  ( / )"
          aria-label="Search cards"
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onQuery('')
              e.currentTarget.blur()
            }
          }}
        />
        {query && (
          <button type="button" className="filter-clear" onClick={() => onQuery('')} aria-label="Clear search">
            ×
          </button>
        )}
      </div>
      {projects.length > 0 && (
        <div className="filter-chips" role="group" aria-label="Show lane">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              className="filter-chip"
              aria-pressed={lane === c.key}
              style={{ ['--lane' as string]: `var(--lane-${c.color})` }}
              onClick={() => onLane(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
