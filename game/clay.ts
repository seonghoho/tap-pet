// Small helpers for building the island out of clay.
import { Mesh, MeshStandardMaterial } from 'three'
import { type Blob, sculpt } from './sculpt'

export function solid(color: string, roughness = 0.75): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness })
}

export function place(mesh: Mesh, x: number, y: number, z: number): Mesh {
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true

  return mesh
}

export function clay(blobs: Blob[], color: string, cell = 0.05, paints: Parameters<typeof sculpt>[0]['paints'] = []): Mesh {
  const mesh = new Mesh(sculpt({ blobs, color, cell, paints }), new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }))
  mesh.castShadow = true
  mesh.receiveShadow = true

  return mesh
}
