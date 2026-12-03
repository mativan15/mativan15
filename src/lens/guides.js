import * as THREE from 'three'

// A modeling-program lattice. Each cube edge is 100 scene units, the same
// unit the glass is built in. The lines stay faint so the beams stay the subject.
const CELL = 100
const EXTENT = 400

const GRID = 0x6e7d8a
const AXIS = {
  x: '#8a5a52',
  y: '#5d7a64',
  z: '#5d7388',
}

function latticePositions() {
  const positions = []
  const coords = []
  for (let value = -EXTENT; value <= EXTENT; value += CELL) coords.push(value)
  const push = (ax, ay, az, bx, by, bz) => {
    positions.push(ax, ay, az, bx, by, bz)
  }
  for (const y of coords) {
    for (const z of coords) {
      if (y === 0 && z === 0) continue
      push(-EXTENT, y, z, EXTENT, y, z)
    }
  }
  for (const x of coords) {
    for (const z of coords) {
      if (x === 0 && z === 0) continue
      push(x, -EXTENT, z, x, EXTENT, z)
    }
  }
  for (const x of coords) {
    for (const y of coords) {
      if (x === 0 && y === 0) continue
      push(x, y, -EXTENT, x, y, EXTENT)
    }
  }
  return positions
}

function quiet(object) {
  object.raycast = () => {}
  return object
}

function makeLabel(text, color, position, screenScale) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.font = '600 64px ui-sans-serif, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 8
  ctx.strokeStyle = 'rgba(7, 9, 13, 0.85)'
  ctx.strokeText(text, 128, 68)
  ctx.fillStyle = color
  ctx.fillText(text, 128, 68)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  const sprite = new THREE.Sprite(material)
  sprite.position.copy(position)
  sprite.onBeforeRender = (_renderer, _scene, camera) => {
    const height = Math.max(3.5, camera.position.distanceTo(sprite.position) * screenScale)
    sprite.scale.set(height * 2, height, 1)
  }
  return quiet(sprite)
}

export function createGuides() {
  const group = new THREE.Group()
  group.name = 'guides'

  const gridGeometry = new THREE.BufferGeometry()
  gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(latticePositions(), 3))
  const grid = new THREE.LineSegments(
    gridGeometry,
    new THREE.LineBasicMaterial({
      color: GRID,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      toneMapped: false,
    }),
  )

  const axisGeometry = new THREE.BufferGeometry()
  axisGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        -EXTENT, 0, 0, EXTENT, 0, 0,
        0, -EXTENT, 0, 0, EXTENT, 0,
        0, 0, -EXTENT, 0, 0, EXTENT,
      ],
      3,
    ),
  )
  axisGeometry.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      [
        ...new THREE.Color(AXIS.x).toArray(), ...new THREE.Color(AXIS.x).toArray(),
        ...new THREE.Color(AXIS.y).toArray(), ...new THREE.Color(AXIS.y).toArray(),
        ...new THREE.Color(AXIS.z).toArray(), ...new THREE.Color(AXIS.z).toArray(),
      ],
      3,
    ),
  )
  const axes = new THREE.LineSegments(
    axisGeometry,
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      toneMapped: false,
    }),
  )

  const nameScale = 0.022
  const distanceScale = 0.014
  const labels = [
    makeLabel('X', AXIS.x, new THREE.Vector3(78, 14, 0), nameScale),
    makeLabel('Y', AXIS.y, new THREE.Vector3(14, 36, 0), nameScale),
    makeLabel('Z', AXIS.z, new THREE.Vector3(0, 14, 78), nameScale),
  ]
  for (let value = -EXTENT; value <= EXTENT; value += CELL) {
    const text = String(value)
    if (value !== 0) {
      labels.push(makeLabel(text, AXIS.x, new THREE.Vector3(value, -14, 0), distanceScale))
      labels.push(makeLabel(text, AXIS.y, new THREE.Vector3(-14, value, 0), distanceScale))
    }
    labels.push(makeLabel(value === 0 ? '0' : text, value === 0 ? '#9aa6b2' : AXIS.z, new THREE.Vector3(0, -14, value), distanceScale))
  }
  group.add(quiet(grid), quiet(axes), ...labels)
  group.raycast = () => {}
  return group
}
