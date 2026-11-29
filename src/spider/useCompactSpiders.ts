import { useSyncExternalStore } from 'react'

const query = '(max-width: 700px), (max-width: 950px) and (max-height: 500px)'
function subscribe(onChange: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** Match the game table's small-screen layout, including live resizing. */
export function useCompactSpiders() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}
