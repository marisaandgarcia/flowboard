import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { sendSignInLink, signInAsGuest } from '../supabase'
import { useSession } from '../useSession'
import { Button } from '../ui'
import './AuthGate.css'

/**
 * Shows the board only to a signed-in user. Visitors can try it as a guest in one click;
 * the emailed link is for existing accounts only (there is no sign-up form).
 */
export default function AuthGate({ children }: { children: ReactNode }) {
  const session = useSession()
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [guestBusy, setGuestBusy] = useState(false)
  const [guestProblem, setGuestProblem] = useState('')

  if (session === undefined) return <p className="muted auth-loading">Checking your session…</p>
  if (session) return <>{children}</>

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    setProblem('')
    const result = await sendSignInLink(email)
    if (result === 'sent') setMessage('Check your email. If that address has an account, a sign-in link is on its way.')
    else if (result === 'rate-limited') setProblem('Too many requests. Please wait a minute and try again.')
    else setProblem('Couldn’t send the link right now. Please try again.')
    setBusy(false)
  }

  const tryAsGuest = async () => {
    setGuestBusy(true)
    setGuestProblem('')
    const result = await signInAsGuest()
    if (result === 'rate-limited') setGuestProblem('Lots of people are trying it right now. Please wait a few minutes.')
    else if (result === 'disabled') setGuestProblem('The demo is switched off at the moment.')
    else if (result === 'failed') setGuestProblem('Couldn’t start the demo. Please try again.')
    setGuestBusy(false)
  }

  return (
    <main className="auth">
      <div className="auth-card">
        <h1>Catchall</h1>
        <p className="tagline">Catch everything. Do three things.</p>
        <Button variant="primary" disabled={guestBusy} onClick={() => void tryAsGuest()}>
          {guestBusy ? 'Setting up your board…' : 'Try it now, no sign-up'}
        </Button>
        <p className="auth-hint">You get your own board with sample cards. It stays in this browser, so don’t add anything private.</p>
        {guestProblem && (
          <p className="error" role="alert">
            {guestProblem}
          </p>
        )}
      <form className="auth-form" onSubmit={submit}>
        <h2>Already have an account?</h2>
        <label>
          Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <p className="auth-note" role="status">
          {message}
        </p>
        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        <Button type="submit" disabled={busy || !email}>
          {busy ? 'Sending…' : 'Email me a sign-in link'}
        </Button>
      </form>
      </div>
    </main>
  )
}
