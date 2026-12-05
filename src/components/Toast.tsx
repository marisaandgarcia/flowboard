import { useEffect, useRef, useState } from 'react'
import './Toast.css'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastState {
  id: number
  message: string
  actions?: ToastAction[]
  /** How long it stays, in ms. Toasts with actions stay longer by default. */
  duration?: number
}

interface Props {
  toast: ToastState | null
  onDone: () => void
}

/**
 * Always mounted. The screen-reader announcement lives in a region that exists before any message arrives
 * (a live region created together with its text is often not announced). The visible toast pauses its
 * countdown while hovered or focused, so there is time to reach the action.
 */
export default function Toast({ toast, onDone }: Props) {
  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {toast && <span key={toast.id}>{toast.message}</span>}
      </div>
      {toast && <ToastView key={toast.id} toast={toast} onDone={onDone} />}
    </>
  )
}

function ToastView({ toast, onDone }: { toast: ToastState; onDone: () => void }) {
  const ms = toast.duration ?? (toast.actions?.length ? 7000 : 4000)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const held = hovered || focused
  const remaining = useRef(ms)

  useEffect(() => {
    if (held) return
    const startedAt = Date.now()
    const timer = window.setTimeout(onDone, remaining.current)
    return () => {
      window.clearTimeout(timer)
      // Keep what was left, with a little grace, for when the pointer or focus leaves.
      remaining.current = Math.max(2000, remaining.current - (Date.now() - startedAt))
    }
  }, [held, onDone])

  return (
    <div
      className="toast"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <span aria-hidden="true">{toast.message}</span>
      {toast.actions?.map((a) => (
        <button
          key={a.label}
          type="button"
          className="toast-action"
          aria-keyshortcuts={a.label === 'Undo' ? 'Control+Z Meta+Z' : undefined}
          title={a.label === 'Undo' ? 'Undo (Ctrl or Cmd + Z)' : undefined}
          onClick={() => {
            a.onClick()
            onDone()
          }}
        >
          {a.label}
        </button>
      ))}
    </div>
  )
}
