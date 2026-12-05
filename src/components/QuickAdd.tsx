import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Project, Status } from '../types'
import { Button, Emoji } from '../ui'
import './QuickAdd.css'

const LANE_KEY = 'flowboard.lastLane'

interface Props {
  projects: Project[]
  onAdd: (input: { title: string; status: Status; projectId: string | null }) => void
  /** Single-key shortcuts (N to jump here) can be switched off. */
  shortcutsEnabled?: boolean
}

function readLastLane(): string {
  try {
    return localStorage.getItem(LANE_KEY) ?? ''
  } catch {
    return ''
  }
}

export default function QuickAdd({ projects, onAdd, shortcutsEnabled = true }: Props) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<'task' | 'idea'>('task')
  const [laneId, setLaneId] = useState(readLastLane)
  const inputRef = useRef<HTMLInputElement>(null)

  // Press N anywhere (outside a text field) to jump here.
  useEffect(() => {
    if (!shortcutsEnabled) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable], dialog') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shortcutsEnabled])

  const lane = projects.some((p) => p.id === laneId) ? laneId : ''

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    onAdd({ title: t, status: kind === 'idea' ? 'ideas' : 'next', projectId: lane || null })
    setTitle('')
    inputRef.current?.focus()
  }

  return (
    <form className="quick-add" onSubmit={submit}>
      <input
        ref={inputRef}
        className="quick-add__input"
        value={title}
        maxLength={200}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={kind === 'idea' ? 'Park an idea… (press Enter)' : 'Get it out of your head… (press Enter)'}
        aria-label="New task or idea"
        autoFocus
      />
      <div className="quick-add__controls">
        <div className="segmented" role="group" aria-label="Save as">
          <button type="button" aria-pressed={kind === 'task'} onClick={() => setKind('task')}>
            Task
          </button>
          <button type="button" aria-pressed={kind === 'idea'} onClick={() => setKind('idea')}>
            <Emoji>💡 </Emoji>Idea
          </button>
        </div>
        <select
          className="quick-add__lane"
          aria-label="Lane"
          value={lane}
          onChange={(e) => {
            setLaneId(e.target.value)
            try {
              localStorage.setItem(LANE_KEY, e.target.value)
            } catch {
              // remembering the lane is a convenience only
            }
          }}
        >
          <option value="">No lane</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <Button type="submit" variant="primary" disabled={!title.trim()}>
          Add
        </Button>
      </div>
      <p className="quick-add__hint">
        Just the title is fine. Details can wait. Press <kbd>?</kbd> for keyboard shortcuts.
      </p>
    </form>
  )
}
