import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { resetFake } from './fakeSupabase'

// Every test talks to the in-memory fake, never to the real Supabase project.
vi.mock('../supabase', async () => (await import('./fakeSupabase')).supabaseModule)

beforeEach(() => {
  resetFake()
  localStorage.clear()
  // Belt and braces: any real network call fails the test loudly.
  vi.stubGlobal('fetch', () => {
    throw new Error('Network calls are blocked in tests. Use the fake in src/test/fakeSupabase.ts.')
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// ---- jsdom gaps -------------------------------------------------------------------------------
if (!globalThis.crypto?.randomUUID) {
  Object.defineProperty(globalThis, 'crypto', { value: { randomUUID }, configurable: true })
}

// jsdom has <dialog> but not showModal()/close().
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}

Element.prototype.scrollIntoView = vi.fn()

// jsdom has no canvas; axe probes for one, which only fills the logs with "Not implemented" noise.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']

if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
}
