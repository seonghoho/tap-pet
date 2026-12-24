// Things to wear, sized to each friend's crown and neck.
import {
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import type { PetOutfitId, PetSpecies } from '~/types/pet'
import { createFur } from './fur'
import { clay } from './clay'
import { type Blob, frontSurface, sculpt } from './sculpt'
import type { SpeciesSpec } from './species'

const plastic = (color: string, roughness = 0.45) => new MeshStandardMaterial({ color, roughness })

function mesh(geometry: ConstructorParameters<typeof Mesh>[0], material: MeshStandardMaterial): Mesh {
  const made = new Mesh(geometry, material)
  made.castShadow = true

  return made
}

// How far each hat rises above the head, so pictures leave room for it.
export const HAT_HEIGHT: Partial<Record<PetOutfitId, number>> = { 'party-hat': 0.4, gat: 0.32, 'santa-hat': 0.36, 'pumpkin-hat': 0.4, 'straw-hat': 0.26 }

export function createOutfit(outfit: PetOutfitId, spec: SpeciesSpec, species: PetSpecies): { head?: Group, body?: Group } {
  if (outfit === 'party-hat') return { head: partyHat(spec) }
  if (outfit === 'ribbon') return { head: ribbon(spec, species) }
  if (outfit === 'glasses') return { head: glasses(spec) }
  if (outfit === 'santa-hat') return { head: santaHat(spec) }
  if (outfit === 'gat') return { head: gat(spec) }
  if (outfit === 'flower-crown') return { head: flowerCrown(spec) }
  if (outfit === 'straw-hat') return { head: strawHat(spec) }
  if (outfit === 'pumpkin-hat') return { head: pumpkinHat(spec) }
  if (outfit === 'saekdong') return { body: saekdong() }

  return { body: scarf() }
}

function partyHat(spec: SpeciesSpec): Group {
  const hat = new Group()
  const cone = mesh(new ConeGeometry(0.27, 0.56, 40), plastic('#ff6f91'))
  cone.position.y = 0.26
  hat.add(cone)
  const colors = ['#ffd84d', '#ffffff', '#6fd3ff']
  for (let i = 0; i < 14; i += 1) {
    const h = 0.05 + (i / 14) * 0.38
    const angle = i * 2.4
    const radius = 0.27 * (1 - h / 0.56)
    const dot = mesh(new SphereGeometry(0.032, 12, 10), plastic(colors[i % 3]!))
    dot.position.set(Math.cos(angle) * radius, h - 0.02, Math.sin(angle) * radius)
    hat.add(dot)
  }
  const pom = createFur(sculpt({ color: '#ffd84d', cell: 0.03, blobs: [{ at: [0, 0, 0], r: 0.085 }] }), { length: 0.05 })
  pom.position.y = 0.56
  hat.add(pom)
  hat.position.set(0.1, spec.crown - 0.02, 0.06)
  hat.rotation.z = -0.16

  return hat
}

function ribbon(spec: SpeciesSpec, species: PetSpecies): Group {
  const bow = new Group()
  const material = plastic('#ff5f86', 0.6)
  for (const side of [1, -1]) {
    const loop = mesh(sculpt({
      color: '#ffffff',
      cell: 0.022,
      blobs: [
        { at: [0.05, 0, 0], r: 0.05, to: [0.24, 0.05, 0], r2: 0.13 },
        { at: [0.05, 0, 0], r: 0.05, to: [0.24, -0.05, 0], r2: 0.12, melt: 0.08 },
        { at: [0.25, 0, 0.13], r: [0.1, 0.1, 0.08], carve: true, melt: 0.05 },
      ],
    }), material)
    loop.scale.x = side
    bow.add(loop)
  }
  bow.add(mesh(new SphereGeometry(0.075, 20, 16), plastic('#ff86a5', 0.6)))
  const long = species === 'rabbit'
  const x = long ? 0.02 : 0.36
  const y = long ? 1.32 : 1.27
  bow.position.set(x, y, frontSurface(spec.head.blobs, x, y).z + 0.1)
  bow.rotation.set(-0.45, 0.15, long ? 0 : -0.3)
  bow.scale.setScalar(1.12)

  return bow
}

function glasses(spec: SpeciesSpec): Group {
  const group = new Group()
  const { eye } = spec.face
  const rim = plastic('#5a3b6b', 0.3)
  const z = frontSurface(spec.head.blobs, eye.x, eye.y).z + 0.12
  for (const side of [1, -1]) {
    const ring = mesh(new TorusGeometry(eye.r * 1.75, 0.026, 14, 44), rim)
    ring.position.set(side * eye.x, eye.y, z)
    ring.rotation.y = side * 0.22
    group.add(ring)
    const arm = new CatmullRomCurve3([
      new Vector3(side * (eye.x + eye.r * 1.72), eye.y + 0.04, z - 0.05),
      new Vector3(side * 0.88, eye.y + 0.08, z - 0.35),
      new Vector3(side * 1.0, eye.y + 0.1, 0),
    ])
    group.add(mesh(new TubeGeometry(arm, 16, 0.022, 8), rim))
  }
  const bridge = new CatmullRomCurve3([
    new Vector3(-(eye.x - eye.r * 1.7), eye.y + 0.05, z + 0.05),
    new Vector3(0, eye.y + 0.1, z + 0.09),
    new Vector3(eye.x - eye.r * 1.7, eye.y + 0.05, z + 0.05),
  ])
  group.add(mesh(new TubeGeometry(bridge, 12, 0.024, 8), rim))

  return group
}

function scarf(): Group {
  const group = new Group()
  const ring = createFur(sculpt({
    color: '#ff6b5e',
    cell: 0.035,
    blobs: Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2
      const b = ((i + 1) / 12) * Math.PI * 2

      return {
        at: [Math.cos(a) * 0.46, 0, Math.sin(a) * 0.42] as const,
        to: [Math.cos(b) * 0.46, 0, Math.sin(b) * 0.42] as const,
        r: 0.13,
        melt: 0.05,
      }
    }),
  }), { length: 0.035, density: 46 })
  ring.position.y = 0.87
  const tail = createFur(sculpt({
    color: '#ff6b5e',
    cell: 0.03,
    blobs: [{ at: [0, 0, 0], r: 0.09, to: [0.05, -0.36, 0.08], r2: 0.12 }],
    paints: [{ at: [0.05, -0.31, 0.08], r: [0.3, 0.045, 0.3], color: '#fff1d6', soft: 0.02 }],
  }), { length: 0.035, density: 46 })
  tail.position.set(0.22, 0.83, 0.45)
  group.add(ring, tail)

  return group
}

// Season clothes, earned at events (constants/seasons.ts). ------------------------------

// Hats sit between the ears, tipped a little so they look put on by hand.
function sitting(hat: Group, spec: SpeciesSpec, lift = 0, tilt = -0.12): Group {
  hat.position.set(0.04, spec.crown + lift, 0.04)
  hat.rotation.set(-0.06, 0, tilt)

  return hat
}

const ring = (count: number, x: number, y: number, z: number, r: number): Blob[] => Array.from({ length: count }, (_, i) => {
  const a = (i / count) * Math.PI * 2
  const b = ((i + 1) / count) * Math.PI * 2

  return { at: [Math.cos(a) * x, y, Math.sin(a) * z], to: [Math.cos(b) * x, y, Math.sin(b) * z], r, melt: 0.04 }
})

function santaHat(spec: SpeciesSpec): Group {
  const hat = new Group()
  hat.add(clay([
    { at: [0, 0.08, 0], r: 0.3, to: [0.06, 0.34, 0], r2: 0.2 },
    { at: [0.06, 0.34, 0], r: 0.2, to: [0.3, 0.5, 0.04], r2: 0.11, melt: 0.1 },
    { at: [0.3, 0.5, 0.04], r: 0.11, to: [0.5, 0.36, 0.1], r2: 0.06, melt: 0.08 },
  ], '#f2495c', 0.03))
  const snow = { length: 0.05, density: 46 }
  hat.add(createFur(sculpt({ color: '#ffffff', cell: 0.035, blobs: ring(12, 0.33, 0.02, 0.31, 0.085) }), snow))
  const pom = createFur(sculpt({ color: '#ffffff', cell: 0.03, blobs: [{ at: [0, 0, 0], r: 0.1 }] }), snow)
  pom.position.set(0.53, 0.29, 0.12)
  hat.add(pom)

  return sitting(hat, spec, -0.02)
}

// The horsehair hat worn with hanbok: a wide brim, a tall crown and a string of beads.
function gat(spec: SpeciesSpec): Group {
  const hat = new Group()
  const horsehair = plastic('#3a3350', 0.55)
  const brim = mesh(new CylinderGeometry(0.6, 0.63, 0.035, 48), horsehair)
  brim.position.y = 0.03
  const crown = mesh(new CylinderGeometry(0.235, 0.29, 0.4, 40), horsehair)
  crown.position.y = 0.23
  const band = mesh(new CylinderGeometry(0.292, 0.298, 0.07, 40), plastic('#7a5cc2', 0.5))
  band.position.y = 0.08
  hat.add(brim, crown, band)
  const colors = ['#ffcf4d', '#ff7a8c', '#7fd0c0']
  for (const side of [1, -1]) {
    for (let i = 0; i < 5; i += 1) {
      const bead = mesh(new SphereGeometry(0.036, 14, 10), plastic(colors[i % 3]!, 0.3))
      bead.position.set(side * (0.58 + i * 0.012), -0.03 - i * 0.066, 0.2)
      hat.add(bead)
    }
  }

  return sitting(hat, spec, 0.02, -0.07)
}

function flowerCrown(spec: SpeciesSpec): Group {
  const crown = new Group()
  crown.add(clay(ring(16, 0.67, 0, 0.63, 0.035), '#8fcf78', 0.028))
  const petals = Array.from({ length: 5 }, (_, i): Blob => ({ at: [Math.cos(i * 1.257) * 0.075, Math.sin(i * 1.257) * 0.075, 0], r: [0.062, 0.062, 0.04], melt: 0.02 }))
  const flowers = ['#ff9fc0', '#ffffff', '#ffd0de'].map((color) => clay(petals, color, 0.018, [{ at: [0, 0, 0.03], r: [0.035, 0.035, 0.06], color: '#ffce3d', soft: 0.012 }]))
  for (let i = 0; i < 11; i += 1) {
    const flower = flowers[i % 3]!.clone()
    const angle = (i / 11) * Math.PI * 2 + 0.28
    flower.position.set(Math.cos(angle) * 0.71, 0.02, Math.sin(angle) * 0.67)
    flower.rotation.set(-0.35, Math.PI / 2 - angle, i, 'YXZ')
    flower.scale.setScalar(i % 2 ? 1 : 1.3)
    crown.add(flower)
  }
  // Worn around the head rather than on top of it.
  crown.position.set(0, spec.crown - 0.19, 0.06)
  crown.rotation.set(0.14, 0, -0.06)

  return crown
}

function strawHat(spec: SpeciesSpec): Group {
  const hat = new Group()
  hat.add(clay([
    { at: [0, 0.02, 0], r: [0.62, 0.045, 0.58] },
    { at: [0, 0.12, 0], r: [0.33, 0.24, 0.32], melt: 0.06 },
  ], '#ffdf94', 0.032, [0.33, 0.45, 0.57].map((r) => ({ at: [0, -0.02, 0] as const, r: [r, 0.02, r] as const, color: '#f3c86e', soft: 0.02 }))))
  hat.add(clay(ring(14, 0.32, 0.1, 0.31, 0.034), '#5fb8f0', 0.026))
  const petals = Array.from({ length: 10 }, (_, i): Blob => ({ at: [Math.cos(i * 0.628) * 0.09, Math.sin(i * 0.628) * 0.09, 0], r: [0.042, 0.042, 0.03], melt: 0.015 }))
  const sunflower = clay(petals, '#ffc42e', 0.018, [{ at: [0, 0, 0], r: [0.068, 0.068, 0.1], color: '#8a5a3c', soft: 0.012 }])
  sunflower.add(mesh(new SphereGeometry(0.06, 16, 12), plastic('#8a5a3c', 0.8)))
  sunflower.position.set(0.2, 0.13, 0.31)
  sunflower.rotation.set(-0.2, 0.5, 0)
  hat.add(sunflower)

  return sitting(hat, spec)
}

function pumpkinHat(spec: SpeciesSpec): Group {
  const hat = new Group()
  hat.add(clay(Array.from({ length: 9 }, (_, i): Blob => ({
    at: [Math.cos(i * 0.698) * 0.2, 0.17, Math.sin(i * 0.698) * 0.2], r: [0.19, 0.22, 0.19], melt: 0.015,
  })), '#ff9a3d', 0.028, [{ at: [0, 0.42, 0], r: [0.26, 0.09, 0.26], color: '#ffb45e', soft: 0.06 }]))
  hat.add(clay([
    { at: [0, 0.34, 0], r: 0.055, to: [0.05, 0.5, 0], r2: 0.04 },
    { at: [0.05, 0.5, 0], r: 0.04, to: [0.13, 0.54, 0.02], r2: 0.035, melt: 0.03 },
  ], '#7fae55', 0.022))
  hat.add(clay([{ at: [-0.14, 0.4, 0.09], r: [0.13, 0.03, 0.08], melt: 0.02 }], '#97c965', 0.02))

  return sitting(hat, spec, -0.02)
}

// Rainbow-striped sleeves made into a little cape, tied with a red ribbon.
function saekdong(): Group {
  const cape = new Group()
  const colors = ['#ff6f7f', '#ffd257', '#6fcf97', '#6bb7f5', '#fff6ec', '#b18cf0']
  const count = 18
  for (let i = 0; i < count; i += 1) {
    const a = ((i + 0.5) / count) * Math.PI * 2 + Math.PI / 2
    const [x, z] = [Math.cos(a), Math.sin(a)]
    cape.add(clay([{ at: [x * 0.44, 0.9, z * 0.41], r: 0.085, to: [x * 0.67, 0.56, z * 0.62], r2: 0.125 }], colors[i % colors.length]!, 0.032))
  }
  cape.add(clay(ring(14, 0.45, 0.95, 0.42, 0.055), '#fffaf2', 0.032))
  cape.add(clay([
    { at: [0, 0.7, 0.72], r: 0.06 },
    { at: [0.03, 0.7, 0.72], r: 0.035, to: [0.21, 0.73, 0.74], r2: 0.078, melt: 0.03 },
    { at: [-0.03, 0.68, 0.73], r: 0.035, to: [-0.09, 0.36, 0.8], r2: 0.055, melt: 0.03 },
    { at: [0.03, 0.68, 0.73], r: 0.035, to: [0.09, 0.28, 0.8], r2: 0.055, melt: 0.03 },
  ], '#f0405a', 0.024))

  return cape
}
