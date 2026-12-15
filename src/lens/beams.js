import * as THREE from 'three'
import beamSource from './shaders/beam.glsl?raw'
import { LENS, lensFrame, sellmeier, traceRay } from './optics.js'

const [vertexShader, fragmentShader] = beamSource.split('// --- fragment ---')
const CORE_COUNT = 11
const COLOR_COUNT = 5
const GLOW_COUNT = 72
const GOLD = new THREE.Color('#ffc561')
const GLOW_GOLD = new THREE.Color('#fbd298')

function basis(direction) {
  const dir = direction.clone().normalize()
  const up = Math.abs(dir.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const tangent = new THREE.Vector3().crossVectors(up, dir).normalize()
  const bitangent = new THREE.Vector3().crossVectors(dir, tangent).normalize()
  return { dir, tangent, bitangent }
}

function vogel(i, count, radius) {
  const angle = (i + 0.5) * 2.39996323
  const rad = Math.sqrt((i + 0.5) / count) * radius
  return [Math.cos(angle) * rad, Math.sin(angle) * rad]
}

function unit(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function rayLook(index, kind) {
  const roll = unit(index + 1.3)
  const bright = unit(index + 4.9)
  const tone = unit(index + 8.6)
  const outlier = unit(index + 13.7) < 0.28
  const thin = unit(index + 2.1) < 0.55
  if (kind === 'core') {
    if (outlier) {
      return {
        scale: thin ? 0.14 + roll * 0.2 : 1.85 + roll * 0.85,
        power: thin ? 0.62 + bright * 0.38 : 0.16 + bright * 0.28,
        tone: thin ? 0.55 + tone * 0.45 : tone * 0.4,
      }
    }
    return { scale: 0.55 + roll * 0.85, power: 0.48 + bright * 0.42, tone: 0.28 + tone * 0.5 }
  }
  if (kind === 'glow') {
    if (outlier) {
      return {
        scale: thin ? 0.22 + roll * 0.28 : 1.7 + roll * 0.7,
        power: thin ? 0.45 + bright * 0.4 : 0.12 + bright * 0.22,
        tone,
      }
    }
    return { scale: 0.6 + roll * 0.8, power: 0.32 + bright * 0.45, tone: 0.2 + tone * 0.6 }
  }
  if (kind === 'deep') {
    if (outlier) {
      return {
        scale: thin ? 0.12 + roll * 0.18 : 1.6 + roll * 1.1,
        power: thin ? 0.5 + bright * 0.5 : 0.14 + bright * 0.3,
        tone: tone * 0.45,
      }
    }
    return { scale: 0.4 + roll * 1.05, power: 0.35 + bright * 0.5, tone: 0.15 + tone * 0.45 }
  }
  if (outlier) {
    return {
      scale: thin ? 0.12 + roll * 0.16 : 1.15 + roll * 0.55,
      power: 0.25 + bright * 0.75,
      tone: 0.62 + tone * 0.38,
    }
  }
  return { scale: 0.32 + roll * 0.7, power: 0.4 + bright * 0.45, tone: 0.5 + unit(index + 2.2) * 0.4 }
}

function makeRibbon(maxQuads, width, sharp, gain, color = GOLD) {
  const verts = maxQuads * 6
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('aCenter', new THREE.BufferAttribute(new Float32Array(verts * 3), 3))
  geometry.setAttribute('aDir', new THREE.BufferAttribute(new Float32Array(verts * 3), 3))
  geometry.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(verts), 1))
  geometry.setAttribute('aPower', new THREE.BufferAttribute(new Float32Array(verts), 1))
  geometry.setAttribute('aScale', new THREE.BufferAttribute(new Float32Array(verts), 1))
  geometry.setAttribute('aTone', new THREE.BufferAttribute(new Float32Array(verts), 1))
  geometry.setAttribute('aFade', new THREE.BufferAttribute(new Float32Array(verts), 1))
  for (const attribute of Object.values(geometry.attributes)) {
    attribute.setUsage(THREE.DynamicDrawUsage)
  }
  geometry.setDrawRange(0, 0)

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uWidth: { value: width },
      uSharp: { value: sharp },
      uGain: { value: gain },
      uBeamLevel: { value: 0.8 },
      uColor: { value: color.clone() },
      uWhiteMix: { value: 0.88 },
      uInvModel: { value: new THREE.Matrix4() },
      uRadius: { value: LENS.radius },
      uAperture: { value: LENS.aperture },
      uFrontCenter: { value: new THREE.Vector3(...lensFrame().frontCenter) },
      uBackCenter: { value: new THREE.Vector3(...lensFrame().backCenter) },
    },
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  return { mesh, quads: 0 }
}

function writeQuad(ribbon, a, b, power, scale, tone, fadeA = 1, fadeB = 1) {
  const delta = new THREE.Vector3().subVectors(b, a)
  if (delta.lengthSq() < 1e-4) return
  const fades = ribbon.mesh.geometry.attributes.aFade
  if ((ribbon.quads + 1) * 6 > fades.count) return
  const dir = delta.normalize()
  const centers = ribbon.mesh.geometry.attributes.aCenter
  const dirs = ribbon.mesh.geometry.attributes.aDir
  const sides = ribbon.mesh.geometry.attributes.aSide
  const powers = ribbon.mesh.geometry.attributes.aPower
  const scales = ribbon.mesh.geometry.attributes.aScale
  const tones = ribbon.mesh.geometry.attributes.aTone
  const corners = [
    [a, -1, fadeA],
    [b, -1, fadeB],
    [b, 1, fadeB],
    [a, -1, fadeA],
    [b, 1, fadeB],
    [a, 1, fadeA],
  ]
  let v = ribbon.quads * 6
  for (const [point, side, fade] of corners) {
    centers.setXYZ(v, point.x, point.y, point.z)
    dirs.setXYZ(v, dir.x, dir.y, dir.z)
    sides.setX(v, side)
    powers.setX(v, power)
    scales.setX(v, scale)
    tones.setX(v, tone)
    fades.setX(v, fade)
    v += 1
  }
  ribbon.quads += 1
}

function toWorld(point, matrix, target) {
  return target.set(point[0], point[1], point[2]).applyMatrix4(matrix)
}

const MAX_SEGMENTS = 320

export function createBeams() {
  const glow = makeRibbon(GLOW_COUNT * 6, 12.38, 3.11, 0.048, GLOW_GOLD)
  glow.mesh.material.uniforms.uBeamLevel.value = 1.02
  const core = makeRibbon(CORE_COUNT * 8, 0.72, 7.2, 0.78, GOLD)
  core.mesh.material.uniforms.uBeamLevel.value = 1.27
  const red = makeRibbon(
    COLOR_COUNT * 6,
    1.15,
    5.4,
    0.92,
    new THREE.Color('#ffce6f'),
  )
  red.mesh.material.uniforms.uBeamLevel.value = 1.27
  const deep = makeRibbon(
    COLOR_COUNT * 6,
    0.38,
    11,
    0.7,
    new THREE.Color('#ffefbc'),
  )
  deep.mesh.material.uniforms.uBeamLevel.value = 1.27
  const tuning = {
    a: { count: CORE_COUNT, spread: 1, wavelength: 450, reflect: true },
    b: { count: COLOR_COUNT, spread: 1, wavelength: 656.3, reflect: false },
    c: { count: COLOR_COUNT, spread: 1, wavelength: 405, reflect: false },
    d: { count: GLOW_COUNT, spread: 1.3, wavelength: 529.3, reflect: false },
    focus: 1.57,
  }
  const inverse = new THREE.Matrix4()
  const localOrigin = new THREE.Vector3()
  const localDir = new THREE.Vector3()
  const worldA = new THREE.Vector3()
  const worldB = new THREE.Vector3()

  // One row per beam segment. The glass shader reads this so a sightline
  // through the lens can meet the same rays the air quads draw.
  const fieldData = new Float32Array(MAX_SEGMENTS * 32)
  const fieldTexture = new THREE.DataTexture(fieldData, 8, MAX_SEGMENTS, THREE.RGBAFormat, THREE.FloatType)
  fieldTexture.magFilter = THREE.NearestFilter
  fieldTexture.minFilter = THREE.NearestFilter
  fieldTexture.wrapS = THREE.ClampToEdgeWrapping
  fieldTexture.wrapT = THREE.ClampToEdgeWrapping
  fieldTexture.generateMipmaps = false
  fieldTexture.colorSpace = THREE.NoColorSpace
  fieldTexture.flipY = false
  fieldTexture.needsUpdate = true
  const field = { texture: fieldTexture, count: 0 }
  const lightSamples = []

  function noteSegment(a, b, power, rayId, steps) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      lightSamples.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        power,
        rayId,
      })
    }
  }

  const varied = new THREE.Color()

  function tinted(base, tone) {
    const scale = 0.78 + 0.22 * tone
    varied.setRGB(base.r * scale, base.g * scale, base.b * scale)
    return varied
  }

  function pushSegment(ribbon, a, b, power, rayId, scale, tone) {
    if (field.count >= MAX_SEGMENTS) return
    if (b.distanceToSquared(a) < 1e-6) return
    const uniforms = ribbon.mesh.material.uniforms
    const color = tinted(uniforms.uColor.value, tone)
    const o = field.count * 32
    fieldData[o] = a.x
    fieldData[o + 1] = a.y
    fieldData[o + 2] = a.z
    fieldData[o + 3] = power
    fieldData[o + 4] = b.x
    fieldData[o + 5] = b.y
    fieldData[o + 6] = b.z
    fieldData[o + 7] = uniforms.uWidth.value * scale
    fieldData[o + 8] = color.r
    fieldData[o + 9] = color.g
    fieldData[o + 10] = color.b
    fieldData[o + 11] = uniforms.uSharp.value
    fieldData[o + 12] = color.r
    fieldData[o + 13] = color.g
    fieldData[o + 14] = color.b
    fieldData[o + 15] = uniforms.uGain.value
    fieldData[o + 16] = rayId
    fieldData[o + 17] = uniforms.uBeamLevel.value
    field.count += 1
  }

  function traceWorld(lens, origin, direction, ior) {
    inverse.copy(lens.matrixWorld).invert()
    localOrigin.copy(origin).applyMatrix4(inverse)
    localDir.copy(direction).transformDirection(inverse)
    return traceRay(
      [localOrigin.x, localOrigin.y, localOrigin.z],
      [localDir.x, localDir.y, localDir.z],
      ior,
      LENS,
      tuning.focus,
    )
  }

  function addRay(ribbon, lens, origin, direction, withReflection, ior, rayId, look) {
    const result = traceWorld(lens, origin, direction, ior)
    const { scale, tone } = look
    const paint = (a, b, power) => {
      const strength = power * look.power
      writeQuad(ribbon, a, b, strength, scale, tone)
      pushSegment(ribbon, a, b, strength, rayId, scale, tone)
      noteSegment(a, b, strength, rayId, 6)
    }
    const far = origin.clone().addScaledVector(direction, 320)
    const farEnd = origin.clone().addScaledVector(direction, 640)
    const back = origin.clone().addScaledVector(direction, -150)
    if (!result.hit || !result.entry) {
      writeQuad(ribbon, back, origin, 0.55 * look.power, scale, tone, 0, 1)
      paint(origin, far, 0.55)
      writeQuad(ribbon, far, farEnd, 0.55 * look.power, scale, tone, 1, 0)
      return
    }
    const entry = toWorld(result.entry, lens.matrixWorld, worldA).clone()
    // Carry the drawn segment a fraction of a millimetre past the surface so the
    // glass depth cuts it off exactly on the glass, instead of a pixel early.
    const contact = entry.clone().addScaledVector(direction, 0.35)
    writeQuad(ribbon, back, origin, look.power, scale, tone, 0, 1)
    if (!result.transmit) {
      writeQuad(ribbon, origin, contact, look.power, scale, tone)
      pushSegment(ribbon, origin, entry, look.power, rayId, scale, tone)
      return
    }
    const exit = toWorld(result.exit, lens.matrixWorld, worldB).clone()
    const leave = new THREE.Vector3(...result.transmit).transformDirection(lens.matrixWorld)
    const after = exit.clone().addScaledVector(leave, 170)
    const afterEnd = exit.clone().addScaledVector(leave, 340)
    writeQuad(ribbon, origin, contact, look.power, scale, tone)
    paint(entry, exit, result.transmitPower)
    paint(exit, after, result.transmitPower)
    writeQuad(ribbon, after, afterEnd, result.transmitPower * look.power, scale, tone, 1, 0)
    if (withReflection && result.reflect) {
      const bounce = new THREE.Vector3(...result.reflect).transformDirection(lens.matrixWorld)
      const reflected = entry.clone().addScaledVector(bounce, 70)
      const reflectedEnd = entry.clone().addScaledVector(bounce, 140)
      writeQuad(ribbon, entry, reflected, result.fresnelEntry * look.power, scale, tone)
      writeQuad(ribbon, reflected, reflectedEnd, result.fresnelEntry * look.power, scale, tone, 1, 0)
    }
  }

  function update(lens, beamDir, beamAnchor) {
    lens.updateMatrixWorld()
    const { dir, tangent, bitangent } = basis(beamDir)
    for (const ribbon of [glow, core, red, deep]) ribbon.quads = 0
    field.count = 0
    lightSamples.length = 0

    let rayId = 0
    const launch = (ox, oy, ribbon, reflection, ior, kind) => {
      const origin = beamAnchor
        .clone()
        .addScaledVector(tangent, ox)
        .addScaledVector(bitangent, oy)
        .addScaledVector(dir, -150)
      addRay(ribbon, lens, origin, dir, reflection, ior, rayId, rayLook(rayId, kind))
      rayId += 1
    }

    const countA = Math.max(0, Math.min(CORE_COUNT, tuning.a.count | 0))
    for (let i = 0; i < countA; i++) {
      const y = (i - (countA - 1) / 2) * 3.6 * tuning.a.spread
      launch(0, y, core, tuning.a.reflect, sellmeier(tuning.a.wavelength), 'core')
    }
    const redHeights = [-12.6, -5.4, 1.8, 9, 16.2]
    const deepHeights = [-16.2, -9, -1.8, 5.4, 12.6]
    const countB = Math.max(0, Math.min(redHeights.length, tuning.b.count | 0))
    for (let i = 0; i < countB; i++) {
      launch(0, redHeights[i] * tuning.b.spread, red, tuning.b.reflect, sellmeier(tuning.b.wavelength), 'deep')
    }
    const countC = Math.max(0, Math.min(deepHeights.length, tuning.c.count | 0))
    for (let i = 0; i < countC; i++) {
      launch(0, deepHeights[i] * tuning.c.spread, deep, tuning.c.reflect, sellmeier(tuning.c.wavelength), 'pale')
    }
    const countD = Math.max(0, Math.min(GLOW_COUNT, tuning.d.count | 0))
    for (let i = 0; i < countD; i++) {
      const [x, y] = vogel(i, countD, LENS.aperture * 0.96 * tuning.d.spread)
      launch(x, y, glow, tuning.d.reflect, sellmeier(tuning.d.wavelength), 'glow')
    }

    for (const ribbon of [glow, core, red, deep]) {
      const geometry = ribbon.mesh.geometry
      geometry.setDrawRange(0, ribbon.quads * 6)
      geometry.attributes.aCenter.needsUpdate = true
      geometry.attributes.aDir.needsUpdate = true
      geometry.attributes.aSide.needsUpdate = true
      geometry.attributes.aPower.needsUpdate = true
      geometry.attributes.aScale.needsUpdate = true
      geometry.attributes.aTone.needsUpdate = true
      geometry.attributes.aFade.needsUpdate = true
    }
    fieldTexture.needsUpdate = true
  }

  return { glow: glow.mesh, core: core.mesh, red: red.mesh, deep: deep.mesh, update, field, tuning, lightSamples }
}
