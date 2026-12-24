// Runs inside the browser page opened by tools/render-sprites.mjs.
import { snapshot, renderPortrait } from '~/game/portrait'
import { CLAY_ICONS } from './clayIcons'

async function toWebp(png: string, quality = 0.86): Promise<string> {
  const image = new Image()
  image.src = png
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  canvas.getContext('2d')!.drawImage(image, 0, 0)

  return canvas.toDataURL('image/webp', quality)
}

Object.assign(window, {
  studio: {
    icons: Object.keys(CLAY_ICONS),
    portrait: renderPortrait,
    toWebp,
    icon(name: string, size: number) {
      const model = CLAY_ICONS[name]!()
      if (name !== 'settings' && name !== 'heart' && name !== 'closet') model.rotation.y = -0.28

      return snapshot(model, { y: 0.02, height: 1.62, pitch: name === 'feed' ? 0.42 : 0.16 }, size, 'image/webp')
    },
  },
})
document.title = 'studio'
