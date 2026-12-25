<script setup lang="ts">
// Three stars, some of them earned.
defineProps<{ count: number }>()

const { messages } = useLocale()
</script>

<template>
  <span class="snack__stars" role="img" :aria-label="messages.minigame.week.stars.replace('{count}', String(count))">
    <img v-for="i in 3" :key="i" src="/ui/star.webp" alt="" :class="{ 'is-spent': i > count }">
  </span>
</template>
