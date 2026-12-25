<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { GameStage, StageReport } from '~/game/stage'
import type { PetSpecies } from '~/types/pet'
import { PET_LEVEL_UNLOCKS } from '~/utils/petLevelUnlocks'
import { type SpeedResult, firstAndLast, judgeSpeed, summarizeFrames } from '~/utils/speedCheck'

// For the people who make the game: /?check=speed draws a pretend island and tells how fast
// this device can do it. It never opens the save, and nothing leaves the device.
type Row = SpeedResult & { name: string, detail: string }

const FRIENDS: PetSpecies[] = ['cat', 'dog', 'rabbit', 'penguin', 'hedgehog']
const TESTS = [
  { name: '혼자', mates: 0, adapts: false },
  { name: '친구 다섯', mates: 5, adapts: false },
  { name: '친구 다섯, 자동 조절', mates: 5, adapts: true },
]
const SETTLE = 2
const LENGTH = 8
const LONG = 180
const VERDICTS = { smooth: '부드러움', fine: '괜찮음', slow: '느림' }

const canvas = ref<HTMLCanvasElement | null>(null)
const rows = ref<Row[]>([])
const status = ref('준비하는 중…')
const report = ref<StageReport | null>(null)
const isBusy = ref(true)
const isCopied = ref(false)
const screenText = ref('')
let stage: GameStage | null = null
let gone = false

const text = computed(() => [
  'Tab Pet 속도 점검',
  ...rows.value.map((row) => `${row.name}: 초당 ${row.fps}장, 느린 장면 ${row.slowMs}ms (${row.detail})`),
  report.value ? `그래픽: ${report.value.renderer}, 화질 ${report.value.quality}` : '',
  screenText.value,
].filter(Boolean).join('\n'))

onMounted(async () => {
  screenText.value = `화면: ${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}, 코어 ${navigator.hardwareConcurrency ?? '?'}, ${navigator.userAgent}`
  try {
    const { GameStage } = await import('~/game/stage')
    if (gone || !canvas.value) return
    stage = new GameStage(canvas.value)
    stage.setInsets({ top: 60, right: 0, bottom: Math.round(window.innerHeight * 0.45), left: 0 })
    stage.setHome('점검', new Set(PET_LEVEL_UNLOCKS.map(({ id }) => id)))
    stage.setDecor({ yard: 'yard-tent', garden: 'garden-pond' })
    await stage.prepare('hamster', true)
    if (gone) return
    stage.setMode('home')
    stage.start()
    for (const test of TESTS) {
      await stage.setMates(FRIENDS.slice(0, test.mates).map((species) => ({ species, outfit: null })))
      const frames = await watch(test.name, LENGTH, test.adapts)
      if (gone) return
      add(test.name, summarizeFrames(frames))
    }
    status.value = '다 쟀어요. 결과를 복사해서 보내 주세요.'
  } catch {
    status.value = '이 기기에서는 3D 화면을 열 수 없어요.'
  }
  isBusy.value = false
})

onBeforeUnmount(() => {
  gone = true
  stage?.dispose()
})

function add(name: string, result: SpeedResult): void {
  report.value = stage!.report()
  const { calls, triangles, ratio, mates } = report.value
  rows.value.push({ ...result, name, detail: `그리기 ${calls}번, 삼각형 ${Math.round(triangles / 1000)}천 개, 해상도 ${ratio}배, 곁에 ${mates}명` })
}

// Collects the time between frames, leaving out the first moments and any hidden ones.
function watch(name: string, length: number, adapts: boolean): Promise<number[]> {
  return new Promise((resolve) => {
    const frames: number[] = []
    let time = 0
    stage!.setTrial({
      adapts,
      onFrame: (elapsed) => {
        if (elapsed > 1) return
        time += elapsed
        if (time > SETTLE) frames.push(elapsed)
        status.value = `${name}: ${Math.max(0, Math.ceil(SETTLE + length - time))}초 남음`
        if (time < SETTLE + length) return
        stage!.setTrial(null)
        resolve(frames)
      },
    })
  })
}

async function runLong(): Promise<void> {
  isBusy.value = true
  isCopied.value = false
  // Without touches the phone would turn its screen off half way.
  const lock = await navigator.wakeLock?.request('screen').catch(() => null)
  const { first, last } = firstAndLast(await watch('3분 점검', LONG, true), 20)
  await lock?.release()
  if (gone) return
  add('3분 점검 처음', summarizeFrames(first))
  add('3분 점검 끝', summarizeFrames(last))
  status.value = '다 쟀어요. 기기가 따뜻해졌는지도 함께 알려 주세요.'
  isBusy.value = false
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(text.value)
    isCopied.value = true
  } catch {
    status.value = '복사하지 못했어요. 화면을 찍어 보내 주세요.'
  }
}
</script>

<template>
  <main class="speed">
    <canvas ref="canvas" class="speed__canvas" aria-hidden="true" />
    <section class="speed__panel">
      <h1>속도 점검</h1>
      <p role="status">{{ status }}</p>
      <p v-if="isBusy" class="speed__hint">저전력 모드를 끄고, 끝날 때까지 화면을 그대로 두세요.</p>
      <ul>
        <li v-for="row in rows" :key="row.name">
          <strong>{{ row.name }}</strong>
          <span>초당 {{ row.fps }}장 · {{ VERDICTS[judgeSpeed(row)] }}</span>
          <small>느린 장면 {{ row.slowMs }}ms · {{ row.detail }}</small>
        </li>
      </ul>
      <div v-if="!isBusy && rows.length" class="speed__buttons">
        <button class="button button--primary" type="button" @click="copy">{{ isCopied ? '복사했어요' : '결과 복사' }}</button>
        <button v-if="rows.length === TESTS.length" class="button" type="button" @click="runLong">3분 더 재기</button>
      </div>
    </section>
  </main>
</template>

<style scoped>
.speed { position: fixed; inset: 0; background: linear-gradient(#7ccbff, #fff2dc); color: var(--ink); }
.speed__canvas { width: 100%; height: 100%; display: block; }
.speed__panel { position: absolute; right: 12px; bottom: max(12px, env(safe-area-inset-bottom)); left: 12px; max-width: 460px; max-height: 52%; margin: 0 auto; padding: 16px; overflow-y: auto; border-radius: 20px; background: var(--paper); }
.speed h1 { margin: 0; font-size: 20px; }
.speed p { margin: 4px 0 0; }
.speed__hint, .speed small { color: var(--ink-soft); font-size: 12px; }
.speed ul { margin: 10px 0 0; padding: 0; list-style: none; }
.speed li { display: grid; grid-template-columns: 1fr auto; gap: 0 12px; padding: 6px 0; border-top: 1px solid var(--paper-deep); }
.speed small { grid-column: 1 / -1; }
.speed__buttons { display: flex; gap: 8px; margin-top: 10px; }
</style>
