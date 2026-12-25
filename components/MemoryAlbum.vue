<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { SEASON_EVENTS } from '~/constants/seasons'
import type { PetMemory, PetPersonality, PetSpecies } from '~/types/pet'
import { MOST_PHOTOS } from '~/composables/useIslandPhotos'
import type { IslandView } from '~/utils/shareLink'
import { countDaysTogether, getNextMemoryLevel } from '~/utils/petMemory'

// The special days so far, newest first, each as a small photograph.
const PICTURES: Record<PetMemory['kind'], string> = { met: 'heart', nature: 'grow', level: 'star', streak: 'flame', season: 'gift' }

const props = defineProps<{
  memories: readonly PetMemory[]
  species: PetSpecies
  level: number
  // What everyone who lives here is called now.
  names: Partial<Record<PetSpecies, string>>
  island: IslandView
  // False where there is no 3D island to photograph.
  canPhotograph: boolean
}>()

const emit = defineEmits<{
  camera: []
}>()

const { locale, messages } = useLocale()
const { photos, load, remove } = useIslandPhotos()
const openId = ref<number | null>(null)
const opened = computed(() => photos.value.find(({ id }) => id === openId.value) ?? null)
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

onMounted(() => {
  void load()
  trackEvent('album_opened', { memories: props.memories.length })
})

async function removeOpened(): Promise<void> {
  if (openId.value !== null) await remove(openId.value)
  openId.value = null
}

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
  <button v-if="canPhotograph" class="button album__camera" type="button" @click="emit('camera')">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4Z" /><circle cx="12" cy="13" r="3.4" /></svg>
    {{ messages.photo.open }}
  </button>
  <section v-if="photos.length" class="decor" :aria-label="messages.photo.mine">
    <h3>{{ messages.photo.mine }} {{ photos.length }}/{{ MOST_PHOTOS }}</h3>
    <div class="decor__row">
      <button v-for="photo in photos" :key="photo.id" class="album__photo" type="button" :aria-label="messages.photo.show.replace('{date}', dates.format(new Date(photo.on)))" @click="openId = photo.id">
        <img :src="photo.url" alt="">
      </button>
    </div>
    <p class="album__note">{{ messages.photo.here }}</p>
  </section>
  <PhotoSheet v-if="opened" :blob="opened.blob" :url="opened.url" :island="island" source="album" can-remove @close="openId = null" @remove="removeOpened" />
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
