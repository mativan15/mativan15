import * as THREE from 'three'

// Same response as the flat name: a line glows when the beam band sits on it,
// and a tight, strong band glows more than a wide one. Distances are measured
// on the letters themselves, so dragging them out of the bundle turns them down.
const FLOOR = 0.04
const BASE = 0.28
const TIGHT = 0.72

const local = new THREE.Vector3()

export function updateNameLight(name, samples, levelScale = 1) {
  if (!name) return
  const lines = name.userData.lines
  if (!lines?.length) return
  const nameHeight = Math.max(1, name.userData.height)
  const reach2 = (nameHeight * 1.15) * (nameHeight * 1.15)
  const zSigma = nameHeight * 0.9
  const zSigma2 = 2 * zSigma * zSigma

  name.updateMatrixWorld()
  const best = new Map()
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i]
    local.set(sample.x, sample.y, sample.z)
    name.worldToLocal(local)
    const zFall = Math.exp(-(local.z * local.z) / zSigma2)
    if (zFall < 0.05) continue
    const gate = Math.exp(-(local.x * local.x + local.y * local.y) / (2 * reach2)) * zFall
    if (gate < 0.02) continue
    const weight = sample.power * gate
    const held = best.get(sample.rayId)
    if (!held || weight > held.weight) {
      best.set(sample.rayId, { x: local.x, y: local.y, weight })
    }
  }

  let energy = 0
  let xSum = 0
  let ySum = 0
  let weightSum = 0
  for (const hit of best.values()) {
    energy += hit.weight
    xSum += hit.x * hit.weight
    ySum += hit.y * hit.weight
    weightSum += hit.weight
  }

  const midX = weightSum > 0 ? xSum / weightSum : 0
  const midY = weightSum > 0 ? ySum / weightSum : 0
  let spread = nameHeight
  if (weightSum > 0) {
    let variance = 0
    for (const hit of best.values()) {
      const dx = hit.x - midX
      const dy = hit.y - midY
      variance += hit.weight * (dx * dx + dy * dy)
    }
    spread = Math.max(nameHeight * 0.026, Math.sqrt(variance / weightSum))
  }

  const dist = Math.hypot(midX, midY)
  const reachWidth = spread * 0.65 + nameHeight * 0.093
  const reach = Math.exp(-(dist * dist) / (2 * reachWidth * reachWidth))
  const tight = 1 - Math.min(1, spread / (nameHeight * 1.35))
  const enough = Math.min(1, energy / 2.4)
  const strength = Math.min(1, FLOOR + reach * (BASE + TIGHT * tight) * enough)
  const sigma = Math.max(spread * 1.15, nameHeight * 0.42)
  name.userData.beam = strength

  const lit = Math.max(0, levelScale)
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    const fall = Math.exp(-((line.localY - midY) * (line.localY - midY)) / (2 * sigma * sigma))
    const glow = weightSum > 0
      ? Math.min(1, fall * (0.2 + 0.8 * reach) * (0.35 + 0.65 * Math.max(tight, enough))) * lit
      : 0
    line.material.emissiveIntensity = glow * 0.85
    line.glowMaterial.opacity = glow * 0.32
    line.mesh.userData.glow = glow
  }
}
