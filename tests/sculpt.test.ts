import type { BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { SEASON_OUTFITS } from '~/constants/seasons'
import { PACK_OUTFITS } from '~/constants/shop'
import { createOutfit } from '~/game/outfits'
import { distanceAt, frontSurface, sculpt, type Sculpture } from '~/game/sculpt'
import { SPECIES } from '~/game/species'
import type { PetSpecies } from '~/types/pet'

const ball: Sculpture = { color: '#ffffff', cell: 0.1, blobs: [{ at: [0, 0, 0], r: 0.5 }] }

// In a closed, consistently wound mesh every edge is walked once in each direction.
function openEdges(geometry: BufferGeometry): number {
  const index = geometry.getIndex()!
  const walked = new Map<string, number>()
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    for (let c = 0; c < 3; c += 1) {
      const a = face[c]!
      const b = face[(c + 1) % 3]!
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      walked.set(key, (walked.get(key) ?? 0) + (a < b ? 1 : -1))
    }
  }

  return [...walked.values()].filter((balance) => balance !== 0).length
}

describe('digital clay', () => {
  it('turns a ball recipe into a closed ball facing outwards', () => {
    const geometry = sculpt(ball)
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')

    expect(position.count).toBeGreaterThan(100)
    expect(openEdges(geometry)).toBe(0)
    for (let i = 0; i < position.count; i += 1) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
      expect(Math.abs(Math.hypot(x, y, z) - 0.5)).toBeLessThan(0.05)
      expect(x * normal.getX(i) + y * normal.getY(i) + z * normal.getZ(i)).toBeGreaterThan(0)
    }
  })

  it('carves holes and finds the front of the surface', () => {
    expect(frontSurface(ball.blobs, 0, 0).z).toBeCloseTo(0.5, 2)
    expect(distanceAt([...ball.blobs, { at: [0, 0, 0], r: 0.2, carve: true }], 0, 0, 0)).toBeGreaterThan(0)
  })
})

describe('the six friends', () => {
  it.each(Object.keys(SPECIES) as PetSpecies[])('%s is made of closed, finite meshes and can wear every outfit', (species) => {
    const spec = SPECIES[species]
    const parts = [spec.head, spec.body, spec.arm.sculpture, spec.foot.sculpture, spec.ear?.sculpture, spec.tail?.sculpture]
    for (const part of parts) {
      if (!part) continue
      // A coarser grid keeps the test quick; the recipe is the same.
      const geometry = sculpt({ ...part, cell: 0.06 })
      const values = geometry.getAttribute('position').array

      expect(values.length).toBeGreaterThan(60)
      expect(Array.from(values).every(Number.isFinite)).toBe(true)
      expect(openEdges(geometry)).toBe(0)
    }

    for (const outfit of [...PACK_OUTFITS, ...SEASON_OUTFITS]) {
      const made = createOutfit(outfit, spec, species)
      expect((made.head ?? made.body)!.children.length).toBeGreaterThan(0)
    }
  })
})
