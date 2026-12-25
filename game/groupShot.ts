// The friend who is out with everyone else around it, for cards with the whole household.
import { Group } from 'three'
import type { PetOutfitId, PetSpecies } from '~/types/pet'
import { HAT_HEIGHT } from './outfits'
import { type PetDrive, PetModel, type Quality } from './pet'

export type Sitter = { species: PetSpecies, outfit: PetOutfitId | null }
type Place = readonly [x: number, y: number, z: number]

const SCALE = 0.72
const LEFT: Place = [-1.32, 0, -0.35]
const RIGHT: Place = [1.32, 0, -0.35]
const UPPER_LEFT: Place = [-0.98, 1.3, -1.1]
const UPPER_RIGHT: Place = [0.98, 1.3, -1.1]
const TOP: Place = [0, 2.05, -1.4]
// Who stands where when there are one, two, three… others. The back row stands on something
// nobody sees behind the front one.
const PLACES: readonly (readonly Place[])[] = [
  [],
  [[1.3, 0, -0.35]],
  [LEFT, RIGHT],
  [LEFT, RIGHT, [0, 1.5, -1.1]],
  [LEFT, RIGHT, UPPER_LEFT, UPPER_RIGHT],
  [LEFT, RIGHT, UPPER_LEFT, UPPER_RIGHT, TOP],
]

export class GroupShot {
  readonly root = new Group()
  // Room everyone needs, standing still.
  readonly width: number
  readonly height: number
  private readonly pets: PetModel[]

  constructor(host: Sitter, others: readonly Sitter[], quality: Quality) {
    const places = PLACES[Math.min(others.length, PLACES.length - 1)]!
    // A lone companion stands to one side, so the pair is moved back to the middle.
    const shift = places.length === 1 ? -places[0]![0] / 2 : 0
    this.pets = [host, ...others.slice(0, places.length)].map(({ species, outfit }, index) => {
      const pet = new PetModel(species, quality, index > 0)
      const [x, y, z] = index ? places[index - 1]! : [0, 0, 0]
      pet.wear(outfit)
      const spot = new Group()
      spot.position.set(x + shift, y, z)
      spot.rotation.y = -x * 0.12
      if (index) spot.scale.setScalar(SCALE)
      spot.add(pet.root)
      this.root.add(spot)

      return pet
    })
    const tops = [host, ...others.slice(0, places.length)].map((sitter, index) => {
      const own = 2.5 + (sitter.species === 'rabbit' ? 0.7 : 0) + (sitter.outfit ? HAT_HEIGHT[sitter.outfit] ?? 0 : 0)

      return index ? places[index - 1]![1] + own * SCALE : own
    })
    this.height = Math.max(...tops)
    this.width = places.length > 1 ? 4.5 : places.length ? 3.5 : 2.4
  }

  // Everyone does the same thing, each in its own way and not quite in step.
  update(dt: number, time: number, drive: PetDrive): void {
    for (const [index, pet] of this.pets.entries()) pet.update(dt, time + index * 0.13, drive)
  }

  dispose(): void {
    for (const pet of this.pets) pet.dispose()
  }
}
