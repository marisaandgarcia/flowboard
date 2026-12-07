import type { CardData, LaneColor, Project, Status } from './types'

/** Example content for a guest's first visit, with dates relative to today so it never looks stale. */
export function sampleBoard(): { projects: Project[]; cards: CardData[] } {
  const lane = (name: string, color: LaneColor, sort: number): Project => ({ id: crypto.randomUUID(), name, color, sort })
  const studio = lane('Studio', 'pink', 0)
  const side = lane('Side project', 'blue', 1)
  const life = lane('Life', 'green', 2)

  const now = Date.now()
  const day = (offset: number) => {
    const d = new Date(now + offset * 86_400_000)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  let n = 0
  const card = (title: string, status: Status, project: Project, more: Partial<CardData> = {}): CardData => {
    const at = new Date(now + n++).toISOString()
    return {
      id: crypto.randomUUID(),
      title,
      status,
      projectId: project.id,
      energy: null,
      effort: null,
      dueDate: '',
      description: '',
      images: [],
      completedAt: status === 'done' ? at : null,
      createdAt: at,
      updatedAt: at,
      ...more,
    }
  }

  return {
    projects: [studio, side, life],
    cards: [
      card('Sketch three logo directions', 'today', studio, { energy: 'high', effort: 'M', description: 'Rough is fine. Pick a favourite tomorrow.' }),
      card('Water the plants', 'today', life, { energy: 'low', effort: 'XS' }),
      card('Send the client moodboard', 'next', studio, { effort: 'S', dueDate: day(1) }),
      card('Update portfolio case study', 'next', studio, { energy: 'high', effort: 'L' }),
      card('Fix the signup form spacing', 'next', side, { energy: 'low', effort: 'S' }),
      card('Book a dentist appointment', 'next', life, { energy: 'low', effort: 'XS', dueDate: day(5) }),
      card('Zine about night-time moths', 'ideas', side),
      card('Colour palette from market photos', 'ideas', studio),
      card('Host a swap-your-sketchbook night', 'ideas', life),
      card('Learn risograph printing', 'someday', studio),
      card('Name the new project', 'done', side),
    ],
  }
}
