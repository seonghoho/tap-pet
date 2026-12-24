// The floating island: plush grass, a mushroom cottage, and the keepsakes that arrive
// as the pet grows. Also the round podium used when choosing a friend.
import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Points,
  PointsMaterial,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import type { PetLevelUnlockId } from '~/types/pet'
import { createFur } from './fur'
import { FUR_SHELLS, type Quality } from './pet'
import { type Blob, sculpt } from './sculpt'

const ISLAND_RADIUS = 4.3
const ISLAND_DOME = 0.55

// Height of the lawn at (x, z).
export function groundHeight(x: number, z: number): number {
  const inside = 1 - (x * x + z * z) / (ISLAND_RADIUS * ISLAND_RADIUS)

  return -ISLAND_DOME + ISLAND_DOME * Math.sqrt(Math.max(0, inside))
}

function solid(color: string, roughness = 0.75): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness })
}

function place(mesh: Mesh, x: number, y: number, z: number): Mesh {
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true

  return mesh
}

function clay(blobs: Blob[], color: string, cell = 0.05, paints: Parameters<typeof sculpt>[0]['paints'] = []): Mesh {
  const mesh = new Mesh(sculpt({ blobs, color, cell, paints }), new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }))
  mesh.castShadow = true
  mesh.receiveShadow = true

  return mesh
}

export class World {
  readonly root = new Group()
  private readonly keepsakes = new Map<PetLevelUnlockId, Group>()
  private readonly glows: { light: PointLight, power: number }[] = []
  private readonly windows = new MeshBasicMaterial({ color: '#bfe8ff' })
  private readonly bulbs = new MeshBasicMaterial({ color: '#fff3c4' })
  private readonly clouds: Mesh[] = []
  private readonly stars: Points
  private readonly petals: Group[] = []

  constructor(quality: Quality) {
    this.buildIsland(quality)
    this.buildCottage()
    this.buildTrees(quality)
    this.buildClouds()
    this.stars = this.buildStars()
    this.keep('room-frame', this.signpost())
    this.keep('room-lamp', this.mushroomLamp())
    this.keep('room-plant', this.flowerBed())
    this.keep('room-lights', this.stringLights())
    this.setNight(false)
  }

  setUnlocks(ids: ReadonlySet<PetLevelUnlockId>): void {
    for (const [id, group] of this.keepsakes) group.visible = ids.has(id)
  }

  setNight(night: boolean): void {
    this.windows.color.set(night ? '#ffd978' : '#c9efff')
    this.bulbs.color.set(night ? '#ffe28a' : '#fff6d6')
    for (const { light, power } of this.glows) light.intensity = night ? power : 0
    this.stars.visible = night
    for (const cloud of this.clouds) {
      const material = cloud.material as MeshStandardMaterial
      material.color.set(night ? '#7d86c9' : '#ffffff')
      material.emissiveIntensity = night ? 0.05 : 0.35
    }
  }

  setSignName(name: string): void {
    const sign = this.keepsakes.get('room-frame')?.getObjectByName('board') as Mesh | undefined
    if (!sign) return
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 172
    const context = canvas.getContext('2d')!
    context.fillStyle = '#ffe2b0'
    context.fillRect(0, 0, 512, 172)
    context.fillStyle = '#6b4256'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.font = '92px "Bagel Fat One", "Apple SD Gothic Neo", sans-serif'
    context.fillText(name, 256, 92, 400)
    const material = sign.material as MeshBasicMaterial
    material.map?.dispose()
    material.map = new CanvasTexture(canvas)
    material.map.colorSpace = SRGBColorSpace
    material.needsUpdate = true
  }

  update(dt: number, time: number): void {
    this.root.position.y = Math.sin(time * 0.6) * 0.03
    for (const [index, cloud] of this.clouds.entries()) {
      cloud.position.x += dt * (0.05 + index * 0.012)
      if (cloud.position.x > 15) cloud.position.x = -15
    }
    for (const [index, petal] of this.petals.entries()) petal.rotation.z = Math.sin(time * 1.4 + index) * 0.07
  }

  private keep(id: PetLevelUnlockId, group: Group): void {
    group.visible = false
    this.keepsakes.set(id, group)
    this.root.add(group)
  }

  private buildIsland(quality: Quality): void {
    const grass = sculpt({
      color: '#a4dc78',
      cell: 0.115,
      blobs: [{ at: [0, -ISLAND_DOME, 0], r: [ISLAND_RADIUS, ISLAND_DOME, ISLAND_RADIUS] }],
      paints: [
        { at: [1.4, 0, 1.4], r: [1.9, 1, 1.3], color: '#b6e688', soft: 0.9 },
        { at: [-2.2, 0, -0.6], r: [1.6, 1, 1.7], color: '#93d070', soft: 0.9 },
        // The path from the cottage door.
        ...[[-1.75, -1.0], [-1.3, -0.45], [-0.75, 0.0]].map(([x, z]) => ({
          at: [x!, 0, z!] as const, r: [0.3, 0.6, 0.23] as const, color: '#f5e0b5', soft: 0.12,
        })),
      ],
      trims: [
        // Shorter where the pet strolls, so its feet stay in view.
        { at: [0, 0, 0.35], r: [1.0, 1, 0.9], soft: 2.2 },
        ...[[-1.75, -1.0], [-1.3, -0.45], [-0.75, 0.0]].map(([x, z]) => ({
          at: [x!, 0, z!] as const, r: [0.32, 0.6, 0.25] as const, soft: 0.12,
        })),
      ],
    })
    this.root.add(createFur(grass, { length: 0.17, density: 15, droop: 0.15, shade: 0.34, sway: true, shells: Math.ceil(FUR_SHELLS[quality] * 0.75) }))

    const soil = clay([
      { at: [0, -0.95, 0], r: [4.05, 0.62, 4.05] },
      { at: [0.2, -1.6, 0.2], r: [2.9, 0.95, 2.9], melt: 0.7 },
      { at: [-0.3, -2.5, 0], r: [1.6, 1.1, 1.6], melt: 0.7 },
      { at: [1.9, -1.8, 1.0], r: [0.8, 0.85, 0.8], melt: 0.5 },
      { at: [-2.2, -1.7, 0.9], r: [0.75, 0.8, 0.75], melt: 0.5 },
    ], '#d69a72', 0.15, [
      { at: [0, -1.75, 0], r: [6, 0.2, 6], color: '#efbe92', soft: 0.12 },
      { at: [0, -3.2, 0], r: [6, 0.75, 6], color: '#b87a5c', soft: 0.3 },
    ])
    this.root.add(soil)
  }

  private buildCottage(): void {
    const cottage = new Group()
    cottage.add(clay([
      { at: [0, 0.75, 0], r: [0.95, 0.95, 0.88] },
      { at: [0, 0.3, 0], r: [1.02, 0.55, 0.95], melt: 0.3 },
    ], '#fff3dd', 0.07))
    const spots = [[0, 2.42, 0.75, 0.3], [0.85, 1.95, 0.85, 0.24], [-0.88, 2.0, 0.75, 0.27], [-0.35, 2.75, 0.15, 0.2], [0.5, 2.65, 0.1, 0.24], [0.1, 1.72, 1.35, 0.16], [1.3, 1.65, 0.2, 0.2], [-1.35, 1.65, 0.15, 0.2]]
    cottage.add(clay([
      { at: [0, 1.75, 0], r: [1.5, 0.82, 1.4] },
      { at: [0, 2.35, 0], r: [0.92, 0.62, 0.85], melt: 0.6 },
      { at: [0, 1.2, 0], r: [1.7, 0.4, 1.6], carve: true, melt: 0.2 },
    ], '#ff7d8a', 0.045, spots.map(([x, y, z, r]) => ({ at: [x!, y!, z!] as const, r: [r!, r!, r! * 1.6] as const, color: '#fff6ec', soft: 0.03 }))))

    const door = clay([{ at: [0, 0.32, 0], r: 0.29, to: [0, 0.62, 0], r2: 0.29 }], '#a8694c', 0.05)
    door.scale.z = 0.35
    door.position.set(0, 0, 0.92)
    cottage.add(door)
    cottage.add(place(new Mesh(new SphereGeometry(0.045, 14, 12), solid('#ffd45c', 0.3)), 0.15, 0.48, 1.04))
    for (const side of [1, -1]) {
      const pane = new Mesh(new SphereGeometry(0.17, 24, 18), this.windows)
      pane.scale.z = 0.35
      pane.position.set(side * 0.62, 0.82, 0.66)
      pane.rotation.y = side * 0.7
      const frame = place(new Mesh(new TorusGeometry(0.175, 0.038, 12, 32), solid('#c98a63')), side * 0.63, 0.82, 0.69)
      frame.rotation.y = side * 0.7
      cottage.add(pane, frame)
    }
    cottage.add(clay([{ at: [0.75, 2.45, -0.3], r: 0.16, to: [0.75, 2.85, -0.3], r2: 0.18 }], '#ffd9b8', 0.05))
    const glow = new PointLight('#ffc46b', 0, 5, 1.6)
    glow.position.set(0, 0.9, 1.6)
    cottage.add(glow)
    this.glows.push({ light: glow, power: 3.2 })

    cottage.position.set(-2.15, groundHeight(-2.15, -2.0) - 0.05, -2.0)
    cottage.rotation.y = 0.42
    this.root.add(cottage)
  }

  private buildTrees(quality: Quality): void {
    const shells = Math.ceil(FUR_SHELLS[quality] * 0.7)
    const leaves = sculpt({
      color: '#7fcf83',
      cell: 0.09,
      blobs: [
        { at: [0, 0, 0], r: 0.72 },
        { at: [0.48, -0.18, 0.1], r: 0.45, melt: 0.25 },
        { at: [-0.5, -0.14, 0.05], r: 0.48, melt: 0.25 },
        { at: [0.05, 0.5, 0], r: 0.48, melt: 0.25 },
      ],
      paints: [{ at: [-0.3, 0.7, 0.4], r: [0.7, 0.6, 0.6], color: '#a5e08f', soft: 0.5 }],
    })
    for (const [x, z, scale] of [[2.35, -2.05, 1.12], [3.15, -0.75, 0.74], [-0.2, -3.2, 0.8]] as const) {
      const tree = new Group()
      tree.add(clay([
        { at: [0, 0, 0], r: 0.2, to: [0.03, 0.9, 0], r2: 0.13 },
        { at: [0, 0, 0], r: [0.32, 0.12, 0.32], melt: 0.2 },
      ], '#b67c5a', 0.06))
      const crown = createFur(leaves, { length: 0.13, density: 17, shells, shade: 0.3 })
      crown.position.y = 1.5
      tree.add(crown)
      tree.position.set(x, groundHeight(x, z), z)
      tree.scale.setScalar(scale)
      this.root.add(tree)
    }
    for (const [x, z, scale, color] of [[3.2, 0.7, 0.8, '#fff'], [-3.45, 0.1, 1, '#ffd34f'], [2.6, 1.9, 0.85, '#ff9fbb'], [-2.7, 1.75, 0.9, '#fff'], [-1.9, 2.6, 0.7, '#ff9fbb']] as const) {
      this.root.add(this.flower(x, z, scale, color))
    }
    const stone = clay([{ at: [0, 0.08, 0], r: [0.3, 0.2, 0.24] }, { at: [0.25, 0.04, 0.1], r: [0.16, 0.12, 0.14], melt: 0.06 }], '#d9d6e4', 0.05)
    stone.position.set(2.9, groundHeight(2.9, 1.35), 1.35)
    this.root.add(stone)
  }

  private flower(x: number, z: number, scale: number, color: string): Group {
    const flower = new Group()
    const stem = place(new Mesh(new CylinderGeometry(0.018, 0.024, 0.34, 8), solid('#6dbb63')), 0, 0.17, 0)
    const head = new Group()
    const petal = new SphereGeometry(0.075, 14, 12)
    const material = solid(color, 0.7)
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2
      const leaf = place(new Mesh(petal, material), Math.cos(angle) * 0.095, Math.sin(angle) * 0.095, 0)
      leaf.scale.z = 0.5
      head.add(leaf)
    }
    head.add(place(new Mesh(new SphereGeometry(0.065, 16, 12), solid('#ffbf3f')), 0, 0, 0.03))
    head.position.y = 0.36
    head.rotation.x = -0.35
    flower.add(stem, head)
    flower.position.set(x, groundHeight(x, z), z)
    flower.scale.setScalar(scale)
    this.petals.push(flower)

    return flower
  }

  private buildClouds(): void {
    const puff = sculpt({
      color: '#ffffff',
      cell: 0.16,
      blobs: [
        { at: [0, 0, 0], r: [1.1, 0.62, 0.6] },
        { at: [0.95, -0.12, 0], r: [0.75, 0.45, 0.5], melt: 0.25 },
        { at: [-0.95, -0.14, 0], r: [0.7, 0.42, 0.5], melt: 0.25 },
        { at: [0.3, 0.42, 0], r: [0.6, 0.5, 0.5], melt: 0.25 },
      ],
    })
    for (const [x, y, z, scale] of [[-7, 4.2, -9, 1.2], [6.2, 5.3, -10, 1.45], [0.5, 7.2, -12, 1.1], [-8.5, -2.2, -7, 1.5], [8, -1.4, -7, 1.3], [-3.6, -3.6, 2.4, 0.75], [4.0, -3.3, 2.2, 0.85]] as const) {
      const cloud = new Mesh(puff, new MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#dcefff', emissiveIntensity: 0.35 }))
      cloud.position.set(x, y, z)
      cloud.scale.setScalar(scale)
      this.clouds.push(cloud)
      this.root.add(cloud)
    }
  }

  private buildStars(): Points {
    const points: number[] = []
    for (let i = 0; i < 170; i += 1) {
      points.push(((i * 73) % 100) / 100 * 44 - 22, ((i * 37) % 97) / 97 * 24 - 4, -16)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff'
    context.beginPath()
    context.arc(16, 16, 14, 0, Math.PI * 2)
    context.fill()
    const stars = new Points(geometry, new PointsMaterial({ color: '#fff4cf', size: 0.13, map: new CanvasTexture(canvas), transparent: true, opacity: 0.9, depthWrite: false }))
    this.root.add(stars)

    return stars
  }

  private signpost(): Group {
    const group = new Group()
    group.add(clay([{ at: [0, 0, 0], r: 0.07, to: [0, 0.75, 0], r2: 0.06 }], '#b67c5a', 0.04))
    const board = clay([{ at: [-0.36, 0.72, 0.05], r: 0.2, to: [0.36, 0.72, 0.05], r2: 0.2 }], '#c98a63', 0.045)
    board.scale.z = 0.45
    const paper = new Mesh(new CylinderGeometry(1, 1, 0.02, 40), new MeshBasicMaterial({ color: '#ffffff' }))
    paper.name = 'board'
    paper.geometry.rotateX(Math.PI / 2)
    // Project the name flat onto the face of the board.
    const position = paper.geometry.getAttribute('position')
    const uv = paper.geometry.getAttribute('uv')
    for (let i = 0; i < position.count; i += 1) uv.setXY(i, position.getX(i) * 0.5 + 0.5, position.getY(i) * 0.5 + 0.5)
    paper.scale.set(0.46, 0.155, 1)
    paper.position.set(0, 0.72, 0.125)
    group.add(board, paper)
    group.position.set(1.75, groundHeight(1.75, -0.75), -0.75)
    group.rotation.y = -0.25

    return group
  }

  private mushroomLamp(): Group {
    const group = new Group()
    group.add(clay([{ at: [0, 0, 0], r: 0.15, to: [0, 0.5, 0], r2: 0.1 }], '#fff3dd', 0.045))
    const cap = clay([
      { at: [0, 0.62, 0], r: [0.42, 0.32, 0.42] },
      { at: [0, 0.38, 0], r: [0.5, 0.2, 0.5], carve: true, melt: 0.06 },
    ], '#ffb84f', 0.028, [[0.1, 0.9, 0.2], [0.33, 0.68, 0.2], [-0.26, 0.74, 0.25], [0.02, 0.68, 0.42]].map(([x, y, z]) => ({
      at: [x!, y!, z!] as const, r: [0.08, 0.08, 0.09] as const, color: '#fffbe8', soft: 0.03,
    })))
    ;(cap.material as MeshStandardMaterial).emissive.set('#ff9d2e')
    ;(cap.material as MeshStandardMaterial).emissiveIntensity = 0.18
    group.add(cap)
    const light = new PointLight('#ffb85c', 0, 4.5, 1.6)
    light.position.set(0, 0.55, 0.45)
    group.add(light)
    this.glows.push({ light, power: 3.4 })
    group.position.set(-2.55, groundHeight(-2.55, 0.35), 0.35)

    return group
  }

  private flowerBed(): Group {
    const group = new Group()
    const colors = ['#ff9fbb', '#ffffff', '#ffd34f', '#b79cff', '#ff8a7a', '#ffffff', '#ff9fbb', '#b79cff']
    colors.forEach((color, i) => {
      const angle = 0.05 + i * 0.17
      const radius = 3.0 + (i % 2) * 0.42
      group.add(this.flower(Math.cos(angle) * radius, Math.sin(angle) * radius, 1 + (i % 3) * 0.16, color))
    })

    return group
  }

  private stringLights(): Group {
    const group = new Group()
    const curve = new CatmullRomCurve3([
      new Vector3(-1.7, 2.75, -1.2),
      new Vector3(-0.6, 2.3, -1.35),
      new Vector3(0.7, 2.25, -1.45),
      new Vector3(2.2, 2.7, -1.5),
    ])
    group.add(new Mesh(new TubeGeometry(curve, 40, 0.014, 6), solid('#8a6a86')))
    const bulb = new SphereGeometry(0.085, 16, 12)
    for (let i = 1; i < 12; i += 1) {
      const lamp = new Mesh(bulb, this.bulbs)
      lamp.position.copy(curve.getPoint(i / 12))
      lamp.position.y -= 0.1
      group.add(lamp)
    }
    const light = new PointLight('#ffd98a', 0, 6, 1.5)
    light.position.set(0.2, 2.0, -0.6)
    group.add(light)
    this.glows.push({ light, power: 3 })

    return group
  }
}

// A cushion-topped stand for meeting a new friend.
export function createPodium(quality: Quality): { root: Group, tint: (color: string) => void } {
  const root = new Group()
  const top = sculpt({ color: '#ffffff', cell: 0.09, blobs: [{ at: [0, -0.24, 0], r: [1.75, 0.26, 1.75] }] })
  const fur = createFur(top, { length: 0.1, density: 22, droop: 0.1, shells: Math.ceil(FUR_SHELLS[quality] * 0.6), shade: 0.2 })
  const base = place(new Mesh(new CylinderGeometry(1.62, 1.5, 0.42, 64), solid('#ffffff', 0.6)), 0, -0.52, 0)
  root.add(fur, base)
  const materials: MeshStandardMaterial[] = []
  root.traverse((node) => {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial) materials.push(node.material)
  })

  return {
    root,
    tint(color) {
      const target = new Color(color)
      for (const material of materials) material.color.copy(target)
    },
  }
}
