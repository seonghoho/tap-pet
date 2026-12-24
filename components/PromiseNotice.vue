<script setup lang="ts">
import { computed } from 'vue'
import type { PromisedGift } from '~/utils/petPromise'

// Today it says what tomorrow brings; from tomorrow on it hands it over.
const props = defineProps<{ gift: PromisedGift, isReady: boolean }>()
const emit = defineEmits<{ open: [], dismiss: [] }>()
const { messages } = useLocale()
const copy = computed(() => messages.value.promise)
const item = computed(() =>
  'decor' in props.gift ? messages.value.island.items[props.gift.decor] : copy.value.coins.replace('{coins}', String(props.gift.coins)),
)
const picture = computed(() => ('decor' in props.gift ? `/ui/decor/${props.gift.decor}.webp` : '/ui/coin.webp'))
</script>

<template>
  <section class="notice gift-notice" aria-labelledby="promise-title">
    <img :class="{ photo: !isReady && 'decor' in gift }" :src="isReady ? '/ui/gift.webp' : picture" alt="">
    <div>
      <strong id="promise-title">{{ (isReady ? copy.readyTitle : copy.title).replace('{item}', item) }}</strong>
      <p>{{ (isReady ? copy.readyBody : copy.body).replace('{item}', item) }}</p>
    </div>
    <button v-if="isReady" class="button button--main button--small" type="button" @click="emit('open')">{{ messages.welcome.giftOpen }}</button>
    <button v-else class="button button--small" type="button" @click="emit('dismiss')">{{ copy.ok }}</button>
  </section>
</template>
