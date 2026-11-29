/** Seeded per encounter: different battles vary, but scrubbing one stays reproducible. */
export function battleVariation(seed: number) {
  let state = seed >>> 0
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  return {
    fleeAt: 5.15 + random() * .55,
    escapeSide: random() < .5 ? -1 : 1,
    throws: Array.from({length: 13}, () => ({
      delay: random() * .09,
      flight: .48 + random() * .17,
      aimX: (random() - .5) * 1.6,
      aimY: (random() - .5) * 1.1,
      spin: (random() - .5) * 7,
    })),
    residents: Array.from({length: 8}, () => ({
      reaction: .07 + random() * .16,
      agility: .8 + random() * .4,
      mass: 3.5 + random(),
      hop: random() < .4,
      recovery: .8 + random() * .4,
    })),
  }
}
