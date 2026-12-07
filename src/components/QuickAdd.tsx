import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Project, Status } from '../types'
import { Button, Emoji } from '../ui'
import { useDictation } from '../useDictation'
import './QuickAdd.css'

const LANE_KEY = 'catchall.lastLane'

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
  // What was already typed when the mic was tapped; speech is added after it.
  const typedRef = useRef('')
  const addSpoken = useCallback((spoken: string) => setTitle(`${typedRef.current} ${spoken}`.trim().slice(0, 200)), [])
  const voice = useDictation(addSpoken)

  const toggleMic = () => {
    if (voice.listening) return voice.stop()
    typedRef.current = title.trim()
    voice.start()
  }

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
    voice.cancel()
    onAdd({ title: t, status: kind === 'idea' ? 'ideas' : 'next', projectId: lane || null })
    setTitle('')
    inputRef.current?.focus()
  }

  return (
    <form className="quick-add" onSubmit={submit}>
      <div className="quick-add__field">
        <input
          ref={inputRef}
          className={`quick-add__input${voice.supported ? ' quick-add__input--mic' : ''}`}
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === 'idea' ? 'Park an idea… (press Enter)' : 'Get it out of your head… (press Enter)'}
          aria-label="New task or idea"
          autoFocus
        />
        {voice.supported && (
          <button
            type="button"
            className="quick-add__mic"
            aria-pressed={voice.listening}
            aria-label="Voice input"
            title={voice.listening ? 'Stop listening' : 'Speak your task or idea (uses your browser’s speech service)'}
            onClick={toggleMic}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <rect x="9" y="3" width="6" height="12" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </button>
        )}
      </div>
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
      <p className="quick-add__voice" role="status">
        {voice.problem || (voice.listening ? 'Listening… speak now.' : '')}
      </p>
      <p className="quick-add__hint">
        Just the title is fine. Details can wait. Press <kbd>?</kbd> for keyboard shortcuts.
      </p>
    </form>
  )
}
