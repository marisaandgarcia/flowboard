import { fireEvent, render, screen, act } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Toast from './Toast'
import type { ToastState } from './Toast'

const toast = (over: Partial<ToastState> = {}): ToastState => ({ id: 1, message: 'Moved to Today', ...over })

describe('Toast (regression: announced reliably, and with time to reach Undo)', () => {
  it('keeps a polite live region on the page even when there is no toast', () => {
    render(<Toast toast={null} onDone={() => {}} />)
    const region = screen.getByRole('status')
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(region).toBeEmptyDOMElement()
  })

  it('announces a message by writing it into that same region, and hides the visual copy from screen readers', () => {
    const { rerender } = render(<Toast toast={null} onDone={() => {}} />)
    const region = screen.getByRole('status')
    rerender(<Toast toast={toast()} onDone={() => {}} />)
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toHaveTextContent('Moved to Today')
    const visible = screen.getAllByText('Moved to Today').find((el) => el.getAttribute('aria-hidden') === 'true')
    expect(visible).toBeTruthy()
  })

  it('announces a repeated message again (a new node each time)', () => {
    const { rerender } = render(<Toast toast={toast({ id: 1 })} onDone={() => {}} />)
    const first = screen.getByRole('status').firstElementChild
    rerender(<Toast toast={toast({ id: 2 })} onDone={() => {}} />)
    expect(screen.getByRole('status').firstElementChild).not.toBe(first)
  })

  it('disappears after 4 seconds, or 7 seconds when it offers an action', () => {
    vi.useFakeTimers()
    const plain = vi.fn()
    const { unmount } = render(<Toast toast={toast()} onDone={plain} />)
    act(() => void vi.advanceTimersByTime(3999))
    expect(plain).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(plain).toHaveBeenCalledTimes(1)
    unmount()

    const withAction = vi.fn()
    render(<Toast toast={toast({ actions: [{ label: 'Undo', onClick: () => {} }] })} onDone={withAction} />)
    act(() => void vi.advanceTimersByTime(6999))
    expect(withAction).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(withAction).toHaveBeenCalledTimes(1)
  })

  it('pauses while hovered and resumes with time left when the pointer leaves', () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    render(<Toast toast={toast({ actions: [{ label: 'Undo', onClick: () => {} }] })} onDone={onDone} />)
    const box = screen.getByRole('button', { name: 'Undo' }).parentElement!
    act(() => void vi.advanceTimersByTime(6000))
    fireEvent.mouseEnter(box)
    act(() => void vi.advanceTimersByTime(60_000))
    expect(onDone).not.toHaveBeenCalled()
    fireEvent.mouseLeave(box)
    act(() => void vi.advanceTimersByTime(1999))
    expect(onDone).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('pauses while a button inside has keyboard focus', () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    render(<Toast toast={toast({ actions: [{ label: 'Undo', onClick: () => {} }] })} onDone={onDone} />)
    const undo = screen.getByRole('button', { name: 'Undo' })
    fireEvent.focus(undo)
    act(() => void vi.advanceTimersByTime(60_000))
    expect(onDone).not.toHaveBeenCalled()
    fireEvent.blur(undo)
    act(() => void vi.advanceTimersByTime(7000))
    expect(onDone).toHaveBeenCalled()
  })

  it('runs an action and dismisses; Undo advertises its keyboard shortcut', () => {
    const run = vi.fn()
    const onDone = vi.fn()
    render(<Toast toast={toast({ actions: [{ label: 'Undo', onClick: run }] })} onDone={onDone} />)
    const undo = screen.getByRole('button', { name: 'Undo' })
    expect(undo).toHaveAttribute('aria-keyshortcuts', 'Control+Z Meta+Z')
    fireEvent.click(undo)
    expect(run).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
