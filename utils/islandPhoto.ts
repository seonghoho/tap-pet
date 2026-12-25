import { DISPLAY, FONT, INK, roundRect } from '~/utils/petShareCard'

// Photographs people take of their island: what the camera sees, and the frame around it.
export type Frame = { x: number, y: number, width: number, height: number }

export const PHOTO_WIDTH = 1080
const PHOTO_RATIO = 4 / 5
const EDGE = 44
const CAPTION = 190
// Room for the buttons above and below the viewfinder.
const ABOVE = 80
const BELOW = 148

// The part of the screen that ends up in the photograph.
export function getViewfinder(screen: { width: number, height: number }): Frame {
  const free = Math.max(120, screen.height - ABOVE - BELOW)
  const width = Math.round(Math.max(96, Math.min(screen.width - 32, free * PHOTO_RATIO)))
  const height = Math.round(width / PHOTO_RATIO)

  return { x: Math.round((screen.width - width) / 2), y: Math.round(ABOVE + (free - height) / 2), width, height }
}

// White paper with a wide lower edge: whose island, which day, and where to find it.
export async function framePhoto(picture: HTMLCanvasElement, caption: { name: string, date: string, site: string }): Promise<Blob> {
  await document.fonts?.ready
  const height = PHOTO_WIDTH / PHOTO_RATIO
  const canvas = document.createElement('canvas')
  canvas.width = PHOTO_WIDTH + EDGE * 2
  canvas.height = height + EDGE + CAPTION
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available.')
  context.fillStyle = '#fffdf8'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.save()
  roundRect(context, EDGE, EDGE, PHOTO_WIDTH, height, 28)
  context.clip()
  context.drawImage(picture, EDGE, EDGE, PHOTO_WIDTH, height)
  context.restore()

  const middle = height + EDGE + CAPTION / 2
  const half = PHOTO_WIDTH / 2 - 20
  context.textBaseline = 'middle'
  context.textAlign = 'left'
  context.fillStyle = INK
  context.font = `400 66px ${DISPLAY}`
  context.fillText(caption.name, EDGE + 16, middle, half + 80)
  context.textAlign = 'right'
  context.font = `600 34px ${FONT}`
  context.fillStyle = '#7d6480'
  context.fillText(caption.date, canvas.width - EDGE - 16, middle - 24, half - 80)
  context.font = `700 32px ${FONT}`
  context.fillStyle = '#e0406b'
  context.fillText(caption.site, canvas.width - EDGE - 16, middle + 26, half - 80)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create image.'))), 'image/jpeg', 0.9)
  })
}
