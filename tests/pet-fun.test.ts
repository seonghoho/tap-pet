import { describe, expect, it } from 'vitest'
import { NEED_THRESHOLDS } from '~/constants/pet'
import { getFunLevel } from '~/utils/petFun'

describe('fun gauge', () => {
  it('is full right after playing and turns low exactly when the pet gets bored', () => {
    const { boredAfterMs } = NEED_THRESHOLDS

    expect(getFunLevel(1000, 1000)).toBe(100)
    expect(getFunLevel(0, boredAfterMs * 0.99)).toBeGreaterThan(30)
    expect(getFunLevel(0, boredAfterMs * 1.05)).toBeLessThan(30)
  })

  it('stays between 0 and 100, even when the clock went backwards', () => {
    expect(getFunLevel(0, NEED_THRESHOLDS.boredAfterMs * 100)).toBe(0)
    expect(getFunLevel(5000, 1000)).toBe(100)
  })
})
