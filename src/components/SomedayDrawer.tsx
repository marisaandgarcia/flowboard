import { STALE_DAYS } from '../types'
import type { CardData, Project, Status } from '../types'
import { useDropZone } from '../useDropZone'
import Card from './Card'
import './SomedayDrawer.css'

interface Props {
  cards: CardData[]
  projectById: Map<string, Project>
  open: boolean
  onToggle: () => void
  onOpen: (card: CardData) => void
  onMove: (id: string, status: Status) => void
}

export default function SomedayDrawer({ cards, projectById, open, onToggle, onOpen, onMove }: Props) {
  const drop = useDropZone((id) => onMove(id, 'someday'))

  return (
    <section className={`someday${drop.over ? ' drag-over' : ''}`} {...drop.props}>
      <h2 className="someday-heading">
        <button type="button" className="someday-toggle" aria-expanded={open} onClick={onToggle}>
          <span aria-hidden="true">{open ? '▾' : '▸'}</span> Someday <span className="lane-count">{cards.length}</span>
          <span className="someday-note">
            Resting, not forgotten. Tasks land here after {STALE_DAYS} days untouched.
          </span>
        </button>
      </h2>
      {open && (
        <div className="someday-body">
          {cards.length === 0 ? (
            <p className="muted">Nothing here. Drag a card in when you want it out of the way.</p>
          ) : (
            cards.map((card) => (
              <Card
                key={card.id}
                card={card}
                project={card.projectId ? projectById.get(card.projectId) : undefined}
                onOpen={onOpen}
                onMove={onMove}
              />
            ))
          )}
        </div>
      )}
    </section>
  )
}
