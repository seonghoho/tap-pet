import type { AppLocale } from '~/types/i18n'
import type { PetSpecies } from '~/types/pet'

// Suggested names, so nobody meets a friend whose name they cannot read.
const PET_NAMES: Record<AppLocale, Record<PetSpecies, string>> = {
  ko: { cat: '몽이', dog: '초코', hedgehog: '밤이', rabbit: '토리', penguin: '펭이', hamster: '콩이' },
  en: { cat: 'Mochi', dog: 'Cocoa', hedgehog: 'Chestnut', rabbit: 'Clover', penguin: 'Pip', hamster: 'Peanut' },
  ja: { cat: 'モチ', dog: 'チョコ', hedgehog: 'クリ', rabbit: 'モモ', penguin: 'ペンタ', hamster: 'マメ' },
}

export function getSuggestedName(species: PetSpecies, locale: AppLocale): string {
  return PET_NAMES[locale][species]
}

export function isSuggestedName(name: string, species: PetSpecies): boolean {
  return Object.values(PET_NAMES).some((names) => names[species] === name)
}
