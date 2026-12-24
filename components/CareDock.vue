<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ACTION_COOLDOWN_MS, ACTION_LIMIT_AD_REWARD_USES } from '~/constants/pet'
import type { PetAction, PetActionLimitInfo, PetStats } from '~/types/pet'
import { getFunLevel } from '~/utils/petFun'

// Four big buttons. The ring around each one is the need it fills, so there are no
// separate stat bars to read.
const props = defineProps<{
  stats: PetStats
  lastPlayedAt: number
  cooldowns: Readonly<Record<PetAction, number>>
  activeAction: PetAction | null
  limit: PetActionLimitInfo
  recommended: PetAction | null
  canPlayGame: boolean
  // The very first care: the button to press is lit up.
  isFirst?: boolean
}>()

const emit = defineEmits<{
  action: [action: PetAction]
  recharge: []
  game: []
}>()

const ACTIONS: PetAction[] = ['feed', 'play', 'sleep', 'wash']
const RING = 2 * Math.PI * 45

const { messages } = useLocale()
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now()
  }, 250)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})

const isResting = computed(() => props.limit.remaining <= 0 && props.limit.resetAt > now.value)
const careLeft = computed(() =>
  messages.value.game.careLeft
    .replace('{remaining}', String(props.limit.remaining))
    .replace('{limit}', String(props.limit.limit)),
)
const waitText = computed(() => messages.value.actionLimit.resetHint.replace('{time}', formatTime(props.limit.resetAt - now.value)))

const buttons = computed(() =>
  ACTIONS.map((action) => {
    const need = {
      feed: { label: messages.value.stats.fullness, value: props.stats.fullness },
      play: { label: messages.value.game.fun, value: getFunLevel(props.lastPlayedAt, now.value) },
      sleep: { label: messages.value.stats.energy, value: props.stats.energy },
      wash: { label: messages.value.stats.cleanliness, value: props.stats.cleanliness },
    }[action]
    const wait = Math.max(0, props.cooldowns[action] - now.value)

    return {
      action,
      label: messages.value.actions[action].label,
      need: need.label,
      value: Math.round(need.value),
      low: need.value < 30,
      offset: RING * (1 - need.value / 100),
      wait: wait / ACTION_COOLDOWN_MS[action],
      disabled: wait > 0 || props.activeAction !== null || isResting.value,
      active: props.activeAction === action,
      recommended: !props.activeAction && !isResting.value && props.recommended === action,
    }
  }),
)

function formatTime(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(seconds / 60)
  if (minutes === 0) return messages.value.time.remainingSeconds.replace('{seconds}', String(seconds))

  return messages.value.time.remaining.replace('{minutes}', String(minutes)).replace('{seconds}', String(seconds % 60))
}
</script>

<template>
  <section class="dock" :aria-label="messages.game.menu">
    <div v-if="isResting" class="dock__rest" role="status">
      <div>
        <strong>{{ messages.actionLimit.locked }}</strong>
        <span>{{ waitText }}</span>
      </div>
      <button v-if="limit.canRecharge" class="button button--main button--small" type="button" @click="emit('recharge')">
        {{ messages.actionLimit.rewardAd }} +{{ ACTION_LIMIT_AD_REWARD_USES }}
      </button>
      <button v-else-if="canPlayGame" class="button button--main button--small" type="button" @click="emit('game')">
        {{ messages.minigame.title }}
      </button>
      <small v-else>{{ messages.actionLimit.rechargeUsed }}</small>
    </div>
    <p v-else class="dock__left" :aria-label="careLeft">
      <img src="/ui/heart.webp" alt="">
      <span aria-hidden="true">{{ limit.remaining }}<small>/{{ limit.limit }}</small></span>
    </p>

    <div class="dock__buttons">
      <button
        v-for="button in buttons"
        :key="button.action"
        class="care"
        :class="[`care--${button.action}`, {
          'care--recommended': button.recommended,
          'care--first': isFirst && button.recommended,
          'care--active': button.active,
          'care--low': button.low,
        }]"
        type="button"
        :disabled="button.disabled"
        @click="emit('action', button.action)"
      >
        <span class="care__orb">
          <svg class="care__ring" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="45" />
            <circle class="care__level" cx="50" cy="50" r="45" :stroke-dasharray="RING" :stroke-dashoffset="button.offset" />
          </svg>
          <img :src="`/ui/${button.action}.webp`" alt="">
          <span v-if="button.wait > 0" class="care__wait" :style="{ '--wait': button.wait }" aria-hidden="true" />
        </span>
        <span class="care__label">{{ button.label }}</span>
        <span class="visually-hidden">{{ button.need }} {{ button.value }}</span>
        <span v-if="button.recommended" class="care__tag">{{ messages.actionButtonState.recommended }}</span>
      </button>
    </div>
  </section>
</template>
