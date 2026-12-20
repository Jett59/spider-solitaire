import { describe, test } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { Card } from '../../src/gameRules.ts'
import { SAVED_GAME_KEY } from '../../src/savedGame.ts'
import { card, finishLine, keys, layout, resume } from './board.ts'

describe('Completed stacks and endgames', () => {
  test('play and Undo remain available while a stack is in flight', async ({ app, browser, screen }) => {
    await browser.emulateMedia({ reducedMotion: 'no-preference' })
    await resume({ app, browser }, finishLine())
    await keys(browser, '1', '2')
    const battle = browser.locator('[data-show="battle"]')
    await battle.waitFor()
    await keys(browser, '3', '5')
    await expect(card(browser, 5)).toHaveAttribute('data-card', 's1')
    await keys(browser, 'Meta+z')

    await expect(battle).toBeVisible()
    await expect(card(browser, 3)).toHaveAttribute('data-card', 's1')
    await expect(screen.getByRole('status').nth(1)).toContainText('7 of 8 stacks complete')
    await expect(screen.getByRole('button', 'Undo last action')).toBeFocused()
  })

  test('Undo rolls back a queued win without removing the earlier battle', async ({ app, browser, screen }) => {
    await browser.emulateMedia({ reducedMotion: 'no-preference' })
    await resume({ app, browser }, finishLine())
    await keys(browser, '1', '2', '3', '4')
    await expect(screen.getByRole('status').nth(1)).toContainText('You won!')
    await keys(browser, 'Control+z')
    await browser.locator('[data-show="battle"]').waitFor()
    await keys(browser, 'Escape')

    await expect(browser.locator('[data-show]')).toHaveCount(0)
    await expect(browser.locator('.completion-slot--filled')).toHaveCount(7)
    await expect(screen.getByRole('button', 'New game')).toHaveCount(0)
    await expect(card(browser, 3)).toHaveAttribute('data-card', 's1')
  })

  for (const choice of ['Fireworks', 'Butterflies', 'Painting']) {
    test(`${choice} follows both battles and can be skipped to replay`, async ({ app, browser, screen }) => {
      await browser.emulateMedia({ reducedMotion: 'no-preference' })
      await resume({ app, browser }, finishLine())
      await screen.getByRole('button', 'Celebration settings').tap()
      await screen.getByRole('radio', choice).tap()
      await screen.getByRole('button', 'Done').tap()
      await keys(browser, '1', '2')
      const battle = browser.locator('[data-show="battle"]')
      await battle.waitFor()
      await keys(browser, '3', '4')
      const replay = screen.getByRole('button', 'New game')
      const homes = browser.locator('.completion-slot--filled')
      await expect(homes).toHaveCount(6)
      await keys(browser, 'Escape')
      await expect(homes).toHaveCount(7)
      await expect(battle).toBeVisible()
      await keys(browser, 'Escape')
      await expect(browser.locator(`[data-show="${choice.toLowerCase()}"] canvas`)).toBeVisible()
      await expect(homes).toHaveCount(8)
      await expect(replay).toHaveCount(0)
      await screen.getByRole('button', 'Skip animation').tap()

      await expect(replay).toBeFocused()
      await expect(browser.locator('[data-show]')).toHaveCount(0)
      await expect(screen.getByRole('status').nth(1)).toContainText('You won! All eight stacks complete')
    })
  }

  test('reduced motion settles automatically and replay keeps the suit count with fresh history', async ({ app, browser, screen }) => {
    await browser.setViewport({ width: 375, height: 680 })
    await resume({ app, browser }, finishLine(4))
    await keys(browser, '1', '2', '3', '4')
    const replay = screen.getByRole('button', 'New game')
    await expect(replay).toBeFocused()
    const centered = await browser.evaluate(() => {
      const r = document.querySelector('.new-game')!.getBoundingClientRect()
      return Math.abs(r.left + r.right - innerWidth) < 2 && Math.abs(r.top + r.bottom - innerHeight) < 2 &&
        r.width > 150 && r.height > 44 && r.left >= 0
    })
    expect(centered).toBe(true)
    await keys(browser, 'Enter')

    await expect(browser.locator('.game-board')).toBeFocused()
    await expect(screen.getByRole('button', 'Undo last action')).toBeDisabled()
    await expect(browser.locator('#deal-description')).toContainText('5 deals remaining')
    await expect(replay).toHaveCount(0)
    const suits = await browser.evaluate(key => {
      const { stacks, remainingCards } = JSON.parse(localStorage.getItem(key)!).history.game
      return new Set([...stacks.flat(), ...remainingCards].filter(c => c !== '?').map(c => c[0])).size
    }, SAVED_GAME_KEY)
    expect(suits).toBe(4)
  })

  test('a saved win resumes at replay and Undo restores a playable board', async ({ app, browser, screen }) => {
    await resume({ app, browser }, finishLine())
    await keys(browser, '1', '2', '3', '4')
    await screen.getByRole('button', 'New game').waitFor()
    await browser.reload()
    await expect(screen.getByRole('button', 'New game')).toBeFocused()
    await keys(browser, 'Control+z')

    await expect(screen.getByRole('status').nth(1)).toContainText('7 of 8 stacks complete')
    await expect(card(browser, 3)).toBeVisible()
    await expect(screen.getByRole('button', 'New game')).toHaveCount(0)
  })

  test('a blocked final deal announces a persistent loss and allows Undo', async ({ app, browser, screen }) => {
    await browser.emulateMedia({ reducedMotion: 'no-preference' })
    // After the last deal only kings and aces are exposed, with no empty column.
    const tops: Card[] = [...Array(8).fill('sK'), 's1', 's1']
    const blocked = layout(tops.map((top, i) => [top, ...Array(i < 4 ? 10 : 9).fill('?')]))
    const before = blocked.stacks.map(stack => [blocked.remainingCards.shift()!, ...stack.slice(2)])
    await resume({ app, browser }, { ...blocked, stacks: before, remainingCards: [...tops, ...blocked.remainingCards] })
    await keys(browser, 'd')
    await browser.locator('[data-show="spiders"]').waitFor()
    await keys(browser, 'Escape')
    await expect(browser.locator('[data-show]')).toHaveCount(0)
    await expect(screen.getByRole('status').nth(1)).toContainText('The spiders won! No solution remains')
    await screen.getByRole('button', 'Undo last action').tap()

    await expect(browser.locator('#deal-description')).toContainText('1 deals remaining')
    await expect(screen.getByRole('status').nth(1)).toHaveText('')
    await expect(screen.getByRole('status').first()).toContainText('Last action undone')
  })

  test('a single deal can complete two stacks and Undo restores both', async ({ app, browser, screen }) => {
    const game = finishLine()
    const [other, extra] = game.completeRuns.splice(4)
    // Two aces land on the two exposed runs. Eight other columns receive the rest of the deal.
    game.stacks = [game.stacks[1], game.stacks[3], ...other.slice(0, 8).map(c => [c])]
    game.remainingCards = ['s1', 's1', ...other.slice(8), ...extra]
    game.stacks[2].push(...Array(10).fill('?'))
    await resume({ app, browser }, game)
    await keys(browser, 'd')
    await expect(browser.locator('.completion-slot--filled')).toHaveCount(6)
    await expect(screen.getByRole('status').nth(1)).toContainText('6 of 8 stacks complete')
    await expect(card(browser, 1, 0)).toBeVisible()
    await expect(card(browser, 2, 0)).toBeVisible()
    await keys(browser, 'Control+z')

    await expect(browser.locator('.completion-slot--filled')).toHaveCount(4)
    await expect(card(browser, 1)).toHaveAttribute('data-card', 's2')
    await expect(card(browser, 2)).toHaveAttribute('data-card', 's2')
    await expect(browser.locator('#deal-description')).toContainText('1 deals remaining')
  })

  test('Random plays a finale and switching to reduced motion settles it', async ({ app, browser, screen }) => {
    await browser.emulateMedia({ reducedMotion: 'no-preference' })
    await resume({ app, browser }, finishLine())
    await keys(browser, '1', '2', '3', '4')
    await browser.locator('[data-show="battle"]').waitFor()
    await keys(browser, 'Escape', 'Escape')
    await browser.locator('[data-show="fireworks"], [data-show="painting"], [data-show="butterflies"]').waitFor()
    await browser.emulateMedia({ reducedMotion: 'reduce' })

    await expect(screen.getByRole('button', 'New game')).toBeFocused()
    await expect(browser.locator('[data-show]')).toHaveCount(0)
  })
})
