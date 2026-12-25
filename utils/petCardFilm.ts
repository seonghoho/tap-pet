import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, type ShareCardInput, drawBackdrop, drawCaption } from './petShareCard'

// Two thirds of the still card: sharp on a phone, small enough to send in a chat.
const SCALE = 2 / 3
const FRAMES_PER_SECOND = 30
// Slower than this and the film would only stutter.
const SLOWEST_FRAME_MS = 120

// MP4 first: chat apps and photo albums play it everywhere.
const FILM_TYPES = ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1.4D401F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']

export function pickFilmType(isSupported: (type: string) => boolean): string | null {
  return FILM_TYPES.find(isSupported) ?? null
}

export function filmType(): string | null {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null

  return pickFilmType((type) => MediaRecorder.isTypeSupported(type))
}

export function filmExtension(type: string): string {
  return type.startsWith('video/mp4') ? 'mp4' : 'webm'
}

// Films the card on the given canvas, live. Null when this device cannot make a smooth one,
// or when `signal` calls it off.
export async function filmShareCard(
  canvas: HTMLCanvasElement,
  input: ShareCardInput,
  options: { type: string, signal: AbortSignal, onProgress: (done: number) => void },
): Promise<Blob | null> {
  const { type, signal, onProgress } = options
  const [{ createPetFilm, FILM_SECONDS }, { SPECIES }, { stageRest }] = await Promise.all([
    import('~/game/petFilm'),
    import('~/game/species'),
    import('~/game/stage'),
    document.fonts?.ready,
  ])
  if (signal.aborted) return null

  canvas.width = SHARE_CARD_WIDTH * SCALE
  canvas.height = SHARE_CARD_HEIGHT * SCALE
  const context = canvas.getContext('2d')
  if (!context) return null
  context.scale(SCALE, SCALE)
  const caption = layer((c) => drawCaption(c, input))
  const backdrop = layer((c) => drawBackdrop(c, SPECIES[input.species].sky))

  const drawCard = (pet?: HTMLCanvasElement) => {
    context.drawImage(backdrop, 0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT)
    if (pet) context.drawImage(pet, SHARE_CARD_WIDTH / 2 - 500, -60, 1000, 1000)
    context.drawImage(caption, 0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT)
  }
  // Something to look at while the friend gets ready.
  drawCard()
  await new Promise((resolve) => setTimeout(resolve, 60))
  if (signal.aborted) return null

  stageRest.on = true
  const film = createPetFilm({ species: input.species, outfit: input.outfit ?? null }, input.others ?? [], 800)
  let recorder: MediaRecorder | null = null
  try {
    const draw = (time: number) => {
      film.draw(time)
      drawCard(film.canvas)
    }
    // The first frames build shaders; keep that out of the film.
    draw(0)
    await nextFrame(signal)
    draw(0)

    recorder = new MediaRecorder(canvas.captureStream(FRAMES_PER_SECOND), { mimeType: type, videoBitsPerSecond: 3_500_000 })
    const chunks: Blob[] = []
    recorder.ondataavailable = ({ data }) => {
      if (data.size > 0) chunks.push(data)
    }
    const stopped = new Promise<void>((resolve, reject) => {
      recorder!.onstop = () => resolve()
      recorder!.onerror = () => reject(new Error('Could not film the card.'))
    })
    // Handled below; a failure before then must not count as unhandled.
    stopped.catch(() => {})
    recorder.start()

    const start = performance.now()
    let frames = 0
    for (let time = 0; time < FILM_SECONDS;) {
      const now = await nextFrame(signal)
      time = Math.max(0, now - start) / 1000
      frames += 1
      // A hidden tab stops drawing, and a slow machine falls behind.
      if (time > 0.8 && (time * 1000) / frames > SLOWEST_FRAME_MS) return null
      draw(Math.min(time, FILM_SECONDS))
      onProgress(Math.min(1, time / FILM_SECONDS))
    }
    recorder.stop()
    await stopped
    const blob = new Blob(chunks, { type: type.split(';')[0] })

    return blob.size > 0 && !signal.aborted ? blob : null
  } catch (error) {
    if (signal.aborted) return null
    throw error
  } finally {
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    film.dispose()
    stageRest.on = false
  }
}

function layer(paint: (context: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = SHARE_CARD_WIDTH * SCALE
  canvas.height = SHARE_CARD_HEIGHT * SCALE
  const context = canvas.getContext('2d')!
  context.scale(SCALE, SCALE)
  paint(context)

  return canvas
}

function nextFrame(signal: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('Called off.'))
      return
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      reject(new Error('Called off.'))
    }
    const frame = requestAnimationFrame((now) => {
      signal.removeEventListener('abort', stop)
      resolve(now)
    })
    signal.addEventListener('abort', stop, { once: true })
  })
}
