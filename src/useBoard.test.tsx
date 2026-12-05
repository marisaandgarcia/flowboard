import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { byCardOrder, useBoard } from './useBoard'
import { calls, cardRow, db, failNextWrite, projectRow } from './test/fakeSupabase'
import { makeCard } from './test/helpers'

async function loadedBoard() {
  const hook = renderHook(() => useBoard())
  await waitFor(() => expect(hook.result.current.loading).toBe(false))
  return hook
}

describe('useBoard: loading', () => {
  it('loads cards and lanes from the database', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast', color: 'pink' }))
    db.cards.push(cardRow({ title: 'Edit episode', column_id: 'today', project_id: 'p1' }))
    const { result } = await loadedBoard()
    expect(result.current.cards.map((c) => c.title)).toEqual(['Edit episode'])
    expect(result.current.cards[0]).toMatchObject({ status: 'today', projectId: 'p1' })
    expect(result.current.projects[0]).toMatchObject({ name: 'Podcast', color: 'pink' })
  })

  it('maps statuses written by the old version of the app', async () => {
    db.cards.push(
      cardRow({ title: 'a', column_id: 'backlog' }),
      cardRow({ title: 'b', column_id: 'in-progress' }),
      cardRow({ title: 'c', column_id: 'in-review' }),
    )
    const { result } = await loadedBoard()
    expect(result.current.cards.map((c) => c.status)).toEqual(['next', 'today', 'next'])
  })

  it('detects whether the database supports manual ordering', async () => {
    db.cards.push(cardRow({ sort: 1 }))
    expect((await loadedBoard()).result.current.sortSupported).toBe(true)
  })
})

describe('useBoard: creating cards', () => {
  it('shows a new card straight away and saves it', async () => {
    const { result } = await loadedBoard()
    let id = ''
    act(() => {
      id = result.current.addCard({ title: 'Plan the launch', status: 'next', projectId: null })
    })
    expect(result.current.cards).toHaveLength(1)
    expect(result.current.cards[0]).toMatchObject({ id, title: 'Plan the launch', status: 'next' })
    await waitFor(() => expect(calls.inserts).toHaveLength(1))
    expect(calls.inserts[0].row).toMatchObject({ id, title: 'Plan the launch', column_id: 'next' })
  })

  it('saves ideas to the ideas column', async () => {
    const { result } = await loadedBoard()
    act(() => void result.current.addCard({ title: 'A wild idea', status: 'ideas', projectId: null }))
    await waitFor(() => expect(calls.inserts[0]?.row.column_id).toBe('ideas'))
  })
})

describe('useBoard: editing and moving cards', () => {
  it('saves edits and bumps the updated time', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Old title' }))
    const { result } = await loadedBoard()
    act(() => result.current.updateCard('c1', { title: 'New title', description: 'Notes' }))
    expect(result.current.cards[0]).toMatchObject({ title: 'New title', description: 'Notes' })
    await waitFor(() => expect(calls.updates).toHaveLength(1))
    expect(calls.updates[0].patch).toMatchObject({ title: 'New title', description: 'Notes' })
  })

  it('stamps completedAt when a card moves to done, and clears it when it leaves done', async () => {
    db.cards.push(cardRow({ id: 'c1', column_id: 'today' }))
    const { result } = await loadedBoard()
    act(() => result.current.updateCard('c1', { status: 'done' }))
    expect(result.current.cards[0].completedAt).not.toBeNull()
    await waitFor(() => expect(db.cards[0].completed_at).not.toBeNull())

    act(() => result.current.updateCard('c1', { status: 'next' }))
    expect(result.current.cards[0].completedAt).toBeNull()
    await waitFor(() => expect(db.cards[0].completed_at).toBeNull())
  })

  it('maps field names when saving (status -> column_id, projectId -> project_id)', async () => {
    db.cards.push(cardRow({ id: 'c1' }))
    const { result } = await loadedBoard()
    act(() => result.current.updateCard('c1', { status: 'someday', projectId: 'p9', dueDate: '2026-12-24' }))
    await waitFor(() => expect(calls.updates).toHaveLength(1))
    expect(calls.updates[0].patch).toMatchObject({ column_id: 'someday', project_id: 'p9', due_date: '2026-12-24' })
  })

  it('saves an empty due date as null', async () => {
    db.cards.push(cardRow({ id: 'c1', due_date: '2026-12-24' }))
    const { result } = await loadedBoard()
    act(() => result.current.updateCard('c1', { dueDate: '' }))
    await waitFor(() => expect(calls.updates[0]?.patch.due_date).toBeNull())
  })

  it('ignores updates for a card that does not exist', async () => {
    const { result } = await loadedBoard()
    act(() => result.current.updateCard('missing', { title: 'x' }))
    expect(calls.updates).toHaveLength(0)
  })
})

describe('useBoard: deleting cards', () => {
  it('removes the card and returns it so the delete can be undone', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Bye' }))
    const { result } = await loadedBoard()
    let removed: ReturnType<typeof result.current.deleteCard>
    act(() => {
      removed = result.current.deleteCard('c1')
    })
    expect(removed?.title).toBe('Bye')
    expect(result.current.cards).toHaveLength(0)
    await waitFor(() => expect(db.cards).toHaveLength(0))
  })

  it('does not delete a card\'s images, so an undo can bring them back', async () => {
    const { removeImages } = await import('./supabase')
    db.cards.push(cardRow({ id: 'c1', image_paths: ['u/x.jpg'] }))
    const { result } = await loadedBoard()
    act(() => void result.current.deleteCard('c1'))
    await waitFor(() => expect(db.cards).toHaveLength(0))
    expect(removeImages).not.toHaveBeenCalled()
  })

  it('restores a deleted card with its original details and creation time', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Keep me', created_at: '2026-11-01T00:00:00.000Z', description: 'important' }))
    const { result } = await loadedBoard()
    let removed = makeCard()
    act(() => {
      removed = result.current.deleteCard('c1')!
    })
    await waitFor(() => expect(db.cards).toHaveLength(0))
    act(() => result.current.restoreCard(removed))
    expect(result.current.cards[0]).toMatchObject({ id: 'c1', title: 'Keep me', description: 'important' })
    await waitFor(() => expect(db.cards).toHaveLength(1))
    expect(db.cards[0]).toMatchObject({ id: 'c1', created_at: '2026-11-01T00:00:00.000Z' })
  })
})

describe('useBoard: lanes', () => {
  it('adds, renames and deletes lanes; cards in a deleted lane keep existing without one', async () => {
    const { result } = await loadedBoard()
    act(() => result.current.addProject('Podcast', 'pink'))
    await waitFor(() => expect(db.projects).toHaveLength(1))
    const id = result.current.projects[0].id

    act(() => result.current.updateProject(id, { name: 'Show' }))
    await waitFor(() => expect(db.projects[0].name).toBe('Show'))

    db.cards.push(cardRow({ id: 'c1', project_id: id }))
    await act(async () => void (await result.current.refetch()))
    act(() => result.current.deleteProject(id))
    expect(result.current.projects).toHaveLength(0)
    expect(result.current.cards[0].projectId).toBeNull()
  })

  it('persists a new lane order', async () => {
    db.projects.push(projectRow({ id: 'a', name: 'A', sort: 0 }), projectRow({ id: 'b', name: 'B', sort: 1 }))
    const { result } = await loadedBoard()
    act(() => result.current.reorderProjects(['b', 'a']))
    expect(result.current.projects.map((p) => p.id)).toEqual(['b', 'a'])
    await waitFor(() => expect(calls.updates).toHaveLength(2))
    expect(db.projects.find((p) => p.id === 'b')?.sort).toBe(0)
  })
})

describe('useBoard: failures (regression: the error message used to vanish at once)', () => {
  it('keeps a friendly error visible after a failed save, and shows the last saved board', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Original' }))
    const { result } = await loadedBoard()
    failNextWrite('permission denied')
    act(() => result.current.updateCard('c1', { title: 'Edited' }))
    await waitFor(() => expect(result.current.error).toMatch(/couldn't save that change/i))
    await waitFor(() => expect(result.current.cards[0].title).toBe('Original'))
    // The resync after the failure must not wipe the message.
    expect(result.current.error).toMatch(/permission denied/)
  })

  it('clears the error on a successful retry or when dismissed', async () => {
    db.cards.push(cardRow({ id: 'c1' }))
    const { result } = await loadedBoard()
    failNextWrite('boom')
    act(() => result.current.updateCard('c1', { title: 'x' }))
    await waitFor(() => expect(result.current.error).not.toBeNull())
    await act(async () => void (await result.current.refetch()))
    expect(result.current.error).toBeNull()

    failNextWrite('boom')
    act(() => result.current.updateCard('c1', { title: 'y' }))
    await waitFor(() => expect(result.current.error).not.toBeNull())
    act(() => result.current.dismissError())
    expect(result.current.error).toBeNull()
  })
})

describe('byCardOrder', () => {
  it('puts manually ordered cards first, then the rest by creation time', () => {
    const a = makeCard({ id: 'a', sort: 2, createdAt: '2026-01-01T00:00:00Z' })
    const b = makeCard({ id: 'b', sort: 1, createdAt: '2026-01-02T00:00:00Z' })
    const c = makeCard({ id: 'c', sort: null, createdAt: '2026-01-03T00:00:00Z' })
    const d = makeCard({ id: 'd', sort: null, createdAt: '2026-01-01T00:00:00Z' })
    expect([a, b, c, d].sort(byCardOrder).map((x) => x.id)).toEqual(['b', 'a', 'd', 'c'])
  })
})
