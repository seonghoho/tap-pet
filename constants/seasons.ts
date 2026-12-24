import type { DecorId, PetOutfitId, SeasonEventId } from '~/types/pet'

export type SeasonEvent = {
  id: SeasonEventId
  // First and last day, as [month, day] in the visitor's own calendar, or a holiday that moves
  // every year with the days before and after it.
  when: { from: [number, number], to: [number, number] } | { holiday: Record<number, [number, number]>, before: number, after: number }
  decor: DecorId
  outfit: PetOutfitId
  // How the island looks meanwhile, unless its owner chose a season of their own.
  mood?: DecorId
}

// One care a day earns one stamp. Few enough that nobody has to come every day.
export const SEASON_STAMPS = 5
export const DECOR_STAMP = 3
// For a gift someone already has from another year.
export const SEASON_COINS = 150

// The lunar holidays by the Korean calendar; tests/pet-season.test.ts checks them. Add years
// before the table runs out: the event simply does not open in a year that is missing.
const SEOLLAL: Record<number, [number, number]> = { 2027: [2, 7], 2028: [1, 27], 2029: [2, 13], 2030: [2, 3], 2031: [1, 23] }
const CHUSEOK: Record<number, [number, number]> = { 2027: [9, 15], 2028: [10, 3], 2029: [9, 22], 2030: [9, 12], 2031: [10, 1] }

export const SEASON_EVENTS: readonly SeasonEvent[] = [
  { id: 'seollal', when: { holiday: SEOLLAL, before: 10, after: 4 }, decor: 'garden-tteokguk', outfit: 'gat', mood: 'season-snow' },
  { id: 'blossom', when: { from: [3, 20], to: [4, 20] }, decor: 'garden-tulips', outfit: 'flower-crown', mood: 'season-blossom' },
  { id: 'summer', when: { from: [7, 15], to: [8, 20] }, decor: 'garden-watermelon', outfit: 'straw-hat' },
  { id: 'chuseok', when: { holiday: CHUSEOK, before: 10, after: 4 }, decor: 'sky-moon', outfit: 'saekdong' },
  { id: 'harvest', when: { from: [10, 10], to: [11, 10] }, decor: 'yard-pumpkins', outfit: 'pumpkin-hat', mood: 'season-autumn' },
  { id: 'christmas', when: { from: [12, 1], to: [12, 31] }, decor: 'yard-tree', outfit: 'santa-hat', mood: 'season-snow' },
]

export const SEASON_OUTFITS: readonly PetOutfitId[] = SEASON_EVENTS.map((event) => event.outfit)
