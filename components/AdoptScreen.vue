<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getSuggestedName, isSuggestedName } from '~/constants/petNames'
import type { PetSettings, PetSpecies, TitleMode } from '~/types/pet'
import { getPetFace } from '~/utils/petArt'

// Meeting your friend: flip through the six on their podium, name one, go home together.
const SPECIES: PetSpecies[] = ['cat', 'dog', 'hedgehog', 'rabbit', 'penguin', 'hamster']
const TITLE_MODES: TitleMode[] = ['status', 'disguise']

const props = defineProps<{
  species: PetSpecies
  titleMode: TitleMode
  // Phones have no tab to hide, so they are not asked about it.
  asksTitleMode: boolean
  invitedSpecies?: PetSpecies | null
  unreadable?: boolean
  // Shown instead of the invite line when a friend's dare is waiting.
  dare?: string
  importBackup: (code: string) => boolean
}>()

const emit = defineEmits<{
  browse: [species: PetSpecies]
  select: [species: PetSpecies, name: string]
  updateSettings: [settings: Partial<PetSettings>]
}>()

const { locale, messages } = useLocale()
const { isApple, isInstalled } = useInstall()
const draftName = ref(getSuggestedName(props.species, locale.value))
const label = computed(() => messages.value.species[props.species].label)
// A fresh home-screen app on an iPhone starts empty: most people opening it bring a friend.
const isLikelyMoving = isApple.value && isInstalled.value
const isMoving = ref(isLikelyMoving)
const movingCode = ref('')
const isCodeWrong = ref(false)
const isInvite = computed(() => props.invitedSpecies === props.species)

watch([() => props.species, locale], ([species, language], [previous]) => {
  // Keep a name the visitor typed; swap only untouched defaults.
  if (!draftName.value.trim() || isSuggestedName(draftName.value, previous)) draftName.value = getSuggestedName(species, language)
})

function step(direction: 1 | -1): void {
  const index = SPECIES.indexOf(props.species)
  emit('browse', SPECIES[(index + direction + SPECIES.length) % SPECIES.length]!)
}

function moveIn(): void {
  isCodeWrong.value = !props.importBackup(movingCode.value)
}

function start(): void {
  emit('select', props.species, draftName.value.trim() || getSuggestedName(props.species, locale.value))
}
</script>

<template>
  <section class="adopt" aria-labelledby="adopt-title">
    <header class="adopt__intro">
      <p v-if="dare" class="adopt__invite">{{ dare }}</p>
      <p v-else-if="isInvite" class="adopt__invite">{{ messages.setup.invite.eyebrow }}</p>
      <h1 id="adopt-title">{{ messages.setup.title }}</h1>
      <p v-if="unreadable" class="adopt__warning" role="alert">{{ messages.setup.unreadableSave }}</p>
    </header>

    <button class="adopt__arrow adopt__arrow--previous" type="button" :aria-label="messages.game.previous" @click="step(-1)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
    </button>
    <button class="adopt__arrow adopt__arrow--next" type="button" :aria-label="messages.game.next" @click="step(1)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
    </button>

    <form class="adopt__card" @submit.prevent="start">
      <div class="adopt__faces" role="radiogroup" :aria-label="messages.setup.title">
        <button
          v-for="option in SPECIES"
          :key="option"
          class="adopt__face"
          :class="{ 'adopt__face--active': option === species }"
          type="button"
          role="radio"
          :aria-checked="option === species"
          :aria-label="messages.species[option].label"
          @click="emit('browse', option)"
        >
          <img :src="getPetFace(option, option === species ? 'excited' : 'happy')" alt="">
        </button>
      </div>

      <div class="adopt__about" aria-live="polite">
        <h2>{{ label }}</h2>
        <p>{{ messages.species[species].description }}</p>
      </div>

      <label class="adopt__name">
        <span>{{ messages.setup.naming.title }}</span>
        <input v-model="draftName" type="text" maxlength="12" autocomplete="off">
      </label>

      <fieldset v-if="asksTitleMode" class="adopt__mode">
        <legend>{{ messages.setup.titleChoice.label }}</legend>
        <div class="switch">
          <button
            v-for="mode in TITLE_MODES"
            :key="mode"
            type="button"
            :aria-pressed="titleMode === mode"
            @click="emit('updateSettings', { titleMode: mode })"
          >
            {{ messages.setup.titleChoice[mode] }}
          </button>
        </div>
      </fieldset>

      <button class="button button--main" type="submit">{{ messages.setup.naming.start }}</button>
      <button v-if="!isMoving" class="adopt__move" type="button" @click="isMoving = true">{{ messages.backup.adoptOpen }}</button>
      <div v-else class="adopt__moving" :class="{ 'adopt__moving--first': isLikelyMoving }">
        <strong>{{ messages.backup.adoptOpen }}</strong>
        <textarea v-model="movingCode" rows="2" spellcheck="false" :placeholder="messages.backup.placeholder" :aria-label="messages.backup.placeholder" @input="isCodeWrong = false" />
        <button class="button button--small" type="button" :disabled="!movingCode.trim()" @click="moveIn">{{ messages.backup.import }}</button>
        <p v-if="isCodeWrong" class="adopt__wrong" role="alert">{{ messages.backup.invalid }}</p>
      </div>
      <small class="adopt__note">{{ messages.setup.localSave }}</small>
    </form>
  </section>
</template>
