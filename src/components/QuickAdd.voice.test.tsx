import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import QuickAdd from './QuickAdd'
import { expectNoAccessibilityViolations } from '../test/axe'

class FakeSpeech {
  static last: FakeSpeech
  lang = ''
  interimResults = false
  continuous = false
  onresult: ((e: unknown) => void) | null = null
  onerror: ((e: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  start = vi.fn()
  stop = vi.fn(() => this.onend?.())
  abort = vi.fn()
  constructor() {
    FakeSpeech.last = this
  }
  say(text: string) {
    act(() => this.onresult?.({ results: [[{ transcript: text }]] }))
  }
}

function setup(supported = true) {
  if (supported) vi.stubGlobal('webkitSpeechRecognition', FakeSpeech)
  const onAdd = vi.fn()
  render(<QuickAdd projects={[]} onAdd={onAdd} />)
  return { onAdd, user: userEvent.setup(), input: screen.getByLabelText('New task or idea') }
}
const mic = () => screen.getByRole('button', { name: 'Voice input' })

describe('voice input', () => {
  it('is left out where the browser cannot do speech recognition', () => {
    setup(false)
    expect(screen.queryByRole('button', { name: 'Voice input' })).not.toBeInTheDocument()
  })

  it('puts speech after what was typed, and waits for you to add it', async () => {
    const { user, input, onAdd } = setup()
    await user.type(input, 'Call')
    await user.click(mic())
    expect(mic()).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Listening')
    FakeSpeech.last.say('the print')
    FakeSpeech.last.say('the print shop')
    expect(input).toHaveValue('Call the print shop')
    expect(onAdd).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ title: 'Call the print shop' }))
    expect(FakeSpeech.last.abort).toHaveBeenCalled()
    expect(input).toHaveValue('')
  })

  it('stops when tapped again, and explains a blocked microphone', async () => {
    const { user } = setup()
    await user.click(mic())
    await user.click(mic())
    expect(mic()).toHaveAttribute('aria-pressed', 'false')
    await user.click(mic())
    act(() => FakeSpeech.last.onerror?.({ error: 'not-allowed' }))
    expect(screen.getByRole('status')).toHaveTextContent(/microphone is blocked/i)
  })

  it('has no detectable accessibility problems', async () => {
    setup()
    await expectNoAccessibilityViolations({ page: false })
  })
})
