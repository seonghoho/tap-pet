// The jump rope on the island: two little clouds turn a string of beads.
import { Color, Group, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry } from 'three'
import { createRainCloud, createStar } from './effects'
import type { RopeRound } from './jumpRope'

const BEADS = 58
const REACH = 1.72
const HAND_HEIGHT = 1.72
const RADIUS = 1.64
const COLORS = ['#ff6f91', '#ffffff', '#ffd23f', '#ffffff']

export class RopeShow {
  readonly root = new Group()
  private readonly beads: InstancedMesh
  private readonly clouds = [createRainCloud(), createRainCloud()]
  private readonly star = createStar()
  private readonly dot = new Object3D()

  constructor() {
    this.beads = new InstancedMesh(new SphereGeometry(0.062, 12, 8), new MeshStandardMaterial({ roughness: 0.4 }), BEADS)
    this.beads.castShadow = true
    // Its shape changes every frame, so the bounds of the first one mean nothing.
    this.beads.frustumCulled = false
    for (let i = 0; i < BEADS; i += 1) this.beads.setColorAt(i, new Color(COLORS[Math.floor(i / 2) % COLORS.length]))
    this.clouds.forEach((cloud) => cloud.scale.setScalar(0.8))
    this.star.scale.setScalar(1.1)
    this.root.add(this.beads, this.star, ...this.clouds)
  }

  update(round: RopeRound, time: number): void {
    const { angle } = round
    // Behind the friend, over the head, and down in front where it can be seen coming.
    const down = Math.cos(angle)
    const front = -Math.sin(angle)
    for (let i = 0; i < BEADS; i += 1) {
      const along = (i / (BEADS - 1)) * Math.PI
      const out = Math.sin(along) * RADIUS
      this.dot.position.set(-Math.cos(along) * REACH, HAND_HEIGHT - down * out, front * out)
      this.dot.updateMatrix()
      this.beads.setMatrixAt(i, this.dot.matrix)
    }
    this.beads.instanceMatrix.needsUpdate = true
    this.clouds.forEach((cloud, i) => {
      const side = i ? 1 : -1
      cloud.position.set(side * (REACH + 0.22), HAND_HEIGHT + 0.05 - down * 0.1, front * 0.1)
      cloud.rotation.z = side * (round.isTangled ? 0.25 : down * 0.08)
    })
    this.star.visible = round.hasStar
    this.star.position.set(0, 3.75 + Math.sin(time * 4) * 0.05, 0.2)
    this.star.rotation.y = Math.sin(time * 3) * 0.6
  }
}
