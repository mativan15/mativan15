import * as THREE from 'three'
import { Font } from 'three/addons/loaders/FontLoader.js'
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js'
import fontData from './fonts/inter-bold-name.json' with { type: 'json' }

// The name sits in the beam, just past the lens. It is a solid object:
// the letters keep one orientation in the world, and a shallow extrusion
// so the side faces show when the camera moves.
const LINES = ['Ivan', 'Sardon', 'Medina']
export const NAME_ANCHOR = new THREE.Vector3(0, 12, 94)
/** Slight scale on the extruded headline (1 is the sandbox size). */
export const NAME_SIZE_SCALE = 0.9

const FILL = new THREE.Color('#6f6a62')
const LIT = new THREE.Color('#fffdf8')

function fontPixels(viewportWidth) {
  const root = 16
  const vw = Math.max(320, viewportWidth || window.innerWidth)
  const fromViewport = 8.2 * (vw / 100)
  return Math.min(7.5 * root, Math.max(4.4 * root, fromViewport))
}

export function createName(camera, canvas) {
  const font = new Font(fontData)
  const distance = Math.max(40, camera.position.distanceTo(NAME_ANCHOR))
  const span = 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
  const size =
    fontPixels(canvas.clientWidth) * (span / Math.max(1, canvas.clientHeight)) * NAME_SIZE_SCALE
  const depth = size * 0.16
  const gap = size * 0.84

  const group = new THREE.Group()
  group.name = 'name'
  group.userData.kind = 'name'

  const lines = LINES.map((text, index) => {
    const geometry = new TextGeometry(text, {
      font,
      size,
      depth,
      curveSegments: 6,
      bevelEnabled: true,
      bevelThickness: depth * 0.14,
      bevelSize: size * 0.008,
      bevelOffset: 0,
      bevelSegments: 2,
    })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox
    const centerX = (box.min.x + box.max.x) / 2
    const centerY = (box.min.y + box.max.y) / 2

    const material = new THREE.MeshStandardMaterial({
      color: FILL,
      roughness: 0.46,
      metalness: 0,
      envMapIntensity: 0.22,
      emissive: LIT,
      emissiveIntensity: 0,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.y = -index * gap

    const glowMaterial = new THREE.MeshBasicMaterial({
      color: LIT,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
    const glow = new THREE.Mesh(geometry, glowMaterial)
    const shell = 1.035
    glow.scale.set(shell, shell, 1)
    glow.position.set(
      mesh.position.x + centerX * (1 - shell),
      mesh.position.y + centerY * (1 - shell),
      -depth * 0.06,
    )
    glow.raycast = () => {}
    glow.renderOrder = 2
    group.add(mesh, glow)
    return { mesh, glow, material, glowMaterial, localY: 0 }
  })

  group.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(group)
  const mid = bounds.getCenter(new THREE.Vector3())
  for (const child of group.children) child.position.sub(mid)
  const probe = new THREE.Vector3()
  for (const line of lines) {
    const lineBounds = new THREE.Box3().setFromObject(line.mesh)
    group.worldToLocal(lineBounds.getCenter(probe))
    line.localY = probe.y
  }
  group.userData.lines = lines
  group.userData.height = bounds.getSize(new THREE.Vector3()).y
  // Extruded along local +Z; rotate 90° so the sign lies in the YZ plane
  // (readable face toward +X, along the default camera side).
  group.rotation.y = Math.PI / 2
  group.position.copy(NAME_ANCHOR)
  return group
}
