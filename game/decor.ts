// What coins buy: things that stand on the island or float above it. Every model is built
// around its own origin on the ground; world.ts decides where each place is.
import {
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  TorusGeometry,
  CylinderGeometry,
} from 'three'
import type { DecorId } from '~/types/pet'
import { clay, place, solid } from './clay'
import type { Blob, Paint } from './sculpt'

export type Decoration = {
  root: Group
  update?: (time: number) => void
  // A light that only burns at night.
  glow?: { light: PointLight, power: number }
}

export const ROOF_COLORS: Partial<Record<DecorId, string>> = {
  'roof-mint': '#5fd0ad',
  'roof-lavender': '#a48ff2',
  'roof-honey': '#ffb938',
}

export type Season = { grass: [base: string, light: string, dark: string, path: string], leaves: [base: string, light: string], falling: string | null }

export const NO_SEASON: Season = { grass: ['#a4dc78', '#b6e688', '#93d070', '#f5e0b5'], leaves: ['#7fcf83', '#a5e08f'], falling: null }
export const SEASONS: Partial<Record<DecorId, Season>> = {
  'season-blossom': { grass: ['#aee08a', '#c6eda0', '#9bd67c', '#ffe6ea'], leaves: ['#ffadc9', '#ffdbe7'], falling: '#ffb6cf' },
  'season-autumn': { grass: ['#d8c766', '#ead98a', '#c9b052', '#f2d7a4'], leaves: ['#ee8b3e', '#ffc457'], falling: '#ef8f3d' },
  'season-snow': { grass: ['#edf3ff', '#ffffff', '#d5e3f8', '#e9dccb'], leaves: ['#bfe0dc', '#ffffff'], falling: '#ffffff' },
}

const face = (y: number, z: number, gap = 0.08, size = 0.026): Paint[] => [
  { at: [gap, y, z], r: [size, size * 1.3, 0.1], color: '#4a2b3f', soft: 0.012, mirror: true },
  { at: [gap + 0.06, y - 0.05, z], r: [0.035, 0.022, 0.1], color: '#ff9aa8', soft: 0.02, mirror: true },
]

function group(...parts: (Mesh | Group | PointLight)[]): Group {
  const made = new Group()
  made.add(...parts)

  return made
}

function picnic(): Decoration {
  const cloth = clay([{ at: [0, 0.02, 0], r: [0.78, 0.05, 0.52] }], '#fff7f0', 0.035, [-0.6, -0.3, 0, 0.3, 0.6].map((x) => ({
    at: [x, 0.05, 0] as const, r: [0.075, 0.3, 1] as const, color: '#ff8fa8', soft: 0.02,
  })))
  const basket = clay([
    { at: [0, 0.2, 0], r: [0.24, 0.17, 0.19] },
    { at: [0, 0.4, 0], r: [0.2, 0.12, 0.15], carve: true, melt: 0.03 },
  ], '#d99a5b', 0.03)
  basket.position.set(-0.34, 0, -0.08)
  const handle = place(new Mesh(new TorusGeometry(0.19, 0.022, 10, 24, Math.PI), solid('#b97a45')), -0.34, 0.28, -0.08)
  const berries = ([[-0.42, 0.33, -0.02], [-0.28, 0.35, -0.05], [-0.34, 0.33, -0.16]] as const).map(([x, y, z]) => place(new Mesh(new SphereGeometry(0.07, 16, 12), solid('#ff5d73', 0.5)), x, y, z))
  const cake = clay([{ at: [0, 0.14, 0], r: [0.19, 0.1, 0.19] }], '#fff1d8', 0.025, [{ at: [0, 0.24, 0], r: [0.4, 0.08, 0.4], color: '#ff9fbb', soft: 0.02 }])
  cake.position.set(0.33, 0, 0.05)
  const cherry = place(new Mesh(new SphereGeometry(0.05, 14, 12), solid('#ff4f68', 0.4)), 0.33, 0.27, 0.05)

  return { root: group(cloth, basket, handle, ...berries, cake, cherry) }
}

function pond(): Decoration {
  const rim = Array.from({ length: 13 }, (_, i): Blob => {
    const angle = (i / 13) * Math.PI * 2

    return { at: [Math.cos(angle) * 0.72, 0.03, Math.sin(angle) * 0.5], r: 0.13 + (i % 3) * 0.018, melt: 0.02 }
  })
  const water = new Mesh(new CircleGeometry(1, 40), new MeshStandardMaterial({ color: '#6cccf5', roughness: 0.15, emissive: '#3aa5e0', emissiveIntensity: 0.22 }))
  water.rotation.x = -Math.PI / 2
  water.scale.set(0.7, 0.48, 1)
  water.position.y = 0.07
  water.receiveShadow = true
  const pad = place(new Mesh(new CylinderGeometry(0.14, 0.14, 0.02, 24), solid('#77cc6b')), 0.3, 0.09, 0.14)
  const duck = group(
    clay([
      { at: [0, 0.1, 0], r: [0.19, 0.12, 0.15] },
      { at: [0.1, 0.25, 0.02], r: 0.115, melt: 0.05 },
      { at: [-0.18, 0.15, 0], r: [0.07, 0.05, 0.07], melt: 0.06 },
    ], '#ffd43f', 0.022, [
      { at: [0.15, 0.27, 0.11], r: [0.02, 0.026, 0.05], color: '#4a2b3f', soft: 0.01 },
      { at: [0.07, 0.27, 0.12], r: [0.02, 0.026, 0.05], color: '#4a2b3f', soft: 0.01 },
    ]),
    clay([{ at: [0.13, 0.225, 0.14], r: [0.05, 0.022, 0.045] }], '#ff8a3c', 0.012),
  )

  return {
    root: group(clay(rim, '#d5d3e2', 0.035), water, pad, duck),
    update(time) {
      duck.position.set(Math.cos(time * 0.4) * 0.3 - 0.05, 0.05 + Math.sin(time * 2) * 0.012, Math.sin(time * 0.4) * 0.14)
      duck.rotation.set(0, Math.sin(time * 0.4) * 0.5, Math.sin(time * 1.7) * 0.05)
    },
  }
}

function campfire(): Decoration {
  const logs = [0, 1, 2].map((i) => {
    const log = clay([{ at: [-0.3, 0.09, 0], r: 0.075, to: [0.3, 0.12, 0], r2: 0.075 }], '#a9714f', 0.03)
    log.rotation.y = i * 1.05 + 0.3

    return log
  })
  const stones = clay(Array.from({ length: 9 }, (_, i): Blob => ({
    at: [Math.cos(i * 0.698) * 0.42, 0.04, Math.sin(i * 0.698) * 0.42], r: 0.1, melt: 0.01,
  })), '#cfcddd', 0.03)
  const flame = clay([
    { at: [0, 0.26, 0], r: [0.17, 0.16, 0.15] },
    { at: [0, 0.32, 0], r: 0.13, to: [0.03, 0.62, 0], r2: 0.025, melt: 0.08 },
    { at: [-0.1, 0.28, 0], r: 0.07, to: [-0.15, 0.44, 0], r2: 0.02, melt: 0.05 },
  ], '#ff8338', 0.022, [{ at: [0, 0.2, 0.13], r: [0.11, 0.13, 0.12], color: '#ffd84d', soft: 0.03 }, ...face(0.25, 0.14, 0.05, 0.016)])
  ;(flame.material as MeshStandardMaterial).emissive.set('#ff7a1f')
  ;(flame.material as MeshStandardMaterial).emissiveIntensity = 0.35
  const stick = clay([{ at: [0.5, 0.02, 0.06], r: 0.018, to: [0.2, 0.5, 0.1], r2: 0.014 }], '#b67c5a', 0.014)
  const treat = clay([{ at: [0.22, 0.5, 0.1], r: [0.075, 0.09, 0.075] }], '#fffaf2', 0.02)
  const light = new PointLight('#ff9d4a', 0, 5, 1.5)
  light.position.set(0, 0.6, 0.3)

  return {
    root: group(...logs, stones, flame, stick, treat, light),
    update(time) {
      flame.scale.set(1 + Math.sin(time * 9) * 0.05, 1 + Math.sin(time * 11) * 0.08, 1)
      flame.rotation.z = Math.sin(time * 5) * 0.05
    },
    glow: { light, power: 4 },
  }
}

function pinwheels(): Decoration {
  const heads: Group[] = []
  const root = new Group()
  for (const [x, z, height, color, other] of [[-0.42, 0.05, 0.62, '#ff8fa8', '#ffd34f'], [0, -0.12, 0.86, '#6fc9ff', '#ffffff'], [0.42, 0.08, 0.56, '#b79cff', '#8fe0b0']] as const) {
    root.add(place(new Mesh(new CylinderGeometry(0.018, 0.022, height, 8), solid('#fff3dd')), x, height / 2, z))
    const head = new Group()
    for (let i = 0; i < 4; i += 1) {
      const sail = clay([{ at: [0.05, 0.06, 0], r: 0.035, to: [0.2, 0.08, 0], r2: 0.075 }], i % 2 ? other : color, 0.022)
      sail.scale.z = 0.4
      sail.rotation.z = (i * Math.PI) / 2
      head.add(sail)
    }
    head.add(place(new Mesh(new SphereGeometry(0.045, 14, 10), solid('#ffcf33')), 0, 0, 0.03))
    head.position.set(x, height, z + 0.05)
    heads.push(head)
    root.add(head)
  }

  return { root, update: (time) => heads.forEach((head, i) => { head.rotation.z = -time * (1.6 + i * 0.5) }) }
}

function snowman(): Decoration {
  const body = clay([
    { at: [0, 0.24, 0], r: [0.32, 0.27, 0.3] },
    { at: [0, 0.62, 0], r: 0.22, melt: 0.04 },
  ], '#fbfdff', 0.03, [
    ...face(0.65, 0.2, 0.075, 0.024),
    { at: [0, 0.32, 0.3], r: [0.028, 0.028, 0.1], color: '#6b4256', soft: 0.01 },
    { at: [0, 0.2, 0.3], r: [0.028, 0.028, 0.1], color: '#6b4256', soft: 0.01 },
  ])
  const nose = clay([{ at: [0, 0.6, 0.2], r: 0.032, to: [0.03, 0.59, 0.36], r2: 0.01 }], '#ff9446', 0.014)
  const scarf = clay([
    { at: [0, 0.46, 0], r: [0.21, 0.055, 0.2] },
    { at: [0.12, 0.42, 0.18], r: 0.05, to: [0.16, 0.24, 0.27], r2: 0.055, melt: 0.04 },
  ], '#ff6f7f', 0.024)
  const hat = clay([
    { at: [0, 0.86, 0], r: 0.13, to: [0.03, 0.97, 0], r2: 0.09 },
    { at: [0, 0.8, 0], r: [0.21, 0.045, 0.2], melt: 0.03 },
  ], '#6d8df5', 0.024)
  const arms = clay([
    { at: [0.28, 0.32, 0], r: 0.02, to: [0.5, 0.5, 0.03], r2: 0.016 },
    { at: [-0.28, 0.32, 0], r: 0.02, to: [-0.5, 0.44, 0.03], r2: 0.016 },
  ], '#a9714f', 0.018)

  return { root: group(body, nose, scarf, hat, arms) }
}

function tent(): Decoration {
  const shell = clay([
    { at: [0, 0.12, 0], r: 0.46, to: [0, 0.66, 0], r2: 0.07 },
    { at: [0, 0.06, 0], r: [0.6, 0.12, 0.54], melt: 0.12 },
  ], '#ffcf5a', 0.028, [
    ...[-0.4, 0.4].map((x) => ({ at: [x, 0.3, 0] as const, r: [0.09, 1, 1] as const, color: '#fff7e6', soft: 0.03 })),
    { at: [0, 0.12, 0.5], r: [0.2, 0.36, 0.42], color: '#fff7e6', soft: 0.02 },
    { at: [0, 0.1, 0.5], r: [0.15, 0.3, 0.42], color: '#8a5a6a', soft: 0.02 },
  ])
  const flag = clay([{ at: [0, 0.68, -0.05], r: 0.014, to: [0, 0.95, -0.05], r2: 0.012 }], '#b67c5a', 0.014)
  const cloth = clay([{ at: [0.03, 0.9, -0.05], r: 0.045, to: [0.17, 0.89, -0.05], r2: 0.02 }], '#ff7d8a', 0.016)
  const light = new PointLight('#ffcf7a', 0, 3.5, 1.6)
  light.position.set(0, 0.3, 0.75)

  return {
    root: group(shell, flag, cloth, light),
    update: (time) => { cloth.rotation.x = Math.sin(time * 3) * 0.15 },
    glow: { light, power: 2.6 },
  }
}

function balloon(): Decoration {
  const stripes = ['#ff7d8a', '#ffd34f', '#ff7d8a'].map((color, i) => ({ at: [(i - 1) * 0.5, 0.95, 0] as const, r: [0.13, 1.2, 1.2] as const, color: i === 1 ? '#ffd34f' : color, soft: 0.04 }))
  const envelope = clay([
    { at: [0, 0.98, 0], r: [0.72, 0.74, 0.72] },
    { at: [0, 0.5, 0], r: 0.4, to: [0, 0.14, 0], r2: 0.17, melt: 0.3 },
  ], '#fff6ec', 0.055, [...stripes, ...face(0.95, 0.7, 0.17, 0.05)])
  const basket = clay([{ at: [0, -0.42, 0], r: [0.2, 0.15, 0.2] }], '#d99a5b', 0.035)
  const ropes = clay([
    { at: [0.14, 0.12, 0], r: 0.012, to: [0.15, -0.34, 0], r2: 0.012 },
    { at: [-0.14, 0.12, 0], r: 0.012, to: [-0.15, -0.34, 0], r2: 0.012 },
  ], '#8a6a86', 0.014)
  const root = group(envelope, basket, ropes)
  // Hangs a little low, so the whole balloon fits under the top of the screen.
  root.position.y = -0.5

  return {
    root: group(root),
    update(time) {
      envelope.position.y = basket.position.y = ropes.position.y = Math.sin(time * 0.8) * 0.12
      root.rotation.z = Math.sin(time * 0.5) * 0.04
    },
  }
}

function rainbow(): Decoration {
  const root = new Group()
  ;['#ff8b98', '#ffb562', '#ffe06b', '#93dd8e', '#7fcaff', '#b7a0ff'].forEach((color, i) => {
    const band = new Mesh(new TorusGeometry(1.3 - i * 0.115, 0.064, 14, 64, Math.PI), new MeshStandardMaterial({ color, roughness: 0.7, emissive: color, emissiveIntensity: 0.25 }))
    root.add(band)
  })
  for (const side of [1, -1]) {
    const puff = clay([
      { at: [0, 0, 0], r: [0.42, 0.24, 0.28] },
      { at: [0.28, -0.05, 0], r: [0.24, 0.16, 0.2], melt: 0.1 },
      { at: [-0.28, -0.05, 0], r: [0.24, 0.16, 0.2], melt: 0.1 },
      { at: [0.05, 0.16, 0], r: 0.2, melt: 0.1 },
    ], '#ffffff', 0.05)
    puff.position.set(side * 1.0, -0.02, 0.1)
    root.add(puff)
  }

  return { root }
}

function whale(): Decoration {
  const body = clay([
    { at: [0, 0, 0], r: [0.8, 0.5, 0.5] },
    { at: [-0.5, 0.02, 0], r: 0.32, to: [-1.0, 0.28, 0], r2: 0.1, melt: 0.3 },
    { at: [-1.0, 0.3, 0], r: 0.08, to: [-1.22, 0.42, 0.26], r2: 0.09, melt: 0.08 },
    { at: [-1.0, 0.3, 0], r: 0.08, to: [-1.22, 0.42, -0.26], r2: 0.09, melt: 0.08 },
    { at: [0.05, -0.28, 0.42], r: 0.1, to: [-0.18, -0.46, 0.66], r2: 0.07, melt: 0.1 },
  ], '#7fb2ff', 0.045, [
    { at: [0.1, -0.5, 0], r: [0.95, 0.36, 0.8], color: '#f2f8ff', soft: 0.05 },
    { at: [0.42, 0.04, 0.42], r: [0.045, 0.06, 0.14], color: '#33415e', soft: 0.014 },
    { at: [0.3, -0.1, 0.46], r: [0.08, 0.045, 0.14], color: '#ff9aa8', soft: 0.03 },
  ])
  const spout = clay([
    { at: [0.12, 0.5, 0], r: 0.035, to: [0.12, 0.72, 0], r2: 0.045 },
    { at: [0.12, 0.74, 0], r: 0.045, to: [0.32, 0.8, 0], r2: 0.055, melt: 0.05 },
    { at: [0.12, 0.74, 0], r: 0.045, to: [-0.08, 0.8, 0], r2: 0.055, melt: 0.05 },
  ], '#dff4ff', 0.026)
  const swimmer = group(body, spout)

  return {
    root: group(swimmer),
    update(time) {
      swimmer.position.set(Math.sin(time * 0.22) * 0.7, Math.sin(time * 0.7) * 0.16, 0)
      swimmer.rotation.z = Math.cos(time * 0.7) * 0.06
      spout.scale.y = 1 + Math.sin(time * 4) * 0.06
    },
  }
}

const BUILDERS: Partial<Record<DecorId, () => Decoration>> = {
  'garden-picnic': picnic,
  'garden-pond': pond,
  'garden-campfire': campfire,
  'yard-pinwheel': pinwheels,
  'yard-snowman': snowman,
  'yard-tent': tent,
  'sky-balloon': balloon,
  'sky-rainbow': rainbow,
  'sky-whale': whale,
}

export function buildDecor(id: DecorId): Decoration | null {
  return BUILDERS[id]?.() ?? null
}

// Keepsakes for the later levels.
export function buildMailbox(): Decoration {
  const flag = clay([{ at: [0, 0, 0], r: 0.02, to: [0, 0.16, 0], r2: 0.02 }, { at: [0, 0.16, 0], r: 0.035, to: [0.08, 0.16, 0], r2: 0.03, melt: 0.02 }], '#ffd34f', 0.014)
  flag.position.set(0.25, 0.72, 0)

  return {
    root: group(
      clay([{ at: [0, 0, 0], r: 0.055, to: [0, 0.6, 0], r2: 0.05 }], '#fff3dd', 0.03),
      clay([{ at: [0, 0.72, -0.14], r: 0.2, to: [0, 0.72, 0.16], r2: 0.2 }], '#ff7d8a', 0.028, [
        { at: [0, 0.8, 0.36], r: [0.12, 0.018, 0.1], color: '#6b4256', soft: 0.01 },
        { at: [0, 0.69, 0.36], r: [0.09, 0.055, 0.08], color: '#fff6ec', soft: 0.012 },
      ]),
      flag,
    ),
    update: (time) => { flag.rotation.z = Math.max(0, Math.sin(time * 0.9)) * -0.5 },
  }
}

export function buildButterflies(): Decoration {
  const root = new Group()
  const wing = new BufferGeometry()
  const outline: number[] = []
  // One wing: two round lobes, fanned from the body.
  const points = Array.from({ length: 17 }, (_, i) => {
    const angle = -1.25 + (i / 16) * 2.5
    const reach = 0.13 * (0.62 + 0.38 * Math.abs(Math.sin(angle * 1.9)))

    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const
  })
  for (let i = 0; i < points.length - 1; i += 1) outline.push(0, 0, 0, ...points[i]!, 0, ...points[i + 1]!, 0)
  wing.setAttribute('position', new Float32BufferAttribute(outline, 3))
  const flies = ['#ff9fd0', '#8fd0ff', '#ffd95a'].map((color, i) => {
    const material = new MeshBasicMaterial({ color, side: DoubleSide })
    const left = new Mesh(wing, material)
    const right = new Mesh(wing, material)
    const body = new Mesh(new SphereGeometry(0.02, 8, 6), new MeshBasicMaterial({ color: '#5b3a4b' }))
    body.scale.y = 3
    const fly = group(left, right, body)
    root.add(fly)

    return { fly, left, right, i }
  })

  return {
    root,
    update(time) {
      for (const { fly, left, right, i } of flies) {
        const t = time * (0.35 + i * 0.06) + i * 2.1
        fly.position.set(Math.sin(t) * (2 + i * 0.35), 1.7 + i * 0.4 + Math.sin(t * 2.7) * 0.3, -0.75 + Math.cos(t * 1.3) * 0.4)
        fly.rotation.z = Math.cos(t) * -0.4
        const flap = 0.25 + Math.abs(Math.sin(time * 9 + i)) * 1.05
        left.rotation.y = Math.PI - flap
        right.rotation.y = flap
      }
    },
  }
}
