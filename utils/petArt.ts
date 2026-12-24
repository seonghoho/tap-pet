import type { PetOutfitId, PetSpecies, PetStatus } from '~/types/pet'
import { PET_FACE_SPRITES, type PetFace } from '~/utils/petSprites'

// The tab icon: a photograph of the 3D friend's face (see tools/render-sprites.mjs)
// wrapped in a small SVG that adds the "needs you" dot and the level reward star.

const BADGE = '#ff3d6e'
const STAR = '#ffcb2e'
const NEEDS_CARE: ReadonlySet<PetStatus> = new Set(['hungry', 'sleepy', 'dirty', 'bored'])

const FACE_BY_STATUS: Record<PetStatus, PetFace> = {
  fine: 'calm',
  happy: 'calm',
  excited: 'joy',
  hungry: 'low',
  dirty: 'low',
  bored: 'low',
  sleepy: 'asleep',
}

export function petNeedsCare(status: PetStatus): boolean {
  return NEEDS_CARE.has(status)
}

export function getPetFace(species: PetSpecies, status: PetStatus): string {
  return PET_FACE_SPRITES[species][FACE_BY_STATUS[status]]
}

export function dressedFacePath(species: PetSpecies, outfit: PetOutfitId, status: PetStatus): string {
  return `/pets/faces/${species}-${outfit}-${FACE_BY_STATUS[status]}.webp`
}

// A picture inside an icon may not point elsewhere, so it is carried along as data.
export async function loadDressedFace(species: PetSpecies, outfit: PetOutfitId, status: PetStatus): Promise<string> {
  const response = await fetch(dressedFacePath(species, outfit, status))
  if (!response.ok) throw new Error('No picture of this face.')
  const picture = await response.blob()

  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(picture)
  })
}

export function renderPetIconSvg(input: {
  species: PetSpecies
  status: PetStatus
  accentBoost?: boolean
  // A freshly rendered face to use instead, e.g. one wearing an outfit.
  face?: string | null
}): string {
  const { species, status } = input

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-species="${species}" data-status="${status}">`,
    `<image href="${input.face || getPetFace(species, status)}" width="64" height="64"/>`,
    input.accentBoost
      ? `<path data-unlock="favicon-bright-accent" d="M12 1l3.2 6.9 7.5.9-5.5 5.2 1.4 7.4L12 17.8l-6.6 3.6 1.4-7.4L1.3 8.8l7.5-.9Z" fill="${STAR}" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>`
      : '',
    petNeedsCare(status) ? `<circle cx="52" cy="12" r="10" fill="${BADGE}" stroke="#fff" stroke-width="3"/>` : '',
    '</svg>',
  ].join('')
}
