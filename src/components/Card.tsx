import { useId, useState } from 'react'
import type { DragEvent, MouseEvent } from 'react'
import { ENERGIES, STATUSES, STATUS_LABELS } from '../types'
import type { CardData, Project, Status } from '../types'
import { daysUntil, dueLabel } from '../dates'
import { Button, EffortTag, Emoji } from '../ui'
import SignedImage from './SignedImage'
import './Card.css'

interface Props {
  card: CardData
  project: Project | undefined
  onOpen: (card: CardData) => void
  onMove: (id: string, status: Status) => void
  large?: boolean
  /** Cards in a lane sit under the lane's own heading, so they use one level lower. */
  headingLevel?: 3 | 4
  /** When set, dropping another card on this one places it just before this card. */
  onDropOn?: (draggedId: string, targetId: string) => void
  /** Keyboard- and touch-friendly alternative to dragging a card to reorder it within its list. */
  nudge?: { canUp: boolean; canDown: boolean; onNudge: (dir: -1 | 1) => void }
}

const NUDGE_UP = '__up'
const NUDGE_DOWN = '__down'

export default function Card({ card, project, onOpen, onMove, large, headingLevel = 3, onDropOn, nudge }: Props) {
  const Heading = `h${headingLevel}` as 'h3' | 'h4'
  const [before, setBefore] = useState(false)
  const titleId = useId()
  const energy = ENERGIES.find((e) => e.id === card.energy)
  const due = card.dueDate ? dueLabel(card.dueDate) : null
  const days = card.dueDate ? daysUntil(card.dueDate) : null
  const soon = days !== null && days >= 0 && days <= 1

  const act = (status: Status) => (e: MouseEvent) => {
    e.stopPropagation()
    onMove(card.id, status)
  }
  // Repeated button labels ("+ Today" on every card) get the card's title as hidden context.
  const about = <span className="sr-only">: {card.title}</span>

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- drag and drop is a pointer shortcut; the card's Move to… menu does the same for keyboard and touch
    <article
      data-card-id={card.id}
      className={`card card--${card.status}${large ? ' card--large' : ''}${before ? ' card--before' : ''}`}
      style={{ ['--lane' as string]: `var(--lane-${project?.color ?? 'none'})` }}
      draggable
      aria-labelledby={titleId}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', card.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      onDragOver={
        onDropOn
          ? (e: DragEvent) => {
              e.preventDefault()
              e.stopPropagation()
              e.dataTransfer.dropEffect = 'move'
              if (!before) setBefore(true)
            }
          : undefined
      }
      onDragLeave={onDropOn ? () => setBefore(false) : undefined}
      onDrop={
        onDropOn
          ? (e: DragEvent) => {
              e.preventDefault()
              e.stopPropagation()
              setBefore(false)
              const id = e.dataTransfer.getData('text/plain')
              if (id && id !== card.id) onDropOn(id, card.id)
            }
          : undefined
      }
    >
      {large && project && <span className="card-lane">{project.name}</span>}
      {/* The title is a real button: it opens the editor, it's the card's one tab stop, and its
          ::after stretches over the card so a click anywhere on the card still opens it. */}
      <Heading className="card-title">
        <button type="button" id={titleId} className="card-title-btn" onClick={() => onOpen(card)}>
          {card.title}
        </button>
      </Heading>

      {(energy || card.effort || due) && (
        <div className="card-tags">
          {energy && (
            <span className="card-energy" title={energy.label}>
              <Emoji>{energy.icon}</Emoji>
              {large ? ` ${energy.label}` : <span className="sr-only">{energy.label}</span>}
            </span>
          )}
          {card.effort && <EffortTag size={card.effort} label={card.effort} />}
          {due && <span className={`card-due${soon ? ' soon' : ''}`}>{due}</span>}
        </div>
      )}

      {large && card.description && <p className="card-desc">{card.description}</p>}

      {card.images.length > 0 && (
        <div className="card-images">
          {card.images.slice(0, large ? 3 : 1).map((src, i) => (
            <SignedImage key={src} path={src} alt={`Attachment ${i + 1} of ${card.title}`} draggable={false} />
          ))}
        </div>
      )}

      <div className="card-actions">
        {card.status === 'ideas' && (
          <Button size="small" onClick={act('next')}>
            Make it a task{about}
          </Button>
        )}
        {(card.status === 'next' || card.status === 'someday') && (
          <Button size="small" onClick={act('today')}>
            + Today{about}
          </Button>
        )}
        {card.status === 'someday' && (
          <Button size="small" onClick={act('next')}>
            Back to Up next{about}
          </Button>
        )}
        {card.status === 'today' && (
          <>
            <Button variant="success" onClick={act('done')}>
              <Emoji>✓ </Emoji>Done{about}
            </Button>
            <Button size="small" onClick={act('next')}>
              Not today{about}
            </Button>
          </>
        )}
        <select
          className="card-move"
          aria-label={`Move “${card.title}” to…`}
          value=""
          onChange={(e) => {
            const v = e.target.value
            if (v === NUDGE_UP) nudge?.onNudge(-1)
            else if (v === NUDGE_DOWN) nudge?.onNudge(1)
            else if (v) onMove(card.id, v as Status)
          }}
        >
          <option value="">Move to…</option>
          {STATUSES.filter((s) => s !== card.status).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
          {nudge && (
            <optgroup label="Order in this list">
              <option value={NUDGE_UP} disabled={!nudge.canUp}>
                Move up in list
              </option>
              <option value={NUDGE_DOWN} disabled={!nudge.canDown}>
                Move down in list
              </option>
            </optgroup>
          )}
        </select>
      </div>
    </article>
  )
}
