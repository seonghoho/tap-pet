import { Box3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { GroupShot, type Sitter } from '~/game/groupShot'

// Eyes are painted on a canvas, which this environment does not have.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true })
vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })

const others: Sitter[] = (['cat', 'dog', 'rabbit', 'penguin', 'hedgehog'] as const).map((species) => ({ species, outfit: null }))

describe('group shot', () => {
  it('has a place for everyone, and says how much room they need', () => {
    for (let count = 0; count <= others.length; count += 1) {
      const group = new GroupShot({ species: 'hamster', outfit: null }, others.slice(0, count), 'low')
      expect(group.root.children).toHaveLength(count + 1)
      const box = new Box3().setFromObject(group.root)
      expect(box.max.y, `${count} others, height`).toBeLessThan(group.height + 0.35)
      expect(box.max.x - box.min.x, `${count} others, width`).toBeLessThan(group.width + 0.5)
      group.dispose()
    }
  })
})
