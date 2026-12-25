import { type ComputedRef, type Ref, computed, nextTick, onMounted, shallowReactive, watch } from 'vue'
import type { PetOutfitId, PetSpecies, PetStatus } from '~/types/pet'
import { facePath, loadFace } from '~/utils/petArt'

type Look = { species: PetSpecies, status: PetStatus, outfit: PetOutfitId | null }

// The friend's face as data, for the tab icon. The one needed now is fetched first; the other
// moods wait for a quiet moment, so an open tab can change its icon even without a network.
const MOODS: readonly PetStatus[] = ['happy', 'hungry', 'sleepy', 'excited']

export function usePetFace(look: ComputedRef<Look>, isQuiet: Ref<boolean>) {
  const faces = shallowReactive(new Map<string, string>())
  const get = ({ species, status, outfit }: Look) => faces.get(facePath(species, status, outfit)) ?? faces.get(facePath(species, status))

  async function fetchFace(path: string, isUrgent: boolean): Promise<boolean> {
    if (faces.has(path)) return true
    try {
      faces.set(path, await loadFace(path, isUrgent ? 'auto' : 'low'))

      return true
    } catch {
      return false
    }
  }

  async function fetchNow(): Promise<void> {
    const { species, status, outfit } = look.value
    // No picture of this outfit to be had: better undressed than without a face.
    if (!await fetchFace(facePath(species, status, outfit), true)) await fetchFace(facePath(species, status), true)
  }

  function fetchRest(): void {
    if (!isQuiet.value) return
    const { species, outfit } = look.value
    for (const mood of MOODS) void fetchFace(facePath(species, mood, outfit), false)
  }

  // The friend is restored while the page mounts, so whose face it is shows a moment later.
  onMounted(async () => {
    await nextTick()
    watch(() => facePath(look.value.species, look.value.status, look.value.outfit), fetchNow, { immediate: true })
    watch(() => [isQuiet.value, look.value.species, look.value.outfit], fetchRest, { immediate: true })
  })

  return computed(() => get(look.value) ?? null)
}
