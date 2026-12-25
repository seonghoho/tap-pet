<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { type Frame, framePhoto } from '~/utils/islandPhoto'
import { getLocalDateKey } from '~/utils/petDailyGoal'
import { type IslandView, shareHost } from '~/utils/shareLink'

// The camera: a viewfinder over the island, and what was just taken.
export type PhotoView = 'near' | 'island'

const props = defineProps<{
  frame: Frame
  view: PhotoView
  island: IslandView
  takePhoto: (frame: Frame) => HTMLCanvasElement | null
}>()

const emit = defineEmits<{
  close: []
  view: [view: PhotoView]
  cheer: []
}>()

const { locale, messages } = useLocale()
const { playSound } = useSound()
const { load, keep } = useIslandPhotos()
const siteUrl = String(useRuntimeConfig().public.siteUrl || '')
const copy = computed(() => messages.value.photo)
const shutter = ref<HTMLButtonElement | null>(null)
const flashes = ref(0)
const isBusy = ref(false)
const notice = ref('')
const taken = ref<{ blob: Blob, url: string, note: string } | null>(null)

onMounted(() => {
  void load()
  document.addEventListener('keydown', onKeyDown)
  shutter.value?.focus()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeyDown)
  putAway()
})

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}

async function take(): Promise<void> {
  if (isBusy.value) return
  isBusy.value = true
  notice.value = ''
  try {
    const picture = props.takePhoto(props.frame)
    if (!picture) throw new Error('Nothing to photograph.')
    flashes.value += 1
    playSound('shutter')
    const blob = await framePhoto(picture, {
      name: props.island.name,
      date: new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date()),
      site: shareHost(siteUrl || window.location.origin),
    })
    const result = await keep(blob, getLocalDateKey())
    trackEvent('photo_taken', { view: props.view, result })
    taken.value = { blob, url: URL.createObjectURL(blob), note: copy.value[result] }
  } catch {
    notice.value = messages.value.shareCard.failed
  }
  isBusy.value = false
}

function putAway(): void {
  if (taken.value) URL.revokeObjectURL(taken.value.url)
  taken.value = null
}
</script>

<template>
  <section class="camera" role="group" :aria-label="copy.title">
    <button class="snack__tool camera__close" type="button" :aria-label="copy.quit" @click="emit('close')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
    <div class="camera__frame" :style="{ left: `${frame.x}px`, top: `${frame.y}px`, width: `${frame.width}px`, height: `${frame.height}px` }">
      <span v-if="flashes" :key="flashes" class="camera__flash" aria-hidden="true" />
    </div>
    <p class="camera__hint" role="status">{{ notice || copy.hint }}</p>
    <div class="camera__buttons">
      <button class="button button--small" type="button" @click="emit('view', view === 'near' ? 'island' : 'near')">{{ view === 'near' ? copy.far : copy.near }}</button>
      <button ref="shutter" class="camera__shutter" type="button" :aria-label="copy.take" :disabled="isBusy" @click="take">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4Z" /><circle cx="12" cy="13" r="3.4" /></svg>
      </button>
      <button class="button button--small" type="button" @click="emit('cheer')">{{ copy.pose }}</button>
    </div>
    <PhotoSheet v-if="taken" :blob="taken.blob" :url="taken.url" :note="taken.note" :island="island" source="camera" @close="putAway" />
  </section>
</template>
