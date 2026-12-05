import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { CardData, Project, Status } from '../types'
import { useDropZone } from '../useDropZone'
import { Emoji } from '../ui'
import Card from './Card'
import './LaneGrid.css'

type MoveFn = (id: string, status: Status, projectId?: string | null) => void
type AddFn = (input: { title: string; status: Status; projectId: string | null }) => void

interface Props {
  cards: CardData[] // ideas + next only, already filtered and ordered
  projects: Project[]
  projectById: Map<string, Project>
  /** 'all', 'none' (cards without a lane), or a lane id. */
  laneFilter: string
  /** While searching, lanes with nothing to show are hidden. */
  hideEmpty: boolean
  collapsed: Set<string>
  onToggleCollapse: (laneKey: string) => void
  onOpen: (card: CardData) => void
  onMove: MoveFn
  onUnlane: (id: string) => void
  onAdd: AddFn
  onReorder?: (draggedId: string, targetId: string) => void
  onNudge?: (id: string, dir: -1 | 1) => void
}

const LANE_COLUMNS: { status: Status; icon: string; label: string; hint: string; empty: string }[] = [
  { status: 'next', icon: '🚀', label: 'Up next', hint: 'Ready when you are. Pull one into Today.', empty: 'Nothing queued here yet.' },
  { status: 'ideas', icon: '💡', label: 'Idea parking lot', hint: 'Safe here. No pressure to act.', empty: 'No ideas parked here yet.' },
]

export default function LaneGrid({
  cards,
  projects,
  projectById,
  laneFilter,
  hideEmpty,
  collapsed,
  onToggleCollapse,
  onOpen,
  onMove,
  onUnlane,
  onAdd,
  onReorder,
  onNudge,
}: Props) {
  const allLanes: { id: string | null; name: string; color: string }[] = [
    ...projects.map((p) => ({ id: p.id, name: p.name, color: p.color })),
    { id: null, name: 'No lane', color: 'none' },
  ]
  const lanes = allLanes.filter((l) => {
    if (laneFilter === 'all') return true
    return laneFilter === 'none' ? l.id === null : l.id === laneFilter
  })

  const rows = lanes.filter((lane) => {
    const n = cards.filter((c) => c.projectId === lane.id).length
    return !(hideEmpty && n === 0)
  })

  return (
    <section className="lanes" aria-label="Lanes">
      <div className="lanes-row lanes-row--head">
        <div className="lanes-corner" />
        {LANE_COLUMNS.map((col) => (
          <div key={col.status} className="lanes-colhead">
            <h2>
              <Emoji>{col.icon} </Emoji>
              {col.label}
            </h2>
            <p>{col.hint}</p>
          </div>
        ))}
      </div>

      {hideEmpty && rows.length === 0 && <p className="muted lanes-none">No cards match your search.</p>}

      {rows.map((lane) => {
        const key = lane.id ?? 'none'
        const laneCards = cards.filter((c) => c.projectId === lane.id)
        // Hide the empty "No lane" row once lanes exist, to keep the board calm.
        if (lane.id === null && laneCards.length === 0 && projects.length > 0 && laneFilter === 'all') {
          return <EmptyNoLane key="none" onUnlane={onUnlane} />
        }
        const isCollapsed = collapsed.has(key)
        const laneStyle = { ['--lane' as string]: `var(--lane-${lane.color})` }
        const label = (
          <div className="lane-label">
            <span className="lane-dot" aria-hidden="true" />
            <h3 className="lane-heading">
              <span className="lane-name">{lane.name}</span>
            </h3>
            <span className="lane-count">
              {laneCards.length} {laneCards.length === 1 ? 'card' : 'cards'}
            </span>
            <button
              type="button"
              className="lane-toggle"
              aria-expanded={!isCollapsed}
              aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${lane.name}`}
              onClick={() => onToggleCollapse(key)}
            >
              {isCollapsed ? '▸ Show' : '▾ Hide'}
            </button>
          </div>
        )
        if (isCollapsed) {
          return (
            <CollapsedLane key={key} laneId={lane.id} style={laneStyle} onMove={onMove}>
              {label}
            </CollapsedLane>
          )
        }
        return (
          <div key={key} className="lanes-row" style={laneStyle}>
            {label}
            {LANE_COLUMNS.map((col) => (
              <LaneCell
                key={col.status}
                status={col.status}
                emptyText={col.empty}
                laneId={lane.id}
                laneName={lane.name}
                cards={laneCards.filter((c) => c.status === col.status)}
                projectById={projectById}
                onOpen={onOpen}
                onMove={onMove}
                onAdd={onAdd}
                onReorder={onReorder}
                onNudge={onNudge}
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
  emptyText,
  laneId,
  laneName,
  cards,
  projectById,
  onOpen,
  onMove,
  onAdd,
  onReorder,
  onNudge,
}: {
  status: Status
  emptyText: string
  laneId: string | null
  laneName: string
  cards: CardData[]
  projectById: Map<string, Project>
  onOpen: (card: CardData) => void
  onMove: MoveFn
  onAdd: AddFn
  onReorder?: (draggedId: string, targetId: string) => void
  onNudge?: (id: string, dir: -1 | 1) => void
}) {
  const drop = useDropZone((id) => onMove(id, status, laneId))
  return (
    <div
      className={`lane-cell lane-cell--${status}${drop.over ? ' drag-over' : ''}`}
      role="group"
      aria-label={`${laneName}, ${status === 'ideas' ? 'ideas' : 'up next'}`}
      {...drop.props}
    >
      {cards.map((card, i) => (
        <Card
          key={card.id}
          card={card}
          project={card.projectId ? projectById.get(card.projectId) : undefined}
          onOpen={onOpen}
          onMove={onMove}
          onDropOn={onReorder}
          headingLevel={4}
          nudge={onNudge && { canUp: i > 0, canDown: i < cards.length - 1, onNudge: (dir) => onNudge(card.id, dir) }}
        />
      ))}
      {cards.length === 0 && <p className="cell-empty">{emptyText} Drop a card here, or add one.</p>}
      <CellAdd status={status} laneName={laneName} onAdd={(title) => onAdd({ title, status, projectId: laneId })} />
    </div>
  )
}

// Add straight into one lane and column, without going back up to the main box.
function CellAdd({ status, laneName, onAdd }: { status: Status; laneName: string; onAdd: (title: string) => void }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const noun = status === 'ideas' ? 'idea' : 'task'

  if (!open) {
    return (
      <button type="button" className="cell-add" onClick={() => setOpen(true)} aria-label={`Add ${noun} to ${laneName}`}>
        + Add {noun}
      </button>
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    onAdd(t)
    setTitle('')
  }

  return (
    <form className="cell-add-form" onSubmit={submit}>
      <input
        autoFocus
        value={title}
        maxLength={200}
        placeholder={`New ${noun}… (Enter to add)`}
        aria-label={`New ${noun} in ${laneName}`}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            setOpen(false)
            setTitle('')
          }
        }}
        onBlur={() => {
          if (!title.trim()) setOpen(false)
        }}
      />
    </form>
  )
}

// A collapsed lane is a slim bar. Dropping a card on it puts the card in that lane's Up next.
function CollapsedLane({
  laneId,
  style,
  onMove,
  children,
}: {
  laneId: string | null
  style: Record<string, string>
  onMove: MoveFn
  children: ReactNode
}) {
  const drop = useDropZone((id) => onMove(id, 'next', laneId))
  return (
    <div className={`lanes-row lanes-row--collapsed${drop.over ? ' drag-over' : ''}`} style={style} {...drop.props}>
      {children}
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
