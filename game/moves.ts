// What makes each friend move like itself: a cat pounces, a hedgehog rolls up, a penguin
// slides on its belly. Pure numbers over time, so the model only has to add them to its pose.
import type { PetAction, PetSpecies } from '~/types/pet'

export type Moment = PetAction | 'petted' | 'habit'

export type Pose = {
  // Height off the ground; below zero sinks, for lying flat.
  hop: number
  // Sideways steps.
  slide: number
  // Whole body: around itself, head over heels, and leaning sideways.
  turn: number
  flip: number
  roll: number
  // Taller (above zero) or squashed.
  stretch: number
  headNod: number
  headTilt: number
  headTurn: number
  // Added to both ears: up is above zero.
  ears: number
  // Arms sideways up, and forwards (below zero reaches out). Right one, then left one.
  lift: [number, number]
  reach: [number, number]
  // Legs running on the spot.
  run: number
  // Stuffed cheeks, 0 to 1.
  cheeks: number
}

export const REST: Readonly<Pose> = {
  hop: 0, slide: 0, turn: 0, flip: 0, roll: 0, stretch: 0, headNod: 0, headTilt: 0, headTurn: 0, ears: 0, lift: [0, 0], reach: [0, 0], run: 0, cheeks: 0,
}

// One beat of a care action: the reaction on screen lasts this long.
export const BEAT = 1.2
export const HABIT_SECONDS = 1.8

const { PI, abs, floor, max, min, sin } = Math
const clamp = (x: number) => min(1, max(0, x))
const smooth = (from: number, to: number, x: number) => {
  const t = clamp((x - from) / (to - from))

  return t * t * (3 - 2 * t)
}
// Rises, holds and falls back to nothing within 0..1.
const hold = (x: number, edge = 0.18) => smooth(0, edge, x) * (1 - smooth(1 - edge, 1, x))
// One jump between two moments.
const leap = (from: number, to: number, x: number) => (x <= from || x >= to ? 0 : sin(((x - from) / (to - from)) * PI))

type Move = (t: number) => Partial<Pose>

const beat = (t: number) => (t / BEAT) % 1
// Turns that carry on through the next beat instead of unwinding.
const rounds = (t: number, from: number, to: number) => (floor(t / BEAT) + smooth(from, to, beat(t))) * PI * 2

const MOVES: Record<PetSpecies, Record<Moment, Move>> = {
  cat: {
    // Crouch, wiggle, pounce.
    play: (t) => {
      const b = beat(t)
      const crouch = hold(clamp(b / 0.46), 0.3)
      const jump = leap(0.42, 0.86, b)

      return { hop: jump * 0.85, stretch: -crouch * 0.16 + jump * 0.08, roll: sin(t * 26) * 0.07 * crouch, headNod: crouch * 0.12 - jump * 0.18, reach: [-jump * 1.9, -jump * 1.9], ears: jump * 0.1 }
    },
    // Small polite bites.
    feed: (t) => ({ headNod: 0.1 + sin(t * 9) * 0.05, headTilt: 0.08 }),
    // Licks a paw and wipes its face.
    wash: (t) => ({ reach: [-2 + sin(t * 11) * 0.3, 0], lift: [-0.1, 0], headTilt: -0.2, headNod: 0.12 + sin(t * 11) * 0.09 }),
    sleep: () => ({ turn: 0.45, headTilt: 0.14, headNod: 0.1 }),
    // Rubs its cheek into the hand.
    petted: (t) => ({ headTilt: sin(t * 4.2) * 0.26, headTurn: sin(t * 4.2) * 0.2, roll: sin(t * 4.2) * 0.06 }),
    // A long stretch.
    habit: (t) => {
      const k = hold(t / HABIT_SECONDS, 0.35)

      return { stretch: k * 0.13, lift: [k * 2.3, k * 2.3], headNod: -k * 0.2, ears: -k * 0.12 }
    },
  },
  dog: {
    // Chases its tail.
    play: (t) => ({ turn: rounds(t, 0.08, 0.92), hop: abs(sin(beat(t) * PI * 3)) * 0.24, roll: -hold(beat(t)) * 0.13, run: 0.9 * hold(beat(t)) }),
    // Gobbles with the whole body wagging.
    feed: (t) => ({ headNod: 0.12 + sin(t * 19) * 0.1, roll: sin(t * 15) * 0.05, turn: sin(t * 15) * 0.09 }),
    // Shakes the water off.
    wash: (t) => {
      const k = hold(beat(t), 0.2)

      return { turn: sin(t * 27) * 0.38 * k, headTilt: sin(t * 27 + 1) * 0.3 * k, ears: abs(sin(t * 27)) * 0.7 * k, stretch: -0.05 * k }
    },
    sleep: () => ({ roll: 0.16, headTilt: 0.16 }),
    // Leans in, one foot thumping.
    petted: (t) => ({ roll: 0.1, headTilt: 0.2 + sin(t * 5) * 0.05, run: 0.45 }),
    // That puzzled head tilt.
    habit: (t) => {
      const x = t / HABIT_SECONDS

      return { headTilt: (leap(0, 0.52, x) - leap(0.48, 1, x)) * 0.38, ears: hold(x) * 0.22, headNod: -hold(x) * 0.06 }
    },
  },
  hedgehog: {
    // Rolls into a ball: head over heels.
    play: (t) => {
      const b = beat(t)
      const jump = leap(0.14, 0.86, b)

      return { flip: rounds(t, 0.16, 0.84), hop: jump * 0.8, stretch: -hold(b, 0.14) * 0.1, reach: [-jump * 1.2, -jump * 1.2] }
    },
    // Sniffs left and right between bites.
    feed: (t) => ({ headTurn: sin(t * 5.2) * 0.26, headNod: 0.05 + sin(t * 16) * 0.05 }),
    // A shimmy, so every quill gets wet.
    wash: (t) => ({ roll: sin(t * 13) * 0.13, headTilt: -sin(t * 13) * 0.12, turn: sin(t * 6.5) * 0.3 }),
    sleep: () => ({ headNod: 0.28, stretch: -0.06, reach: [-0.7, -0.7] }),
    petted: (t) => ({ stretch: -0.05, roll: sin(t * 5) * 0.1, headNod: 0.14, reach: [-1.3, -1.3] }),
    // Ah... ah... choo!
    habit: (t) => {
      const x = t / HABIT_SECONDS
      const wind = smooth(0, 0.5, x) * (1 - smooth(0.5, 0.58, x))
      const sneeze = smooth(0.52, 0.58, x) * (1 - smooth(0.62, 0.9, x))

      return { headNod: -wind * 0.3 + sneeze * 0.38, stretch: wind * 0.06 - sneeze * 0.14, hop: leap(0.54, 0.72, x) * 0.1, ears: wind * 0.2 }
    },
  },
  rabbit: {
    // A binky: high jumps with a twist, one to each side.
    play: (t) => {
      const b = beat(t)
      const first = leap(0.04, 0.48, b)
      const second = leap(0.52, 0.96, b)
      const side = first - second

      return { hop: (first + second) * 0.95, turn: side * 0.75, roll: side * 0.24, slide: side * 0.35, ears: (first + second) * 0.22, stretch: (first + second) * 0.06 }
    },
    // Tiny, very fast nibbles.
    feed: (t) => ({ headNod: 0.03 + sin(t * 25) * 0.035, ears: sin(t * 12.5) * 0.06 }),
    // Combs its long ears.
    wash: (t) => ({ reach: [-2.1 + sin(t * 10) * 0.3, -2.1 + sin(t * 10 + 1) * 0.3], lift: [0.25, 0.25], ears: -0.4 + sin(t * 10) * 0.12, headNod: 0.16 }),
    sleep: () => ({ ears: -0.42, headNod: 0.08 }),
    petted: (t) => ({ ears: -0.38, headNod: 0.14, stretch: -0.05 + sin(t * 6) * 0.015 }),
    // Stands tall and listens.
    habit: (t) => {
      const x = t / HABIT_SECONDS
      const k = hold(x, 0.16)

      return { stretch: k * 0.08, ears: k * 0.2, headTurn: (leap(0.12, 0.52, x) - leap(0.5, 0.9, x)) * 0.5, reach: [-k * 0.9, -k * 0.9] }
    },
  },
  penguin: {
    // Toboggans past on its belly.
    play: (t) => {
      const b = beat(t)
      const k = hold(b, 0.22)
      const way = floor(t / BEAT) % 2 ? -1 : 1

      return { flip: k * 1.25, hop: -k * 0.3 + leap(0, 0.24, b) * 0.4, turn: way * k * 0.95, slide: way * sin(b * PI * 2) * -0.75, lift: [k * 1.3, k * 1.3], headNod: -k * 0.7 }
    },
    // Head back, and down it goes.
    feed: (t) => ({ headNod: -0.48 * hold(beat(t), 0.25) + sin(t * 13) * 0.04, stretch: 0.05 * hold(beat(t), 0.25), lift: [0.45, 0.45] }),
    // Splashes with both flippers.
    wash: (t) => ({ lift: [1.1 + sin(t * 21) * 0.75, 1.1 + sin(t * 21) * 0.75], hop: abs(sin(t * 10.5)) * 0.08, headNod: -0.1 }),
    // Dozes swaying from side to side.
    sleep: (t) => ({ roll: sin(t * 1.6) * 0.07 }),
    petted: (t) => ({ lift: [0.8 + sin(t * 22) * 0.4, 0.8 + sin(t * 22) * 0.4], roll: sin(t * 8) * 0.07 }),
    // Tries to fly.
    habit: (t) => {
      const x = t / HABIT_SECONDS
      const k = hold(x)

      return { lift: [k * (1.2 + sin(t * 26) * 0.7), k * (1.2 + sin(t * 26) * 0.7)], hop: (leap(0.3, 0.5, x) + leap(0.55, 0.75, x)) * 0.13, headNod: -k * 0.14 }
    },
  },
  hamster: {
    // Runs as if it were in its wheel.
    play: (t) => {
      const k = smooth(0, 0.2, t)

      return { turn: k * 0.8, run: k * 2.1, roll: 0, hop: abs(sin(t * 16)) * 0.09 * k, headNod: k * 0.06, reach: [k * sin(t * 16) * 0.9, k * -sin(t * 16) * 0.9] }
    },
    // Everything goes into the cheeks.
    feed: (t) => ({ cheeks: smooth(0.1, 1, t), headNod: 0.02 + sin(t * 22) * 0.04 }),
    // Scrubs its face with both paws.
    wash: (t) => ({ reach: [-2 + sin(t * 17) * 0.3, -2 - sin(t * 17) * 0.3], lift: [-0.05, -0.05], headNod: 0.14, headTilt: sin(t * 8.5) * 0.08 }),
    sleep: (t) => ({ stretch: sin(t * 1.5) * 0.035, headNod: 0.1 }),
    petted: (t) => ({ stretch: -0.07, roll: sin(t * 30) * 0.022, cheeks: 0.5 }),
    // A quick wash of the cheeks.
    habit: (t) => {
      const k = hold(t / HABIT_SECONDS)

      return { reach: [k * (-2 + sin(t * 18) * 0.28), k * (-2 - sin(t * 18) * 0.28)], lift: [-0.05 * k, -0.05 * k], headNod: k * 0.12 }
    },
  },
}

// The pose a friend adds `t` seconds into a moment.
export function signatureMove(species: PetSpecies, moment: Moment, t: number): Pose {
  return { ...REST, ...MOVES[species][moment](max(0, t)) }
}
