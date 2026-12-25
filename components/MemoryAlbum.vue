<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { SEASON_EVENTS } from '~/constants/seasons'
import type { PetMemory, PetPersonality, PetSpecies } from '~/types/pet'
import { countDaysTogether, getNextMemoryLevel } from '~/utils/petMemory'

// The special days so far, newest first, each as a small photograph.
const PICTURES: Record<PetMemory['kind'], string> = { met: 'heart', nature: 'grow', level: 'star', streak: 'flame', season: 'gift' }

const props = defineProps<{
  memories: readonly PetMemory[]
  species: PetSpecies
  level: number
  // What everyone who lives here is called now.
  names: Partial<Record<PetSpecies, string>>
}>()

const { locale, messages } = useLocale()
const copy = computed(() => messages.value.album)
const days = computed(() => countDaysTogether(props.memories, Date.now()))
const dates = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }))
const nextLevel = computed(() => getNextMemoryLevel(props.level))
const pages = computed(() => props.memories.map((memory, index) => ({
  key: index,
  kind: memory.kind,
  photo: memory.outfit ? `/pets/dressed/${memory.species}-${memory.outfit}.webp` : `/pets/${memory.species}.webp`,
  title: titleOf(memory),
  on: memory.on,
  date: dates.value.format(new Date(memory.on)),
})).reverse())

onMounted(() => trackEvent('album_opened', { memories: props.memories.length }))

function titleOf({ kind, species, value }: PetMemory): string {
  const name = props.names[species] ?? messages.value.species[species].label
  if (kind === 'nature') return copy.value.nature.replace('{name}', name).replace('{nature}', messages.value.personality.personalities[value as PetPersonality].name)
  if (kind === 'season') {
    const event = SEASON_EVENTS.find(({ id }) => String(value).startsWith(`${id}-`))

    return copy.value.season.replace('{season}', event ? messages.value.season.events[event.id].name : '')
  }

  return copy.value[kind].replace('{name}', name).replace('{value}', String(value))
}
</script>

<template>
  <p class="closet__hint">{{ days ? copy.days.replace('{days}', String(days)) : copy.hint }}</p>
  <ol class="album" :aria-label="copy.title">
    <li class="album__page album__page--next">
      <img class="photo" :src="`/pets/${species}.webp`" alt="">
      <strong>{{ copy.next.replace('{level}', String(nextLevel)) }}</strong>
      <small>{{ copy.nextHint }}</small>
    </li>
    <li v-for="page in pages" :key="page.key" class="album__page" :class="`album__page--${page.kind}`">
      <img class="photo" :src="page.photo" alt="" loading="lazy">
      <img class="album__mark" :src="`/ui/${PICTURES[page.kind]}.webp`" alt="">
      <strong>{{ page.title }}</strong>
      <time :datetime="page.on">{{ page.date }}</time>
    </li>
  </ol>
</template>
