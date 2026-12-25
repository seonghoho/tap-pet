<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getSuggestedName } from '~/constants/petNames'
import type { PetFriend, PetOutfitId, PetSpecies } from '~/types/pet'
import type { Household } from '~/utils/shareLink'

// Everyone there is to meet: who is out now, who is resting, and who has not come yet.
const SPECIES: PetSpecies[] = ['cat', 'dog', 'hedgehog', 'rabbit', 'penguin', 'hamster']

const props = defineProps<{
  // The friend who is out.
  species: PetSpecies
  name: string
  level: number
  friends: readonly PetFriend[]
  // What the next friend costs; null when everyone is here.
  price: number | null
  coins: number
  outfit: PetOutfitId | null
  // Everyone together, for a card; null while the first friend is alone.
  household: Household | null
}>()

const emit = defineEmits<{
  call: [species: PetSpecies]
  invite: [species: PetSpecies, name: string]
}>()

const { locale, messages } = useLocale()
const copy = computed(() => messages.value.friends)
const chosen = ref<PetSpecies | null>(null)
const newName = ref('')
const pages = computed(() => SPECIES.map((species) => {
  const resting = props.friends.find((friend) => friend.species === species)
  const isOut = species === props.species

  return {
    species,
    isOut,
    isMet: isOut || Boolean(resting),
    title: isOut ? props.name : resting?.name ?? messages.value.species[species].label,
    level: isOut ? props.level : resting?.growth.level,
  }
}))
const page = computed(() => pages.value.find(({ species }) => species === chosen.value) ?? null)
const missing = computed(() => Math.max(0, (props.price ?? 0) - props.coins))

watch(chosen, (species) => {
  newName.value = species ? getSuggestedName(species, locale.value) : ''
})

function invite(): void {
  if (chosen.value && missing.value === 0) emit('invite', chosen.value, newName.value.trim() || getSuggestedName(chosen.value, locale.value))
}
</script>

<template>
  <div v-if="page" class="offer friend-offer" aria-live="polite">
    <img class="photo" :src="`/pets/${page.species}.webp`" alt="">
    <div>
      <strong>{{ page.title }}</strong>
      <p>{{ messages.species[page.species].description }}</p>
    </div>
    <p v-if="page.isOut" class="friend-offer__state">{{ copy.out }}</p>
    <button v-else-if="page.isMet" class="button button--main button--small" type="button" @click="emit('call', page.species)">
      {{ copy.call.replace('{name}', page.title) }}
    </button>
    <p v-else-if="missing" class="friend-offer__state">{{ messages.island.missing.replace('{coins}', String(missing)) }}</p>
    <form v-else class="friend-offer__form" @submit.prevent="invite">
      <input v-model="newName" type="text" maxlength="12" autocomplete="off" :aria-label="messages.setup.naming.title">
      <button class="button button--main button--small offer__buy" type="submit">
        <img src="/ui/coin.webp" alt="">{{ copy.invite.replace('{price}', String(price)) }}
      </button>
    </form>
  </div>
  <p v-else class="closet__hint">{{ copy.hint }}</p>

  <section class="decor" :aria-label="copy.title">
    <h3>{{ copy.count.replace('{count}', String(friends.length + 1)).replace('{total}', String(SPECIES.length)) }}</h3>
    <div class="decor__row">
      <button
        v-for="item in pages"
        :key="item.species"
        class="closet__item friend"
        :class="{ 'friend--unmet': !item.isMet }"
        type="button"
        :aria-pressed="chosen === item.species"
        @click="chosen = chosen === item.species ? null : item.species"
      >
        <img class="photo" :src="`/pets/${item.species}.webp`" alt="">
        <span>{{ item.title }}</span>
        <small v-if="item.isMet">Lv.{{ item.level }} · {{ item.isOut ? copy.outShort : copy.resting }}</small>
        <small v-else class="price"><img src="/ui/coin.webp" alt="">{{ price }}</small>
      </button>
    </div>
  </section>

  <ShareCardButton
    v-if="household"
    :species="species"
    :name="name"
    :level="level"
    :streak-days="0"
    :outfit="outfit"
    :household="household"
    source="friends"
    :label="messages.shareCard.groupButton"
  />
</template>
