// Runs inside the browser page opened by tools/render-sprites.mjs.
import { snapshot, renderPortrait } from '~/game/portrait'
import { GameStage } from '~/game/stage'
import type { PetIsland, PetLevelUnlockId, PetOutfitId, PetSpecies } from '~/types/pet'
import { PET_LEVEL_UNLOCKS } from '~/utils/petLevelUnlocks'
import { CLAY_ICONS } from './clayIcons'

// A whole decorated island, as the game itself shows it.
async function island(species: PetSpecies, placed: PetIsland['placed'], outfit: PetOutfitId | null): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:fixed;inset:0;width:40px;height:21px'
  document.body.append(canvas)
  const stage = new GameStage(canvas, 'high')
  stage.setHome('', new Set(PET_LEVEL_UNLOCKS.map((unlock): PetLevelUnlockId => unlock.id)))
  stage.setDecor(placed)
  stage.setOutfit(outfit)
  stage.setInsets({ top: -110, right: 0, bottom: 70, left: 0 })
  stage.setOverview(true)
  stage.setMood('happy')
  await stage.prepare(species, true)
  stage.setMode('home')
  // Let the friend settle in at stamp size; only the last frame is worth drawing large.
  for (let i = 0; i < 14; i += 1) stage.tick(0.05)
  canvas.style.width = '1200px'
  canvas.style.height = '630px'
  stage.resize()
  stage.tick(0.05)
  const picture = canvas.toDataURL('image/png')
  stage.dispose()
  canvas.remove()

  return picture
}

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
    island,
    toWebp,
    icon(name: string, size: number) {
      const model = CLAY_ICONS[name]!()
      if (name !== 'settings' && name !== 'heart' && name !== 'closet') model.rotation.y = -0.28

      return snapshot(model, { y: 0.02, height: 1.62, pitch: name === 'feed' ? 0.42 : 0.16 }, size, 'image/webp')
    },
  },
})
document.title = 'studio'
