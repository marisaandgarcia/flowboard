import { useEffect, useRef } from 'react'
import type { FormEventHandler, ReactNode } from 'react'
import './Modal.css'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  onSubmit?: FormEventHandler<HTMLFormElement>
}

/** Backdrop + dialog shell. Escape or a click outside closes it. */
export default function Modal({ title, onClose, children, onSubmit }: Props) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const body = (
    <>
      <h2>{title}</h2>
      {children}
    </>
  )

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      {onSubmit ? (
        <form className="modal" role="dialog" aria-modal="true" aria-label={title} onSubmit={onSubmit}>
          {body}
        </form>
      ) : (
        <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
          {body}
        </div>
      )}
    </div>
  )
}
