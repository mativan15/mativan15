import * as THREE from 'three'
import { SCROLL_STORY_KEYFRAMES } from './scroll-story-config.js'
import { APEX_T, lerpScalar, lerpVec3, storyEase, storyPhase } from './scroll-story-math.js'

const RIBBON_KEYS = ['glow', 'core', 'red', 'deep']

/**
 * @param {{
 *   camera: THREE.PerspectiveCamera;
 *   orbit: import('three/addons/controls/OrbitControls.js').OrbitControls;
 *   lens: THREE.Mesh;
 *   name: THREE.Object3D;
 *   beams: ReturnType<typeof import('./beams.js').createBeams>;
 * }} scene
 */
export function captureApexBaseline(scene) {
  const levels = {}
  const colors = {}
  for (const key of RIBBON_KEYS) {
    levels[key] = scene.beams[key].material.uniforms.uBeamLevel.value
    colors[key] = scene.beams[key].material.uniforms.uColor.value.getHexString()
  }
  const { tuning } = scene.beams
  return {
    lensPosition: scene.lens.position.toArray(),
    lensQuaternion: scene.lens.quaternion.toArray(),
    namePosition: scene.name.position.toArray(),
    cameraDistance: scene.camera.position.distanceTo(scene.orbit.target),
    beamLevels: levels,
    beamSpread: {
      a: tuning.a.spread,
      b: tuning.b.spread,
      c: tuning.c.spread,
      d: tuning.d.spread,
    },
    beamColors: colors,
  }
}

const _vec3 = new THREE.Vector3()
const _eulerApex = new THREE.Euler()
const _eulerStart = new THREE.Euler()
const _eulerEnd = new THREE.Euler()
const _qApex = new THREE.Quaternion()
const _qStart = new THREE.Quaternion()
const _qEnd = new THREE.Quaternion()
const _qMix = new THREE.Quaternion()
const _pos = [0, 0, 0]
const _colorA = new THREE.Color()
const _colorB = new THREE.Color()
const _colorMix = new THREE.Color()

function lerpStoryColor(startHex, apexHex, endHex, progress) {
  const { segment, t } = storyPhase(progress)
  const e = storyEase(t, segment)
  _colorA.set(`#${apexHex}`)
  if (segment === 'enter') {
    _colorB.set(startHex)
  } else {
    _colorB.set(endHex)
  }
  _colorMix.copy(_colorB).lerp(_colorA, e)
  return _colorMix
}

/**
 * Lens, name, beams — scroll only. Camera handled after orbit.update.
 */
export function applyScrollStory(scroll, scene, opts) {
  const { baseline, reducedMotion } = opts
  const progress = reducedMotion ? APEX_T : scroll.progress
  const keys = SCROLL_STORY_KEYFRAMES

  lerpVec3(keys.lens.position.start, baseline.lensPosition, keys.lens.position.end, progress, _pos)
  scene.lens.position.fromArray(_pos)

  lerpVec3(keys.name.position.start, baseline.namePosition, keys.name.position.end, progress, _pos)
  scene.name.position.fromArray(_pos)

  _qApex.fromArray(baseline.lensQuaternion)
  _eulerApex.setFromQuaternion(_qApex, 'XYZ')
  _eulerStart.set(
    _eulerApex.x + keys.lens.rotation.start[0],
    _eulerApex.y + keys.lens.rotation.start[1],
    _eulerApex.z + keys.lens.rotation.start[2],
    'XYZ',
  )
  _eulerEnd.set(
    _eulerApex.x + keys.lens.rotation.end[0],
    _eulerApex.y + keys.lens.rotation.end[1],
    _eulerApex.z + keys.lens.rotation.end[2],
    'XYZ',
  )
  _qStart.setFromEuler(_eulerStart)
  _qEnd.setFromEuler(_eulerEnd)
  const { segment, t } = reducedMotion ? { segment: 'enter', t: 1 } : storyPhase(progress)
  const eased = storyEase(t, segment)
  if (segment === 'enter') {
    _qMix.copy(_qStart).slerp(_qApex, eased)
  } else {
    _qMix.copy(_qApex).slerp(_qEnd, eased)
  }
  scene.lens.quaternion.copy(_qMix)

  const beamMul = lerpScalar(keys.beamBrightness.start, 1, keys.beamBrightness.end, progress)
  const spreadMul = lerpScalar(keys.beamSpread.start, 1, keys.beamSpread.end, progress)
  const { tuning } = scene.beams
  tuning.a.spread = baseline.beamSpread.a * spreadMul
  tuning.b.spread = baseline.beamSpread.b * spreadMul
  tuning.c.spread = baseline.beamSpread.c * spreadMul
  tuning.d.spread = baseline.beamSpread.d * spreadMul

  for (const key of RIBBON_KEYS) {
    scene.beams[key].material.uniforms.uBeamLevel.value = baseline.beamLevels[key] * beamMul
    lerpStoryColor(
      keys.beamColor.start[key],
      baseline.beamColors[key],
      keys.beamColor.end[key],
      progress,
    )
    scene.beams[key].material.uniforms.uColor.value.copy(_colorMix)
  }
}

/**
 * Scale camera distance after OrbitControls so scroll zoom composes with drag-to-look.
 */
export function applyScrollCameraZoom(scroll, scene, opts) {
  const { baseline, reducedMotion } = opts
  const progress = reducedMotion ? APEX_T : scroll.progress
  const zoom = lerpScalar(
    SCROLL_STORY_KEYFRAMES.cameraZoom.start,
    1,
    SCROLL_STORY_KEYFRAMES.cameraZoom.end,
    progress,
  )
  _vec3.copy(scene.camera.position).sub(scene.orbit.target)
  const len = _vec3.length()
  if (len < 1e-6) return
  const desired = baseline.cameraDistance * zoom
  _vec3.multiplyScalar(desired / len)
  scene.camera.position.copy(scene.orbit.target).add(_vec3)
}