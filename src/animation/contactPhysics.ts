/** Small 2.5D contact simulation: screen-plane motion with height above the web. */
export interface Body {
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  mass: number; radius: number
}
export interface PhysicalCard extends Body {
  width: number; angle: number; spin: number; active: boolean; hits: number
}
export interface PhysicalSpider extends Body {
  feet?: Body[]
  agility?: number; recovery?: number
  bounds?: { x: number; y: number }
  homeX: number; homeY: number; goalX: number; goalY: number
  roll: number; rollSpeed: number; hits: number; impact: number; scrabble: number
}
export function spiderBody(x: number, y: number, radius: number): PhysicalSpider {
  return { x, y, z: 0, vx: 0, vy: 0, vz: 0, mass: 4, radius,
    homeX: x, homeY: y, goalX: x, goalY: y, roll: 0, rollSpeed: 0, hits: 0, impact: 0, scrabble: 0 }
}
export function cardBody(width: number): PhysicalCard {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, mass: .65, radius: width * .86,
    width, angle: 0, spin: 0, active: false, hits: 0 }
}
export const GRAVITY = 980
const limit = (v: number, max: number) => Math.max(-max, Math.min(max, v))

/** Equal and opposite normal impulses; separating contacts receive no extra energy. */
export function exchangeImpulse(a: Body, b: Body, nx: number, ny: number, restitution = .25) {
  const speed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
  if (speed >= 0) return 0
  const impulse = -(1 + restitution) * speed / (1 / a.mass + 1 / b.mass)
  a.vx -= impulse * nx / a.mass; a.vy -= impulse * ny / a.mass
  b.vx += impulse * nx / b.mass; b.vy += impulse * ny / b.mass
  return impulse
}

/** Circle against a rotated card rectangle, with a height gate for airborne misses. */
export function cardContact(card: PhysicalCard, spider: PhysicalSpider) {
  if (!card.active || Math.abs(card.z - (spider.z + spider.radius * .6)) > spider.radius + 3) return undefined
  const c = Math.cos(card.angle), s = Math.sin(card.angle)
  const dx = spider.x - card.x, dy = spider.y - card.y
  const x = dx * c + dy * s, y = -dx * s + dy * c
  const hw = card.width / 2, hh = card.width * .7
  let nx = x - limit(x, hw), ny = y - limit(y, hh)
  let distance = Math.hypot(nx, ny)
  if (distance >= spider.radius) return undefined
  if (distance < .0001) {
    if (hw - Math.abs(x) < hh - Math.abs(y)) { nx = x < 0 ? -1 : 1; ny = 0; distance = -(hw - Math.abs(x)) }
    else { nx = 0; ny = y < 0 ? -1 : 1; distance = -(hh - Math.abs(y)) }
  } else { nx /= distance; ny /= distance }
  return { nx: nx * c - ny * s, ny: nx * s + ny * c, depth: spider.radius - distance }
}

export function stepContacts(cards: PhysicalCard[], spiders: PhysicalSpider[], dt: number) {
  for (const spider of spiders) {
    // Grip returns gradually after a knockdown; legs scrabble while righting the body.
    const grip = Math.max(.12, Math.cos(spider.roll) ** 2 * (1 - Math.min(1, Math.abs(spider.roll) / 1.6)))
    const ax = (spider.goalX - spider.x) * 16 - spider.vx * 5
    const ay = (spider.goalY - spider.y) * 16 - spider.vy * 5
    const acceleration = spider.radius * 18 * grip * (spider.agility ?? 1)
    spider.vx += limit(ax, acceleration) * dt; spider.vy += limit(ay, acceleration) * dt
    spider.x += spider.vx * dt; spider.y += spider.vy * dt
    spider.vz -= GRAVITY * dt; spider.z = Math.max(0, spider.z + spider.vz * dt)
    if (spider.z === 0) spider.vz = 0
    spider.rollSpeed += (-38 * (spider.recovery ?? 1) * spider.roll - 11 * spider.rollSpeed) * dt
    spider.roll += spider.rollSpeed * dt
    if (Math.abs(spider.roll) > .5) {
      spider.roll = limit(spider.roll, .5)
      if (Math.sign(spider.rollSpeed) === Math.sign(spider.roll)) spider.rollSpeed = 0
    }
    spider.impact *= Math.exp(-7 * dt)
    spider.scrabble += dt * (Math.hypot(spider.vx, spider.vy) / Math.max(1, spider.radius) + Math.abs(spider.roll) * 9)
  }
  for (const card of cards) {
    if (!card.active) continue
    card.vz -= GRAVITY * dt
    card.x += card.vx * dt; card.y += card.vy * dt; card.z += card.vz * dt
    card.angle += card.spin * dt
    if (card.z < 0) {
      card.z = 0
      card.vz = Math.abs(card.vz) > 25 ? -card.vz * .22 : 0
    }
    const drag = Math.exp(-(card.z < 1 ? 5 : .25) * dt)
    card.vx *= drag; card.vy *= drag; card.spin *= drag
    for (const spider of spiders) {
      const contact = cardContact(card, spider)
      if (!contact) continue
      const { nx, ny, depth } = contact
      const totalMass = card.mass + spider.mass
      card.x -= nx * depth * spider.mass / totalMass; card.y -= ny * depth * spider.mass / totalMass
      spider.x += nx * depth * card.mass / totalMass; spider.y += ny * depth * card.mass / totalMass
      const impulse = exchangeImpulse(card, spider, nx, ny)
      if (impulse > 12) {
        card.hits++; spider.hits++
        spider.impact = Math.min(1, impulse / 120)
        // Impact height and side determine the torque; do not prescribe a fall direction.
        const lever = Math.max(.25, Math.min(1.3, (card.z + 5) / spider.radius))
        spider.rollSpeed += limit(impulse / (spider.mass * spider.radius) * lever, 2.5) * (nx >= 0 ? 1 : -1)
        card.spin += limit(((spider.x - card.x) * ny - (spider.y - card.y) * nx) * impulse / (card.mass * card.width ** 2), 8)
        card.vz = Math.max(card.vz, impulse / card.mass * .1)
      }
    }
  }
  // Loose cards collide along their rotated edges, rather than passing through a pile.
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    const a = cards[i], b = cards[j]
    if (!a.active || !b.active || Math.abs(a.z - b.z) > 2) continue
    let depth = Infinity, nx = 0, ny = 0
    for (const angle of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
      const x = Math.cos(angle), y = Math.sin(angle)
      const extent = (card: PhysicalCard) => card.width * (.5 * Math.abs(Math.cos(angle - card.angle)) + .7 * Math.abs(Math.sin(angle - card.angle)))
      const separation = (b.x - a.x) * x + (b.y - a.y) * y
      const overlap = extent(a) + extent(b) - Math.abs(separation)
      if (overlap <= 0) { depth = 0; break }
      if (overlap < depth) { depth = overlap; nx = x * (separation < 0 ? -1 : 1); ny = y * (separation < 0 ? -1 : 1) }
    }
    if (depth > 0) {
      const mass = a.mass + b.mass
      a.x -= nx * depth * b.mass / mass; a.y -= ny * depth * b.mass / mass
      b.x += nx * depth * a.mass / mass; b.y += ny * depth * a.mass / mass
      exchangeImpulse(a, b, nx, ny, .15)
    }
  }
  // The silk catches residents at the edge; only the fleeing defender releases it.
  for (const spider of spiders) {
    if (!spider.bounds) continue
    for (const axis of ['x', 'y'] as const) {
      const home = axis === 'x' ? spider.homeX : spider.homeY
      const velocity = axis === 'x' ? 'vx' : 'vy'
      const offset = spider[axis] - home
      const edge = spider.bounds[axis]
      if (Math.abs(offset) > edge) {
        spider[axis] = home + Math.sign(offset) * edge
        if (Math.sign(spider[velocity]) === Math.sign(offset)) spider[velocity] *= -.2
      }
    }
  }
  // Grounded legs can shove loose cards. Reciprocal impulses also slow the spider.
  for (const spider of spiders) for (let leg = 0; leg < 8; leg++) {
    if (spider.z > 2) continue
    const angle = leg * Math.PI / 4
    const stride = Math.sin(spider.scrabble * 6 + leg * Math.PI) * spider.radius * .18
    const reach = spider.radius * 1.65 + stride
    const foot: Body = spider.feet?.[leg] ? { ...spider.feet[leg] } : { x: spider.x + Math.cos(angle) * reach, y: spider.y + Math.sin(angle) * reach,
      z: 0, vx: spider.vx + Math.cos(angle) * stride * 6, vy: spider.vy + Math.sin(angle) * stride * 6,
      vz: 0, radius: spider.radius * .13, mass: spider.mass }
    if (foot.z > spider.radius * .15) continue
    for (const card of cards) {
      if (!card.active || card.z > 4) continue
      const contact = cardContact(card, { ...spider, ...foot })
      if (!contact) continue
      const beforeX = foot.vx, beforeY = foot.vy
      exchangeImpulse(card, foot, contact.nx, contact.ny, .1)
      spider.vx += foot.vx - beforeX; spider.vy += foot.vy - beforeY
    }
  }
}

