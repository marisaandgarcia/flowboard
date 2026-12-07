// Regression tests for accessibility step 3: card semantics, hidden text, reorder without dragging,
// lane names that don't rely on colour, and the shortcuts setting.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Board from './Board'
import { Emoji } from '../ui'
import { cardRow, db, projectRow } from '../test/fakeSupabase'

async function openBoard() {
  const user = userEvent.setup()
  render(<Board />)
  await waitFor(() => expect(screen.queryByLabelText(/loading your board/i)).not.toBeInTheDocument())
  // Quick-add grabs focus on load; start each test with nothing focused.
  ;(document.activeElement as HTMLElement | null)?.blur()
  return user
}
const card = (title: string) => screen.getByRole('article', { name: title })
const titleButton = (title: string) => within(card(title)).getByRole('button', { name: title })
const menu = (title: string) => within(card(title)).getByRole('combobox')
const daysFromNow = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

describe('card semantics (regression: the whole card used to be one focusable, click-only element)', () => {
  it('is an article named by its title, containing a heading with a real button', async () => {
    db.cards.push(cardRow({ title: 'Plan the zine' }))
    await openBoard()
    const article = card('Plan the zine')
    expect(article).not.toHaveAttribute('tabindex')
    // In a lane, a card sits one level below the lane's own heading.
    const heading = within(article).getByRole('heading', { level: 4 })
    expect(within(heading).getByRole('button', { name: 'Plan the zine' })).toBeInTheDocument()
  })

  it('uses a level-3 heading for cards in Today, under the "Today" heading', async () => {
    db.cards.push(cardRow({ title: 'On today list', column_id: 'today' }))
    await openBoard()
    expect(within(card('On today list')).getByRole('heading', { level: 3 })).toBeInTheDocument()
  })

  it('opens the editor from the keyboard with Enter or Space on the title', async () => {
    db.cards.push(cardRow({ title: 'Keyboard card' }))
    const user = await openBoard()
    titleButton('Keyboard card').focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: 'Task' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(titleButton('Keyboard card')).toHaveFocus()
    await user.keyboard(' ')
    expect(screen.getByRole('dialog', { name: 'Task' })).toBeInTheDocument()
  })

  it('has a single tab stop to open the card, then its own action buttons', async () => {
    db.cards.push(cardRow({ title: 'Tab through me' }))
    const user = await openBoard()
    const names = async () => {
      const seen: string[] = []
      titleButton('Tab through me').focus()
      for (let i = 0; i < 3; i++) {
        seen.push(document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '')
        await user.tab()
      }
      return seen
    }
    const seen = await names()
    expect(seen[0]).toBe('Tab through me')
    expect(seen[1]).toMatch(/^\+ Today/)
    expect(seen[2]).toMatch(/Move “Tab through me” to…/)
  })

  it('keeps the card shortcuts working from any control inside the card', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'From a button' }))
    const user = await openBoard()
    within(card('From a button')).getByRole('button', { name: /^\+ Today/ }).focus()
    await user.keyboard('d')
    await waitFor(() => expect(db.cards[0].column_id).toBe('done'))
  })
})

describe('text for assistive technology (regression: meaning lived only in tooltips and emoji)', () => {
  it('gives the energy icon a text label on small cards and hides the emoji itself', async () => {
    db.cards.push(cardRow({ title: 'Deep work', energy: 'high' }))
    await openBoard()
    const tags = within(card('Deep work'))
    expect(tags.getByText('Needs focus')).toHaveClass('sr-only')
    expect(card('Deep work').querySelector('.card-energy [aria-hidden="true"]')).toHaveTextContent('⚡')
  })

  it('shows the energy label in full on a Today card, still without reading the emoji', async () => {
    db.cards.push(cardRow({ title: 'Big task', energy: 'low', column_id: 'today' }))
    await openBoard()
    expect(within(card('Big task')).getByText(/Low energy OK/)).not.toHaveClass('sr-only')
    expect(card('Big task').querySelector('.card-energy [aria-hidden="true"]')).toHaveTextContent('🌙')
  })

  it('reads an effort tag as "Effort M", not just "M"', async () => {
    db.cards.push(cardRow({ title: 'Sized', effort: 'M' }))
    await openBoard()
    expect(within(card('Sized')).getByText(/^Effort/)).toHaveClass('sr-only')
  })

  it('names repeated buttons with their card, and never with the decorative ✓', async () => {
    db.cards.push(cardRow({ title: 'First', column_id: 'next' }), cardRow({ title: 'Second', column_id: 'next' }), cardRow({ title: 'Third', column_id: 'today' }))
    await openBoard()
    expect(screen.getByRole('button', { name: '+ Today: First' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ Today: Second' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Done: Third' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Not today: Third' })).toBeInTheDocument()
  })

  it('does not read decorative emoji in buttons and headings', async () => {
    await openBoard()
    for (const name of ['Edit lanes', 'Shortcuts', 'What should I do?', 'Idea']) {
      expect(screen.getByRole('button', { name }), name).toBeInTheDocument()
    }
    expect(screen.getByRole('heading', { name: 'Up next', level: 2 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Idea parking lot', level: 2 })).toBeInTheDocument()
  })

  it('has an Emoji helper that hides its content from screen readers', () => {
    render(<Emoji>🎉</Emoji>)
    expect(screen.getByText('🎉')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('lane identity without colour alone (regression)', () => {
  it('keeps the lane name for screen readers on a due-soon chip, without showing it', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast', color: 'pink' }))
    db.cards.push(cardRow({ title: 'Book guest', project_id: 'p1', due_date: daysFromNow(1) }))
    await openBoard()
    expect(within(screen.getByRole('region', { name: 'Coming up' })).getByText(', lane Podcast')).toHaveClass('sr-only')
  })

  it('puts the lane and completion date in a finished card\'s name', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast' }))
    db.cards.push(cardRow({ title: 'Wrote essay', column_id: 'done', project_id: 'p1', completed_at: new Date().toISOString() }))
    await openBoard()
    expect(screen.getByRole('button', { name: /^Wrote essay, lane Podcast, completed / })).toBeInTheDocument()
  })

  it('names a lane-less finished card by its date only', async () => {
    db.cards.push(cardRow({ title: 'Loose win', column_id: 'done', completed_at: new Date().toISOString() }))
    await openBoard()
    expect(screen.getByRole('button', { name: /^Loose win, completed / })).toBeInTheDocument()
  })
})

describe('reordering without dragging (regression: reorder was drag-only)', () => {
  const seedThree = () =>
    db.cards.push(
      cardRow({ id: 'a', title: 'First', sort: 0 }),
      cardRow({ id: 'b', title: 'Second', sort: 1 }),
      cardRow({ id: 'c', title: 'Third', sort: 2 }),
    )
  const sortOf = (id: string) => db.cards.find((c) => c.id === id)?.sort

  it('moves a card down a place from its menu, and says so', async () => {
    seedThree()
    const user = await openBoard()
    await user.selectOptions(menu('First'), 'Move down in list')
    await waitFor(() => expect(sortOf('a')).toBe(1))
    expect([sortOf('b'), sortOf('c')]).toEqual([0, 2])
    expect(screen.getAllByText('Moved down in list').length).toBeGreaterThan(0)
  })

  it('moves a card up a place', async () => {
    seedThree()
    const user = await openBoard()
    await user.selectOptions(menu('Third'), 'Move up in list')
    await waitFor(() => expect(sortOf('c')).toBe(1))
    expect(sortOf('b')).toBe(2)
  })

  it('puts keyboard focus back on the card\'s menu afterwards', async () => {
    seedThree()
    const user = await openBoard()
    await user.selectOptions(menu('First'), 'Move down in list')
    await waitFor(() => expect(menu('First')).toHaveFocus())
  })

  it('disables moving past either end of the list', async () => {
    seedThree()
    await openBoard()
    expect(within(menu('First')).getByRole('option', { name: 'Move up in list' })).toBeDisabled()
    expect(within(menu('First')).getByRole('option', { name: 'Move down in list' })).toBeEnabled()
    expect(within(menu('Third')).getByRole('option', { name: 'Move down in list' })).toBeDisabled()
  })

  it('also works in Today', async () => {
    db.cards.push(cardRow({ id: 'a', title: 'T1', column_id: 'today', sort: 0 }), cardRow({ id: 'b', title: 'T2', column_id: 'today', sort: 1 }))
    const user = await openBoard()
    await user.selectOptions(menu('T1'), 'Move down in list')
    await waitFor(() => expect(sortOf('a')).toBe(1))
  })

  it('only reorders within its own lane', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast' }))
    db.cards.push(
      cardRow({ id: 'a', title: 'In lane', project_id: 'p1', sort: 0 }),
      cardRow({ id: 'b', title: 'No lane', project_id: null, sort: 0 }),
    )
    await openBoard()
    expect(within(menu('In lane')).getByRole('option', { name: 'Move down in list' })).toBeDisabled()
  })

  it('offers no ordering options when the database has no sort column yet', async () => {
    const row = cardRow({ title: 'Legacy' })
    delete row.sort
    db.cards.push(row)
    await openBoard()
    expect(within(menu('Legacy')).queryByRole('option', { name: /in list/i })).not.toBeInTheDocument()
  })
})

describe('single-key shortcuts setting (regression: N and / could not be turned off)', () => {
  const openHelp = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Shortcuts' }))
    return screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
  }

  it('lists the shortcuts, and "?" opens the list', async () => {
    const user = await openBoard()
    await user.keyboard('?')
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
    for (const key of ['N', '/', '?', 'T', 'D', 'Enter', 'Esc']) {
      expect(within(dialog).getByText(key, { selector: 'kbd' }), key).toBeInTheDocument()
    }
    expect(within(dialog).getByRole('checkbox', { name: 'Single-key shortcuts' })).toBeChecked()
  })

  it('turns every single-key shortcut off, and remembers it', async () => {
    db.cards.push(cardRow({ id: 'c1', title: 'Hands off' }))
    const user = await openBoard()
    const dialog = await openHelp(user)
    await user.click(within(dialog).getByRole('checkbox', { name: 'Single-key shortcuts' }))
    expect(localStorage.getItem('catchall.shortcuts')).toBe('off')
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(screen.getByRole('button', { name: 'Shortcuts' })).toHaveFocus()
    ;(document.activeElement as HTMLElement).blur()

    await user.keyboard('/')
    expect(screen.getByLabelText('Search cards')).not.toHaveFocus()
    await user.keyboard('n')
    expect(screen.getByLabelText('New task or idea')).not.toHaveFocus()
    await user.keyboard('?')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    titleButton('Hands off').focus()
    await user.keyboard('t')
    await user.keyboard('d')
    expect(db.cards[0].column_id).toBe('next')
  })

  it('starts switched off when it was saved that way, but the Shortcuts button still opens the list', async () => {
    localStorage.setItem('catchall.shortcuts', 'off')
    const user = await openBoard()
    await user.keyboard('n')
    expect(screen.getByLabelText('New task or idea')).not.toHaveFocus()
    const dialog = await openHelp(user)
    expect(within(dialog).getByRole('checkbox', { name: 'Single-key shortcuts' })).not.toBeChecked()
    expect(within(dialog).getByText('Single-key (off)')).toBeInTheDocument()
  })

  it('keeps Ctrl+Z undo working with single-key shortcuts off', async () => {
    localStorage.setItem('catchall.shortcuts', 'off')
    db.cards.push(cardRow({ id: 'c1', title: 'Undo me' }))
    const user = await openBoard()
    await user.click(within(card('Undo me')).getByRole('button', { name: /^\+ Today/ }))
    await waitFor(() => expect(db.cards[0].column_id).toBe('today'))
    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('{Control>}z{/Control}')
    await waitFor(() => expect(db.cards[0].column_id).toBe('next'))
  })

  it('can be switched back on', async () => {
    localStorage.setItem('catchall.shortcuts', 'off')
    const user = await openBoard()
    const dialog = await openHelp(user)
    await user.click(within(dialog).getByRole('checkbox', { name: 'Single-key shortcuts' }))
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))
    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('n')
    expect(screen.getByLabelText('New task or idea')).toHaveFocus()
    expect(localStorage.getItem('catchall.shortcuts')).toBe('on')
  })
})

describe('page structure (regression, step 4)', () => {
  it('has one main landmark, a banner, and a search landmark', async () => {
    await openBoard()
    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('id', 'main-content')
    expect(screen.getAllByRole('main')).toHaveLength(1)
    // (Testing Library calls every <header> a banner; only the page-level one is, which axe checks.)
    const pageHeader = document.querySelector('header.app-header')!
    expect(pageHeader.parentElement).toHaveClass('board-wrap')
    expect(main.contains(pageHeader)).toBe(false)
    expect(within(main).getByRole('search', { name: 'Filter cards' })).toBeInTheDocument()
  })

  it('keeps the quick-add box, strips and lanes inside main, and the header outside it', async () => {
    db.cards.push(cardRow({ title: 'Inside main' }))
    await openBoard()
    const main = screen.getByRole('main')
    expect(within(main).getByLabelText('New task or idea')).toBeInTheDocument()
    expect(within(main).getByRole('article', { name: 'Inside main' })).toBeInTheDocument()
    expect(within(main).queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(within(document.querySelector<HTMLElement>('header.app-header')!).getByRole('heading', { level: 1, name: 'Catchall' })).toBeInTheDocument()
  })

  it('offers a skip link as the first tab stop, pointing at main', async () => {
    const user = await openBoard()
    await user.tab()
    const skip = screen.getByRole('link', { name: 'Skip to your board' })
    expect(skip).toHaveFocus()
    expect(skip).toHaveAttribute('href', '#main-content')
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1') // so the jump can move focus into it
  })

  it('makes Someday a real heading with the toggle inside it', async () => {
    await openBoard()
    const heading = screen.getByRole('heading', { level: 2, name: /someday/i })
    expect(within(heading).getByRole('button', { name: /someday/i })).toHaveAttribute('aria-expanded', 'false')
  })

  it('makes each lane name a heading, with the lane\'s cells as labelled groups', async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast' }))
    await openBoard()
    expect(screen.getByRole('heading', { level: 3, name: 'Podcast' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Podcast, up next' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Podcast, ideas' })).toBeInTheDocument()
  })

  it('gives the loading skeleton a status role so it is announced', () => {
    render(<Board />)
    expect(screen.getByRole('status', { name: /loading your board/i })).toHaveAttribute('aria-busy', 'true')
  })
})

describe('attachment images (regression: thumbnails had empty alt text)', () => {
  const PATH = '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.jpg'

  it('describes a thumbnail on a card by its position and the card title', async () => {
    db.cards.push(cardRow({ title: 'Mood board', image_paths: [PATH] }))
    await openBoard()
    expect(await screen.findByAltText('Attachment 1 of Mood board')).toHaveAttribute('src', `https://signed.test/${PATH}`)
  })

  it('does the same in the card editor', async () => {
    db.cards.push(cardRow({ title: 'Mood board', image_paths: [PATH] }))
    const user = await openBoard()
    await user.click(titleButton('Mood board'))
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByAltText('Attachment 1 of Mood board')).toBeInTheDocument()
  })

  it('never loads an image from a path that is not one of the app\'s own', async () => {
    db.cards.push(cardRow({ title: 'Sneaky', image_paths: ['https://evil.test/tracker.jpg', '../../other-user.jpg'] }))
    await openBoard()
    expect(document.querySelector('img')).toBeNull()
  })
})

describe('lane colour picker (regression: custom radio buttons without arrow keys)', () => {
  const openLanes = async () => {
    db.projects.push(projectRow({ id: 'p1', name: 'Podcast', color: 'pink' }))
    const user = await openBoard()
    await user.click(screen.getByRole('button', { name: /edit lanes/i }))
    return { user, dialog: screen.getByRole('dialog', { name: 'Lanes' }) }
  }

  it('is a group of native radio buttons named by colour, with the current one checked', async () => {
    const { dialog } = await openLanes()
    const group = within(dialog).getByRole('radiogroup', { name: 'Podcast color' })
    const radios = within(group).getAllByRole('radio')
    expect(radios).toHaveLength(8)
    expect(radios.every((r) => r.tagName === 'INPUT' && r.getAttribute('type') === 'radio')).toBe(true)
    expect(within(group).getByRole('radio', { name: 'pink' })).toBeChecked()
    expect(within(group).getAllByRole('radio', { checked: true })).toHaveLength(1)
  })

  it('changes the lane colour when one is chosen', async () => {
    const { user, dialog } = await openLanes()
    const group = within(within(dialog).getByRole('radiogroup', { name: 'Podcast color' }))
    await user.click(group.getByRole('radio', { name: 'teal' }))
    await waitFor(() => expect(db.projects[0].color).toBe('teal'))
  })

  it('moves between colours with the arrow keys, the way radio groups do', async () => {
    const { user, dialog } = await openLanes()
    within(within(dialog).getByRole('radiogroup', { name: 'Podcast color' })).getByRole('radio', { name: 'pink' }).focus()
    await user.keyboard('{ArrowRight}')
    await waitFor(() => expect(db.projects[0].color).not.toBe('pink'))
  })

  it('has its own radio group for a new lane', async () => {
    const { dialog } = await openLanes()
    expect(within(dialog).getByRole('radiogroup', { name: 'New lane color' })).toBeInTheDocument()
  })
})
