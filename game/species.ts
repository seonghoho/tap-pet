// The six friends, as clay recipes. Everything is measured from the ground (body) or the
// neck (head); ears and tails are measured from where they attach, so they can wiggle.
import type { PetSpecies } from '~/types/pet'
import type { Blob, Paint, Sculpture, Vec3 } from './sculpt'

export type AppendageSpec = {
  at: Vec3
  // Resting rotation.
  rest?: Vec3
  sculpture: Sculpture
}

export type SpeciesSpec = {
  head: Sculpture
  body: Sculpture
  // Drawn for the +x side and mirrored; `other` recolours the -x one.
  ear?: AppendageSpec & { other?: Partial<Sculpture>, otherRest?: Vec3 }
  arm: AppendageSpec
  foot: AppendageSpec
  tail?: AppendageSpec
  face: {
    eye: { x: number, y: number, r: number }
    // Bottom of the nose; the mouth hangs from here.
    nose: { y: number, r: Vec3, color: string } | null
    beak?: { y: number, color: string }
    mouth: { y: number, width: number }
    whiskers?: boolean
    teeth?: boolean
    ink: string
  }
  // Quills grow wherever the first paint of the head and body lands.
  quills?: { root: string, tip: string }
  fur: number
  // Height of the crown above the neck, where hats sit.
  crown: number
  // Backdrop on the adoption stage.
  sky: { top: string, bottom: string, ground: string }
}

const BLUSH = '#ff9d9d'

const headShape = (wide: number, tall: number, deep: number, cheek: Blob[] = []): Blob[] => [
  { at: [0, 0.66, 0], r: [wide, tall, deep] },
  ...cheek,
]

const bodyShape = (wide: number, tall: number): Blob[] => [
  { at: [0, 0.52, 0], r: [wide, tall, wide * 0.88] },
  { at: [0, 0.36, 0.04], r: [wide * 1.1, tall * 0.68, wide], melt: 0.2 },
]

const blush = (x: number, y: number, z = 0.75): Paint => ({ at: [x, y, z], r: [0.13, 0.085, 0.3], color: BLUSH, soft: 0.13, mirror: true })
const faceTrims = (x: number, y: number, r = 0.2) => [
  { at: [x, y, 0.8] as Vec3, r: [r, r * 1.1, 0.45] as Vec3, soft: 0.16, mirror: true },
  { at: [0, y - 0.16, 0.9] as Vec3, r: [0.2, 0.17, 0.4] as Vec3, soft: 0.2 },
]

const stubArm = (color: string, tip = color): AppendageSpec => ({
  at: [0.4, 0.68, 0.1],
  rest: [0, 0, 0.55],
  sculpture: {
    color,
    cell: 0.03,
    blobs: [{ at: [0, 0, 0], r: 0.13, to: [0, -0.27, 0.03], r2: 0.145 }],
    paints: [{ at: [0, -0.33, 0.05], r: [0.2, 0.15, 0.22], color: tip, soft: 0.06 }],
  },
})

const stubFoot = (color: string, pad = '#ffb3b8'): AppendageSpec => ({
  at: [0.25, 0.1, 0.12],
  sculpture: {
    color,
    cell: 0.03,
    blobs: [
      { at: [0, 0.03, 0.02], r: [0.19, 0.13, 0.23] },
      { at: [0, 0.03, 0.17], r: [0.175, 0.13, 0.13], melt: 0.1 },
    ],
    paints: [{ at: [0, 0.02, 0.36], r: [0.075, 0.06, 0.1], color: pad, soft: 0.03 }],
  },
})

export const SPECIES: Record<PetSpecies, SpeciesSpec> = {
  // Cream kitten in an orange hood, with a blaze between the eyes.
  cat: {
    head: {
      color: '#fffaf0',
      blobs: headShape(0.98, 0.79, 0.82, [
        { at: [0.42, 0.44, 0.22], r: [0.47, 0.4, 0.47], melt: 0.25 },
        { at: [-0.42, 0.44, 0.22], r: [0.47, 0.4, 0.47], melt: 0.25 },
        { at: [0.09, 0.4, 0.74], r: [0.14, 0.105, 0.1], melt: 0.1 },
        { at: [-0.09, 0.4, 0.74], r: [0.14, 0.105, 0.1], melt: 0.1 },
      ]),
      paints: [
        { at: [0.62, 1.12, 0], r: [0.58, 0.56, 1.4], color: '#ffae55', soft: 0.05, mirror: true, tilt: -0.35 },
        { at: [0, 0.9, -0.95], r: [1.3, 0.95, 0.75], color: '#ffae55', soft: 0.06 },
        { at: [0.24, 1.36, 0.35], r: [0.05, 0.22, 0.6], color: '#ee8434', soft: 0.04, mirror: true, tilt: 0.12 },
        { at: [0.95, 0.72, 0.1], r: [0.25, 0.045, 0.32], color: '#ee8434', soft: 0.04, mirror: true, tilt: 0.12 },
        { at: [0.98, 0.54, 0.1], r: [0.25, 0.04, 0.3], color: '#ee8434', soft: 0.04, mirror: true, tilt: -0.08 },
        blush(0.63, 0.39),
      ],
      trims: faceTrims(0.4, 0.57),
    },
    body: {
      color: '#fffaf0',
      blobs: bodyShape(0.47, 0.46),
      paints: [
        { at: [0, 0.6, -0.55], r: [0.75, 0.6, 0.55], color: '#ffae55', soft: 0.07 },
      ],
    },
    ear: {
      at: [0.56, 1.2, 0.04],
      rest: [0, 0, -0.3],
      sculpture: {
        color: '#ffae55',
        cell: 0.03,
        blobs: [
          { at: [0, -0.02, 0], r: 0.25, to: [0.04, 0.4, 0], r2: 0.075 },
          { at: [0.17, -0.06, 0], r: 0.14, to: [0.05, 0.34, 0], r2: 0.07, melt: 0.1 },
          { at: [-0.17, -0.06, 0], r: 0.14, to: [0.02, 0.34, 0], r2: 0.07, melt: 0.1 },
          { at: [0.015, 0.1, 0.27], r: [0.14, 0.25, 0.12], carve: true, melt: 0.06 },
        ],
        paints: [{ at: [0.015, 0.08, 0.2], r: [0.15, 0.27, 0.17], color: '#ffb0b5', soft: 0.05 }],
      },
    },
    arm: stubArm('#fffaf0'),
    foot: stubFoot('#fffaf0'),
    tail: {
      at: [0.1, 0.32, -0.4],
      sculpture: {
        color: '#ffae55',
        cell: 0.035,
        blobs: [
          { at: [0, 0, 0], r: 0.12, to: [0.3, 0.06, -0.2], r2: 0.13 },
          { at: [0.3, 0.06, -0.2], r: 0.13, to: [0.52, 0.34, -0.2], r2: 0.14, melt: 0.1 },
          { at: [0.52, 0.34, -0.2], r: 0.14, to: [0.5, 0.66, -0.16], r2: 0.13, melt: 0.1 },
        ],
        paints: [
          { at: [0.5, 0.74, -0.16], r: [0.3, 0.2, 0.3], color: '#fffdf7', soft: 0.05 },
          { at: [0.42, 0.2, -0.2], r: [0.3, 0.05, 0.3], color: '#ee8434', soft: 0.04, tilt: -0.7 },
        ],
      },
    },
    face: {
      eye: { x: 0.4, y: 0.56, r: 0.145 },
      nose: { y: 0.485, r: [0.055, 0.038, 0.04], color: '#ff8b94' },
      mouth: { y: 0.42, width: 0.1 },
      whiskers: true,
      ink: '#4a2b2a',
    },
    fur: 0.06,
    crown: 1.42,
    sky: { top: '#ffb86b', bottom: '#fff0cf', ground: '#ffd98a' },
  },

  // Milk-white pup with chocolate ears that flop and one patched eye.
  dog: {
    head: {
      color: '#fffdf8',
      blobs: headShape(0.93, 0.81, 0.82, [
        { at: [0.38, 0.42, 0.22], r: [0.44, 0.38, 0.46], melt: 0.25 },
        { at: [-0.38, 0.42, 0.22], r: [0.44, 0.38, 0.46], melt: 0.25 },
        { at: [0, 0.42, 0.72], r: [0.27, 0.185, 0.23], melt: 0.16 },
      ]),
      paints: [
        { at: [0.5, 0.72, 0.6], r: [0.33, 0.4, 0.7], color: '#dc9a63', soft: 0.05, tilt: -0.25 },
        { at: [0, 1.0, -0.95], r: [1.2, 0.8, 0.62], color: '#dc9a63', soft: 0.06 },
        blush(0.61, 0.39),
      ],
      trims: [...faceTrims(0.39, 0.6), { at: [0, 0.44, 0.85], r: [0.3, 0.22, 0.35], soft: 0.15 }],
    },
    body: {
      color: '#fffdf8',
      blobs: bodyShape(0.49, 0.46),
      paints: [{ at: [0.1, 0.75, -0.5], r: [0.5, 0.35, 0.45], color: '#dc9a63', soft: 0.07 }],
    },
    ear: {
      at: [0.72, 1.1, 0.08],
      rest: [0.05, 0, 0.06],
      sculpture: {
        color: '#a5673f',
        cell: 0.032,
        blobs: [
          { at: [-0.05, 0.04, 0], r: [0.21, 0.17, 0.15] },
          { at: [0.14, -0.24, 0.04], r: [0.19, 0.32, 0.12], tilt: 0.34, melt: 0.16 },
          { at: [0.24, -0.5, 0.06], r: [0.2, 0.24, 0.13], tilt: 0.12, melt: 0.14 },
        ],
      },
    },
    arm: stubArm('#fffdf8'),
    foot: stubFoot('#fffdf8'),
    tail: {
      at: [0, 0.42, -0.42],
      sculpture: {
        color: '#fffdf8',
        cell: 0.032,
        blobs: [
          { at: [0, 0, 0], r: 0.11, to: [0, 0.2, -0.17], r2: 0.13 },
          { at: [0, 0.2, -0.17], r: 0.13, to: [0, 0.38, -0.1], r2: 0.08, melt: 0.08 },
        ],
        paints: [{ at: [0, 0.02, 0], r: [0.3, 0.17, 0.3], color: '#dc9a63', soft: 0.05 }],
      },
    },
    face: {
      eye: { x: 0.39, y: 0.6, r: 0.14 },
      nose: { y: 0.52, r: [0.1, 0.07, 0.06], color: '#41262a' },
      mouth: { y: 0.41, width: 0.11 },
      ink: '#41262a',
    },
    fur: 0.07,
    crown: 1.44,
    sky: { top: '#7ecbf5', bottom: '#e6f7ff', ground: '#a6dd8c' },
  },

  // A vanilla face peeking out of a cocoa pom-pom of soft quills.
  hedgehog: {
    head: {
      color: '#ffeacb',
      blobs: headShape(0.92, 0.78, 0.8, [
        { at: [0.36, 0.42, 0.24], r: [0.44, 0.36, 0.45], melt: 0.25 },
        { at: [-0.36, 0.42, 0.24], r: [0.44, 0.36, 0.45], melt: 0.25 },
        { at: [0, 0.46, 0.76], r: [0.15, 0.13, 0.19], melt: 0.2 },
      ]),
      paints: [
        { at: [0, 1.12, -0.5], r: [1.5, 0.98, 1.02], color: '#7b5546', soft: 0.05 },
        blush(0.58, 0.39),
      ],
      trims: faceTrims(0.37, 0.58),
    },
    body: {
      color: '#ffeacb',
      blobs: bodyShape(0.49, 0.45),
      paints: [{ at: [0, 0.66, -0.62], r: [0.9, 0.72, 0.66], color: '#7b5546', soft: 0.05 }],
    },
    ear: {
      at: [0.6, 1.17, 0.44],
      rest: [0, 0.3, -0.5],
      sculpture: {
        color: '#ffeacb',
        cell: 0.026,
        blobs: [
          { at: [0, 0.02, 0], r: [0.17, 0.17, 0.09] },
          { at: [0, 0.03, 0.12], r: [0.1, 0.1, 0.07], carve: true, melt: 0.05 },
        ],
        paints: [{ at: [0, 0.03, 0.08], r: [0.1, 0.1, 0.08], color: '#ffb0a6', soft: 0.04 }],
      },
    },
    arm: stubArm('#ffeacb'),
    foot: stubFoot('#ffeacb'),
    face: {
      eye: { x: 0.37, y: 0.58, r: 0.135 },
      nose: { y: 0.53, r: [0.075, 0.062, 0.06], color: '#4b2d2b' },
      mouth: { y: 0.375, width: 0.085 },
      ink: '#4b2d2b',
    },
    quills: { root: '#7b5546', tip: '#d9ab84' },
    fur: 0.045,
    crown: 1.5,
    sky: { top: '#ff9a7a', bottom: '#ffe9d2', ground: '#e7b77d' },
  },

  // Snow bunny, one ear up and one ear folded.
  rabbit: {
    head: {
      color: '#fffdfd',
      blobs: headShape(0.9, 0.79, 0.8, [
        { at: [0.38, 0.42, 0.22], r: [0.46, 0.39, 0.47], melt: 0.25 },
        { at: [-0.38, 0.42, 0.22], r: [0.46, 0.39, 0.47], melt: 0.25 },
        { at: [0.075, 0.42, 0.73], r: [0.12, 0.09, 0.09], melt: 0.1 },
        { at: [-0.075, 0.42, 0.73], r: [0.12, 0.09, 0.09], melt: 0.1 },
      ]),
      paints: [
        { at: [0, 1.5, 0], r: [0.8, 0.4, 0.9], color: '#ffe3ea', soft: 0.4 },
        blush(0.6, 0.41),
      ],
      trims: faceTrims(0.39, 0.59),
    },
    body: { color: '#fffdfd', blobs: bodyShape(0.48, 0.46) },
    ear: {
      at: [0.32, 1.3, -0.02],
      rest: [-0.06, 0, -0.16],
      otherRest: [-0.02, 0, -0.34],
      sculpture: {
        color: '#fffdfd',
        cell: 0.034,
        blobs: [
          { at: [0, 0, 0], r: 0.13, to: [0.02, 0.4, 0], r2: 0.19 },
          { at: [0.02, 0.4, 0], r: 0.19, to: [0, 0.72, 0], r2: 0.13, melt: 0.1 },
          { at: [0.01, 0.4, 0.24], r: [0.105, 0.36, 0.13], carve: true, melt: 0.06 },
        ],
        paints: [{ at: [0.01, 0.4, 0.2], r: [0.115, 0.37, 0.18], color: '#ffafc0', soft: 0.05 }],
      },
      // The folded one: tips over at the middle.
      other: {
        blobs: [
          { at: [0, 0, 0], r: 0.13, to: [0.05, 0.36, 0], r2: 0.175 },
          { at: [0.05, 0.36, 0], r: 0.175, to: [0.28, 0.42, 0.1], r2: 0.17, melt: 0.1 },
          { at: [0.28, 0.42, 0.1], r: 0.17, to: [0.42, 0.14, 0.2], r2: 0.12, melt: 0.1 },
        ],
        paints: [],
      },
    },
    arm: stubArm('#fffdfd'),
    foot: stubFoot('#fffdfd'),
    tail: {
      at: [0, 0.3, -0.46],
      sculpture: { color: '#ffffff', cell: 0.035, blobs: [{ at: [0, 0, -0.06], r: 0.18 }] },
    },
    face: {
      eye: { x: 0.39, y: 0.58, r: 0.145 },
      nose: { y: 0.505, r: [0.05, 0.035, 0.035], color: '#ff8ea3' },
      mouth: { y: 0.435, width: 0.08 },
      teeth: true,
      ink: '#54303c',
    },
    fur: 0.075,
    crown: 1.42,
    sky: { top: '#ff9fc0', bottom: '#ffeaf0', ground: '#ffc7d6' },
  },

  // Blueberry penguin with a heart-shaped face and a tuft.
  penguin: {
    head: {
      color: '#5b86d6',
      blobs: headShape(0.92, 0.82, 0.8, [
        { at: [0.36, 0.42, 0.2], r: [0.46, 0.4, 0.47], melt: 0.25 },
        { at: [-0.36, 0.42, 0.2], r: [0.46, 0.4, 0.47], melt: 0.25 },
        { at: [0, 1.4, -0.02], r: 0.09, to: [0.1, 1.66, -0.1], r2: 0.045, melt: 0.14 },
        { at: [0, 1.4, -0.05], r: 0.08, to: [-0.07, 1.58, -0.16], r2: 0.04, melt: 0.1 },
      ]),
      paints: [
        { at: [0.33, 0.6, 0.8], r: [0.4, 0.42, 0.62], color: '#ffffff', soft: 0.045, mirror: true, tilt: 0.2 },
        { at: [0, 0.34, 0.8], r: [0.58, 0.32, 0.6], color: '#ffffff', soft: 0.045 },
        blush(0.57, 0.38),
      ],
      trims: faceTrims(0.37, 0.58),
    },
    body: {
      color: '#5b86d6',
      blobs: bodyShape(0.51, 0.48),
      paints: [{ at: [0, 0.42, 0.55], r: [0.4, 0.5, 0.5], color: '#ffffff', soft: 0.05 }],
    },
    arm: {
      at: [0.45, 0.76, 0.02],
      rest: [0, 0, 0.42],
      sculpture: {
        color: '#4a73c4',
        cell: 0.028,
        blobs: [
          { at: [0, -0.04, 0], r: [0.1, 0.13, 0.14] },
          { at: [0.02, -0.24, 0.01], r: [0.085, 0.24, 0.15], melt: 0.1 },
        ],
      },
    },
    foot: {
      at: [0.24, 0.05, 0.16],
      sculpture: {
        color: '#ffb02e',
        cell: 0.028,
        blobs: [
          { at: [0, 0.03, 0.02], r: [0.17, 0.09, 0.2] },
          { at: [0.09, 0.02, 0.18], r: [0.075, 0.07, 0.09], melt: 0.06 },
          { at: [-0.09, 0.02, 0.18], r: [0.075, 0.07, 0.09], melt: 0.06 },
          { at: [0, 0.02, 0.2], r: [0.075, 0.07, 0.1], melt: 0.06 },
        ],
        trims: [{ at: [0, 0, 0], r: [1, 1, 1] }],
      },
    },
    tail: {
      at: [0, 0.2, -0.45],
      sculpture: { color: '#4a73c4', cell: 0.03, blobs: [{ at: [0, 0, 0], r: 0.12, to: [0, 0.04, -0.2], r2: 0.06 }] },
    },
    face: {
      eye: { x: 0.36, y: 0.59, r: 0.135 },
      nose: null,
      beak: { y: 0.45, color: '#ffb02e' },
      mouth: { y: 0.4, width: 0.08 },
      ink: '#2c2f4e',
    },
    fur: 0.04,
    crown: 1.46,
    sky: { top: '#6db3ff', bottom: '#e4f3ff', ground: '#e8f6ff' },
  },

  // Honey hamster, mostly cheeks.
  hamster: {
    head: {
      color: '#ffc163',
      blobs: headShape(0.94, 0.76, 0.8, [
        { at: [0.5, 0.4, 0.28], r: [0.52, 0.42, 0.48], melt: 0.22 },
        { at: [-0.5, 0.4, 0.28], r: [0.52, 0.42, 0.48], melt: 0.22 },
        { at: [0.075, 0.44, 0.76], r: [0.12, 0.09, 0.09], melt: 0.1 },
        { at: [-0.075, 0.44, 0.76], r: [0.12, 0.09, 0.09], melt: 0.1 },
      ]),
      paints: [
        { at: [0.44, 0.32, 0.66], r: [0.52, 0.33, 0.62], color: '#fffdf7', soft: 0.05, mirror: true },
        { at: [0, 0.6, 0.95], r: [0.16, 0.62, 0.55], color: '#fffdf7', soft: 0.05 },
        { at: [0, 1.42, -0.1], r: [0.1, 0.3, 0.9], color: '#e99a3c', soft: 0.06 },
        blush(0.68, 0.4, 0.72),
      ],
      trims: faceTrims(0.4, 0.6),
    },
    body: {
      color: '#ffc163',
      blobs: bodyShape(0.54, 0.47),
      paints: [{ at: [0, 0.42, 0.55], r: [0.42, 0.52, 0.48], color: '#fffdf7', soft: 0.06 }],
    },
    ear: {
      at: [0.63, 1.2, 0],
      rest: [0, 0, -0.5],
      sculpture: {
        color: '#ffc163',
        cell: 0.028,
        blobs: [
          { at: [0, 0.05, 0], r: [0.21, 0.21, 0.1] },
          { at: [0, 0.06, 0.14], r: [0.13, 0.13, 0.085], carve: true, melt: 0.05 },
        ],
        paints: [{ at: [0, 0.06, 0.1], r: [0.135, 0.135, 0.09], color: '#ffa9a6', soft: 0.04 }],
      },
    },
    arm: { ...stubArm('#ffc163', '#ffd9c2'), at: [0.42, 0.68, 0.18], rest: [-0.5, 0, 0.3] },
    foot: stubFoot('#ffd9c2'),
    tail: {
      at: [0, 0.22, -0.5],
      sculpture: { color: '#ffd9c2', cell: 0.03, blobs: [{ at: [0, 0, 0], r: 0.09 }] },
    },
    face: {
      eye: { x: 0.4, y: 0.6, r: 0.13 },
      nose: { y: 0.52, r: [0.05, 0.036, 0.035], color: '#ff8f8f' },
      mouth: { y: 0.45, width: 0.075 },
      teeth: true,
      ink: '#4c2c24',
    },
    fur: 0.065,
    crown: 1.38,
    sky: { top: '#ffd24d', bottom: '#fff8dc', ground: '#b9e07f' },
  },
}
