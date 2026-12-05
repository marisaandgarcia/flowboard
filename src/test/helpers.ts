import type { CardData } from '../types'

/** A card as the UI sees it, for tests that render components directly. */
export function makeCard(over: Partial<CardData> = {}): CardData {
  return {
    id: crypto.randomUUID(),
    title: 'Write the report',
    status: 'next',
    projectId: null,
    energy: null,
    effort: null,
    dueDate: '',
    description: '',
    images: [],
    completedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...over,
  }
}
