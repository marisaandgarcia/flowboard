import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import AuthGate from './AuthGate'
import Board from './Board'
import { cardRow, db, guestSession, setSession, supabaseModule } from '../test/fakeSupabase'
import { expectNoAccessibilityViolations } from '../test/axe'

const loaded = () => waitFor(() => expect(screen.queryByLabelText(/loading your board/i)).not.toBeInTheDocument())
const asGuest = async () => {
  setSession(guestSession())
  render(<Board />)
  await loaded()
  return userEvent.setup()
}

describe('trying it as a guest', () => {
  it('offers a one-click demo on the sign-in page, with an accessible layout', async () => {
    setSession(null)
    render(<AuthGate>board</AuthGate>)
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Try it now, no sign-up' }))
    expect(supabaseModule.signInAsGuest).toHaveBeenCalled()
    await expectNoAccessibilityViolations()
  })

  it('says so when the demo is switched off', async () => {
    setSession(null)
    supabaseModule.signInAsGuest.mockResolvedValueOnce('disabled')
    render(<AuthGate>board</AuthGate>)
    await userEvent.setup().click(await screen.findByRole('button', { name: /try it now/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/switched off/i)
  })

  it('fills a new guest board with sample lanes and cards, once', async () => {
    await asGuest()
    expect(await screen.findByRole('article', { name: 'Sketch three logo directions' })).toBeInTheDocument()
    expect(db.projects).toHaveLength(3)
    expect(db.cards.filter((c) => c.column_id === 'today')).toHaveLength(2)
  })

  it('does not refill a board the guest has cleared', async () => {
    localStorage.setItem(`catchall.seeded.${guestSession().user.id}`, '1')
    await asGuest()
    expect(db.cards).toHaveLength(0)
  })

  it('never adds sample cards to a real account', async () => {
    render(<Board />)
    await loaded()
    expect(db.cards).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('has no image upload', async () => {
    db.cards.push(cardRow({ title: 'Mine' }))
    const user = await asGuest()
    await user.click(screen.getByRole('button', { name: 'Mine' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByLabelText('Upload images')).not.toBeInTheDocument()
    expect(within(dialog).getByText(/upload is turned off in the demo/i)).toBeInTheDocument()
  })

  it('asks twice before leaving, because the board is lost', async () => {
    const user = await asGuest()
    await user.click(screen.getByRole('button', { name: 'Leave demo' }))
    expect(supabaseModule.signOut).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /really leave/i }))
    expect(supabaseModule.signOut).toHaveBeenCalled()
  })

  it('is limited in the database too, not only on screen', () => {
    const sql = readFileSync('supabase/migrations/20261207000000_guest_limits.sql', 'utf8')
    expect(sql).toMatch(/as restrictive for insert to authenticated/)
    expect(sql).toMatch(/is_anonymous/)
    expect(sql).toMatch(/security invoker set search_path = ''/)
  })
})
