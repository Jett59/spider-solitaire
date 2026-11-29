import test from 'node:test'
import assert from 'node:assert/strict'
import { battleVariation } from '../src/animation/battleVariation.ts'
test('encounters vary while the same seed reproduces reactions and throws', () => {
  assert.deepEqual(battleVariation(17), battleVariation(17))
  assert.notDeepEqual(battleVariation(17), battleVariation(18))
  for(let seed=0;seed<100;seed++){
    const v=battleVariation(seed)
    assert.equal(v.throws.length,13)
    assert.equal(v.residents.length,8)
    assert.ok(v.throws.every(t=>t.flight>.4&&t.flight<.7))
    assert.ok(v.residents.every(r=>r.reaction>0&&r.mass>0))
  }
})
