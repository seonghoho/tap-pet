<script setup lang="ts">
import { computed } from 'vue'
import { DAILY_GOAL_REWARD_AFFINITY_EXP, DAILY_GOAL_REWARD_EXP } from '~/constants/pet'
import type { PetDailyGoalRewardFeedback, PetDailyGoalState } from '~/types/pet'

const props = defineProps<{
  goal: PetDailyGoalState
  feedback: PetDailyGoalRewardFeedback | null
  streak: { current: number, best: number, caredToday: boolean } | null
}>()

const emit = defineEmits<{
  claim: []
}>()

const { messages } = useLocale()
const isComplete = computed(() => props.goal.completedAt !== null)
const isClaimed = computed(() => props.goal.claimedAt !== null)
const rewards = computed(() => fill(messages.value.dailyGoal.rewards, DAILY_GOAL_REWARD_EXP, DAILY_GOAL_REWARD_AFFINITY_EXP))
const feedbackText = computed(() =>
  props.feedback ? fill(messages.value.dailyGoal.rewardFeedback, props.feedback.gainedExp, props.feedback.gainedAffinityExp) : '',
)
const streakTitle = computed(() => {
  const copy = messages.value.streak
  if (!props.streak?.current) return copy.start
  if (!props.streak.caredToday) return copy.keepGoing.replace('{next}', String(props.streak.current + 1))

  return copy.days.replace('{days}', String(props.streak.current))
})
// The week fills up one flame at a time.
const week = computed(() => {
  const current = props.streak?.current ?? 0

  return Array.from({ length: 7 }, (_, index) => index < (current === 0 ? 0 : ((current - 1) % 7) + 1))
})

function fill(template: string, exp: number, affinity: number): string {
  return template.replace('{exp}', String(exp)).replace('{affinity}', String(affinity))
}
</script>

<template>
  <section class="card card--goal" aria-labelledby="goal-title">
    <h3 id="goal-title">{{ messages.dailyGoal.title }}</h3>
    <p>{{ messages.dailyGoal.description }}</p>
    <strong class="card__reward">{{ rewards }}</strong>
    <button v-if="isComplete && !isClaimed" class="button button--main" type="button" @click="emit('claim')">
      {{ messages.dailyGoal.claim }}
    </button>
    <p v-else-if="isClaimed" class="card__done">{{ messages.dailyGoal.claimed }}</p>
    <p v-else class="card__done">{{ messages.dailyGoal.progress.replace('{current}', String(goal.progress)).replace('{required}', '1') }}</p>
    <p v-if="feedbackText" class="card__done" role="status">{{ feedbackText }}</p>
  </section>

  <section class="card" aria-labelledby="streak-title">
    <h3 id="streak-title">{{ streakTitle }}</h3>
    <div class="week" aria-hidden="true">
      <img v-for="(lit, index) in week" :key="index" :class="{ 'week__off': !lit }" src="/ui/flame.webp" alt="">
    </div>
    <p v-if="streak && streak.best > 1">{{ messages.streak.best.replace('{best}', String(streak.best)) }}</p>
  </section>
</template>
