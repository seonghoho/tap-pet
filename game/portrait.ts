// Still pictures of the 3D friends: share cards, dressed-up tab icons, thumbnails.
import { NeutralToneMapping, PerspectiveCamera, Scene, WebGLRenderer, type Object3D, PCFSoftShadowMap } from 'three'
import type { PetOutfitId, PetSpecies, PetStatus } from '~/types/pet'
import { GroupShot, type Sitter } from './groupShot'
import { HAT_HEIGHT } from './outfits'
import { PetModel } from './pet'
import { lightScene } from './stage'

export type PortraitInput = {
  species: PetSpecies
  status: PetStatus
  outfit?: PetOutfitId | null
  // `head` fills the frame with the face; `full` shows the whole friend.
  crop?: 'head' | 'full'
  size?: number
  cheering?: boolean
  turn?: number
}

let renderer: WebGLRenderer | null = null
let retireTimer: ReturnType<typeof setTimeout> | null = null
const cache = new Map<string, string>()

// Returns a transparent PNG data URL (WebP when small pictures are wanted).
export function renderPortrait(input: PortraitInput): string {
  const { species, status, outfit = null, crop = 'full', size = 512, cheering = false, turn = 0 } = input
  const key = [species, status, outfit, crop, size, cheering, turn].join()
  const cached = cache.get(key)
  if (cached) return cached

  const pet = new PetModel(species, 'high')
  pet.wear(outfit)
  // Let the springs settle into the pose.
  for (let i = 0; i < 90; i += 1) {
    pet.update(1 / 60, 0, { mood: status, action: null, walk: 0, look: { x: 0, y: 0 }, petted: false, cheering, still: true })
  }
  pet.root.rotation.y = turn
  const tall = Math.max(species === 'rabbit' ? 0.42 : 0, outfit ? HAT_HEIGHT[outfit] ?? 0 : 0)
  const view = crop === 'head'
    ? { y: 1.53 + tall * 0.42, height: 2.0 + tall * 0.95 }
    : { y: 1.2 + tall * 0.5, height: 2.75 + tall }
  const url = snapshot(pet.root, view, size)
  pet.dispose()
  cache.set(key, url)

  return url
}

// Everyone who lives together, cheering. Not kept: it is only asked for by the card.
export function renderGroupPortrait(host: Sitter, others: readonly Sitter[], size: number): string {
  const group = new GroupShot(host, others, 'high')
  for (let i = 0; i < 90; i += 1) {
    group.update(1 / 60, 0, { mood: 'excited', action: null, walk: 0, look: { x: 0, y: 0 }, petted: false, cheering: true, still: true })
  }
  const height = Math.max(group.height + 0.35, group.width)
  const url = snapshot(group.root, { y: height / 2 - 0.15, height }, size)
  group.dispose()

  return url
}

export function snapshot(object: Object3D, view: { y: number, height: number, pitch?: number }, size: number, type = 'image/png'): string {
  renderer ??= new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.debug.checkShaderErrors = Boolean(import.meta.dev)
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  // Drawn larger, then scaled down: fur stays silky at icon sizes.
  const large = Math.min(1024, Math.max(256, size * 2))
  renderer.setSize(large, large, false)
  renderer.setClearColor(0x000000, 0)

  const scene = new Scene()
  lightScene(scene)
  scene.add(object)
  const camera = new PerspectiveCamera(20, 1, 0.1, 60)
  const distance = view.height / (2 * Math.tan((camera.fov * Math.PI) / 360))
  const pitch = view.pitch ?? 0.05
  camera.position.set(0, view.y + Math.sin(pitch) * distance, Math.cos(pitch) * distance)
  camera.lookAt(0, view.y, 0)
  renderer.render(scene, camera)

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(renderer.domElement, 0, 0, size, size)
  retireSoon()

  return canvas.toDataURL(type, 0.86)
}

// Browsers only allow a few WebGL contexts, so this one is given back when idle.
function retireSoon(): void {
  if (retireTimer) clearTimeout(retireTimer)
  retireTimer = setTimeout(() => {
    renderer?.dispose()
    renderer?.forceContextLoss()
    renderer = null
  }, 4000)
}

