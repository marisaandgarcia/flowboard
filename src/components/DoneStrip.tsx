import { useState } from 'react'
import type { CardData, Project, Status } from '../types'
import { useDropZone } from '../useDropZone'
import { Emoji } from '../ui'
import './DoneStrip.css'

interface Props {
  cards: CardData[] // done this week, newest first
  earlier: CardData[] // done before this week, newest first
  projectById: Map<string, Project>
  onOpen: (card: CardData) => void
  onMove: (id: string, status: Status) => void
}

function shortDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export default function DoneStrip({ cards, earlier, projectById, onOpen, onMove }: Props) {
  const drop = useDropZone((id) => onMove(id, 'done'))
  const [showEarlier, setShowEarlier] = useState(false)
  const shown = showEarlier ? [...cards, ...earlier] : cards

  return (
    <section
      className={`done-strip${drop.over ? ' drag-over' : ''}${showEarlier ? ' done-strip--open' : ''}`}
      aria-label="Done this week"
      {...drop.props}
    >
      <span className="done-count">
        <strong>{cards.length}</strong> done this week
        {cards.length >= 5 ? ' 🔥' : cards.length > 0 ? ' 🎉' : ''}
      </span>
      {shown.length === 0 ? (
        <span className="done-empty">Your wins will show up here. Drop a card to mark it done.</span>
      ) : (
        <ul className="done-list">
          {shown.map((c) => {
            const p = c.projectId ? projectById.get(c.projectId) : undefined
            const old = earlier.includes(c)
            return (
              <li key={c.id} className="done-item" style={{ ['--lane' as string]: `var(--lane-${p?.color ?? 'none'})` }}>
                <button
                  type="button"
                  className="done-chip"
                  onClick={() => onOpen(c)}
                  title={[p?.name, `completed ${shortDate(c.completedAt) || 'earlier'}`].filter(Boolean).join(' · ')}
                >
                  <Emoji>✓ </Emoji>
                  {c.title}
                  {old && <span className="done-when" aria-hidden="true"> · {shortDate(c.completedAt)}</span>}
                  <span className="sr-only">
                    {p ? `, lane ${p.name}` : ''}, completed {shortDate(c.completedAt) || 'earlier'}
                  </span>
                </button>
                <button
                  type="button"
                  className="done-undo"
                  onClick={() => onMove(c.id, 'next')}
                  aria-label={`Not done: move ${c.title} back to Up next`}
                  title="Not actually done? Back to Up next"
                >
                  ↩
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {earlier.length > 0 && (
        <button type="button" className="done-more" aria-expanded={showEarlier} onClick={() => setShowEarlier((v) => !v)}>
          {showEarlier ? 'Hide earlier' : `Earlier (${earlier.length})`}
        </button>
      )}
    </section>
  )
}
