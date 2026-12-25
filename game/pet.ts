// A living character: builds the clay parts for a species and brings them to life.
// All motion is procedural (springs, breathing, blinks), so moods blend into each other.
import {
  BufferAttribute,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  Group,
  InstancedMesh,
  LatheGeometry,
  type Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  SRGBColorSpace,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  Matrix4,
  type BufferGeometry,
} from 'three'
import type { PetAction, PetOutfitId, PetSpecies, PetStatus } from '~/types/pet'
import { createFur } from './fur'
import { HABIT_SECONDS, type Moment, type Pose, REST, signatureMove } from './moves'
import { createOutfit } from './outfits'
import { type Sculpture, frontSurface, normalAt, distanceAt, sculpt } from './sculpt'
import { type AppendageSpec, SPECIES, type SpeciesSpec } from './species'

export type Quality = 'high' | 'medium' | 'low'
export const FUR_SHELLS: Record<Quality, number> = { high: 16, medium: 9, low: 1 }
const SMALL_FUR_SHELLS: Record<Quality, number> = { high: 10, medium: 6, low: 1 }

type EyeShape = 'open' | 'joy' | 'closed'
type MouthShape = 'smile' | 'open' | 'sad' | 'tiny'

export type PetDrive = {
  mood: PetStatus
  action: PetAction | null
  // 0..1 walking effort.
  walk: number
  // Where the pet looks, roughly -1..1.
  look: { x: number, y: number }
  petted: boolean
  cheering?: boolean
  still?: boolean
}

// Height the friend turns and tumbles around.
const WAIST = 0.95

// Sculpting a part takes a few milliseconds; each one is made once per page.
const sculpted = new Map<Sculpture, BufferGeometry>()
const sculptedSmall = new Map<Sculpture, BufferGeometry>()

// Small friends are seen from further away, so rounder steps in the clay do not show.
function geometryOf(sculpture: Sculpture, isSmall = false): BufferGeometry {
  const made = isSmall ? sculptedSmall : sculpted
  let geometry = made.get(sculpture)
  if (!geometry) {
    geometry = sculpt(isSmall ? { ...sculpture, cell: (sculpture.cell ?? 0.04) * 1.6 } : sculpture)
    made.set(sculpture, geometry)
  }

  return geometry
}

// Makes a friend's parts ahead of time, one per step.
export function* sculptFriend(species: PetSpecies, isSmall = false): Generator<void, void> {
  const { head, body, ear, arm, foot, tail } = SPECIES[species]
  for (const part of [head, body, ear?.sculpture, arm.sculpture, foot.sculpture, tail?.sculpture]) {
    if (!part) continue
    geometryOf(part, isSmall)
    yield
  }
}

class Spring {
  value = 0
  velocity = 0

  constructor(private stiffness = 120, private damping = 9) {}

  step(target: number, dt: number): number {
    this.velocity += ((target - this.value) * this.stiffness - this.velocity * this.damping) * dt
    this.value += this.velocity * dt

    return this.value
  }
}

export class PetModel {
  readonly root = new Group()
  readonly species: PetSpecies
  private readonly spec: SpeciesSpec
  // Turns and flips happen around the belly; everything else hangs below it.
  private readonly tumble = new Group()
  private readonly squash = new Group()
  private readonly torso = new Group()
  readonly head = new Group()
  private readonly face = new Group()
  private readonly ears: Object3D[] = []
  private readonly arms: Object3D[] = []
  private readonly feet: Object3D[] = []
  private tail: Object3D | null = null
  private readonly eyes: { shape: EyeShape, side: number, object: Object3D }[] = []
  private readonly mouths = new Map<MouthShape, Object3D>()
  private readonly brows: Object3D[] = []
  private readonly owned: { dispose: () => void }[] = []
  private outfitParts: Object3D[] = []
  private readonly earSpring = new Spring(90, 6)
  private readonly headTilt = new Spring(60, 9)
  private readonly headTurn = new Spring(50, 11)
  private readonly headNod = new Spring(60, 10)
  private readonly bounce = new Spring(190, 11)
  private sit = 0
  private blinkAt = 1.5
  private lastHeight = 0
  private stepPhase = 0
  private moment: Moment | null = null
  private momentTime = 0
  private habitIn = 6
  private readonly pose: Pose = { ...REST, lift: [0, 0], reach: [0, 0] }

  constructor(species: PetSpecies, private readonly quality: Quality = 'high', private readonly isSmall = false) {
    this.species = species
    this.spec = SPECIES[species]
    const waist = new Group()
    this.tumble.position.y = WAIST
    waist.position.y = -WAIST
    this.root.add(this.tumble)
    this.tumble.add(waist)
    waist.add(this.squash)
    this.squash.add(this.torso)
    this.buildBody()
    this.buildHead()
    this.buildFace()
    this.root.traverse((node) => node.updateMatrix())
  }

  get crown(): number {
    return this.spec.crown
  }

  // A happy little compress-and-release, for taps and landings.
  poke(strength = 1): void {
    this.bounce.velocity -= 3.2 * strength
    this.earSpring.velocity += 5 * strength
  }

  wear(outfit: PetOutfitId | null): void {
    for (const part of this.outfitParts) part.removeFromParent()
    this.outfitParts = []
    if (!outfit) return

    const made = createOutfit(outfit, this.spec, this.species)
    if (made.head) {
      this.head.add(made.head)
      this.outfitParts.push(made.head)
    }
    if (made.body) {
      this.torso.add(made.body)
      this.outfitParts.push(made.body)
    }
  }

  update(dt: number, time: number, drive: PetDrive): void {
    const { mood, action } = drive
    dt = Math.max(0, dt)
    const move = this.strike(dt, drive)
    const asleep = action === 'sleep' || (mood === 'sleepy' && !action && !drive.petted)
    const joyful = drive.petted || drive.cheering || action === 'play' || action === 'wash' || (mood === 'excited' && !action)
    const low = !action && !drive.petted && (mood === 'hungry' || mood === 'bored' || mood === 'dirty')
    const t = drive.still ? 0 : time

    // Sitting down for quiet moments.
    const wantsSit = drive.walk < 0.1 && !drive.cheering && (asleep || action === 'feed' || action === 'wash' || mood === 'hungry' || mood === 'bored') && action !== 'play' && !(asleep && this.species === 'penguin')
    this.sit = MathUtils.damp(this.sit, wantsSit ? 1 : 0, 7, dt)

    // Hops: big for play, tiny for walking.
    const stride = Math.max(drive.walk, move.run)
    this.stepPhase += dt * (9 + stride * 3) * (stride > 0.05 ? 1 : 0)
    const hopping = drive.cheering || (mood === 'excited' && !action && Math.sin(t * 0.9) > 0.1)
    const bob = drive.still ? 0 : hopping ? Math.abs(Math.sin(t * 6.4)) * 0.26 : Math.abs(Math.sin(this.stepPhase)) * 0.11 * drive.walk
    const hop = bob + move.hop
    const vertical = (hop - this.lastHeight) / Math.max(dt, 0.001)
    this.lastHeight = hop

    const breath = Math.sin(t * (asleep ? 1.5 : 2.6)) * (asleep ? 0.03 : 0.014)
    const landing = hopping && bob < 0.09 ? (0.09 - bob) * 1.1 : 0
    const press = this.bounce.step(0, dt) - landing + MathUtils.clamp(vertical * 0.018, -0.05, 0.08) + move.stretch
    const tall = 1 + breath + press
    this.squash.scale.set(1 / Math.sqrt(Math.max(tall, 0.5)), Math.max(tall, 0.5), 1 / Math.sqrt(Math.max(tall, 0.5)))
    this.squash.position.y = bob - this.sit * 0.1
    // Leaving the ground stays upwards, even upside down.
    this.tumble.position.set(move.slide, WAIST + move.hop, 0)
    this.tumble.rotation.set(move.flip, move.turn, 0, 'YXZ')
    this.squash.rotation.z = Math.sin(this.stepPhase) * 0.09 * drive.walk + move.roll

    // Head: heavy, so it lags and overshoots.
    const lookScale = asleep ? 0 : 1
    this.head.rotation.y = this.headTurn.step(drive.look.x * 0.5 * lookScale, dt) + move.headTurn
    const nod = asleep ? 0.2 + Math.sin(t * 1.5) * 0.04 : low ? 0.12 : -drive.look.y * 0.22
    this.head.rotation.x = this.headNod.step(nod, dt) + move.headNod
    const idleTilt = Math.sin(t * 0.7) * 0.05 + (mood === 'bored' && !action ? 0.16 : 0)
    this.head.rotation.z = this.headTilt.step(asleep ? 0.17 : drive.petted ? 0 : idleTilt, dt) + move.headTilt
    this.head.position.y = 0.84 - this.sit * 0.01 + breath * 0.5

    this.head.scale.x = 1 + move.cheeks * 0.1

    // Ears trail behind vertical movement and flick now and then.
    const flick = Math.sin(t * 0.53) > 0.985 ? Math.sin(t * 40) * 0.18 : 0
    const swing = this.earSpring.step(MathUtils.clamp(-vertical * 0.09, -0.4, 0.4) - (low ? 0.24 : 0) - (asleep ? 0.18 : 0), dt) + move.ears
    this.ears.forEach((ear, index) => {
      ear.rotation.z = (index === 0 ? 1 : -1) * (swing + (index === 0 ? flick : 0))
      ear.rotation.x = swing * 0.3
    })

    // Arms: cheer, hold food, or hang.
    const wave = joyful ? 1 : 0
    this.arms.forEach((arm, index) => {
      const side = index === 0 ? 1 : -1
      const lift = drive.cheering ? 1.75 + Math.sin(t * 13 + index) * 0.22 : 0
      const reach = action === 'feed' ? -1.35 + Math.sin(t * 13) * 0.08 : asleep ? -0.4 : 0
      arm.rotation.z = MathUtils.damp(arm.rotation.z, side * (lift + Math.sin(t * 2.6) * 0.03 * (1 - wave) - (action === 'feed' ? 0.62 : 0) + move.lift[index]!), 16, dt)
      arm.rotation.x = MathUtils.damp(arm.rotation.x, reach + Math.sin(this.stepPhase + index * Math.PI) * 0.5 * drive.walk + move.reach[index]!, 16, dt)
      // Short arms: raised to the face, the whole paw comes forward so the big head cannot hide it.
      const raised = MathUtils.smoothstep(-arm.rotation.x, 1.4, 1.9)
      const { at } = this.spec.arm
      arm.position.set(at[0] * side, at[1] + raised * 0.2, at[2] + raised * 0.42)
    })

    this.feet.forEach((foot, index) => {
      const spec = this.spec.foot.at
      const side = index === 0 ? 1 : -1
      const kick = Math.sin(this.stepPhase + index * Math.PI) * stride
      foot.position.set(side * (spec[0] + this.sit * 0.07), spec[1] + Math.max(0, kick) * 0.1 + this.sit * 0.13, spec[2] + kick * 0.16 + this.sit * 0.24)
      foot.rotation.x = -this.sit * 1.05 - kick * 0.4
      foot.rotation.y = side * (0.16 + this.sit * 0.22)
    })

    if (this.tail) {
      const pace = joyful ? 15 : mood === 'happy' ? 7 : asleep || low ? 1 : 3.2
      const width = joyful ? 0.5 : low || asleep ? 0.07 : 0.24
      this.tail.rotation.y = MathUtils.damp(this.tail.rotation.y, Math.sin(t * pace) * width, 18, dt)
      this.tail.rotation.z = Math.sin(t * pace * 0.5) * width * 0.3
    }

    // Face.
    this.blinkAt -= dt
    if (this.blinkAt < -0.13) this.blinkAt = 1.6 + Math.random() * 3.2
    const eye: EyeShape = asleep ? 'closed' : joyful || (action === 'feed' && !drive.still) ? 'joy' : 'open'
    const mouth: MouthShape = asleep
      ? 'tiny'
      : action === 'feed'
        ? (Math.sin(t * 13) > 0 ? 'open' : 'smile')
        : joyful ? 'open' : low ? 'sad' : 'smile'
    const blink = this.blinkAt < 0 && !drive.still ? 0.12 : 1
    for (const { shape, object } of this.eyes) {
      object.visible = shape === eye
      if (shape === 'open') object.scale.y = blink * (mood === 'dirty' || mood === 'bored' ? 0.88 : 1)
    }
    for (const [shape, object] of this.mouths) object.visible = shape === mouth
    for (const brow of this.brows) brow.visible = low
    this.face.position.set(drive.look.x * 0.018 * lookScale, drive.look.y * 0.014 * lookScale, 0)
  }

  // Which of its own moves the friend is in the middle of, eased so any of them can be cut short.
  private strike(dt: number, drive: PetDrive): Pose {
    const free = !drive.still && drive.walk < 0.1 && !drive.cheering
    const calm = free && !drive.action && !drive.petted && (drive.mood === 'fine' || drive.mood === 'happy')
    let moment: Moment | null = !free ? null : drive.action ?? (drive.petted ? 'petted' : drive.mood === 'sleepy' ? 'sleep' : null)
    if (calm) {
      this.habitIn -= dt
      if (this.habitIn < 0) moment = 'habit'
      if (this.habitIn < -HABIT_SECONDS) this.habitIn = 9 + Math.random() * 9
    } else if (this.habitIn < 0) {
      this.habitIn = 6
    }
    if (moment !== this.moment) {
      this.moment = moment
      this.momentTime = 0
    }
    const goal = moment ? signatureMove(this.species, moment, this.momentTime) : REST
    this.momentTime += dt

    const { pose } = this
    const ease = (from: number, to: number) => MathUtils.damp(from, to, 26, dt)
    // A finished somersault is the same as none: never unwind it.
    const round = (from: number, to: number) => ease(from + Math.round((to - from) / (Math.PI * 2)) * Math.PI * 2, to)
    pose.turn = round(pose.turn, goal.turn)
    pose.flip = round(pose.flip, goal.flip)
    for (const key of ['hop', 'slide', 'roll', 'stretch', 'headNod', 'headTilt', 'headTurn', 'ears', 'run', 'cheeks'] as const) pose[key] = ease(pose[key], goal[key])
    for (const side of [0, 1] as const) {
      pose.lift[side] = ease(pose.lift[side], goal.lift[side])
      pose.reach[side] = ease(pose.reach[side], goal.reach[side])
    }

    return pose
  }

  dispose(): void {
    for (const item of this.owned) item.dispose()
    this.root.traverse((node) => {
      if (node instanceof InstancedMesh) {
        node.dispose()
        ;(node.material as Material).dispose()
      }
    })
    this.root.removeFromParent()
  }

  private fur(sculpture: Sculpture, scale = 1): Group {
    return createFur(geometryOf(sculpture, this.isSmall), { length: this.spec.fur * scale, shells: (this.isSmall ? SMALL_FUR_SHELLS : FUR_SHELLS)[this.quality] })
  }

  private appendage(spec: AppendageSpec, side: 1 | -1, sculpture = spec.sculpture, rest = spec.rest ?? [0, 0, 0]): Object3D {
    // pivot (animated) > resting pose > mirrored clay
    const pivot = new Group()
    pivot.position.set(spec.at[0] * side, spec.at[1], spec.at[2])
    const pose = new Group()
    pose.rotation.set(rest[0], rest[1] * side, rest[2] * side)
    const part = this.fur(sculpture, 0.75)
    part.scale.x = side
    pose.add(part)
    pivot.add(pose)

    return pivot
  }

  private buildBody(): void {
    const { spec } = this
    this.torso.add(this.fur(spec.body))
    for (const side of [1, -1] as const) {
      const arm = this.appendage(spec.arm, side)
      const foot = this.appendage(spec.foot, side)
      this.arms.push(arm)
      this.feet.push(foot)
      this.torso.add(arm)
      this.squash.add(foot)
    }
    if (spec.tail) {
      this.tail = this.appendage(spec.tail, 1)
      this.torso.add(this.tail)
    }
    if (spec.quills) this.torso.add(this.quills(spec.body, 150, 0.2))
  }

  private buildHead(): void {
    const { spec } = this
    this.head.position.y = 0.84
    this.torso.add(this.head)
    this.head.add(this.fur(spec.head))
    if (spec.ear) {
      for (const side of [1, -1] as const) {
        const other = side === -1 && spec.ear.other
        const sculpture = other ? { ...spec.ear.sculpture, ...other } : spec.ear.sculpture
        const ear = this.appendage(spec.ear, side, sculpture, side === -1 ? spec.ear.otherRest ?? spec.ear.rest : spec.ear.rest)
        this.ears.push(ear)
        this.head.add(ear)
      }
    }
    if (spec.quills) this.head.add(this.quills(spec.head, 330, 0.29))
  }

  private buildFace(): void {
    const { spec } = this
    const { eye, nose, mouth, ink } = spec.face
    this.head.add(this.face)
    const inkMaterial = this.own(new MeshBasicMaterial({ color: ink }))
    const eyeMaterial = this.own(new MeshBasicMaterial({ map: this.own(eyeTexture(ink)), transparent: true }))
    const eyeGeometry = this.own(domeGeometry())

    for (const side of [1, -1]) {
      const seat = this.seat(eye.x * side, eye.y, 0.35)
      const dome = new Mesh(eyeGeometry, eyeMaterial)
      dome.scale.set(eye.r, eye.r * 1.16, eye.r * 0.42)
      seat.add(dome)
      const holder = new Group()
      holder.add(seat)
      // Blink around the eye's own middle.
      seat.position.y -= eye.y
      holder.position.y = eye.y
      this.addEye('open', side, holder)

      const r = eye.r * 1.02
      this.addEye('joy', side, this.line(arc(eye.x * side, eye.y - r * 0.35, r, r * 0.85, 0.12, 0.88), 0.03, inkMaterial))
      this.addEye('closed', side, this.line(arc(eye.x * side, eye.y - r * 0.05, r, -r * 0.62, 0.1, 0.9), 0.027, inkMaterial))

      const brow = this.line([
        [side * (eye.x - eye.r * 0.55), eye.y + eye.r * 1.75],
        [side * (eye.x + eye.r * 0.1), eye.y + eye.r * 1.62],
        [side * (eye.x + eye.r * 0.7), eye.y + eye.r * 1.3],
      ], 0.02, inkMaterial)
      brow.visible = false
      this.brows.push(brow)
      this.face.add(brow)
    }

    if (nose) {
      const seat = this.seat(0, nose.y, 0.2)
      const ball = new Mesh(
        this.own(new SphereGeometry(1, 24, 18)),
        this.own(new MeshStandardMaterial({ color: nose.color, roughness: 0.3 })),
      )
      ball.scale.set(...nose.r)
      seat.add(ball)
      if (nose.r[0] > 0.07) {
        const shine = new Mesh(this.own(new SphereGeometry(1, 12, 8)), this.own(new MeshBasicMaterial({ color: '#ffffff' })))
        shine.scale.set(nose.r[0] * 0.28, nose.r[1] * 0.2, nose.r[2] * 0.2)
        shine.position.set(-nose.r[0] * 0.25, nose.r[1] * 0.55, nose.r[2] * 0.78)
        seat.add(shine)
      }
      this.face.add(seat)
    }

    if (spec.face.beak) this.buildBeak(spec.face.beak)
    else this.buildMouths(mouth, inkMaterial)

    if (spec.face.teeth) {
      const teeth = this.own(new MeshBasicMaterial({ color: '#ffffff' }))
      for (const side of [1, -1]) {
        const seat = this.seat(side * 0.021, mouth.y - 0.038, 0.1)
        const tooth = new Mesh(this.own(new SphereGeometry(1, 12, 10)), teeth)
        tooth.scale.set(0.021, 0.032, 0.014)
        seat.add(tooth)
        this.face.add(seat)
      }
    }

    if (spec.face.whiskers) {
      const material = this.own(new MeshBasicMaterial({ color: '#c98a5b' }))
      for (const side of [1, -1]) {
        for (const [y, rise] of [[0.5, 0.05], [0.41, -0.02]] as const) {
          const from = frontSurface(spec.head.blobs, side * 0.72, y)
          const curve = new CatmullRomCurve3([
            new Vector3(side * 0.72, y, from.z + 0.03),
            new Vector3(side * 0.93, y + rise * 0.7, from.z + 0.1),
            new Vector3(side * 1.12, y + rise, from.z + 0.08),
          ])
          this.face.add(new Mesh(this.own(new TubeGeometry(curve, 10, 0.009, 5)), material))
        }
      }
    }
  }

  private buildMouths(mouth: { y: number, width: number }, ink: Material): void {
    const { y, width: w } = mouth
    const smile = new Group()
    smile.add(
      this.line(arc(w * 0.5, y, w * 0.5, -w * 0.62, 0, 1), 0.015, ink),
      this.line(arc(-w * 0.5, y, w * 0.5, -w * 0.62, 0, 1), 0.015, ink),
    )
    this.addMouth('smile', smile)
    this.addMouth('sad', this.line(arc(0, y - w * 0.5, w * 0.6, w * 0.42, 0.05, 0.95), 0.016, ink))
    this.addMouth('tiny', this.line(arc(0, y - w * 0.12, w * 0.42, -w * 0.3, 0, 1), 0.015, ink))

    const open = new Group()
    const seat = this.seat(0, y - w * 0.62, 0.15)
    const cave = new Mesh(this.own(new SphereGeometry(1, 24, 18)), this.own(new MeshBasicMaterial({ color: '#8e2f42' })))
    cave.scale.set(w * 0.72, w * 0.82, 0.022)
    const tongue = new Mesh(this.own(new SphereGeometry(1, 20, 14)), this.own(new MeshBasicMaterial({ color: '#ff8c98' })))
    tongue.scale.set(w * 0.5, w * 0.42, 0.02)
    tongue.position.set(0, -w * 0.36, 0.009)
    seat.add(cave, tongue)
    seat.position.z += 0.012
    open.add(seat, ...smile.children.map((child) => child.clone()))
    this.addMouth('open', open)
  }

  private buildBeak(beak: { y: number, color: string }): void {
    const material = this.own(new MeshStandardMaterial({ color: beak.color, roughness: 0.55 }))
    const lower = this.own(new MeshStandardMaterial({ color: '#e98f1c', roughness: 0.6 }))
    const ball = this.own(new SphereGeometry(1, 28, 20))
    const make = (gap: number): Group => {
      const seat = this.seat(0, beak.y, 0.2)
      const top = new Mesh(ball, material)
      top.scale.set(0.135, 0.062, 0.12)
      top.position.y = gap * 0.35
      const bottom = new Mesh(ball, lower)
      bottom.scale.set(0.1, 0.05, 0.088)
      bottom.position.y = -0.042 - gap
      seat.add(top, bottom)
      if (gap > 0) {
        const inside = new Mesh(ball, this.own(new MeshBasicMaterial({ color: '#b8433f' })))
        inside.scale.set(0.09, 0.05, 0.07)
        inside.position.y = -0.03
        seat.add(inside)
      }

      return seat
    }
    this.addMouth('smile', make(0))
    this.addMouth('sad', make(0))
    this.addMouth('tiny', make(0.012))
    this.addMouth('open', make(0.05))
  }

  private addEye(shape: EyeShape, side: number, object: Object3D): void {
    this.eyes.push({ shape, side, object })
    this.face.add(object)
  }

  private addMouth(shape: MouthShape, object: Object3D): void {
    this.mouths.set(shape, object)
    this.face.add(object)
  }

  // A holder resting on the front of the face, partly turned to follow its curve.
  private seat(x: number, y: number, follow: number): Group {
    const { z, normal } = frontSurface(this.spec.head.blobs, x, y)
    const seat = new Group()
    seat.position.set(x, y, z + 0.006)
    const facing = new Vector3(normal[0] * follow * 1.6, normal[1] * follow, 1).normalize()
    seat.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), facing)

    return seat
  }

  // An inked stroke drawn on the face.
  private line(points: readonly (readonly [number, number])[], radius: number, material: Material): Object3D {
    const curve = new CatmullRomCurve3(points.map(([x, y]) => {
      const { z } = frontSurface(this.spec.head.blobs, x, y)

      return new Vector3(x, y, z + radius * 0.55 + 0.006)
    }))
    const stroke = new Group()
    stroke.add(new Mesh(this.own(new TubeGeometry(curve, 24, radius, 8)), material))
    const cap = this.own(new SphereGeometry(radius, 10, 8))
    for (const end of [0, 1]) {
      const dot = new Mesh(cap, material)
      dot.position.copy(curve.getPoint(end))
      stroke.add(dot)
    }

    return stroke
  }

  // Soft rounded quills, seated wherever the coat paint is.
  private quills(sculpture: Sculpture, count: number, length: number): Object3D {
    const { root, tip } = this.spec.quills!
    const coat = sculpture.paints![0]!
    const profile = [[0, -0.1], [0.3, 0], [0.33, 0.2], [0.24, 0.6], [0.13, 0.88], [0.05, 0.98], [0, 1]]
    const geometry = this.own(new LatheGeometry(profile.map(([x, y]) => new Vector2(x! * 0.42, y!)), 9))
    const position = geometry.getAttribute('position')
    const colors = new Float32Array(position.count * 3)
    const from = new Color(root)
    const to = new Color(tip)
    for (let i = 0; i < position.count; i += 1) {
      const mixed = from.clone().lerp(to, MathUtils.smoothstep(position.getY(i), 0.25, 0.95))
      colors.set([mixed.r, mixed.g, mixed.b], i * 3)
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3))

    const centre = new Vector3(0, sculpture.blobs[0]!.at[1], 0)
    const placed: Matrix4[] = []
    const up = new Vector3(0, 1, 0)
    for (let i = 0; i < count * 2; i += 1) {
      // Even spread over a sphere, pushed out to the surface.
      const y = 1 - (2 * (i + 0.5)) / (count * 2)
      const angle = i * 2.39996
      const flat = Math.sqrt(1 - y * y)
      const direction = new Vector3(Math.cos(angle) * flat, y, Math.sin(angle) * flat)
      let reach = 0
      for (let s = 0; s < 40; s += 1) {
        const p = centre.clone().addScaledVector(direction, reach)
        const d = distanceAt(sculpture.blobs, p.x, p.y, p.z)
        if (d > -0.002) break
        reach -= d
      }
      const at = centre.clone().addScaledVector(direction, reach)
      const inside = ((at.x - coat.at[0]) / coat.r[0]) ** 2 + ((at.y - coat.at[1]) / coat.r[1]) ** 2 + ((at.z - coat.at[2]) / coat.r[2]) ** 2
      if (inside > 0.97) continue
      const normal = new Vector3(...normalAt(sculpture.blobs, at.x, at.y, at.z))
      const lean = normal.clone().add(new Vector3(0, -0.12, -0.5)).normalize()
      const size = length * (0.86 + ((i * 7919) % 100) / 360)
      placed.push(new Matrix4().compose(at, new Quaternion().setFromUnitVectors(up, lean), new Vector3(size, size, size)))
    }
    const mesh = new InstancedMesh(geometry, this.own(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })), placed.length)
    placed.forEach((matrix, index) => mesh.setMatrixAt(index, matrix))
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false

    return mesh
  }

  private own<T extends { dispose: () => void }>(item: T): T {
    this.owned.push(item)

    return item
  }
}

function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): [number, number][] {
  return Array.from({ length: 9 }, (_, i) => {
    const angle = Math.PI * (from + ((to - from) * i) / 8)

    return [cx - Math.cos(angle) * rx, cy + Math.sin(angle) * ry]
  })
}

function domeGeometry(): SphereGeometry {
  const geometry = new SphereGeometry(1, 36, 24)
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < position.count; i += 1) uv.setXY(i, position.getX(i) * 0.5 + 0.5, position.getY(i) * 0.5 + 0.5)

  return geometry
}

// Big wet eyes: deep at the top, warm glow at the bottom, two lights.
function eyeTexture(ink: string): CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')!
  const deep = new Color(ink).multiplyScalar(0.55)
  const warm = new Color(ink).lerp(new Color('#c98564'), 0.42)
  const fill = context.createLinearGradient(0, 0, 0, size)
  fill.addColorStop(0, `#${deep.getHexString()}`)
  fill.addColorStop(0.5, ink)
  fill.addColorStop(1, `#${warm.getHexString()}`)
  context.fillStyle = fill
  context.fillRect(0, 0, size, size)

  const spot = (x: number, y: number, rx: number, ry: number, alpha: number) => {
    context.fillStyle = `rgba(255,255,255,${alpha})`
    context.beginPath()
    context.ellipse(x * size, y * size, rx * size, ry * size, -0.4, 0, Math.PI * 2)
    context.fill()
  }
  spot(0.36, 0.28, 0.135, 0.155, 1)
  spot(0.66, 0.66, 0.062, 0.07, 0.95)
  spot(0.5, 0.86, 0.2, 0.06, 0.22)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4

  return texture
}
