import { describe, test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { card, finishLine, keys, resume } from './board.ts'

describe('Playing the tableau', () => {
  test('moving a run reveals the next hidden card and focuses the destination', async ({ app, browser, screen }) => {
    await resume({ app, browser })
    await keys(browser, '1')
    await expect(card(browser, 1)).toBeFocused()
    await keys(browser, 'ArrowUp', 'Enter', '2')

    await expect(card(browser, 1)).toHaveAttribute('aria-label', 'Queen of spades, column 1, top card')
    await expect(card(browser, 2)).toBeFocused()
    await expect(card(browser, 2, 2)).toHaveAttribute('data-card', 's2')
    await expect(screen.getByRole('status').first()).toContainText('Moved 2 cards to column 2')
  })

  test('arrows wrap, traverse a column and Escape restores the source', async ({ app, browser }) => {
    await resume({ app, browser }, finishLine())
    await keys(browser, '1')
    await expect(card(browser, 1)).toBeFocused()
    await keys(browser, 'ArrowLeft')
    await expect(card(browser, 10, 0)).toBeFocused()
    await keys(browser, 'ArrowRight')
    await expect(card(browser, 1)).toBeFocused()
    await keys(browser, 'ArrowRight')
    await expect(card(browser, 2)).toBeFocused()
    await keys(browser, 'ArrowUp')
    await expect(card(browser, 2, 2)).toBeFocused()
    await keys(browser, 'ArrowDown', 'Escape')

    await expect(card(browser, 1)).toBeFocused()
    await expect(card(browser, 1)).toHaveAttribute('aria-pressed', 'false')
    await expect(browser.locator('[role=status]').first()).toContainText('Move cancelled')
  })

  test('a broken run reports an error without creating history', async ({ app, browser, screen }) => {
    await resume({ app, browser })
    await card(browser, 3, 2).press('Enter')

    await expect(screen.getByRole('alert')).toContainText('These cards cannot move together')
    await expect(screen.getByRole('button', 'Undo last action')).toBeDisabled()
    await expect(browser.locator('[data-card][aria-pressed=true]')).toHaveCount(0)
  })

  test('an illegal target keeps the source until another legal destination is chosen', async ({ app, browser, screen }) => {
    await resume({ app, browser }, finishLine())
    await keys(browser, '1', '3')
    await expect(screen.getByRole('alert')).toContainText('Invalid move')
    await expect(card(browser, 1)).toHaveAttribute('aria-pressed', 'true')
    await screen.getByRole('button', 'Empty column 5, move here').tap()

    await expect(card(browser, 5)).toHaveAttribute('data-card', 's1')
    await expect(card(browser, 1, 0)).toBeVisible()
    await expect(screen.getByRole('alert')).toHaveText('')
  })

  test('a quick second tap at the same phone coordinates switches source', async ({ app, browser }) => {
    await browser.setViewport({ width: 375, height: 680 })
    await resume({ app, browser }, finishLine())
    await card(browser, 1).tap()
    const [x, y] = await browser.evaluate(() => {
      const r = document.querySelector('button[data-column="2"]')!.getBoundingClientRect()
      return [r.left + r.width / 2, r.top + r.height / 2]
    })
    // Keep slow software rendering from consuming the 450 ms retry window.
    await browser.clock.install({ time: 0 })
    await browser.clock.pauseAt(60_000)
    await browser.mouse.move(x, y)
    for (let i = 0; i < 2; i++) {
      await browser.clock.fastForward(150)
      await browser.mouse.down()
      await browser.mouse.up()
    }

    await expect(card(browser, 3)).toHaveAttribute('aria-pressed', 'true')
    await expect(card(browser, 1)).toHaveAttribute('aria-pressed', 'false')
    await expect(browser.locator('[role=status]').first()).toContainText('selected')
  })

  test('a slow repeat stays invalid after the retry window', async ({ app, browser, screen }) => {
    await resume({ app, browser }, finishLine())
    await keys(browser, '1', '3')
    await browser.locator('.game-feedback--error').waitFor()
    await keys(browser, '3')

    await expect(screen.getByRole('alert')).toContainText('Invalid move')
    await expect(card(browser, 1)).toHaveAttribute('aria-pressed', 'true')
  })

  test('a mixed-suit build accepts one card but cannot move as a group', async ({ app, browser, screen }) => {
    await resume({ app, browser }, finishLine(2))
    await keys(browser, '1', '4')
    await expect(card(browser, 4)).toHaveAttribute('data-card', 's1')
    await expect(card(browser, 4, 2)).toHaveAttribute('data-card', 'h2')
    await card(browser, 4, 2).press('Space')

    await expect(screen.getByRole('alert')).toContainText('descending run of the same suit')
    await expect(card(browser, 4)).toHaveAttribute('aria-pressed', 'false')
  })

  test('a repeated deeper destination becomes the selected run', async ({ app, browser }) => {
    await resume({ app, browser }, finishLine())
    await keys(browser, '1')
    await expect(card(browser, 1)).toBeFocused()
    await browser.clock.install({ time: 0 })
    await browser.clock.pauseAt(60_000)
    await card(browser, 2, 2).press('Enter')
    await browser.clock.fastForward(150)
    await keys(browser, 'Enter')

    await expect(card(browser, 2, 2)).toHaveAttribute('aria-pressed', 'true')
    await expect(card(browser, 2)).toHaveAttribute('aria-pressed', 'true')
    await expect(card(browser, 1)).toHaveAttribute('aria-pressed', 'false')
  })
})
