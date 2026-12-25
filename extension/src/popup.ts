// Toolbar popup: see the pet, care for it, or move it between the website and the extension.
import { getSuggestedName, isSuggestedName } from '~/constants/petNames'
import { PACK_OUTFITS } from '~/constants/shop'
import type { PetAction, PetOutfitId, PetSpecies, PetState, PetStatus } from '~/types/pet'
import { type Entitlement, mergeEntitlements, normalizeEntitlements, ownsProduct } from '~/utils/entitlements'
import { getPetFace } from '~/utils/petFaces'
import { GameStage, supportsWebGL } from '~/game/stage'
import { type PetBackup, decodePetBackupWithPurchases, encodePetBackup } from '~/utils/petBackup'
import { getActiveStreak } from '~/utils/petStreak'
import { pickVoiceLine } from '~/utils/petVoice'
import { getMessages, pickLocale } from './messages'
import { getActionLimitInfo } from '~/utils/petActionLimit'
import { adoptPet, careFor, loadPet, remainingCare, serializePet, statusOf, visibleOutfit, wearOutfit } from './petCore'
import { ENTITLEMENTS_KEY, NOTIFY_KEY, PET_KEY, readStorage, writeStorage } from './storage'

const SPECIES: PetSpecies[] = ['cat', 'dog', 'hedgehog', 'rabbit', 'penguin', 'hamster']
const ACTIONS: PetAction[] = ['feed', 'play', 'sleep', 'wash']

const messages = getMessages()
const locale = pickLocale(navigator.language)
const root = document.getElementById('app')!
let pet: PetState | null = null
let entitlements: Entitlement[] = []
let flashLine = ''
let flashTimer: ReturnType<typeof setTimeout> | null = null
let actionTimer: ReturnType<typeof setTimeout> | null = null

// The same 3D friend as on the website. One canvas for the life of the popup: the rest of
// the view is rebuilt on every change and simply adopts it again.
const canvas = document.createElement('canvas')
canvas.className = 'scene__canvas'
let stage: GameStage | null = null

function showScene(holder: HTMLElement, species: PetSpecies, status: PetStatus, outfit: PetOutfitId | null): void {
  if (!supportsWebGL()) {
    const still = el('img', 'scene__still')
    still.src = `pets/${species}.webp`
    still.alt = ''
    holder.append(still)
    return
  }
  holder.append(canvas)
  requestAnimationFrame(() => {
    if (!stage) {
      stage = new GameStage(canvas)
      stage.setStill(matchMedia('(prefers-reduced-motion: reduce)').matches)
      stage.setInsets({ top: 58, right: 0, bottom: 8, left: 0 })
      canvas.addEventListener('click', () => stage?.stroke())
      stage.setOutfit(outfit)
      stage.setPet(species)
      stage.setMode('adopt')
      stage.start()
    }
    stage.setPet(species)
    stage.setOutfit(outfit)
    stage.setMood(status)
    stage.resize()
  })
}

void start()

async function start(): Promise<void> {
  pet = loadPet(await readStorage(PET_KEY), Date.now())
  entitlements = normalizeEntitlements(await readStorage(ENTITLEMENTS_KEY))
  // Opening the popup only looks; the pet is saved when you actually do something.
  render()
}

async function save(): Promise<void> {
  if (pet) await writeStorage({ [PET_KEY]: serializePet(pet) })
}

// A backup code replaces the pet but only adds purchases, never removes them.
async function applyBackup(backup: PetBackup): Promise<void> {
  // Same as the website: time since the code was made still counts.
  pet = loadPet(serializePet(backup.state), Date.now())
  entitlements = mergeEntitlements(entitlements, backup.entitlements)
  await writeStorage({ [ENTITLEMENTS_KEY]: entitlements })
  await save()
  render()
}

function render(): void {
  root.replaceChildren(pet ? renderPet(pet) : renderAdoption())
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text) node.textContent = text

  return node
}

function renderPet(state: PetState): HTMLElement {
  const now = Date.now()
  const status = statusOf(state, now)
  const view = el('div', 'pet')

  const hero = el('div', 'pet__hero')
  showScene(hero, state.species, status, visibleOutfit(state, entitlements))
  const heading = el('div', 'pet__heading')
  const name = el('strong', 'pet__name', state.name)
  const mood = el('span', 'pet__mood', messages.status.labels[status])
  heading.append(name, mood)
  const voice = el('p', 'pet__voice', flashLine || pickVoiceLine({
    pools: messages.voice,
    status,
    hour: new Date(now).getHours(),
    seed: Math.floor(now / 60000),
  }))
  view.append(heading)
  hero.append(voice)

  const stats = el('div', 'stats')
  for (const key of ['fullness', 'energy', 'cleanliness'] as const) {
    const row = el('div', `stat stat--${key}${state.stats[key] < 30 ? ' stat--low' : ''}`)
    const label = el('span', 'stat__label', messages.stats[key])
    const value = el('strong', 'stat__value', String(state.stats[key]))
    const track = el('span', 'stat__track')
    const fill = el('span', 'stat__fill')
    fill.style.width = `${state.stats[key]}%`
    track.append(fill)
    row.append(label, value, track)
    stats.append(row)
  }

  const remaining = remainingCare(state, now)
  const actions = el('div', 'actions')
  for (const action of ACTIONS) {
    const button = el('button', `action action--${action}`)
    button.type = 'button'
    button.disabled = remaining <= 0
    const icon = el('img')
    icon.src = `ui/${action}.webp`
    icon.alt = ''
    button.append(icon, el('span', '', messages.actions[action].label))
    button.addEventListener('click', () => void care(action))
    actions.append(button)
  }

  const streak = getActiveStreak(state.streak, now)
  const meta = el('p', 'meta', remaining > 0
    ? messages.actionLimit.remaining.replace('{remaining}', String(remaining)).replace('{limit}', String(getActionLimitInfo(state.actionLimit, now).limit))
    : messages.actionLimit.locked)
  if (streak > 0) meta.append(el('span', 'meta__streak', messages.streak.days.replace('{days}', String(streak))))

  view.append(hero, stats, actions, meta, renderMore(state))

  return view
}

async function care(action: PetAction): Promise<void> {
  if (!pet) return

  const outcome = careFor(pet, action, Date.now())
  if (!outcome.ok) return

  pet = outcome.state
  flashLine = messages.careFeedback.done[action]
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => {
    flashLine = ''
    render()
  }, 2200)
  stage?.setAction(action)
  if (actionTimer) clearTimeout(actionTimer)
  actionTimer = setTimeout(() => {
    stage?.setAction(null)
    stage?.celebrateCare()
  }, 1400)
  await save()
  render()
}

function renderMore(state: PetState): HTMLElement {
  const details = el('details', 'more')
  details.append(el('summary', '', messages.settings.settingsTab))

  const notify = el('label', 'toggle')
  const checkbox = el('input')
  checkbox.type = 'checkbox'
  void readStorage<boolean>(NOTIFY_KEY).then((value) => {
    checkbox.checked = value === true
  })
  checkbox.addEventListener('change', () => void writeStorage({ [NOTIFY_KEY]: checkbox.checked }))
  notify.append(checkbox, el('span', '', messages.notifications.toggle))

  const backupTitle = el('strong', 'more__title', messages.backup.heading)
  const backupHint = el('small', 'more__hint', messages.backup.description)
  const copy = el('button', 'ghost', messages.backup.copy)
  copy.type = 'button'
  copy.addEventListener('click', () => {
    void navigator.clipboard.writeText(encodePetBackup(state, entitlements)).then(() => {
      copy.textContent = messages.backup.copied
    })
  })

  const input = el('textarea', 'code')
  input.rows = 2
  input.placeholder = messages.backup.placeholder
  const importButton = el('button', 'ghost', messages.backup.import)
  importButton.type = 'button'
  const notice = el('small', 'more__notice')
  importButton.addEventListener('click', () => {
    if (!input.value.trim() || !confirm(messages.backup.confirm)) return

    const backup = decodePetBackupWithPurchases(input.value, Date.now())
    if (!backup) {
      notice.textContent = messages.backup.invalid
      return
    }

    void applyBackup(backup)
  })

  const outfits = [
    ...(ownsProduct(entitlements, 'outfit-pack') ? PACK_OUTFITS : []),
    ...state.season.outfits,
  ]
  if (outfits.length > 0) details.append(renderOutfits(state, outfits))
  details.append(notify, backupTitle, backupHint, copy, input, importButton, notice)

  return details
}

function renderOutfits(state: PetState, outfits: readonly PetOutfitId[]): HTMLElement {
  const group = el('div', 'outfits')
  group.append(el('strong', 'more__title', messages.shop.outfitHeading))
  const list = el('div', 'outfits__list')
  const current = state.settings.outfit ?? null

  for (const outfit of [null, ...outfits]) {
    const label = outfit ? messages.shop.outfits[outfit] : messages.shop.outfitNone
    const option = el('button', `outfits__option${outfit === current ? ' outfits__option--active' : ''}`)
    option.type = 'button'
    option.title = label
    option.setAttribute('aria-label', label)
    option.setAttribute('aria-pressed', String(outfit === current))
    const photo = el('img', 'outfits__art')
    photo.src = outfit ? `pets/dressed/${state.species}-${outfit}.webp` : `pets/${state.species}.webp`
    photo.alt = ''
    option.append(photo)
    option.addEventListener('click', () => {
      if (!pet) return
      pet = wearOutfit(pet, outfit, Date.now())
      void save().then(() => {
        render()
        root.querySelector<HTMLDetailsElement>('.more')?.setAttribute('open', '')
      })
    })
    list.append(option)
  }

  group.append(list)

  return group
}

function renderAdoption(): HTMLElement {
  const view = el('div', 'adopt')
  view.append(el('strong', 'adopt__title', messages.setup.title))

  const scene = el('div', 'pet__hero')
  const grid = el('div', 'adopt__grid')
  let chosen: PetSpecies = 'cat'
  showScene(scene, chosen, 'happy', null)
  const nameInput = el('input', 'adopt__name')
  nameInput.maxLength = 12
  nameInput.value = getSuggestedName(chosen, locale)

  for (const species of SPECIES) {
    const option = el('button', `adopt__option${species === chosen ? ' adopt__option--active' : ''}`)
    option.type = 'button'
    option.setAttribute('aria-label', messages.species[species].label)
    const face = el('img', 'adopt__art')
    face.src = getPetFace(species, 'happy')
    face.alt = ''
    option.append(face)
    option.addEventListener('click', () => {
      if (!nameInput.value.trim() || isSuggestedName(nameInput.value, chosen)) nameInput.value = getSuggestedName(species, locale)
      chosen = species
      stage?.setPet(species)
      grid.querySelectorAll('.adopt__option').forEach((node) => node.classList.remove('adopt__option--active'))
      option.classList.add('adopt__option--active')
    })
    grid.append(option)
  }

  const start = el('button', 'primary', messages.setup.naming.start)
  start.type = 'button'
  start.addEventListener('click', () => {
    pet = adoptPet(chosen, nameInput.value.trim() || getSuggestedName(chosen, locale), Date.now())
    void save().then(render)
  })

  const moveHint = el('small', 'adopt__move', messages.backup.description)
  view.append(scene, grid, nameInput, start, moveHint, renderImportOnly())

  return view
}

function renderImportOnly(): HTMLElement {
  const details = el('details', 'more')
  details.append(el('summary', '', messages.backup.heading))
  const input = el('textarea', 'code')
  input.rows = 2
  input.placeholder = messages.backup.placeholder
  const button = el('button', 'ghost', messages.backup.import)
  button.type = 'button'
  const notice = el('small', 'more__notice')
  button.addEventListener('click', () => {
    const backup = decodePetBackupWithPurchases(input.value, Date.now())
    if (!backup) {
      notice.textContent = messages.backup.invalid
      return
    }

    void applyBackup(backup)
  })
  details.append(input, button, notice)

  return details
}
