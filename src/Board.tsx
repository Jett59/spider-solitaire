import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useGameState } from './gameContext'
import { cardName, selectionProblem } from './gameRules'
import { playGameSound } from './gameAudio'
import { SilkTitle } from './spider/SilkTitle'
import { fitTable } from './stackLayout'
import CelebrationSettings from './CelebrationSettings'
import type { Celebration } from './celebration'
import { repeatsTarget, retryWindow, type CardChoice, type RejectedTarget } from './cardChoice'
import Stack from './Stack'
import CompletedRuns from './CompletedRuns'
import './GameTable.css'
import './animation/GameShow.css'
import { useGameShows } from './animation/useGameShows'
const GameShow = lazy(() => import('./animation/GameShow'))

export default function Board({ residentsReady, celebration, onCelebrationChange, onReplay }: {
  residentsReady: boolean
  celebration: Celebration
  onCelebrationChange: (value: Celebration) => void
  onReplay: (suits: number) => void
}) {
  const game = useGameState()
  const { stacks, completeRuns, deckSize, move, deal, canUndo, undo, end } = game
  const shows = useGameShows(game, celebration)
  const rejected = useRef<RejectedTarget | null>(null)
  const replay = shows.outcome === 'won' && !shows.active && !shows.pending
  const replayButton = useRef<HTMLButtonElement>(null)
  const skipButton = useRef<HTMLButtonElement>(null)
  const [selection, setSelection] = useState<CardChoice | null>(null)
  const [feedback, setFeedback] = useState({ text: 'Choose a face-up card to move.', error: false, id: 0 })
  const [visibleError, setVisibleError] = useState(0)
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Announce errors immediately, but keep the tapped card still for a retry.
  useEffect(() => {
    if (!feedback.error) return
    const timer = setTimeout(() => setVisibleError(feedback.id), rejected.current ? retryWindow : 0)
    return () => clearTimeout(timer)
  }, [feedback])
  const errorVisible = feedback.error && visibleError === feedback.id
  const [sound, setSound] = useState(true)
  const [fullScreen, setFullScreen] = useState(false)
  const [eventPreview, setEventPreview] = useState(false)
  const [dismissedEvent, setDismissedEvent] = useState<string | null>(null)
  const board = useRef<HTMLElement>(null)
  const dealButton = useRef<HTMLButtonElement>(null)
  const fullScreenButton = useRef<HTMLButtonElement>(null)
  const [exitPosition, setExitPosition] = useState<{ top: number; right: number; width: number; height: number }>()
  const previewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const eventKey = `${completeRuns.length}:${shows.outcome ?? ''}`
  const chromeVisible = settingsOpen || !fullScreen || (dismissedEvent !== eventKey && (shows.pending || !!shows.active || eventPreview))
  useEffect(() => {
    if (replay && !settingsOpen) replayButton.current?.focus()
  }, [replay, settingsOpen])
  useEffect(() => () => clearTimeout(previewTimer.current), [])
  function toggleFullScreen() {
    if (!fullScreen && fullScreenButton.current) {
      const rect = fullScreenButton.current.getBoundingClientRect()
      setExitPosition({ top: rect.top, right: window.innerWidth - rect.right, width: rect.width, height: rect.height })
    }
    setDismissedEvent(fullScreen ? null : eventKey)
    setFullScreen(value => !value)
    requestAnimationFrame(() => (fullScreen ? fullScreenButton.current : board.current?.querySelector<HTMLButtonElement>('.full-screen-exit'))?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    if (!replayButton.current) board.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    const focused = document.activeElement as HTMLElement | null
    if (!chromeVisible && focused && board.current?.contains(focused) && !focused.getClientRects().length) {
      board.current.querySelector<HTMLButtonElement>('.full-screen-exit')?.focus({ preventScroll: true })
    }
  }, [chromeVisible])
  useEffect(() => {
    const element = board.current!
    const area = element.querySelector<HTMLElement>('.game-board__scroll')!
    const fit = () => {
      const card = element.querySelector<HTMLElement>('.card-stack .playing-card, .card-stack__empty')
      if (!card) return
      // offsetHeight stays unscaled, so repeated resize observations cannot
      // progressively shrink the cards.
      const height = card.offsetHeight
      const rail = element.querySelector<HTMLElement>('.game-board__rail')!
      const homes = element.querySelector<HTMLElement>('.completed-runs')!
      const felt = element.querySelector<HTMLElement>('.game-board__felt')!
      const feltStyle = getComputedStyle(felt)
      const padding = parseFloat(feltStyle.paddingTop) + parseFloat(feltStyle.paddingBottom)
      const messages = Array.from(element.children).filter(child =>
        child.classList.contains('game-feedback') || child.classList.contains('game-outcome'))
      const messageHeight = messages.reduce((total, child) => {
        const style = getComputedStyle(child)
        return total + child.getBoundingClientRect().height + parseFloat(style.marginTop) + parseFloat(style.marginBottom)
      }, 0)
      const overhead = rail.offsetHeight + messageHeight + padding
      const available = element.parentElement!.clientHeight - overhead
      const nextCard = element.querySelector<HTMLElement>('.card-stack__card + .card-stack__card')
      const spacing = nextCard ? height + parseFloat(getComputedStyle(nextCard).marginTop) : undefined
      const layout = fitTable(available - 2, height, Math.max(1, ...stacks.map(cards => cards.length)), homes.offsetHeight, spacing)
      element.style.height = '100%'
      element.style.marginTop = '0'
      element.style.setProperty('--card-scale', String(layout.scale))
      homes.style.marginBottom = '0'
    }
    const observer = new ResizeObserver(fit)
    observer.observe(area)
    observer.observe(element.parentElement!)
    observer.observe(element.querySelector('.completed-runs')!)
    fit()
    return () => observer.disconnect()
  }, [stacks, errorVisible, shows.outcome, chromeVisible])
  function report(text: string, error = false) {
    setFeedback(previous => ({ text, error, id: previous.id + 1 }))
    if (error && sound) playGameSound('failure')
  }
  function focusColumn(column: number) {
    requestAnimationFrame(() => {
      const buttons = board.current?.querySelectorAll<HTMLButtonElement>(`button[data-column="${column}"]`)
      buttons?.[buttons.length - 1]?.focus()
    })
  }
  function cancel() {
    rejected.current = null
    if (selection) focusColumn(selection.column)
    setSelection(null)
    report('Move cancelled. Choose a face-up card.')
  }
  function choose(column: number, depth: number) {
    if (shows.outcome) return
    const time = performance.now()
    const retry = repeatsTarget(rejected.current, { column, depth }, time)
    rejected.current = null
    if (selection && selection.column !== column && !retry) {
      if (depth <= 1) shows.capture([column, selection.column])
      const problem = depth > 1 ? 'Choose the top card of the destination column.' : move(selection.column, selection.depth, column)
      if (problem) {
        rejected.current = { column, depth, time }
        report(problem, true)
        return
      }
      setSelection(null)
      report(`Moved ${selection.depth} ${selection.depth === 1 ? 'card' : 'cards'} to column ${column + 1}.`)
      focusColumn(column)
      return
    }
    if (selection?.column === column && selection.depth === depth) { cancel(); return }
    const problem = selectionProblem(stacks, column, depth)
    if (problem) { report(problem, true); return }
    setSelection({ column, depth })
    report(`${cardName(stacks[column][depth - 1])}${depth > 1 ? ` and ${depth - 1} ${depth === 2 ? 'card' : 'cards'}` : ''} selected. Choose another column’s top card or an empty column.`)
  }
  function dealRow() {
    if (shows.outcome) return
    rejected.current = null
    shows.capture()
    const problem = deal()
    if (problem) { report(problem, true); return }
    setSelection(null)
    report('Dealt one card to each column.')
  }
  function undoLastTurn() {
    rejected.current = null
    if (!canUndo) return
    shows.undo()
    undo()
    setSelection(null)
    report('Last action undone. Cards and completed stacks restored.')
    requestAnimationFrame(() => {
      const undoButton = board.current?.querySelector<HTMLButtonElement>('[aria-label="Undo last action"]')
      const destination = undoButton?.getClientRects().length ? undoButton : board.current?.querySelector<HTMLButtonElement>('.full-screen-exit')
      destination?.focus({ preventScroll: true })
    })
  }
  function keyDown(event: KeyboardEvent<HTMLElement>) {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      if (!event.repeat) undoLastTurn()
      return
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
    const target = event.target as HTMLElement
    if (event.key === 'Escape' && shows.active) { event.preventDefault(); finishShow(); return }
    if (event.key === 'Escape' && fullScreen && !selection) { event.preventDefault(); toggleFullScreen(); return }
    if (event.key === 'Escape' && selection) { event.preventDefault(); cancel(); return }
    if (event.key.toLowerCase() === 'd') { event.preventDefault(); dealButton.current?.click(); return }
    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault()
      const column = (Number(event.key) + 9) % 10
      focusColumn(column)
      choose(column, stacks[column].length ? 1 : 0)
      return
    }
    if (!target.matches('button[data-column]')) return
    const column = Number(target.dataset.column)
    const depth = Number(target.dataset.depth)
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault(); focusColumn((column + (event.key === 'ArrowRight' ? 1 : 9)) % 10)
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      board.current?.querySelector<HTMLButtonElement>(`button[data-column="${column}"][data-depth="${depth + (event.key === 'ArrowUp' ? 1 : -1)}"]`)?.focus()
    }
  }
  function finishShow() {
    if (fullScreen) {
      setEventPreview(true)
      clearTimeout(previewTimer.current)
      previewTimer.current = setTimeout(() => setEventPreview(false), 2500)
    }
    shows.finish()
    if (document.activeElement === skipButton.current) board.current?.focus({ preventScroll: true })
  }
  return <section className={`game-board${chromeVisible ? '' : ' game-board--full-screen'}`} ref={board} tabIndex={-1} onKeyDown={keyDown} aria-label={!chromeVisible ? 'Spider Solitaire' : undefined} aria-labelledby={chromeVisible ? 'tableau-heading' : undefined} aria-describedby="game-instructions">
    <div className="game-board__rail">
      <SilkTitle compact id="tableau-heading" />
      <span className="game-board__rule" aria-hidden="true" />
      <div className="game-controls" role="group" aria-label="Game controls">
        <button className="game-controls__deal" ref={dealButton} onClick={dealRow} aria-label="Deal cards" aria-describedby="deal-description"
          title={`Deal cards (D) · ${deckSize / 10} deals left`}
          aria-keyshortcuts="D" aria-disabled={deckSize === 0 || !!shows.outcome}>
          Deal
        </button>
        <button onClick={undoLastTurn} aria-disabled={!canUndo} aria-label="Undo last action" aria-describedby="undo-description"
          title="Undo last action (Ctrl/Cmd+Z)" aria-keyshortcuts="Control+Z Meta+Z">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12" transform="translate(0 -2)" /></svg>
        </button>
        <button ref={skipButton} onClick={shows.active ? finishShow : cancel} disabled={!selection && !shows.active} aria-label={shows.active ? 'Skip animation' : 'Cancel move'} aria-describedby="cancel-description"
          title={shows.active ? 'Skip animation (Esc)' : 'Cancel move (Esc)'} aria-keyshortcuts="Escape">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19" /></svg>
        </button>
        <button className="game-controls__sound" onClick={() => setSound(!sound)} aria-label="Sound effects" aria-describedby="sound-description"
          title={`Sound ${sound ? 'on' : 'off'}`} aria-pressed={sound}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4 6 8H2v8h4l5 4Z" />{sound ? <path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" /> : <path d="m16 9 6 6m0-6-6 6" />}</svg>
        </button>
        <CelebrationSettings value={celebration} onChange={onCelebrationChange} onOpenChange={setSettingsOpen} />
        <button onClick={end} aria-label="Back to web" title="Back to web">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 9-8 9 8M5 10v11h14V10M9 21v-7h6v7" /></svg>
        </button>
        <button ref={fullScreenButton} onClick={toggleFullScreen} aria-label={fullScreen ? 'Exit full screen' : 'Full screen'}
          aria-pressed={fullScreen} title={fullScreen ? 'Exit full screen (Esc)' : 'Full screen play'}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={fullScreen ? 'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5' : 'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5'} /></svg>
        </button>
      </div>
    </div>
    <div className="sr-only">
      <span id="deal-description">Deal one card to each column. {deckSize / 10} deals remaining. Fill empty columns before dealing. Shortcut: D.</span>
      <span id="undo-description">Undo the most recent move or deal, including revealed cards and completed stacks. Shortcut: Control+Z or Command+Z. {canUndo ? 'Undo is available.' : 'Nothing to undo.'}</span>
      <span id="cancel-description">{shows.active ? 'Skip the current animation. Shortcut: Escape.' : 'Cancel the selected move. Shortcut: Escape.'}</span>
      <span id="sound-description">Turn failure sounds and spider hisses on or off. Sound is {sound ? 'on' : 'off'}.</span>
    </div>
    <p id="game-instructions" className="sr-only">Choose a card, then another column’s top card. After an invalid move, quickly choose the same card again to select it instead. Move groups in descending order of the same suit. Tab or arrows to navigate; Enter or Space to choose. 1–9 and 0 choose column tops; D deals. Complete a King-to-Ace run to chase away a spider.</p>
    <div className={errorVisible ? 'game-feedback game-feedback--error' : 'sr-only'}>
      <div role="alert" aria-atomic="true">{feedback.error && <span key={feedback.id}>⚠ {feedback.text}</span>}</div>
      <div role="status" aria-atomic="true">{!feedback.error && <span key={feedback.id}>{feedback.text}</span>}</div>
    </div>
    <p className="sr-only" role="status" aria-atomic="true">
      {shows.outcome === 'lost' ? 'The spiders won! No solution remains. Undo the last action or use Back to web to start a new game.' : completeRuns.length === 8 ? 'You won! All eight stacks complete. Every spider has fled.' : completeRuns.length > 0 ? `${completeRuns.length} of 8 stacks complete.` : ''}
    </p>
    {!chromeVisible && <button style={exitPosition} className="full-screen-exit" onClick={toggleFullScreen} aria-label="Exit full screen" title="Exit full screen (Esc)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5" /></svg>
    </button>}
    <div className="game-board__scroll" inert={replay}><ol className="game-board__felt" aria-label="Tableau columns">
      {stacks.map((stack, column) => <Stack key={column} stack={stack} column={column} moving={!!selection}
        selectedDepth={selection?.column === column ? selection.depth : 0} onChoose={choose} />)}
    </ol></div>
    <CompletedRuns arriving={shows.active?.kind === 'battle' ? shows.active.battle : undefined} residentsReady={residentsReady} cardsGone={shows.cardsGone} runs={shows.homeRuns} stacks={stacks}
      escaped={shows.outcome === 'lost' && shows.active?.kind !== 'battle'}
      hiddenResidents={shows.active?.kind === 'battle' ? [shows.active.battle!.slot] : shows.outcome === 'lost' ? shows.remaining : []} />
    {replay && <button className="new-game" ref={replayButton}
      onClick={() => onReplay(new Set(completeRuns.map(run => run[0][0])).size)}>New game</button>}
    {shows.active && <Suspense fallback={null}>
      <GameShow key={shows.active.id} request={shows.active} sound={sound} onDone={finishShow} onUndo={undoLastTurn} canUndo={canUndo} />
    </Suspense>}
  </section>
}
