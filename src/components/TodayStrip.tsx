import { TODAY_MAX } from '../types'
import type { CardData, Project, Status } from '../types'
import { useDropZone } from '../useDropZone'
import { Button } from '../ui'
import Card from './Card'
import './TodayStrip.css'

interface Props {
  cards: CardData[]
  projectById: Map<string, Project>
  onOpen: (card: CardData) => void
  onMove: (id: string, status: Status) => void
  onPick: () => void
  onReorder?: (draggedId: string, targetId: string) => void
}

export default function TodayStrip({ cards, projectById, onOpen, onMove, onPick, onReorder }: Props) {
  const drop = useDropZone((id) => onMove(id, 'today'))
  const empty = TODAY_MAX - cards.length

  return (
    <section className={`today${drop.over ? ' drag-over' : ''}`} aria-labelledby="today-title" {...drop.props}>
      <header className="section-head">
        <div>
          <h2 id="today-title">Today</h2>
          <p className="section-sub">
            {cards.length === 0
              ? 'Pick up to three. That’s a full day.'
              : cards.length < TODAY_MAX
                ? `${cards.length} of ${TODAY_MAX}. Room for ${empty} more, or just finish these.`
                : 'Full. Finish one before adding more.'}
          </p>
        </div>
        <Button variant="strong" onClick={onPick}>
          🎯 What should I do?
        </Button>
      </header>

      <div className="today-slots">
        {cards.map((card) => (
          <Card
            key={card.id}
            card={card}
            project={card.projectId ? projectById.get(card.projectId) : undefined}
            onOpen={onOpen}
            onMove={onMove}
            onDropOn={onReorder}
            large
          />
        ))}
        {Array.from({ length: Math.max(0, empty) }, (_, i) => (
          <div className="today-slot" key={i}>
            {i === 0 ? 'Drag a task here, or tap “What should I do?”' : 'Open slot'}
          </div>
        ))}
      </div>
    </section>
  )
}
