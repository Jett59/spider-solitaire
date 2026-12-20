export interface CardChoice { column: number; depth: number }
export interface RejectedTarget extends CardChoice { time: number }

export const retryWindow = 450

export function repeatsTarget(last: RejectedTarget | null, target: CardChoice, time: number) {
  return last !== null && last.column === target.column && last.depth === target.depth && time - last.time <= retryWindow
}
