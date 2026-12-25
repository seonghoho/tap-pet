<script setup lang="ts">
import { computed } from 'vue'
import type { PetGift, PetDailyGoalId, PetDailyGoalRewardFeedback, PetDailyGoalState, PetSeason, PetSpecies } from '~/types/pet'
import type { ActiveSeason } from '~/utils/petSeason'
import type { PromisedGift } from '~/utils/petPromise'
import { ALL_GOALS_BONUS, DAILY_GOALS, GOAL_SCORE, isGoalComplete } from '~/utils/petDailyGoal'

const props = defineProps<{
  goal: PetDailyGoalState
  feedback: PetDailyGoalRewardFeedback | null
  promise: { gift: PromisedGift, isReady: boolean } | null
  streak: { current: number, best: number, caredToday: boolean, next: { gift: PetGift, daysLeft: number } | null } | null
  event: ActiveSeason | null
  season: PetSeason
  species: PetSpecies
}>()

const emit = defineEmits<{
  claim: [id: PetDailyGoalId]
}>()

const { messages } = useLocale()
const goals = computed(() =>
  props.goal.goals.map((goal) => {
    const { required, coins } = DAILY_GOALS[goal.id]

    return {
      id: goal.id,
      title: messages.value.dailyGoal.goals[goal.id].replace('{score}', String(GOAL_SCORE)),
      progress: `${goal.progress}/${required}`,
      percent: (goal.progress / required) * 100,
      coins,
      state: goal.claimedAt !== null ? 'claimed' : isGoalComplete(goal) ? 'ready' : 'open',
    }
  }),
)
const isAllClear = computed(() => goals.value.every((goal) => goal.state === 'claimed'))
const bonus = computed(() => messages.value.dailyGoal.bonus.replace('{coins}', String(ALL_GOALS_BONUS.coins)))
const feedbackText = computed(() =>
  props.feedback
    ? messages.value.dailyGoal[props.feedback.kind === 'late' ? 'late' : 'collected']
        .replace('{coins}', String(props.feedback.coins))
        .replace('{exp}', String(props.feedback.exp))
    : '',
)
const streakTitle = computed(() => {
  const copy = messages.value.streak
  if (!props.streak?.current) return copy.start
  if (!props.streak.caredToday) return copy.keepGoing.replace('{next}', String(props.streak.current + 1))

  return copy.days.replace('{days}', String(props.streak.current))
})
const promiseText = computed(() => {
  const gift = props.promise?.gift
  if (!gift) return ''
  const copy = messages.value.promise

  return copy.title.replace('{item}', 'decor' in gift ? messages.value.island.items[gift.decor] : copy.coins.replace('{coins}', String(gift.coins)))
})
const nextGift = computed(() => {
  const next = props.streak?.next
  if (!next) return null
  const { gift, daysLeft } = next
  const isDecor = gift.kind === 'decor'
  const item = isDecor ? messages.value.island.items[gift.decor] : messages.value.promise.coins.replace('{coins}', String(gift.coins))

  return {
    isDecor,
    picture: isDecor ? `/ui/decor/${gift.decor}.webp` : '/ui/coin.webp',
    text: messages.value.streak[daysLeft === 1 ? 'giftNext' : 'giftIn'].replace('{days}', String(daysLeft)).replace('{item}', item),
  }
})
// The week fills up one flame at a time.
const week = computed(() => {
  const current = props.streak?.current ?? 0

  return Array.from({ length: 7 }, (_, index) => index < (current === 0 ? 0 : ((current - 1) % 7) + 1))
})
</script>

<template>
  <section class="card card--goal" aria-labelledby="goal-title">
    <h3 id="goal-title">{{ isAllClear ? messages.dailyGoal.allClear : messages.dailyGoal.heading }}</h3>
    <ul class="goals">
      <li v-for="item in goals" :key="item.id" class="goal" :class="`goal--${item.state}`">
        <div class="goal__text">
          <strong>{{ item.title }}</strong>
          <div class="progress__track" aria-hidden="true"><span :style="{ width: `${item.percent}%` }" /></div>
          <small>{{ item.progress }}</small>
        </div>
        <button v-if="item.state === 'ready'" class="button button--main button--small goal__side" type="button" :aria-label="`${item.title}: ${messages.dailyGoal.claim}`" @click="emit('claim', item.id)">
          <img src="/ui/coin.webp" alt="">{{ item.coins }}
        </button>
        <span v-else-if="item.state === 'claimed'" class="goal__side goal__side--done">{{ messages.dailyGoal.claimed }}</span>
        <span v-else class="goal__side"><img src="/ui/coin.webp" alt="">{{ item.coins }}</span>
      </li>
    </ul>
    <p>{{ isAllClear ? messages.dailyGoal.tomorrow : bonus }}</p>
    <p v-if="feedbackText" class="card__done" role="status">{{ feedbackText }}</p>
  </section>

  <section v-if="promise && !promise.isReady" class="card">
    <h3>{{ promiseText }}</h3>
  </section>

  <SeasonCard v-if="event" :event="event" :season="season" :species="species" />

  <section class="card" aria-labelledby="streak-title">
    <h3 id="streak-title">{{ streakTitle }}</h3>
    <div class="week" aria-hidden="true">
      <img v-for="(lit, index) in week" :key="index" :class="{ 'week__off': !lit }" src="/ui/flame.webp" alt="">
    </div>
    <p v-if="nextGift" class="streak-gift">
      <img :class="{ photo: nextGift.isDecor }" :src="nextGift.picture" alt="">
      <strong>{{ nextGift.text }}</strong>
    </p>
    <p v-if="streak && streak.best > 1">{{ messages.streak.best.replace('{best}', String(streak.best)) }}</p>
  </section>
</template>
