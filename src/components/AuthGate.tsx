import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { sendSignInLink } from '../supabase'
import { useSession } from '../useSession'
import { Button } from '../ui'
import './AuthGate.css'

/** Shows the board only to a signed-in user. Sign-in is by emailed link; there is no sign-up form. */
export default function AuthGate({ children }: { children: ReactNode }) {
  const session = useSession()
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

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

  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <h1>Flowboard</h1>
        <p className="tagline">Catch everything. Do three things.</p>
        <label>
          Email
          <input type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {message && (
          <p className="auth-note" role="status">
            {message}
          </p>
        )}
        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={busy || !email}>
          {busy ? 'Sending…' : 'Email me a sign-in link'}
        </Button>
      </form>
    </main>
  )
}
