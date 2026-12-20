import { describe, test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { card, finishLine, keys, resume } from './board.ts'

describe('Game controls and accessibility', () => {
  test('settings open on Random and save keyboard changes across a reload', async ({ app, browser, screen }) => {
    await resume({ app, browser }, finishLine())
    const settings = screen.getByRole('button', 'Celebration settings')
    await settings.press('Enter')
    await expect(screen.getByRole('dialog', 'Win celebration')).toBeVisible()
    await expect(screen.getByRole('radio')).toHaveCount(4)
    await expect(screen.getByRole('radio', 'Random')).toBeChecked()
    await keys(browser, 'ArrowDown', 'ArrowDown', 'Escape')
    await expect(settings).toBeFocused()
    await browser.reload()
    await settings.tap()

    const choice = screen.getByRole('radio', 'Butterflies')
    await expect(choice).toBeChecked()
    await expect(choice).toBeFocused()
  })

  test('dialog keys do not deal cards or select columns behind it', async ({ app, browser, screen }) => {
    await resume({ app, browser })
    const settings = screen.getByRole('button', 'Celebration settings')
    await settings.tap()
    await keys(browser, '1', 'd', 'Tab')
    await expect(screen.getByRole('button', 'Done')).toBeFocused()
    await keys(browser, 'Enter')

    await expect(settings).toBeFocused()
    await expect(browser.locator('[data-card][aria-pressed=true]')).toHaveCount(0)
    await expect(browser.locator('#deal-description')).toContainText('5 deals remaining')
  })

  test('muting still gives accessible error feedback', async ({ app, browser, screen }) => {
    await resume({ app, browser }, finishLine())
    const sound = screen.getByRole('button', 'Sound effects')
    await sound.press('Space')
    await keys(browser, '1', '3')

    await expect(sound).toHaveAttribute('aria-pressed', 'false')
    await expect(screen.getByRole('alert')).toContainText('Invalid move')
    await expect(screen.getByRole('alert')).toHaveAttribute('aria-atomic', 'true')
  })

  test('Escape cancels a move before exiting full screen and restores focus', async ({ app, browser, screen }) => {
    await resume({ app, browser }, finishLine())
    const enter = screen.getByRole('button', 'Full screen')
    await enter.press('Enter')
    await expect(screen.getByRole('button', 'Exit full screen')).toBeFocused()
    await expect(screen.getByRole('group', 'Game controls')).toBeHidden()
    await keys(browser, '1', 'Escape')
    await expect(card(browser, 1)).toBeFocused()
    await keys(browser, 'Escape')

    await expect(enter).toBeFocused()
    await expect(enter).toHaveAttribute('aria-pressed', 'false')
    expect(await browser.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe('none')
  })

  for (const [width, height] of [[1440, 900], [375, 680], [844, 390]]) {
    test(`toolbar and exposed cards are reachable at ${width} × ${height}`, async ({ app, browser }) => {
      await browser.setViewport({ width, height })
      await resume({ app, browser })
      const issues = await browser.evaluate(() => {
        const buttons = document.querySelectorAll<HTMLElement>('.game-controls > button, button[data-depth="1"]')
        return [...buttons].filter(button => {
          const r = button.getBoundingClientRect()
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          return r.top < 0 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight ||
            r.width < 24 || r.height < 24 || !button.contains(hit)
        }).map(button => button.getAttribute('aria-label'))
      })

      expect(issues).toEqual([])
      await expect(browser.locator('button[data-depth="1"]')).toHaveCount(10)
    })
  }
})
