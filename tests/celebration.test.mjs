import test from 'node:test'
import assert from 'node:assert/strict'
import { celebrations, loadCelebration, saveCelebration, winCelebration } from '../src/celebration.ts'
import { repeatsTarget, retryWindow } from '../src/cardChoice.ts'

test('celebrations default to random and each favourite survives a reload', () => {
  const values = new Map()
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
  assert.equal(loadCelebration(storage), 'random')
  for (const option of celebrations.slice(1)) {
    saveCelebration(option, storage)
    assert.equal(winCelebration(loadCelebration(storage)), option)
  }
  saveCelebration('random', storage)
  assert.ok(celebrations.slice(1).includes(winCelebration(loadCelebration(storage))))
  assert.equal(loadCelebration({ getItem: () => 'missing' }), 'random')
  assert.equal(loadCelebration({ getItem() { throw Error() } }), 'random')
})

test('only a quick repeat of the exact rejected card changes source', () => {
  const target = { column: 3, depth: 2 }
  const rejected = { ...target, time: 100 }
  assert.equal(repeatsTarget(null, target, 150), false)
  assert.equal(repeatsTarget(rejected, target, 250), true)
  assert.equal(repeatsTarget(rejected, { ...target, column: 4 }, 250), false)
  assert.equal(repeatsTarget(rejected, { ...target, depth: 1 }, 250), false)
  assert.equal(repeatsTarget(rejected, target, 101 + retryWindow), false)
})
