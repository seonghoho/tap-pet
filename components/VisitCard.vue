<script setup lang="ts">
import type { IslandView } from '~/utils/shareLink'

// Looking around a friend's island: who lives here, and the way back home.
defineProps<{
  host: IslandView
  // The visitor's own island, when they have one to show in return.
  own: IslandView | null
  // Coins found on this visit; 0 when there was no gift.
  gift: number
}>()

const emit = defineEmits<{ leave: [] }>()
const { messages } = useLocale()
</script>

<template>
  <section class="visit" aria-labelledby="visit-title">
    <h1 id="visit-title">{{ messages.visit.title.replace('{name}', host.name || messages.minigame.someone) }}</h1>
    <p>{{ messages.shareCard.subtitle.replace('{species}', messages.species[host.species].label).replace('{level}', String(host.level)) }}</p>
    <p v-if="host.mates.length">{{ messages.visit.household.replace('{count}', String(host.mates.length + 1)) }}</p>
    <p v-if="gift > 0" class="visit__gift" role="status"><img src="/ui/coin.webp" alt="">{{ messages.visit.gift.replace('{coins}', String(gift)) }}</p>
    <button class="button button--main" type="button" @click="emit('leave')">{{ own ? messages.visit.home : messages.visit.adopt }}</button>
    <IslandShareButton v-if="own" :island="own" :label="messages.visit.reply" source="visit" />
  </section>
</template>
