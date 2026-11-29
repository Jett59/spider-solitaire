import test from 'node:test'
import assert from 'node:assert/strict'
import { fitTable } from '../src/stackLayout.ts'

test('homes remain fully visible before and after card scaling', () => {
  for (const available of [200,480,600,900,1600]) for(const count of [1,6,15,32,60,104]) {
    const homes = Math.min(150, available * .4)
    const layout = fitTable(available,150,count,homes)
    const stackHeight=150+(count-1)*(150/1.42*.34)
    assert.equal(layout.hiddenHomes,0)
    assert.equal(layout.height,available)
    assert.ok(layout.scale>=0 && layout.scale<=1)
    assert.ok(stackHeight*layout.scale+homes<=available+.001)
  }
})
test('short stacks retain their full card size while the board fills the screen', () => {
  assert.deepEqual(fitTable(900,150,6,230),{scale:1,hiddenHomes:0,height:900})
})
test('phone spacing is measured rather than assuming desktop card overlap', () => {
  const result=fitTable(300,52,32,140,14)
  assert.ok(Math.abs((52+31*14)*result.scale-160)<.001)
})
test('no available card area cannot push homes below the screen', () => {
  assert.equal(fitTable(120,150,25,150).scale,0)
  assert.equal(fitTable(-10,150,25,150).height,0)
})
