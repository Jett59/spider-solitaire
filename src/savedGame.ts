import { emptyGame, isRun, rank, stockSize, type Card, type Game } from './gameRules.ts'
import type { GameHistory } from './gameHistory.ts'

export const SAVED_GAME_KEY = 'spider-solitaire.game.v1'
type GameStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const freshHistory = (): GameHistory => ({ game: emptyGame(), past: [] })
const card = (value: unknown): value is Card => typeof value === 'string' && /^(\?|[shdc](?:[1-9]|10|J|Q|K))$/.test(value)
const cards = (value: unknown): value is Card[] => Array.isArray(value) && value.length <= 104 && value.every(card)
function validGame(value: unknown): value is Game {
  if (!value || typeof value !== 'object') return false
  const game = value as Game
  if (game.started !== true || !Array.isArray(game.stacks) || game.stacks.length !== 10 || !game.stacks.every(cards)) return false
  if (!cards(game.remainingCards) || game.remainingCards.includes('?')) return false
  if (!Array.isArray(game.completeRuns) || game.completeRuns.length > 8 || !game.completeRuns.every(run => cards(run) && run.length === 13 && rank(run[0]) === 1 && isRun(run))) return false
  if (game.stacks.some(stack => stack[0] === '?')) return false
  if (game.completeRunHomes !== undefined && (!Array.isArray(game.completeRunHomes) || game.completeRunHomes.length > game.completeRuns.length || new Set(game.completeRunHomes).size !== game.completeRunHomes.length || !game.completeRunHomes.every(home => Number.isInteger(home) && home >= 0 && home < 8))) return false
  const visible = game.stacks.flat().filter(card => card !== '?').length
  if (visible + game.remainingCards.length + game.completeRuns.length * 13 !== 104 || stockSize(game) < 0 || stockSize(game) % 10 !== 0) return false
  return game.completeRunColumns === undefined || (Array.isArray(game.completeRunColumns) && game.completeRunColumns.length === game.completeRuns.length && game.completeRunColumns.every(column => Number.isInteger(column) && column >= -1 && column < 10))
}

export function loadSavedGame(storage?: GameStorage): GameHistory {
  try {
    const raw = (storage ?? window.localStorage).getItem(SAVED_GAME_KEY)
    if (!raw) return freshHistory()
    const saved = JSON.parse(raw)
    if (saved.version !== 1 || !validGame(saved.history?.game)) return freshHistory()
    const past = saved.history.past
    // A damaged undo chain should not prevent resuming an intact current game.
    return { game: saved.history.game, past: Array.isArray(past) && past.every(validGame) ? past : [] }
  } catch { return freshHistory() }
}

export function saveGame(history: GameHistory, storage?: GameStorage): void {
  try {
    const target = storage ?? window.localStorage
    if (!history.game.started) { target.removeItem(SAVED_GAME_KEY); return }
    const encode = (history: GameHistory) => JSON.stringify({ version: 1, history })
    try { target.setItem(SAVED_GAME_KEY, encode(history)) }
    catch {
      // If an exceptionally long undo history exhausts storage, retain the board.
      target.setItem(SAVED_GAME_KEY, encode({ game: history.game, past: [] }))
    }
  } catch { /* Storage restrictions must not interrupt the game. */ }
}
