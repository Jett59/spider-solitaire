import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSavedGame, saveGame, SAVED_GAME_KEY } from '../src/savedGame.ts'
import { newGame, emptyGame, dealCards } from '../src/gameRules.ts'
import { rememberTurn, undoTurn } from '../src/gameHistory.ts'
const memory = () => {
  const values=new Map()
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}
}
test('reload retains the exact shuffled pool, tableau and undo history',()=>{
  const storage=memory(), initial={game:newGame(4,()=>.37),past:[]}
  const dealt=rememberTurn(initial,dealCards(initial.game))
  saveGame(dealt,storage)
  assert.deepEqual(loadSavedGame(storage),dealt)
  assert.deepEqual(undoTurn(loadSavedGame(storage)),initial)
})
test('ending a game clears the saved session',()=>{
  const storage=memory()
  saveGame({game:newGame(1),past:[]},storage)
  saveGame({game:emptyGame(),past:[]},storage)
  assert.equal(storage.getItem(SAVED_GAME_KEY),null)
  assert.equal(loadSavedGame(storage).game.started,false)
})
test('malformed, incompatible and invalid saves open the home page',()=>{
  const storage=memory()
  for(const raw of ['{broken','null',JSON.stringify({version:2,history:{game:newGame(1),past:[]}}),JSON.stringify({version:1,history:{game:{...newGame(1),stacks:[]},past:[]}})]){
    storage.setItem(SAVED_GAME_KEY,raw)
    assert.equal(loadSavedGame(storage).game.started,false)
  }
})
test('unavailable storage never prevents play',()=>{
  const storage={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')},removeItem(){throw Error('blocked')}}
  assert.equal(loadSavedGame(storage).game.started,false)
  assert.doesNotThrow(()=>saveGame({game:newGame(1),past:[]},storage))
})
test('quota fallback preserves the current board without undo history',()=>{
  const storage=memory(), write=storage.setItem
  storage.setItem=(key,value)=>{if(JSON.parse(value).history.past.length)throw Error('quota');write(key,value)}
  const initial={game:newGame(1),past:[]}, history=rememberTurn(initial,dealCards(initial.game))
  saveGame(history,storage)
  assert.deepEqual(loadSavedGame(storage),{game:history.game,past:[]})
})

test('completed runs keep their assigned spider homes through reload and undo',()=>{
  const storage=memory()
  const run=['s1','s2','s3','s4','s5','s6','s7','s8','s9','s10','sJ','sQ','sK']
  const game={started:true,stacks:[['s5'],...Array.from({length:9},()=>[])],remainingCards:Array(90).fill('s2'),completeRuns:[run],completeRunColumns:[6],completeRunHomes:[5]}
  const history={game:{...game,completeRunHomes:[7]},past:[game]}
  saveGame(history,storage)
  assert.deepEqual(loadSavedGame(storage).game.completeRunHomes,[7])
  assert.deepEqual(undoTurn(loadSavedGame(storage)).game.completeRunHomes,[5])
  for(const homes of [[8],[-1],[1,1]]){
    saveGame({game:{...game,completeRunHomes:homes},past:[]},storage)
    assert.equal(loadSavedGame(storage).game.started,false)
  }
})
