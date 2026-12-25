// Digital clay. Characters are described as a handful of soft blobs that melt into each
// other (a signed distance field), then turned into one smooth mesh with painted fur.
// No model files to download, and every creature shares the same soft look.
import { BufferAttribute, BufferGeometry, Color } from 'three'

export type Vec3 = readonly [number, number, number]

export type Blob = {
  at: Vec3
  // Ellipsoid radii, or [radius, radius, radius] of the first capsule end.
  r: Vec3 | number
  // With `to`, the blob is a capsule from `at` to `to`, tapering to `r2`.
  to?: Vec3
  r2?: number
  // Rotation around z, for tilted ellipsoids.
  tilt?: number
  // How softly this blob melts into the ones before it.
  melt?: number
  // Carve this blob away instead of adding it.
  carve?: boolean
}

export type Paint = {
  at: Vec3
  r: Vec3
  color: string
  // Width of the painted edge; small is crisp.
  soft?: number
  tilt?: number
  // Also paint the mirrored spot at -x.
  mirror?: boolean
}

export type Sculpture = {
  blobs: readonly Blob[]
  color: string
  paints?: readonly Paint[]
  // Places where fur is trimmed short (around eyes, hands...).
  trims?: readonly Omit<Paint, 'color'>[]
  cell?: number
}

const BLOCK = 4

// Blobs unpacked into plain numbers: this runs hundreds of thousands of times per friend,
// before the first picture appears, so it must not look anything up twice.
const FIELDS = 16
const packed = new WeakMap<readonly Blob[], Float64Array>()

function pack(blobs: readonly Blob[]): Float64Array {
  let numbers = packed.get(blobs)
  if (numbers) return numbers
  numbers = new Float64Array(blobs.length * FIELDS)
  blobs.forEach((blob, index) => {
    const [ax, ay, az] = blob.at
    const r = typeof blob.r === 'number' ? [blob.r, blob.r, blob.r] as const : blob.r
    const shared = [blob.melt ?? 0.12, blob.carve ? 1 : 0, ax, ay, az]
    if (blob.to) {
      const [bx, by, bz] = [blob.to[0] - ax, blob.to[1] - ay, blob.to[2] - az]
      numbers!.set([1, ...shared, bx, by, bz, bx * bx + by * by + bz * bz, r[0], (blob.r2 ?? r[0]) - r[0]], index * FIELDS)
    } else if (typeof blob.r === 'number') {
      numbers!.set([2, ...shared, blob.r], index * FIELDS)
    } else {
      const tilt = blob.tilt ?? 0
      numbers!.set([tilt ? 3 : 0, ...shared, 1 / r[0], 1 / r[1], 1 / r[2], Math.min(...r), Math.cos(tilt), Math.sin(tilt)], index * FIELDS)
    }
  })
  packed.set(blobs, numbers)

  return numbers
}

export function distanceAt(blobs: readonly Blob[], x: number, y: number, z: number): number {
  return distanceIn(pack(blobs), x, y, z)
}

function distanceIn(n: Float64Array, x: number, y: number, z: number): number {
  let distance = Infinity

  for (let i = 0; i < n.length; i += FIELDS) {
    const kind = n[i]!
    let dx = x - n[i + 3]!
    let dy = y - n[i + 4]!
    let dz = z - n[i + 5]!
    let next: number
    if (kind === 1) {
      const bx = n[i + 6]!
      const by = n[i + 7]!
      const bz = n[i + 8]!
      const t = Math.min(1, Math.max(0, (dx * bx + dy * by + dz * bz) / n[i + 9]!))
      dx -= bx * t
      dy -= by * t
      dz -= bz * t
      next = Math.sqrt(dx * dx + dy * dy + dz * dz) - (n[i + 10]! + n[i + 11]! * t)
    } else if (kind === 2) {
      next = Math.sqrt(dx * dx + dy * dy + dz * dz) - n[i + 6]!
    } else {
      if (kind === 3) {
        const c = n[i + 10]!
        const s = n[i + 11]!
        const rotated = dx * c + dy * s
        dy = dy * c - dx * s
        dx = rotated
      }
      const ix = n[i + 6]!
      const iy = n[i + 7]!
      const iz = n[i + 8]!
      dx *= ix
      dy *= iy
      dz *= iz
      const k0 = Math.sqrt(dx * dx + dy * dy + dz * dz)
      dx *= ix
      dy *= iy
      dz *= iz
      next = k0 < 1e-6 ? -n[i + 9]! : (k0 * (k0 - 1)) / Math.sqrt(dx * dx + dy * dy + dz * dz)
    }
    const melt = n[i + 1]!
    if (n[i + 2] === 1) distance = -smoothMin(-distance, next, melt)
    else distance = distance === Infinity ? next : smoothMin(distance, next, melt)
  }

  return distance
}

// Where the front of the sculpture is at (x, y): used to seat eyes, mouths and noses.
export function frontSurface(blobs: readonly Blob[], x: number, y: number): { z: number, normal: Vec3 } {
  let z = 3
  for (let i = 0; i < 160; i += 1) {
    const d = distanceAt(blobs, x, y, z)
    if (d < 0.0005 || z < -3) break
    z -= Math.max(d * 0.8, 0.0005)
  }

  return { z, normal: normalAt(blobs, x, y, z) }
}

export function normalAt(blobs: readonly Blob[], x: number, y: number, z: number): Vec3 {
  const e = 0.004
  const clay = pack(blobs)
  // Four corners of a tetrahedron say as much as six points along the axes.
  const a = distanceIn(clay, x + e, y - e, z - e)
  const b = distanceIn(clay, x - e, y - e, z + e)
  const c = distanceIn(clay, x - e, y + e, z - e)
  const d = distanceIn(clay, x + e, y + e, z + e)
  const nx = a - b - c + d
  const ny = c + d - a - b
  const nz = b + d - a - c
  const length = length3(nx, ny, nz) || 1

  return [nx / length, ny / length, nz / length]
}

// Naive surface nets: one vertex per cell the surface crosses, quads between neighbours.
export function sculpt(sculpture: Sculpture): BufferGeometry {
  const { blobs } = sculpture
  const clay = pack(blobs)
  const cell = sculpture.cell ?? 0.04
  const { min, max } = bounds(blobs, cell)
  const size = [0, 1, 2].map((axis) => {
    const cells = Math.ceil((max[axis]! - min[axis]!) / cell)

    return Math.ceil(cells / BLOCK) * BLOCK + 1
  }) as [number, number, number]
  const [sx, sy, sz] = size
  const field = new Float32Array(sx * sy * sz).fill(1)

  // Most of the box is far from the surface; test block centres first and skip those.
  const reach = cell * (BLOCK * 0.5 + 1) * Math.sqrt(3) * 1.6
  const filled = new Uint8Array(field.length)
  const [bx, by] = [(sx - 1) / BLOCK, (sy - 1) / BLOCK]
  const crossed = new Uint8Array(bx * by * ((sz - 1) / BLOCK))
  for (let bk = 0; bk < sz - 1; bk += BLOCK) {
    for (let bj = 0; bj < sy - 1; bj += BLOCK) {
      for (let bi = 0; bi < sx - 1; bi += BLOCK) {
        const half = BLOCK / 2
        const centre = distanceIn(clay, min[0] + (bi + half) * cell, min[1] + (bj + half) * cell, min[2] + (bk + half) * cell)
        if (Math.abs(centre) >= reach) continue
        crossed[bi / BLOCK + bx * (bj / BLOCK + by * (bk / BLOCK))] = 1
        for (let k = bk; k <= bk + BLOCK; k += 1) {
          for (let j = bj; j <= bj + BLOCK; j += 1) {
            const start = sx * (j + sy * k)
            const y = min[1] + j * cell
            const z = min[2] + k * cell
            for (let i = bi; i <= bi + BLOCK; i += 1) {
              if (filled[start + i]) continue
              field[start + i] = distanceIn(clay, min[0] + i * cell, y, z)
              filled[start + i] = 1
            }
          }
        }
      }
    }
  }

  const positions: number[] = []
  const indices: number[] = []
  const vertexOf = new Int32Array(field.length).fill(-1)
  const [up, back] = [sx, sx * sy]
  // One square of two triangles, facing outwards.
  const quad = (inside: boolean, a: number, b: number, c: number, d: number) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (inside) indices.push(a, b, c, a, c, d)
    else indices.push(a, c, b, a, d, c)
  }

  for (let k = 0; k < sz - 1; k += 1) {
    for (let j = 0; j < sy - 1; j += 1) {
      const row = bx * (Math.floor(j / BLOCK) + by * Math.floor(k / BLOCK))
      const start = sx * (j + sy * k)
      // Which corners are inside, one bit each. The right side of a cell is the left side of
      // the next, so only four corners are new each time; -1 means the row starts afresh.
      let mask = -1
      for (let i = 0; i < sx - 1; i += 1) {
        if (i % BLOCK === 0 && !crossed[i / BLOCK + row]) {
          i += BLOCK - 1
          mask = -1
          continue
        }
        const n = start + i
        mask = mask < 0
          ? (field[n]! < 0 ? 1 : 0) | (field[n + up]! < 0 ? 4 : 0) | (field[n + back]! < 0 ? 16 : 0) | (field[n + up + back]! < 0 ? 64 : 0)
          : (mask >> 1) & 85
        mask |= (field[n + 1]! < 0 ? 2 : 0) | (field[n + up + 1]! < 0 ? 8 : 0) | (field[n + back + 1]! < 0 ? 32 : 0) | (field[n + up + back + 1]! < 0 ? 128 : 0)
        if (mask === 0 || mask === 255) continue

        let px = 0
        let py = 0
        let pz = 0
        let crossings = 0
        for (let a = 0; a < 8; a += 1) {
          const [ax, ay, az] = [a & 1, (a >> 1) & 1, a >> 2]
          const from = field[n + ax + ay * up + az * back]!
          for (let axis = 0; axis < 3; axis += 1) {
            const b = a | (1 << axis)
            if (b === a || ((mask >> a) & 1) === ((mask >> b) & 1)) continue
            const t = from / (from - field[n + (b & 1) + ((b >> 1) & 1) * up + (b >> 2) * back]!)
            px += ax + (axis === 0 ? t : 0)
            py += ay + (axis === 1 ? t : 0)
            pz += az + (axis === 2 ? t : 0)
            crossings += 1
          }
        }
        vertexOf[n] = positions.length / 3
        positions.push(
          min[0] + (i + px / crossings) * cell,
          min[1] + (j + py / crossings) * cell,
          min[2] + (k + pz / crossings) * cell,
        )

        const inside = (mask & 1) === 1
        if (inside !== ((mask & 2) !== 0) && j > 0 && k > 0) {
          quad(inside, vertexOf[n]!, vertexOf[n - up]!, vertexOf[n - up - back]!, vertexOf[n - back]!)
        }
        if (inside !== ((mask & 4) !== 0) && i > 0 && k > 0) {
          quad(inside, vertexOf[n]!, vertexOf[n - back]!, vertexOf[n - 1 - back]!, vertexOf[n - 1]!)
        }
        if (inside !== ((mask & 16) !== 0) && i > 0 && j > 0) {
          quad(inside, vertexOf[n]!, vertexOf[n - 1]!, vertexOf[n - 1 - up]!, vertexOf[n - up]!)
        }
      }
    }
  }

  return finish(sculpture, positions, indices)
}

function finish(sculpture: Sculpture, positions: number[], indices: number[]): BufferGeometry {
  const count = positions.length / 3
  const normals = new Float32Array(positions.length)
  const fur = new Float32Array(count)

  for (let v = 0; v < count; v += 1) {
    const x = positions[v * 3]!
    const y = positions[v * 3 + 1]!
    const z = positions[v * 3 + 2]!
    normals.set(normalAt(sculpture.blobs, x, y, z), v * 3)

    let length = 1
    for (const trim of sculpture.trims ?? []) length = Math.min(length, 1 - coverage(trim, x, y, z))
    fur[v] = length
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(positions.length), 3))
  geometry.setAttribute('furLength', new BufferAttribute(fur, 1))
  geometry.setIndex(indices)
  repaint(geometry, sculpture.color, sculpture.paints)

  return geometry
}

// Colours a finished sculpture again without reshaping it.
export function repaint(geometry: BufferGeometry, color: string, paints: readonly Paint[] = []): void {
  const position = geometry.getAttribute('position')
  const colors = geometry.getAttribute('color') as BufferAttribute
  const base = new Color(color)
  const coats = paints.map((paint) => ({ paint, color: new Color(paint.color) }))
  const mixed = new Color()
  for (let v = 0; v < position.count; v += 1) {
    mixed.copy(base)
    const [x, y, z] = [position.getX(v), position.getY(v), position.getZ(v)]
    for (const coat of coats) {
      const share = coverage(coat.paint, x, y, z)
      if (share > 0) mixed.lerp(coat.color, share)
    }
    colors.setXYZ(v, mixed.r, mixed.g, mixed.b)
  }
  colors.needsUpdate = true
}

function coverage(paint: Omit<Paint, 'color'>, x: number, y: number, z: number): number {
  const one = coverageOn(paint, x, y, z)

  return paint.mirror && one < 1 ? Math.max(one, coverageOn(paint, -x, y, z)) : one
}

function coverageOn(paint: Omit<Paint, 'color'>, x: number, y: number, z: number): number {
  const d = ellipsoid(x - paint.at[0], y - paint.at[1], z - paint.at[2], paint.r, paint.tilt ?? 0)
  const t = Math.min(1, Math.max(0, 0.5 - d / (paint.soft ?? 0.08)))

  return t * t * (3 - 2 * t)
}

// Math.hypot guards against overflow that cannot happen here, and is many times slower.
function length3(x: number, y: number, z: number): number {
  return Math.sqrt(x * x + y * y + z * z)
}

function ellipsoid(x: number, y: number, z: number, r: Vec3, tilt: number): number {
  if (tilt) {
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    const rotated = x * c + y * s
    y = y * c - x * s
    x = rotated
  }
  const k0 = length3(x / r[0], y / r[1], z / r[2])
  if (k0 < 1e-6) return -Math.min(r[0], r[1], r[2])
  const k1 = length3(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2]))

  return (k0 * (k0 - 1)) / k1
}

function smoothMin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k

  return Math.min(a, b) - h * h * k * 0.25
}

function bounds(blobs: readonly Blob[], cell: number): { min: [number, number, number], max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const blob of blobs) {
    if (blob.carve) continue
    const reach = typeof blob.r === 'number' ? [blob.r, blob.r, blob.r] : blob.tilt ? Array(3).fill(Math.max(...blob.r)) : blob.r
    for (const [point, radius] of [[blob.at, reach], [blob.to, Array(3).fill(blob.r2 ?? reach[0])]] as const) {
      if (!point) continue
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis]!, point[axis]! - radius[axis]!)
        max[axis] = Math.max(max[axis]!, point[axis]! + radius[axis]!)
      }
    }
  }
  const pad = cell * 2 + 0.06

  return {
    min: min.map((value) => value - pad) as [number, number, number],
    max: max.map((value) => value + pad) as [number, number, number],
  }
}
