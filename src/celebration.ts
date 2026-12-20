import { chooseFinale, type Finale } from './animation/timeline.ts'

export const celebrations = ['random', 'fireworks', 'butterflies', 'painting'] as const
export type Celebration = typeof celebrations[number]
const key = 'spider-solitaire.celebration'

export function loadCelebration(storage?: Pick<Storage, 'getItem'>): Celebration {
  try {
    const value = (storage ?? window.localStorage).getItem(key)
    return celebrations.find(option => option === value) ?? 'random'
  } catch { return 'random' }
}

export function saveCelebration(value: Celebration, storage?: Pick<Storage, 'setItem'>) {
  try { (storage ?? window.localStorage).setItem(key, value) }
  catch { /* Keep the in-memory preference when storage is unavailable. */ }
}

export function winCelebration(value: Celebration): Finale {
  return value === 'random' ? chooseFinale() : value
}
