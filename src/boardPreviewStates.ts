import type { Card, Game } from './gameRules'

/** Fixed 104-card layouts for repeatable responsive reviews, not random deals. */
export function boardPreviewState(name: string): Game {
  const ranks = ['1','2','3','4','5','6','7','8','9','10','J','Q','K']
  const deck = Array.from({length:8},()=>ranks.map(rank=>`s${rank}` as Card)).flat()
  const completeRuns = Array.from({length:name==='completed'?3:0},()=>deck.splice(0,13))
  const counts = name==='crowded' ? [32,12,10,8,7,7,6,5,4,3]
    : name==='extreme' ? [60,5,5,4,4,4,3,3,3,3]
    : name==='completed' ? [8,7,6,5,4,4,3,2,0,0]
    : [6,6,6,6,5,5,5,5,5,5]
  const stacks=counts.map((count,column)=>{
    const cards=deck.splice(0,count)
    if(name==='opening'){
      const hidden=cards.slice(1)
      deck.push(...hidden)
      return [cards[0],...hidden.map(()=> '?' as Card)]
    }
    // Mixed visible ranks keep these review fixtures from auto-completing.
    return cards.sort((a,b)=>((Number(a.slice(1))||11)+column)%7-((Number(b.slice(1))||11)+column)%7)
  })
  return {started:true,stacks,remainingCards:deck,completeRuns}
}
