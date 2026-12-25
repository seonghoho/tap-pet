import { describe, expect, it } from 'vitest'
import { PaceMeter, firstAndLast, isSpeedCheck, judgeSpeed, summarizeFrames } from '~/utils/speedCheck'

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

  it('measures a visit once at the start and once when the device is warm', () => {
    const meter = new PaceMeter()
    const results: unknown[] = []
    for (let since = 0; since < 400; since += 1 / 20) {
      // Slow while the island settles, and one long gap from a hidden tab: neither counts.
      const elapsed = since < 4 ? 0.2 : Math.abs(since - 8) < 0.01 ? 30 : since < 100 ? 1 / 50 : 1 / 25
      const result = meter.add(elapsed, since)
      if (result) results.push(result)
    }
    expect(results).toEqual([{ fps: 50, slowMs: 20, moment: 'start' }, { fps: 25, slowMs: 40, moment: 'later' }])
  })

  it('judges', () => {
    expect([60, 30, 20].map((fps) => judgeSpeed({ fps, slowMs: 0 }))).toEqual(['smooth', 'fine', 'slow'])
  })
})
