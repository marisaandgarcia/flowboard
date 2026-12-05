import { useState } from 'react'
import { ENERGIES, TODAY_MAX } from '../types'
import type { CardData, Energy, Project } from '../types'
import { daysUntil } from '../dates'
import { Button, EffortTag } from '../ui'
import Modal from './Modal'
import './PickModal.css'

interface Props {
  today: CardData[]
  upNext: CardData[]
  projectById: Map<string, Project>
  onStart: (card: CardData) => void // moves an Up next card into Today
  onClose: () => void
}

function fits(card: CardData, energy: Energy): boolean {
  if (energy === 'low') return card.energy === 'low' || card.effort === 'XS' || card.effort === 'S'
  return card.energy !== 'low'
}

/** Picks one card: anything due within 2 days first, otherwise a random good fit. */
function choose(pool: CardData[], energy: Energy, skip: Set<string>): { card: CardData; exact: boolean } | null {
  const fresh = pool.filter((c) => !skip.has(c.id))
  const candidates = fresh.length > 0 ? fresh : pool
  if (candidates.length === 0) return null
  const matching = candidates.filter((c) => fits(c, energy))
  const list = matching.length > 0 ? matching : candidates
  const urgent = list
    .map((c) => ({ c, d: c.dueDate ? daysUntil(c.dueDate) : null }))
    .filter((x): x is { c: CardData; d: number } => x.d !== null && x.d <= 2)
    .sort((a, b) => a.d - b.d)
  const card = urgent[0]?.c ?? list[Math.floor(Math.random() * list.length)]
  return { card, exact: matching.length > 0 }
}

export default function PickModal({ today, upNext, projectById, onStart, onClose }: Props) {
  const [energy, setEnergy] = useState<Energy | null>(null)
  const [pick, setPick] = useState<{ card: CardData; exact: boolean } | null>(null)
  const [seen, setSeen] = useState<Set<string>>(new Set())

  // If Today already has tasks, the best next step is one of those.
  const fromToday = today.length > 0
  const pool = fromToday ? today : upNext
  const todayFull = today.length >= TODAY_MAX

  const pickFor = (en: Energy, skip: Set<string>) => {
    setEnergy(en)
    const next = choose(pool, en, skip)
    setPick(next)
    if (next) setSeen(new Set(skip).add(next.card.id))
  }

  if (pool.length === 0) {
    return (
      <Modal title="What should I do?" onClose={onClose}>
        <p>Up next is empty, so there's nothing to pick yet.</p>
        <p className="field-hint">Add a task in the box at the top, or turn one of your ideas into a task.</p>
        <div className="modal-actions">
          <Button variant="primary" onClick={onClose}>
            Got it
          </Button>
        </div>
      </Modal>
    )
  }

  if (!energy || !pick) {
    return (
      <Modal title="What should I do?" onClose={onClose}>
        <p>How's your energy right now?</p>
        <div className="pick-energy">
          {ENERGIES.map((en) => (
            <button key={en.id} type="button" className="pick-energy__btn" onClick={() => pickFor(en.id, seen)}>
              <span className="pick-energy__icon">{en.icon}</span>
              {en.id === 'high' ? 'Ready to focus' : 'Running low'}
            </button>
          ))}
        </div>
      </Modal>
    )
  }

  const { card, exact } = pick
  const project = card.projectId ? projectById.get(card.projectId) : undefined
  const en = ENERGIES.find((e) => e.id === card.energy)

  return (
    <Modal title="Start with this one" onClose={onClose}>
      <div className="pick-card" style={{ ['--lane' as string]: `var(--lane-${project?.color ?? 'none'})` }}>
        {project && <span className="card-lane">{project.name}</span>}
        <p className="pick-card__title">{card.title}</p>
        <div className="card-tags">
          {en && <span className="card-energy">{en.icon} {en.label}</span>}
          {card.effort && <EffortTag size={card.effort} label={card.effort} />}
        </div>
      </div>
      {!exact && <p className="field-hint">Nothing matched your energy exactly, but this is a good bet.</p>}
      {fromToday && <p className="field-hint">It's already in Today. Just start the first small step.</p>}

      <div className="modal-actions">
        <Button variant="ghost" className="spacer" onClick={onClose}>
          Not now
        </Button>
        {pool.length > 1 && <Button onClick={() => pickFor(energy, seen)}>Show me another</Button>}
        {fromToday ? (
          <Button variant="primary" onClick={onClose}>
            On it
          </Button>
        ) : (
          <Button variant="primary" disabled={todayFull} onClick={() => onStart(card)}>
            Put it in Today
          </Button>
        )}
      </div>
    </Modal>
  )
}
