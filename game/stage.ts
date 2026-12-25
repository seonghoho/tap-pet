// The camera, lights and direction: one canvas that plays the whole game world.
import {
  type Object3D,
  CanvasTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Raycaster,
  SRGBColorSpace,
  Scene,
  Sphere,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { type Frame, PHOTO_WIDTH } from '~/utils/islandPhoto'
import type { PetAction, PetIsland, PetLevelUnlockId, PetOutfitId, PetSpecies, PetStatus } from '~/types/pet'
import { Particles, createBall, createPillow, createRainCloud, createSnack, createStar, createStormCloud } from './effects'
import { furClock, thinFur } from './fur'
import { HOST_SINGER, Housemates, type Mate } from './housemates'
import { HAT_HEIGHT } from './outfits'
import { Meeting, SCENE_KINDS } from './meeting'
import { PetModel, type Quality, sculptFriend } from './pet'
import { type AnyRound, createRound } from './games'
import { RopeRound } from './jumpRope'
import { RopeShow } from './ropeShow'
import { SINGERS, SongRound } from './copySong'
import { SongShow } from './songShow'
import type { GameId, RoundEvent } from './round'
import { type DropKind, LANE, SnackRound } from './snackCatch'
import { SPECIES } from './species'
import { World, createPodium, groundHeight } from './world'

export type StageMode = 'adopt' | 'home'
export type Insets = { top: number, right: number, bottom: number, left: number }

const DAY = { top: '#7ccbff', middle: '#c4ebff', bottom: '#fff4dc' }
const NIGHT = { top: '#232a63', middle: '#4a4796', bottom: '#8f78c9' }

// Where the friend stands during a mini game: in front of the house, under open sky.
const ROUND_Z = 1.35
// Small enough to stand next to the others in the choir.
const CHOIR_SCALE = 0.63

// Set while a card is being filmed, so the island gives its share of the graphics card.
export const stageRest = { on: false }

// What the speed check wants to know about a device.
export type StageReport = { renderer: string, quality: Quality, ratio: number, calls: number, triangles: number, mates: number }
// How much of its looks the island has given up to keep pace.
export type StageLoad = { quality: Quality, lighter: number, mates: number }
export type Trial = { adapts: boolean, onFrame: (elapsed: number) => void }

// What a machine that cannot keep up gives away, one step at a time.
const LIGHTER = [
  { ratio: 1, rareShadows: false, pause: 0, mates: 3 },
  { ratio: 0.75, rareShadows: false, pause: 0, mates: 2 },
  // No usable graphics card: a slower, softer picture, but buttons answer at once.
  { ratio: 0.5, rareShadows: true, pause: 0.08, mates: 1 },
]

// On phones, a friend nobody is touching is drawn at half speed: cooler hands, longer battery.
const REST_AFTER = 6
const REST_PAUSE = 0.03

// Lets waiting touches and paints through, but only after a good stretch of work.
// (A message rather than a timer: timers in a hidden tab wait a second each.)
function breather(): () => Promise<void> {
  let since = performance.now()

  return async () => {
    if (performance.now() - since < 12) return
    await new Promise<void>((resolve) => {
      const { port1, port2 } = new MessageChannel()
      port1.onmessage = () => {
        port1.close()
        resolve()
      }
      port2.postMessage(null)
    })
    since = performance.now()
  }
}

export function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')

    return Boolean(canvas.getContext('webgl2'))
  } catch {
    return false
  }
}

// Software renderers and small phones get a lighter coat from the start.
export function detectQuality(gl: WebGLRenderingContext | WebGL2RenderingContext): Quality {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low'
  if (window.matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4) return 'medium'

  return 'high'
}

export function lightScene(scene: Scene, shadowSize = 1024): { sky: HemisphereLight, sun: DirectionalLight } {
  const sky = new HemisphereLight('#ffffff', '#ffe6dc', 2.75)
  const sun = new DirectionalLight('#fff4e6', 2.1)
  sun.position.set(-3.5, 7, 6)
  sun.castShadow = true
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 20 })
  sun.shadow.radius = 5
  sun.shadow.normalBias = 0.05
  scene.add(sky, sun)

  return { sky, sun }
}

export class GameStage {
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(26, 1, 0.1, 80)
  private readonly lights: ReturnType<typeof lightScene>
  private readonly quality: Quality
  private readonly particles = new Particles()
  private readonly spot = new Group()
  private readonly ball = createBall()
  private readonly cloud = createRainCloud()
  private readonly pillow = createPillow()
  private readonly mates: Housemates
  private matesOut: readonly Mate[] = []
  private readonly podium: ReturnType<typeof createPodium>
  private snack: Group | null = null
  private world: World | null = null
  private isGone = false
  private pet: PetModel | null = null

  private mode: StageMode = 'home'
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  private mood: PetStatus = 'happy'
  private action: PetAction | null = null
  private actionTime = 0
  private pettedUntil = 0
  private cheerUntil = 0
  private night = false
  private still = false
  private sparkle = false
  private outfit: PetOutfitId | null = null
  private unlocks: ReadonlySet<PetLevelUnlockId> = new Set()
  private name = ''
  private decor: PetIsland['placed'] = {}
  private isOverview = false

  private time = 0
  private last = 0
  private frame = 0
  private slowTime = 0
  private onPace: ((elapsed: number) => void) | null = null
  private step = 0
  private drawn = 0
  // Least time between two drawn frames, in seconds.
  private pause = 0
  private thinned = false
  private touchedAt = 0
  private trial: Trial | null = null
  private entrance = 1
  private orbit = 0
  private orbitTarget = 0
  private spin = 0
  private readonly look = new Vector2()
  private readonly walkTo = new Vector2()
  private facing = 0
  private nextWalk = 3
  // A resting friend is over for a moment.
  private meeting: Meeting | null = null
  private nextMeeting = 14
  private sparkAt = 0
  private readonly drops = { next: 0 }
  private backdropKey = ''

  private shot = ''
  private shotBlend = 1
  private shotFrom = { distance: 0, y: 0 }
  private distance = 0
  private targetY = 0

  // Mini games.
  private round: AnyRound | null = null
  private onRound: ((event: RoundEvent, round: AnyRound) => void) | null = null
  private rope: RopeShow | null = null
  private choir: SongShow | null = null
  private readonly rain = new Map<number, Object3D>()
  private readonly spare: Record<DropKind, Object3D[]> = { snack: [], gold: [], storm: [] }
  private steerX = 0
  private steerKey = 0
  private munchUntil = 0

  constructor(private readonly canvas: HTMLCanvasElement, quality?: Quality) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' })
    // Reading shader logs back makes the page wait for the graphics card.
    this.renderer.debug.checkShaderErrors = Boolean(import.meta.dev)
    this.quality = quality ?? detectQuality(this.renderer.getContext())
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality === 'low' ? 1 : 2))
    this.renderer.toneMapping = NeutralToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFSoftShadowMap
    if (this.quality !== 'high') this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
    this.mates = new Housemates(this.quality)
    if (this.quality === 'low') this.mates.setLimit(2)
    if (this.quality === 'low') this.lighten()
    this.lights = lightScene(this.scene, this.quality === 'high' ? 2048 : 1024)
    this.podium = createPodium(this.quality)
    this.podium.root.visible = false
    this.spot.add(this.ball, this.cloud, this.pillow)
    this.ball.visible = this.cloud.visible = this.pillow.visible = false
    this.scene.add(this.podium.root, this.mates.root, this.spot, this.particles.root)
    this.resize()
  }

  start(): void {
    if (this.frame) return
    // The friend who is out comes first; the others join once the game is up.
    void this.mates.invite(this.matesOut, breather())
    this.last = performance.now()
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop)
      if (stageRest.on) {
        this.last = now
        return
      }
      const elapsed = (now - this.last) / 1000
      const rests = !this.trial && this.isResting()
      if (elapsed < Math.max(this.pause, rests ? REST_PAUSE : 0)) return
      this.last = now
      // Chosen slowness says nothing about what the machine can do.
      if (!rests && this.trial?.adapts !== false) this.watchSpeed(elapsed)
      this.trial?.onFrame(elapsed)
      if (!rests) this.onPace?.(elapsed)
      // The first frame's timestamp can predate start(); time must never run backwards.
      this.playRound(Math.min(Math.max(elapsed, 0), 0.25))
      this.tick(Math.min(Math.max(elapsed, 0), 0.05))
    }
    this.frame = requestAnimationFrame(loop)
  }

  // Makes a friend and the island in small steps, so the page keeps answering meanwhile,
  // and lets the graphics card get ready before the first picture.
  async prepare(species: PetSpecies, withWorld: boolean): Promise<void> {
    const breathe = breather()
    if (this.pet?.species !== species) {
      for (const _ of sculptFriend(species)) await breathe()
      this.setPet(species)
      await breathe()
    }
    if (withWorld && !this.world) {
      const world = new World(this.quality)
      for (const _ of world.build()) await breathe()
      if (this.isGone || this.world) return
      this.addWorld(world)
      world.root.visible = this.mode === 'home'
      const placed: PetIsland['placed'] = {}
      for (const [slot, id] of Object.entries(this.decor)) {
        Object.assign(placed, { [slot]: id })
        world.setDecor(placed)
        await breathe()
      }
      world.setDecor(this.decor)
    }
    if (this.isGone) return
    // Shaders depend on which lamps are lit, so get ready with the coming scene in view.
    const shown = [this.world?.root.visible, this.podium.root.visible] as const
    if (this.world) this.world.root.visible = withWorld
    this.podium.root.visible = !withWorld
    const compiled = this.renderer.compileAsync(this.scene, this.camera)
    if (this.world) this.world.root.visible = shown[0]!
    this.podium.root.visible = shown[1]
    // A graphics card that never answers must not keep the game closed.
    await Promise.race([
      compiled,
      new Promise((resolve) => setTimeout(resolve, 4000)),
    ])
    // Where compiling cannot run in parallel, wait for one program at a time.
    for (const program of [...this.renderer.info.programs ?? []]) {
      if (this.isGone) return
      program.getUniforms()
      await breathe()
    }
  }

  private addWorld(world: World): void {
    this.world = world
    world.setUnlocks(this.unlocks)
    world.setNight(this.night)
    world.setSignName(this.name)
    this.scene.add(world.root)
  }

  dispose(): void {
    this.isGone = true
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.pet?.dispose()
    this.mates.dispose()
    this.renderer.dispose()
  }

  setMode(mode: StageMode): void {
    this.mode = mode
    if (mode === 'home' && !this.world) {
      // Normally made by prepare(); this is for an owner who could not wait.
      const world = new World(this.quality)
      for (const _ of world.build());
      this.addWorld(world)
      world.setDecor(this.decor)
    }
    if (this.world) this.world.root.visible = mode === 'home'
    this.mates.root.visible = mode === 'home'
    this.podium.root.visible = mode === 'adopt'
    this.spot.position.set(0, 0, mode === 'home' ? 0.5 : 0)
    this.walkTo.set(0, 0.5)
    this.orbit = this.orbitTarget = this.spin = 0
    this.paintBackdrop()
  }

  setPet(species: PetSpecies): void {
    if (this.pet?.species === species) return
    this.spare.snack.length = 0
    this.pet?.dispose()
    this.pet = new PetModel(species, this.quality)
    this.pet.wear(this.outfit)
    if (this.thinned) thinFur(this.pet.root, 8)
    this.spot.add(this.pet.root)
    this.snack?.removeFromParent()
    this.snack = createSnack(species)
    this.snack.visible = false
    this.spot.add(this.snack)
    this.entrance = this.still ? 1 : 0
    this.paintBackdrop()
  }

  setOutfit(outfit: PetOutfitId | null): void {
    if (this.outfit === outfit) return
    this.outfit = outfit
    this.pet?.wear(outfit)
    this.pet?.poke(0.8)
  }

  setMood(mood: PetStatus): void {
    this.mood = mood
  }

  setAction(action: PetAction | null): void {
    if (action === this.action) return
    this.action = action
    this.touchedAt = this.time
    this.actionTime = 0
    this.drops.next = 0
    if (action) this.pet?.poke(0.7)
  }

  setNight(night: boolean): void {
    this.night = night
    this.lights.sky.intensity = night ? 2.0 : 2.75
    this.lights.sky.color.set(night ? '#d9d6ff' : '#ffffff')
    this.lights.sky.groundColor.set(night ? '#b79ccf' : '#ffe6dc')
    this.lights.sun.intensity = night ? 1.0 : 2.1
    this.lights.sun.color.set(night ? '#ffe9d9' : '#fff4e6')
    this.world?.setNight(night)
    this.paintBackdrop()
  }

  setHome(name: string, unlocks: ReadonlySet<PetLevelUnlockId>): void {
    this.unlocks = unlocks
    this.sparkle = unlocks.has('habitat-reaction-spark')
    this.world?.setUnlocks(unlocks)
    if (name !== this.name) {
      this.name = name
      this.world?.setSignName(name)
    }
  }

  setDecor(placed: PetIsland['placed']): void {
    this.decor = placed
    this.world?.setDecor(placed)
  }

  async setMates(mates: readonly Mate[]): Promise<void> {
    this.matesOut = mates
    if (this.frame) await this.mates.invite(mates, breather())
  }

  // For the speed check: every frame at full pace, with or without the usual lightening.
  setTrial(trial: Trial | null): void {
    this.trial = trial
  }

  // Tells the length of every frame drawn at full pace, leaving out the restful ones.
  watchPace(onPace: (elapsed: number) => void): void {
    this.onPace = onPace
  }

  get load(): StageLoad {
    return { quality: this.quality, lighter: this.step, mates: this.mates.count }
  }

  report(): StageReport {
    const gl = this.renderer.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    // A frame that redraws its shadows, as the heaviest ones do.
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.render(this.scene, this.camera)
    const { calls, triangles } = this.renderer.info.render

    return {
      renderer: String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
      quality: this.quality,
      ratio: Math.round(this.renderer.getPixelRatio() * 100) / 100,
      calls,
      triangles,
      mates: this.mates.count,
    }
  }

  // Steps back to show the whole island, for decorating it.
  setOverview(isOverview: boolean): void {
    this.isOverview = isOverview
  }

  setStill(still: boolean): void {
    this.still = still
  }

  setInsets(insets: Insets): void {
    this.insets = insets
    this.resize()
  }

  // A stroke on the head: a squish, joy, hearts.
  stroke(): void {
    this.touchedAt = this.time
    this.pettedUntil = this.time + 1.5
    this.pet?.poke(1)
    this.particles.emit('heart', 5, this.above(-0.1), 0.6)
  }

  cheer(seconds = 2.4): void {
    this.cheerUntil = this.time + seconds
    this.particles.emit('star', 18, this.above(-0.4), 0.9)
  }

  // Care landed: a small burst that matches what was done.
  celebrateCare(): void {
    this.particles.emit('heart', 4, this.above(-0.1), 0.6)
    if (this.sparkle) this.particles.emit('star', 12, this.above(-0.5), 0.9)
    this.pet?.poke(1)
  }

  lookAt(clientX: number, clientY: number): void {
    this.touchedAt = this.time
    const head = this.headOnScreen()
    const rect = this.canvas.getBoundingClientRect()
    this.look.set(
      MathUtils.clamp((clientX - head.x) / (rect.width * 0.4), -1, 1),
      MathUtils.clamp((head.y + 60 - clientY) / (rect.height * 0.4), -1, 1),
    )
  }

  // Starts a round of a mini game; every event also hands over the round's state.
  startRound(game: GameId, seed: number, onRound: (event: RoundEvent, round: AnyRound) => void): void {
    this.stopRound()
    this.round = createRound(game, seed)
    if (game === 'rope') {
      this.rope ??= new RopeShow()
      this.rope.root.position.set(0, groundHeight(0, ROUND_Z), ROUND_Z)
      this.scene.add(this.rope.root)
    }
    this.onRound = onRound
    this.world?.setClear(true)
    this.mates.root.visible = game === 'song'
    if (game === 'song') {
      this.choir ??= new SongShow(ROUND_Z)
      this.choir.hush()
      this.scene.add(this.choir.root)
      this.mates.joinChoir(this.choir)
    }
    this.meeting = null
    this.steerX = 0
    this.steerKey = 0
    this.orbitTarget = 0
  }

  stopRound(): void {
    this.round = null
    this.onRound = null
    this.world?.setClear(false)
    this.mates.root.visible = this.mode === 'home'
    for (const [id] of this.rain) this.clearDrop(id)
    this.rope?.root.removeFromParent()
    this.choir?.root.removeFromParent()
    this.mates.joinChoir(null)
    this.spot.scale.setScalar(1)
    this.nextWalk = this.time + 3
    this.walkTo.set(0, 0.5)
  }

  get isPlaying(): boolean {
    return this.round !== null && !this.round.isOver
  }

  // A finger comes down: jump, or run there.
  touch(clientX: number): void {
    if (this.round instanceof RopeRound) this.round.tap()
    else if (this.round instanceof SongRound) this.sing(this.singerAt(clientX))
    else this.steer(clientX)
  }

  jump(): void {
    if (this.round instanceof RopeRound) this.round.tap()
  }

  sing(singer: number): void {
    if (this.round instanceof SongRound) this.round.tap(singer)
  }

  // They stand in a row, so anywhere above or below one is close enough.
  private singerAt(clientX: number): number {
    const rect = this.canvas.getBoundingClientRect()
    const off = Array.from({ length: SINGERS }, (_, i) => {
      const { x, y, z } = this.choir!.seat(i)

      return Math.abs(rect.left + ((new Vector3(x, y, z).project(this.camera).x + 1) / 2) * rect.width - clientX)
    })

    return off.indexOf(Math.min(...off))
  }

  // The friend runs to wherever the finger or mouse is.
  steer(clientX: number): void {
    const rect = this.canvas.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, 0), this.camera)
    const { origin, direction } = ray.ray
    this.steerX = origin.x + (direction.x / direction.z) * (ROUND_Z - origin.z)
  }

  steerByKey(direction: -1 | 0 | 1): void {
    // Letting go stops right here instead of running back to the mouse.
    if (direction === 0 && this.round instanceof SnackRound) this.steerX = this.round.x
    this.steerKey = direction
  }

  // Sideways drag: spins the friend on the podium, or walks the camera around the island.
  drag(dx: number): void {
    this.touchedAt = this.time
    if (this.mode === 'adopt') this.spin += dx * 0.011
    else this.orbitTarget = MathUtils.clamp(this.orbitTarget - dx * 0.006, -0.75, 0.75)
  }

  hits(clientX: number, clientY: number): boolean {
    if (!this.pet) return false
    const rect = this.canvas.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2), this.camera)
    const centre = this.spot.position

    return ray.ray.intersectsSphere(new Sphere(new Vector3(centre.x, centre.y + 1.5, centre.z), 1.05))
      || ray.ray.intersectsSphere(new Sphere(new Vector3(centre.x, centre.y + 0.5, centre.z), 0.65))
  }

  strokeMate(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2), this.camera)
    this.touchedAt = this.time

    const stroked = this.mates.stroke(ray.ray, this.time, this.particles)
    // Wide awake now, and wants to come over.
    if (stroked && !this.meeting) this.meet(stroked)

    return stroked !== null
  }

  private meet(guest: PetSpecies): void {
    const side = this.mates.sideOf(guest)
    if (side) this.meeting = new Meeting(guest, side, SCENE_KINDS[Math.floor(Math.random() * SCENE_KINDS.length)]!)
  }

  // Runs the scene two friends are in, and starts one now and then.
  private stageMeeting(dt: number, isFree: boolean): void {
    if (isFree && !this.meeting && this.time > this.nextMeeting) {
      const { awake } = this.mates
      if (awake.length) this.meet(awake[Math.floor(Math.random() * awake.length)]!)
      else this.nextMeeting = this.time + 5
    }
    const { meeting } = this
    if (!meeting) return
    const { x, z } = this.spot.position
    const isHostHere = Math.hypot(meeting.hostAt[0] - x, meeting.hostAt[1] - z) < 0.06
    meeting.step(dt, isHostHere && this.mates.isAt(meeting.guest, meeting.guestAt))
    // Care, a stroke or a game comes first.
    if (!isFree || meeting.isOver || !this.mates.sideOf(meeting.guest)) {
      this.meeting = null
      this.nextMeeting = this.time + 25 + Math.random() * 20
      this.nextWalk = this.time + 1.5
      return
    }
    this.walkTo.set(...meeting.hostAt)
    if (meeting.isActing && this.time > this.sparkAt) {
      this.sparkAt = this.time + 0.5
      this.particles.emit(meeting.sparks, 1, { x: 0, y: this.spot.position.y + 2.2, z: 0.9 }, 0.9)
    }
  }

  // Where speech bubbles point: just over the crown, or the hat, in CSS pixels.
  headOnScreen(): { x: number, y: number } {
    const rect = this.canvas.getBoundingClientRect()
    const hat = this.outfit ? (HAT_HEIGHT[this.outfit] ?? 0) * 1.6 : 0
    const point = new Vector3(this.spot.position.x, this.spot.position.y + 2.45 + hat, this.spot.position.z).project(this.camera)

    return { x: rect.left + ((point.x + 1) / 2) * rect.width, y: rect.top + ((1 - point.y) / 2) * rect.height }
  }

  resize(): void {
    const width = this.canvas.clientWidth || window.innerWidth
    const height = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  tick(dt: number): void {
    this.time += dt
    furClock.value = this.still ? 0 : this.time
    this.entrance = Math.min(1, this.entrance + dt * 1.8)
    this.walk(dt)
    this.direct(dt)
    this.mates.update(dt, this.time, { night: this.night, still: this.still, cheering: this.time < this.cheerUntil, watchX: this.spot.position.x, meeting: this.meeting }, this.particles)
    this.frameShot(dt)
    this.world?.update(this.still ? 0 : dt, this.still ? 0 : this.time)
    this.particles.update(dt)
    this.drawn += 1
    // The sun stands still and friends move gently: phones redraw shadows every other frame.
    if (this.drawn % (this.renderer.shadowMap.autoUpdate ? 1 : this.step >= LIGHTER.length ? 3 : 2) === 0) this.renderer.shadowMap.needsUpdate = true
    this.renderer.render(this.scene, this.camera)
  }

  // Just what the frame shows, in CSS pixels, drawn afresh and larger than the screen has it.
  takePhoto(frame: Frame): HTMLCanvasElement {
    const width = this.quality === 'low' ? PHOTO_WIDTH * 0.6 : PHOTO_WIDTH
    const photo = document.createElement('canvas')
    photo.width = Math.round(width)
    photo.height = Math.round((width * frame.height) / frame.width)
    const ratio = this.renderer.getPixelRatio()
    const { view } = this.camera
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(photo.width, photo.height, false)
    this.camera.setViewOffset(
      this.canvas.clientWidth,
      this.canvas.clientHeight,
      (view?.offsetX ?? 0) + frame.x,
      (view?.offsetY ?? 0) + frame.y,
      frame.width,
      frame.height,
    )
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.render(this.scene, this.camera)
    photo.getContext('2d')!.drawImage(this.canvas, 0, 0)
    // Back to the screen before anyone sees the difference.
    this.renderer.setPixelRatio(ratio)
    this.resize()
    this.tick(0)

    return photo
  }

  private isResting(): boolean {
    return this.quality === 'medium' && !this.round && !this.action && !this.meeting && this.entrance === 1 && this.shotBlend === 1
      && this.time > this.cheerUntil && this.time - this.touchedAt > REST_AFTER
  }

  private playRound(elapsed: number): void {
    const { round } = this
    if (!round || round.isOver) return
    if (round instanceof RopeRound) {
      this.playRope(elapsed, round)
      return
    }
    if (round instanceof SongRound) {
      this.playSong(elapsed, round)
      return
    }
    const events = round.advance(elapsed, this.steerKey ? this.steerKey * LANE : this.steerX)
    const seen = new Set<number>()
    for (const drop of round.drops) {
      seen.add(drop.id)
      let object = this.rain.get(drop.id)
      if (!object) {
        object = this.spare[drop.kind].pop() ?? this.createDrop(drop.kind)
        object.userData.kind = drop.kind
        this.scene.add(object)
        this.rain.set(drop.id, object)
      }
      object.position.set(drop.x, drop.y, ROUND_Z + 0.15)
      const swing = this.time * 3 + drop.id
      if (drop.kind === 'snack') object.rotation.set(0, 0, Math.sin(swing) * 0.5)
      if (drop.kind === 'gold') object.rotation.y = Math.sin(swing) * 0.7
    }
    for (const id of this.rain.keys()) if (!seen.has(id)) this.clearDrop(id)

    for (const event of events) {
      if (event.type === 'catch' || event.type === 'gold') {
        this.munchUntil = this.time + 0.22
        this.pet?.poke(0.5)
        this.particles.emit(event.type === 'gold' ? 'star' : 'crumb', event.type === 'gold' ? 14 : 5, this.above(-0.8), 0.4)
      } else if (event.type === 'miss') {
        this.particles.emit('crumb', 4, { x: event.x, y: 0.3, z: ROUND_Z }, 0.2)
      } else if (event.type === 'storm') {
        this.particles.emit('drop', 12, this.above(0.1), 0.5)
      }
      this.onRound?.(event, round)
    }
  }

  private playRope(elapsed: number, round: RopeRound): void {
    const events = round.advance(elapsed)
    this.rope?.update(round, this.time)
    for (const event of events) {
      if (event.type === 'jump') this.pet?.poke(0.5)
      else if (event.type === 'perfect') this.particles.emit('star', 4, this.above(-0.4), 0.7)
      else if (event.type === 'gold') this.particles.emit('star', 16, this.above(0.3), 0.6)
      else if (event.type === 'trip') {
        this.pet?.poke(1)
        this.particles.emit('crumb', 12, { x: 0, y: 0.3, z: ROUND_Z + 0.5 }, 0.5)
      }
      this.onRound?.(event, round)
    }
  }

  private playSong(elapsed: number, round: SongRound): void {
    const choir = this.choir!
    const events = round.advance(elapsed)
    choir.update(elapsed, this.time)
    for (const event of events) {
      if (event.type === 'sing' || event.type === 'note') {
        choir.sing(event.singer)
        this.mates.sing(event.singer)
        if (event.singer === HOST_SINGER) this.pet?.poke(0.8)
        const { x, y, z } = choir.seat(event.singer)
        this.particles.emit('note', 2, { x, y: y + 1.7, z: z + 0.4 }, 0.25)
      } else if (event.type === 'gold') {
        for (let i = 0; i < SINGERS; i += 1) {
          const { x, y, z } = choir.seat(i)
          choir.sing(i)
          this.particles.emit('star', 5, { x, y: y + 1.3, z: z + 0.3 }, 0.5)
        }
      } else if (event.type === 'trip') {
        choir.hush()
        for (let i = 0; i < SINGERS; i += 1) this.particles.emit('crumb', 3, { ...choir.seat(i), z: ROUND_Z + 0.6 }, 0.3)
      }
      this.onRound?.(event, round)
    }
  }

  private createDrop(kind: DropKind): Object3D {
    if (kind === 'gold') return createStar()
    if (kind === 'storm') return createStormCloud()
    const snack = createSnack(this.pet?.species ?? 'cat')
    snack.scale.setScalar(1.35)

    return snack
  }

  private clearDrop(id: number): void {
    const object = this.rain.get(id)
    if (!object) return
    object.removeFromParent()
    this.rain.delete(id)
    this.spare[object.userData.kind as DropKind].push(object)
  }

  private above(offset = 0): { x: number, y: number, z: number } {
    const { x, y, z } = this.spot.position

    return { x, y: y + 2.3 + offset, z: z + 0.5 }
  }

  // Strolls around the lawn when nothing else is going on.
  private walk(dt: number): void {
    if (this.mode === 'adopt') {
      this.spot.position.y = 0
      this.facing = this.spin
      this.spot.rotation.y = MathUtils.damp(this.spot.rotation.y, this.spin, 10, dt)
      this.pet?.update(dt, this.time, {
        mood: this.mood,
        action: this.action,
        walk: 0,
        look: this.look,
        petted: this.time < this.pettedUntil,
        cheering: this.time < this.cheerUntil,
        still: this.still,
      })
      return
    }

    if (this.round) {
      if (this.round instanceof RopeRound) this.jumpRope(dt, this.round)
      else if (this.round instanceof SongRound) this.standInChoir(dt)
      else this.runForSnacks(dt, this.round)
      return
    }

    const calm = !this.action && this.time > this.pettedUntil && this.time > this.cheerUntil && !this.still
    const strolls = this.mood === 'fine' || this.mood === 'happy' || this.mood === 'excited'
    this.stageMeeting(dt, calm && strolls)
    const { meeting } = this
    if (calm && strolls && !meeting && this.time > this.nextWalk) {
      const angle = Math.random() * Math.PI * 2
      const reach = Math.sqrt(Math.random())
      this.walkTo.set(Math.cos(angle) * reach * (this.mates.count > 0 ? 0.45 : 0.95), 0.25 + Math.sin(angle) * reach * 0.75)
      this.nextWalk = this.time + 5 + Math.random() * 6
    }
    const { position } = this.spot
    const dx = this.walkTo.x - position.x
    const dz = this.walkTo.y - position.z
    const distance = Math.hypot(dx, dz)
    const moving = calm && distance > 0.05
    if (moving) {
      const step = Math.min(distance, dt * 0.62)
      position.x += (dx / distance) * step
      position.z += (dz / distance) * step
    }
    position.y = groundHeight(position.x, position.z) + 0.05
    // Walks at an angle, always coming back to face you.
    const heading = moving ? MathUtils.clamp(Math.atan2(dx, dz), -1.15, 1.15) : this.orbit * 0.8 + (meeting?.hostTurn ?? 0)
    const role = meeting?.host
    this.facing = MathUtils.damp(this.facing, heading, 7, dt)
    this.spot.rotation.y = this.facing

    this.pet?.update(dt, this.time, {
      mood: this.mood,
      action: this.action ?? role?.action ?? null,
      walk: moving ? 1 : 0,
      look: moving ? { x: 0, y: 0 } : this.look,
      petted: this.time < this.pettedUntil || (role?.petted ?? false),
      cheering: this.time < this.cheerUntil || (role?.cheering ?? false),
      still: this.still,
    })
  }

  private runForSnacks(dt: number, round: SnackRound): void {
    const { position } = this.spot
    position.x = MathUtils.damp(position.x, round.x, 30, dt)
    position.z = MathUtils.damp(position.z, ROUND_Z, 8, dt)
    position.y = groundHeight(position.x, position.z) + 0.05
    const speed = Math.min(1, Math.abs(round.velocity) / 3)
    this.facing = MathUtils.damp(this.facing, MathUtils.clamp(round.velocity * 0.16, -0.75, 0.75), 14, dt)
    this.spot.rotation.y = this.facing
    this.pet?.update(dt, this.time, {
      mood: round.isDizzy ? 'bored' : 'happy',
      action: this.time < this.munchUntil ? 'feed' : null,
      // Never quite still, so it munches on its feet instead of sitting down.
      walk: Math.max(0.15, speed * 1.5),
      // Eyes on the sky.
      look: { x: 0, y: 0.9 },
      petted: false,
      cheering: this.time < this.cheerUntil,
      still: false,
    })
  }

  private jumpRope(dt: number, round: RopeRound): void {
    const { position } = this.spot
    position.x = MathUtils.damp(position.x, 0, 8, dt)
    position.z = MathUtils.damp(position.z, ROUND_Z, 8, dt)
    position.y = groundHeight(position.x, position.z) + 0.05 + round.height
    this.facing = MathUtils.damp(this.facing, 0, 10, dt)
    this.spot.rotation.y = this.facing
    this.pet?.update(dt, this.time, {
      mood: round.isTangled ? 'bored' : 'happy',
      action: null,
      // Never quite still, so it stays on its feet.
      walk: 0.15,
      look: { x: 0, y: 0.2 },
      petted: false,
      cheering: this.time < this.cheerUntil,
      still: false,
    })
  }

  private standInChoir(dt: number): void {
    const { position, scale } = this.spot
    const to = this.choir!.seat(HOST_SINGER)
    position.set(MathUtils.damp(position.x, to.x, 8, dt), to.y, MathUtils.damp(position.z, to.z, 8, dt))
    scale.setScalar(MathUtils.damp(scale.x, CHOIR_SCALE, 8, dt))
    this.facing = MathUtils.damp(this.facing, 0, 10, dt)
    this.spot.rotation.y = this.facing
    this.pet?.update(dt, this.time, {
      mood: 'happy', action: null, walk: 0, look: { x: 0, y: 0 }, petted: false, cheering: this.time < this.cheerUntil, still: false,
    })
  }

  // Props and particles for whatever is happening now.
  private direct(dt: number): void {
    this.actionTime += dt
    const t = this.actionTime
    const action = this.round ? null : this.action
    const every = (seconds: number, run: () => void) => {
      if (this.time < this.drops.next) return
      this.drops.next = this.time + seconds
      run()
    }

    this.pillow.visible = action === 'sleep' || (this.mode === 'home' && !this.round && this.mood === 'sleepy' && !action && this.time > this.pettedUntil)
    this.cloud.visible = action === 'wash'
    this.ball.visible = action === 'play'
    if (this.snack) {
      this.snack.visible = action === 'feed'
      this.snack.position.set(0, 0.97, 1.05)
      this.snack.scale.setScalar(Math.max(0.25, 1.15 - t * 0.5))
      this.snack.rotation.z = Math.sin(t * 13) * 0.12
    }

    if (this.pet) {
      const pop = 1 - (1 - this.entrance) ** 3
      this.pet.root.scale.setScalar(0.6 + 0.4 * pop + Math.sin(this.entrance * Math.PI) * 0.08)
      this.pet.root.position.y = this.pillow.visible ? 0.14 : (1 - pop) * 1.2
    }

    if (action === 'feed') every(0.16, () => this.particles.emit('crumb', 2, { ...this.above(-1.3), z: this.spot.position.z + 1.05 }, 0.12))
    if (action === 'play') {
      this.ball.position.set(Math.sin(t * 3.2) * 1.15, 0.3 + Math.abs(Math.sin(t * 6.4 + 1.57)) * 2.5, 0.75)
      this.ball.rotation.set(t * 5, 0, t * 4)
      every(0.35, () => this.particles.emit('note', 1, this.above(-0.3), 1.1))
    }
    if (action === 'wash') {
      this.cloud.position.set(Math.sin(t * 2.4) * 0.12, 2.75 + Math.sin(t * 5) * 0.03, 0.25)
      this.cloud.scale.setScalar(Math.min(1, t * 5))
      every(0.07, () => {
        this.particles.emit('drop', 2, this.above(0.2), 0.5)
        this.particles.emit('bubble', 1, this.above(-1.2), 1)
      })
    }
    if (this.pillow.visible) every(action ? 0.4 : 1.1, () => this.particles.emit('zzz', 1, { ...this.above(-0.25), x: this.spot.position.x + 0.75 }, 0.12))
    if (this.mode === 'home' && this.mood === 'excited' && !action && !this.still) every(0.9, () => this.particles.emit('star', 1, this.above(-0.6), 1))
    if (this.mode === 'home' && this.mood === 'dirty' && !action && !this.still) every(0.9, () => this.particles.emit('crumb', 1, this.above(-1), 0.9))
  }

  // Keeps the pet centred in the part of the screen the HUD leaves free.
  private frameShot(dt: number): void {
    const width = this.canvas.clientWidth || 1
    const height = this.canvas.clientHeight || 1
    const free = {
      width: Math.max(120, width - this.insets.left - this.insets.right),
      height: Math.max(120, height - this.insets.top - this.insets.bottom),
    }
    this.orbit = MathUtils.damp(this.orbit, this.orbitTarget, 6, dt)
    const isSong = this.round instanceof SongRound
    const wanted = isSong
      ? { width: 4.8, height: 4.4 }
      : this.round
      ? { width: 5.3, height: 5.6 }
      : this.mode === 'adopt' ? { width: 3.0, height: 3.5 }
      : this.isOverview ? { width: 6.6, height: 7.6 } 
      // A little further back when there is company.
      : this.mates.count > 0 ? { width: 4.7, height: 4.8 } : { width: 3.7, height: 4.4 }
    const perUnit = 2 * Math.tan(MathUtils.degToRad(this.camera.fov / 2))
    const distanceNow = Math.max((wanted.height * height) / free.height, (wanted.width * height) / free.width) / perUnit
    // Changing shots glides; everything else follows the window at once.
    const shot = isSong ? 'song' : this.round ? 'round' : this.mode === 'home' && this.isOverview ? 'overview' : this.mode === 'home' && this.mates.count > 0 ? 'company' : this.mode
    if (shot !== this.shot) {
      this.shotBlend = this.shot && shot !== 'adopt' && this.shot !== 'adopt' ? 0 : 1
      this.shotFrom = { distance: this.distance, y: this.targetY }
      this.shot = shot
    }
    this.shotBlend = Math.min(1, this.shotBlend + dt * 1.6)
    const glide = MathUtils.smoothstep(this.shotBlend, 0, 1)
    const distance = MathUtils.lerp(this.shotFrom.distance, distanceNow, glide)
    this.distance = distance
    const target = isSong
      ? new Vector3(0, 1.45, ROUND_Z)
      : this.round
      ? new Vector3(0, 2.35, ROUND_Z)
      : this.mode === 'adopt'
      ? new Vector3(0, 1.12, 0)
      : this.isOverview
      ? new Vector3(0, 2.3, 0)
      : new Vector3(this.spot.position.x * 0.35, 1.2, this.spot.position.z * 0.35)
    target.y = MathUtils.lerp(this.shotFrom.y, target.y, glide)
    this.targetY = target.y
    const pitch = this.mode === 'adopt' ? 0.1 : 0.2 - (this.round ? glide * 0.1 : 0)
    this.camera.position.set(
      target.x + Math.sin(this.orbit) * Math.cos(pitch) * distance,
      target.y + Math.sin(pitch) * distance,
      target.z + Math.cos(this.orbit) * Math.cos(pitch) * distance,
    )
    this.camera.lookAt(target)
    this.camera.setViewOffset(
      width,
      height,
      (this.insets.right - this.insets.left) / 2,
      (this.insets.bottom - this.insets.top) / 2,
      width,
      height,
    )
  }

  private paintBackdrop(): void {
    const colors: { top: string, middle?: string, bottom: string } = this.mode === 'adopt' && this.pet ? SPECIES[this.pet.species].sky : this.night ? NIGHT : DAY
    if (this.mode === 'adopt' && this.pet) this.podium.tint(SPECIES[this.pet.species].sky.ground)
    const key = colors.top + colors.bottom
    if (key === this.backdropKey) return
    this.backdropKey = key
    const canvas = document.createElement('canvas')
    canvas.width = 4
    canvas.height = 256
    const context = canvas.getContext('2d')!
    const fill = context.createLinearGradient(0, 0, 0, 256)
    fill.addColorStop(0, colors.top)
    if (colors.middle) fill.addColorStop(0.45, colors.middle)
    fill.addColorStop(0.85, colors.bottom)
    context.fillStyle = fill
    context.fillRect(0, 0, 4, 256)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    if (this.scene.background instanceof CanvasTexture) this.scene.background.dispose()
    this.scene.background = texture
  }

  // Keeps slow machines responsive: each step trades looks for speed, until frames keep up.
  private watchSpeed(elapsed: number): void {
    // A long gap is a hidden tab waking up, not a slow frame.
    if (elapsed > 1 || this.step >= LIGHTER.length) return
    this.slowTime = elapsed > 0.034 ? this.slowTime + elapsed : Math.max(0, this.slowTime - elapsed)
    if (this.slowTime > 1.2) this.lighten()
  }

  private lighten(): void {
    const next = LIGHTER[this.step]!
    this.step += 1
    this.slowTime = 0
    if (!this.thinned) {
      this.thinned = true
      thinFur(this.scene, 8)
    }
    this.renderer.setPixelRatio(Math.min(this.renderer.getPixelRatio(), next.ratio))
    this.mates.setLimit(next.mates)
    if (next.rareShadows) this.renderer.shadowMap.autoUpdate = false
    this.pause = next.pause
    this.resize()
  }
}
