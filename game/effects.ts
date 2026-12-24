// Props and little particles that make each kind of care read at a glance.
import {
  CanvasTexture,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
} from 'three'
import type { PetSpecies } from '~/types/pet'
import { type Blob, type Paint, sculpt } from './sculpt'

export type ParticleKind = 'heart' | 'star' | 'bubble' | 'zzz' | 'note' | 'crumb' | 'drop'

type Particle = { sprite: Sprite, vx: number, vy: number, vz: number, life: number, span: number, size: number, sway: number }

const POOL = 70

function drawParticle(kind: ParticleKind): Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')!
  c.translate(64, 64)
  c.lineJoin = 'round'
  if (kind === 'heart') {
    c.fillStyle = '#ff6f91'
    c.beginPath()
    c.moveTo(0, 44)
    c.bezierCurveTo(-78, -6, -42, -62, 0, -26)
    c.bezierCurveTo(42, -62, 78, -6, 0, 44)
    c.fill()
    c.fillStyle = 'rgba(255,255,255,.75)'
    c.beginPath()
    c.ellipse(-22, -20, 9, 13, 0.6, 0, 7)
    c.fill()
  } else if (kind === 'star') {
    c.fillStyle = '#ffd23f'
    c.strokeStyle = '#ffd23f'
    c.lineWidth = 14
    c.beginPath()
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 ? 20 : 46
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    c.closePath()
    c.fill()
    c.stroke()
  } else if (kind === 'bubble') {
    const g = c.createRadialGradient(-10, -12, 8, 0, 0, 54)
    g.addColorStop(0, 'rgba(255,255,255,.25)')
    g.addColorStop(0.75, 'rgba(190,232,255,.42)')
    g.addColorStop(1, 'rgba(255,255,255,.95)')
    c.fillStyle = g
    c.beginPath()
    c.arc(0, 0, 54, 0, 7)
    c.fill()
    c.fillStyle = '#fff'
    c.beginPath()
    c.ellipse(-20, -22, 9, 14, 0.7, 0, 7)
    c.fill()
  } else if (kind === 'drop') {
    c.fillStyle = '#7fd0ff'
    c.beginPath()
    c.moveTo(0, -46)
    c.bezierCurveTo(34, 4, 28, 42, 0, 42)
    c.bezierCurveTo(-28, 42, -34, 4, 0, -46)
    c.fill()
  } else if (kind === 'crumb') {
    c.fillStyle = '#f2b05e'
    c.beginPath()
    c.arc(0, 0, 34, 0, 7)
    c.fill()
  } else {
    // Zs and notes are drawn as strokes, so no font has to load.
    c.strokeStyle = kind === 'zzz' ? '#7f8bff' : '#ff8f4d'
    c.fillStyle = c.strokeStyle
    c.lineWidth = 18
    c.lineCap = 'round'
    c.beginPath()
    if (kind === 'zzz') {
      c.moveTo(-30, -32)
      c.lineTo(30, -32)
      c.lineTo(-30, 32)
      c.lineTo(30, 32)
      c.stroke()
    } else {
      c.lineWidth = 13
      c.moveTo(-14, 30)
      c.lineTo(-14, -38)
      c.lineTo(34, -46)
      c.lineTo(34, 20)
      c.stroke()
      c.beginPath()
      c.ellipse(-28, 32, 19, 14, -0.3, 0, 7)
      c.ellipse(20, 22, 19, 14, -0.3, 0, 7)
      c.fill()
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace

  return texture
}

export class Particles {
  readonly root = new Group()
  private readonly materials = new Map<ParticleKind, SpriteMaterial>()
  private readonly live: Particle[] = []
  private readonly idle: Sprite[] = []

  emit(kind: ParticleKind, count: number, at: { x: number, y: number, z: number }, spread = 0.5): void {
    for (let i = 0; i < count; i += 1) {
      if (this.live.length >= POOL) return
      const sprite = this.idle.pop() ?? new Sprite()
      sprite.material = this.material(kind).clone()
      sprite.position.set(at.x + (Math.random() - 0.5) * spread * 2, at.y + (Math.random() - 0.5) * spread, at.z + Math.random() * 0.3)
      const falling = kind === 'drop' || kind === 'crumb'
      this.root.add(sprite)
      this.live.push({
        sprite,
        vx: (Math.random() - 0.5) * (kind === 'star' ? 2.4 : 0.7),
        vy: falling ? (kind === 'drop' ? -2.6 : 0.7) : 0.55 + Math.random() * (kind === 'star' ? 1.6 : 0.6),
        vz: Math.random() * 0.3,
        life: 0,
        span: kind === 'drop' ? 0.5 : kind === 'crumb' ? 0.55 : 1.2 + Math.random() * 0.7,
        size: { heart: 0.3, star: 0.24, bubble: 0.26, zzz: 0.26, note: 0.28, crumb: 0.07, drop: 0.1 }[kind] * (0.7 + Math.random() * 0.6),
        sway: Math.random() * 6,
      })
    }
  }

  update(dt: number): void {
    for (let i = this.live.length - 1; i >= 0; i -= 1) {
      const p = this.live[i]!
      p.life += dt
      const t = p.life / p.span
      if (t >= 1) {
        p.sprite.removeFromParent()
        p.sprite.material.dispose()
        this.idle.push(p.sprite)
        this.live.splice(i, 1)
        continue
      }
      p.sprite.position.x += (p.vx + Math.sin(p.life * 4 + p.sway) * 0.25) * dt
      p.sprite.position.y += p.vy * dt
      p.sprite.position.z += p.vz * dt
      p.vx *= 1 - dt * 1.5
      p.sprite.scale.setScalar(p.size * MathUtils.smoothstep(t, 0, 0.18) * (1 + t * 0.25))
      p.sprite.material.opacity = 1 - MathUtils.smoothstep(t, 0.65, 1)
    }
  }

  private material(kind: ParticleKind): SpriteMaterial {
    let material = this.materials.get(kind)
    if (!material) {
      material = new SpriteMaterial({ map: drawParticle(kind), transparent: true, depthWrite: false })
      this.materials.set(kind, material)
    }

    return material
  }
}

function clay(color: string, blobs: Blob[], paints: Paint[] = [], cell = 0.024): Mesh {
  const mesh = new Mesh(sculpt({ color, blobs, paints, cell }), new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }))
  mesh.castShadow = true

  return mesh
}

// Everyone's favourite snack.
export function createSnack(species: PetSpecies): Group {
  const group = new Group()
  if (species === 'cat' || species === 'penguin') {
    group.add(clay('#7cc7e8', [
      { at: [0, 0, 0], r: [0.23, 0.13, 0.08] },
      { at: [0.24, 0, 0], r: 0.04, to: [0.36, 0.1, 0], r2: 0.05, melt: 0.08 },
      { at: [0.24, 0, 0], r: 0.04, to: [0.36, -0.1, 0], r2: 0.05, melt: 0.08 },
    ], [
      { at: [0, -0.12, 0], r: [0.24, 0.12, 0.2], color: '#f3fbff', soft: 0.04 },
      { at: [-0.12, 0.03, 0.07], r: [0.026, 0.026, 0.06], color: '#33415e', soft: 0.012 },
    ]))
  } else if (species === 'dog') {
    group.add(clay('#fff1d8', [
      { at: [-0.17, 0, 0], r: 0.06, to: [0.17, 0, 0], r2: 0.06 },
      ...[[-0.2, 0.06], [-0.2, -0.06], [0.2, 0.06], [0.2, -0.06]].map(([x, y]) => ({ at: [x!, y!, 0] as const, r: 0.08, melt: 0.05 })),
    ]))
  } else if (species === 'rabbit') {
    group.add(
      clay('#ff9446', [{ at: [0.16, 0, 0], r: 0.1, to: [-0.24, 0, 0], r2: 0.03 }]),
      clay('#6cc46a', [
        { at: [0.24, 0, 0], r: 0.04, to: [0.4, 0.09, 0], r2: 0.045 },
        { at: [0.24, 0, 0], r: 0.04, to: [0.42, -0.01, 0.02], r2: 0.045, melt: 0.03 },
        { at: [0.24, 0, 0], r: 0.04, to: [0.38, -0.09, 0], r2: 0.04, melt: 0.03 },
      ]),
    )
  } else if (species === 'hedgehog') {
    group.add(
      clay('#ff5f5f', [{ at: [-0.05, 0, 0], r: 0.15 }, { at: [0.05, 0, 0], r: 0.15, melt: 0.05 }, { at: [0, 0.18, 0], r: 0.06, carve: true, melt: 0.08 }]),
      clay('#7a5140', [{ at: [0, 0.12, 0], r: 0.016, to: [0.03, 0.22, 0], r2: 0.018 }], [], 0.014),
      clay('#6cc46a', [{ at: [0.09, 0.2, 0], r: [0.075, 0.035, 0.03], tilt: 0.4 }], [], 0.016),
    )
  } else {
    group.add(clay('#5a4a50', [
      { at: [0, -0.04, 0], r: 0.13, to: [0, 0.16, 0], r2: 0.035 },
    ], [-0.09, 0, 0.09].map((x) => ({ at: [x, 0, 0.1] as const, r: [0.018, 0.3, 0.2] as const, color: '#fff6e6', soft: 0.014 })), 0.018))
  }

  return group
}

export function createBall(): Group {
  const group = new Group()
  const colors = ['#ff6f91', '#ffffff', '#ffd23f', '#ffffff', '#5cc6ff', '#ffffff']
  colors.forEach((color, i) => {
    const slice = new Mesh(new SphereGeometry(0.27, 10, 24, (i / 6) * Math.PI * 2, Math.PI / 3), new MeshStandardMaterial({ color, roughness: 0.35 }))
    slice.castShadow = true
    group.add(slice)
  })

  return group
}

// The golden star every round hopes for.
export function createStar(): Group {
  const group = new Group()
  const star = clay('#ffc928', Array.from({ length: 5 }, (_, i): Blob => {
    const angle = Math.PI / 2 + (i / 5) * Math.PI * 2

    return { at: [0, 0, 0], r: 0.17, to: [Math.cos(angle) * 0.27, Math.sin(angle) * 0.27, 0], r2: 0.065, melt: 0.06 }
  }), [
    { at: [0.065, 0.01, 0.18], r: [0.024, 0.034, 0.08], color: '#5b3a29', soft: 0.01, mirror: true },
    { at: [0.12, -0.05, 0.16], r: [0.032, 0.02, 0.08], color: '#ff8f7a', soft: 0.02, mirror: true },
  ])
  ;(star.material as MeshStandardMaterial).emissive.set('#ffb300')
  ;(star.material as MeshStandardMaterial).emissiveIntensity = 0.25
  group.add(star)

  return group
}

export function createStormCloud(): Group {
  const group = createCloud('#7b7fa6', '#000000')
  const brow = new MeshBasicMaterial({ color: '#2f3157' })
  for (const side of [1, -1]) {
    const line = new Mesh(new SphereGeometry(0.06, 10, 8), brow)
    line.scale.set(1, 0.24, 0.3)
    line.position.set(side * 0.14, 0.075, 0.28)
    line.rotation.z = side * 0.45
    group.add(line)
  }
  group.scale.setScalar(0.85)

  return group
}

export function createRainCloud(): Group {
  return createCloud('#ffffff', '#bfe4ff')
}

function createCloud(color: string, glow: string): Group {
  const group = new Group()
  const cloud = clay(color, [
    { at: [0, 0, 0], r: [0.45, 0.25, 0.28] },
    { at: [0.38, -0.05, 0], r: [0.28, 0.17, 0.22], melt: 0.1 },
    { at: [-0.38, -0.05, 0], r: [0.28, 0.17, 0.22], melt: 0.1 },
    { at: [0.1, 0.17, 0], r: [0.25, 0.2, 0.22], melt: 0.1 },
  ], [], 0.05)
  ;(cloud.material as MeshStandardMaterial).emissive.set(glow)
  ;(cloud.material as MeshStandardMaterial).emissiveIntensity = 0.3
  group.add(cloud)
  const ink = new MeshBasicMaterial({ color: color === '#ffffff' ? '#5a6c9c' : '#2f3157' })
  for (const side of [1, -1]) {
    const eye = new Mesh(new SphereGeometry(0.028, 10, 8), ink)
    eye.position.set(side * 0.13, -0.01, 0.28)
    group.add(eye)
  }

  return group
}

export function createPillow(): Mesh {
  return clay('#b9a5ff', [
    { at: [0, 0.09, 0], r: [0.82, 0.13, 0.62] },
    ...[[0.62, 0.42], [-0.62, 0.42], [0.62, -0.42], [-0.62, -0.42]].map(([x, z]) => ({ at: [x!, 0.09, z!] as const, r: [0.22, 0.1, 0.2] as const, melt: 0.15 })),
  ], [
    { at: [0.3, 0.2, 0.35], r: [0.1, 0.2, 0.1], color: '#fff3c4', soft: 0.03, mirror: true },
    { at: [0, 0.2, 0.5], r: [0.09, 0.2, 0.09], color: '#fff3c4', soft: 0.03 },
  ], 0.05)
}
