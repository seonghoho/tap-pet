import { describe, expect, it } from 'vitest'
import { getViewfinder } from '~/utils/islandPhoto'

describe('viewfinder', () => {
  it('keeps the shape of the photograph and stays clear of the buttons', () => {
    for (const screen of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 1280, height: 800 }, { width: 844, height: 390 }]) {
      const { x, y, width, height } = getViewfinder(screen)
      expect(width / height).toBeCloseTo(0.8, 1)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x * 2 + width).toBeLessThanOrEqual(screen.width + 1)
      expect(y).toBeGreaterThanOrEqual(79)
      expect(y + height).toBeLessThanOrEqual(screen.height - 147)
    }
  })
})
