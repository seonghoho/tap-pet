import type { PetSpecies, PetStatus } from '~/types/pet'
import { FACE_BY_STATUS } from '~/utils/petArt'
import { PET_FACE_SPRITES } from '~/utils/petSprites'

// The faces as part of the code, for the extension: its toolbar icon is drawn without a page.
// The website loads the same pictures as files instead (composables/usePetFace.ts), because
// they would be a third of what a first visit waits for.
export function getPetFace(species: PetSpecies, status: PetStatus): string {
  return PET_FACE_SPRITES[species][FACE_BY_STATUS[status]]
}
