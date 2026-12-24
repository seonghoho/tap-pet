import type { DecorId, DecorSlot } from '~/types/pet'

export const LEVEL_UP_COINS = 30
export const ROUND_COINS_MAX = 20

export type Decor = { id: DecorId, slot: DecorSlot, price: number }

// Everything the coins can buy, cheapest first in each place. One item shows per place;
// an empty place keeps the island as it always was. A day of play earns roughly 150-180.
export const DECOR: readonly Decor[] = [
  { id: 'garden-picnic', slot: 'garden', price: 100 },
  { id: 'garden-pond', slot: 'garden', price: 240 },
  { id: 'garden-campfire', slot: 'garden', price: 360 },
  { id: 'yard-pinwheel', slot: 'yard', price: 80 },
  { id: 'yard-snowman', slot: 'yard', price: 200 },
  { id: 'yard-tent', slot: 'yard', price: 380 },
  { id: 'roof-mint', slot: 'roof', price: 120 },
  { id: 'roof-lavender', slot: 'roof', price: 120 },
  { id: 'roof-honey', slot: 'roof', price: 160 },
  { id: 'season-blossom', slot: 'season', price: 420 },
  { id: 'season-autumn', slot: 'season', price: 420 },
  { id: 'season-snow', slot: 'season', price: 480 },
  { id: 'sky-balloon', slot: 'sky', price: 280 },
  { id: 'sky-rainbow', slot: 'sky', price: 450 },
  { id: 'sky-whale', slot: 'sky', price: 800 },
]

export const DECOR_SLOTS: readonly DecorSlot[] = ['garden', 'yard', 'roof', 'season', 'sky']
