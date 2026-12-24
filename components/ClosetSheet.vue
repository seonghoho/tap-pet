<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { SEASON_OUTFITS, SEASON_STAMPS } from '~/constants/seasons'
import { PACK_OUTFITS, PREMIUM_TITLE_IDS, SHOP_PRODUCTS, SHOP_PRODUCT_IDS, type ShopProductId } from '~/constants/shop'
import { getDisguiseTitleLabel } from '~/constants/titles'
import type { PetOutfitId, PetSpecies } from '~/types/pet'

const props = defineProps<{
  species: PetSpecies
  // What the pet is wearing on the island right now, tried on or owned.
  wearing: PetOutfitId | null
  // Season clothes: already earned, and the one to earn right now.
  earned: readonly PetOutfitId[]
  offered: PetOutfitId | null
}>()

const emit = defineEmits<{
  wear: [outfit: PetOutfitId | null]
}>()

const { locale, messages } = useLocale()
const shop = useEntitlements()
const purchases = usePurchases()
const orderId = ref('')
const restoreNotice = ref('')
const isRestoring = ref(false)
const ownsOutfits = computed(() => shop.owns('outfit-pack'))
const groups = computed(() => [
  { label: messages.value.shop.outfitHeading, outfits: [null, ...PACK_OUTFITS] as (PetOutfitId | null)[] },
  // Everything earned so far, and what this season has to offer.
  { label: messages.value.season.clothes, outfits: SEASON_OUTFITS.filter((outfit) => props.earned.includes(outfit) || outfit === props.offered) },
].filter((group) => group.outfits.length > 0))
const hint = computed(() => {
  if (props.wearing && SEASON_OUTFITS.includes(props.wearing)) {
    return props.earned.includes(props.wearing) ? '' : messages.value.season.tryOnHint.replace('{count}', String(SEASON_STAMPS))
  }
  if (ownsOutfits.value) return ''

  return props.wearing ? messages.value.game.tryOnLocked : messages.value.game.tryOnHint
})
const products = computed(() =>
  SHOP_PRODUCT_IDS.map((id) => ({
    id,
    copy: messages.value.shop.products[id],
    price: SHOP_PRODUCTS[id].price,
    orderId: shop.entitlements.value.find((entitlement) => entitlement.productId === id)?.orderId ?? null,
  })),
)

onMounted(() => trackEvent('shop_viewed', { source: 'closet' }))

function buttonLabel(id: ShopProductId, price: number): string {
  if (!purchases.isEnabled.value) return messages.value.shop.comingSoon
  if (purchases.pendingProduct.value === id) return messages.value.shop.opening
  const formatted = new Intl.NumberFormat(locale.value === 'en' ? 'en-US' : locale.value, { style: 'currency', currency: 'KRW' }).format(price)

  return messages.value.shop.buy.replace('{price}', formatted)
}

async function restore(): Promise<void> {
  if (!orderId.value.trim() || isRestoring.value) return
  isRestoring.value = true
  const ok = await purchases.restore(orderId.value)
  isRestoring.value = false
  restoreNotice.value = ok ? messages.value.shop.restored : messages.value.shop.restoreFailed
  if (ok) orderId.value = ''
}
</script>

<template>
  <template v-for="group in groups" :key="group.label">
    <h3 v-if="group.outfits[0] !== null" class="closet__title">{{ group.label }}</h3>
    <div class="closet" role="group" :aria-label="group.label">
      <button
        v-for="outfit in group.outfits"
        :key="outfit ?? 'none'"
        class="closet__item"
        type="button"
        :aria-pressed="wearing === outfit"
        @click="emit('wear', outfit)"
      >
        <img class="photo" :src="outfit ? `/pets/dressed/${species}-${outfit}.webp` : `/pets/${species}.webp`" alt="">
        <span>{{ outfit ? messages.shop.outfits[outfit] : messages.shop.outfitNone }}</span>
        <small v-if="outfit && outfit === offered && !earned.includes(outfit)">{{ messages.season.price.replace('{count}', String(SEASON_STAMPS)) }}</small>
      </button>
    </div>
  </template>
  <p v-if="hint" class="closet__hint" role="status">{{ hint }}</p>

  <section v-for="product in products" :key="product.id" class="card card--product" :aria-label="product.copy.name">
    <h3>{{ product.copy.name }}</h3>
    <p>{{ product.copy.detail }}</p>
    <p v-if="product.id === 'work-title-pack'" class="chips">
      <span v-for="id in PREMIUM_TITLE_IDS" :key="id">{{ getDisguiseTitleLabel(id, locale) }}</span>
    </p>
    <p v-if="product.orderId" class="card__done">
      {{ messages.shop.owned }}
      <small>{{ messages.shop.orderNumber.replace('{orderId}', product.orderId) }}</small>
    </p>
    <button
      v-else
      class="button button--main button--small"
      type="button"
      :disabled="!purchases.isEnabled.value || purchases.pendingProduct.value !== null"
      @click="purchases.buy(product.id, product.copy.name)"
    >
      {{ buttonLabel(product.id, product.price) }}
    </button>
  </section>
  <p class="sheet__note">{{ messages.shop.description }}</p>

  <details v-if="purchases.isEnabled.value" class="fold">
    <summary>{{ messages.shop.restoreTitle }}</summary>
    <p>{{ messages.shop.restoreHint }}</p>
    <form class="fold__row" @submit.prevent="restore">
      <input v-model="orderId" type="text" autocomplete="off" spellcheck="false" :placeholder="messages.shop.restorePlaceholder" :aria-label="messages.shop.restorePlaceholder">
      <button class="button button--small" type="submit" :disabled="isRestoring || !orderId.trim()">{{ messages.shop.restoreButton }}</button>
    </form>
    <p v-if="restoreNotice" role="status">{{ restoreNotice }}</p>
  </details>
</template>
