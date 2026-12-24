import { describe, expect, it } from 'vitest'
import type { PetSpecies, PetStatus } from '~/types/pet'
import { getPetFace, petNeedsCare, renderPetIconSvg } from '~/utils/petArt'

const SPECIES: PetSpecies[] = ['cat', 'dog', 'hedgehog', 'rabbit', 'penguin', 'hamster']
const STATUSES: PetStatus[] = ['fine', 'hungry', 'sleepy', 'dirty', 'bored', 'happy', 'excited']

describe('tab icon', () => {
  it('is a self-contained svg for every species and status', () => {
    for (const species of SPECIES) {
      for (const status of STATUSES) {
        const svg = renderPetIconSvg({ species, status })

        expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[\s\S]*<\/svg>$/)
        // Browsers refuse to load outside files from a favicon, so the picture must be inline.
        expect(svg).toContain('href="data:image/')
        expect(svg).not.toMatch(/href="(?!data:)/)
      }
    }
  })

  it('gives every species its own face, and a different one when it needs something', () => {
    expect(new Set(SPECIES.map((species) => getPetFace(species, 'happy'))).size).toBe(SPECIES.length)
    for (const species of SPECIES) {
      expect(getPetFace(species, 'hungry')).not.toBe(getPetFace(species, 'happy'))
      expect(getPetFace(species, 'sleepy')).not.toBe(getPetFace(species, 'hungry'))
    }
  })

  it('shows the dot only when the pet needs care', () => {
    for (const status of STATUSES) {
      expect(renderPetIconSvg({ species: 'dog', status }).includes('<circle')).toBe(petNeedsCare(status))
    }
  })

  it('can wear a face photographed in the browser, and falls back without one', () => {
    const face = 'data:image/png;base64,AAAA'

    expect(renderPetIconSvg({ species: 'cat', status: 'happy', face })).toContain(face)
    expect(renderPetIconSvg({ species: 'cat', status: 'happy', face: null })).toContain(getPetFace('cat', 'happy'))
  })
})
