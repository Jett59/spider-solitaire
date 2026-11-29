import test from 'node:test'
import assert from 'node:assert/strict'
import { cardBody, spiderBody, cardContact, exchangeImpulse, stepContacts } from '../src/animation/contactPhysics.ts'

test('contact impulses conserve planar momentum and do not add kinetic energy', () => {
  const card = {...cardBody(30), vx: 300}, spider = spiderBody(25, 0, 10)
  const momentum = card.mass * card.vx + spider.mass * spider.vx
  const energy = card.mass * card.vx ** 2 / 2
  exchangeImpulse(card, spider, 1, 0)
  assert.ok(Math.abs(card.mass * card.vx + spider.mass * spider.vx - momentum) < 1e-9)
  assert.ok(card.mass * card.vx ** 2 / 2 + spider.mass * spider.vx ** 2 / 2 <= energy)
  assert.ok(spider.vx > 0)
  assert.equal(exchangeImpulse(card, spider, 1, 0), 0)
})
test('cards miss when separated in height or outside their rotated outline', () => {
  const card = {...cardBody(30), active:true, z:100}
  const spider = spiderBody(0,0,10)
  assert.equal(cardContact(card,spider),undefined)
  card.z=0; spider.x=50
  assert.equal(cardContact(card,spider),undefined)
  spider.x=20
  assert.ok(cardContact(card,spider))
})
test('real impacts cause a bounded stumble; the spider recovers and runs again', () => {
  const spider = spiderBody(0,0,10)
  const card = {...cardBody(30), active:true, x:-30, z:10, vx:600}
  let roll = 0
  for(let i=0;i<120;i++){stepContacts([card],[spider],1/120);roll=Math.max(roll,Math.abs(spider.roll))}
  assert.ok(spider.hits > 0)
  assert.ok(roll > .05, `visible stumble: ${roll}`)
  assert.ok(roll <= .5, `no inversion: ${roll}`)
  card.active=false; spider.goalX=80
  for(let i=0;i<480;i++)stepContacts([card],[spider],1/120)
  assert.ok(Math.abs(spider.roll)<.02)
  assert.ok(spider.x>60)
})
test('scrabbling legs move loose cards without needing a body collision', () => {
  const spider=spiderBody(0,0,10)
  spider.roll=1
  const card={...cardBody(8),active:true,x:21,z:0}
  const start=card.x
  assert.equal(cardContact(card,spider),undefined)
  for(let i=0;i<120;i++)stepContacts([card],[spider],1/120)
  assert.ok(Math.abs(card.x-start)>.1)
})
test('a distant neighbour receives no impact and the simulation stays finite', () => {
  const defender=spiderBody(0,0,10), neighbour=spiderBody(300,0,10)
  const cards=Array.from({length:13},(_,i)=>({...cardBody(30),active:true,x:-50-i*30,y:i%2*4,z:20,vx:300}))
  for(let i=0;i<1200;i++)stepContacts(cards,[defender,neighbour],1/120)
  assert.equal(neighbour.hits,0)
  for(const body of [...cards,defender,neighbour])for(const key of ['x','y','z','vx','vy','vz'])assert.ok(Number.isFinite(body[key]))
  assert.ok(cards.every(card=>card.z>=0))
})

test('web boundaries catch a knocked neighbour but can release the fleeing spider', () => {
  const spider=spiderBody(0,0,10)
  spider.bounds={x:20,y:25}; spider.vx=800; spider.goalX=100
  for(let i=0;i<240;i++){stepContacts([], [spider],1/120); assert.ok(Math.abs(spider.x)<=20)}
  spider.bounds=undefined
  for(let i=0;i<240;i++)stepContacts([], [spider],1/120)
  assert.ok(spider.x>60)
})
