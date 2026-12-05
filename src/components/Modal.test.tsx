import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import Modal from './Modal'

describe('Modal (regression: native dialog with focus handling and a labelled name)', () => {
  it('is a dialog named by its heading, and is open', () => {
    render(
      <Modal title="Lanes" onClose={() => {}}>
        <button>Inside</button>
      </Modal>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Lanes' })
    expect(dialog.tagName).toBe('DIALOG')
    expect(dialog).toHaveAttribute('open')
    expect(dialog.getAttribute('aria-labelledby')).toBe(screen.getByRole('heading', { name: 'Lanes' }).id)
  })

  it('Escape asks the caller to close (and the browser\'s own close is prevented)', () => {
    const onClose = vi.fn()
    render(<Modal title="T" onClose={onClose}>x</Modal>)
    const cancel = new Event('cancel', { cancelable: true })
    fireEvent(screen.getByRole('dialog'), cancel)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(cancel.defaultPrevented).toBe(true)
  })

  it('closes on a click on the backdrop but not on a click inside', () => {
    const onClose = vi.fn()
    render(
      <Modal title="T" onClose={onClose}>
        <button>Inside</button>
      </Modal>,
    )
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Inside' }))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.mouseDown(screen.getByRole('dialog'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('returns focus to the control that opened it', async () => {
    const user = userEvent.setup()
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>Open it</button>
          {open && (
            <Modal title="T" onClose={() => setOpen(false)}>
              <button onClick={() => setOpen(false)}>Close it</button>
            </Modal>
          )}
        </>
      )
    }
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open it' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close it' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open it' })).toHaveFocus()
  })

  it('submits a form variant', async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    render(
      <Modal title="T" onClose={() => {}} onSubmit={onSubmit}>
        <button type="submit">Go</button>
      </Modal>,
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Go' }))
    expect(onSubmit).toHaveBeenCalled()
  })
})
