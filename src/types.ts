export type Status = 'ideas' | 'next' | 'today' | 'someday' | 'done'
export type Effort = 'XS' | 'S' | 'M' | 'L' | 'XL'
export type Energy = 'high' | 'low'
export type LaneColor = 'blue' | 'purple' | 'pink' | 'red' | 'orange' | 'yellow' | 'green' | 'teal'

export interface Project {
  id: string
  name: string
  color: LaneColor
  sort: number
}

export interface CardData {
  id: string
  title: string
  status: Status
  projectId: string | null
  energy: Energy | null
  effort: Effort | null
  dueDate: string // yyyy-mm-dd or ''
  description: string
  images: string[] // storage paths
  completedAt: string | null
  createdAt: string
  updatedAt: string
  /** Manual order within a lane cell. Undefined when the database has no sort column yet. */
  sort?: number | null
}

export type CardPatch = Partial<Omit<CardData, 'id' | 'updatedAt' | 'createdAt'>>

/** Today never holds more than this many tasks. */
export const TODAY_MAX = 3
/** Tasks untouched in Up next for this many days rest in Someday. */
export const STALE_DAYS = 14

export const STATUSES: Status[] = ['ideas', 'next', 'today', 'someday', 'done']

export const STATUS_LABELS: Record<Status, string> = {
  ideas: 'Idea parking lot',
  next: 'Up next',
  today: 'Today',
  someday: 'Someday',
  done: 'Done',
}

export const LANE_COLORS: LaneColor[] = ['blue', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'teal']

export const EFFORTS: { id: Effort; label: string }[] = [
  { id: 'XS', label: 'XS · a few minutes' },
  { id: 'S', label: 'S · under an hour' },
  { id: 'M', label: 'M · a couple of hours' },
  { id: 'L', label: 'L · most of a day' },
  { id: 'XL', label: 'XL · several days' },
]

export const ENERGIES: { id: Energy; icon: string; label: string }[] = [
  { id: 'high', icon: '⚡', label: 'Needs focus' },
  { id: 'low', icon: '🌙', label: 'Low energy OK' },
]
