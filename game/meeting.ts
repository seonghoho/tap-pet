// Little scenes between two friends: a resting one trots over, they do something together
// for a moment, and it goes back to its place.
import type { PetAction, PetSpecies } from '~/types/pet'
import type { ParticleKind } from './effects'

export type SceneKind = 'hello' | 'dance' | 'cuddle'
export type Role = { cheering: boolean, action: PetAction | null, petted: boolean }

const IDLE: Role = { cheering: false, action: null, petted: false }
const CHEER: Role = { ...IDLE, cheering: true }
const DANCE: Role = { ...IDLE, action: 'play' }
const MELT: Role = { ...IDLE, petted: true }

const SCENES: Record<SceneKind, {
  seconds: number
  // How far they turn to each other, in radians.
  turn: number
  sparks: ParticleKind
  roles: (time: number) => { host: Role, guest: Role }
}> = {
  // One waves, the other waves back, and then both.
  hello: { seconds: 3.6, turn: 0.6, sparks: 'star', roles: (t) => ({ host: t < 1.2 || t > 2.3 ? CHEER : IDLE, guest: t > 1.1 ? CHEER : IDLE }) },
  dance: { seconds: 6, turn: 0.12, sparks: 'note', roles: () => ({ host: DANCE, guest: DANCE }) },
  cuddle: { seconds: 3.4, turn: 0.75, sparks: 'heart', roles: () => ({ host: MELT, guest: MELT }) },
}
export const SCENE_KINDS = Object.keys(SCENES) as SceneKind[]
// Someone held up on the way is not waited for.
const PATIENCE = 9
const HOST_SPOT = 0.25
const GUEST_SPOT = 1.08

export class Meeting {
  readonly hostAt: readonly [x: number, z: number]
  readonly guestAt: readonly [x: number, z: number]
  isActing = false
  isOver = false
  private time = 0

  constructor(readonly guest: PetSpecies, private readonly side: 1 | -1, readonly kind: SceneKind) {
    this.hostAt = [-HOST_SPOT * side, 0.25]
    this.guestAt = [GUEST_SPOT * side, 0.5]
  }

  step(dt: number, isEveryoneHere: boolean): void {
    this.time += dt
    if (!this.isActing && isEveryoneHere) {
      this.isActing = true
      this.time = 0
    }
    this.isOver = this.time > (this.isActing ? SCENES[this.kind].seconds : PATIENCE)
  }

  get sparks(): ParticleKind {
    return SCENES[this.kind].sparks
  }

  get host(): Role {
    return this.isActing ? SCENES[this.kind].roles(this.time).host : IDLE
  }

  get guestRole(): Role {
    return this.isActing ? SCENES[this.kind].roles(this.time).guest : IDLE
  }

  get hostTurn(): number {
    return SCENES[this.kind].turn * this.side
  }
}
