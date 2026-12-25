<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { SEASON_STAMPS } from '~/constants/seasons'
import type { PetGift, PetMemory, PetOutfitId, PetSeasonGift, PetSpecies } from '~/types/pet'
import { getLocalDateKey } from '~/utils/petDailyGoal'
import type { Household } from '~/utils/shareLink'

// A happy moment (level up, streak milestone): the pet cheers on the island while this
// card says why, with the one button that matters right then: show a friend.

export type Celebration =
  | { kind: 'level', level: number, unlockNames: string[], coins: number }
  | { kind: 'streak', days: number, gift?: PetGift, isStored?: boolean }
  | { kind: 'season', stamps: number, gift: PetSeasonGift }
  | { kind: 'friend', count: number, total: number }

const props = defineProps<{
  celebration: Celebration
  species: PetSpecies
  name: string
  level: number
  streakDays: number
  outfit?: PetOutfitId | null
  memories?: readonly PetMemory[]
  // Everyone who lives here, for the card about a new friend.
  household?: Household
}>()

const emit = defineEmits<{
  close: []
}>()

const { messages } = useLocale()
const closeButton = ref<HTMLButtonElement | null>(null)

// Whether this very moment went into the album: a streak reached again does not.
const isRemembered = computed(() => {
  const { celebration, memories = [] } = props
  const value = celebration.kind === 'level' ? celebration.level : celebration.kind === 'streak' ? celebration.days : undefined
  const kind = celebration.kind === 'friend' ? 'met' : celebration.kind
  const today = getLocalDateKey()

  if (celebration.kind === 'season' && celebration.stamps < SEASON_STAMPS) return false

  return memories.some((memory) => memory.on === today && memory.kind === kind && (value === undefined || memory.value === value))
})

const copy = computed(() => {
  const c = messages.value.celebration
  if (props.celebration.kind === 'level') {
    return {
      title: c.levelTitle.replace('{level}', String(props.celebration.level)),
      body: c.levelBody.replace('{name}', props.name),
      highlight: c.shareLevel.replace('{level}', String(props.celebration.level)),
      unlocked: [
        ...props.celebration.unlockNames.map((item) => c.unlocked.replace('{item}', item)),
        c.coins.replace('{coins}', String(props.celebration.coins)),
      ],
    }
  }

  if (props.celebration.kind === 'friend') {
    const { friends } = messages.value
    const { count, total } = props.celebration
    const tally = friends.count.replace('{count}', String(count)).replace('{total}', String(total))

    return {
      title: friends.metTitle.replace('{name}', props.name),
      body: count === total ? friends.metAll : friends.metBody,
      highlight: tally,
      unlocked: [tally],
    }
  }

  if (props.celebration.kind === 'season') {
    const { season } = messages.value
    const item = giftName(props.celebration.gift)

    return {
      title: season.giftTitle,
      body: season.giftBody.replace('{name}', props.name).replace('{count}', String(props.celebration.stamps)),
      highlight: item,
      unlocked: [season.gift.replace('{item}', item)],
    }
  }

  const { gift } = props.celebration

  return {
    title: c.streakTitle.replace('{days}', String(props.celebration.days)),
    body: c.streakBody.replace('{name}', props.name),
    highlight: c.shareStreak.replace('{days}', String(props.celebration.days)),
    unlocked: gift
      ? [gift.kind === 'coins' ? giftName(gift) : messages.value.season.gift.replace('{item}', giftName(gift)), ...(props.celebration.isStored ? [messages.value.streak.stored] : [])]
      : [],
  }
})

const medal = computed(() => {
  const { celebration } = props
  if (celebration.kind === 'streak' && celebration.gift?.kind === 'decor') return `/ui/decor/${celebration.gift.decor}.webp`
  if (celebration.kind === 'friend') return `/pets/${props.species}.webp`
  if (celebration.kind !== 'season') return `/ui/${celebration.kind === 'level' ? 'grow' : 'flame'}.webp`
  if (celebration.gift.kind === 'outfit') return `/pets/dressed/${props.species}-${celebration.gift.outfit}.webp`

  return celebration.gift.kind === 'decor' ? `/ui/decor/${celebration.gift.decor}.webp` : '/ui/coin.webp'
})

function giftName(gift: PetSeasonGift): string {
  if (gift.kind === 'decor') return messages.value.island.items[gift.decor]
  if (gift.kind === 'outfit') return messages.value.shop.outfits[gift.outfit]

  return messages.value.celebration.coins.replace('{coins}', String(gift.coins))
}

// Confetti pieces: fixed layout so it looks the same every time (and in screenshots).
const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `${(i % 6) * 90}ms`,
  color: ['#ff6f91', '#ffcb2e', '#5cc6ff', '#7ddc86', '#b79cff'][i % 5],
  rotate: `${(i * 47) % 360}deg`,
  round: i % 3 === 0,
}))

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  void nextTick(() => closeButton.value?.focus())
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="celebration" role="dialog" aria-modal="true" aria-labelledby="celebration-title" @click.self="emit('close')">
    <div class="celebration__card">
      <div class="celebration__confetti" aria-hidden="true">
        <span
          v-for="(piece, index) in CONFETTI"
          :key="index"
          :class="{ 'celebration__confetti-piece--round': piece.round }"
          class="celebration__confetti-piece"
          :style="{ left: piece.left, animationDelay: piece.delay, background: piece.color, rotate: piece.rotate }"
        />
      </div>
      <img class="celebration__medal" :src="medal" alt="">

      <h2 id="celebration-title" class="celebration__title">{{ copy.title }}</h2>
      <p class="celebration__body">{{ copy.body }}</p>
      <p v-for="line in copy.unlocked" :key="line" class="celebration__unlock">{{ line }}</p>
      <p v-if="isRemembered" class="celebration__album">{{ messages.album.kept }}</p>

      <div class="celebration__actions">
        <ShareCardButton
          :species="species"
          :name="name"
          :level="level"
          :streak-days="streakDays"
          :outfit="outfit"
          :highlight="copy.highlight"
          :household="celebration.kind === 'friend' ? household : undefined"
          source="celebration"
          :label="messages.celebration.share"
          primary
        />
        <button ref="closeButton" class="button celebration__close" type="button" @click="emit('close')">
          {{ messages.celebration.close }}
        </button>
      </div>
    </div>
  </div>
</template>
