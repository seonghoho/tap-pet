<script setup lang="ts">
import { computed } from 'vue'
import { DECOR, DECOR_SLOTS } from '~/constants/island'
import { DECOR_STAMP } from '~/constants/seasons'
import type { DecorId, PetIsland, SeasonEventId } from '~/types/pet'

// Things for the island, bought with coins. Tapping one shows it on the island at once.
const props = defineProps<{
  island: PetIsland
  // The item being looked at but not bought yet.
  trying: DecorId | null
  // The season event going on, if any: its gift is on show until it is earned.
  event: SeasonEventId | null
}>()

const emit = defineEmits<{
  try: [id: DecorId | null]
  buy: [id: DecorId]
  toggle: [id: DecorId]
}>()

const { messages } = useLocale()
const copy = computed(() => messages.value.island)
const groups = computed(() =>
  DECOR_SLOTS.map((slot) => ({
    slot,
    items: DECOR.filter((decor) => decor.slot === slot && (!decor.event || decor.event === props.event || props.island.owned.includes(decor.id))).map((decor) => {
      const isOwned = props.island.owned.includes(decor.id)

      return {
        ...decor,
        isOwned,
        isOut: isOwned && props.island.placed[slot] === decor.id,
        isShown: props.trying === decor.id || (props.island.placed[slot] === decor.id && !isTryingIn(slot)),
      }
    }),
  })),
)
const offer = computed(() => {
  const decor = DECOR.find((item) => item.id === props.trying)
  if (!decor) return null

  return { ...decor, name: copy.value.items[decor.id], missing: Math.max(0, decor.price - props.island.coins) }
})

function isTryingIn(slot: string): boolean {
  return DECOR.some((decor) => decor.id === props.trying && decor.slot === slot)
}

function choose(id: DecorId, isOwned: boolean): void {
  if (isOwned) emit('toggle', id)
  else emit('try', props.trying === id ? null : id)
}
</script>

<template>
  <p v-if="!offer" class="closet__hint">{{ copy.hint }}</p>
  <div v-else class="offer" role="status">
    <strong>{{ offer.name }}</strong>
    <span v-if="offer.event">{{ messages.season.locked.replace('{count}', String(DECOR_STAMP)) }}</span>
    <span v-else-if="offer.streak">{{ messages.streak.locked.replace('{days}', String(offer.streak)) }}</span>
    <button v-else-if="offer.missing === 0" class="button button--main button--small offer__buy" type="button" @click="emit('buy', offer.id)">
      <img src="/ui/coin.webp" alt="">{{ copy.buy.replace('{price}', String(offer.price)) }}
    </button>
    <span v-else>{{ copy.missing.replace('{coins}', String(offer.missing)) }}</span>
  </div>

  <section v-for="group in groups" :key="group.slot" class="decor" :aria-label="copy.slots[group.slot]">
    <h3>{{ copy.slots[group.slot] }}</h3>
    <div class="decor__row">
      <button
        v-for="item in group.items"
        :key="item.id"
        class="closet__item"
        type="button"
        :aria-pressed="item.isShown"
        @click="choose(item.id, item.isOwned)"
      >
        <img class="photo" :src="`/ui/decor/${item.id}.webp`" alt="">
        <span>{{ copy.items[item.id] }}</span>
        <small v-if="item.isOwned">{{ item.isOut ? copy.out : copy.stored }}</small>
        <small v-else-if="item.event">{{ messages.season.price.replace('{count}', String(DECOR_STAMP)) }}</small>
        <small v-else-if="item.streak">{{ messages.streak.price.replace('{days}', String(item.streak)) }}</small>
        <small v-else class="price"><img src="/ui/coin.webp" alt="">{{ item.price }}</small>
      </button>
    </div>
  </section>
</template>
