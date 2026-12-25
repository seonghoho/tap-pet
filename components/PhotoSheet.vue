<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { shareOrDownloadCard } from '~/utils/petShareCard'
import { type IslandView, buildIslandUrl } from '~/utils/shareLink'

// One photograph of the island, large, with what can be done with it.
const props = defineProps<{
  blob: Blob
  url: string
  island: IslandView
  source: 'camera' | 'album'
  // What became of it, e.g. that the album is full.
  note?: string
  canRemove?: boolean
}>()

const emit = defineEmits<{
  close: []
  remove: []
}>()

const { messages } = useLocale()
const { copyText } = useClipboard()
const siteUrl = String(useRuntimeConfig().public.siteUrl || '')
const dialog = ref<HTMLDialogElement | null>(null)
const isSending = ref(false)
const isRemoving = ref(false)
const sent = ref('')
const copy = computed(() => messages.value.photo)
const canSend = computed(() => navigator.canShare?.({ files: [new File([props.blob], 'photo.jpg', { type: props.blob.type })] }) ?? false)

async function send(): Promise<void> {
  if (isSending.value) return
  isSending.value = true
  const link = buildIslandUrl(siteUrl || window.location.origin, props.island)
  try {
    const result = await shareOrDownloadCard(props.blob, 'tab-pet-photo.jpg', messages.value.visit.shareText.replace('{name}', props.island.name), link)
    if (result === 'cancelled') return
    trackEvent('photo_shared', { result, source: props.source })
    if (result === 'downloaded') sent.value = await copyText(link) ? messages.value.shareCard.savedWithLink : messages.value.shareCard.saved
  } catch {
    sent.value = messages.value.shareCard.failed
  } finally {
    isSending.value = false
  }
}

// Escape must not also close whatever opened the photograph.
function keepKeys(event: KeyboardEvent): void {
  event.stopPropagation()
}

onMounted(() => {
  window.addEventListener('keydown', keepKeys, true)
  dialog.value?.showModal()
})
onBeforeUnmount(() => window.removeEventListener('keydown', keepKeys, true))
</script>

<template>
  <dialog ref="dialog" class="share-sheet" :aria-label="copy.title" @close="emit('close')" @click.self="emit('close')">
    <div class="share-sheet__card">
      <button class="sheet__close share-sheet__close" type="button" :aria-label="messages.game.close" @click="emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <img class="photo-print" :src="url" :alt="copy.alt.replace('{name}', island.name)">
      <template v-if="isRemoving">
        <p class="share-sheet__notice" role="status">{{ copy.removeAsk }}</p>
        <div class="photo-sheet__choice">
          <button class="button" type="button" @click="isRemoving = false">{{ messages.settings.resetCancel }}</button>
          <button class="button button--danger" type="button" @click="emit('remove')">{{ copy.remove }}</button>
        </div>
      </template>
      <template v-else>
        <button class="button button--main share-sheet__send" type="button" :disabled="isSending" @click="send">
          {{ canSend ? messages.shareCard.send : messages.shareCard.save }}
        </button>
        <button v-if="canRemove" class="photo-sheet__remove" type="button" @click="isRemoving = true">{{ copy.remove }}</button>
        <p class="share-sheet__notice" role="status">{{ sent || note }}</p>
      </template>
    </div>
  </dialog>
</template>
