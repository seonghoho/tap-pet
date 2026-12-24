<script setup lang="ts">
import { WELCOME_COINS } from '~/utils/petWelcome'

const emit = defineEmits<{ open: [] }>()
const { messages } = useLocale()
</script>

<template>
  <section class="notice welcome-gift" aria-labelledby="welcome-gift-title">
    <img src="/ui/gift.webp" alt="">
    <div>
      <strong id="welcome-gift-title">{{ messages.welcome.giftTitle }}</strong>
      <p>{{ messages.welcome.giftBody.replace('{coins}', String(WELCOME_COINS)) }}</p>
    </div>
    <button class="button button--main button--small" type="button" @click="emit('open')">{{ messages.welcome.giftOpen }}</button>
  </section>
</template>
