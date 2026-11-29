import { useEffect, useId, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { createSpider } from './createSpider'
import { celebration, legs, solveLeg, UPPER_LEG_LENGTH, LOWER_LEG_LENGTH } from './spiderGait'
import { SpiderAgent, type SpiderActivity, type SpiderAnimation, type SpiderTemperament } from './spiderAgent'
import { useWebSurface } from '../web/webContext'
import { battleResidents, residentPoses } from './battleResidents'
import { disposeSpiderModel } from './disposeSpiderModel'

export interface SpiderProps {
  attention?: { target: { x: number; y: number }; direct: boolean }
  residentIndex?: number
  colour?: string
  marking?: 'spots' | 'stripe' | 'chevron'
  alarm?: 0 | 1 | 2
  fleeing?: boolean
  variation?: number
  mood?: SpiderTemperament
  animation?: SpiderAnimation
  size?: number
  position?: [number, number]
  paused?: boolean
  investigate?: { point: THREE.Vector3; serial: number }
  onClick?: () => void
  onActivityChange?: (activity: SpiderActivity) => void
}

export function Spider({ attention, residentIndex, colour = '#a477ed', mood = 'Curious', animation = 'Auto', size = 0.42,
  position = [0, 0], paused = false, marking, alarm = 0, fleeing = false, variation = 0, investigate, onClick, onActivityChange }: SpiderProps) {
  const surface = useWebSurface()
  const { gl } = useThree()
  const id = useId()
  const safeSize = Math.max(0.25, Math.min(size, surface.options.radius / 3.5))
  const [x, y] = position
  const agent = useMemo(() => new SpiderAgent(id, surface, safeSize, [x, y], variation), [id, surface, safeSize, x, y, variation])
  const model = useMemo(() => createSpider({ includeWeb: false, marking }), [marking])
  const body = useMemo(() => model.root.getObjectByName('Body')!, [model])
  const headPivot = useMemo(() => model.root.getObjectByName('HeadPivot')!, [model])
  const joints = useMemo(() => legs.map(leg => ({
    upper: model.root.getObjectByName(`${leg.name}Upper`)!,
    lower: model.root.getObjectByName(`${leg.name}Lower`)!,
  })), [model])
  const silkGeometry = useMemo(() => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), [])
  const silk = useRef<THREE.LineSegments>(null)
  const activity = useRef<SpiderActivity | null>(null)
  const previousJump = useRef(0)
  const escapeTime = useRef(0)
  const lookYaw = useRef(0)
  const lookLift = useRef(0)
  const group = useRef<THREE.Group>(null)

  useEffect(() => {
    const base = new THREE.Color(colour)
    model.root.traverse(object => {
      if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) {
        object.castShadow = true
        object.receiveShadow = true
        const material = object.material
        // The two purple materials are shared by all limbs and the face.
        if (!material.userData.spiderRole && material.color.getHexString() === 'a477ed') material.userData.spiderRole = 'body'
        if (!material.userData.spiderRole && object.name === 'Head') material.userData.spiderRole = 'face'
        if (material.userData.spiderRole) material.color.copy(base).multiplyScalar(material.userData.spiderRole === 'face' ? 0.7 : 1)
      }
    })
  }, [colour, model])
  useEffect(() => { if (investigate) agent.investigate(investigate.point) }, [agent, investigate])
  useEffect(() => () => agent.dispose(), [agent])
  useEffect(() => () => { disposeSpiderModel(model.root); silkGeometry.dispose() }, [model, silkGeometry])

  useFrame((_, delta) => {
    const inBattle = residentIndex !== undefined && battleResidents.has(residentIndex)
    if (!paused && !inBattle) agent.update(attention || alarm || fleeing ? 'Walk' : animation, mood, fleeing ? 3 : alarm === 2 ? 2.3 : alarm ? 1.6 : 1, residentIndex !== undefined)
    escapeTime.current = fleeing ? Math.min(1, escapeTime.current + (paused ? 1 : Math.min(delta, .05) * 1.5)) : 0
    if (group.current) {
      group.current.visible = escapeTime.current < 1 && (residentIndex === undefined || !battleResidents.has(residentIndex))
      group.current.position.set(escapeTime.current ** 2 * 7, -(escapeTime.current ** 2) * 7, 0)
    }
    const time = surface.time
    if (activity.current !== agent.activity) {
      activity.current = agent.activity
      onActivityChange?.(agent.activity)
    }
    const jumping = animation === 'Celebrate' || agent.isCelebrating
    const jump = jumping ? celebration(agent.isCelebrating ? agent.celebrationTime : agent.animationTime) : { height: 0, tuck: 0 }
    if (!agent.isCelebrating && previousJump.current > 0 && jump.height === 0) surface.disturb(agent.position, 0.65)
    previousJump.current = jump.height
    const ground = surface.height(agent.position.x, agent.position.y)
    model.root.position.set(agent.position.x, agent.position.y, ground + 0.9 * safeSize)
    model.root.scale.setScalar(safeSize)
    if (!inBattle) {
      const bounds = gl.domElement.getBoundingClientRect()
      // Offset each neighbour's glances so they do not turn in synchrony.
      const peeking = attention && (attention.direct || Math.sin(time * 1.4 + variation * 2.3) > -.15)
      const dx = attention ? attention.target.x - (bounds.left + bounds.width / 2 + agent.position.x * bounds.width / 8) : 0
      const dy = attention ? (bounds.top + bounds.height / 2 - agent.position.y * bounds.width / 8) - attention.target.y : 0
      // A glance belongs to the face, never a full-body turn toward the cards.
      const distance = Math.max(1, Math.hypot(dx, dy))
      const localX = dx * Math.cos(agent.heading) + dy * Math.sin(agent.heading)
      const desired = peeking ? localX / distance * .38 : 0
      const lift = peeking ? Math.max(0, dy / distance) * .24 : 0
      const blend = paused ? 1 : 1 - Math.exp(-5 * Math.min(delta, .05))
      lookYaw.current += (desired - lookYaw.current) * blend
      lookLift.current += (lift - lookLift.current) * blend
      headPivot.rotation.set(lookLift.current, -lookYaw.current * .45, lookYaw.current)
      model.root.rotation.set(0, 0, agent.heading)
    }
    body.position.set(alarm && !paused ? Math.sin(time * 55) * .025 * alarm : 0, 0, jump.height + (alarm && !paused ? Math.sin(time * 39) * .025 * alarm : 0))
    model.root.getObjectByName('Mouth')!.scale.y = agent.isFrowning || mood === 'Grumpy' || alarm ? -1 : 1
    const eyeScale = alarm ? 1.25 : agent.isFrowning || mood === 'Grumpy' ? 0.65 : mood === 'Calm' ? 0.83 : 1
    const blink = time % 4 > 3.75 ? 0.12 : 1
    for (const side of ['LeftEye', 'RightEye']) model.root.getObjectByName(side)!.scale.y = eyeScale * blink

    let workingLeg = -1
    let workPoint: THREE.Vector3 | undefined
    if (agent.work) {
      const pointIndex = Math.min(7, Math.floor(agent.workProgress * 8))
      workPoint = agent.work.points[agent.workKind === 'trim' ? 8 - pointIndex : pointIndex].clone()
      workPoint.z = surface.height(workPoint.x, workPoint.y) + safeSize * 0.057
      let distance = Infinity
      legs.forEach((leg, index) => {
        const hip = leg.hip.clone().multiplyScalar(safeSize).add(model.root.position)
        const d = hip.distanceToSquared(workPoint!)
        if (d < distance) { distance = d; workingLeg = index }
      })
    }
    legs.forEach((leg, index) => {
      const foot = index === workingLeg && workPoint ? workPoint.clone() : agent.footPoint(index)
      if (jumping) foot.z += (jump.height + jump.tuck) * safeSize
      if ((animation === 'Wave' || agent.activity === 'Waving') && index === 4) foot.z += (0.3 + Math.sin(time * 7) * 0.2) * safeSize
      if (index === workingLeg) foot.z += Math.sin(time * 16) ** 2 * 0.045
      const local = foot.sub(model.root.position).applyAxisAngle(new THREE.Vector3(0, 0, 1), -agent.heading).divideScalar(safeSize)
      // Sparse webs and fast turns can place a silk target just outside a leg's reach.
      // Keep rigid links valid while the next alternating step finds a closer thread.
      const hip = leg.hip.clone().add(body.position)
      const offset = local.clone().sub(hip)
      const maxReach = UPPER_LEG_LENGTH + LOWER_LEG_LENGTH - 0.001
      if (offset.length() > maxReach) local.copy(hip).add(offset.setLength(maxReach))
      if (offset.length() < 0.201) local.copy(hip).add(offset.setLength(0.201))
      const pose = solveLeg(leg, body.position, local)
      joints[index].upper.quaternion.copy(pose.upper)
      joints[index].lower.quaternion.copy(pose.lower)
    })
    if (residentIndex !== undefined && !inBattle && gl.domElement.getBoundingClientRect().width > 0) {
      const bounds = gl.domElement.getBoundingClientRect()
      const tilt = Math.atan2(6, 15)
      const parts = new Map<string, { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 }>()
      model.root.traverse(part => {
        if (part !== model.root && part.name) parts.set(part.name, { position: part.position.clone(), quaternion: part.quaternion.clone(), scale: part.scale.clone() })
      })
      residentPoses.set(residentIndex, {
        x: model.root.position.x,
        y: model.root.position.y * Math.cos(tilt) + model.root.position.z * Math.sin(tilt),
        yaw: agent.heading, scale: safeSize * bounds.width / 8, view: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -tilt), parts,
      })
    }
    if (silk.current) {
      silk.current.visible = !!workPoint
      if (workPoint) {
        const attr = silkGeometry.getAttribute('position') as THREE.BufferAttribute
        attr.setXYZ(0, agent.position.x, agent.position.y + safeSize * 0.6, model.root.position.z)
        attr.setXYZ(1, workPoint.x, workPoint.y, workPoint.z)
        attr.needsUpdate = true
        silkGeometry.computeBoundingSphere()
      }
    }
  }, -1)

  return <group ref={group} name={`Spider-${id}`}>
    <primitive object={model.root} dispose={null} onClick={onClick ? (event: { stopPropagation: () => void }) => { event.stopPropagation(); onClick() } : undefined} />
    <lineSegments ref={silk} geometry={silkGeometry}>
      <lineBasicMaterial color="#f0e4ff" />
    </lineSegments>
  </group>
}
