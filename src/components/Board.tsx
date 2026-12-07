import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { STALE_DAYS, STATUS_LABELS, TODAY_MAX } from '../types'
import type { CardData, CardPatch, Status } from '../types'
import { byCardOrder, useBoard } from '../useBoard'
import { startOfWeek } from '../dates'
import { useTheme } from '../useTheme'
import { signOut } from '../supabase'
import { useSession } from '../useSession'
import { sampleBoard } from '../sampleBoard'
import { scrollBehavior } from '../motion'
import { Button, Emoji } from '../ui'
import QuickAdd from './QuickAdd'
import FilterBar, { SEARCH_ID } from './FilterBar'
import TodayStrip from './TodayStrip'
import DueSoon from './DueSoon'
import DoneStrip from './DoneStrip'
import LaneGrid from './LaneGrid'
import SomedayDrawer from './SomedayDrawer'
import CardModal from './CardModal'
import PickModal from './PickModal'
import SwapModal from './SwapModal'
import LanesModal from './LanesModal'
import ShortcutsModal from './ShortcutsModal'
import Confetti from './Confetti'
import Toast from './Toast'
import type { ToastAction, ToastState } from './Toast'
import './Board.css'

const SOMEDAY_KEY = 'catchall.somedayOpen'
const COLLAPSED_KEY = 'catchall.collapsedLanes'
const CONFETTI_KEY = 'catchall.confetti'
const SHORTCUTS_KEY = 'catchall.shortcuts'
const CONFETTI_DAY_KEY = 'catchall.lastConfettiDay'
const UNDO_WINDOW_MS = 7000

function readFlag(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

function writeFlag(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // convenience only
  }
}

function localDay(): string {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

export default function Board() {
  const board = useBoard()
  const session = useSession()
  const guestId = session?.user.is_anonymous ? session.user.id : null
  const [confirmLeave, setConfirmLeave] = useState(false)
  const { theme, cycle } = useTheme()
  const { cards, projects, loading, error, sortSupported, addCard, updateCard, deleteCard, restoreCard } = board

  const [editingId, setEditingId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [lanesOpen, setLanesOpen] = useState(false)
  const [swapForId, setSwapForId] = useState<string | null>(null)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [shortcutsOn, setShortcutsOn] = useState(() => readFlag(SHORTCUTS_KEY, 'on') === 'on')
  const [refocusId, setRefocusId] = useState<string | null>(null)
  const [celebration, setCelebration] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [laneFilter, setLaneFilter] = useState('all')
  const [confettiOn, setConfettiOn] = useState(() => readFlag(CONFETTI_KEY, 'on') === 'on')
  const [somedayOpen, setSomedayOpen] = useState(() => readFlag(SOMEDAY_KEY, '0') === '1')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(readFlag(COLLAPSED_KEY, '[]')) as string[])
    } catch {
      return new Set()
    }
  })

  const cardsRef = useRef(cards)
  cardsRef.current = cards
  const toastId = useRef(0)
  const pendingPurge = useRef<{ paths: string[]; timer: number } | null>(null)

  const showToast = useCallback((message: string, actions?: ToastAction[], duration?: number) => {
    setToast({ id: ++toastId.current, message, actions, duration })
  }, [])
  const clearToast = useCallback(() => setToast(null), [])
  const stopCelebrating = useCallback(() => setCelebration(null), [])

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const sorted = useMemo(() => [...cards].sort(byCardOrder), [cards])

  // Search and lane filter apply to everything except Today, which always shows.
  const q = query.trim().toLowerCase()
  const activeLane = laneFilter === 'all' || laneFilter === 'none' || projectById.has(laneFilter) ? laneFilter : 'all'
  const visible = useCallback(
    (c: { title: string; description: string; projectId: string | null }) => {
      if (activeLane === 'none' ? c.projectId !== null : activeLane !== 'all' && c.projectId !== activeLane) return false
      return !q || c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
    },
    [activeLane, q],
  )

  const today = sorted.filter((c) => c.status === 'today')
  const upNext = sorted.filter((c) => c.status === 'next')
  const laneCards = sorted.filter((c) => (c.status === 'next' || c.status === 'ideas') && visible(c))
  const someday = sorted.filter((c) => c.status === 'someday' && visible(c))
  const weekStart = startOfWeek().getTime()
  const doneAll = cards
    .filter((c) => c.status === 'done' && visible(c))
    .sort((a, b) => Date.parse(b.completedAt ?? '') - Date.parse(a.completedAt ?? ''))
  const isThisWeek = (c: CardData) => !!c.completedAt && Date.parse(c.completedAt) >= weekStart
  const doneThisWeek = doneAll.filter(isThisWeek)
  const doneEarlier = doneAll.filter((c) => !isThisWeek(c))
  const editing = cards.find((c) => c.id === editingId) ?? null
  const swapFor = cards.find((c) => c.id === swapForId) ?? null
  const todayFull = today.length >= TODAY_MAX

  // A guest's first visit gets example content. Remembered per guest, so clearing the board stays cleared.
  const { seed } = board
  const seeding = useRef(false)
  useEffect(() => {
    if (!guestId || loading || error || seeding.current) return
    const key = `catchall.seeded.${guestId}`
    if (cards.length > 0 || projects.length > 0 || readFlag(key, '') === '1') return
    seeding.current = true
    writeFlag(key, '1')
    void seed(sampleBoard())
  }, [guestId, loading, error, cards.length, projects.length, seed])

  // Once per visit: tasks untouched in Up next for two weeks quietly rest in Someday.
  const swept = useRef(false)
  useEffect(() => {
    if (loading || error || swept.current) return
    swept.current = true
    const cutoff = Date.now() - STALE_DAYS * 86_400_000
    const stale = cards.filter((c) => c.status === 'next' && Date.parse(c.updatedAt) < cutoff)
    if (stale.length === 0) return
    stale.forEach((c) => updateCard(c.id, { status: 'someday' }))
    showToast(
      `${stale.length} untouched ${stale.length === 1 ? 'task' : 'tasks'} moved to Someday. Resting, not gone.`,
      [
        {
          label: 'Show me',
          onClick: () => {
            setSomedayOpen(true)
            writeFlag(SOMEDAY_KEY, '1')
            window.setTimeout(() => document.querySelector('.someday')?.scrollIntoView({ behavior: scrollBehavior() }), 50)
          },
        },
        { label: 'Undo', onClick: () => stale.forEach((c) => updateCard(c.id, { status: 'next' })) },
      ],
      12000,
    )
  }, [loading, error, cards, updateCard, showToast])

  // Scroll to and flash a card that was just added.
  useEffect(() => {
    if (!highlightId) return
    const el = document.querySelector<HTMLElement>(`[data-card-id="${highlightId}"]`)
    if (!el) return
    setHighlightId(null)
    el.scrollIntoView({ block: 'center', behavior: scrollBehavior() })
    el.classList.add('card--flash')
    window.setTimeout(() => el.classList.remove('card--flash'), 2500)
  }, [highlightId, cards])

  const celebrate = useCallback(
    (card: CardData) => {
      if (!confettiOn) return
      // Full confetti is saved for the first win of the day and for clearing Today.
      const firstToday = readFlag(CONFETTI_DAY_KEY, '') !== localDay()
      const clearedToday = card.status === 'today' && cardsRef.current.filter((c) => c.status === 'today').length <= 1
      if (!firstToday && !clearedToday) return
      writeFlag(CONFETTI_DAY_KEY, localDay())
      setCelebration(clearedToday ? '🎉 Today is clear!' : '🎉 One down!')
    },
    [confettiOn],
  )

  /** Every status change goes through here so the Today limit, undo and confetti apply everywhere. */
  const applyPatch = useCallback(
    (card: CardData, patch: CardPatch, opts?: { undo?: boolean }): boolean => {
      const next = { ...patch }
      if (next.status === card.status) delete next.status
      if ('projectId' in next && next.projectId === card.projectId) delete next.projectId
      if (next.status === 'today' && todayFull) {
        showToast('Today is full. Finish one or move one out first.')
        delete next.status
      }
      if (Object.keys(next).length === 0) return false

      if (next.status === 'done') celebrate(card)
      updateCard(card.id, next)

      if (opts?.undo && (next.status || 'projectId' in next)) {
        const prev = { status: card.status, projectId: card.projectId }
        const message = next.status === 'done' ? 'Marked done ✓' : next.status ? `Moved to ${STATUS_LABELS[next.status]}` : 'Moved to another lane'
        showToast(message, [
          {
            label: 'Undo',
            onClick: () => {
              const back: CardPatch = { projectId: prev.projectId }
              const full = cardsRef.current.filter((c) => c.status === 'today').length >= TODAY_MAX
              back.status = prev.status === 'today' && full ? 'next' : prev.status
              updateCard(card.id, back)
            },
          },
        ], UNDO_WINDOW_MS)
      }
      return true
    },
    [todayFull, updateCard, showToast, celebrate],
  )

  const move = useCallback(
    (id: string, status: Status, projectId?: string | null) => {
      const card = cards.find((c) => c.id === id)
      if (!card) return
      // A full Today offers a swap instead of just saying no.
      if (status === 'today' && card.status !== 'today' && todayFull) {
        setSwapForId(id)
        return
      }
      applyPatch(card, projectId === undefined ? { status } : { status, projectId }, { undo: true })
    },
    [cards, applyPatch, todayFull],
  )

  const unlane = useCallback(
    (id: string) => {
      const card = cards.find((c) => c.id === id)
      if (card) applyPatch(card, { projectId: null }, { undo: true })
    },
    [cards, applyPatch],
  )

  /** Drop `dragId` just before `targetId`: joins the target's cell, then the cell is renumbered. */
  const reorder = useCallback(
    (dragId: string, targetId: string) => {
      const drag = cards.find((c) => c.id === dragId)
      const target = cards.find((c) => c.id === targetId)
      if (!drag || !target || dragId === targetId) return
      if (target.status === 'today' && drag.status !== 'today' && todayFull) {
        setSwapForId(dragId)
        return
      }
      const cell = sorted.filter(
        (c) => c.status === target.status && c.projectId === target.projectId && c.id !== dragId,
      )
      cell.splice(cell.findIndex((c) => c.id === targetId), 0, drag)
      cell.forEach((c, i) => {
        const patch: CardPatch = {}
        if (c.sort !== i) patch.sort = i
        if (c.id === dragId) {
          if (c.status !== target.status) patch.status = target.status
          if (c.projectId !== target.projectId) patch.projectId = target.projectId
        }
        if (Object.keys(patch).length > 0) updateCard(c.id, patch)
      })
    },
    [cards, sorted, todayFull, updateCard],
  )

  /** Move a card one place up or down in its list (the non-drag way to reorder). */
  const nudge = useCallback(
    (id: string, dir: -1 | 1) => {
      const target = cards.find((c) => c.id === id)
      if (!target) return
      const cell = sorted.filter((c) => c.status === target.status && c.projectId === target.projectId)
      const i = cell.findIndex((c) => c.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= cell.length) return
      ;[cell[i], cell[j]] = [cell[j], cell[i]]
      cell.forEach((c, k) => {
        if (c.sort !== k) updateCard(c.id, { sort: k })
      })
      setRefocusId(id) // the card's element moves, so put keyboard focus back on its menu
      showToast(dir < 0 ? 'Moved up in list' : 'Moved down in list', undefined, 2500)
    },
    [cards, sorted, updateCard, showToast],
  )

  useEffect(() => {
    if (!refocusId) return
    const menu = document.querySelector<HTMLElement>(`[data-card-id="${refocusId}"] .card-move`)
    if (!menu) return
    setRefocusId(null)
    menu.focus()
  }, [refocusId, cards])

  const swapIn = (outgoingId: string) => {
    if (!swapFor) return
    updateCard(outgoingId, { status: 'next' })
    updateCard(swapFor.id, { status: 'today' })
    setSwapForId(null)
    showToast('Swapped. The other task is back in Up next.', undefined, 3500)
  }

  const handleAdd = useCallback(
    (input: { title: string; status: Status; projectId: string | null }) => {
      const id = addCard(input)
      const lane = input.projectId ? projectById.get(input.projectId)?.name : null
      const where = input.status === 'ideas' ? 'Ideas' : 'Up next'
      showToast(lane ? `Saved to ${lane} → ${where}` : `Saved to ${where}`)
      // Make sure the new card isn't hidden by a filter or a collapsed lane.
      if (!visible({ ...input, description: '' })) {
        setQuery('')
        setLaneFilter('all')
      }
      setCollapsed((prev) => {
        const key = input.projectId ?? 'none'
        if (!prev.has(key)) return prev
        const next = new Set(prev)
        next.delete(key)
        writeFlag(COLLAPSED_KEY, JSON.stringify([...next]))
        return next
      })
      setHighlightId(id)
    },
    [addCard, projectById, showToast, visible],
  )

  const handleDelete = useCallback(
    (id: string) => {
      const card = deleteCard(id)
      if (!card) return
      // Images are only purged once the undo window closes.
      if (pendingPurge.current) {
        window.clearTimeout(pendingPurge.current.timer)
        void board.purgeImages(pendingPurge.current.paths)
      }
      const paths = card.images
      const timer = window.setTimeout(() => {
        void board.purgeImages(paths)
        pendingPurge.current = null
      }, UNDO_WINDOW_MS + 1000)
      pendingPurge.current = { paths, timer }
      showToast('Card deleted', [
        {
          label: 'Undo',
          onClick: () => {
            window.clearTimeout(timer)
            pendingPurge.current = null
            restoreCard(card)
          },
        },
      ], UNDO_WINDOW_MS)
    },
    [deleteCard, restoreCard, board, showToast],
  )

  const toggleCollapse = useCallback((key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      writeFlag(COLLAPSED_KEY, JSON.stringify([...next]))
      return next
    })
  }, [])

  // Shortcuts: Ctrl/Cmd+Z undoes the last action while its toast is showing; "/" searches;
  // on a focused card, T sends it to Today and D marks it done.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable], dialog')) return
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        const undo = toast?.actions?.find((a) => a.label === 'Undo')
        if (undo) {
          e.preventDefault()
          undo.onClick()
          clearToast()
        }
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey || !shortcutsOn) return
      if (e.key === '?') {
        e.preventDefault()
        setShortcutsOpen(true)
        return
      }
      if (e.key === '/') {
        e.preventDefault()
        document.getElementById(SEARCH_ID)?.focus()
        return
      }
      const key = e.key.toLowerCase()
      const id = t.closest<HTMLElement>('[data-card-id]')?.dataset.cardId
      if (!id || (key !== 't' && key !== 'd')) return
      e.preventDefault()
      move(id, key === 't' ? 'today' : 'done')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [move, toast, clearToast, shortcutsOn])

  const filtering = q !== '' || activeLane !== 'all'
  const somedayShown = somedayOpen || (q !== '' && someday.length > 0)

  return (
    <div className="board-wrap">
      <a className="skip-link" href="#main-content">
        Skip to your board
      </a>
      <header className="app-header">
        <div>
          <h1>Catchall</h1>
          <p className="tagline">Catch everything. Do three things.</p>
        </div>
        <div className="app-header-actions">
          <Button
            onClick={() => {
              setConfettiOn(!confettiOn)
              writeFlag(CONFETTI_KEY, confettiOn ? 'off' : 'on')
            }}
            aria-pressed={confettiOn}
            title="Confetti for your first win of the day and when Today is clear"
          >
            <Emoji>🎉 </Emoji>Confetti {confettiOn ? 'on' : 'off'}
          </Button>
          <Button onClick={cycle} aria-label={`Color mode: ${theme}. Click to change.`}>
            <Emoji>{theme === 'light' ? '☀️ ' : theme === 'dark' ? '🌙 ' : '🌓 '}</Emoji>
            {theme === 'light' ? 'Light' : theme === 'dark' ? 'Dark' : 'Auto'}
          </Button>
          <Button onClick={() => setLanesOpen(true)}>
            <Emoji>🎨 </Emoji>Edit lanes
          </Button>
          <Button onClick={() => setShortcutsOpen(true)} aria-keyshortcuts={shortcutsOn ? '?' : undefined}>
            <Emoji>⌨️ </Emoji>Shortcuts
          </Button>
          {guestId ? (
            // Leaving loses a guest board for good, so it takes two clicks.
            <Button variant="ghost" onClick={() => (confirmLeave ? void signOut() : setConfirmLeave(true))}>
              {confirmLeave ? 'Really leave? This board is lost' : 'Leave demo'}
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => void signOut()}>
              Sign out
            </Button>
          )}
        </div>
      </header>

      <main id="main-content" className="board-main" tabIndex={-1}>
      {error && (
        <div className="banner" role="alert">
          <span>{error}</span>
          <span className="banner-actions">
            <Button size="small" onClick={() => void board.refetch()}>
              Retry
            </Button>
            <Button size="small" variant="ghost" onClick={board.dismissError}>
              Dismiss
            </Button>
          </span>
        </div>
      )}

      <QuickAdd projects={projects} onAdd={handleAdd} shortcutsEnabled={shortcutsOn} />

      {loading ? (
        <BoardSkeleton />
      ) : (
        <>
          <TodayStrip
            cards={today}
            projectById={projectById}
            onOpen={(c) => setEditingId(c.id)}
            onMove={move}
            onPick={() => setPicking(true)}
            onReorder={sortSupported ? reorder : undefined}
            onNudge={sortSupported ? nudge : undefined}
          />

          <DueSoon cards={cards} projectById={projectById} onOpen={(c) => setEditingId(c.id)} onMove={move} />

          <DoneStrip
            cards={doneThisWeek}
            earlier={doneEarlier}
            projectById={projectById}
            onOpen={(c) => setEditingId(c.id)}
            onMove={move}
          />

          <FilterBar
            projects={projects}
            query={query}
            onQuery={setQuery}
            lane={activeLane}
            onLane={setLaneFilter}
            resultCount={q ? laneCards.length + someday.length + doneAll.length : null}
          />

          <LaneGrid
            cards={laneCards}
            projects={projects}
            projectById={projectById}
            laneFilter={activeLane}
            hideEmpty={q !== ''}
            collapsed={collapsed}
            onToggleCollapse={toggleCollapse}
            onOpen={(c) => setEditingId(c.id)}
            onMove={move}
            onUnlane={unlane}
            onAdd={handleAdd}
            onReorder={sortSupported ? reorder : undefined}
            onNudge={sortSupported ? nudge : undefined}
          />

          {(!filtering || someday.length > 0) && (
            <SomedayDrawer
              cards={someday}
              projectById={projectById}
              open={somedayShown}
              onToggle={() => {
                const v = !somedayOpen
                setSomedayOpen(v)
                writeFlag(SOMEDAY_KEY, v ? '1' : '0')
              }}
              onOpen={(c) => setEditingId(c.id)}
              onMove={move}
            />
          )}
        </>
      )}

      </main>

      {editing && (
        <CardModal
          key={editing.id}
          card={editing}
          projects={projects}
          todayFull={todayFull}
          canUpload={!guestId}
          onSave={(patch) => {
            applyPatch(editing, patch)
            setEditingId(null)
          }}
          onDelete={() => {
            handleDelete(editing.id)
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
          onTag={(id, patch) => updateCard(id, patch)}
          onClose={() => setPicking(false)}
        />
      )}

      {swapFor && (
        <SwapModal
          incoming={swapFor}
          today={today}
          projectById={projectById}
          onSwap={swapIn}
          onClose={() => setSwapForId(null)}
        />
      )}

      {lanesOpen && (
        <LanesModal
          projects={projects}
          onAdd={board.addProject}
          onUpdate={board.updateProject}
          onDelete={board.deleteProject}
          onReorder={board.reorderProjects}
          onClose={() => setLanesOpen(false)}
        />
      )}

      {shortcutsOpen && (
        <ShortcutsModal
          enabled={shortcutsOn}
          onToggle={(on) => {
            setShortcutsOn(on)
            writeFlag(SHORTCUTS_KEY, on ? 'on' : 'off')
          }}
          onClose={() => setShortcutsOpen(false)}
        />
      )}

      {celebration && <Confetti message={celebration} onDone={stopCelebrating} />}
      <Toast toast={toast} onDone={clearToast} />
    </div>
  )
}

// Placeholder shapes while the board loads, so the page doesn't jump when cards arrive.
function BoardSkeleton() {
  return (
    <div className="skeleton" role="status" aria-busy="true" aria-label="Loading your board">
      <div className="skeleton-block skeleton-today">
        <div className="skeleton-card" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
      </div>
      <div className="skeleton-block skeleton-lane">
        <div className="skeleton-pill" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
      </div>
    </div>
  )
}
