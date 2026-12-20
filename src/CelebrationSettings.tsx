import { useRef } from 'react'
import { celebrations, type Celebration } from './celebration'

export default function CelebrationSettings({ value, onChange, onOpenChange }: {
  onOpenChange: (open: boolean) => void
  value: Celebration
  onChange: (value: Celebration) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  return <>
    <button aria-label="Celebration settings" title="Celebration settings" aria-haspopup="dialog"
      onClick={() => {
        onOpenChange(true)
        dialog.current?.showModal()
        dialog.current?.querySelector<HTMLInputElement>('input:checked')?.focus()
      }}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 3c0 6-1 8-6 9 5 1 6 3 6 9 1-6 2-8 6-9-4-1-5-3-6-9Z" />
        <path d="M18 3v6m-3-3h6M16 14v6m-3-3h6" />
      </svg>
    </button>
    <dialog ref={dialog} className="celebration-settings" aria-labelledby="celebration-title"
      onClose={() => onOpenChange(false)} onKeyDown={event => event.stopPropagation()}>
      <form method="dialog">
        <fieldset>
          <legend id="celebration-title">Win celebration</legend>
          {celebrations.map(option => <label key={option}>
            <input type="radio" name="celebration" checked={value === option} value={option}
              onChange={() => onChange(option)} />
            {option[0].toUpperCase() + option.slice(1)}
          </label>)}
        </fieldset>
        <button>Done</button>
      </form>
    </dialog>
  </>
}
