<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

// A panel that slides in beside (desktop) or below (phone) the pet, never over it.
defineProps<{
  title: string
  icon: string
}>()

const emit = defineEmits<{
  close: []
}>()

const { messages } = useLocale()
const panel = ref<HTMLElement | null>(null)
let returnFocusTo: HTMLElement | null = null

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  returnFocusTo = document.activeElement as HTMLElement | null
  panel.value?.focus({ preventScroll: true })
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  returnFocusTo?.focus({ preventScroll: true })
})
</script>

<template>
  <section ref="panel" class="sheet" role="dialog" :aria-label="title" tabindex="-1">
    <header class="sheet__header">
      <img :src="`/ui/${icon}.webp`" alt="">
      <h2>{{ title }}</h2>
      <button class="sheet__close" type="button" :aria-label="messages.game.close" @click="emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </header>
    <div class="sheet__body">
      <slot />
    </div>
  </section>
</template>
