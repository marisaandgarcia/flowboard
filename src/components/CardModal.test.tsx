import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CardModal from './CardModal'
import { makeCard } from '../test/helpers'

function setup(over: Partial<React.ComponentProps<typeof CardModal>> = {}) {
  const props = { card: makeCard({ title: 'Original' }), projects: [], onSave: vi.fn(), onDelete: vi.fn(), onClose: vi.fn(), todayFull: false, ...over }
  render(<CardModal {...props} />)
  return { props, user: userEvent.setup() }
}
const pressEscape = () => fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))

describe('CardModal: unsaved edits (regression: Escape used to throw edits away silently)', () => {
  it('closes straight away when nothing changed', () => {
    const { props } = setup()
    pressEscape()
    expect(props.onClose).toHaveBeenCalled()
    expect(screen.queryByText('Discard your changes?')).not.toBeInTheDocument()
  })

  it('asks first when there are edits, then lets you keep editing', async () => {
    const { props, user } = setup()
    await user.type(screen.getByLabelText('Title'), ' edited')
    pressEscape()
    expect(screen.getByText('Discard your changes?')).toBeInTheDocument()
    expect(props.onClose).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(screen.queryByText('Discard your changes?')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveValue('Original edited')
  })

  it('discards only when you say so', async () => {
    const { props, user } = setup()
    await user.type(screen.getByLabelText('Notes'), 'half a thought')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Discard your changes?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(props.onClose).toHaveBeenCalled()
    expect(props.onSave).not.toHaveBeenCalled()
  })

  it('a click outside the dialog also asks before discarding', async () => {
    const { props, user } = setup()
    await user.type(screen.getByLabelText('Title'), '!')
    fireEvent.mouseDown(screen.getByRole('dialog'))
    expect(screen.getByText('Discard your changes?')).toBeInTheDocument()
    expect(props.onClose).not.toHaveBeenCalled()
  })

  it('saves the edits', async () => {
    const { props, user } = setup()
    await user.type(screen.getByLabelText('Title'), ' v2')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(props.onSave).toHaveBeenCalledWith(expect.objectContaining({ title: 'Original v2' }))
  })
})

describe('CardModal: a full Today (regression: Today used to be offered, then refused)', () => {
  it('disables "Today" for a card that is not already there, with the reason', () => {
    setup({ todayFull: true })
    const today = screen.getByRole('button', { name: 'Today' })
    expect(today).toBeDisabled()
    expect(today).toHaveAttribute('title', expect.stringMatching(/today is full/i))
  })

  it('keeps "Today" available for a card that is already in Today', () => {
    setup({ todayFull: true, card: makeCard({ status: 'today' }) })
    expect(screen.getByRole('button', { name: 'Today' })).toBeEnabled()
  })

  it('leaves "Today" available when there is room', () => {
    setup({ todayFull: false })
    expect(screen.getByRole('button', { name: 'Today' })).toBeEnabled()
  })
})
