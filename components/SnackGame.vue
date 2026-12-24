<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ROUND_SECONDS, type RoundEvent, type SnackRound, createSeed } from '~/game/snackCatch'
import type { PetOutfitId, PetSpecies } from '~/types/pet'
import type { Challenge } from '~/utils/shareLink'

// Thirty seconds of catching snacks: a word before, the numbers during, a dare after.
export type RoundOutcome = { best: number, isBest: boolean, exp: number, affinityExp: number, coins: number }
export type RoundWorld = {
  startRound: (seed: number, onRound: (event: RoundEvent, round: SnackRound) => void) => void
  stopRound: () => void
  steerByKey: (direction: -1 | 0 | 1) => void
  cheer: () => void
}

const props = defineProps<{
  world: RoundWorld
  species: PetSpecies
  name: string
  level: number
  streakDays: number
  outfit?: PetOutfitId | null
  best: number
  challenge?: Challenge | null
  settle: (score: number) => RoundOutcome
}>()

const emit = defineEmits<{
  close: []
  // Says whether a round is running, so the camera can make room for the card.
  running: [isRunning: boolean]
}>()

const { messages } = useLocale()
const { isOn: isSoundOn, setSound, playSound, setTune } = useSound()
const mainButton = ref<HTMLButtonElement | null>(null)
const phase = ref<'intro' | 'play' | 'result'>('intro')
const seed = ref(props.challenge?.seed ?? createSeed())
const score = ref(0)
const combo = ref(0)
const secondsLeft = ref(ROUND_SECONDS)
const countdown = ref('')
const pop = ref<{ id: number, text: string, kind: 'catch' | 'gold' | 'storm' } | null>(null)
const outcome = ref<RoundOutcome | null>(null)
const held = new Set<string>()
let pops = 0
let clock: ReturnType<typeof setInterval> | null = null
let live: SnackRound | null = null

const copy = computed(() => messages.value.minigame)
const rivalName = computed(() => props.challenge?.name || copy.value.someone)
// The dare belongs to one seed; "again" with a fresh seed is just practice.
const rival = computed(() => (props.challenge && props.challenge.seed === seed.value ? props.challenge.score : null))
const isAhead = computed(() => rival.value !== null && score.value > rival.value)
const isLow = computed(() => phase.value === 'play' && secondsLeft.value <= 5)
const resultTitle = computed(() => {
  if (rival.value !== null) {
    if (score.value === rival.value) return copy.value.draw
    return (isAhead.value ? copy.value.won : copy.value.lost).replace('{name}', rivalName.value)
  }

  return outcome.value?.isBest ? copy.value.newBest : copy.value.over
})

watch(phase, (now) => emit('running', now === 'play'))
onMounted(() => {
  document.addEventListener('keydown', onKeyDown)
  document.addEventListener('keyup', onKeyUp)
  mainButton.value?.focus()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeyDown)
  document.removeEventListener('keyup', onKeyUp)
  endRound()
})

function start(source: 'home' | 'challenge' | 'again'): void {
  score.value = 0
  combo.value = 0
  secondsLeft.value = ROUND_SECONDS
  outcome.value = null
  pop.value = null
  phase.value = 'play'
  trackEvent('game_started', { source })
  setTune('round')
  props.world.startRound(seed.value, onRound)
  // The clock only needs to be right to the second; the 3D scene keeps the real time.
  clock = setInterval(() => {
    if (live) secondsLeft.value = Math.min(ROUND_SECONDS, Math.max(0, Math.ceil(ROUND_SECONDS - live.time)))
  }, 100)
}

function onRound(event: RoundEvent, round: SnackRound): void {
  live = round
  score.value = round.score
  combo.value = round.combo
  if (event.type === 'count') {
    countdown.value = String(event.left)
    playSound('count')
  } else if (event.type === 'go') {
    countdown.value = ''
    playSound('go')
  } else if (event.type === 'catch' || event.type === 'gold') {
    showPop(`+${event.points}`, event.type)
    playSound(event.type, event.combo - 1)
  } else if (event.type === 'storm') {
    showPop(copy.value.ouch, 'storm')
    playSound('storm')
  } else if (event.type === 'miss') playSound('miss')
  else if (event.type === 'end') finish()
}

function showPop(text: string, kind: 'catch' | 'gold' | 'storm'): void {
  pops += 1
  pop.value = { id: pops, text, kind }
}

function finish(): void {
  endRound()
  outcome.value = props.settle(score.value)
  phase.value = 'result'
  const rivalResult = rival.value === null ? 'none' : isAhead.value ? 'won' : score.value === rival.value ? 'draw' : 'lost'
  trackEvent('game_finished', { score: score.value, best: outcome.value.isBest, rival: rivalResult })
  if (rivalResult === 'won' || outcome.value.isBest) {
    props.world.cheer()
    playSound('cheer')
  } else playSound('finish')
}

function endRound(): void {
  if (clock) clearInterval(clock)
  clock = null
  live = null
  countdown.value = ''
  held.clear()
  props.world.stopRound()
  setTune('island')
}

// Losing to a friend asks for a rematch on the same rain; otherwise it is a new sky.
function again(): void {
  if (rival.value === null || isAhead.value) seed.value = createSeed()
  start('again')
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    emit('close')
    return
  }
  const direction = directionOf(event.key)
  if (!direction || phase.value !== 'play') return
  event.preventDefault()
  held.delete(event.key)
  held.add(event.key)
  props.world.steerByKey(direction)
}

function onKeyUp(event: KeyboardEvent): void {
  if (!held.delete(event.key) || phase.value !== 'play') return
  const last = [...held].pop()
  props.world.steerByKey(last ? directionOf(last) : 0)
}

function directionOf(key: string): -1 | 0 | 1 {
  if (key === 'ArrowLeft' || key === 'a' || key === 'A') return -1
  if (key === 'ArrowRight' || key === 'd' || key === 'D') return 1

  return 0
}

const points = (value: number) => copy.value.points.replace('{score}', String(value))
</script>

<template>
  <section class="snack" :class="`snack--${phase}`" :role="phase === 'play' ? undefined : 'dialog'" :aria-label="copy.title">
    <div class="snack__tools">
      <button class="snack__tool" type="button" :aria-pressed="isSoundOn" :aria-label="copy.sound" @click="setSound(!isSoundOn)">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor" />
          <path v-if="isSoundOn" d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
          <path v-else d="M16 9.5l5 5m0-5l-5 5" />
        </svg>
      </button>
      <button class="snack__tool" type="button" :aria-label="copy.quit" @click="emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>

    <template v-if="phase === 'play'">
      <div class="snack__board">
        <strong class="snack__score" data-testid="score">{{ score }}</strong>
        <span class="snack__clock" :class="{ 'snack__clock--low': isLow }"><i :style="{ width: `${(secondsLeft / ROUND_SECONDS) * 100}%` }" /></span>
        <span v-if="rival !== null" class="snack__rival" :class="{ 'snack__rival--beaten': isAhead }">
          {{ isAhead ? copy.ahead : copy.target.replace('{name}', rivalName).replace('{score}', String(rival)) }}
        </span>
        <span v-if="combo > 2" :key="combo" class="snack__combo">{{ copy.combo.replace('{count}', String(combo)) }}</span>
      </div>
      <strong v-if="countdown" :key="countdown" class="snack__count" role="status">{{ countdown }}</strong>
      <strong v-if="pop" :key="pop.id" class="snack__pop" :class="`snack__pop--${pop.kind}`" aria-hidden="true">{{ pop.text }}</strong>
    </template>

    <div v-else class="celebration__card snack__card">
      <img class="celebration__medal" src="/ui/star.webp" alt="">
      <template v-if="phase === 'intro'">
        <h2 class="celebration__title">{{ challenge ? copy.dareTitle.replace('{name}', rivalName) : copy.title }}</h2>
        <p v-if="challenge" class="snack__big">{{ points(challenge.score) }}</p>
        <p class="celebration__body">{{ copy.howTo }}</p>
        <p v-if="best > 0" class="celebration__unlock">{{ copy.best }} {{ points(best) }}</p>
        <button ref="mainButton" class="button button--main snack__main" type="button" @click="start(challenge ? 'challenge' : 'home')">{{ copy.start }}</button>
      </template>
      <template v-else-if="outcome">
        <h2 class="celebration__title" role="status">{{ resultTitle }}</h2>
        <p class="snack__big" data-testid="final-score">{{ points(score) }}</p>
        <p class="celebration__body">
          <template v-if="rival !== null">{{ rivalName }} {{ points(rival) }} · </template>{{ copy.best }} {{ points(outcome.best) }}
        </p>
        <p class="celebration__unlock">
          {{ outcome.exp > 0 ? copy.reward.replace('{coins}', String(outcome.coins)).replace('{exp}', String(outcome.exp)).replace('{affinity}', String(outcome.affinityExp)) : copy.noReward }}
        </p>
        <div class="celebration__actions">
          <ShareCardButton
            v-if="score > 0"
            :species="species"
            :name="name"
            :level="level"
            :streak-days="streakDays"
            :outfit="outfit"
            :highlight="copy.shareHighlight.replace('{score}', String(score))"
            :challenge="{ seed, score, name }"
            source="challenge"
            :label="copy.dare"
            primary
          />
          <button class="button" type="button" @click="again">{{ rival !== null && !isAhead ? copy.rematch : copy.again }}</button>
        </div>
      </template>
    </div>
  </section>
</template>
