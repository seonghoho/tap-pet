<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PetOutfitId, PetSpecies } from '~/types/pet'
import { renderShareCard, shareOrDownloadCard } from '~/utils/petShareCard'
import { type Challenge, buildChallengeUrl, buildShareUrl, shareHost } from '~/utils/shareLink'

const props = defineProps<{
  species: PetSpecies
  name: string
  level: number
  streakDays: number
  outfit?: PetOutfitId | null
  // Overrides the pill on the card, e.g. "Reached level 3!" from a celebration.
  highlight?: string
  // Where the share started, for analytics.
  source?: 'panel' | 'celebration' | 'challenge'
  // Turns the card into a dare: the link starts the same mini-game round.
  challenge?: Challenge
  // Visual variant: the celebration card uses the main button.
  primary?: boolean
  label?: string
}>()

const emit = defineEmits<{
  shared: [result: 'shared' | 'downloaded']
}>()

const { messages } = useLocale()
const { copyText } = useClipboard()
const siteUrl = String(useRuntimeConfig().public.siteUrl || '')
const isMaking = ref(false)
const notice = ref('')

const subtitle = computed(() =>
  messages.value.shareCard.subtitle
    .replace('{species}', messages.value.species[props.species].label)
    .replace('{level}', String(props.level)),
)
const highlight = computed(() =>
  props.highlight
    ? props.highlight
    : props.streakDays > 0
    ? messages.value.shareCard.streak.replace('{days}', String(props.streakDays))
    : messages.value.shareCard.fresh,
)

async function share(): Promise<void> {
  if (isMaking.value) return

  isMaking.value = true
  notice.value = ''

  try {
    const origin = siteUrl || window.location.origin
    const shareUrl = props.challenge
      ? buildChallengeUrl(origin, props.species, props.challenge)
      : buildShareUrl(origin, props.species)
    const blob = await renderShareCard({
      species: props.species,
      outfit: props.outfit,
      name: props.name,
      subtitle: subtitle.value,
      highlight: highlight.value,
      footer: messages.value.shareCard.footer,
      link: shareHost(origin),
    })
    const result = await shareOrDownloadCard(
      blob,
      `tab-pet-${props.species}.png`,
      props.challenge
        ? messages.value.minigame.dareText.replace('{name}', props.name).replace('{score}', String(props.challenge.score))
        : messages.value.shareCard.text.replace('{name}', props.name),
      shareUrl,
    )
    // Desktop browsers mostly can't share files, so the image is saved instead.
    // Copy the invite link alongside it so the post has something to click.
    if (result === 'downloaded') {
      const copied = await copyText(shareUrl)
      notice.value = copied ? messages.value.shareCard.savedWithLink : messages.value.shareCard.saved
    } else {
      notice.value = ''
    }
    trackEvent('share_card_created', { result, source: props.source ?? 'panel' })
    emit('shared', result)
  } catch {
    notice.value = messages.value.shareCard.failed
  } finally {
    isMaking.value = false
  }
}
</script>

<template>
  <div class="share-card">
    <button class="button" :class="{ 'button--main': primary }" type="button" :disabled="isMaking" @click="share">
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
      {{ isMaking ? messages.shareCard.making : (label ?? messages.shareCard.button) }}
    </button>
    <small v-if="notice" role="status">{{ notice }}</small>
  </div>
</template>
