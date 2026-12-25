<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Mate } from '~/game/housemates'
import type { GameStage, Insets, StageMode } from '~/game/stage'
import type { PetAction, PetIsland, PetLevelUnlockId, PetOutfitId, PetSpecies, PetStatus } from '~/types/pet'
import { PaceMeter } from '~/utils/speedCheck'

// The 3D world behind the whole interface. Three.js loads only in the browser; until it is
// ready (or when WebGL is missing) a still picture of the same friend stands in.
const props = withDefaults(defineProps<{
  mode: StageMode
  species: PetSpecies
  status: PetStatus
  action?: PetAction | null
  outfit?: PetOutfitId | null
  name?: string
  unlocks?: readonly PetLevelUnlockId[]
  decor?: PetIsland['placed']
  // Friends resting on the island.
  mates?: readonly Mate[]
  // Steps back to show the whole island.
  overview?: boolean
  night?: boolean
  insets: Insets
  label: string
}>(), {
  action: null,
  outfit: null,
  name: '',
  unlocks: () => [],
  decor: () => ({}),
  mates: () => [],
  overview: false,
  night: false,
})

const emit = defineEmits<{
  pet: []
  // A resting friend was stroked.
  mate: []
  swipe: [direction: 1 | -1]
  // The 3D scene is up, so the mini game can be played.
  live: []
  unsupported: []
}>()

// Asked for at once rather than after the first draw, so it downloads in the meantime.
const loadingStage = import.meta.client ? import('~/game/stage') : null
loadingStage?.catch(() => {})

const { messages } = useLocale()
const canvas = ref<HTMLCanvasElement | null>(null)
const bubble = ref<HTMLElement | null>(null)
const isLive = ref(false)
const isUnsupported = ref(false)
const stillStyle = computed(() => ({
  top: `${props.insets.top}px`,
  right: `${props.insets.right}px`,
  bottom: `${props.insets.bottom}px`,
  left: `${props.insets.left}px`,
}))

let stage: GameStage | null = null
// The same stage from its first moment, before it is ready to be told things.
let making: GameStage | null = null
let gone = false
let frame = 0
let motionQuery: MediaQueryList | null = null
let press: { id: number, x: number, y: number, lastX: number, moved: boolean, onPet: boolean } | null = null

onMounted(async () => {
  try {
    const { GameStage, supportsWebGL } = await loadingStage!
    if (gone || !canvas.value) return
    if (!supportsWebGL()) throw new Error('WebGL2 is not available.')

    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const next = new GameStage(canvas.value)
    making = next
    next.setStill(motionQuery.matches)
    next.setNight(props.night)
    next.setHome(props.name, new Set(props.unlocks))
    next.setDecor(props.decor)
    next.setOutfit(props.outfit)
    await next.prepare(props.species, props.mode === 'home')
    if (gone) return
    stage = next
    motionQuery.addEventListener('change', syncMotion)
    // Anything that changed while it was being made.
    stage.setStill(motionQuery.matches)
    syncAll()
    stage.start()
    measurePace(stage)
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', follow, { passive: true })
    followBubble()
    isLive.value = true
    emit('live')
    // The island is made while a friend is being chosen, so moving in does not wait for it.
    if (props.mode === 'adopt') void next.prepare(props.species, true)
  } catch {
    making?.dispose()
    stage = null
    isUnsupported.value = true
    emit('unsupported')
  }
})

onBeforeUnmount(() => {
  gone = true
  cancelAnimationFrame(frame)
  window.removeEventListener('resize', resize)
  window.removeEventListener('pointermove', follow)
  motionQuery?.removeEventListener('change', syncMotion)
  making?.dispose()
  stage = null
})

// How smoothly real devices draw the island, so the looks can be tuned to them.
function measurePace(live: GameStage): void {
  const meter = new PaceMeter()
  const upSince = performance.now()
  live.watchPace((elapsed) => {
    if (props.mode !== 'home') return
    const result = meter.add(elapsed, (performance.now() - upSince) / 1000)
    if (!result) return
    trackEvent('speed_measured', {
      moment: result.moment,
      fps: result.fps,
      slow_ms: result.slowMs,
      device: window.matchMedia('(pointer: coarse)').matches ? 'phone' : 'computer',
      ...live.load,
    })
  })
}

function syncAll(): void {
  if (!stage) return
  stage.setInsets(props.insets)
  stage.setNight(props.night)
  stage.setMood(props.status)
  stage.setHome(props.name, new Set(props.unlocks))
  stage.setDecor(props.decor)
  stage.setMates(props.mates)
  stage.setOverview(props.overview)
  stage.setOutfit(props.outfit)
  stage.setPet(props.species)
  stage.setMode(props.mode)
}

watch(() => props.mode, (mode) => stage?.setMode(mode))
watch(() => props.species, (species) => stage?.setPet(species))
watch(() => props.status, (status) => stage?.setMood(status))
watch(() => props.action, (action) => stage?.setAction(action))
watch(() => props.outfit, (outfit) => stage?.setOutfit(outfit))
watch(() => props.night, (night) => stage?.setNight(night))
watch(() => props.insets, (insets) => stage?.setInsets(insets), { deep: true })
watch(() => [props.name, props.unlocks.join()], () => stage?.setHome(props.name, new Set(props.unlocks)))

watch(() => props.decor, (decor) => stage?.setDecor(decor), { deep: true })
watch(() => props.mates.map(({ species, outfit }) => `${species}:${outfit}`).join(), () => stage?.setMates(props.mates))
watch(() => props.overview, (overview) => stage?.setOverview(overview))

function syncMotion(event: MediaQueryListEvent): void {
  stage?.setStill(event.matches)
}

function resize(): void {
  stage?.resize()
}

function follow(event: PointerEvent): void {
  if (stage?.isPlaying) stage.steer(event.clientX)
  else if (event.pointerType === 'mouse') stage?.lookAt(event.clientX, event.clientY)
}

// The menu and the corner the coins take up on a phone, in CSS pixels.
const MENU_WIDTH = 74
const PURSE = { right: 100, bottom: 144 }

// Pins whatever is in the slot (speech, reward pops) over the pet's head.
function followBubble(): void {
  frame = requestAnimationFrame(followBubble)
  if (!stage || !bubble.value) return
  const { x, y } = stage.headOnScreen()
  const half = bubble.value.offsetWidth / 2 + 12
  // On phones the menu runs down the right side, and speech must not slip under it.
  const isNarrow = props.mode === 'home' && window.innerWidth < 860
  const free = { left: props.insets.left + half, right: window.innerWidth - Math.max(props.insets.right, isNarrow ? MENU_WIDTH : 0) - half }
  const top = Math.max(y, props.insets.top + bubble.value.offsetHeight)
  // On phones the purse hangs in this corner; tall bubbles make way for it where there is room.
  if (isNarrow && top - bubble.value.offsetHeight < PURSE.bottom) {
    free.left = Math.max(free.left, Math.min(PURSE.right + half - 12, free.right))
  }
  const left = Math.min(Math.max(x, free.left), Math.max(free.left, free.right))
  bubble.value.style.transform = `translate(-50%, -100%) translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`
}

function down(event: PointerEvent): void {
  if (stage?.isPlaying) {
    stage.touch(event.clientX)
    return
  }
  canvas.value?.setPointerCapture(event.pointerId)
  press = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    lastX: event.clientX,
    moved: false,
    onPet: stage?.hits(event.clientX, event.clientY) ?? false,
  }
}

function move(event: PointerEvent): void {
  if (!press || press.id !== event.pointerId) return
  if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) press.moved = true
  if (press.moved) stage?.drag(event.clientX - press.lastX)
  press.lastX = event.clientX
}

function up(event: PointerEvent): void {
  if (!press || press.id !== event.pointerId) return
  if (!press.moved) {
    if (press.onPet) stroke()
    else if (stage?.strokeMate(event.clientX, event.clientY)) emit('mate')
  }
  press = null
}

function stroke(): void {
  stage?.stroke()
  emit('pet')
}

defineExpose({
  stroke,
  cheer: () => stage?.cheer(),
  celebrateCare: () => stage?.celebrateCare(),
  startRound: (...input: Parameters<GameStage['startRound']>) => stage?.startRound(...input),
  stopRound: () => stage?.stopRound(),
  jump: () => stage?.jump(),
  sing: (singer: number) => stage?.sing(singer),
  takePhoto: (...input: Parameters<GameStage['takePhoto']>) => stage?.takePhoto(...input) ?? null,
  steerByKey: (direction: -1 | 0 | 1) => stage?.steerByKey(direction),
})
</script>

<template>
  <div class="world" :class="{ 'world--live': isLive }" :data-live="isLive">
    <canvas
      ref="canvas"
      class="world__canvas"
      role="img"
      :aria-label="label"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="press = null"
    />
    <div v-if="!isLive" class="world__still" :style="stillStyle">
      <img :src="`/pets/${species}.webp`" alt="" @click="emit('pet')">
      <p v-if="isUnsupported">{{ messages.game.noWebgl }}</p>
    </div>
    <div ref="bubble" class="world__bubble" :class="{ 'world__bubble--still': !isLive }">
      <slot />
    </div>
  </div>
</template>
