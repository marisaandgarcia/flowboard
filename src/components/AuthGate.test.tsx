import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import AuthGate from './AuthGate'
import { fakeSession, setSession, supabaseModule } from '../test/fakeSupabase'

const secret = <p>Your private board</p>

describe('AuthGate (regression: the board is only for a signed-in user)', () => {
  it('shows only the sign-in form when signed out, never the board', async () => {
    setSession(null)
    render(<AuthGate>{secret}</AuthGate>)
    expect(await screen.findByRole('button', { name: 'Email me a sign-in link' })).toBeInTheDocument()
    expect(screen.queryByText('Your private board')).not.toBeInTheDocument()
  })

  it('has no password field and no sign-up option', async () => {
    setSession(null)
    render(<AuthGate>{secret}</AuthGate>)
    await screen.findByLabelText('Email')
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/sign up|create account|register/i)).not.toBeInTheDocument()
  })

  it('shows the board once signed in', async () => {
    render(<AuthGate>{secret}</AuthGate>)
    expect(await screen.findByText('Your private board')).toBeInTheDocument()
  })

  it('swaps to the board when a session appears, and back to sign-in on sign-out', async () => {
    setSession(null)
    render(<AuthGate>{secret}</AuthGate>)
    await screen.findByLabelText('Email')
    act(() => setSession(fakeSession()))
    expect(await screen.findByText('Your private board')).toBeInTheDocument()
    act(() => setSession(null))
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
    expect(screen.queryByText('Your private board')).not.toBeInTheDocument()
  })

  it('sends the link and gives the same neutral confirmation for any address', async () => {
    setSession(null)
    const user = userEvent.setup()
    render(<AuthGate>{secret}</AuthGate>)
    await user.type(await screen.findByLabelText('Email'), 'anyone@example.test')
    await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))
    expect(supabaseModule.sendSignInLink).toHaveBeenCalledWith('anyone@example.test')
    expect(await screen.findByText(/if that address has an account, a sign-in link is on its way/i)).toBeInTheDocument()
  })

  it('keeps a persistent status region so the confirmation is announced', async () => {
    setSession(null)
    render(<AuthGate>{secret}</AuthGate>)
    const status = await screen.findByRole('status')
    expect(status).toBeEmptyDOMElement()
  })

  it('explains rate limiting and failures', async () => {
    setSession(null)
    const user = userEvent.setup()
    render(<AuthGate>{secret}</AuthGate>)
    await user.type(await screen.findByLabelText('Email'), 'a@example.test')
    supabaseModule.sendSignInLink.mockResolvedValueOnce('rate-limited')
    await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/too many requests/i)
    supabaseModule.sendSignInLink.mockResolvedValueOnce('failed')
    await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/couldn.t send the link/i))
  })
})
