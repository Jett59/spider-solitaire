import type { ShowRequest } from './GameShow'

export function settledRunCount(slots: number[], queue: ShowRequest[]) {
  return slots.length - queue.filter(show => show.kind === 'battle').length
}

export function retainedBattles(queue: ShowRequest[], slots: number[]) {
  return queue.filter(show => show.battle && slots.includes(show.battle.slot))
}

// Skip and the animation timer can both finish the same show in one frame.
export function finishCurrent(queue: ShowRequest[], finished: ShowRequest) {
  return queue[0] === finished ? queue.slice(1) : queue
}
