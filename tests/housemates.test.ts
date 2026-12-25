import { Ray, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import type { Particles } from '~/game/effects'
import { Housemates, MATE_SPOTS, type Mate } from '~/game/housemates'

// Eyes are painted on a canvas, which this environment does not have.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true })
vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })

const particles = { emit: vi.fn() } as unknown as Particles
const now = async () => {}
const mates = (...species: Mate['species'][]): Mate[] => species.map((one) => ({ species: one, outfit: null }))
const aimAt = (seat: number) => new Ray(new Vector3(MATE_SPOTS[seat]![0], 5, MATE_SPOTS[seat]![1]), new Vector3(0, -1, 0))

describe('resting friends on the island', () => {
  it('seats newcomers, and keeps everyone else where they were', async () => {
    const island = new Housemates('low')
    await island.invite(mates('cat', 'dog'), now)
    const [cat, dog] = island.root.children
    expect(island.count).toBe(2)

    // The cat goes out to play; the friend who was out takes the empty seat.
    await island.invite(mates('dog', 'rabbit'), now)
    expect(island.root.children).toContain(dog)
    expect(island.root.children).not.toContain(cat)
    expect(island.root.children[1]!.position.x).toBe(MATE_SPOTS[0]![0])
  })

  it('follows the latest call when two overlap', async () => {
    const island = new Housemates('low')
    await Promise.all([island.invite(mates('cat', 'dog'), now), island.invite(mates('penguin'), now)])
    expect(island.count).toBe(1)
  })

  it('seats fewer friends on slow machines', async () => {
    const island = new Housemates('low')
    await island.invite(mates('cat', 'dog', 'rabbit'), now)
    island.setLimit(1)
    expect(island.count).toBe(1)
    await island.invite(mates('dog', 'cat', 'rabbit'), now)
    expect(island.count).toBe(1)
  })

  it('feels a stroke only where a friend sits, and not while they are away', async () => {
    const island = new Housemates('low')
    await island.invite(mates('cat'), now)
    expect(island.stroke(aimAt(0), 0, particles)).toBe(true)
    expect(particles.emit).toHaveBeenCalledWith('heart', expect.any(Number), expect.anything(), expect.any(Number))
    expect(island.stroke(aimAt(1), 0, particles)).toBe(false)
    island.root.visible = false
    expect(island.stroke(aimAt(0), 0, particles)).toBe(false)
  })
})
