import { useState } from 'react'
import type { DragEvent, MouseEvent } from 'react'
import { ENERGIES, STATUSES, STATUS_LABELS } from '../types'
import type { CardData, Project, Status } from '../types'
import { imageUrl } from '../supabase'
import { daysUntil, dueLabel } from '../dates'
import { Button, EffortTag } from '../ui'
import './Card.css'

interface Props {
  card: CardData
  project: Project | undefined
  onOpen: (card: CardData) => void
  onMove: (id: string, status: Status) => void
  large?: boolean
  /** When set, dropping another card on this one places it just before this card. */
  onDropOn?: (draggedId: string, targetId: string) => void
}

export default function Card({ card, project, onOpen, onMove, large, onDropOn }: Props) {
  const [before, setBefore] = useState(false)
  const energy = ENERGIES.find((e) => e.id === card.energy)
  const due = card.dueDate ? dueLabel(card.dueDate) : null
  const days = card.dueDate ? daysUntil(card.dueDate) : null
  const soon = days !== null && days >= 0 && days <= 1

  // Buttons inside the card shouldn't also open the editor.
  const act = (status: Status) => (e: MouseEvent) => {
    e.stopPropagation()
    onMove(card.id, status)
  }

  return (
    <article
      data-card-id={card.id}
      className={`card card--${card.status}${large ? ' card--large' : ''}${before ? ' card--before' : ''}`}
      style={{ ['--lane' as string]: `var(--lane-${project?.color ?? 'none'})` }}
      draggable
      tabIndex={0}
      aria-label={`${card.title}. Open to edit. Press T to move to Today, D to mark done.`}
      onClick={() => onOpen(card)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(card)
      }}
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
      <h3 className="card-title">{card.title}</h3>

      {(energy || card.effort || due) && (
        <div className="card-tags">
          {energy && (
            <span className="card-energy" title={energy.label}>
              {energy.icon} {large ? energy.label : ''}
            </span>
          )}
          {card.effort && <EffortTag size={card.effort} label={card.effort} />}
          {due && <span className={`card-due${soon ? ' soon' : ''}`}>{due}</span>}
        </div>
      )}

      {large && card.description && <p className="card-desc">{card.description}</p>}

      {card.images.length > 0 && (
        <div className="card-images">
          {card.images.slice(0, large ? 3 : 1).map((src) => (
            <img key={src} src={imageUrl(src)} alt="" draggable={false} />
          ))}
        </div>
      )}

      <div className="card-actions">
        {card.status === 'ideas' && (
          <Button size="small" onClick={act('next')}>
            Make it a task
          </Button>
        )}
        {(card.status === 'next' || card.status === 'someday') && (
          <Button size="small" onClick={act('today')}>
            + Today
          </Button>
        )}
        {card.status === 'someday' && (
          <Button size="small" onClick={act('next')}>
            Back to Up next
          </Button>
        )}
        {card.status === 'today' && (
          <>
            <Button variant="success" onClick={act('done')}>
              ✓ Done
            </Button>
            <Button size="small" onClick={act('next')}>
              Not today
            </Button>
          </>
        )}
        <select
          className="card-move"
          aria-label={`Move “${card.title}” to…`}
          value=""
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const status = e.target.value as Status
            if (status) onMove(card.id, status)
          }}
        >
          <option value="">Move to…</option>
          {STATUSES.filter((s) => s !== card.status).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>
    </article>
  )
}
