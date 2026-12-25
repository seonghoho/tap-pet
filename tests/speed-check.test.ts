import { describe, expect, it } from 'vitest'
import { firstAndLast, isSpeedCheck, judgeSpeed, summarizeFrames } from '~/utils/speedCheck'

describe('speed check', () => {
  it('opens only for its own address', () => {
    expect(isSpeedCheck('?check=speed')).toBe(true)
    expect(isSpeedCheck('?utm_source=push')).toBe(false)
  })

  it('counts pictures per second and notices the slow ones', () => {
    const steady = Array.from({ length: 60 }, () => 1 / 60)
    expect(summarizeFrames(steady)).toEqual({ fps: 60, slowMs: 17 })
    expect(summarizeFrames([...steady, ...Array.from({ length: 6 }, () => 0.1)]).slowMs).toBe(100)
    expect(summarizeFrames([])).toEqual({ fps: 0, slowMs: 0 })
  })

  it('compares the start with the end', () => {
    const frames = [...Array.from({ length: 100 }, () => 0.02), ...Array.from({ length: 100 }, () => 0.04)]
    const { first, last } = firstAndLast(frames, 1)
    expect(summarizeFrames(first).fps).toBe(50)
    expect(summarizeFrames(last).fps).toBe(25)
  })

  it('judges', () => {
    expect([60, 30, 20].map((fps) => judgeSpeed({ fps, slowMs: 0 }))).toEqual(['smooth', 'fine', 'slow'])
  })
})
