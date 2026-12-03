import * as THREE from 'three'

// The mark sits on the pointer. Older positions stay behind it and fade,
// so a moving hand leaves a trail. Hold still and that memory expires,
// leaving a circle. The glyph distortion itself is unchanged.

export const TRAIL_LIFE = 650
export const BRUSH_RADIUS = 0.1785

// Strength is 1 at the pointer and 0 at the existing bubble edge.
// Age eats that same curve, so the rim dies first and the center lasts.
function strength(distNorm, ageMs, radius = BRUSH_RADIUS, life = TRAIL_LIFE) {
  if (distNorm >= radius) return 0
  const spatial = (1 - distNorm / radius) ** 2
  const ageT = Math.min(1, Math.max(0, ageMs / life))
  return Math.max(0, spatial - ageT)
}

export function brushStrength(distNorm, ageMs) {
  return strength(distNorm, ageMs)
}

export function visibleRadius(ageMs) {
  let radius = 0
  for (let i = 0; i <= 48; i++) {
    const dist = (i / 48) * BRUSH_RADIUS
    if (brushStrength(dist, ageMs) > 0.04) radius = dist
  }
  return radius
}

export function createPointerState() {
  return {
    targetX: 0.5,
    targetY: 0.5,
    swipeX: 0,
    swipeY: 0,
    energy: 0,
    hovering: false,
    lastTime: null,
    points: [],
  }
}

export function notePointer(state, x, y, timeMs) {
  if (state.lastTime != null && state.hovering) {
    const dt = Math.max(0.008, (timeMs - state.lastTime) / 1000)
    const vx = (x - state.targetX) / dt
    const vy = (y - state.targetY) / dt
    state.swipeX = state.swipeX * 0.35 + vx * 0.65
    state.swipeY = state.swipeY * 0.35 + vy * 0.65
  }
  const last = state.points[state.points.length - 1]
  if (!last || Math.hypot(x - last.x, y - last.y) > 0.008) {
    state.points.push({ x, y, t: timeMs })
    if (state.points.length > 80) state.points.shift()
  }
  state.targetX = x
  state.targetY = y
  state.lastTime = timeMs
  state.hovering = true
}

export function stepPointer(state, dt, reduceMotion, now, life = TRAIL_LIFE) {
  const step = Math.min(0.05, Math.max(0.0001, dt || 0.016))
  if (reduceMotion) {
    state.energy = 0
    state.swipeX = 0
    state.swipeY = 0
    state.points.length = 0
    return state
  }

  state.swipeX *= Math.pow(0.9, step * 60)
  state.swipeY *= Math.pow(0.9, step * 60)

  const wanted = state.hovering ? 1 : 0
  const blend = 1 - Math.pow(wanted > state.energy ? 1e-18 : 0.14, step)
  state.energy += (wanted - state.energy) * blend

  const cutoff = now - life
  state.points = state.points.filter((point) => point.t >= cutoff)
  return state
}

function stamp(ctx, x, y, width, height, ageMs, radius, life) {
  if (strength(0, ageMs, radius, life) <= 0.02) return
  const px = x * width
  const py = (1 - y) * height
  const reach = height * radius
  const ink = ctx.createRadialGradient(px, py, 0, px, py, reach)
  for (let i = 0; i <= 12; i++) {
    const stop = i / 12
    const level = Math.round(strength(stop * radius, ageMs, radius, life) * 255)
    ink.addColorStop(stop, `rgb(${level},${level},${level})`)
  }
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.arc(px, py, reach, 0, Math.PI * 2)
  ctx.fill()
}

function paintTrail(ctx, picture, state, now, radius, life) {
  const width = picture.width
  const height = picture.height
  ctx.clearRect(0, 0, width, height)
  ctx.globalCompositeOperation = 'lighten'
  const points = state.points
  for (let i = 0; i < points.length; i++) {
    const point = points[i]
    const next = i + 1 < points.length
      ? points[i + 1]
      : { x: state.targetX, y: state.targetY, t: now }
    const span = Math.hypot(next.x - point.x, next.y - point.y)
    const steps = Math.max(1, Math.ceil(span / 0.012))
    for (let step = 0; step < steps; step++) {
      const t = step / steps
      const age = now - (point.t + (next.t - point.t) * t)
      stamp(
        ctx,
        point.x + (next.x - point.x) * t,
        point.y + (next.y - point.y) * t,
        width,
        height,
        age,
        radius,
        life,
      )
    }
  }
  if (state.hovering) stamp(ctx, state.targetX, state.targetY, width, height, 0, radius, life)
}

export function bindPointerField(canvas) {
  const tuning = { life: TRAIL_LIFE, radius: BRUSH_RADIUS }
  const state = createPointerState()
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  const picture = document.createElement('canvas')
  picture.width = 320
  picture.height = 180
  const ctx = picture.getContext('2d')
  const texture = new THREE.CanvasTexture(picture)
  texture.colorSpace = THREE.NoColorSpace
  texture.premultiplyAlpha = false
  texture.flipY = true
  texture.generateMipmaps = false
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter

  const place = (event) => {
    const rect = canvas.getBoundingClientRect()
    const x = (event.clientX - rect.left) / Math.max(1, rect.width)
    const y = 1 - (event.clientY - rect.top) / Math.max(1, rect.height)
    notePointer(state, x, y, performance.now())
  }

  canvas.addEventListener('pointermove', place)
  canvas.addEventListener('pointerdown', place)
  canvas.addEventListener('pointerleave', () => {
    state.hovering = false
  })

  return {
    texture,
    tuning,
    update(dt) {
      const now = performance.now()
      const width = Math.max(2, canvas.clientWidth)
      const height = Math.max(2, canvas.clientHeight)
      const nextWidth = Math.min(1600, Math.max(2, Math.round(width)))
      const nextHeight = Math.max(2, Math.round(nextWidth * height / width))
      if (picture.width !== nextWidth || picture.height !== nextHeight) {
        picture.width = nextWidth
        picture.height = nextHeight
      }
      stepPointer(state, dt, reduce.matches, now, tuning.life)
      paintTrail(ctx, picture, state, now, tuning.radius, tuning.life)
      texture.needsUpdate = true
      return {
        x: state.targetX,
        y: state.targetY,
        swipeX: state.swipeX,
        swipeY: state.swipeY,
        energy: state.energy,
      }
    },
  }
}
