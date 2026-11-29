import type { Quaternion, Vector3 } from 'three'

/** Keep the battle handoff in the resident's exact screen scale and camera orientation. */
export interface ResidentPose {
  /** Projected local offsets in web units; independent of page scrolling. */
  x: number; y: number; yaw: number; scale: number; view: Quaternion
  parts: Map<string, { position: Vector3; quaternion: Quaternion; scale: Vector3 }>
}
export const residentPoses = new Map<number, ResidentPose>()
export const battleResidents = new Set<number>()
