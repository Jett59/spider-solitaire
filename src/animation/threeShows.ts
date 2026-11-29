import * as THREE from 'three'
import { battleVariation } from './battleVariation'
import { battleResidents, residentPoses } from '../spider/battleResidents'
import { cardBody, spiderBody, stepContacts, GRAVITY, type PhysicalCard } from './contactPhysics'
import { sharedWebPlan, passingHeights, WEB_SPOKES } from './sharedWebPlan'
import { createSpider } from '../spider/createSpider'
import { disposeSpiderModel } from '../spider/disposeSpiderModel'
import { legs, footPosition, solveLeg, UPPER_LEG_LENGTH, LOWER_LEG_LENGTH } from '../spider/spiderGait'
import { facingYaw, battleGatherPoint, escapeDestination, scamperProgress } from './timeline'
import { spiderHomes } from '../spider/spiderHomes'
import { cardArtwork } from './cardArtwork'
import { clamp, smooth, THROW_START, THROW_INTERVAL, type Battle, type Point } from './timeline'
import type { GameSound } from '../gameAudio'

type Cue = (key: string, sound: GameSound) => void
export interface ThreeShow { duration?: number; frame: (time: number) => void; dispose: () => void }
function stage(canvas: HTMLCanvasElement, orthographic = false) {
  const width = innerWidth, height = innerHeight
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(width, height)
  const distance = height / (2 * Math.tan(25 * Math.PI / 180))
  const camera = orthographic
    ? new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 1, distance * 5)
    : new THREE.PerspectiveCamera(50, width / height, 1, distance * 5)
  camera.position.z = distance
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#fff4df', '#342142', 2))
  const key = new THREE.DirectionalLight('#fff2d8', 3); key.position.set(-200, 300, 500); scene.add(key)
  const rim = new THREE.DirectionalLight('#afcfff', 1.4); rim.position.set(400, -100, 300); scene.add(rim)
  const point = (x: number, y: number, z = 0) => new THREE.Vector3(x - width / 2, height / 2 - y, z)
  return { width, height, distance, renderer, scene, camera, point }
}
function actor(index: number) {
  const resident = spiderHomes[index]
  const model = createSpider({ colour: resident.colour, marking: resident.marking, includeWeb: false })
  const mixer = new THREE.AnimationMixer(model.root)
  mixer.clipAction(model.clips.find(c => c.name === 'Walk')!).play()
  // Small articulated fangs make the bites visible from the table camera.
  const fangMaterial = new THREE.MeshStandardMaterial({ color: '#fff2d7', roughness: .4 })
  for (const side of [-1, 1]) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(.08, .3, 8), fangMaterial)
    fang.position.set(side * .12, -.16, .07); fang.rotation.z = Math.PI
    model.root.getObjectByName('Mouth')!.add(fang)
  }
  return { root: model.root, mixer, body: model.root.getObjectByName('Body')!, mouth: model.root.getObjectByName('Mouth')! }
}
function rearUp(spider: ReturnType<typeof actor>, amount: number, time: number) {
  spider.body.position.set(0, -.12 * amount, .5 * amount)
  spider.body.rotation.x = -.55 * amount
  const inverseBody = spider.body.quaternion.clone().invert()
  for (const leg of legs) {
    const foot = footPosition(leg, 'Walk', time * 5)
    if (leg.index >= 2) { foot.z += amount * 1.3; foot.y -= amount * .15 }
    foot.sub(spider.body.position).applyQuaternion(inverseBody)
    const hip = leg.hip
    const offset = foot.clone().sub(hip)
    const reach = UPPER_LEG_LENGTH + LOWER_LEG_LENGTH - .005
    if (offset.length() > reach) foot.copy(hip).add(offset.setLength(reach))
    const pose = solveLeg(leg, new THREE.Vector3(), foot)
    spider.root.getObjectByName(`${leg.name}Upper`)!.quaternion.copy(pose.upper)
    spider.root.getObjectByName(`${leg.name}Lower`)!.quaternion.copy(pose.lower)
  }
  spider.mouth.scale.set(1 + amount * .6, 1 + amount * 2, 1)
}
export function battleShow(canvas: HTMLCanvasElement, battle: Battle, cue: Cue): ThreeShow {
  const s = stage(canvas, true)
  const variation = battleVariation(Math.floor(Math.random() * 4294967296))
  const homeX = battle.home.x + battle.home.width / 2
  const homeY = battle.home.y + battle.home.height * .42
  const target = s.point(homeX, homeY)
  const landingPile = document.querySelector<HTMLElement>(`[data-home-index="${battle.slot}"] .completion-slot__run`)
  const landingBounds = landingPile?.getBoundingClientRect()
  const landing = landingBounds ? s.point(landingBounds.x + landingBounds.width / 2, landingBounds.y + landingBounds.height / 2) : target
  const anchor = battleGatherPoint(battle)
  const gather = s.point(anchor.x, clamp(anchor.y, 100, s.height - 150))
  if (gather.distanceTo(target) < 160) gather.y = target.y + Math.min(240, s.height * .32)
  const compact = matchMedia('(max-width: 700px), (max-width: 950px) and (max-height: 500px)').matches
  const makeResident = (index: number, x: number, y: number, width: number, height: number) => {
    const model = actor(index)
    const pose = residentPoses.get(index)
    const bounds = document.querySelector<HTMLCanvasElement>(`[data-home-index="${index}"] canvas`)?.getBoundingClientRect()
    // Hidden homes have zero-sized canvases, and saved pixel scales can become
    // stale after rotation. Always size the battle from the revealed web.
    const webWidth = bounds && bounds.width > 0 ? bounds.width : width
    const size = webWidth / 8 * (compact ? 1.1 : .96)
    if (pose) {
      const point = bounds
        ? s.point(bounds.left + bounds.width / 2 + pose.x * bounds.width / 8, bounds.top + bounds.height / 2 - pose.y * bounds.width / 8)
        : new THREE.Vector3(x, y, 0)
      x = point.x; y = point.y
      pose.parts.forEach((part, name) => {
        const object = model.root.getObjectByName(name)
        if (object) { object.position.copy(part.position); object.quaternion.copy(part.quaternion); object.scale.copy(part.scale) }
      })
    }
    const view = pose?.view.clone() ?? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.atan2(6, 15))
    const body = spiderBody(x, y, size * .9)
    const personality = variation.residents[index]
    body.mass = personality.mass; body.agility = personality.agility; body.recovery = personality.recovery
    body.bounds = { x: Math.max(size, width / 2 - size * 1.9), y: Math.max(size, height / 2 - size * 1.9) }
    const feet = legs.map(leg => {
      const point = new THREE.Vector3(Math.sin(leg.angle) * size * 1.85, Math.cos(leg.angle) * size * 1.85, -size * .84).applyQuaternion(view).add(new THREE.Vector3(x, y, 0))
      return { point, from: point.clone(), target: point.clone(), progress: 1 }
    })
    s.scene.add(model.root)
    return { pose, view, feet, index, model, size, body, width, height, yaw: pose?.yaw ?? 0, jumpAt: -10, noticedAt: -1, threatenedUntil: 0 }
  }
  const defender = makeResident(battle.slot, target.x, target.y, battle.home.width, battle.home.height)
  const residents = [defender]
  // All participants share one physics world during the attack, including neighbours.
  for (const home of document.querySelectorAll<HTMLElement>('[data-home-index]')) {
    const index = Number(home.dataset.homeIndex)
    const residentCanvas = home.querySelector<HTMLCanvasElement>('.home-scene canvas')
    if (index === battle.slot || !residentCanvas || home.classList.contains('completion-slot--filled')) continue
    const bounds = residentCanvas.getBoundingClientRect()
    const point = s.point(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
    residents.push(makeResident(index, point.x, point.y, bounds.width, bounds.height))
  }
  const textures: THREE.Texture[] = []
  const cards = battle.cards.map((card, index) => {
    const texture = new THREE.CanvasTexture(cardArtwork(card)); texture.colorSpace = THREE.SRGBColorSpace; textures.push(texture)
    const material = new THREE.MeshStandardMaterial({ map: texture, side: THREE.DoubleSide, roughness: .55, transparent: true })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.4), material)
    s.scene.add(mesh)
    const origin = battle.origins[index] ?? battle.origins[0]
    return { mesh, material, body: cardBody(origin.width), origin: s.point(origin.x + origin.width / 2, origin.y + origin.height / 2) }
  })
  const exit = escapeDestination(target.x, target.y, s.width, defender.size)
  exit.x = (target.x < 0 ? -1 : 1) * Math.abs(exit.x)
  const bodies = residents.map(resident => resident.body)
  const cardBodies = cards.map(card => card.body)
  let simulated = 0
  let fleeOrigin: { x: number; y: number } | undefined
  const reset = () => {
    simulated = 0
    fleeOrigin = undefined
    residents.forEach(resident => {
      const body = resident.body
      const personality = variation.residents[resident.index]
      Object.assign(body, spiderBody(body.homeX, body.homeY, body.radius))
      body.feet = undefined
      body.bounds = {
        x: Math.max(resident.size, resident.width / 2 - resident.size * 1.9),
        y: Math.max(resident.size, resident.height / 2 - resident.size * 1.9),
      }
      body.mass = personality.mass; body.agility = personality.agility; body.recovery = personality.recovery
      resident.jumpAt = -10; resident.noticedAt = -1; resident.threatenedUntil = 0; resident.yaw = resident.pose?.yaw ?? 0
      resident.feet.forEach((foot, i) => {
        foot.point.set(Math.sin(legs[i].angle) * resident.size * 1.85, Math.cos(legs[i].angle) * resident.size * 1.85, -resident.size * .84).applyQuaternion(resident.view).add(new THREE.Vector3(resident.body.homeX, resident.body.homeY, 0))
        foot.from.copy(foot.point); foot.target.copy(foot.point); foot.progress = 1
      })
    })
    cards.forEach(card => Object.assign(card.body, cardBody(card.body.width)))
  }
  const step = 1 / 120
  function advance(time: number) {
    if (time < simulated - step) reset()
    while (simulated + step <= Math.min(time, 7)) {
      simulated += step
      for (const [index, card] of cards.entries()) {
        const body = card.body
        const launch = variation.throws[index]
        if (!body.active && simulated >= THROW_START + index * THROW_INTERVAL + launch.delay) {
          body.active = true; body.x = gather.x; body.y = gather.y
          body.z = Math.min(100, s.distance * .2) + index * .4
          // Ballistic aim is frozen on release: a dodged card cannot home back in.
          const flight = launch.flight
          body.vx = (defender.body.x + launch.aimX * defender.size - body.x) / flight
          body.vy = (defender.body.y + launch.aimY * defender.size - body.y) / flight
          body.vz = (defender.body.z + defender.body.radius * .6 - body.z + .5 * GRAVITY * flight * flight) / flight
          body.spin = launch.spin
          cue(`throw-${index}`, 'whoosh')
        }
      }
      for (const resident of residents) {
        const body = resident.body
        if (resident === defender && simulated >= variation.fleeAt) {
          fleeOrigin ??= { x: body.x, y: body.y }
          body.bounds = undefined
          body.goalX = exit.x; body.goalY = exit.y
          cue('hiss', 'hiss')
          continue
        }
        let threat: PhysicalCard | undefined, closest = Infinity
        for (const card of cardBodies) {
          if (!card.active || card.z < 3 || card.z > body.radius * 5) continue
          const distance = Math.hypot(card.x - body.x, card.y - body.y) - card.radius
          if (distance < closest && distance < resident.width * .7) { closest = distance; threat = card }
        }
        if (threat) {
          if (resident.noticedAt < 0) resident.noticedAt = simulated
          resident.threatenedUntil = simulated + .6
          if (simulated - resident.noticedAt < variation.residents[resident.index].reaction) continue
          const dx = body.x - threat.x, dy = body.y - threat.y
          const length = Math.hypot(dx, dy) || 1
          const reachX = Math.max(body.radius, resident.width / 2 - resident.size * 1.9)
          const reachY = Math.max(body.radius, resident.height / 2 - resident.size * 1.9)
          body.goalX = body.homeX + dx / length * reachX
          body.goalY = body.homeY + dy / length * reachY
          if (resident === defender && variation.residents[resident.index].hop && closest < body.radius * 1.5 && body.z === 0 && simulated - resident.jumpAt > 1.3 && Math.abs(body.roll) < .8) {
            body.vz = Math.sqrt(2 * GRAVITY * resident.size * .7)
            resident.jumpAt = simulated
          }
        } else {
          resident.noticedAt = -1
          if (simulated < THROW_START) { body.goalX = body.homeX; body.goalY = body.homeY }
        }
      }
      const hits = defender.body.hits
      // Once it commits to fleeing, loose cards cannot pin it in the web.
      stepContacts(cardBodies, fleeOrigin ? bodies.filter(body => body !== defender.body) : bodies, step)
      if (fleeOrigin) {
        const body = defender.body
        const progress = scamperProgress(simulated - variation.fleeAt)
        const x = fleeOrigin.x + (exit.x - fleeOrigin.x) * progress
        const y = fleeOrigin.y + (exit.y - fleeOrigin.y) * progress
        body.vx = (x - body.x) / step; body.vy = (y - body.y) / step
        body.x = x; body.y = y; body.z = 0; body.roll *= Math.exp(-14 * step)
        body.scrabble += step * Math.hypot(body.vx, body.vy) / Math.max(1, body.radius)
      }
      for (const resident of residents) {
        const body = resident.body
        // Backpedal and sidestep while keeping the jaws toward the thrower.
        // Turning toward the escape direction is reserved for the actual retreat.
        const fighting = resident === defender && simulated < variation.fleeAt
        const yaw = fighting
          ? facingYaw(gather.x - body.x, gather.y - body.y)
          : Math.hypot(body.vx, body.vy) > 2 ? facingYaw(body.vx, body.vy) : resident.yaw
        const turn = Math.atan2(Math.sin(yaw - resident.yaw), Math.cos(yaw - resident.yaw))
        resident.yaw += turn * (1 - Math.exp(-10 * step))
        resident.feet.forEach((foot, index) => {
          const before = foot.point.clone()
          const leg = legs[index]
          const desired = new THREE.Vector3(Math.sin(leg.angle) * resident.size * 1.85, Math.cos(leg.angle) * resident.size * 1.85, -resident.size * .84)
          desired.applyAxisAngle(new THREE.Vector3(0, 0, 1), (resident === defender ? resident.yaw : clamp(resident.yaw, -.55, .55))).applyQuaternion(resident.view)
          desired.x += body.x + body.vx * .05; desired.y += body.y + body.vy * .05
          if (body.z > 1 || Math.abs(body.roll) > .7) { body.feet = undefined; foot.point.copy(desired); foot.progress = 1; return }
          const swingPhase = (body.scrabble * .65 + leg.phase) % 1
          if (foot.progress === 1 && foot.point.distanceTo(desired) > resident.size * .45 && swingPhase < .45) {
            foot.from.copy(foot.point); foot.target.copy(desired); foot.progress = 0
          }
          if (foot.progress < 1) {
            foot.progress = Math.min(1, foot.progress + step / (.14 / (body.agility ?? 1)))
            foot.point.copy(foot.from).lerp(foot.target, smooth(foot.progress))
            foot.point.z += Math.sin(foot.progress * Math.PI) * resident.size * .22
          }
          body.feet ??= []
          body.feet[index] = {
            x: foot.point.x, y: foot.point.y, z: foot.progress < 1 ? Math.sin(foot.progress * Math.PI) * resident.size * .22 : 0,
            vx: (foot.point.x - before.x) / step, vy: (foot.point.y - before.y) / step, vz: 0,
            radius: resident.size * .12, mass: body.mass,
          }
        })
      }
      if (defender.body.hits > hits) cue(`impact-${defender.body.hits}`, 'hit')
    }
  }
  residents.forEach(resident => { if (resident !== defender) battleResidents.add(resident.index) })
  return {
    frame(time) {
      cue('gather', 'gather')
      advance(time)
      const settle = smooth((time - 7) / .65)
      landingPile?.style.setProperty('--arrival-progress', String(settle))
      for (const resident of residents) {
        const { body, model, size } = resident
        model.mixer.setTime(body.scrabble)
        rearUp(model, Math.min(.7, Math.abs(body.roll)), body.scrabble)
        model.body.rotation.x *= .25
        // Keep camera tilt and impact roll separate from turning on the web.
        const heading = resident === defender ? resident.yaw : clamp(resident.yaw, -.55, .55)
        const orientation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, body.roll * (1 - settle), heading))
        model.root.quaternion.copy(resident.view).multiply(orientation)
        const returning = resident !== defender ? settle : 0
        model.root.position.set(body.x + (body.homeX - body.x) * returning, body.y + (body.homeY - body.y) * returning, body.z)
        const trembling = Math.max(body.impact, simulated < resident.threatenedUntil ? .25 : 0)
        model.body.position.x += Math.sin(simulated * 65 + resident.index) * trembling * .025
        // Stance feet stay in world space; only the alternating swing group steps.
        if (body.z < 1 && Math.abs(body.roll) < .7 && settle === 0) {
          const inverse = model.root.quaternion.clone().invert()
          resident.feet.forEach((foot, index) => {
            const leg = legs[index]
            const local = foot.point.clone().sub(model.root.position).applyQuaternion(inverse).divideScalar(size)
            const hip = leg.hip.clone().add(model.body.position)
            const offset = local.clone().sub(hip)
            const distance = Math.max(.201, Math.min(UPPER_LEG_LENGTH + LOWER_LEG_LENGTH - .001, offset.length()))
            local.copy(hip).add(offset.setLength(distance))
            const pose = solveLeg(leg, model.body.position, local)
            model.root.getObjectByName(`${leg.name}Upper`)!.quaternion.copy(pose.upper)
            model.root.getObjectByName(`${leg.name}Lower`)!.quaternion.copy(pose.lower)
          })
        }
        // Orthographic rendering keeps screen size constant at every jump height.
        model.root.scale.setScalar(size)
        if (time < .2 && resident.pose) {
          resident.pose.parts.forEach((part, name) => {
            const object = model.root.getObjectByName(name)
            if (object) { object.position.copy(part.position); object.quaternion.copy(part.quaternion); object.scale.copy(part.scale) }
          })
        }
        for (const eye of ['LeftEye', 'RightEye']) model.root.getObjectByName(eye)!.scale.y = Math.abs(body.roll) > 1 ? .6 : 1
      }
      cards.forEach((card, index) => {
        const { mesh, body, origin } = card
        if (!body.active) {
          const lift = smooth((time - .75) / .75)
          mesh.position.copy(origin).lerp(gather, smooth(time / .75))
          mesh.position.z = lift * Math.min(100, s.distance * .2) + index * .4
          mesh.rotation.set(lift * -.25, 0, 0)
        } else {
          mesh.position.set(body.x, body.y, body.z)
          mesh.rotation.set(Math.min(.7, body.z / 100) * Math.sin(simulated * 7 + index), 0, body.angle)
        }
        // Once the physical encounter ends, collect the run into its game slot.
        if (settle > 0) {
          mesh.position.lerp(landing.clone().add(new THREE.Vector3(0, 0, index * .2)), settle)
          mesh.rotation.x *= 1 - settle; mesh.rotation.z *= 1 - settle
        }
        const width = body.width + ((landingBounds?.width ?? body.width) - body.width) * settle
        const height = body.width * 1.4 + ((landingBounds?.height ?? body.width * 1.4) - body.width * 1.4) * settle
        mesh.scale.set(width, height / 1.4, 1)
        card.material.opacity = 1 - settle
      })
      s.renderer.render(s.scene, s.camera)
    },
    dispose() {
      landingPile?.style.removeProperty('--arrival-progress')
      residents.forEach(resident => battleResidents.delete(resident.index))
      residents.forEach(({model}) => { model.mixer.stopAllAction(); disposeSpiderModel(model.root) })
      cards.forEach(card => { card.mesh.geometry.dispose(); card.material.dispose() })
      textures.forEach(texture => texture.dispose())
      s.renderer.dispose(); s.renderer.forceContextLoss()
    },
  }
}
export function spiderParty(canvas: HTMLCanvasElement, remaining: number[], homes: Point[], cue: Cue): ThreeShow {
  const s = stage(canvas)
  const plan = sharedWebPlan(remaining.length)
  const center = s.point(s.width * .5, s.height * .48)
  const nodes = plan.nodes.map(node => center.clone().add(new THREE.Vector3(
    node.x * Math.max(60, s.width * .43), node.y * Math.max(60, s.height * .35), 0)))
  const silkMaterial = new THREE.LineBasicMaterial({ color: '#ddd9ef', transparent: true, opacity: .30 })
  const supportMaterial = new THREE.LineBasicMaterial({ color: '#f0eafa', transparent: true, opacity: .66 })
  const restingNodes = nodes.map(node => node.clone())
  function strand(support = false) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(13 * 3), 3).setUsage(THREE.DynamicDrawUsage))
    const line = new THREE.Line(geometry, support ? supportMaterial : silkMaterial)
    line.frustumCulled = false; line.visible = false
    s.scene.add(line)
    return line
  }
  function stretch(line: THREE.Line, from: THREE.Vector3, to: THREE.Vector3, tension: number, time: number) {
    const points = line.geometry.getAttribute('position') as THREE.BufferAttribute
    const length = from.distanceTo(to)
    for (let point = 0; point <= 12; point++) {
      const t = point / 12, sag = Math.sin(t * Math.PI)
      points.setXYZ(point, from.x + (to.x - from.x) * t,
        from.y + (to.y - from.y) * t - sag * Math.min(18, length * .06) * tension,
        from.z + (to.z - from.z) * t + sag * Math.sin(time * 5 + length) * tension * 2)
    }
    points.needsUpdate = true; line.visible = true
  }
  const spiders = remaining.map((index, order) => {
    const spider = actor(index), home = homes[index]
    const size = home ? home.width / 8 * .96 : 15
    const start = s.point(home ? home.x + home.width / 2 : s.width / 2,
      home ? clamp(home.y + home.height / 2, 75, s.height - 75) : s.height * .8)
    spider.root.scale.setScalar(size); s.scene.add(spider.root)
    const waypoints = [start, ...plan.routes[order].map(step => nodes[step.node])]
    let cursor = order * .12
    const jobs = waypoints.slice(1).map((to, job) => {
      const from = waypoints[job]
      const run = Math.max(.08, from.distanceTo(to) / (180 + Math.random() * 100))
      const weave = plan.routes[order][job].weave
      const tend = weave ? .035 + Math.random() * .06 : .01
      const previousNode = plan.routes[order][job - 1]?.node ?? -1
      const nextNode = plan.routes[order][job].node
      const support = previousNode === 0 || nextNode === 0 || (previousNode - 1) % WEB_SPOKES === (nextNode - 1) % WEB_SPOKES
      const result = { from, to, begin: cursor, run, tend, weave, line: strand(support) }
      cursor += run + tend
      return result
    })
    return { ...spider, index, order, size, start, jobs, end: cursor, live: strand(), yaw: 0 }
  })
  const completedAt = Math.max(0, ...spiders.map(spider => spider.end))
  const duration = completedAt + 5
  return {
    duration,
    frame(time) {
      // Every incident strand shares the same moving junction, so bouncing never tears silk.
      nodes.forEach((node, index) => {
        node.copy(restingNodes[index])
        if (time >= completedAt) node.y += Math.sin((time - completedAt) * 5 - node.length() * .008) * 2
      })
      const positions = spiders.map(spider => {
        const job = spider.jobs.find(job => time < job.begin + job.run + job.tend) ?? spider.jobs[spider.jobs.length - 1]
        const position = job.from.clone().lerp(job.to, smooth((time - job.begin) / job.run))
        return { x: position.x, y: position.y, size: spider.size }
      })
      const heights = passingHeights(positions)
      spiders.forEach(spider => {
        const current = spider.jobs.findIndex(job => time < job.begin + job.run + job.tend)
        const job = spider.jobs[current < 0 ? spider.jobs.length - 1 : current]
        const local = time - job.begin
        const progress = smooth(local / job.run)
        const tending = local >= job.run
        const heading = facingYaw(job.to.x - job.from.x, job.to.y - job.from.y)
        const turn = Math.atan2(Math.sin(heading - spider.yaw), Math.cos(heading - spider.yaw))
        spider.yaw += turn * .2
        spider.root.position.copy(job.from).lerp(job.to, progress)
        const celebrating = time >= completedAt
        const jump = celebrating ? Math.max(0, Math.sin((time - completedAt) * (4.3 + spider.order * .13) - spider.order * .4)) : 0
        spider.root.position.z = spider.size * (.8 + jump * 2.5) + heights[spider.order]
        spider.root.rotation.z = spider.yaw
        const working = current >= 0 && time >= job.begin
        spider.mixer.setTime(time * (tending || !working ? .5 : 5))
        rearUp(spider, celebrating ? .5 + jump * .25 : tending && working ? .18 + Math.sin(time * 11 + spider.index) ** 2 * .2 : 0, time)
        spider.root.updateMatrixWorld(true)
        // Silk streams from the spinnerets, then anchors and tightens at the join.
        const spinner = spider.root.localToWorld(new THREE.Vector3(0, .9, -.3))
        spider.jobs.forEach(finished => {
          if (finished.weave && time >= finished.begin + finished.run) {
            const tightening = 1 - smooth((time - finished.begin - finished.run) / finished.tend)
            stretch(finished.line, finished.from, finished.to, .18 + tightening * .82, 0)
          } else finished.line.visible = false
        })
        spider.live.visible = job.weave && working && !tending && local > 0
        if (spider.live.visible) stretch(spider.live, job.from, spinner, 1, time)
        if (celebrating) cue('web-complete', 'spider')
        if (job.weave && tending && working) cue('web-join-' + spider.index + '-' + current, 'spider')
      })
      s.renderer.render(s.scene, s.camera)
    },
    dispose() {
      spiders.forEach(spider => {
        spider.mixer.stopAllAction(); disposeSpiderModel(spider.root)
        spider.live.geometry.dispose(); spider.jobs.forEach(job => job.line.geometry.dispose())
      })
      silkMaterial.dispose(); supportMaterial.dispose()
      s.renderer.dispose(); s.renderer.forceContextLoss()
    },
  }
}
