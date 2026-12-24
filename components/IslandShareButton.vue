<script setup lang="ts">
import { ref } from 'vue'
import { type IslandView, buildIslandUrl } from '~/utils/shareLink'

// Sends a link that opens this island on someone else's screen.
const props = defineProps<{
  island: IslandView
  label: string
  source: 'closet' | 'visit'
}>()

const { messages } = useLocale()
const { copyText } = useClipboard()
const siteUrl = String(useRuntimeConfig().public.siteUrl || '')
const notice = ref('')

async function send(): Promise<void> {
  const link = buildIslandUrl(siteUrl || window.location.origin, props.island)
  if (navigator.share) {
    try {
      await navigator.share({ url: link, text: messages.value.visit.shareText.replace('{name}', props.island.name) })
      trackEvent('island_shared', { result: 'shared', source: props.source })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }
  const isCopied = await copyText(link)
  notice.value = isCopied ? messages.value.visit.copied : messages.value.visit.failed
  if (isCopied) trackEvent('island_shared', { result: 'copied', source: props.source })
}
</script>

<template>
  <div class="island-share">
    <button class="button" type="button" @click="send">{{ label }}</button>
    <p v-if="notice" role="status">{{ notice }}</p>
  </div>
</template>
