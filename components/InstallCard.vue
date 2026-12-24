<script setup lang="ts">
import { ref } from 'vue'

// Putting the game on the home screen. An iPhone gives the new app an empty storage of its
// own, so there the friend moves over with a code.
const props = defineProps<{ backupCode: string | null }>()

const { messages } = useLocale()
const { copyText } = useClipboard()
const { kind, install } = useInstall()
const isCopied = ref(false)

async function copyCode(): Promise<void> {
  if (!props.backupCode) return
  isCopied.value = await copyText(props.backupCode)
  if (isCopied.value) trackEvent('backup_exported', {})
}
</script>

<template>
  <section v-if="kind !== 'none'" class="card">
    <h3>{{ messages.install.title }}</h3>
    <template v-if="kind === 'by-hand'">
      <ol class="steps">
        <li>
          {{ messages.install.steps.copy }}
          <button class="button button--small" type="button" :disabled="!backupCode" @click="copyCode">{{ isCopied ? messages.install.steps.copied : messages.install.steps.copyAction }}</button>
        </li>
        <li>{{ messages.install.steps.add }}</li>
        <li>{{ messages.install.steps.open }}</li>
      </ol>
      <p>{{ messages.install.steps.note }}</p>
    </template>
    <template v-else>
      <p>{{ messages.install.body }}</p>
      <button class="button button--main" type="button" @click="install">{{ messages.install.action }}</button>
    </template>
  </section>
</template>
