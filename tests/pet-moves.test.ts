import { describe, expect, it } from 'vitest'
import { BEAT, HABIT_SECONDS, type Moment, type Pose, signatureMove } from '~/game/moves'
import type { PetSpecies } from '~/types/pet'

const SPECIES: PetSpecies[] = ['cat', 'dog', 'hedgehog', 'rabbit', 'penguin', 'hamster']
const MOMENTS: Moment[] = ['feed', 'play', 'sleep', 'wash', 'petted', 'habit']
const values = (pose: Pose) => Object.values(pose).flat()

describe('signature moves', () => {
  it.each(MOMENTS)('gives every friend its own way to do: %s', (moment) => {
    const seen = SPECIES.map((species) => [0.3, 0.5, 0.7].map((t) => values(signatureMove(species, moment, t)).map((n) => n.toFixed(3)).join()).join('|'))
    expect(new Set(seen).size).toBe(SPECIES.length)
  })

  it('stays within what the body can do', () => {
    for (const species of SPECIES) {
      for (const moment of MOMENTS) {
        for (let t = 0; t < 5; t += 0.02) {
          const pose = signatureMove(species, moment, t)
          expect(values(pose).every(Number.isFinite)).toBe(true)
          expect(pose.hop).toBeGreaterThan(-0.4)
          expect(pose.hop).toBeLessThan(1.2)
          expect(Math.abs(pose.stretch)).toBeLessThan(0.2)
          expect(Math.abs(pose.slide)).toBeLessThan(0.8)
        }
      }
    }
  })

  it('ends habits and play beats back on the ground, facing forwards', () => {
    const upright = (angle: number) => Math.cos(angle)
    for (const species of SPECIES) {
      const habit = signatureMove(species, 'habit', HABIT_SECONDS)
      for (const value of values(habit)) expect(Math.abs(value)).toBeLessThan(0.001)
      // The hamster keeps running until it is told to stop.
      if (species === 'hamster') continue
      const played = signatureMove(species, 'play', BEAT * 0.9999)
      expect(Math.abs(played.hop)).toBeLessThan(0.02)
      expect(upright(played.turn)).toBeGreaterThan(0.99)
      expect(upright(played.flip)).toBeGreaterThan(0.99)
    }
  })
})
