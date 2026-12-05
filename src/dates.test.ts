import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { daysUntil, dueLabel, startOfWeek } from './dates'
import { scrollBehavior } from './motion'

describe('due dates', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 5, 12, 0, 0)) // Saturday 5 Dec 2026, local time
  })
  afterEach(() => vi.useRealTimers())

  it('counts days from today', () => {
    expect(daysUntil('2026-12-05')).toBe(0)
    expect(daysUntil('2026-12-06')).toBe(1)
    expect(daysUntil('2026-12-03')).toBe(-2)
    expect(daysUntil('')).toBeNull()
    expect(daysUntil('nonsense')).toBeNull()
  })

  it('words dates gently and never says "overdue"', () => {
    expect(dueLabel('2026-12-05')).toBe('Due today')
    expect(dueLabel('2026-12-06')).toBe('Due tomorrow')
    expect(dueLabel('2026-12-24')).toMatch(/^Due .*24/)
    expect(dueLabel('2026-12-03')).toMatch(/^Was due .*3/)
    for (const d of ['2026-11-01', '2026-12-03', '2026-12-05']) expect(dueLabel(d)).not.toMatch(/overdue/i)
  })

  it('starts the week on Monday at midnight', () => {
    const start = startOfWeek()
    expect(start.getDay()).toBe(1)
    expect([start.getFullYear(), start.getMonth(), start.getDate(), start.getHours()]).toEqual([2026, 10, 30, 0])
  })
})

describe('scrollBehavior (regression: smooth scrolling used to ignore "reduce motion")', () => {
  const mock = (reduce: boolean) =>
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q }))

  it('scrolls smoothly by default', () => {
    mock(false)
    expect(scrollBehavior()).toBe('smooth')
  })
  it('jumps instantly when the person asks for reduced motion', () => {
    mock(true)
    expect(scrollBehavior()).toBe('auto')
  })
})
