// Clay models for the interface icons. Only used by tools/render-sprites.mjs.
import { Box3, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { createBall, createSnack, createStar } from '~/game/effects'
import { DECOR } from '~/constants/island'
import { ROOF_COLORS, SEASONS, buildDecor } from '~/game/decor'
import { type Blob, type Paint, sculpt } from '~/game/sculpt'
import { createSinger } from '~/game/songShow'

function clay(color: string, blobs: Blob[], paints: Paint[] = [], cell = 0.022): Mesh {
  const mesh = new Mesh(sculpt({ color, blobs, paints, cell }), new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }))
  mesh.castShadow = true
  mesh.receiveShadow = true

  return mesh
}

function group(...children: (Mesh | Group)[]): Group {
  const made = new Group()
  made.add(...children)

  return made
}

const eyes = (y: number, z: number, gap = 0.12, size = 0.035): Paint[] => [
  { at: [gap, y, z], r: [size, size * 1.25, 0.12], color: '#4a2b3f', soft: 0.012, mirror: true },
  { at: [gap + 0.085, y - 0.06, z], r: [0.05, 0.03, 0.12], color: '#ff9aa8', soft: 0.03, mirror: true },
]

export const CLAY_ICONS: Record<string, () => Group> = {
  feed() {
    const kibble = Array.from({ length: 16 }, (_, i): Blob => {
      const ring = i < 9 ? 0.33 : i < 15 ? 0.17 : 0
      const angle = i * (i < 9 ? 0.698 : 1.047)

      return { at: [Math.cos(angle) * ring, 0.16 + (0.33 - ring) * 0.55, Math.sin(angle) * ring], r: 0.105, melt: 0.02 }
    })
    const snack = createSnack('dog')
    snack.position.set(0.06, 0.47, 0.06)
    snack.rotation.set(0, 0, 0.55)
    snack.scale.setScalar(1.35)

    return group(
      clay('#ff7f98', [
        { at: [0, -0.18, 0], r: [0.62, 0.32, 0.62] },
        { at: [0, 0.16, 0], r: [0.53, 0.2, 0.53], carve: true, melt: 0.05 },
        { at: [0, -0.56, 0], r: [0.9, 0.17, 0.9], carve: true, melt: 0.05 },
      ], [
        { at: [0, -0.18, 0.6], r: [0.1, 0.09, 0.2], color: '#ffffff', soft: 0.02 },
        { at: [0.09, -0.08, 0.6], r: [0.035, 0.045, 0.2], color: '#ffffff', soft: 0.02, mirror: true },
        { at: [0, -0.055, 0.6], r: [0.035, 0.045, 0.2], color: '#ffffff', soft: 0.02 },
      ]),
      clay('#c98650', kibble),
      snack,
    )
  },
  coin() {
    const coin = clay('#ffcb38', [
      { at: [0, 0, 0], r: [0.56, 0.56, 0.15] },
      { at: [0, 0, 0.17], r: [0.42, 0.42, 0.08], carve: true, melt: 0.04 },
      // A paw in the middle.
      { at: [0, -0.1, 0.09], r: [0.17, 0.14, 0.06], melt: 0.03 },
      ...[[-0.2, 0.06], [-0.075, 0.18], [0.075, 0.18], [0.2, 0.06]].map(([x, y]): Blob => ({ at: [x!, y!, 0.09], r: [0.062, 0.075, 0.055], melt: 0.02 })),
    ], [{ at: [0, 0.02, 0.2], r: [0.3, 0.3, 0.12], color: '#f09a1c', soft: 0.05 }])

    return group(coin)
  },
  // A bead jump rope, hung up by its handles.
  rope() {
    const beads = Array.from({ length: 15 }, (_, i) => {
      const angle = Math.PI * (i / 14)
      const bead = clay(['#ff6f91', '#fff6ec', '#ffd23f', '#fff6ec'][i % 4]!, [{ at: [Math.cos(angle) * 0.4, 0.12 - Math.sin(angle) * 0.62, 0], r: 0.082 }], [], 0.02)

      return bead
    })

    return group(...beads, ...[1, -1].map((side) => clay('#5cc6ff', [
      { at: [side * 0.41, 0.2, 0], r: 0.105, to: [side * 0.47, 0.55, 0], r2: 0.125 },
    ], [{ at: [side * 0.44, 0.36, 0], r: [0.2, 0.045, 0.2], color: '#ffffff', soft: 0.015 }])))
  },
  // One of the singers, mid-note.
  song() {
    const { root: singer } = createSinger('#ff6f91')
    singer.position.set(-0.12, -0.56, 0)
    singer.rotation.z = 0.1

    return group(singer, clay('#7d7bff', [
      { at: [0.36, 0.2, 0.2], r: [0.12, 0.09, 0.09] },
      { at: [0.46, 0.22, 0.2], r: 0.035, to: [0.46, 0.6, 0.2], r2: 0.035, melt: 0.02 },
      { at: [0.46, 0.6, 0.2], r: 0.045, to: [0.62, 0.46, 0.2], r2: 0.035, melt: 0.03 },
    ]))
  },
  star() {
    const star = createStar()
    star.scale.setScalar(1.75)
    star.rotation.z = 0.12
    star.position.y = -0.04

    return group(star)
  },
  play() {
    const ball = createBall()
    ball.scale.setScalar(2.15)
    ball.rotation.set(0.5, 0.5, 0.35)

    return group(ball)
  },
  sleep() {
    const moon = clay('#ffd64f', [
      { at: [0, 0, 0], r: [0.58, 0.58, 0.26] },
      { at: [0.33, 0.17, 0], r: [0.46, 0.46, 0.6], carve: true, melt: 0.06 },
    ], [
      { at: [-0.36, -0.06, 0.2], r: [0.055, 0.02, 0.2], color: '#7a4b2b', soft: 0.012 },
      { at: [-0.14, -0.3, 0.2], r: [0.055, 0.02, 0.2], color: '#7a4b2b', soft: 0.012 },
      { at: [-0.42, -0.2, 0.2], r: [0.07, 0.045, 0.2], color: '#ff9f6b', soft: 0.04 },
    ])
    const cap = clay('#8f8bff', [
      { at: [-0.32, 0.38, 0], r: 0.21, to: [-0.02, 0.62, 0], r2: 0.1 },
      { at: [-0.02, 0.62, 0], r: 0.1, to: [0.24, 0.5, 0.05], r2: 0.05, melt: 0.08 },
    ])
    const pom = clay('#ffffff', [
      { at: [0.28, 0.45, 0.06], r: 0.1 },
      { at: [-0.48, 0.3, 0.1], r: 0.075, to: [-0.2, 0.26, 0.17], r2: 0.075, melt: 0.02 },
    ])

    return group(moon, cap, pom)
  },
  wash() {
    const duck = clay('#ffd43f', [
      { at: [0, -0.24, 0], r: [0.5, 0.31, 0.42] },
      { at: [0, 0.2, 0.06], r: 0.32, melt: 0.1 },
      { at: [0.46, -0.12, -0.08], r: [0.16, 0.13, 0.16], melt: 0.14 },
      { at: [-0.44, -0.2, 0.04], r: [0.12, 0.19, 0.22], melt: 0.08 },
    ], eyes(0.24, 0.36, 0.13, 0.042))
    const beak = clay('#ff8a3c', [{ at: [0, 0.13, 0.38], r: [0.12, 0.05, 0.1] }])
    const foam = clay('#dff4ff', [[-0.5, -0.46, 0.25, 0.17], [-0.24, -0.5, 0.4, 0.19], [0.06, -0.5, 0.42, 0.2], [0.34, -0.48, 0.36, 0.18], [0.56, -0.44, 0.2, 0.15], [-0.02, 0.56, 0.05, 0.12], [0.12, 0.53, 0.05, 0.08]].map(([x, y, z, r]) => ({ at: [x!, y!, z!] as const, r: r!, melt: 0.03 })))

    return group(duck, beak, foam)
  },
  closet() {
    return group(
      ...[1, -1].map((side) => {
        const loop = clay('#ff6f9c', [
          { at: [0.08, 0, 0], r: 0.1, to: [0.42, 0.15, 0], r2: 0.24 },
          { at: [0.08, 0, 0], r: 0.1, to: [0.42, -0.12, 0], r2: 0.22, melt: 0.12 },
          { at: [0.42, 0.02, 0.26], r: [0.17, 0.18, 0.14], carve: true, melt: 0.08 },
          { at: [0.05, -0.1, -0.05], r: 0.08, to: [0.24, -0.5, -0.03], r2: 0.13, melt: 0.06 },
        ])
        loop.scale.x = side

        return loop
      }),
      clay('#ff97b8', [{ at: [0, 0, 0.08], r: [0.16, 0.19, 0.16] }]),
    )
  },
  grow() {
    return group(
      clay('#ff9a62', [
        { at: [0, -0.3, 0], r: 0.27, to: [0, -0.1, 0], r2: 0.35 },
        { at: [0, -0.04, 0], r: [0.42, 0.11, 0.42], melt: 0.04 },
        { at: [0, 0.16, 0], r: [0.36, 0.17, 0.36], carve: true, melt: 0.04 },
      ], eyes(-0.26, 0.32, 0.11)),
      clay('#8a5a44', [{ at: [0, -0.02, 0], r: [0.32, 0.08, 0.32] }]),
      clay('#6ecb63', [
        { at: [0, -0.02, 0], r: 0.05, to: [0, 0.3, 0], r2: 0.045 },
        { at: [0.24, 0.42, 0], r: [0.28, 0.14, 0.09], tilt: 0.5, melt: 0.06 },
        { at: [-0.22, 0.38, 0], r: [0.25, 0.13, 0.09], tilt: -0.5, melt: 0.06 },
      ]),
    )
  },
  gift() {
    const box = clay('#6fc9ff', [
      { at: [-0.3, -0.35, 0], r: 0.13, to: [0.3, -0.35, 0], r2: 0.13 },
      { at: [-0.3, 0, 0], r: 0.13, to: [0.3, 0, 0], r2: 0.13 },
      { at: [0, -0.18, 0], r: [0.46, 0.34, 0.36], melt: 0.2 },
    ], [{ at: [0, -0.2, 0], r: [0.085, 1, 1], color: '#ffe066', soft: 0.015 }])
    const lid = clay('#8fd6ff', [
      { at: [-0.38, 0.13, 0.05], r: 0.12, to: [0.38, 0.13, 0.05], r2: 0.12 },
      { at: [0, 0.13, 0.05], r: [0.5, 0.13, 0.36], melt: 0.1 },
    ], [{ at: [0, 0.1, 0], r: [0.085, 1, 1], color: '#ffe066', soft: 0.015 }])
    const bow = clay('#ffcf33', [
      { at: [0.05, 0.27, 0.05], r: 0.06, to: [0.24, 0.42, 0.05], r2: 0.12 },
      { at: [-0.05, 0.27, 0.05], r: 0.06, to: [-0.24, 0.42, 0.05], r2: 0.12, melt: 0.04 },
      { at: [0.23, 0.42, 0.2], r: [0.075, 0.075, 0.09], carve: true, melt: 0.03 },
      { at: [-0.23, 0.42, 0.2], r: [0.075, 0.075, 0.09], carve: true, melt: 0.03 },
      { at: [0, 0.3, 0.08], r: 0.09, melt: 0.03 },
    ])

    return group(box, lid, bow)
  },
  flame() {
    return group(
      clay('#ff8338', [
        { at: [0, -0.2, 0], r: [0.42, 0.38, 0.32] },
        { at: [0, 0, 0], r: 0.32, to: [0.1, 0.52, 0], r2: 0.05, melt: 0.2 },
        { at: [-0.26, -0.05, 0], r: 0.16, to: [-0.34, 0.2, 0], r2: 0.05, melt: 0.12 },
      ], [
        { at: [0, -0.34, 0.3], r: [0.27, 0.3, 0.3], color: '#ffd84d', soft: 0.06 },
        ...eyes(-0.24, 0.32, 0.12, 0.038),
      ]),
    )
  },
  heart() {
    return group(clay('#ff5f86', [
      { at: [0.2, 0.17, 0], r: 0.28, to: [0, -0.36, 0], r2: 0.07 },
      { at: [-0.2, 0.17, 0], r: 0.28, to: [0, -0.36, 0], r2: 0.07, melt: 0.06 },
    ], [{ at: [-0.27, 0.28, 0.26], r: [0.075, 0.05, 0.1], color: '#ffd9e2', soft: 0.02, tilt: 0.6 }]))
  },
  settings() {
    const teeth = Array.from({ length: 8 }, (_, i): Blob => {
      const a = (i / 8) * Math.PI * 2

      return { at: [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], r: 0.12, to: [Math.cos(a) * 0.47, Math.sin(a) * 0.47, 0], r2: 0.1, melt: 0.05 }
    })

    return group(clay('#a8a4d8', [
      { at: [0, 0, 0], r: [0.44, 0.44, 0.17] },
      ...teeth,
      { at: [0, 0, 0], r: 0.17, carve: true, melt: 0.05 },
    ]))
  },
}

// Thumbnails for the island shop: a tiny house for roofs, a tiny tree for seasons.
for (const { id } of DECOR) {
  CLAY_ICONS[`decor/${id}`] = () => {
    const roof = ROOF_COLORS[id]
    if (roof) {
      return group(
        clay('#fff3dd', [{ at: [0, -0.3, 0], r: [0.34, 0.36, 0.32] }], [{ at: [0, -0.38, 0.32], r: [0.1, 0.17, 0.1], color: '#a8694c', soft: 0.02 }]),
        clay(roof, [
          { at: [0, 0.1, 0], r: [0.62, 0.42, 0.56] },
          { at: [0, -0.2, 0], r: [0.72, 0.24, 0.66], carve: true, melt: 0.08 },
        ], [[0, 0.24, 0.45, 0.12], [0.34, 0.1, 0.36, 0.09], [-0.34, 0.14, 0.36, 0.1]].map(([x, y, z, r]) => ({ at: [x!, y!, z!] as const, r: [r!, r!, 0.2] as const, color: '#fff6ec', soft: 0.02 }))),
      )
    }
    const season = SEASONS[id]
    if (season) {
      return group(
        clay('#b67c5a', [{ at: [0, -0.5, 0], r: 0.09, to: [0, -0.05, 0], r2: 0.06 }]),
        clay(season.leaves[0], [
          { at: [0, 0.18, 0], r: 0.36 },
          { at: [0.26, 0.06, 0.05], r: 0.24, melt: 0.12 },
          { at: [-0.27, 0.08, 0.03], r: 0.25, melt: 0.12 },
        ], [{ at: [-0.12, 0.45, 0.2], r: [0.36, 0.26, 0.4], color: season.leaves[1], soft: 0.2 }]),
        clay(season.grass[0], [{ at: [0, -0.58, 0], r: [0.6, 0.13, 0.5] }]),
      )
    }
    // Fit whatever it is into the picture.
    const { root } = buildDecor(id)!
    root.updateMatrixWorld(true)
    const box = new Box3().setFromObject(root)
    const size = box.getSize(new Vector3())
    const middle = box.getCenter(new Vector3())
    const scale = 1.3 / Math.max(size.x, size.y * 1.05)
    root.position.copy(middle).multiplyScalar(-scale)
    root.scale.setScalar(scale)

    return group(root)
  }
}
