import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Board from './Board'
import { calls, cardRow, db, projectRow } from '../test/fakeSupabase'

async function openBoard() {
  const user = userEvent.setup()
  render(<Board />)
  await waitFor(() => expect(screen.queryByLabelText(/loading your board/i)).not.toBeInTheDocument())
  return user
}

// A card is an <article> named by its title; its title is a button that opens the editor.
const card = (title: string) => screen.getByRole('article', { name: title })
const maybeCard = (title: string) => screen.queryByRole('article', { name: title })
const titleButton = (title: string) => within(card(title)).getByRole('button', { name: title })
const todaySection = () => screen.getByRole('region', { name: 'Today' })

describe('Board: creating cards', () => {
  it('adds a task from the quick-add box and saves it to Up next', async () => {
    const user = await openBoard()
    await user.type(screen.getByLabelText('New task or idea'), 'Book the venue{Enter}')
    expect(card('Book the venue')).toBeInTheDocument()
    expect(screen.getByLabelText('New task or idea')).toHaveValue('')
    await waitFor(() => expect(calls.inserts).toHaveLength(1))
    expect(calls.inserts[0].row).toMatchObject({ title: 'Book the venue', column_id: 'next' })
  })

  it('parks an idea when "Idea" is selected', async () => {
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /idea/i, pressed: false }))
    await user.type(screen.getByLabelText('New task or idea'), 'Zine about moths{Enter}')
    await waitFor(() => expect(calls.inserts[0]?.row.column_id).toBe('ideas'))
  })

  it('puts the card in the chosen lane and says where it went', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast', color: 'pink' }))
    const user = await openBoard()
    await user.selectOptions(screen.getByLabelText('Lane'), 'Podcast')
    await user.type(screen.getByLabelText('New task or idea'), 'Record intro{Enter}')
    await waitFor(() => expect(calls.inserts[0]?.row.project_id).toBe('p1'))
    // The message is in the screen-reader announcement and in the visible toast.
    expect(screen.getAllByText('Saved to Podcast → Up next')).toHaveLength(2)
  })

  it('ignores an empty title', async () => {
    const user = await openBoard()
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
    await user.type(screen.getByLabelText('New task or idea'), '   {Enter}')
    expect(calls.inserts).toHaveLength(0)
  })

  it('adds straight into a lane from the lane\'s own "+ Add task"', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast' }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: 'Add task to Podcast' }))
    await user.type(screen.getByLabelText('New task in Podcast'), 'Pick a mic{Enter}')
    await waitFor(() => expect(calls.inserts[0]?.row).toMatchObject({ title: 'Pick a mic', project_id: 'p1', column_id: 'next' }))
  })
})

describe('Board: editing cards', () => {
  it('opens a card, saves changes, and shows them', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Draft outline' }))
    const user = await openBoard()
    await user.click(titleButton('Draft outline'))
    const dialog = screen.getByRole('dialog', { name: 'Task' })
    const title = within(dialog).getByLabelText('Title')
    await user.clear(title)
    await user.type(title, 'Final outline')
    await user.type(within(dialog).getByLabelText('Notes'), 'Ask Sam for feedback')
    await user.click(within(dialog).getByRole('button', { name: /^M · / }))
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(card('Final outline')).toBeInTheDocument()
    await waitFor(() => expect(calls.updates).toHaveLength(1))
    expect(calls.updates[0].patch).toMatchObject({ title: 'Final outline', description: 'Ask Sam for feedback', effort: 'M' })
  })

  it('does not save when you cancel', async () => {
    db.cards.push(cardRow({ title: 'Keep as is' }))
    const user = await openBoard()
    await user.click(titleButton('Keep as is'))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(calls.updates).toHaveLength(0)
  })
})

describe('Board: moving cards', () => {
  it('moves a task into Today with "+ Today", and Undo puts it back', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Send invoice' }))
    const user = await openBoard()
    await user.click(within(card('Send invoice')).getByRole('button', { name: /^\+ Today/ }))
    expect(within(todaySection()).getByText('Send invoice')).toBeInTheDocument()
    await waitFor(() => expect(db.cards[0].column_id).toBe('today'))

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(db.cards[0].column_id).toBe('next'))
    expect(within(todaySection()).queryByText('Send invoice')).not.toBeInTheDocument()
  })

  it('marks a Today task done, lists it under "done this week", and Ctrl+Z undoes it', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Ship it', column_id: 'today' }))
    const user = await openBoard()
    await user.click(within(card('Ship it')).getByRole('button', { name: /^Done/ }))
    await waitFor(() => expect(db.cards[0].column_id).toBe('done'))
    expect(db.cards[0].completed_at).not.toBeNull()
    expect(screen.getByText('done this week', { exact: false })).toBeInTheDocument()
    expect(screen.getAllByText('Marked done ✓').length).toBeGreaterThan(0)

    await user.keyboard('{Control>}z{/Control}')
    await waitFor(() => expect(db.cards[0].column_id).toBe('today'))
    expect(db.cards[0].completed_at).toBeNull()
  })

  it('moves a card with the "Move to…" menu (works without drag and drop)', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Someday maybe' }))
    const user = await openBoard()
    await user.selectOptions(within(card('Someday maybe')).getByRole('combobox'), 'Someday')
    await waitFor(() => expect(db.cards[0].column_id).toBe('someday'))
  })

  it('turns an idea into a task with "Make it a task"', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Podcast about bees', column_id: 'ideas' }))
    const user = await openBoard()
    await user.click(within(card('Podcast about bees')).getByRole('button', { name: /^Make it a task/ }))
    await waitFor(() => expect(db.cards[0].column_id).toBe('next'))
  })

  it('"Not done" on a finished card sends it back to Up next', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Oops', column_id: 'done', completed_at: new Date().toISOString() }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /not done: move oops back to up next/i }))
    await waitFor(() => expect(db.cards[0].column_id).toBe('next'))
    expect(db.cards[0].completed_at).toBeNull()
  })

  it('offers to swap when Today is full instead of just refusing', async () => {
    db.cards.push(
      cardRow({ id: 't1', title: 'One', column_id: 'today' }),
      cardRow({ id: 't2', title: 'Two', column_id: 'today' }),
      cardRow({ id: 't3', title: 'Three', column_id: 'today' }),
      cardRow({ id: 'n1', title: 'Newcomer', column_id: 'next' }),
    )
    const user = await openBoard()
    await user.click(within(card('Newcomer')).getByRole('button', { name: /^\+ Today/ }))
    const dialog = screen.getByRole('dialog', { name: 'Today is full' })
    await user.click(within(dialog).getByRole('button', { name: /swap out “two”/i }))

    await waitFor(() => expect(db.cards.find((c) => c.id === 'n1')?.column_id).toBe('today'))
    expect(db.cards.find((c) => c.id === 't2')?.column_id).toBe('next')
    expect(db.cards.filter((c) => c.column_id === 'today')).toHaveLength(3)
  })

  it('moves a card out of a lane with the card editor', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast' }), projectRow({ id: 'p2', name: 'Garden' }))
    db.cards.push(cardRow({ id: 'c1', title: 'Plant bulbs', project_id: 'p1' }))
    const user = await openBoard()
    await user.click(titleButton('Plant bulbs'))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Lane'), 'Garden')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(db.cards[0].project_id).toBe('p2'))
  })
})

describe('Board: deleting cards', () => {
  async function deleteViaEditor(title: string) {
    const user = await openBoard()
    await user.click(titleButton(title))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await user.click(within(dialog).getByRole('button', { name: 'Really delete?' }))
    return user
  }

  it('asks twice, then deletes the card', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Old news' }))
    await deleteViaEditor('Old news')
    expect(maybeCard('Old news')).not.toBeInTheDocument()
    await waitFor(() => expect(db.cards).toHaveLength(0))
  })

  it('does not delete on the first click', async () => {
    db.cards.push(cardRow({ title: 'Safe' }))
    const user = await openBoard()
    await user.click(titleButton('Safe'))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('button', { name: 'Really delete?' })).toBeInTheDocument()
    expect(calls.deletes).toHaveLength(0)
  })

  it('Undo brings a deleted card back, in the database too', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Oops delete', description: 'notes here' }))
    const user = await deleteViaEditor('Oops delete')
    await waitFor(() => expect(db.cards).toHaveLength(0))
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(card('Oops delete')).toBeInTheDocument()
    await waitFor(() => expect(db.cards).toHaveLength(1))
    expect(db.cards[0]).toMatchObject({ id: 'c1', description: 'notes here' })
  })
})

describe('Board: errors', () => {
  it('shows a banner with Retry and Dismiss when a save fails', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Flaky' }))
    const { failNextWrite } = await import('../test/fakeSupabase')
    const user = await openBoard()
    failNextWrite('network down')
    await user.click(within(card('Flaky')).getByRole('button', { name: /^\+ Today/ }))
    const banner = await screen.findByRole('alert')
    expect(banner).toHaveTextContent(/couldn't save that change/i)
    await user.click(within(banner).getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
