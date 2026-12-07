import { useCallback, useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { EFFORTS, LANE_COLORS, STATUSES } from './types'
import type { CardData, CardPatch, Energy, LaneColor, Project, Status } from './types'
import { removeImages, supabase } from './supabase'

interface CardRow {
  id: string
  title: string
  column_id: string
  project_id: string | null
  energy: string | null
  effort: string | null
  due_date: string | null
  description: string | null
  image_paths: string[] | null
  completed_at: string | null
  created_at: string
  updated_at: string
  sort?: number | null
}

interface ProjectRow {
  id: string
  name: string
  color: string
  sort: number
}

// Statuses written by the old version of the app.
const LEGACY_STATUS: Record<string, Status> = {
  backlog: 'next',
  'in-review': 'next',
  'in-progress': 'today',
}

function toStatus(v: string): Status {
  return STATUSES.find((s) => s === v) ?? LEGACY_STATUS[v] ?? 'next'
}

function cardFromRow(r: CardRow): CardData {
  return {
    id: r.id,
    title: r.title,
    status: toStatus(r.column_id),
    projectId: r.project_id,
    energy: r.energy === 'high' || r.energy === 'low' ? (r.energy as Energy) : null,
    effort: EFFORTS.find((e) => e.id === r.effort)?.id ?? null,
    dueDate: r.due_date ?? '',
    description: r.description ?? '',
    images: r.image_paths ?? [],
    completedAt: r.completed_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    sort: 'sort' in r ? (r.sort ?? null) : undefined,
  }
}

/** Manual order first; unordered cards keep creation order after them. */
export const byCardOrder = (a: CardData, b: CardData) =>
  (a.sort ?? Infinity) - (b.sort ?? Infinity) || a.createdAt.localeCompare(b.createdAt)

function projectFromRow(r: ProjectRow): Project {
  return {
    id: r.id,
    name: r.name,
    color: LANE_COLORS.find((c) => c === r.color) ?? 'blue',
    sort: r.sort,
  }
}

function patchToRow(p: CardPatch): Record<string, unknown> {
  const row: Record<string, unknown> = {}
  if ('title' in p) row.title = p.title
  if ('status' in p) row.column_id = p.status
  if ('projectId' in p) row.project_id = p.projectId
  if ('energy' in p) row.energy = p.energy
  if ('effort' in p) row.effort = p.effort
  if ('dueDate' in p) row.due_date = p.dueDate || null
  if ('description' in p) row.description = p.description
  if ('images' in p) row.image_paths = p.images
  if ('completedAt' in p) row.completed_at = p.completedAt
  if (p.sort !== undefined) row.sort = p.sort
  return row
}

const byLaneOrder = (a: Project, b: Project) => a.sort - b.sort || a.name.localeCompare(b.name)

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : ((e as { message?: string })?.message ?? 'Unknown error')
}

// Applies one realtime change (insert, update or delete) to a list held in state.
function applyChange<T extends { id: string }, R>(
  set: Dispatch<SetStateAction<T[]>>,
  payload: { eventType: string; new: object; old: object },
  map: (row: R) => T,
  sort?: (a: T, b: T) => number,
) {
  if (payload.eventType === 'DELETE') {
    const id = (payload.old as { id?: string }).id
    if (id) set((prev) => prev.filter((x) => x.id !== id))
    return
  }
  const item = map(payload.new as R)
  set((prev) => {
    const next = prev.some((x) => x.id === item.id)
      ? prev.map((x) => (x.id === item.id ? item : x))
      : [...prev, item]
    return sort ? next.sort(sort) : next
  })
}

export function useBoard() {
  const [cards, setCards] = useState<CardData[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const cardsRef = useRef(cards)
  cardsRef.current = cards
  const projectsRef = useRef(projects)
  projectsRef.current = projects

  // keepError: resync after a failed write without wiping the message explaining it.
  const refetch = useCallback(async (keepError = false) => {
    const [c, p] = await Promise.all([
      supabase.from('cards').select('*').order('created_at', { ascending: true }),
      supabase.from('projects').select('*'),
    ])
    const e = c.error ?? p.error
    if (e) {
      setError(errMsg(e))
    } else {
      setCards((c.data as CardRow[]).map(cardFromRow))
      setProjects((p.data as ProjectRow[]).map(projectFromRow).sort(byLaneOrder))
      if (!keepError) setError(null)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void refetch()
    const channel = supabase
      .channel('board-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cards' }, (payload) =>
        applyChange(setCards, payload, cardFromRow),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, (payload) =>
        applyChange(setProjects, payload, projectFromRow, byLaneOrder),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [refetch])

  // Optimistic update first, then persist; on failure show the error and resync.
  const run = useCallback(
    async (op: PromiseLike<{ error: unknown }>) => {
      const { error: e } = await op
      if (e) {
        setError(`Couldn't save that change (${errMsg(e)}). Showing your last saved board.`)
        void refetch(true)
      } else {
        setError(null)
      }
    },
    [refetch],
  )

  const addCard = useCallback(
    (input: { title: string; status: Status; projectId: string | null }): string => {
      const now = new Date().toISOString()
      const card: CardData = {
        id: crypto.randomUUID(),
        title: input.title,
        status: input.status,
        projectId: input.projectId,
        energy: null,
        effort: null,
        dueDate: '',
        description: '',
        images: [],
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      }
      setCards((prev) => [...prev, card])
      const { id, ...rest } = card
      void run(supabase.from('cards').insert({ id, ...patchToRow(rest) }))
      return id
    },
    [run],
  )

  const updateCard = useCallback(
    (id: string, patch: CardPatch) => {
      const card = cardsRef.current.find((c) => c.id === id)
      if (!card) return
      const full: CardPatch = { ...patch }
      if (patch.status && patch.status !== card.status) {
        if (patch.status === 'done') full.completedAt = new Date().toISOString()
        else if (card.status === 'done') full.completedAt = null
      }
      const updatedAt = new Date().toISOString()
      setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...full, updatedAt } : c)))
      void run(supabase.from('cards').update(patchToRow(full)).eq('id', id))
    },
    [run],
  )

  // Images are kept so a delete can be undone; the caller purges them once the undo window closes.
  const deleteCard = useCallback(
    (id: string): CardData | undefined => {
      const card = cardsRef.current.find((c) => c.id === id)
      setCards((prev) => prev.filter((c) => c.id !== id))
      void run(supabase.from('cards').delete().eq('id', id))
      return card
    },
    [run],
  )

  const restoreCard = useCallback(
    (card: CardData) => {
      setCards((prev) => (prev.some((c) => c.id === card.id) ? prev : [...prev, card]))
      const { id, createdAt, ...rest } = card
      void run(supabase.from('cards').insert({ id, created_at: createdAt, ...patchToRow(rest) }))
    },
    [run],
  )

  const purgeImages = useCallback((paths: string[]) => removeImages(paths), [])

  const addProject = useCallback(
    (name: string, color: LaneColor) => {
      const sort = Math.max(-1, ...projectsRef.current.map((p) => p.sort)) + 1
      const project: Project = { id: crypto.randomUUID(), name, color, sort }
      setProjects((prev) => [...prev, project].sort(byLaneOrder))
      void run(supabase.from('projects').insert(project))
    },
    [run],
  )

  const updateProject = useCallback(
    (id: string, patch: Partial<Pick<Project, 'name' | 'color' | 'sort'>>) => {
      setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
      void run(supabase.from('projects').update(patch).eq('id', id))
    },
    [run],
  )

  /** Fills a brand-new board with example lanes and cards (lanes first, because cards point at them). */
  const seed = useCallback(
    async (sample: { projects: Project[]; cards: CardData[] }) => {
      const lanes = await supabase.from('projects').insert(sample.projects)
      const rows = sample.cards.map(({ id, createdAt, ...rest }) => ({ id, created_at: createdAt, ...patchToRow(rest) }))
      const cardsResult = lanes.error ? lanes : await supabase.from('cards').insert(rows)
      if (cardsResult.error) setError(`Couldn't add the sample cards (${errMsg(cardsResult.error)}).`)
      await refetch(!!cardsResult.error)
    },
    [refetch],
  )

  // Persists a new lane order given the full list of lane ids.
  const reorderProjects = useCallback(
    (ids: string[]) => {
      const current = projectsRef.current
      const sorts = new Map(ids.map((id, i) => [id, i]))
      setProjects((prev) => prev.map((p) => ({ ...p, sort: sorts.get(p.id) ?? p.sort })).sort(byLaneOrder))
      for (const p of current) {
        const sort = sorts.get(p.id)
        if (sort !== undefined && sort !== p.sort) {
          void run(supabase.from('projects').update({ sort }).eq('id', p.id))
        }
      }
    },
    [run],
  )

  // Cards in a deleted lane are kept; the database moves them to "No lane".
  const deleteProject = useCallback(
    (id: string) => {
      setProjects((prev) => prev.filter((p) => p.id !== id))
      setCards((prev) => prev.map((c) => (c.projectId === id ? { ...c, projectId: null } : c)))
      void run(supabase.from('projects').delete().eq('id', id))
    },
    [run],
  )

  return {
    cards,
    projects,
    loading,
    error,
    sortSupported: cards.some((c) => c.sort !== undefined),
    refetch,
    dismissError: () => setError(null),
    addCard,
    updateCard,
    deleteCard,
    restoreCard,
    purgeImages,
    reorderProjects,
    seed,
    addProject,
    updateProject,
    deleteProject,
  }
}
