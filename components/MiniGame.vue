<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { GAME_IDS, type GameId, type RoundEvent, type RoundView, createSeed } from '~/game/round'
import { SINGERS, SONG_LIVES } from '~/game/copySong'
import { LIVES } from '~/game/jumpRope'
import type { PetOutfitId, PetSpecies } from '~/types/pet'
import type { WeekResult } from '~/utils/gameRecord'
import type { Challenge } from '~/utils/shareLink'
import { countStars, getWeeklyChallenge, isWeeklyRound } from '~/utils/weeklyChallenge'

// One short round of a mini game: a word before, the numbers during, a dare after.
export type RoundOutcome = { best: number, isBest: boolean, exp: number, affinityExp: number, coins: number, week: WeekResult | null }
export type RoundWorld = {
  startRound: (game: GameId, seed: number, onRound: (event: RoundEvent, round: RoundView) => void) => void
  stopRound: () => void
  jump: () => void
  sing: (singer: number) => void
  steerByKey: (direction: -1 | 0 | 1) => void
  cheer: () => void
}

const GAME_PICTURES: Record<GameId, string> = { snack: '/ui/feed.webp', rope: '/ui/rope.webp', song: '/ui/song.webp' }
const GAME_LIVES: Record<GameId, number | null> = { snack: null, rope: LIVES, song: SONG_LIVES }

const props = defineProps<{
  world: RoundWorld
  species: PetSpecies
  name: string
  level: number
  streakDays: number
  outfit?: PetOutfitId | null
  bests: Record<GameId, number>
  // The game played last, offered first.
  last: GameId
  weekBest: number
  challenge?: Challenge | null
  settle: (game: GameId, score: number, seed: number) => RoundOutcome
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
const game = ref<GameId>(props.challenge?.game ?? props.last)
const seed = ref(props.challenge?.seed ?? createSeed())
const score = ref(0)
const combo = ref(0)
const left = ref(1)
const lives = ref<number | null>(null)
const countdown = ref('')
// Whose turn it is in the copying game.
const cue = ref<'listen' | 'turn' | null>(null)
const pop = ref<{ id: number, text: string, kind: PopKind } | null>(null)
const outcome = ref<RoundOutcome | null>(null)
type PopKind = 'catch' | 'perfect' | 'gold' | 'storm'
const held = new Set<string>()
let pops = 0
let clock: ReturnType<typeof setInterval> | null = null
let live: RoundView | null = null

const copy = computed(() => messages.value.minigame)
const gameCopy = computed(() => copy.value.games[game.value])
const rivalName = computed(() => props.challenge?.name || copy.value.someone)
// The dare belongs to one seed; "again" with a fresh seed is just practice.
const rival = computed(() => (props.challenge && props.challenge.game === game.value && props.challenge.seed === seed.value ? props.challenge.score : null))
const isAhead = computed(() => rival.value !== null && score.value > rival.value)
const weekly = getWeeklyChallenge()
const isWeekly = computed(() => isWeeklyRound(weekly, game.value, seed.value))
// The next star, unless there is a friend to beat.
const nextGoal = computed(() => (isWeekly.value && rival.value === null ? weekly.goals.find((goal) => goal > score.value) ?? null : null))
const isLow = computed(() => phase.value === 'play' && left.value <= 1 / 6)
const resultTitle = computed(() => {
  if (rival.value !== null) {
    if (score.value === rival.value) return copy.value.draw
    return (isAhead.value ? copy.value.won : copy.value.lost).replace('{name}', rivalName.value)
  }

  if (outcome.value?.week?.isBest) return copy.value.week.best

  return outcome.value?.isBest ? copy.value.newBest : gameCopy.value.over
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

function start(source: 'home' | 'weekly' | 'challenge' | 'again'): void {
  score.value = 0
  combo.value = 0
  left.value = 1
  lives.value = GAME_LIVES[game.value]
  outcome.value = null
  pop.value = null
  phase.value = 'play'
  trackEvent('game_started', { game: game.value, source })
  // The song to remember needs the quiet.
  setTune(game.value === 'song' ? null : 'round')
  props.world.startRound(game.value, seed.value, onRound)
  // The bar only needs to be roughly right; the 3D scene keeps the real time.
  clock = setInterval(() => {
    if (live) left.value = live.left
  }, 100)
}

function onRound(event: RoundEvent, round: RoundView): void {
  live = round
  score.value = round.score
  combo.value = round.combo
  lives.value = round.lives
  if (event.type === 'count') {
    countdown.value = String(event.left)
    playSound('count')
  } else if (event.type === 'go') {
    countdown.value = ''
    playSound('go')
  } else if (event.type === 'listen' || event.type === 'turn') {
    cue.value = event.type
    if (event.type === 'turn') playSound('turn')
  } else if (event.type === 'sing' || event.type === 'note') playSound('note', event.singer)
  else if (event.type === 'catch' || event.type === 'gold') {
    showPop(`+${event.points}`, event.type)
    if (game.value === 'song') cue.value = null
    playSound(event.type, event.combo - 1)
  } else if (event.type === 'perfect') {
    showPop(`${copy.value.perfect} +${event.points}`, 'perfect')
    playSound('catch', event.combo - 1)
  } else if (event.type === 'jump') playSound('jump')
  else if (event.type === 'storm' || event.type === 'trip') {
    cue.value = null
    showPop(copy.value.ouch, 'storm')
    playSound('storm')
  } else if (event.type === 'miss') playSound('miss')
  else if (event.type === 'end') finish()
}

function showPop(text: string, kind: PopKind): void {
  pops += 1
  pop.value = { id: pops, text, kind }
}

function finish(): void {
  endRound()
  outcome.value = props.settle(game.value, score.value, seed.value)
  phase.value = 'result'
  const rivalResult = rival.value === null ? 'none' : isAhead.value ? 'won' : score.value === rival.value ? 'draw' : 'lost'
  trackEvent('game_finished', { game: game.value, score: score.value, best: outcome.value.isBest, rival: rivalResult, weekly_stars: outcome.value.week?.stars ?? null })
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
  cue.value = null
  held.clear()
  props.world.stopRound()
  setTune('island')
}

// Losing to a friend asks for a rematch on the same round; otherwise it is a new one.
function again(): void {
  // The round of the week stays the same, to get better at it.
  if (!isWeekly.value && (rival.value === null || isAhead.value)) seed.value = createSeed()
  start('again')
}

function choose(id: GameId): void {
  if (id === game.value && !isWeekly.value) return
  playSound('tap')
  game.value = id
  seed.value = createSeed()
}

function chooseWeekly(): void {
  if (isWeekly.value) return
  playSound('tap')
  game.value = weekly.game
  seed.value = weekly.seed
}

// Back to the choice of games; the dare has been answered by then.
async function pick(): Promise<void> {
  seed.value = createSeed()
  phase.value = 'intro'
  await nextTick()
  mainButton.value?.focus()
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    emit('close')
    return
  }
  if (game.value === 'song') {
    const singer = Number(event.key) - 1
    if (phase.value === 'play' && !event.repeat && singer >= 0 && singer < SINGERS) props.world.sing(singer)
    return
  }
  if (game.value === 'rope') {
    // Space on a focused button still presses that button.
    if (phase.value !== 'play' || ![' ', 'ArrowUp', 'w', 'W'].includes(event.key) || event.target instanceof HTMLButtonElement) return
    event.preventDefault()
    if (!event.repeat) props.world.jump()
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
  <section class="snack" :class="`snack--${phase}`" :role="phase === 'play' ? undefined : 'dialog'" :aria-label="gameCopy.title">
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
        <span class="snack__clock" :class="{ 'snack__clock--low': isLow }"><i :style="{ width: `${left * 100}%` }" /></span>
        <span v-if="lives !== null" class="snack__lives" role="img" :aria-label="copy.lives.replace('{count}', String(lives))">
          <img v-for="i in GAME_LIVES[game] ?? 0" :key="i" src="/ui/heart.webp" alt="" :class="{ 'is-spent': i > lives }">
        </span>
        <span v-if="rival !== null" class="snack__rival" :class="{ 'snack__rival--beaten': isAhead }">
          {{ isAhead ? copy.ahead : copy.target.replace('{name}', rivalName).replace('{score}', String(rival)) }}
        </span>
        <span v-else-if="nextGoal !== null" class="snack__rival">{{ copy.week.goal.replace('{score}', String(nextGoal)) }}</span>
        <span v-if="combo > 2" :key="combo" class="snack__combo">{{ copy.combo.replace('{count}', String(combo)) }}</span>
      </div>
      <strong v-if="countdown" :key="countdown" class="snack__count" role="status">{{ countdown }}</strong>
      <p v-if="cue" :key="cue" class="snack__cue" :class="`snack__cue--${cue}`" role="status">{{ copy[cue] }}</p>
      <strong v-if="pop" :key="pop.id" class="snack__pop" :class="`snack__pop--${pop.kind}`" aria-hidden="true">{{ pop.text }}</strong>
    </template>

    <div v-else class="celebration__card snack__card" :class="{ 'snack__card--plain': phase === 'intro' && rival === null }">
      <img v-if="phase === 'result' || rival !== null" class="celebration__medal" :src="rival !== null ? GAME_PICTURES[game] : '/ui/star.webp'" alt="">
      <template v-if="phase === 'intro'">
        <h2 class="celebration__title">{{ rival !== null ? copy.dareTitle.replace('{name}', rivalName) : copy.pick }}</h2>
        <p v-if="rival !== null" class="snack__big">{{ gameCopy.title }} {{ points(rival) }}</p>
        <div v-else class="snack__games" role="group" :aria-label="copy.pick">
          <!-- One thing at a time: the week can wait until there was a first round. -->
          <button v-if="GAME_IDS.some((id) => bests[id] > 0)" class="snack__game snack__game--week" type="button" :aria-pressed="isWeekly" @click="chooseWeekly">
            <img :src="GAME_PICTURES[weekly.game]" alt="">
            <strong>{{ copy.week.title }}</strong>
            <small>{{ copy.games[weekly.game].title }} · {{ weekly.daysLeft > 1 ? copy.week.days.replace('{days}', String(weekly.daysLeft)) : copy.week.lastDay }}</small>
            <StarRow :count="countStars(weekly, weekBest)" />
          </button>
          <button v-for="id in GAME_IDS" :key="id" class="snack__game" type="button" :aria-pressed="game === id && !isWeekly" @click="choose(id)">
            <img :src="GAME_PICTURES[id]" alt="">
            <strong>{{ copy.games[id].title }}</strong>
            <small>{{ bests[id] > 0 ? `${copy.best} ${points(bests[id])}` : copy.fresh }}</small>
          </button>
        </div>
        <p v-if="isWeekly && rival === null" class="celebration__body">
          {{ copy.week.howTo }}<br>{{ copy.week.goals.replace('{scores}', weekly.goals.join(' · ')) }}<template v-if="weekBest > 0"><br>{{ copy.week.mine }} {{ points(weekBest) }}</template>
        </p>
        <p v-else class="celebration__body">{{ gameCopy.howTo }}</p>
        <p v-if="rival !== null && bests[game] > 0" class="celebration__unlock">{{ copy.best }} {{ points(bests[game]) }}</p>
        <button ref="mainButton" class="button button--main snack__main" type="button" @click="start(rival !== null ? 'challenge' : isWeekly ? 'weekly' : 'home')">{{ copy.start }}</button>
      </template>
      <template v-else-if="outcome">
        <h2 class="celebration__title" role="status">{{ resultTitle }}</h2>
        <p class="snack__big" data-testid="final-score">{{ points(score) }}</p>
        <StarRow v-if="outcome.week" class="snack__stars--big" :count="outcome.week.stars" />
        <p class="celebration__body">
          <template v-if="rival !== null">{{ rivalName }} {{ points(rival) }} · </template>{{ outcome.week ? copy.week.mine : copy.best }} {{ points(outcome.week?.best ?? outcome.best) }}
        </p>
        <p v-if="outcome.week?.coins" class="celebration__unlock">{{ copy.week.coins.replace('{coins}', String(outcome.week.coins)) }}</p>
        <p v-if="score > 0" class="celebration__unlock">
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
            :highlight="(outcome.week ? `${copy.week.title} · ` : '') + copy.shareHighlight.replace('{game}', gameCopy.title).replace('{score}', String(score))"
            :challenge="{ game, seed, score, name }"
            source="challenge"
            :label="copy.dare"
            primary
          />
          <div class="snack__next">
            <button class="button" type="button" @click="again">{{ isWeekly || (rival !== null && !isAhead) ? copy.rematch : copy.again }}</button>
            <button class="button" type="button" @click="pick">{{ copy.pick }}</button>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>
