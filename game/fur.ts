// Plush fur: the mesh is drawn as a stack of slightly larger shells, each keeping fewer
// strand cells than the one below. One instanced draw per part, no textures.
import {
  type BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  type Object3D,
} from 'three'

export type FurOptions = {
  length?: number
  // Strands per unit.
  density?: number
  // Downward pull at the tips.
  droop?: number
  shells?: number
  // 0..1: how much darker the roots are than the tips.
  shade?: number
  sway?: boolean
  material?: MeshStandardMaterialParameters
}

export const furClock = { value: 0 }

const shadowProxy = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })

export function createFur(geometry: BufferGeometry, options: FurOptions = {}): Group {
  const shells = Math.max(1, options.shells ?? 12)
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...options.material })

  if (shells > 1) {
    const uniforms = {
      uFurLength: { value: options.length ?? 0.07 },
      uFurDensity: { value: options.density ?? 42 },
      uFurDroop: { value: options.droop ?? 0.35 },
      uFurShade: { value: options.shade ?? 0.24 },
      uFurSway: { value: options.sway ? 1 : 0 },
      uFurShells: { value: shells },
      uTime: furClock,
    }
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float furLength;
          uniform float uFurLength, uFurDroop, uFurShells, uFurSway, uTime;
          varying vec3 vFurCell;
          varying float vFurHeight;
          varying float vFurLength;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float furHeight = float(gl_InstanceID) / (uFurShells - 1.0);
          vFurCell = position;
          vFurLength = furLength;
          vFurHeight = furLength < 0.04 && gl_InstanceID > 0 ? 2.0 : furHeight;
          vec3 furBend = vec3(0.0, -uFurDroop * furHeight * furHeight, 0.0);
          furBend.x += uFurSway * furHeight * furHeight * sin(uTime * 1.6 + position.x * 1.3 + position.z * 0.9) * 0.5;
          transformed += (normal * furHeight + furBend) * uFurLength * furLength;`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uFurDensity, uFurShade;
          varying vec3 vFurCell;
          varying float vFurHeight;
          varying float vFurLength;
          float furHash(vec3 p) {
            p = fract(p * vec3(0.1031, 0.1030, 0.0973));
            p += dot(p, p.yxz + 33.33);
            return fract((p.x + p.y) * p.z);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vFurHeight > 1.5) discard;
          if (vFurHeight > 0.001) {
            // Skewed axes, so strands never line up into a visible grid.
            vec3 cell = uFurDensity * vec3(
              dot(vFurCell, vec3(0.80, 0.36, -0.48)),
              dot(vFurCell, vec3(-0.60, 0.48, -0.64)),
              dot(vFurCell, vec3(0.0, 0.80, 0.60)));
            cell += 0.35 * sin(cell.yzx * 1.7);
            float strand = 0.45 + 0.55 * furHash(floor(cell));
            float reach = length(fract(cell) - 0.5) * 1.05;
            if (reach > (strand - vFurHeight) * 1.6 + 0.08 || strand < vFurHeight) discard;
          }
          diffuseColor.rgb *= mix(1.0 - uFurShade * vFurLength, 1.06, vFurHeight);`)
    }
    material.userData.shells = uniforms.uFurShells
    material.customProgramCacheKey = () => 'tab-pet-fur'
  }

  const group = new Group()
  const mesh = new InstancedMesh(geometry, material, shells)
  const identity = new Matrix4()
  for (let i = 0; i < shells; i += 1) mesh.setMatrixAt(i, identity)
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  group.add(mesh)

  // The shells themselves would cast one shadow each; a single invisible copy does it once.
  const shadow = new Mesh(geometry, shadowProxy)
  shadow.castShadow = true
  group.add(shadow)

  return group
}

// Thins every coat in a scene, for devices that cannot keep up.
export function thinFur(root: Object3D, shells: number): void {
  root.traverse((node) => {
    if (!(node instanceof InstancedMesh)) return
    const uniform = (node.material as MeshStandardMaterial).userData.shells as { value: number } | undefined
    if (!uniform || node.count <= shells) return
    node.count = shells
    uniform.value = shells
  })
}
