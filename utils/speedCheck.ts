// Turns the times between frames into the few numbers worth reading.
export type SpeedResult = { fps: number, slowMs: number }
export type SpeedVerdict = 'smooth' | 'fine' | 'slow'

export function isSpeedCheck(search: string): boolean {
  return new URLSearchParams(search).get('check') === 'speed'
}

// Pictures per second, and how long the slowest twentieth of them took.
export function summarizeFrames(seconds: readonly number[]): SpeedResult {
  if (seconds.length === 0) return { fps: 0, slowMs: 0 }
  const total = seconds.reduce((sum, one) => sum + one, 0)
  const sorted = [...seconds].sort((a, b) => a - b)

  return {
    fps: Math.round(seconds.length / total),
    slowMs: Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]! * 1000),
  }
}

// The frames of the first and of the last stretch, to see whether a warm phone slows down.
export function firstAndLast(seconds: readonly number[], stretch: number): { first: number[], last: number[] } {
  const take = (list: readonly number[]) => {
    let sum = 0

    return list.filter((one) => (sum += one) <= stretch)
  }

  return { first: take(seconds), last: take([...seconds].reverse()) }
}

export function judgeSpeed({ fps }: SpeedResult): SpeedVerdict {
  return fps >= 50 ? 'smooth' : fps >= 28 ? 'fine' : 'slow'
}

// Measures an ordinary visit twice: once the island has settled, and again when the device
// has had time to get warm. Each answer is given once.
export type PaceMoment = 'start' | 'later'
const SETTLE_SECONDS = 5
const SAMPLE_SECONDS = 10
const LATER_SECONDS = 180

export class PaceMeter {
  private frames: number[] = []
  private sampled = 0
  private moment: PaceMoment | null = 'start'

  // `elapsed` is the length of one frame, `since` how long the island has been up, in seconds.
  add(elapsed: number, since: number): (SpeedResult & { moment: PaceMoment }) | null {
    const { moment } = this
    // A long gap is a hidden tab waking up, not a slow frame.
    if (!moment || elapsed <= 0 || elapsed > 1) return null
    if (since < (moment === 'start' ? SETTLE_SECONDS : LATER_SECONDS)) return null
    this.frames.push(elapsed)
    this.sampled += elapsed
    if (this.sampled < SAMPLE_SECONDS) return null
    const result = { ...summarizeFrames(this.frames), moment }
    this.frames = []
    this.sampled = 0
    this.moment = moment === 'start' ? 'later' : null

    return result
  }
}
