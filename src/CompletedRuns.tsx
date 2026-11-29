import { lazy, Suspense, useState, useRef, useEffect, useLayoutEffect, type CSSProperties } from 'react'
import { cardName, type Card } from './gameRules'
import { spiderHomes, threatenedHomes, nervousLooks } from './spider/spiderHomes'
import { columnLocations, homeLocations } from './spider/homeLayout'
import type { SpiderTemperament } from './spider/spiderAgent'
import CardView from './Card'

const SpiderHomeScene = lazy(() => import('./spider/SpiderHomeScene'))

export default function CompletedRuns({ runs, stacks, arriving, hiddenResidents = [], escaped = false, cardsGone = false, residentsReady = true }: { runs: (Card[] | undefined)[], arriving?: { slot: number; cards: Card[] }; stacks: Card[][], hiddenResidents?: number[], escaped?: boolean, cardsGone?: boolean; residentsReady?: boolean }) {
  const [moods, setMoods] = useState<SpiderTemperament[]>(() => spiderHomes.map(home => home.mood === 'calm' ? 'Calm' : home.mood === 'grumpy' ? 'Grumpy' : 'Curious'))
  const staggerResidents = useRef(!residentsReady)
  const [residentCount, setResidentCount] = useState(residentsReady ? spiderHomes.length : 0)
  useEffect(() => {
    if (!residentsReady || !staggerResidents.current) return
    // Spread WebGL setup across separate frames, after the page transition.
    const timers = spiderHomes.map((_, index) => window.setTimeout(() => {
      setResidentCount(index + 1)
    }, index * 90))
    return () => timers.forEach(window.clearTimeout)
  }, [residentsReady])
  const [looks, setLooks] = useState<ReturnType<typeof nervousLooks>>([])
  const [threats, setThreats] = useState<{ index: number; panic: boolean }[]>([])
  useLayoutEffect(() => {
    const update = () => {
      const homes = homeLocations()
      const occupied = spiderHomes.map((_, index) => index).filter(index => !runs[index] && !hiddenResidents.includes(index))
      const columns = columnLocations()
      const next = threatenedHomes(stacks, columns, homes, occupied)
      const nextLooks = nervousLooks(stacks, columns, homes, occupied)
      setLooks(previous => JSON.stringify(previous) === JSON.stringify(nextLooks) ? previous : nextLooks)
      setThreats(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next)
    }
    update()
    const observer = new ResizeObserver(update)
    document.querySelectorAll('.card-stack, [data-home-index]').forEach(element => observer.observe(element))
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => { observer.disconnect(); window.removeEventListener('scroll', update, true); window.removeEventListener('resize', update) }
  }, [stacks, runs, hiddenResidents])
  return <section className="completed-runs" aria-label="Eight completed stack slots">
    <div className="completed-runs__heading"><h2>Spider homes</h2><span>{runs.filter(Boolean).length} / 8 complete</span></div>
    <div className="completed-runs__slots">
      {spiderHomes.map((spider, index) => {
        const threat = threats.find(threat => threat.index === index)
        const nervous = !!threat
        const filled = !!runs[index]
        const arrivingRun = arriving?.slot === index ? arriving.cards : undefined
        const displayedRun = runs[index] ?? arrivingRun
        const state = filled ? 'fled' : escaped ? 'celebrating' : nervous ? threat.panic ? 'panicking' : 'nervous' : moods[index].toLowerCase()
        return <div key={spider.name} data-home-index={index}
          className={`completion-slot completion-slot--${spider.mood} ${filled ? 'completion-slot--filled' : nervous ? `completion-slot--nervous${threat.panic ? ' completion-slot--panic' : ''}` : 'completion-slot--settled'}`}
          style={{ '--spider-colour': spider.colour } as CSSProperties}
          role="group" aria-label={`${spider.name}’s web, slot ${index + 1}. ${filled ? `Completed ${cardName(runs[index]![12])} to Ace; ${spider.name} has fled.` : escaped ? `${spider.name} has left the web to celebrate.` : nervous ? `${spider.name} is ${state}: a nearby stack is close to completion.` : `${moods[index]} spider, resting, exploring and tending the silk.`}`}>
          {!filled && !escaped && residentsReady && index < residentCount && <div className="completion-slot__habitat">
            <Suspense fallback={<span className="home-scene-fallback">Spinning silk…</span>}>
              <SpiderHomeScene attention={looks.find(look => look.index === index)} mood={moods[index]} onMoodChange={() => setMoods(current => current.map((mood, slot) => slot === index ? mood === 'Calm' ? 'Curious' : mood === 'Curious' ? 'Grumpy' : 'Calm' : mood))} index={index} alarm={nervous ? threat.panic ? 2 : 1 : 0} filled={filled} hidden={filled || hiddenResidents.includes(index)} />
            </Suspense>
          </div>}
          {displayedRun && !cardsGone && <div className={`completion-slot__run${!filled ? ' completion-slot__run--arriving' : ''}`}><CardView card={displayedRun[12]} /></div>}
          <div className="completion-slot__caption" aria-hidden="true">{filled ? <span className="completion-slot__fled">{spider.name} has fled</span> : <span>{spider.name}</span>}</div>
        </div>
      })}
    </div>
  </section>
}
