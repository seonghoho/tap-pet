import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { PetSpecies, PetStatus } from '~/types/pet'
import { SEASON_OUTFITS } from '~/constants/seasons'
import { PACK_OUTFITS } from '~/constants/shop'
import { facePath, petNeedsCare, renderPetIconSvg } from '~/utils/petArt'
import { getPetFace } from '~/utils/petFaces'

const SPECIES: PetSpecies[] = ['cat', 'dog', 'hedgehog', 'rabbit', 'penguin', 'hamster']
const STATUSES: PetStatus[] = ['fine', 'hungry', 'sleepy', 'dirty', 'bored', 'happy', 'excited']

describe('tab icon', () => {
  it('is a self-contained svg for every species and status', () => {
    for (const species of SPECIES) {
      for (const status of STATUSES) {
        const svg = renderPetIconSvg({ species, status, face: getPetFace(species, status) })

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
      expect(renderPetIconSvg({ species: 'dog', status, face: getPetFace('dog', status) }).includes('<circle')).toBe(petNeedsCare(status))
    }
  })

  it('can wear another face, and never a broken picture', () => {
    const face = 'data:image/png;base64,AAAA'

    expect(renderPetIconSvg({ species: 'cat', status: 'happy', face })).toContain(face)
    expect(renderPetIconSvg({ species: 'cat', status: 'happy', face: null })).not.toContain('<image')
  })

  it('has the same faces as files for the website', () => {
    for (const species of SPECIES) {
      for (const status of STATUSES) {
        expect(`data:image/webp;base64,${readFileSync(`public${facePath(species, status)}`, 'base64')}`).toBe(getPetFace(species, status))
      }
    }
  })

  it('has a dressed face for every friend, outfit and feeling', () => {
    for (const species of SPECIES) {
      for (const outfit of [...PACK_OUTFITS, ...SEASON_OUTFITS]) {
        for (const status of ['happy', 'hungry', 'sleepy', 'excited'] as const) {
          const path = facePath(species, status, outfit)
          expect(existsSync(`public${path}`), path).toBe(true)
        }
      }
    }
  })

  it('stays out of the website code as data, where every first visit would wait for it', () => {
    const files = ['app.vue', ...['components', 'composables', 'utils', 'game', 'plugins'].flatMap((folder) => readdirSync(folder).map((name) => `${folder}/${name}`))]
    const carriers = files.filter((file) => /from '~\/utils\/pet(Sprites|Faces)'/.test(readFileSync(file, 'utf8').replace(/^import type .*$/gm, '')))
    expect(carriers).toEqual(['utils/petFaces.ts'])
  })
})
