import { useCallback, useEffect, useRef, useState } from 'react'

// The browser's built-in speech recognition (Chrome, Edge, Safari). Not in TypeScript's DOM types.
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

function recognitionClass(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** Turns speech into text. `supported` is false where the browser can't, so the button can be left out. */
export function useDictation(onText: (spoken: string) => void) {
  const supported = recognitionClass() !== null
  const [listening, setListening] = useState(false)
  const [problem, setProblem] = useState('')
  const current = useRef<Recognition | null>(null)

  const stop = useCallback(() => current.current?.stop(), [])

  /** Drops the session at once, ignoring anything still on its way (used after the text is submitted). */
  const cancel = useCallback(() => {
    const r = current.current
    if (!r) return
    r.onresult = null
    r.abort()
    current.current = null
    setListening(false)
  }, [])

  const start = useCallback(() => {
    const Speech = recognitionClass()
    if (!Speech) return
    const r = new Speech()
    r.lang = navigator.language || 'en-US'
    r.interimResults = true
    r.continuous = false // one thought, then it stops by itself
    r.onresult = (e) => onText(Array.from(e.results, (res) => res[0].transcript).join('').trim())
    r.onerror = (e) => {
      if (e.error === 'aborted') return
      setProblem(
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? 'Microphone is blocked. Allow it for this site in your browser settings.'
          : e.error === 'no-speech'
            ? 'Didn’t hear anything. Tap the mic and try again.'
            : 'Voice input isn’t working right now. You can still type.',
      )
    }
    r.onend = () => {
      current.current = null
      setListening(false)
    }
    setProblem('')
    try {
      r.start()
      current.current = r
      setListening(true)
    } catch {
      setProblem('Voice input isn’t working right now. You can still type.')
    }
  }, [onText])

  useEffect(() => () => current.current?.abort(), [])

  return { supported, listening, problem, start, stop, cancel }
}
