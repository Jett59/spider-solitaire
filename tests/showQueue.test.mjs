import test from 'node:test'
import assert from 'node:assert/strict'
import { finishCurrent, retainedBattles, settledRunCount } from '../src/animation/showQueue.ts'

const first = { kind: 'battle', battle: { slot: 5 } }
const second = { kind: 'battle', battle: { slot: 2 } }
const celebration = { kind: 'painting' }
const slots = [0, 1, 3, 4, 6, 7, 5, 2]

test('a skip racing the timer settles only one stack and preserves the queued win', () => {
  const queue = [first, second, celebration]
  assert.equal(settledRunCount(slots, queue), 6)
  const next = finishCurrent(queue, first)
  assert.equal(settledRunCount(slots, next), 7)
  assert.deepEqual(finishCurrent(next, first), [second, celebration])
  const finale = finishCurrent(next, second)
  assert.deepEqual(finale, [celebration])
  assert.equal(settledRunCount(slots, finale), 8)
  assert.deepEqual(finishCurrent(finale, celebration), [])
})

test('undoing a win keeps earlier battles and drops the now invalid finale', () => {
  const remaining = slots.slice(0, 7)
  const queue = retainedBattles([first, second, celebration], remaining)
  assert.deepEqual(queue, [first])
  assert.equal(settledRunCount(remaining, queue), 6)
  assert.deepEqual(retainedBattles(queue, remaining), [first])
})
