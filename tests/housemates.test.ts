import { Ray, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import type { Particles } from '~/game/effects'
import { Housemates, MATE_SPOTS, type Mate } from '~/game/housemates'
import { Meeting, SCENE_KINDS } from '~/game/meeting'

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
    expect(island.stroke(aimAt(0), 0, particles)).toBe('cat')
    expect(particles.emit).toHaveBeenCalledWith('heart', expect.any(Number), expect.anything(), expect.any(Number))
    expect(island.stroke(aimAt(1), 0, particles)).toBeNull()
    island.root.visible = false
    expect(island.stroke(aimAt(0), 0, particles)).toBeNull()
  })

  it('sends a guest over, and back to its own place afterwards', async () => {
    const island = new Housemates('low')
    await island.invite(mates('cat', 'dog', 'rabbit', 'penguin', 'hedgehog'), now)
    for (const [seat, guest] of (['cat', 'dog', 'rabbit', 'penguin', 'hedgehog'] as const).entries()) {
      const meeting = new Meeting(guest, island.sideOf(guest)!, 'dance')
      let time = 0
      const run = (seconds: number, visiting: Meeting | null) => {
        for (const end = time + seconds; time < end; time += 0.05) island.update(0.05, time, { night: true, still: false, cheering: false, watchX: 0, meeting: visiting }, particles)
      }
      run(4, meeting)
      expect(island.isAt(guest, meeting.guestAt)).toBe(true)
      run(5, null)
      expect(island.isAt(guest, MATE_SPOTS[seat]!)).toBe(true)
    }
  })
})

describe('a scene between friends', () => {
  it('starts when both are there, and ends by itself', () => {
    for (const kind of SCENE_KINDS) {
      const meeting = new Meeting('cat', -1, kind)
      meeting.step(1, false)
      expect(meeting.isActing).toBe(false)
      meeting.step(0.1, true)
      expect(meeting.isActing).toBe(true)
      expect(Object.values(meeting.host).some(Boolean)).toBe(true)
      for (let i = 0; i < 80; i += 1) meeting.step(0.1, false)
      expect(meeting.isOver).toBe(true)
    }
  })

  it('gives up on a friend who cannot make it', () => {
    const meeting = new Meeting('cat', 1, 'hello')
    for (let i = 0; i < 100; i += 1) meeting.step(0.1, false)
    expect(meeting).toMatchObject({ isActing: false, isOver: true })
  })
})
