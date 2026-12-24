<script setup lang="ts">
import { computed } from 'vue'
import { DECOR_STAMP, SEASON_STAMPS } from '~/constants/seasons'
import type { PetSeason, PetSpecies } from '~/types/pet'
import { type ActiveSeason, getSeasonStamps } from '~/utils/petSeason'
import { getLocalDateKey } from '~/utils/petDailyGoal'

// The season event: a stamp for each day with a care, and a gift at two of them.
const props = defineProps<{
  event: ActiveSeason
  season: PetSeason
  species: PetSpecies
}>()

const { messages } = useLocale()
const stamps = computed(() => getSeasonStamps(props.season, props.event))
const isDone = computed(() => stamps.value >= SEASON_STAMPS)
const isStampedToday = computed(() => stamps.value > 0 && props.season.lastStampOn === getLocalDateKey())
const slots = computed(() => Array.from({ length: SEASON_STAMPS }, (_, index) => ({
  number: index + 1,
  isGot: index < stamps.value,
  gift: index + 1 === DECOR_STAMP
    ? { photo: `/ui/decor/${props.event.decor}.webp`, name: messages.value.island.items[props.event.decor] }
    : index + 1 === SEASON_STAMPS
      ? { photo: `/pets/dressed/${props.species}-${props.event.outfit}.webp`, name: messages.value.shop.outfits[props.event.outfit] }
      : null,
})))
const status = computed(() => {
  const copy = messages.value.season
  if (isDone.value) return copy.done

  return isStampedToday.value ? copy.stampedToday : copy.stampNow
})
</script>

<template>
  <section class="card card--season" aria-labelledby="season-title">
    <h3 id="season-title">{{ messages.season.events[event.id].name }}</h3>
    <p>{{ event.daysLeft === 1 ? messages.season.lastDay : messages.season.daysLeft.replace('{days}', String(event.daysLeft)) }}</p>
    <ol class="stamps" :aria-label="messages.season.stamps.replace('{count}', String(stamps)).replace('{total}', String(SEASON_STAMPS))">
      <li v-for="slot in slots" :key="slot.number" class="stamp" :class="{ 'stamp--got': slot.isGot, 'stamp--gift': slot.gift }">
        <span class="stamp__face">
          <img v-if="slot.gift" :src="slot.gift.photo" alt="">
          <svg v-else viewBox="0 0 96 96" aria-hidden="true"><ellipse cx="48" cy="63" rx="24" ry="19" /><ellipse cx="19" cy="42" rx="9" ry="12" /><ellipse cx="37" cy="24" rx="9" ry="13" /><ellipse cx="59" cy="24" rx="9" ry="13" /><ellipse cx="77" cy="42" rx="9" ry="12" /></svg>
        </span>
        <small v-if="slot.gift">{{ slot.gift.name }}</small>
      </li>
    </ol>
    <p class="card__done">{{ status }}</p>
  </section>
</template>
