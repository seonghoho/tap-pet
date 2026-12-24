<script setup lang="ts">
import type { ActiveSeason } from '~/utils/petSeason'

defineProps<{ event: ActiveSeason }>()
const emit = defineEmits<{ open: [], dismiss: [] }>()
const { messages } = useLocale()
</script>

<template>
  <section class="notice season-notice" aria-labelledby="season-notice-title">
    <strong id="season-notice-title">{{ messages.season.events[event.id].greeting }}</strong>
    <p>{{ messages.season.body.replace('{item}', messages.shop.outfits[event.outfit]) }}</p>
    <div class="notice__actions">
      <button class="button button--main button--small" type="button" @click="emit('open')">{{ messages.season.open }}</button>
      <button class="button button--small" type="button" @click="emit('dismiss')">{{ messages.install.later }}</button>
    </div>
  </section>
</template>
