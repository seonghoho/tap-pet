// The friend performing on its own transparent canvas, for cards that move.
import { NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import type { PetOutfitId, PetSpecies } from '~/types/pet'
import { Particles, createBall } from './effects'
import { furClock } from './fur'
import { BEAT } from './moves'
import { HAT_HEIGHT } from './outfits'
import { PetModel } from './pet'
import { lightScene } from './stage'

// Its own way of playing, twice, then a cheer.
const PLAY = BEAT * 2
export const FILM_SECONDS = PLAY + 1.4

export type PetFilm = {
  canvas: HTMLCanvasElement
  // Draws the moment `time` seconds into the film.
  draw: (time: number) => void
  dispose: () => void
}

export function createPetFilm(species: PetSpecies, outfit: PetOutfitId | null, size: number): PetFilm {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.setSize(size, size, false)
  renderer.setClearColor(0x000000, 0)

  const scene = new Scene()
  lightScene(scene)
  const pet = new PetModel(species, 'medium')
  pet.wear(outfit)
  const ball = createBall()
  const particles = new Particles()
  scene.add(pet.root, ball, particles.root)

  const camera = new PerspectiveCamera(20, 1, 0.1, 60)
  // Tall enough for the highest jump, ears and hat included, with the feet always in the same place.
  const height = 3.9 + (species === 'rabbit' ? 0.7 : 0) + (outfit ? HAT_HEIGHT[outfit] ?? 0 : 0)
  const view = { y: height * 0.385, height }
  camera.position.set(0, view.y + 0.7, view.height / (2 * Math.tan((camera.fov * Math.PI) / 360)))
  camera.lookAt(0, view.y, 0)

  let last = 0
  let nextNote = 0
  let hasCheered = false
  const step = (dt: number, time: number) => {
    const plays = time < PLAY
    pet.update(dt, time, { mood: 'happy', action: plays ? 'play' : null, walk: 0, look: { x: 0, y: 0 }, petted: false, cheering: !plays })
    ball.visible = plays
    ball.position.set(Math.sin(time * 3.2) * 1.2, 0.3 + Math.abs(Math.sin(time * 6.4 + 1.57)) * 2.3, 0.75)
    ball.rotation.set(time * 5, 0, time * 4)
    if (plays && time >= nextNote) {
      nextNote = time + 0.35
      particles.emit('note', 1, { x: 0, y: 2.1, z: 0.5 }, 1.1)
    } else if (!plays && !hasCheered) {
      hasCheered = true
      particles.emit('star', 14, { x: 0, y: 2, z: 0.5 }, 0.9)
      particles.emit('heart', 4, { x: 0, y: 2.2, z: 0.5 }, 0.7)
    }
    particles.update(dt)
  }

  return {
    canvas: renderer.domElement,
    draw(time) {
      // Small steps, so the springs behave however slowly frames arrive.
      const elapsed = Math.max(0, time - last)
      const steps = Math.min(30, Math.max(1, Math.ceil(elapsed / 0.034)))
      for (let i = 1; i <= steps; i += 1) step(elapsed / steps, last + (elapsed * i) / steps)
      last = time
      furClock.value = time
      renderer.render(scene, camera)
    },
    dispose() {
      pet.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
