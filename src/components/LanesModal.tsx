import { useState } from 'react'
import type { FormEvent } from 'react'
import { LANE_COLORS } from '../types'
import type { LaneColor, Project } from '../types'
import { Button } from '../ui'
import Modal from './Modal'
import './LanesModal.css'

interface Props {
  projects: Project[]
  onAdd: (name: string, color: LaneColor) => void
  onUpdate: (id: string, patch: Partial<Pick<Project, 'name' | 'color'>>) => void
  onDelete: (id: string) => void
  onClose: () => void
}

function Swatches({ value, onChange, label }: { value: LaneColor; onChange: (c: LaneColor) => void; label: string }) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {LANE_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          className="swatch"
          style={{ background: `var(--lane-${c})` }}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  )
}

function LaneRow({ project, onUpdate, onDelete }: { project: Project } & Pick<Props, 'onUpdate' | 'onDelete'>) {
  const [name, setName] = useState(project.name)
  const [confirm, setConfirm] = useState(false)

  const commit = () => {
    const n = name.trim()
    if (n && n !== project.name) onUpdate(project.id, { name: n })
    else setName(project.name)
  }

  return (
    <li className="lane-edit" style={{ ['--lane' as string]: `var(--lane-${project.color})` }}>
      <input
        aria-label="Lane name"
        value={name}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          }
        }}
      />
      <Swatches value={project.color} label={`${project.name} color`} onChange={(color) => onUpdate(project.id, { color })} />
      <Button size="small" variant="danger" onClick={() => (confirm ? onDelete(project.id) : setConfirm(true))}>
        {confirm ? 'Sure? Cards stay' : 'Delete'}
      </Button>
    </li>
  )
}

export default function LanesModal({ projects, onAdd, onUpdate, onDelete, onClose }: Props) {
  const unused = LANE_COLORS.find((c) => !projects.some((p) => p.color === c)) ?? 'blue'
  const [name, setName] = useState('')
  const [color, setColor] = useState<LaneColor>(unused)

  const add = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    onAdd(n, color)
    setName('')
    setColor(LANE_COLORS.find((c) => c !== color && !projects.some((p) => p.color === c)) ?? 'blue')
  }

  return (
    <Modal title="Lanes" onClose={onClose}>
      <p className="field-hint">One lane per project. Colors follow each card everywhere, even into Today.</p>
      <ul className="lane-list">
        {projects.map((p) => (
          <LaneRow key={p.id} project={p} onUpdate={onUpdate} onDelete={onDelete} />
        ))}
      </ul>
      <form className="lane-edit lane-edit--new" onSubmit={add} style={{ ['--lane' as string]: `var(--lane-${color})` }}>
        <input aria-label="New lane name" placeholder="New lane, e.g. Podcast" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <Swatches value={color} onChange={setColor} label="New lane color" />
        <Button size="small" type="submit" variant="primary" disabled={!name.trim()}>
          Add
        </Button>
      </form>
      <div className="modal-actions">
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      </div>
    </Modal>
  )
}
