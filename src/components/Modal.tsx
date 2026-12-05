import { useEffect, useId, useRef } from 'react'
import type { FormEventHandler, ReactNode } from 'react'
import './Modal.css'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  onSubmit?: FormEventHandler<HTMLFormElement>
}

/**
 * A modal dialog built on the native <dialog> element, so the browser traps focus inside it, makes the
 * rest of the page inert, and treats it as a labelled dialog. On top of that:
 * Escape and a click on the backdrop call onClose (so callers can ask before discarding),
 * and focus goes back to whatever opened it.
 */
export default function Modal({ title, onClose, children, onSubmit }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const opener = document.activeElement as HTMLElement | null
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
      if (opener?.isConnected) opener.focus()
    }
  }, [])

  const body = (
    <>
      <h2 id={titleId}>{title}</h2>
      {children}
    </>
  )

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a click on the dimmed backdrop (the <dialog> itself) closes it; Escape and the Cancel/Close buttons are the keyboard routes
    <dialog
      ref={dialogRef}
      className="modal-shell"
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Escape: let the caller decide whether to really close.
        e.preventDefault()
        closeRef.current()
      }}
      // A click on the dimmed backdrop lands on the <dialog> itself (the panel inside has the padding).
      onMouseDown={(e) => e.target === e.currentTarget && closeRef.current()}
    >
      {onSubmit ? (
        <form className="modal" onSubmit={onSubmit}>
          {body}
        </form>
      ) : (
        <div className="modal">{body}</div>
      )}
    </dialog>
  )
}
