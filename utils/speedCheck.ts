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
