// The friends who are resting: they nap, look around and cheer along at the edge of the
// lawn. Made of simpler clay with a thinner coat, because there can be five of them.
import { Group, MathUtils, type Ray, Sphere, Vector3 } from 'three'
import type { PetOutfitId, PetSpecies } from '~/types/pet'
import type { Particles } from './effects'
import type { Meeting } from './meeting'
import { PetModel, type Quality, sculptFriend } from './pet'
import type { SongShow } from './songShow'
import { groundHeight } from './world'

export type Mate = { species: PetSpecies, outfit: PetOutfitId | null }

// Clear of the strolling friend, the cottage and whatever is on the lawn. Best seats first.
export const MATE_SPOTS: readonly (readonly [x: number, z: number])[] = [[-1.6, 1.15], [1.65, 0.95], [1.0, -1.6], [-1.05, -0.95], [2.55, -0.35]]
// The singer each seat stands on; the friend being played with has the second one.
export const HOST_SINGER = 1
const CHOIR_SEATS = [2, 0, 3] as const
const SCALE = 0.68
const CHOIR_SCALE = 0.6
// One nap and one look around, in seconds.
const ROUND = 40
const NAP = 0.55
// Units per second, on short legs.
const PACE = 0.95

type Seated = { mate: Mate, pet: PetModel, spot: Group, seat: number, isAwake: boolean, entrance: number, pettedUntil: number, nextZ: number }

export class Housemates {
  readonly root = new Group()
  private readonly seated = new Map<PetSpecies, Seated>()
  private wanted: readonly Mate[] = []
  private limit = MATE_SPOTS.length
  private run = 0

  // While singing, the first few friends stand on the mushrooms the player is not on.
  private choir: SongShow | null = null

  constructor(private readonly quality: Quality) {}

  // Sculpts newcomers a little at a time, so the page keeps answering, and seats them.
  async invite(mates: readonly Mate[], breathe: () => Promise<void>): Promise<void> {
    this.wanted = mates
    const run = this.run += 1
    this.sendAway()
    for (const mate of this.shown) {
      const here = this.seated.get(mate.species)
      if (here) {
        if (here.mate.outfit !== mate.outfit) here.pet.wear(mate.outfit)
        here.mate = mate
        continue
      }
      for (const _ of sculptFriend(mate.species, true)) {
        await breathe()
        // Someone moved in the meantime; the newer call takes over.
        if (run !== this.run) return
      }
      this.seat(mate)
      await breathe()
      if (run !== this.run) return
    }
  }

  joinChoir(choir: SongShow | null): void {
    this.choir = choir
    for (const { spot, seat } of this.seated.values()) spot.visible = !choir || seat < CHOIR_SEATS.length
  }

  sing(singer: number): void {
    for (const { pet, seat } of this.seated.values()) if (CHOIR_SEATS[seat] === singer) pet.poke(0.8)
  }

  get count(): number {
    return this.seated.size
  }

  // Fewer friends on machines that cannot keep up.
  setLimit(limit: number): void {
    this.limit = Math.min(this.limit, limit)
    this.sendAway()
  }

  dispose(): void {
    this.run += 1
    this.wanted = []
    this.sendAway()
  }

  // Friends who are up, for a visit nobody asked for.
  get awake(): PetSpecies[] {
    return [...this.seated.values()].filter(({ isAwake }) => isAwake).map(({ mate }) => mate.species)
  }

  // Which side of the lawn a friend sits on; null when it is not here.
  sideOf(species: PetSpecies): 1 | -1 | null {
    const mate = this.seated.get(species)

    return mate ? (MATE_SPOTS[mate.seat]![0] < 0 ? -1 : 1) : null
  }

  isAt(species: PetSpecies, [x, z]: readonly [number, number]): boolean {
    const spot = this.seated.get(species)?.spot.position

    return spot !== undefined && Math.hypot(spot.x - x, spot.z - z) < 0.06
  }

  // The friend under the finger, happy about it. Null when nobody was there.
  stroke(ray: Ray, time: number, particles: Particles): PetSpecies | null {
    for (const mate of this.seated.values()) {
      const { x, y, z } = mate.spot.position
      if (!this.root.visible || !ray.intersectsSphere(new Sphere(new Vector3(x, y + 0.85, z), 0.8))) continue
      mate.pettedUntil = time + 1.8
      mate.pet.poke(1)
      particles.emit('heart', 4, { x, y: y + 1.6, z: z + 0.4 }, 0.4)

      return mate.mate.species
    }

    return null
  }

  update(dt: number, time: number, mood: { night: boolean, still: boolean, cheering: boolean, watchX: number, meeting: Meeting | null }, particles: Particles): void {
    if (!this.root.visible) return
    for (const mate of this.seated.values()) {
      const { pet, spot, seat } = mate
      mate.entrance = Math.min(1, mate.entrance + dt * 1.8)
      const pop = 1 - (1 - mate.entrance) ** 3
      spot.scale.setScalar(SCALE * (mood.still ? 1 : pop + Math.sin(mate.entrance * Math.PI) * 0.1))
      if (this.choir) {
        const singer = CHOIR_SEATS[seat]
        if (singer === undefined) continue
        const to = this.choir.seat(singer)
        spot.position.set(MathUtils.damp(spot.position.x, to.x, 6, dt), to.y, MathUtils.damp(spot.position.z, to.z, 6, dt))
        spot.rotation.y = MathUtils.damp(spot.rotation.y, 0, 7, dt)
        spot.scale.setScalar(CHOIR_SCALE * pop)
        pet.update(dt, time + seat * 7, { mood: 'happy', action: null, walk: 0, look: { x: 0, y: 0 }, petted: false, cheering: false, still: mood.still })
        continue
      }
      const petted = time < mate.pettedUntil
      const meeting = mood.meeting?.guest === mate.mate.species ? mood.meeting : null
      const [toX, toZ] = meeting ? meeting.guestAt : MATE_SPOTS[seat]!
      const dx = toX - spot.position.x
      const dz = toZ - spot.position.z
      const distance = Math.hypot(dx, dz)
      const isWalking = distance > 0.03 && !petted && !mood.still
      if (isWalking) {
        const step = Math.min(distance, dt * PACE) / distance
        spot.position.x += dx * step
        spot.position.z += dz * step
        spot.position.y = groundHeight(spot.position.x, spot.position.z) + 0.05
      }
      // Everyone keeps their own hours, except at night.
      const isNapping = !petted && !meeting && !isWalking && !mood.cheering && (mood.night || (time / ROUND + seat * 0.37) % 1 < NAP)
      const side = MathUtils.clamp((mood.watchX - spot.position.x) * 0.35, -0.8, 0.8)
      mate.isAwake = !isNapping
      const heading = isWalking ? MathUtils.clamp(Math.atan2(dx, dz), -1.4, 1.4) : meeting ? -meeting.hostTurn : isNapping ? side * 0.4 : side
      spot.rotation.y = MathUtils.damp(spot.rotation.y, heading, isWalking || meeting ? 7 : 3, dt)
      const role = meeting?.guestRole
      pet.update(dt, time + seat * 7, {
        mood: isNapping ? 'sleepy' : 'happy',
        action: role?.action ?? null,
        walk: isWalking ? 1 : 0,
        look: { x: isNapping ? 0 : side * 0.6, y: 0 },
        petted: petted || (role?.petted ?? false),
        cheering: mood.cheering || (role?.cheering ?? false),
        still: mood.still,
      })
      if (isNapping && !mood.still && time > mate.nextZ) {
        mate.nextZ = time + 2.2 + seat * 0.3
        particles.emit('zzz', 1, { x: spot.position.x + 0.4, y: spot.position.y + 1.5, z: spot.position.z + 0.3 }, 0.1)
      }
    }
  }

  private get shown(): readonly Mate[] {
    return this.wanted.slice(0, this.limit)
  }

  private sendAway(): void {
    for (const [species, { pet, spot }] of this.seated) {
      if (this.shown.some((mate) => mate.species === species)) continue
      pet.dispose()
      spot.removeFromParent()
      this.seated.delete(species)
    }
  }

  private seat(mate: Mate): void {
    const taken = new Set([...this.seated.values()].map(({ seat }) => seat))
    const seat = MATE_SPOTS.findIndex((_, i) => !taken.has(i))
    const [x, z] = MATE_SPOTS[seat]!
    const pet = new PetModel(mate.species, this.quality, true)
    pet.wear(mate.outfit)
    const spot = new Group()
    spot.position.set(x, groundHeight(x, z) + 0.05, z)
    spot.scale.setScalar(0.001)
    spot.add(pet.root)
    this.root.add(spot)
    spot.visible = !this.choir || seat < CHOIR_SEATS.length
    this.seated.set(mate.species, { mate, pet, spot, seat, isAwake: false, entrance: 0, pettedUntil: 0, nextZ: 0 })
  }
}
