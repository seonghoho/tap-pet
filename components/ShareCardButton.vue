<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PetOutfitId, PetSpecies } from '~/types/pet'
import type { ShareCardInput } from '~/utils/petShareCard'
import { type Challenge, type Household, buildChallengeUrl, buildIslandUrl, buildShareUrl, shareHost } from '~/utils/shareLink'

const props = defineProps<{
  species: PetSpecies
  name: string
  level: number
  streakDays: number
  outfit?: PetOutfitId | null
  // Overrides the pill on the card, e.g. "Reached level 3!" from a celebration.
  highlight?: string
  // Where the share started, for analytics.
  source?: 'panel' | 'celebration' | 'challenge' | 'friends'
  // Turns the card into a dare: the link starts the same mini-game round.
  challenge?: Challenge
  // Puts everyone who lives there on the card; the link opens their island.
  household?: Household
  // Visual variant: the celebration card uses the main button.
  primary?: boolean
  label?: string
}>()

const { messages } = useLocale()
const siteUrl = String(useRuntimeConfig().public.siteUrl || '')
const isOpen = ref(false)

const card = computed<ShareCardInput>(() => {
  const copy = messages.value.shareCard
  const base = { species: props.species, outfit: props.outfit, footer: copy.footer, link: shareHost(siteUrl || window.location.origin) }
  if (props.household) {
    const { island, names, isComplete } = props.household

    return {
      ...base,
      others: island.mates,
      name: copy.groupName.replace('{name}', props.name),
      subtitle: names.join(' · '),
      highlight: isComplete ? copy.groupAll : copy.group.replace('{count}', String(names.length)),
    }
  }

  return {
    ...base,
    name: props.name,
    subtitle: copy.subtitle
      .replace('{species}', messages.value.species[props.species].label)
      .replace('{level}', String(props.level)),
    highlight: props.highlight
      ?? (props.streakDays > 0 ? copy.streak.replace('{days}', String(props.streakDays)) : copy.fresh),
  }
})
const link = computed(() => {
  const origin = siteUrl || window.location.origin

  if (props.household) return buildIslandUrl(origin, props.household.island)

  return props.challenge ? buildChallengeUrl(origin, props.species, props.challenge) : buildShareUrl(origin, props.species)
})
const text = computed(() => props.challenge
  ? messages.value.minigame.dareText.replace('{name}', props.name).replace('{game}', messages.value.minigame.games[props.challenge.game].title).replace('{score}', String(props.challenge.score))
  : props.household
    ? messages.value.shareCard.groupText.replace('{name}', props.name)
    : messages.value.shareCard.text.replace('{name}', props.name))
</script>

<template>
  <div class="share-card">
    <button class="button" :class="{ 'button--main': primary }" type="button" @click="isOpen = true">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 15V4m0 0L8 8m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      {{ label ?? messages.shareCard.button }}
    </button>
    <ShareSheet v-if="isOpen" :card="card" :link="link" :text="text" :source="source ?? 'panel'" @close="isOpen = false" />
  </div>
</template>
