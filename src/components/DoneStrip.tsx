import type { CardData, Project, Status } from '../types'
import { useDropZone } from '../useDropZone'
import './DoneStrip.css'

interface Props {
  cards: CardData[] // done this week, newest first
  projectById: Map<string, Project>
  onOpen: (card: CardData) => void
  onMove: (id: string, status: Status) => void
}

export default function DoneStrip({ cards, projectById, onOpen, onMove }: Props) {
  const drop = useDropZone((id) => onMove(id, 'done'))

  return (
    <section
      className={`done-strip${drop.over ? ' drag-over' : ''}`}
      aria-label="Done this week"
      {...drop.props}
    >
      <span className="done-count">
        <strong>{cards.length}</strong> done this week
        {cards.length >= 5 ? ' 🔥' : cards.length > 0 ? ' 🎉' : ''}
      </span>
      {cards.length === 0 ? (
        <span className="done-empty">Your wins will show up here. Drop a card to mark it done.</span>
      ) : (
        <ul className="done-list">
          {cards.map((c) => {
            const p = c.projectId ? projectById.get(c.projectId) : undefined
            return (
              <li key={c.id}>
                <button
                  type="button"
                  className="done-chip"
                  style={{ ['--lane' as string]: `var(--lane-${p?.color ?? 'none'})` }}
                  onClick={() => onOpen(c)}
                  title="Open (you can move it back if it isn't really done)"
                >
                  ✓ {c.title}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
