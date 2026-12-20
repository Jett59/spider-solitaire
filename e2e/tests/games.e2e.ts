import { describe, test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { SAVED_GAME_KEY } from '../../src/savedGame.ts'
import { card, finishLine, keys, resume } from './board.ts'

describe('Starting and saving games', () => {
  for (const suits of [1, 2, 4]) {
    test(`starts a fresh ${suits}-suit game from the web`, async ({ app, browser, screen }) => {
      await app.open()
      await screen.getByRole('button', `Start with ${suits} ${suits === 1 ? 'suit' : 'suits'}`).press('Enter')
      await expect(screen.getByRole('list', 'Tableau columns')).toBeVisible()

      await expect(browser.locator('.card-stack')).toHaveCount(10)
      await expect(browser.locator('button[data-card]')).toHaveCount(10)
      await expect(screen.getByRole('img', 'Face-down card')).toHaveCount(44)
      await expect(browser.locator('#deal-description')).toContainText('5 deals remaining')
      await expect(screen.getByRole('button', 'Undo last action')).toBeDisabled()
      const deck = await browser.evaluate(key => {
        const { stacks, remainingCards } = JSON.parse(localStorage.getItem(key)!).history.game
        return [...stacks.flat(), ...remainingCards].filter(c => c !== '?').sort()
      }, SAVED_GAME_KEY)
      expect(deck).toHaveLength(104)
      expect(new Set(deck.map(c => c[0])).size).toBe(suits)
    })
  }

  test('a damaged save opens the new game menu', async ({ app, browser, screen }) => {
    await browser.addInitScript(key => {
      if (location.protocol === 'http:') localStorage.setItem(key, '{invalid')
    }, SAVED_GAME_KEY)
    await app.open()

    await expect(screen.getByRole('navigation', 'New game')).toBeVisible()
    await expect(browser.locator('.game-board')).toHaveCount(0)
  })

  test('Back to web clears the board across reloads', async ({ app, browser, screen }) => {
    await resume({ app, browser }, finishLine())
    await screen.getByRole('button', 'Back to web').tap()
    await screen.getByRole('navigation', 'New game').waitFor()
    await browser.reload()

    await expect(screen.getByRole('button', 'Start with 2 suits')).toBeVisible()
    expect(await browser.evaluate(key => localStorage.getItem(key), SAVED_GAME_KEY)).toBeNull()
  })

  test('a deal survives reload and Undo restores stock and focus', async ({ app, browser, screen }) => {
    await resume({ app, browser })
    await keys(browser, 'd')
    await expect(screen.getByRole('status').first()).toContainText('Dealt one card to each column')
    await browser.reload()
    await expect(browser.locator('#deal-description')).toContainText('4 deals remaining')
    await expect(browser.locator('button[data-card]')).toHaveCount(22)
    await keys(browser, 'Control+z')

    await expect(browser.locator('#deal-description')).toContainText('5 deals remaining')
    await expect(browser.locator('button[data-card]')).toHaveCount(12)
    await expect(card(browser, 1)).toHaveAttribute('data-card', 's1')
    await expect(screen.getByRole('button', 'Undo last action')).toBeFocused()
    await expect(screen.getByRole('status').first()).toContainText('Last action undone')
  })

  test('cannot deal into an empty column even with stock left', async ({ app, browser, screen }) => {
    const game = finishLine()
    game.remainingCards = game.completeRuns.pop()!
    game.stacks[0].push('?', '?', '?')
    await resume({ app, browser }, game)
    await screen.getByRole('button', 'Deal cards').tap()

    await expect(screen.getByRole('alert')).toContainText('Fill every empty column')
    await expect(browser.locator('#deal-description')).toContainText('1 deals remaining')
    await expect(screen.getByRole('button', 'Undo last action')).toBeDisabled()
  })

  test('exhausted stock announces the error without ending a solvable game', async ({ app, browser, screen }) => {
    await resume({ app, browser }, finishLine())
    await keys(browser, 'd')

    await expect(screen.getByRole('alert')).toContainText('There are no more cards to deal')
    await expect(screen.getByRole('button', 'Deal cards')).toBeDisabled()
    await expect(screen.getByRole('status').nth(1)).toContainText('6 of 8 stacks complete')
  })
})
