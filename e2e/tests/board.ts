import type { Browser, WebFixtures } from '@e2e-dev/web'
import type { Card, Game } from '../../src/gameRules.ts'
import { SAVED_GAME_KEY } from '../../src/savedGame.ts'

const run: Card[] = ['s1','s2','s3','s4','s5','s6','s7','s8','s9','s10','sJ','sQ','sK']

export function finishLine(suits = 1): Game {
  const completeRuns = Array.from({ length: 8 }, (_, i) =>
    run.map(card => ('shdc'[i % suits] + card.slice(1)) as Card))
  const stacks = completeRuns.splice(6).flatMap(cards => [cards.slice(0, 1), cards.slice(1)])
  while (stacks.length < 10) stacks.push([])
  return { started: true, stacks, completeRuns, remainingCards: [] }
}

// Draw the specified tableau from a real deck. The rest is the reveal/deal pool.
export function layout(stacks: Card[][]): Game {
  const remainingCards = Array.from({ length: 8 }, () => run).flat()
  for (const card of stacks.flat()) {
    if (card === '?') continue
    const index = remainingCards.indexOf(card)
    if (index < 0) throw new Error('No remaining ' + card)
    remainingCards.splice(index, 1)
  }
  if (stacks.length !== 10 || (104 - stacks.flat().length) % 10) throw new Error('Invalid tableau')
  return { started: true, stacks, remainingCards, completeRuns: [] }
}

export function opening() {
  const tops: Card[][] = [['s1','s2'], ['s3'], ['s8','s4'], ['s6'], ['s7'], ['s5'], ['s9'], ['sJ'], ['sK'], ['s10']]
  return layout(tops.map((cards, i) => [...cards, ...Array((i < 4 ? 6 : 5) - cards.length).fill('?')]))
}

export async function resume({ app, browser }: WebFixtures, game = opening(), past: Game[] = []) {
  const save = JSON.stringify({ version: 1, history: { game, past } })
  await browser.addInitScript(({ key, save }) => {
    if (location.protocol === 'http:' && !sessionStorage.getItem('seeded')) {
      localStorage.setItem(key, save)
      sessionStorage.setItem('seeded', 'yes')
    }
  }, { key: SAVED_GAME_KEY, save })
  await app.open()
  await browser.locator('.game-board').waitFor()
}

export const card = (browser: Browser, column: number, depth = 1) =>
  browser.locator(`button[data-column="${column - 1}"][data-depth="${depth}"]`)

export async function keys(browser: Browser, ...keys: string[]) {
  for (const key of keys) await browser.keyboard.press(key)
}
