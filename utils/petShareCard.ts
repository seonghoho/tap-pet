import type { PetOutfitId, PetSpecies } from '~/types/pet'

export const SHARE_CARD_WIDTH = 1080
export const SHARE_CARD_HEIGHT = 1350

export type ShareCardInput = {
  species: PetSpecies
  outfit?: PetOutfitId | null
  // Everyone else in the picture, when it is of the whole household.
  others?: readonly { species: PetSpecies, outfit: PetOutfitId | null }[]
  name: string
  subtitle: string
  highlight: string
  footer: string
  // Site host printed under the footer so people who only see the image can find us.
  link?: string
}

export const INK = '#4b2f4f'
export const FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif'
export const DISPLAY = `"Bagel Fat One", "Mochiy Pop One", ${FONT}`

export type ShareCardFormat = 'video' | 'photo'
export type ShareResult = 'shared' | 'downloaded' | 'cancelled'

// The still card (feed/story friendly): the 3D friend cheering on its hill.
export async function renderShareCard(input: ShareCardInput): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = SHARE_CARD_WIDTH
  canvas.height = SHARE_CARD_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available.')

  const [{ renderPortrait, renderGroupPortrait }, { SPECIES }] = await Promise.all([
    import('~/game/portrait'),
    import('~/game/species'),
    document.fonts?.ready,
  ])
  const picture = input.others?.length
    ? renderGroupPortrait({ species: input.species, outfit: input.outfit ?? null }, input.others, 860)
    : renderPortrait({ species: input.species, status: 'excited', cheering: true, outfit: input.outfit, size: 860 })
  const pet = await loadImage(picture)
  drawBackdrop(context, SPECIES[input.species].sky)
  context.drawImage(pet, SHARE_CARD_WIDTH / 2 - 430, 60, 860, 860)
  drawCaption(context, input)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create image.'))), 'image/png')
  })
}

export function drawBackdrop(context: CanvasRenderingContext2D, sky: { top: string, bottom: string }): void {
  const middle = SHARE_CARD_WIDTH / 2

  const fill = context.createLinearGradient(0, 0, 0, SHARE_CARD_HEIGHT)
  fill.addColorStop(0, sky.top)
  fill.addColorStop(0.7, sky.bottom)
  context.fillStyle = fill
  context.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT)
  context.fillStyle = '#a4dc78'
  context.beginPath()
  context.ellipse(middle, 1130, 900, 330, 0, 0, Math.PI * 2)
  context.fill()
}

export function drawCaption(context: CanvasRenderingContext2D, input: ShareCardInput): void {
  const middle = SHARE_CARD_WIDTH / 2
  context.fillStyle = '#fffdf8'
  roundRect(context, 80, 900, SHARE_CARD_WIDTH - 160, 370, 72)
  context.fill()

  context.textAlign = 'center'
  context.font = `400 40px ${DISPLAY}`
  const pillWidth = Math.min(SHARE_CARD_WIDTH - 260, context.measureText(input.highlight).width + 88)
  context.fillStyle = '#ffcb2e'
  roundRect(context, middle - pillWidth / 2, 856, pillWidth, 88, 44)
  context.fill()
  context.fillStyle = INK
  context.fillText(input.highlight, middle, 915, SHARE_CARD_WIDTH - 300)

  context.font = `400 108px ${DISPLAY}`
  context.fillText(input.name, middle, 1062, SHARE_CARD_WIDTH - 260)

  context.font = `600 38px ${FONT}`
  context.fillStyle = '#7d6480'
  context.fillText(input.subtitle, middle, 1126, SHARE_CARD_WIDTH - 260)

  context.font = `600 32px ${FONT}`
  context.fillText(input.footer, middle, input.link ? 1188 : 1206, SHARE_CARD_WIDTH - 260)

  if (input.link) {
    context.fillStyle = '#e0406b'
    context.font = `700 36px ${FONT}`
    context.fillText(input.link, middle, 1236, SHARE_CARD_WIDTH - 260)
  }
}

// Uses the system share sheet when it can take files, otherwise saves the file.
// The link rides inside the text too: many share targets drop `url` when files are attached.
export async function shareOrDownloadCard(
  blob: Blob,
  fileName: string,
  text: string,
  url?: string,
): Promise<ShareResult> {
  const file = new File([blob], fileName, { type: blob.type })
  const textWithLink = url ? `${text}\n${url}` : text

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: textWithLink })

      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    }
  }

  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)

  return 'downloaded'
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not load pet image.'))
    image.src = src
  })
}

export function roundRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  context.beginPath()
  context.moveTo(x + radius, y)
  context.arcTo(x + width, y, x + width, y + height, radius)
  context.arcTo(x + width, y + height, x, y + height, radius)
  context.arcTo(x, y + height, x, y, radius)
  context.arcTo(x, y, x + width, y, radius)
  context.closePath()
}
