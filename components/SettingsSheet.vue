<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { THEME_IDS } from '~/constants/themes'
import { DISGUISE_TITLES, getDisguiseTitleLabel } from '~/constants/titles'
import type { DisguiseTitleId, PetSettings, TitleMode, TitleVisibility } from '~/types/pet'

const props = defineProps<{
  name: string
  settings: PetSettings
  backupCode: string | null
  importBackup: (code: string) => boolean
}>()

const emit = defineEmits<{
  updateName: [name: string]
  updateSettings: [settings: Partial<PetSettings>]
  reset: []
}>()

const { locale, messages, setLocale } = useLocale()
const { copyText } = useClipboard()
const shop = useEntitlements()
const { isOn: isSoundOn, setSound } = useSound()
const analyticsConsent = useAnalyticsConsent()
const { isApple, isInstalled } = useInstall()
const hasPush = isPushConfigured()

const draftName = ref(props.name)
const notificationNotice = ref('')
const backupDraft = ref('')
const backupNotice = ref('')
const isImporting = ref(false)
const isResetting = ref(false)
const ownsWorkTitles = computed(() => shop.owns('work-title-pack'))
const TITLE_MODES: { id: TitleMode, key: 'titleModeStatus' | 'titleModeDisguise' }[] = [
  { id: 'status', key: 'titleModeStatus' },
  { id: 'disguise', key: 'titleModeDisguise' },
]
const VISIBILITIES: { id: TitleVisibility, key: 'inactiveOnly' | 'always' }[] = [
  { id: 'inactive-only', key: 'inactiveOnly' },
  { id: 'always', key: 'always' },
]

watch(() => props.name, (name) => {
  draftName.value = name
})

function commitName(): void {
  const next = draftName.value.trim()
  draftName.value = next || props.name
  if (next && next !== props.name) emit('updateName', next)
}

function pickTitle(disguiseTitleId: DisguiseTitleId): void {
  emit('updateSettings', { disguiseTitleId, customDisguiseTitle: '' })
}

function isChecked(event: Event): boolean {
  return (event.target as HTMLInputElement).checked
}

function textOf(event: Event): string {
  return (event.target as HTMLInputElement).value
}

async function setNotifications(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  notificationNotice.value = ''
  if (!input.checked) {
    emit('updateSettings', { careNotifications: false })
    return
  }
  const answer = await askToNotify()
  if (answer !== 'granted') {
    const { denied, unsupported, unsupportedApple } = messages.value.notifications
    input.checked = false
    notificationNotice.value = answer === 'denied' ? denied : isApple.value && !isInstalled.value ? unsupportedApple : unsupported
    return
  }
  emit('updateSettings', { careNotifications: true })
}

async function copyBackup(): Promise<void> {
  if (!props.backupCode) return
  const copied = await copyText(props.backupCode)
  backupNotice.value = copied ? messages.value.backup.copied : ''
  if (copied) trackEvent('backup_exported', {})
}

function importCode(): void {
  isImporting.value = false
  const ok = props.importBackup(backupDraft.value)
  backupNotice.value = ok ? messages.value.backup.imported : messages.value.backup.invalid
  if (ok) backupDraft.value = ''
}
</script>

<template>
  <InstallCard :backup-code="backupCode" />

  <section class="card">
    <label class="field">
      <span>{{ messages.settings.petName }}</span>
      <input v-model="draftName" type="text" maxlength="12" autocomplete="off" @change="commitName">
    </label>
    <fieldset class="field">
      <legend>{{ messages.themes.heading }}</legend>
      <div class="switch">
        <button v-for="theme in THEME_IDS" :key="theme" type="button" :aria-pressed="settings.themeId === theme" @click="emit('updateSettings', { themeId: theme })">
          {{ messages.themes[theme].name }}
        </button>
      </div>
    </fieldset>
    <div class="field">
      <span>{{ messages.locale.label }}</span>
      <LocaleSwitcher :selected-locale="locale" :label="messages.locale.label" @select="setLocale" />
    </div>
    <label class="toggle">
      <input type="checkbox" :checked="isSoundOn" @change="setSound(isChecked($event))">
      <span>{{ messages.settings.sound }}<small>{{ messages.settings.soundHint }}</small></span>
    </label>
  </section>

  <section class="card">
    <fieldset class="field">
      <legend>{{ messages.settings.titleMode }}</legend>
      <div class="switch">
        <button v-for="option in TITLE_MODES" :key="option.id" type="button" :aria-pressed="settings.titleMode === option.id" @click="emit('updateSettings', { titleMode: option.id })">
          {{ messages.settings[option.key] }}
        </button>
      </div>
    </fieldset>
    <fieldset class="field">
      <legend>{{ messages.settings.titleVisibility }}</legend>
      <div class="switch">
        <button v-for="option in VISIBILITIES" :key="option.id" type="button" :aria-pressed="settings.titleVisibility === option.id" @click="emit('updateSettings', { titleVisibility: option.id })">
          {{ messages.settings[option.key] }}
        </button>
      </div>
    </fieldset>
    <template v-if="settings.titleMode === 'disguise'">
      <fieldset class="field">
        <legend>{{ messages.titles.heading }}</legend>
        <div class="chips">
          <button
            v-for="title in DISGUISE_TITLES"
            :key="title.id"
            type="button"
            :disabled="title.premium && !ownsWorkTitles"
            :aria-pressed="settings.disguiseTitleId === title.id && !settings.customDisguiseTitle"
            @click="pickTitle(title.id)"
          >
            {{ getDisguiseTitleLabel(title.id, locale) }}
            <em v-if="title.premium && !ownsWorkTitles">{{ messages.shop.packLabel }}</em>
          </button>
        </div>
      </fieldset>
      <label class="field">
        <span>{{ messages.settings.customTitle }}</span>
        <input type="text" autocomplete="off" :value="settings.customDisguiseTitle" @input="emit('updateSettings', { customDisguiseTitle: textOf($event) })">
      </label>
    </template>
    <label class="toggle">
      <input type="checkbox" :checked="settings.titleAnimationEnabled" @change="emit('updateSettings', { titleAnimationEnabled: isChecked($event) })">
      <span>{{ messages.settings.titleAnimation }}</span>
    </label>
  </section>

  <section class="card">
    <label class="toggle">
      <input type="checkbox" :checked="settings.careNotifications === true" @change="setNotifications">
      <span>{{ messages.notifications.toggle }}<small>{{ hasPush ? messages.notifications.hintPush : messages.notifications.hint }}</small></span>
    </label>
    <p v-if="notificationNotice" class="card__warning" role="status">{{ notificationNotice }}</p>
    <label class="toggle">
      <input type="checkbox" :checked="!analyticsConsent.optedOut.value" @change="analyticsConsent.setOptedOut(!isChecked($event))">
      <span>{{ messages.privacy.analytics }}<small>{{ messages.privacy.analyticsHint }}</small></span>
    </label>
    <a class="card__link" href="/privacy.html" target="_blank" rel="noopener">{{ messages.privacy.link }}</a>
  </section>

  <FeedbackCard />

  <details class="fold">
    <summary>{{ messages.guide.heading }}</summary>
    <template v-for="section in messages.guide.sections" :key="section.title">
      <h3>{{ section.title }}</h3>
      <ul>
        <li v-for="item in section.items" :key="item">{{ item }}</li>
      </ul>
    </template>
  </details>

  <details class="fold">
    <summary>{{ messages.backup.heading }}</summary>
    <p>{{ messages.backup.description }}</p>
    <button class="button button--small" type="button" :disabled="!backupCode" @click="copyBackup">{{ messages.backup.copy }}</button>
    <textarea v-model="backupDraft" rows="2" spellcheck="false" :placeholder="messages.backup.placeholder" :aria-label="messages.backup.placeholder" />
    <template v-if="isImporting">
      <p class="card__warning">{{ messages.backup.confirm }}</p>
      <div class="fold__row">
        <button class="button button--small" type="button" @click="isImporting = false">{{ messages.settings.resetCancel }}</button>
        <button class="button button--main button--small" type="button" @click="importCode">{{ messages.backup.import }}</button>
      </div>
    </template>
    <button v-else class="button button--small" type="button" :disabled="!backupDraft.trim()" @click="isImporting = true">{{ messages.backup.import }}</button>
    <p v-if="backupNotice" role="status">{{ backupNotice }}</p>
  </details>

  <details class="fold">
    <summary>{{ messages.settings.resetHeading }}</summary>
    <p>{{ messages.settings.resetDescription }}</p>
    <template v-if="isResetting">
      <p class="card__warning">{{ messages.settings.resetConfirmMessage }}</p>
      <div class="fold__row">
        <button class="button button--small" type="button" @click="isResetting = false">{{ messages.settings.resetCancel }}</button>
        <button class="button button--danger button--small" type="button" @click="emit('reset')">{{ messages.app.reset }}</button>
      </div>
    </template>
    <button v-else class="button button--small" type="button" @click="isResetting = true">{{ messages.app.reset }}</button>
  </details>
</template>
