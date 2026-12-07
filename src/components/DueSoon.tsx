import type { CardData, Project, Status } from '../types'
import { daysUntil, dueLabel } from '../dates'
import './DueSoon.css'

interface Props {
  cards: CardData[] // every card; this component picks the ones with a date coming up
  projectById: Map<string, Project>
  onOpen: (card: CardData) => void
  onMove: (id: string, status: Status) => void
}

const WINDOW_DAYS = 7

/** A calm heads-up for dated tasks that aren't in Today yet. Past dates read plainly, never as "overdue". */
export default function DueSoon({ cards, projectById, onOpen, onMove }: Props) {
  const upcoming = cards
    .filter((c) => c.status !== 'done' && c.status !== 'today' && c.dueDate)
    .map((c) => ({ card: c, days: daysUntil(c.dueDate) }))
    .filter((x): x is { card: CardData; days: number } => x.days !== null && x.days <= WINDOW_DAYS)
    .sort((a, b) => a.days - b.days)
    .slice(0, 5)

  if (upcoming.length === 0) return null

  return (
    <section className="due-soon" aria-label="Coming up">
      <h2>On the horizon</h2>
      <ul>
        {upcoming.map(({ card }) => {
          const p = card.projectId ? projectById.get(card.projectId) : undefined
          return (
            <li key={card.id} style={{ ['--lane' as string]: `var(--lane-${p?.color ?? 'none'})` }}>
              <button type="button" className="due-soon__chip" onClick={() => onOpen(card)}>
                <strong>{card.title}</strong>
                <span>{dueLabel(card.dueDate)}</span>
                {/* The lane shows as the pill's colour; screen readers still hear its name. */}
                {p && <span className="sr-only">, lane {p.name}</span>}
              </button>
              <button
                type="button"
                className="due-soon__today"
                onClick={() => onMove(card.id, 'today')}
                aria-label={`+ Today: ${card.title}`}
              >
                + Today
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
