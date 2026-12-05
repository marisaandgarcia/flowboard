import type { ReactNode } from 'react'

/** Decorative emoji or symbol: shown to everyone, skipped by screen readers (which would read its name aloud). */
export default function Emoji({ children }: { children: ReactNode }) {
  return <span aria-hidden="true">{children}</span>
}
