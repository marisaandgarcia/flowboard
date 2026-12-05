import type { CardData, Project, Status } from '../types'
import { useDropZone } from '../useDropZone'
import Card from './Card'
import './LaneGrid.css'

type MoveFn = (id: string, status: Status, projectId?: string | null) => void

interface Props {
  cards: CardData[] // ideas + next only
  projects: Project[]
  projectById: Map<string, Project>
  onOpen: (card: CardData) => void
  onMove: MoveFn
  onUnlane: (id: string) => void
}

const LANE_COLUMNS: { status: Status; label: string; hint: string }[] = [
  { status: 'next', label: '🚀 Up next', hint: 'Ready when you are. Pull one into Today.' },
  { status: 'ideas', label: '💡 Idea parking lot', hint: 'Safe here. No pressure to act.' },
]

export default function LaneGrid({ cards, projects, projectById, onOpen, onMove, onUnlane }: Props) {
  const lanes: { id: string | null; name: string; color: string }[] = [
    ...projects.map((p) => ({ id: p.id, name: p.name, color: p.color })),
    { id: null, name: 'No lane', color: 'none' },
  ]

  return (
    <section className="lanes" aria-label="Lanes">
      <div className="lanes-row lanes-row--head">
        <div className="lanes-corner" />
        {LANE_COLUMNS.map((col) => (
          <div key={col.status} className="lanes-colhead">
            <h2>{col.label}</h2>
            <p>{col.hint}</p>
          </div>
        ))}
      </div>

      {lanes.map((lane) => {
        const laneCards = cards.filter((c) => c.projectId === lane.id)
        // Hide the empty "No lane" row once lanes exist, to keep the board calm.
        if (lane.id === null && laneCards.length === 0 && projects.length > 0) {
          return <EmptyNoLane key="none" onUnlane={onUnlane} />
        }
        return (
          <div
            key={lane.id ?? 'none'}
            className="lanes-row"
            style={{ ['--lane' as string]: `var(--lane-${lane.color})` }}
          >
            <div className="lane-label">
              <span className="lane-dot" aria-hidden="true" />
              <span className="lane-name">{lane.name}</span>
              <span className="lane-count">
                {laneCards.length} {laneCards.length === 1 ? 'card' : 'cards'}
              </span>
            </div>
            {LANE_COLUMNS.map((col) => (
              <LaneCell
                key={col.status}
                status={col.status}
                laneId={lane.id}
                laneName={lane.name}
                cards={laneCards.filter((c) => c.status === col.status)}
                projectById={projectById}
                onOpen={onOpen}
                onMove={onMove}
              />
            ))}
          </div>
        )
      })}
    </section>
  )
}

function LaneCell({
  status,
  laneId,
  laneName,
  cards,
  projectById,
  onOpen,
  onMove,
}: {
  status: Status
  laneId: string | null
  laneName: string
  cards: CardData[]
  projectById: Map<string, Project>
  onOpen: (card: CardData) => void
  onMove: MoveFn
}) {
  const drop = useDropZone((id) => onMove(id, status, laneId))
  return (
    <div
      className={`lane-cell lane-cell--${status}${drop.over ? ' drag-over' : ''}`}
      aria-label={`${laneName}, ${status === 'ideas' ? 'ideas' : 'up next'}`}
      {...drop.props}
    >
      {cards.map((card) => (
        <Card
          key={card.id}
          card={card}
          project={card.projectId ? projectById.get(card.projectId) : undefined}
          onOpen={onOpen}
          onMove={onMove}
        />
      ))}
    </div>
  )
}

// A slim drop target so cards can still be moved out of a lane.
function EmptyNoLane({ onUnlane }: { onUnlane: (id: string) => void }) {
  const drop = useDropZone(onUnlane)
  return (
    <div className={`lanes-nolane${drop.over ? ' drag-over' : ''}`} {...drop.props}>
      Drop here to take a card out of its lane
    </div>
  )
}
