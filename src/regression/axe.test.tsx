// Automated accessibility scans (axe-core) of every screen and dialog. They run in CI with the rest of the
// tests, so a change that introduces a detectable WCAG A/AA problem turns the build red.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import AuthGate from '../components/AuthGate'
import Board from '../components/Board'
import { cardRow, db, projectRow, setSession } from '../test/fakeSupabase'
import { expectNoAccessibilityViolations } from '../test/axe'

const day = (offset: number) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

/** A board that shows every kind of thing the app can display. */
function seedEverything() {
  db.projects.push(
    projectRow({ id: 'p1', name: 'Podcast', color: 'pink', sort: 0 }),
    projectRow({ id: 'p2', name: 'Garden', color: 'green', sort: 1 }),
  )
  db.cards.push(
    cardRow({ title: 'Edit episode', column_id: 'today', project_id: 'p1', energy: 'high', effort: 'M', description: 'Cut the intro', sort: 0 }),
    cardRow({ title: 'Water ferns', column_id: 'today', project_id: 'p2', energy: 'low', effort: 'XS', sort: 1 }),
    cardRow({ title: 'Book a guest', column_id: 'next', project_id: 'p1', due_date: day(1), sort: 0 }),
    cardRow({ title: 'Renew passport', column_id: 'next', due_date: day(-2), sort: 0 }),
    cardRow({ title: 'Zine about moths', column_id: 'ideas', project_id: 'p2', energy: 'low', sort: 0 }),
    cardRow({ title: 'Resting task', column_id: 'someday' }),
    cardRow({ title: 'Shipped it', column_id: 'done', project_id: 'p1', completed_at: ago(1) }),
    cardRow({ title: 'Ancient win', column_id: 'done', completed_at: ago(40) }),
    cardRow({ title: 'With a photo', column_id: 'next', project_id: 'p2', image_paths: ['11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.jpg'] }),
  )
}

async function openBoard() {
  const user = userEvent.setup()
  render(<Board />)
  await waitFor(() => expect(screen.queryByLabelText(/loading your board/i)).not.toBeInTheDocument())
  return user
}

describe('axe: screens', () => {
  it('the sign-in page', async () => {
    setSession(null)
    render(<AuthGate><p>board</p></AuthGate>)
    await screen.findByLabelText('Email')
    await expectNoAccessibilityViolations()
  })

  it('the loading state', async () => {
    render(<Board />)
    await expectNoAccessibilityViolations({ page: false })
    await waitFor(() => expect(screen.queryByLabelText(/loading your board/i)).not.toBeInTheDocument())
  })

  it('an empty board', async () => {
    await openBoard()
    await expectNoAccessibilityViolations()
  })

  it('a full board: every status, lanes, tags, due dates, notes and a photo', async () => {
    seedEverything()
    await openBoard()
    await screen.findByAltText('Attachment 1 of With a photo')
    await expectNoAccessibilityViolations()
  })

  it('a full board with the Someday drawer open', async () => {
    seedEverything()
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /someday/i }))
    await expectNoAccessibilityViolations()
  })

  it('a full board with Done history expanded', async () => {
    seedEverything()
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /earlier \(1\)/i }))
    await expectNoAccessibilityViolations()
  })

  it('a board while searching, with a collapsed lane', async () => {
    seedEverything()
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: 'Collapse Garden' }))
    await user.type(screen.getByLabelText('Search cards'), 'e')
    await expectNoAccessibilityViolations()
  })

  it('a board showing the error banner', async () => {
    seedEverything()
    const { failNextWrite } = await import('../test/fakeSupabase')
    const user = await openBoard()
    failNextWrite('offline')
    await user.click(within(screen.getByRole('article', { name: 'Book a guest' })).getByRole('button', { name: /^\+ Today/ }))
    await screen.findByRole('alert')
    await expectNoAccessibilityViolations()
  })

  it('a board with an undo toast showing', async () => {
    seedEverything()
    const user = await openBoard()
    await user.click(within(screen.getByRole('article', { name: 'Book a guest' })).getByRole('button', { name: /^\+ Today/ }))
    await screen.findByRole('button', { name: 'Undo' })
    await expectNoAccessibilityViolations()
  })
})

describe('axe: dialogs', () => {
  it('the card editor', async () => {
    seedEverything()
    const user = await openBoard()
    await user.click(within(screen.getByRole('article', { name: 'Edit episode' })).getByRole('button', { name: 'Edit episode' }))
    await screen.findByRole('dialog', { name: 'Task' })
    await expectNoAccessibilityViolations()
  })

  it('the card editor asking to discard changes', async () => {
    seedEverything()
    const user = await openBoard()
    await user.click(within(screen.getByRole('article', { name: 'Edit episode' })).getByRole('button', { name: 'Edit episode' }))
    await user.type(screen.getByLabelText('Title'), '!')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await screen.findByText('Discard your changes?')
    await expectNoAccessibilityViolations()
  })

  it('the "What should I do?" picker, in all its steps', async () => {
    seedEverything()
    db.cards = db.cards.filter((c) => c.column_id !== 'today') // so it picks from Up next
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /what should i do/i }))
    await expectNoAccessibilityViolations()
    await user.click(screen.getByRole('button', { name: /ready to focus/i }))
    await screen.findByRole('dialog', { name: 'Start with this one' })
    await expectNoAccessibilityViolations()
  })

  it('the swap dialog', async () => {
    seedEverything()
    db.cards.push(cardRow({ title: 'Third today', column_id: 'today' }))
    const user = await openBoard()
    await user.click(within(screen.getByRole('article', { name: 'Book a guest' })).getByRole('button', { name: /^\+ Today/ }))
    await screen.findByRole('dialog', { name: 'Today is full' })
    await expectNoAccessibilityViolations()
  })

  it('the lanes editor', async () => {
    seedEverything()
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /edit lanes/i }))
    await screen.findByRole('dialog', { name: 'Lanes' })
    await expectNoAccessibilityViolations()
  })

  it('the keyboard shortcuts list', async () => {
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: 'Shortcuts' }))
    await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })
    await expectNoAccessibilityViolations()
  })
})
