// The choir on the island: four singing mushrooms in a row, with the friends on top.
import { Group, MathUtils, Mesh, MeshStandardMaterial } from 'three'
import { clay } from './clay'
import { SINGERS } from './copySong'
import type { Paint } from './sculpt'
import { groundHeight } from './world'

export const SINGER_COLORS = ['#ff6f91', '#ffc531', '#4fc27a', '#5aa9ff'] as const
const SPACING = 1.14
const TOP = 0.86

export function createSinger(color: string): { root: Group, cap: Mesh } {
  const spots = [[0, 0.8, 0.42, 0.13], [0.34, 0.72, 0.28, 0.1], [-0.34, 0.74, 0.28, 0.11], [0.2, 0.93, 0.05, 0.1], [-0.2, 0.93, -0.05, 0.1]].map(([x, y, z, r]): Paint => ({
    at: [x!, y!, z!], r: [r!, r!, r! * 1.5], color: '#fff6ec', soft: 0.02,
  }))
  const cap = clay([
    { at: [0, 0.6, 0], r: [0.53, 0.32, 0.5] },
    { at: [0, 0.3, 0], r: [0.7, 0.2, 0.7], carve: true, melt: 0.06 },
  ], color, 0.03, spots)
  const stem = clay([{ at: [0, 0.27, 0], r: [0.33, 0.33, 0.31] }], '#fff0dc', 0.015, [
    { at: [0.115, 0.3, 0.3], r: [0.04, 0.054, 0.12], color: '#4a2b3f', soft: 0.008, mirror: true },
    { at: [0.2, 0.21, 0.3], r: [0.05, 0.03, 0.14], color: '#ff9aa8', soft: 0.03, mirror: true },
    { at: [0, 0.2, 0.32], r: [0.04, 0.034, 0.1], color: '#c4475f', soft: 0.01 },
  ])
  const material = cap.material as MeshStandardMaterial
  material.emissive.set(color)
  material.emissiveIntensity = 0
  const root = new Group()
  root.add(cap, stem)

  return { root, cap }
}

export class SongShow {
  readonly root = new Group()
  private readonly singers = SINGER_COLORS.map((color) => createSinger(color))
  // Seconds since each one last sang.
  private readonly since: number[] = Array(SINGERS).fill(9)

  constructor(z: number) {
    this.singers.forEach(({ root }, i) => {
      const x = (i - (SINGERS - 1) / 2) * SPACING
      // A gentle bow, the middle two a step closer.
      const at = z - Math.abs(x) * 0.12
      root.position.set(x, groundHeight(x, at), at)
      this.root.add(root)
    })
  }

  sing(singer: number): void {
    this.since[singer] = 0
  }

  hush(): void {
    this.since.fill(9)
  }

  update(dt: number, time: number): void {
    this.singers.forEach(({ root, cap }, i) => {
      const since = this.since[i]! += dt
      const loud = Math.max(0, 1 - since / 0.38)
      ;(cap.material as MeshStandardMaterial).emissiveIntensity = loud * 0.75
      const tall = 1 - Math.sin(Math.min(1, since / 0.3) * Math.PI) * 0.16 + Math.sin(time * 2.2 + i) * 0.012
      root.scale.set(1 + (1 - tall) * 0.6 + loud * 0.08, tall, 1 + (1 - tall) * 0.6 + loud * 0.08)
    })
  }

  // Where a friend on top of a singer has its feet, hop included.
  seat(singer: number): { x: number, y: number, z: number } {
    const { x, y, z } = this.singers[singer]!.root.position
    const hop = Math.sin(MathUtils.clamp(this.since[singer]! / 0.36, 0, 1) * Math.PI) * 0.34

    return { x, y: y + TOP * this.singers[singer]!.root.scale.y + hop, z }
  }
}
