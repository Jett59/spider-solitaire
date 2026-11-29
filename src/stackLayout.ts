/** Spider homes keep their space; the complete tableau scales into the remainder. */
export function fitTable(availableHeight: number, cardHeight: number, cardCount: number, homesHeight: number, spacing = cardHeight / 1.42 * .34) {
  const height = Math.max(0, availableHeight)
  const stackHeight = cardHeight + Math.max(0, cardCount - 1) * spacing
  const cardSpace = Math.max(0, height - homesHeight)
  return { scale: Math.min(1, cardSpace / Math.max(1, stackHeight)), hiddenHomes: 0, height }
}
