import { readonly, ref } from 'vue'
import { type Sound, SoundBox, type Tune } from '~/game/sound'

const SOUND_KEY = 'tab-pet:sound'

// One player for the page. Off until someone turns it on: this game lives in work tabs.
const isOn = ref(false)
let context: AudioContext | null = null
let box: SoundBox | null = null
let tune: Tune | null = 'island'
let timer: ReturnType<typeof setInterval> | null = null
let isListening = false

export function useSound() {
  return { isOn: readonly(isOn), restoreSound, setSound, playSound, setTune }
}

function restoreSound(): void {
  try {
    isOn.value = localStorage.getItem(SOUND_KEY) === '1'
  } catch {
    // Blocked storage: sound just starts off.
  }
  if (isListening) return
  isListening = true
  // Browsers only let a page make noise after the visitor has touched it.
  window.addEventListener('pointerdown', wake)
  window.addEventListener('keydown', wake)
  document.addEventListener('visibilitychange', syncPlayback)
}

function setSound(on: boolean): void {
  isOn.value = on
  trackEvent('sound_toggled', { enabled: on })
  try {
    if (on) localStorage.setItem(SOUND_KEY, '1')
    else localStorage.removeItem(SOUND_KEY)
  } catch {
    // The choice still holds for this visit.
  }
  wake()
  syncPlayback()
}

function playSound(sound: Sound, step = 0): void {
  if (isOn.value && box && context?.state === 'running') box.play(sound, step)
}

function setTune(next: Tune | null): void {
  tune = next
  box?.setTune(tune)
}

function wake(): void {
  if (!isOn.value || context?.state === 'running') return
  try {
    context ??= new AudioContext()
    if (!box) {
      box = new SoundBox(context)
      box.setTune(tune)
    }
    syncPlayback()
  } catch {
    // No Web Audio: the game is simply quiet.
  }
}

// Music never plays from a tab nobody is looking at.
function syncPlayback(): void {
  if (!context) return
  if (isOn.value && document.visibilityState === 'visible') {
    void context.resume().catch(() => {})
    timer ??= setInterval(() => box?.schedule(), 200)
  } else {
    void context.suspend().catch(() => {})
    if (timer) clearInterval(timer)
    timer = null
  }
}
