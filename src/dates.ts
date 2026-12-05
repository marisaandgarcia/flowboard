function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Days from today until a yyyy-mm-dd date (negative = in the past). */
export function daysUntil(dueDate: string): number | null {
  const [y, m, d] = dueDate.split('-').map(Number)
  if (!y || !m || !d) return null
  const due = new Date(y, m - 1, d)
  const today = new Date(isoDay(new Date()) + 'T00:00:00')
  return Math.round((due.getTime() - today.getTime()) / 86_400_000)
}

/** Gentle due-date wording. Past dates are shown plainly, never as "overdue". */
export function dueLabel(dueDate: string): string | null {
  const days = daysUntil(dueDate)
  if (days === null) return null
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  const [y, m, d] = dueDate.split('-').map(Number)
  const when = new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return days < 0 ? `Was due ${when}` : `Due ${when}`
}

/** Midnight at the start of this week (Monday). */
export function startOfWeek(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
