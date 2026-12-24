// Things to wear, sized to each friend's crown and neck.
import {
  CatmullRomCurve3,
  ConeGeometry,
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
import { frontSurface, sculpt } from './sculpt'
import type { SpeciesSpec } from './species'

const plastic = (color: string, roughness = 0.45) => new MeshStandardMaterial({ color, roughness })

function mesh(geometry: ConstructorParameters<typeof Mesh>[0], material: MeshStandardMaterial): Mesh {
  const made = new Mesh(geometry, material)
  made.castShadow = true

  return made
}

export function createOutfit(outfit: PetOutfitId, spec: SpeciesSpec, species: PetSpecies): { head?: Group, body?: Group } {
  if (outfit === 'party-hat') return { head: partyHat(spec) }
  if (outfit === 'ribbon') return { head: ribbon(spec, species) }
  if (outfit === 'glasses') return { head: glasses(spec) }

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
