import { useState } from 'react'
import { EFFORTS, ENERGIES, TODAY_MAX } from '../types'
import type { CardData, CardPatch, Energy, Project } from '../types'
import { daysUntil, dueLabel } from '../dates'
import { Button, EffortTag, Emoji } from '../ui'
import Modal from './Modal'
import './PickModal.css'

interface Props {
  today: CardData[]
  upNext: CardData[]
  projectById: Map<string, Project>
  onStart: (card: CardData) => void // moves an Up next card into Today
  onTag: (id: string, patch: CardPatch) => void // fill in energy / size without leaving the picker
  onClose: () => void
}

function fits(card: CardData, energy: Energy): boolean {
  if (energy === 'low') return card.energy === 'low' || card.effort === 'XS' || card.effort === 'S'
  return card.energy !== 'low'
}

/** Picks one card: anything due within 2 days first, otherwise a random good fit. */
type Pick = { card: CardData; exact: boolean; urgent: boolean }

function choose(pool: CardData[], energy: Energy, skip: Set<string>): Pick | null {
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
  return { card, exact: matching.length > 0, urgent: urgent.length > 0 && urgent[0].c === card }
}

export default function PickModal({ today, upNext, projectById, onStart, onTag, onClose }: Props) {
  const [energy, setEnergy] = useState<Energy | null>(null)
  const [pick, setPick] = useState<Pick | null>(null)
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
              <span className="pick-energy__icon" aria-hidden="true">
                {en.icon}
              </span>
              {en.id === 'high' ? 'Ready to focus' : 'Running low'}
              <span className="pick-energy__sub">
                {en.id === 'high' ? 'Any task is fair game' : 'Quick or low-energy tasks only'}
              </span>
            </button>
          ))}
        </div>
      </Modal>
    )
  }

  const { exact, urgent } = pick
  // Read the live card so energy / size tags added below show up straight away.
  const card = pool.find((c) => c.id === pick.card.id) ?? pick.card
  const project = card.projectId ? projectById.get(card.projectId) : undefined
  const en = ENERGIES.find((e) => e.id === card.energy)

  return (
    <Modal title="Start with this one" onClose={onClose}>
      <div className="pick-card" style={{ ['--lane' as string]: `var(--lane-${project?.color ?? 'none'})` }}>
        {project && <span className="card-lane">{project.name}</span>}
        <p className="pick-card__title">{card.title}</p>
        <div className="card-tags">
          {en && (
            <span className="card-energy">
              <Emoji>{en.icon} </Emoji>
              {en.label}
            </span>
          )}
          {card.effort && <EffortTag size={card.effort} label={card.effort} />}
        </div>
      </div>
      <p className="field-hint">
        {urgent && card.dueDate
          ? `Picked first because it's coming up: ${dueLabel(card.dueDate)?.toLowerCase()}.`
          : exact
            ? 'Picked at random from the tasks that suit your energy.'
            : 'Nothing matched your energy exactly, but this is a good bet.'}
      </p>
      {(!card.energy || !card.effort) && (
        <div className="pick-tag">
          <p className="field-hint">Tag this one so future picks fit better:</p>
          {!card.energy && (
            <div className="choice-row">
              {ENERGIES.map((e) => (
                <button key={e.id} type="button" className="choice" onClick={() => onTag(card.id, { energy: e.id })}>
                  <Emoji>{e.icon} </Emoji>
                  {e.label}
                </button>
              ))}
            </div>
          )}
          {!card.effort && (
            <div className="choice-row">
              {EFFORTS.map((e) => (
                <button key={e.id} type="button" className="choice" title={e.label} aria-label={e.label} onClick={() => onTag(card.id, { effort: e.id })}>
                  {e.id}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {fromToday && <p className="field-hint">It's already in Today. Just start the first small step.</p>}
      {pool.length === 1 && (
        <p className="field-hint">That's the only task in {fromToday ? 'Today' : 'Up next'}, so there's no other to show.</p>
      )}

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
