import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { STALE_DAYS, TODAY_MAX } from '../types'
import type { CardData, CardPatch, Status } from '../types'
import { useBoard } from '../useBoard'
import { startOfWeek } from '../dates'
import { useTheme } from '../useTheme'
import { Button } from '../ui'
import QuickAdd from './QuickAdd'
import TodayStrip from './TodayStrip'
import DoneStrip from './DoneStrip'
import LaneGrid from './LaneGrid'
import SomedayDrawer from './SomedayDrawer'
import CardModal from './CardModal'
import PickModal from './PickModal'
import LanesModal from './LanesModal'
import Confetti from './Confetti'
import Toast from './Toast'
import './Board.css'

const SOMEDAY_KEY = 'flowboard.somedayOpen'

export default function Board() {
  const board = useBoard()
  const { theme, cycle } = useTheme()
  const { cards, projects, loading, error, addCard, updateCard, deleteCard } = board

  const [editingId, setEditingId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [lanesOpen, setLanesOpen] = useState(false)
  const [celebrating, setCelebrating] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [somedayOpen, setSomedayOpen] = useState(() => {
    try {
      return localStorage.getItem(SOMEDAY_KEY) === '1'
    } catch {
      return false
    }
  })

  const stopCelebrating = useCallback(() => setCelebrating(false), [])
  const clearToast = useCallback(() => setToast(null), [])

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const today = cards.filter((c) => c.status === 'today')
  const upNext = cards.filter((c) => c.status === 'next')
  const laneCards = cards.filter((c) => c.status === 'next' || c.status === 'ideas')
  const someday = cards.filter((c) => c.status === 'someday')
  const weekStart = startOfWeek().getTime()
  const doneThisWeek = cards
    .filter((c) => c.status === 'done' && c.completedAt && Date.parse(c.completedAt) >= weekStart)
    .sort((a, b) => Date.parse(b.completedAt!) - Date.parse(a.completedAt!))
  const editing = cards.find((c) => c.id === editingId) ?? null

  // Once per visit: tasks untouched in Up next for two weeks quietly rest in Someday.
  const swept = useRef(false)
  useEffect(() => {
    if (loading || error || swept.current) return
    swept.current = true
    const cutoff = Date.now() - STALE_DAYS * 86_400_000
    const stale = cards.filter((c) => c.status === 'next' && Date.parse(c.updatedAt) < cutoff)
    stale.forEach((c) => updateCard(c.id, { status: 'someday' }))
    if (stale.length > 0) {
      setToast(`${stale.length} untouched ${stale.length === 1 ? 'task' : 'tasks'} moved to Someday. Resting, not gone.`)
    }
  }, [loading, error, cards, updateCard])

  /** Every status change goes through here so the Today limit and confetti apply everywhere. */
  const applyPatch = useCallback(
    (card: CardData, patch: CardPatch): boolean => {
      const next = { ...patch }
      if (next.status === card.status) delete next.status
      if ('projectId' in next && next.projectId === card.projectId) delete next.projectId
      if (next.status === 'today' && today.length >= TODAY_MAX) {
        setToast('Today is full. Finish one or move one out first.')
        delete next.status
      }
      if (Object.keys(next).length === 0) return false
      if (next.status === 'done') setCelebrating(true)
      updateCard(card.id, next)
      return true
    },
    [today.length, updateCard],
  )

  const move = useCallback(
    (id: string, status: Status, projectId?: string | null) => {
      const card = cards.find((c) => c.id === id)
      if (!card) return
      applyPatch(card, projectId === undefined ? { status } : { status, projectId })
    },
    [cards, applyPatch],
  )

  const unlane = useCallback(
    (id: string) => {
      const card = cards.find((c) => c.id === id)
      if (card) applyPatch(card, { projectId: null })
    },
    [cards, applyPatch],
  )

  return (
    <div className="board-wrap">
      <header className="app-header">
        <div>
          <h1>Flowboard</h1>
          <p className="tagline">Catch everything. Do three things.</p>
        </div>
        <div className="app-header-actions">
          <Button onClick={cycle} aria-label={`Color mode: ${theme}. Click to change.`}>
            {theme === 'light' ? '☀️ Light' : theme === 'dark' ? '🌙 Dark' : '🌓 Auto'}
          </Button>
          <Button onClick={() => setLanesOpen(true)}>🎨 Edit lanes</Button>
        </div>
      </header>

      {error && (
        <p className="banner" role="alert">
          Something went wrong talking to the server: {error}
        </p>
      )}

      <QuickAdd
        projects={projects}
        onAdd={(input) => {
          addCard(input)
          setToast(input.status === 'ideas' ? 'Parked in Ideas 💡' : 'Saved to Up next ✓')
        }}
      />

      {loading ? (
        <p className="muted">Loading your board…</p>
      ) : (
        <>
          <TodayStrip
            cards={today}
            projectById={projectById}
            onOpen={(c) => setEditingId(c.id)}
            onMove={move}
            onPick={() => setPicking(true)}
          />

          <DoneStrip cards={doneThisWeek} projectById={projectById} onOpen={(c) => setEditingId(c.id)} onMove={move} />

          <LaneGrid
            cards={laneCards}
            projects={projects}
            projectById={projectById}
            onOpen={(c) => setEditingId(c.id)}
            onMove={move}
            onUnlane={unlane}
          />

          <SomedayDrawer
            cards={someday}
            projectById={projectById}
            open={somedayOpen}
            onToggle={() => {
              const v = !somedayOpen
              setSomedayOpen(v)
              try {
                localStorage.setItem(SOMEDAY_KEY, v ? '1' : '0')
              } catch {
                // convenience only
              }
            }}
            onOpen={(c) => setEditingId(c.id)}
            onMove={move}
          />
        </>
      )}

      {editing && (
        <CardModal
          key={editing.id}
          card={editing}
          projects={projects}
          onSave={(patch) => {
            applyPatch(editing, patch)
            setEditingId(null)
          }}
          onDelete={() => {
            deleteCard(editing.id)
            setEditingId(null)
          }}
          onClose={() => setEditingId(null)}
        />
      )}

      {picking && (
        <PickModal
          today={today}
          upNext={upNext}
          projectById={projectById}
          onStart={(card) => {
            move(card.id, 'today')
            setPicking(false)
          }}
          onClose={() => setPicking(false)}
        />
      )}

      {lanesOpen && (
        <LanesModal
          projects={projects}
          onAdd={board.addProject}
          onUpdate={board.updateProject}
          onDelete={board.deleteProject}
          onClose={() => setLanesOpen(false)}
        />
      )}

      {celebrating && <Confetti onDone={stopCelebrating} />}
      {toast && <Toast message={toast} onDone={clearToast} />}
    </div>
  )
}
