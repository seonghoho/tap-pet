<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { filmExtension, filmShareCard, filmType } from '~/utils/petCardFilm'
import { type ShareCardFormat, type ShareCardInput, renderShareCard, shareOrDownloadCard } from '~/utils/petShareCard'

// Shows the card before it goes out: a short film of the friend playing, or a photo.
// Sending waits for its own tap, because phones only open the share menu right after one.
const props = defineProps<{
  card: ShareCardInput
  link: string
  text: string
  source: 'panel' | 'celebration' | 'challenge' | 'friends'
}>()

const emit = defineEmits<{
  close: []
}>()

const { messages } = useLocale()
const { copyText } = useClipboard()
const type = filmType()
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const dialog = ref<HTMLDialogElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const canFilm = ref(type !== null)
const format = ref<ShareCardFormat>(canFilm.value && !calm ? 'video' : 'photo')
const progress = ref(0)
const photo = ref<Media | null>(null)
const film = ref<Media | null>(null)
const isSending = ref(false)
const notice = ref('')
const called = new AbortController()

type Media = { blob: Blob, url: string }

const ready = computed(() => (format.value === 'video' ? film.value : photo.value))
const canSend = computed(() => {
  const { value } = ready
  if (!value) return false

  return navigator.canShare?.({ files: [new File([value.blob], 'card', { type: value.blob.type })] }) ?? false
})

function keep(blob: Blob): Media {
  return { blob, url: URL.createObjectURL(blob) }
}

async function makePhoto(): Promise<void> {
  if (photo.value) return
  try {
    const made = keep(await renderShareCard(props.card))
    if (called.signal.aborted) URL.revokeObjectURL(made.url)
    else photo.value = made
  } catch {
    notice.value = messages.value.shareCard.failed
  }
}

let isFilming = false
async function makeFilm(): Promise<void> {
  if (!type || !canvas.value || film.value || isFilming) return
  isFilming = true
  try {
    const blob = await filmShareCard(canvas.value, props.card, {
      type,
      signal: called.signal,
      onProgress: (done) => { progress.value = done },
    })
    if (blob) film.value = keep(blob)
  } catch {
    // The photo takes over below.
  }
  isFilming = false
  if (film.value || called.signal.aborted) return
  canFilm.value = false
  format.value = 'photo'
  await makePhoto()
}

function pick(next: ShareCardFormat): void {
  format.value = next
  notice.value = ''
  void (next === 'video' ? makeFilm() : makePhoto())
}

async function send(): Promise<void> {
  const media = ready.value
  if (!media || isSending.value) return
  isSending.value = true
  notice.value = ''
  const extension = format.value === 'video' ? filmExtension(media.blob.type) : 'png'
  try {
    const result = await shareOrDownloadCard(media.blob, `tab-pet-${props.card.species}.${extension}`, props.text, props.link)
    if (result === 'cancelled') return
    trackEvent('share_card_created', { result, format: format.value, source: props.source })
    if (result === 'shared') {
      emit('close')
      return
    }
    // Desktop browsers mostly can't share files, so the card is saved instead.
    // Copy the invite link alongside it so the post has something to click.
    notice.value = await copyText(props.link) ? messages.value.shareCard.savedWithLink : messages.value.shareCard.saved
  } catch {
    notice.value = messages.value.shareCard.failed
  } finally {
    isSending.value = false
  }
}

// Escape must not also close whatever opened the card, wherever the focus happens to be.
// The dialog still closes itself: the browser does that without this event.
function keepKeys(event: KeyboardEvent): void {
  event.stopPropagation()
}

onMounted(() => {
  window.addEventListener('keydown', keepKeys, true)
  dialog.value?.showModal()
  pick(format.value)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', keepKeys, true)
  called.abort()
  for (const media of [photo.value, film.value]) if (media) URL.revokeObjectURL(media.url)
})
</script>

<template>
  <dialog
    ref="dialog"
    class="share-sheet"
    :aria-label="messages.shareCard.title"
    @close="emit('close')"
    @click.self="emit('close')"
  >
    <div class="share-sheet__card">
      <button class="sheet__close share-sheet__close" type="button" :aria-label="messages.game.close" @click="emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>

      <div class="share-sheet__preview" role="img" :aria-label="messages.shareCard.preview.replace('{name}', card.name)">
        <canvas v-show="format === 'video' && !film" ref="canvas" width="720" height="900" />
        <video v-if="format === 'video' && film" :src="film.url" autoplay loop muted playsinline />
        <img v-if="format === 'photo' && photo" :src="photo.url" alt="">
      </div>

      <div v-if="canFilm" class="share-sheet__kinds" role="group" :aria-label="messages.shareCard.title">
        <button type="button" :aria-pressed="format === 'video'" @click="pick('video')">{{ messages.shareCard.video }}</button>
        <button type="button" :aria-pressed="format === 'photo'" @click="pick('photo')">{{ messages.shareCard.photo }}</button>
      </div>

      <button class="button button--main share-sheet__send" type="button" :disabled="!ready" @click="send">
        <span v-if="format === 'video' && !film" class="share-sheet__progress" :style="{ scale: `${progress} 1` }" aria-hidden="true" />
        <span class="share-sheet__label">{{ !ready && !notice ? messages.shareCard.making : canSend ? messages.shareCard.send : messages.shareCard.save }}</span>
      </button>
      <p class="share-sheet__notice" role="status">{{ notice }}</p>
    </div>
  </dialog>
</template>
