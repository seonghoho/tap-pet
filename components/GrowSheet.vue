<script setup lang="ts">
import { computed } from 'vue'
import type { PetOutfitId, PetPersonalityState, PetSpecies } from '~/types/pet'
import { type AffinityProgressInfo, type ProgressInfo, getExperienceMultiplier } from '~/utils/petGrowth'
import { PET_LEVEL_UNLOCKS } from '~/utils/petLevelUnlocks'
import { getPetPersonalityProgress } from '~/utils/petPersonality'

const props = defineProps<{
  species: PetSpecies
  name: string
  level: number
  // The best level of anyone living here: the island keeps those rewards.
  islandLevel: number
  levelProgress: ProgressInfo
  affinityProgress: AffinityProgressInfo
  personality: PetPersonalityState
  streakDays: number
  outfit?: PetOutfitId | null
}>()

const { messages } = useLocale()

const bars = computed(() => {
  const copy = messages.value.sidePanelProgress
  const { level: heart } = props.affinityProgress
  const bonus = getExperienceMultiplier(heart)
  const next = getExperienceMultiplier(heart + 1)

  return [
    {
      id: 'level',
      title: `${messages.value.stats.level} ${props.level}`,
      percent: props.levelProgress.percent,
      detail: copy.levelGoalRemaining
        .replace('{level}', String(props.level + 1))
        .replace('{remaining}', String(props.levelProgress.required - props.levelProgress.current))
        .replace('{exp}', messages.value.stats.exp),
    },
    {
      id: 'affinity',
      title: `${messages.value.stats.affinity} ${heart}`,
      percent: props.affinityProgress.percent,
      detail: (bonus === next ? copy.affinityGoalMaxDetail : copy.affinityGoalDetail)
        .replace('{current}', String(props.affinityProgress.current))
        .replace('{required}', String(props.affinityProgress.required))
        .replace('{currentBonus}', bonus.toFixed(1))
        .replace('{nextBonus}', next.toFixed(1)),
    },
  ]
})

const nature = computed(() => {
  const copy = messages.value.personality
  if (props.personality.personality) return copy.personalities[props.personality.personality]
  const { current, required, remaining } = getPetPersonalityProgress(props.personality)

  return {
    name: copy.formingName,
    detail: copy.formingDetail.replace('{remaining}', String(remaining)),
    bonus: copy.progress.replace('{current}', String(current)).replace('{required}', String(required)),
  }
})

const unlocks = computed(() =>
  PET_LEVEL_UNLOCKS.map((unlock) => ({
    ...messages.value.levelUnlocks.rewards[unlock.id],
    id: unlock.id,
    open: unlock.requiredLevel <= props.islandLevel,
    requirement: messages.value.levelUnlocks.levelRequirement.replace('{level}', String(unlock.requiredLevel)),
  })),
)
</script>

<template>
  <section class="card">
    <div v-for="bar in bars" :key="bar.id" class="progress" :class="`progress--${bar.id}`">
      <h3>{{ bar.title }}</h3>
      <div class="progress__track" aria-hidden="true"><span :style="{ width: `${bar.percent}%` }" /></div>
      <p>{{ bar.detail }}</p>
    </div>
  </section>

  <section class="card card--nature">
    <p>{{ messages.personality.heading }}</p>
    <h3>{{ nature.name }}</h3>
    <p>{{ nature.detail }}</p>
    <strong class="card__reward">{{ nature.bonus }}</strong>
  </section>

  <section class="card">
    <h3>{{ messages.levelUnlocks.heading }}</h3>
    <p>{{ messages.levelUnlocks.description }}</p>
    <ol class="trail">
      <li v-for="unlock in unlocks" :key="unlock.id" :class="{ 'trail__open': unlock.open }">
        <span>{{ unlock.requirement }}</span>
        <div>
          <strong>{{ unlock.name }}</strong>
          <small>{{ unlock.detail }}</small>
        </div>
      </li>
    </ol>
  </section>

  <ShareCardButton :species="species" :name="name" :level="level" :streak-days="streakDays" :outfit="outfit" />
</template>
