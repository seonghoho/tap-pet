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

// Gifts of the season events. -------------------------------------------------------------

function tteokguk(): Decoration {
  const table = clay([
    { at: [0, 0.27, 0], r: [0.68, 0.045, 0.46] },
    ...[[0.42, 0.24], [-0.42, 0.24], [0.42, -0.24], [-0.42, -0.24]].map(([x, z]): Blob => ({ at: [x!, 0.22, z!], r: 0.055, to: [x! * 1.12, 0.02, z! * 1.12], r2: 0.045, melt: 0.04 })),
  ], '#b5744d', 0.032)
  const bowl = clay([
    { at: [-0.14, 0.43, 0], r: [0.31, 0.17, 0.29] },
    { at: [-0.14, 0.6, 0], r: [0.29, 0.13, 0.27], carve: true, melt: 0.03 },
  ], '#fbfbff', 0.028, [{ at: [-0.14, 0.42, 0], r: [0.6, 0.022, 0.6], color: '#7fa8ee', soft: 0.01 }])
  const soup = place(new Mesh(new CylinderGeometry(0.25, 0.25, 0.03, 32), solid('#fff0cf', 0.4)), -0.14, 0.51, 0)
  soup.scale.z = 0.93
  const cakes = clay([[-0.25, 0.06], [-0.1, 0.11], [-0.02, -0.02], [-0.18, -0.1], [-0.13, 0.0]].map(([x, z], i): Blob => ({ at: [x!, 0.535 + (i === 4 ? 0.02 : 0), z!], r: [0.075, 0.024, 0.052], melt: 0.006 })), '#ffffff', 0.018)
  const topping = clay([
    { at: [-0.22, 0.57, -0.02], r: 0.016, to: [-0.08, 0.575, 0.05], r2: 0.016 },
    { at: [-0.2, 0.57, 0.05], r: 0.016, to: [-0.06, 0.575, -0.03], r2: 0.016 },
  ], '#ffc93d', 0.014)
  const green = clay([[-0.05, 0.07], [-0.24, -0.06], [-0.13, -0.07]].map(([x, z]): Blob => ({ at: [x!, 0.56, z!], r: 0.02 })), '#6dc26a', 0.014)
  // A lucky pouch, tied shut.
  const pouch = clay([
    { at: [0.38, 0.42, 0.06], r: [0.15, 0.13, 0.12] },
    { at: [0.38, 0.57, 0.06], r: [0.11, 0.05, 0.09], melt: 0.05 },
  ], '#ff5a70', 0.022, [{ at: [0.38, 0.42, 0.2], r: [0.05, 0.05, 0.06], color: '#ffd75e', soft: 0.012 }])
  const cord = place(new Mesh(new TorusGeometry(0.085, 0.016, 10, 28), solid('#ffd75e')), 0.38, 0.535, 0.06)
  cord.rotation.x = Math.PI / 2

  return { root: group(table, bowl, soup, cakes, topping, green, pouch, cord) }
}

function tulips(): Decoration {
  const heads: Group[] = []
  const root = group(clay([{ at: [0, 0.02, 0], r: [0.66, 0.07, 0.36] }], '#b98a66', 0.035))
  const colors = ['#ff7d9c', '#ffd04f', '#ffffff', '#c79bff', '#ff9e6b']
  ;[[-0.46, 0.02], [-0.25, 0.17], [-0.2, -0.14], [0.02, 0.05], [0.24, -0.12], [0.27, 0.17], [0.48, 0.01]].forEach(([x, z], i) => {
    const height = 0.36 + ((i * 5) % 7) * 0.026
    const flower = group(
      clay([
        { at: [0, 0, 0], r: 0.018, to: [0, height, 0], r2: 0.016 },
        { at: [0.03, 0.05, 0], r: 0.03, to: [0.12, 0.24, 0.03], r2: 0.012, melt: 0.02 },
        { at: [-0.03, 0.05, 0], r: 0.03, to: [-0.11, 0.2, 0.03], r2: 0.012, melt: 0.02 },
      ], '#7cc56c', 0.02),
      clay([
        { at: [0, height + 0.06, 0], r: [0.092, 0.095, 0.085] },
        ...[0, 1, 2].map((p): Blob => ({ at: [Math.sin(p * 2.1) * 0.045, height + 0.1, Math.cos(p * 2.1) * 0.045], r: 0.05, to: [Math.sin(p * 2.1) * 0.06, height + 0.19, Math.cos(p * 2.1) * 0.06], r2: 0.018, melt: 0.02 })),
      ], colors[i % colors.length]!, 0.02),
    )
    flower.position.set(x!, 0.04, z!)
    heads.push(flower)
    root.add(flower)
  })

  return { root, update: (time) => heads.forEach((head, i) => { head.rotation.z = Math.sin(time * 1.3 + i * 0.8) * 0.07 }) }
}

function watermelon(): Decoration {
  const cloth = clay([{ at: [0, 0.02, 0], r: [0.74, 0.045, 0.46] }], '#fff7f0', 0.035, [-0.5, -0.17, 0.17, 0.5].map((x) => ({
    at: [x, 0.05, 0] as const, r: [0.08, 0.3, 1] as const, color: '#7fd0f5', soft: 0.02,
  })))
  const pole = clay([{ at: [-0.3, 0.05, -0.18], r: 0.024, to: [-0.18, 1.12, -0.16], r2: 0.02 }], '#fff3dd', 0.02)
  const shade = clay([
    { at: [0, 0, 0], r: [0.62, 0.32, 0.62] },
    { at: [0, -0.2, 0], r: [0.72, 0.24, 0.72], carve: true, melt: 0.03 },
  ], '#ff7f8f', 0.035, [-0.4, 0, 0.4].map((x) => ({ at: [x, 0.1, 0] as const, r: [0.1, 1, 1] as const, color: '#fffaf2', soft: 0.02 })))
  shade.position.set(-0.17, 1.02, -0.16)
  shade.rotation.z = -0.12
  const melon = clay([{ at: [-0.24, 0.24, 0.02], r: [0.24, 0.21, 0.21] }], '#4fae5e', 0.026, [-0.4, -0.24, -0.08].map((x) => ({
    at: [x, 0.24, 0.02] as const, r: [0.022, 0.5, 0.5] as const, color: '#2f7f45', soft: 0.02,
  })))
  const slice = clay([
    { at: [0, 0, 0], r: [0.3, 0.3, 0.07] },
    { at: [0, 0.3, 0], r: [0.5, 0.29, 0.3], carve: true, melt: 0.01 },
  ], '#ff5d6c', 0.02, [
    { at: [0, -0.01, 0], r: [0.265, 0.265, 0.5], color: '#ff5d6c', soft: 0.01 },
    ...[[-0.13, -0.08], [0, -0.1], [0.13, -0.08], [-0.06, -0.18], [0.07, -0.18]].map(([x, y]) => ({ at: [x!, y!, 0] as const, r: [0.014, 0.022, 0.2] as const, color: '#4a2b3f', soft: 0.008 })),
  ])
  const rind = place(new Mesh(new TorusGeometry(0.29, 0.034, 12, 40, Math.PI), solid('#5fbf6a')), 0, 0, 0)
  rind.rotation.z = Math.PI
  const cut = group(slice, rind)
  cut.position.set(0.3, 0.36, 0.1)
  cut.rotation.set(-0.12, -0.2, 0.08)

  return { root: group(cloth, pole, shade, melon, cut) }
}

function moon(): Decoration {
  const disc = clay([{ at: [0, 0, 0], r: 0.92 }], '#ffe58a', 0.05, [
    { at: [0.42, 0.42, 0.7], r: [0.18, 0.15, 0.3], color: '#ffd663', soft: 0.05 },
    { at: [-0.5, 0.3, 0.7], r: [0.12, 0.1, 0.3], color: '#ffd663', soft: 0.04 },
    { at: [0.5, -0.32, 0.7], r: [0.13, 0.11, 0.3], color: '#ffd663', soft: 0.04 },
    { at: [0.2, 0.12, 0.9], r: [0.075, 0.095, 0.2], color: '#5b3a34', soft: 0.02, mirror: true },
    { at: [0.36, -0.04, 0.86], r: [0.1, 0.06, 0.2], color: '#ffa98a', soft: 0.05, mirror: true },
  ])
  const glow = disc.material as MeshStandardMaterial
  glow.emissive.set('#ffcf5a')
  glow.emissiveIntensity = 0.38
  const cloud = clay([
    { at: [0, 0, 0], r: [0.62, 0.2, 0.3] },
    { at: [-0.36, 0.1, 0], r: 0.22, melt: 0.1 },
    { at: [0.3, 0.1, 0], r: 0.25, melt: 0.1 },
    { at: [0.7, -0.04, 0], r: [0.3, 0.14, 0.22], melt: 0.1 },
  ], '#ffffff', 0.05)
  // The rabbit of the moon, come out to look.
  const bunny = clay([
    { at: [0, 0.14, 0], r: [0.17, 0.17, 0.15] },
    { at: [0, 0.4, 0.02], r: [0.18, 0.16, 0.15], melt: 0.05 },
    { at: [0.07, 0.52, 0], r: 0.04, to: [0.1, 0.76, 0], r2: 0.045, melt: 0.04 },
    { at: [-0.07, 0.52, 0], r: 0.04, to: [-0.12, 0.74, 0], r2: 0.045, melt: 0.04 },
  ], '#fffdfd', 0.024, face(0.41, 0.17, 0.065, 0.02))
  bunny.position.set(-0.1, 0.12, 0.05)
  const float = group(cloud, bunny)
  float.position.set(0.62, -0.86, 0.75)

  return {
    root: group(disc, float),
    update(time) {
      float.position.x = 0.62 + Math.sin(time * 0.35) * 0.12
      bunny.position.y = 0.12 + Math.abs(Math.sin(time * 1.6)) * 0.06
    },
  }
}

function pumpkins(): Decoration {
  const pumpkin = (size: number, color: string): Mesh => clay(Array.from({ length: 9 }, (_, i): Blob => ({
    at: [Math.cos(i * 0.698 + 0.35) * size * 0.55, size * 0.78, Math.sin(i * 0.698 + 0.35) * size * 0.55], r: [size * 0.52, size * 0.78, size * 0.52], melt: 0.012,
  })), color, 0.03)
  const stem = (size: number): Mesh => clay([{ at: [0, size * 1.45, 0], r: 0.045, to: [0.04, size * 1.45 + 0.14, 0], r2: 0.032 }], '#86ac58', 0.022)
  // The big one is a lantern with a smile.
  const big = group(pumpkin(0.36, '#ff9a3d'), stem(0.36), clay([
    { at: [0.13, 0.34, 0.375], r: [0.04, 0.055, 0.03] },
    { at: [-0.13, 0.34, 0.375], r: [0.04, 0.055, 0.03] },
    { at: [-0.09, 0.22, 0.385], r: 0.018, to: [0, 0.185, 0.395], r2: 0.02 },
    { at: [0, 0.185, 0.395], r: 0.02, to: [0.09, 0.22, 0.385], r2: 0.018 },
  ], '#fff2a8', 0.018))
  const lit = (big.children[2] as Mesh).material as MeshStandardMaterial
  lit.emissive.set('#ffd23f')
  lit.emissiveIntensity = 0.8
  big.position.set(-0.12, 0, 0)
  const small = group(pumpkin(0.2, '#ffc063'), stem(0.2))
  small.position.set(0.42, 0, 0.14)
  const pale = group(pumpkin(0.16, '#fff0d8'), stem(0.16))
  pale.position.set(0.22, 0, 0.42)
  const leaves = clay([[-0.55, 0.3], [0.6, -0.15], [-0.35, 0.5]].map(([x, z]): Blob => ({ at: [x!, 0.03, z!], r: [0.11, 0.022, 0.08], melt: 0.005 })), '#ee7f3e', 0.02)
  const light = new PointLight('#ffb04a', 0, 4, 1.5)
  light.position.set(-0.1, 0.45, 0.75)

  return { root: group(big, small, pale, leaves, light), glow: { light, power: 3.2 } }
}

function christmasTree(): Decoration {
  const tree = clay([
    { at: [0, 0.32, 0], r: 0.42, to: [0, 0.62, 0], r2: 0.14 },
    { at: [0, 0.62, 0], r: 0.32, to: [0, 0.9, 0], r2: 0.1, melt: 0.03 },
    { at: [0, 0.92, 0], r: 0.21, to: [0, 1.18, 0], r2: 0.04, melt: 0.03 },
  ], '#58b87a', 0.032, [
    { at: [0, 1.2, 0], r: [0.17, 0.12, 0.2], color: '#ffffff', soft: 0.04 },
    { at: [-0.24, 0.82, 0.16], r: [0.15, 0.08, 0.2], color: '#ffffff', soft: 0.04 },
    { at: [0.3, 0.56, 0.2], r: [0.15, 0.08, 0.2], color: '#ffffff', soft: 0.04 },
  ])
  const trunk = place(new Mesh(new CylinderGeometry(0.09, 0.11, 0.2, 16), solid('#a9714f')), 0, 0.05, 0)
  const bulbs = ['#ff5f74', '#ffd34f', '#6bc4ff', '#ff9fd0'].map((color) => new MeshStandardMaterial({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.3 }))
  const balls = ([[0.02, 0.4, 0.42], [0.28, 0.36, 0.33], [-0.27, 0.42, 0.33], [0.12, 0.7, 0.31], [-0.15, 0.66, 0.3], [0.05, 0.98, 0.2], [0.27, 0.72, 0.16], [-0.1, 0.92, 0.18]] as const).map(([x, y, z], i) => place(new Mesh(new SphereGeometry(0.055, 16, 12), bulbs[i % 4]!), x, y, z))
  const star = clay(Array.from({ length: 5 }, (_, i): Blob => ({
    at: [0, 0, 0], r: 0.05, to: [Math.sin(i * 1.257) * 0.13, Math.cos(i * 1.257) * 0.13, 0], r2: 0.022, melt: 0.03,
  })), '#ffd23f', 0.018)
  star.position.set(0, 1.29, 0.02)
  const gold = star.material as MeshStandardMaterial
  gold.emissive.set('#ffbf2e')
  gold.emissiveIntensity = 0.5
  const gift = (color: string, tie: string, size: number, x: number, z: number): Mesh => {
    const box = clay([{ at: [0, size, 0], r: [size, size, size] }, { at: [size * 0.45, size, size * 0.45], r: size * 0.72, melt: 0.05 }, { at: [-size * 0.45, size, size * 0.45], r: size * 0.72, melt: 0.05 }, { at: [0, size * 2, 0], r: [size * 0.5, size * 0.25, size * 0.3], melt: 0.02 }], color, 0.02, [
      { at: [0, size, 0], r: [size * 0.2, 1, 1], color: tie, soft: 0.01 },
      { at: [0, size * 2.1, 0], r: [1, size * 0.35, 1], color: tie, soft: 0.01 },
    ])
    box.position.set(x, 0, z)

    return box
  }
  const light = new PointLight('#ffd98a', 0, 4, 1.5)
  light.position.set(0, 0.8, 0.8)

  return {
    root: group(trunk, tree, ...balls, star, gift('#ff7d8a', '#fff6ec', 0.13, 0.46, 0.3), gift('#7fb8ff', '#ffe27a', 0.1, -0.44, 0.38), light),
    update(time) {
      bulbs.forEach((bulb, i) => { bulb.emissiveIntensity = 0.3 + Math.max(0, Math.sin(time * 2 + i * 1.6)) * 0.55 })
      star.rotation.y = Math.sin(time * 0.9) * 0.5
    },
    glow: { light, power: 3 },
  }
}

// Gifts for caring day after day. ---------------------------------------------------------

function swing(): Decoration {
  const legs = clay([1, -1].flatMap((side): Blob[] => [
    { at: [side * 0.62, 0.03, 0.3], r: 0.055, to: [side * 0.5, 1.12, 0], r2: 0.05 },
    { at: [side * 0.62, 0.03, -0.3], r: 0.055, to: [side * 0.5, 1.12, 0], r2: 0.05, melt: 0.03 },
  ]).concat({ at: [-0.56, 1.13, 0], r: 0.055, to: [0.56, 1.13, 0], r2: 0.055, melt: 0.04 }), '#fff3dd', 0.03)
  const leaves = clay([[-0.5, 1.16, 0.05], [-0.38, 1.2, 0.03], [0.4, 1.19, 0.03], [0.52, 1.15, 0.05], [-0.56, 0.98, 0.08], [0.57, 0.97, 0.08]].map(([x, y, z]): Blob => ({
    at: [x!, y!, z!], r: [0.1, 0.07, 0.08], melt: 0.03,
  })), '#86cf7a', 0.024)
  const flowers = ([[-0.46, 1.2, 0.1, '#ff8fb0'], [-0.57, 1.06, 0.12, '#ffd34f'], [0.45, 1.21, 0.1, '#ffffff'], [0.57, 1.04, 0.12, '#ff8fb0']] as const).map(([x, y, z, color]) => {
    const flower = clay([
      ...Array.from({ length: 5 }, (_, i): Blob => ({ at: [Math.sin(i * 1.257) * 0.045, Math.cos(i * 1.257) * 0.045, 0], r: [0.036, 0.036, 0.022] })),
    ], color, 0.014, [{ at: [0, 0, 0.02], r: [0.028, 0.028, 0.05], color: color === '#ffd34f' ? '#ff9a4a' : '#ffc23d', soft: 0.008 }])
    flower.position.set(x, y, z)

    return flower
  })
  // Everything that swings hangs from the bar.
  const hanging = group(
    clay([1, -1].map((side): Blob => ({ at: [side * 0.27, 0, 0], r: 0.017, to: [side * 0.25, -0.76, 0], r2: 0.017 })), '#b67c5a', 0.016),
    clay([{ at: [-0.27, -0.79, 0], r: 0.055, to: [0.27, -0.79, 0], r2: 0.055 }, { at: [0, -0.79, 0], r: [0.33, 0.045, 0.14], melt: 0.03 }], '#d99a5b', 0.026),
    clay([{ at: [0, -0.71, 0], r: [0.22, 0.06, 0.12] }], '#ff9fbb', 0.024),
  )
  hanging.position.y = 1.12

  const frame = group(legs, leaves, ...flowers, hanging)
  frame.scale.setScalar(0.84)

  return { root: group(frame), update: (time) => { hanging.rotation.x = Math.sin(time * 1.5) * 0.3 } }
}

function smilingStar(): Decoration {
  const shine = (mesh: Mesh, color: string, power: number): Mesh => {
    const material = mesh.material as MeshStandardMaterial
    material.emissive.set(color)
    material.emissiveIntensity = power

    return mesh
  }
  const points = (reach: number, thick: number): Blob[] => Array.from({ length: 5 }, (_, i): Blob => ({
    at: [0, 0, 0], r: thick, to: [Math.sin(i * 1.257) * reach, Math.cos(i * 1.257) * reach, 0], r2: thick * 0.42, melt: thick * 0.5,
  }))
  const star = shine(clay(points(0.72, 0.4), '#ffdc5e', 0.034, [
    { at: [0.33, -0.08, 0.36], r: [0.1, 0.06, 0.4], color: '#ff8f80', soft: 0.04, mirror: true },
    // A smile: a round mouth with its upper half painted over again.
    { at: [0, -0.09, 0.42], r: [0.115, 0.095, 0.4], color: '#c9463a', soft: 0.01 },
    { at: [0, -0.02, 0.42], r: [0.16, 0.085, 0.4], color: '#ffdc5e', soft: 0.01 },
    { at: [0.17, 0.06, 0.4], r: [0.075, 0.105, 0.4], color: '#4a2b2f', soft: 0.01, mirror: true },
  ]), '#ffb92e', 0.32)
  const little = ([['#ffb3cf', '#ff7fae', 1.15], ['#a9d8ff', '#6bb4ff', 1.32], ['#c9f0b8', '#8bd47a', 1.24]] as const).map(([color, glow, reach], i) => ({
    mesh: shine(clay(points(0.15, 0.08), color, 0.024), glow, 0.3), reach, i,
  }))

  return {
    root: group(star, ...little.map(({ mesh }) => mesh)),
    update(time) {
      star.rotation.z = Math.sin(time * 0.7) * 0.1
      star.position.y = Math.sin(time * 0.9) * 0.08
      for (const { mesh, reach, i } of little) {
        const angle = time * 0.25 + i * 2.1
        mesh.position.set(Math.cos(angle) * reach, Math.sin(angle) * reach * 0.8, 0.1)
        mesh.rotation.z = -angle
      }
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
  'garden-tteokguk': tteokguk,
  'garden-tulips': tulips,
  'garden-watermelon': watermelon,
  'sky-moon': moon,
  'yard-pumpkins': pumpkins,
  'yard-tree': christmasTree,
  'yard-swing': swing,
  'sky-star': smilingStar,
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
