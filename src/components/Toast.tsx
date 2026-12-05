import { useEffect } from 'react'
import './Toast.css'

export interface ToastAction {
  label: string
  onClick: () => void
}

interface Props {
  message: string
  actions?: ToastAction[]
  /** How long it stays, in ms. Toasts with actions stay longer by default. */
  duration?: number
  onDone: () => void
}

export default function Toast({ message, actions, duration, onDone }: Props) {
  const ms = duration ?? (actions?.length ? 7000 : 4000)
  useEffect(() => {
    const t = window.setTimeout(onDone, ms)
    return () => window.clearTimeout(t)
  }, [message, ms, onDone])

  return (
    <div className="toast" role="status">
      <span>{message}</span>
      {actions?.map((a) => (
        <button
          key={a.label}
          type="button"
          className="toast-action"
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
