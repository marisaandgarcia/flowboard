// Regression tests for the behaviour added or fixed during today's UX, accessibility and security audits.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Board from './Board'
import { calls, cardRow, db, projectRow, supabaseModule } from '../test/fakeSupabase'

async function openBoard() {
  const user = userEvent.setup()
  render(<Board />)
  await waitFor(() => expect(screen.queryByLabelText(/loading your board/i)).not.toBeInTheDocument())
  return user
}
const card = (title: string) => screen.getByRole('article', { name: new RegExp(`^${title}\\.`) })
const maybeCard = (title: string) => screen.queryByRole('article', { name: new RegExp(`^${title}\\.`) })
const daysFromNow = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const isoDaysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

describe('loading and sign-out', () => {
  it('shows a labelled loading skeleton before the data arrives', () => {
    render(<Board />)
    expect(screen.getByLabelText(/loading your board/i)).toHaveAttribute('aria-busy', 'true')
  })

  it('signs out from the header', async () => {
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(supabaseModule.signOut).toHaveBeenCalled()
  })
})

describe('keyboard shortcuts', () => {
  it('"/" jumps to search and "N" jumps to quick-add', async () => {
    const user = await openBoard()
    // Quick-add is focused on load, and typing in a text field must not trigger shortcuts.
    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('/')
    expect(screen.getByLabelText('Search cards')).toHaveFocus()
    screen.getByLabelText('Search cards').blur()
    await user.keyboard('n')
    expect(screen.getByLabelText('New task or idea')).toHaveFocus()
  })

  it('does not hijack typing in a text field', async () => {
    const user = await openBoard()
    await user.click(screen.getByLabelText('Search cards'))
    await user.keyboard('n/')
    expect(screen.getByLabelText('Search cards')).toHaveValue('n/')
  })

  it('ignores the single-key shortcuts while a dialog is open (regression: keys leaked behind modals)', async () => {
    db.cards.push(cardRow({ title: 'Anything' }))
    const user = await openBoard()
    await user.click(card('Anything'))
    screen.getByRole('button', { name: 'Cancel' }).focus()
    await user.keyboard('n')
    expect(screen.getByLabelText('New task or idea')).not.toHaveFocus()
  })

  it('"T" sends the focused card to Today and "D" marks it done', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Quick one' }), cardRow({ id: 'c2', title: 'Other one' }))
    const user = await openBoard()
    card('Quick one').focus()
    await user.keyboard('t')
    await waitFor(() => expect(db.cards.find((c) => c.id === 'c1')?.column_id).toBe('today'))
    card('Other one').focus()
    await user.keyboard('d')
    await waitFor(() => expect(db.cards.find((c) => c.id === 'c2')?.column_id).toBe('done'))
  })

  it('Ctrl+Z does not undo while you are typing in a field', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Stay put' }))
    const user = await openBoard()
    await user.click(within(card('Stay put')).getByRole('button', { name: '+ Today' }))
    await waitFor(() => expect(db.cards[0].column_id).toBe('today'))
    await user.click(screen.getByLabelText('Search cards'))
    await user.keyboard('{Control>}z{/Control}')
    expect(db.cards[0].column_id).toBe('today')
  })
})

describe('dialog focus (regression)', () => {
  it('returns focus to the card after the editor closes', async () => {
    db.cards.push(cardRow({ title: 'Focus me' }))
    const user = await openBoard()
    await user.click(card('Focus me'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(card('Focus me')).toHaveFocus()
  })
})

describe('search and lane filter', () => {
  it('filters cards by title or notes and announces how many matched', async () => {
    db.cards.push(
      cardRow({ title: 'Buy bee suit' }),
      cardRow({ title: 'Call the plumber', description: 'about the bee problem' }),
      cardRow({ title: 'Water the ferns' }),
    )
    const user = await openBoard()
    await user.type(screen.getByLabelText('Search cards'), 'bee')
    expect(maybeCard('Water the ferns')).not.toBeInTheDocument()
    expect(card('Buy bee suit')).toBeInTheDocument()
    expect(card('Call the plumber')).toBeInTheDocument()
    expect(screen.getByText('2 cards match your search.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(card('Water the ferns')).toBeInTheDocument()
    expect(screen.queryByText(/cards? match your search/)).not.toBeInTheDocument()
  })

  it('says so when nothing matches', async () => {
    db.cards.push(cardRow({ title: 'Something' }))
    const user = await openBoard()
    await user.type(screen.getByLabelText('Search cards'), 'zzz')
    expect(screen.getByText('0 cards match your search.')).toBeInTheDocument()
    expect(screen.getByText('No cards match your search.')).toBeInTheDocument()
  })

  it('shows a matching Someday card without opening the drawer', async () => {
    db.cards.push(cardRow({ title: 'Resting bee idea', column_id: 'someday' }))
    const user = await openBoard()
    expect(maybeCard('Resting bee idea')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Search cards'), 'bee')
    expect(card('Resting bee idea')).toBeInTheDocument()
  })

  it('shows only one lane when its chip is chosen', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast' }), projectRow({ id: 'p2', name: 'Garden' }))
    db.cards.push(cardRow({ title: 'Edit audio', project_id: 'p1' }), cardRow({ title: 'Weed beds', project_id: 'p2' }))
    const user = await openBoard()
    await user.click(within(screen.getByRole('group', { name: 'Show lane' })).getByRole('button', { name: 'Garden' }))
    expect(card('Weed beds')).toBeInTheDocument()
    expect(maybeCard('Edit audio')).not.toBeInTheDocument()
  })

  it('collapses and expands a lane, and remembers it', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast' }))
    db.cards.push(cardRow({ title: 'Hide me', project_id: 'p1' }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: 'Collapse Podcast' }))
    expect(maybeCard('Hide me')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('flowboard.collapsedLanes')!)).toEqual(['p1'])
    await user.click(screen.getByRole('button', { name: 'Expand Podcast' }))
    expect(card('Hide me')).toBeInTheDocument()
  })

  it('opens a collapsed lane when you add a card to it', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast' }))
    localStorage.setItem('flowboard.collapsedLanes', JSON.stringify(['p1']))
    const user = await openBoard()
    await user.selectOptions(screen.getByLabelText('Lane'), 'Podcast')
    await user.type(screen.getByLabelText('New task or idea'), 'Brand new{Enter}')
    expect(await screen.findByRole('button', { name: 'Collapse Podcast' })).toBeInTheDocument()
    expect(card('Brand new')).toBeInTheDocument()
  })

  it('clears a filter that would hide the card you just added', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast' }), projectRow({ id: 'p2', name: 'Garden' }))
    const user = await openBoard()
    await user.click(within(screen.getByRole('group', { name: 'Show lane' })).getByRole('button', { name: 'Garden' }))
    await user.selectOptions(screen.getByLabelText('Lane'), 'Podcast')
    await user.type(screen.getByLabelText('New task or idea'), 'Visible please{Enter}')
    expect(await screen.findByRole('article', { name: /^Visible please\./ })).toBeInTheDocument()
  })
})

describe('the automatic sweep to Someday (regression: now announced, with Undo)', () => {
  it('moves tasks untouched for two weeks to Someday and says so', async () => {
    db.cards.push(
      cardRow({ id: 'old', title: 'Dusty', column_id: 'next', updated_at: isoDaysAgo(20) }),
      cardRow({ id: 'new', title: 'Fresh', column_id: 'next', updated_at: isoDaysAgo(1) }),
    )
    await openBoard()
    await waitFor(() => expect(db.cards.find((c) => c.id === 'old')?.column_id).toBe('someday'))
    expect(db.cards.find((c) => c.id === 'new')?.column_id).toBe('next')
    expect(screen.getAllByText(/1 untouched task moved to Someday/).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Show me' })).toBeInTheDocument()
  })

  it('Undo puts them back', async () => {
    db.cards.push(cardRow({ id: 'old', title: 'Dusty', column_id: 'next', updated_at: isoDaysAgo(20) }))
    const user = await openBoard()
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(db.cards[0].column_id).toBe('next'))
  })

  it('"Show me" opens the Someday drawer', async () => {
    db.cards.push(cardRow({ title: 'Dusty', column_id: 'next', updated_at: isoDaysAgo(20) }))
    const user = await openBoard()
    await user.click(await screen.findByRole('button', { name: 'Show me' }))
    expect(screen.getByRole('button', { name: /someday/i, expanded: true })).toBeInTheDocument()
  })
})

describe('Someday and Done', () => {
  it('lets a Someday card go back to Up next', async () => {
    db.cards.push(cardRow({ title: 'Resting', column_id: 'someday' }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /someday/i }))
    await user.click(within(card('Resting')).getByRole('button', { name: 'Back to Up next' }))
    await waitFor(() => expect(db.cards[0].column_id).toBe('next'))
  })

  it('keeps older completed cards in an "Earlier" history', async () => {
    db.cards.push(cardRow({ title: 'Ancient win', column_id: 'done', completed_at: isoDaysAgo(40) }))
    const user = await openBoard()
    expect(screen.queryByText('Ancient win', { exact: false })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Earlier (1)' }))
    expect(screen.getByText(/Ancient win/)).toBeInTheDocument()
  })
})

describe('confetti (regression: no longer on every completion)', () => {
  const finish = async (user: ReturnType<typeof userEvent.setup>, title: string) =>
    user.click(within(card(title)).getByRole('button', { name: '✓ Done' }))

  it('celebrates your first win of the day', async () => {
    db.cards.push(cardRow({ title: 'A', column_id: 'today' }), cardRow({ title: 'B', column_id: 'today' }))
    const user = await openBoard()
    await finish(user, 'A')
    expect(await screen.findByText('🎉 One down!')).toBeInTheDocument()
  })

  it('celebrates clearing Today', async () => {
    localStorage.setItem('flowboard.lastConfettiDay', todayKey())
    db.cards.push(cardRow({ title: 'Last one', column_id: 'today' }))
    const user = await openBoard()
    await finish(user, 'Last one')
    expect(await screen.findByText('🎉 Today is clear!')).toBeInTheDocument()
  })

  it('stays quiet for an ordinary later win', async () => {
    localStorage.setItem('flowboard.lastConfettiDay', todayKey())
    db.cards.push(cardRow({ title: 'A', column_id: 'today' }), cardRow({ title: 'B', column_id: 'today' }))
    const user = await openBoard()
    await finish(user, 'A')
    await waitFor(() => expect(db.cards.find((c) => c.title === 'A')?.column_id).toBe('done'))
    expect(screen.queryByText(/one down|today is clear/i)).not.toBeInTheDocument()
  })

  it('can be switched off, and the choice is remembered', async () => {
    db.cards.push(cardRow({ title: 'A', column_id: 'today' }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /confetti on/i }))
    expect(screen.getByRole('button', { name: /confetti off/i })).toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem('flowboard.confetti')).toBe('off')
    await finish(user, 'A')
    await waitFor(() => expect(db.cards[0].column_id).toBe('done'))
    expect(screen.queryByText(/one down|today is clear/i)).not.toBeInTheDocument()
  })
})

describe('"On the horizon" and due dates', () => {
  it('surfaces dated tasks that are not in Today, in plain words', async () => {
    db.cards.push(
      cardRow({ id: 'soon', title: 'File taxes', due_date: daysFromNow(1) }),
      cardRow({ id: 'late', title: 'Renew passport', due_date: daysFromNow(-3) }),
      cardRow({ id: 'far', title: 'Plan trip', due_date: daysFromNow(30) }),
      cardRow({ id: 'in-today', title: 'Already on it', column_id: 'today', due_date: daysFromNow(1) }),
    )
    await openBoard()
    const horizon = screen.getByRole('region', { name: 'Coming up' })
    expect(within(horizon).getByText('File taxes')).toBeInTheDocument()
    expect(within(horizon).getByText('Due tomorrow')).toBeInTheDocument()
    expect(within(horizon).getByText('Renew passport')).toBeInTheDocument()
    expect(within(horizon).getByText(/^Was due/)).toBeInTheDocument()
    expect(within(horizon).queryByText('Plan trip')).not.toBeInTheDocument()
    expect(within(horizon).queryByText('Already on it')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/overdue/i)
  })

  it('moves a due task into Today from the strip', async () => {
    db.cards.push(cardRow({ id: 'soon', title: 'File taxes', due_date: daysFromNow(1) }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: 'Move File taxes to Today' }))
    await waitFor(() => expect(db.cards[0].column_id).toBe('today'))
  })

  it('is hidden when nothing is coming up', async () => {
    db.cards.push(cardRow({ title: 'No date' }))
    await openBoard()
    expect(screen.queryByRole('region', { name: 'Coming up' })).not.toBeInTheDocument()
  })
})

describe('"What should I do?" picker', () => {
  it('explains each energy answer, then why it picked, and lets you tag the task', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Tidy desk' }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /what should i do/i }))
    expect(screen.getByText('Any task is fair game')).toBeInTheDocument()
    expect(screen.getByText('Quick or low-energy tasks only')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /ready to focus/i }))

    const dialog = screen.getByRole('dialog', { name: 'Start with this one' })
    expect(within(dialog).getByText('Tidy desk')).toBeInTheDocument()
    expect(within(dialog).getByText(/picked at random from the tasks that suit your energy/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/only task in up next/i)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: /needs focus/i }))
    await waitFor(() => expect(db.cards[0].energy).toBe('high'))
    await user.click(within(dialog).getByRole('button', { name: 'S' }))
    await waitFor(() => expect(db.cards[0].effort).toBe('S'))
  })

  it('picks a task that is due soon first, and says why', async () => {
    db.cards.push(cardRow({ title: 'No rush' }), cardRow({ title: 'Due tomorrow task', due_date: daysFromNow(1) }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /what should i do/i }))
    await user.click(screen.getByRole('button', { name: /ready to focus/i }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Due tomorrow task')).toBeInTheDocument()
    expect(within(dialog).getByText(/picked first because it's coming up: due tomorrow/i)).toBeInTheDocument()
  })

  it('says there is nothing to pick from when Up next is empty', async () => {
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /what should i do/i }))
    expect(screen.getByText(/up next is empty/i)).toBeInTheDocument()
  })
})

describe('lanes dialog', () => {
  it('reorders lanes with the arrows and saves the order', async () => {
    db.projects.push(projectRow({ id: 'a', name: 'Podcast', sort: 0 }), projectRow({ id: 'b', name: 'Garden', sort: 1 }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /edit lanes/i }))
    const dialog = screen.getByRole('dialog', { name: 'Lanes' })
    expect(within(dialog).getByRole('button', { name: 'Move Podcast up' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Move Garden up' }))
    await waitFor(() => expect(db.projects.find((p) => p.id === 'b')?.sort).toBe(0))
    expect(db.projects.find((p) => p.id === 'a')?.sort).toBe(1)
  })

  it('asks twice before deleting a lane, and keeps its cards', async () => {
    db.projects.push(projectRow({ id: 'a', name: 'Podcast' }))
    db.cards.push(cardRow({ title: 'Survivor', project_id: 'a' }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /edit lanes/i }))
    const dialog = screen.getByRole('dialog', { name: 'Lanes' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(calls.deletes).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Sure? Cards stay' }))
    await waitFor(() => expect(db.projects).toHaveLength(0))
    expect(db.cards).toHaveLength(1)
    expect(db.cards[0].project_id).toBeNull()
  })
})

describe('cards (accessibility)', () => {
  it('name the card and its move menu by title, so repeated controls are distinguishable', async () => {
    db.cards.push(cardRow({ title: 'Distinct title' }))
    await openBoard()
    expect(card('Distinct title')).toHaveAccessibleName(/^Distinct title\. Open to edit\./)
    expect(screen.getByRole('combobox', { name: /move “distinct title” to…/i })).toBeInTheDocument()
  })

  it('opens the editor from the keyboard with Enter', async () => {
    db.cards.push(cardRow({ title: 'Keyboard card' }))
    await openBoard()
    card('Keyboard card').focus()
    fireEvent.keyDown(card('Keyboard card'), { key: 'Enter' })
    expect(screen.getByRole('dialog', { name: 'Task' })).toBeInTheDocument()
  })
})
