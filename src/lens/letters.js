import * as THREE from 'three'
import interferenceSource from './shaders/interference.glsl?raw'

// The lens and the lamp stay on the Z axis. This wall is the ZY plane (constant X),
// set back on the far side so the glass and the beam sit in front of it.
export const PLANE_X = -24
export const PLANE_Z_CENTER = 30
export const PLANE_SIZE = new THREE.Vector2(760, 460)

// One field across the whole wall. The glass shader uses the same grid.
export const BACKGROUND_REPEAT = new THREE.Vector2(1, 1)

const GLYPHS = [
  'fn', '0x', '=>', '->', '/>', '{', '}', '(', ')', '[', ']',
  ';', '=', '*', '#', '/', '&', '+', '<', '>', '%', '!=', '==',
  '&&', '::', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
]

// Four times the previous count, so each symbol is a quarter of the size.
const COLS = 240
const ROWS = 160
const BOX = 128
const PAD = 10

const RAIN_GLSL = `
uniform sampler2D uAtlas;
uniform sampler2D uGlyphs;
uniform sampler2D uColumns;
uniform vec2 uGrid;
uniform float uGlyphCount;
uniform float uAmbient;
uniform vec3 uInkHead;
uniform vec3 uInkGold;
uniform vec3 uInkGray;
uniform vec3 uInkBg;

vec3 sampleRain(vec2 uv) {
  vec2 cell = fract(vec2(uv.x * uGrid.x, (1.0 - uv.y) * uGrid.y));
  float col = floor(uv.x * uGrid.x);
  float row = floor((1.0 - uv.y) * uGrid.y);
  vec2 lookup = vec2((col + 0.5) / uGrid.x, (row + 0.5) / uGrid.y);
  float index = floor(texture2D(uGlyphs, lookup).r * 255.0 + 0.5);
  vec4 column = texture2D(uColumns, vec2(lookup.x, 0.5));
  float d1 = column.r - row;
  float d2 = column.a - row;
  float fade = 0.0;
  if (d1 >= 0.0 && d1 <= column.g) fade = max(fade, pow(clamp(1.0 - d1 / column.g, 0.0, 1.0), 1.15));
  if (d2 >= 0.0 && d2 <= column.g) fade = max(fade, pow(clamp(1.0 - d2 / column.g, 0.0, 1.0), 1.15));
  if (fade <= 0.0) return uInkBg;
  float inset = ${PAD.toFixed(1)} / ${BOX.toFixed(1)};
  vec2 inner = mix(vec2(inset), vec2(1.0 - inset), cell);
  vec2 atlasUv = vec2((index + inner.x) / uGlyphCount, inner.y);
  vec2 gridUv = vec2(uv.x * uGrid.x, (1.0 - uv.y) * uGrid.y);
  float lod = 0.5 * log2(max(dot(dFdx(gridUv), dFdx(gridUv)), dot(dFdy(gridUv), dFdy(gridUv))));
  float mask = textureLod(uAtlas, atlasUv, clamp(lod, 0.0, 5.0)).r;
  float gutter = smoothstep(0.0, 0.06, min(min(cell.x, 1.0 - cell.x), min(cell.y, 1.0 - cell.y)));
  mask *= gutter;
  bool lead = (d1 >= 0.0 && d1 < 1.0) || (d2 >= 0.0 && d2 < 1.0);
  vec3 ink = lead ? uInkHead : (column.b > 0.5 ? uInkGold : uInkGray);
  return mix(uInkBg, ink, mask * fade);
}
`

function glyphIndex() {
  return (Math.random() * GLYPHS.length) | 0
}

function makeColumn(rows) {
  return {
    head: Math.random() * rows,
    head2: Math.random() * rows,
    speed: 8 + Math.random() * 22.4,
    length: 18 + ((Math.random() * 22) | 0),
    gold: Math.random() > 0.42 ? 1 : 0,
    lastRow: -1,
    lastRow2: -1,
  }
}

function ink(hex) {
  return new THREE.Color(hex)
}

export function createLetterPlane() {
  const atlasCanvas = document.createElement('canvas')
  atlasCanvas.width = GLYPHS.length * BOX
  atlasCanvas.height = BOX
  const atlasCtx = atlasCanvas.getContext('2d')
  atlasCtx.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height)
  atlasCtx.fillStyle = '#ffffff'
  atlasCtx.font = '600 56px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  atlasCtx.textAlign = 'center'
  atlasCtx.textBaseline = 'middle'
  for (let i = 0; i < GLYPHS.length; i++) {
    atlasCtx.fillText(GLYPHS[i], i * BOX + BOX / 2, BOX / 2)
  }

  const atlas = new THREE.CanvasTexture(atlasCanvas)
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.wrapS = THREE.ClampToEdgeWrapping
  atlas.wrapT = THREE.ClampToEdgeWrapping
  atlas.generateMipmaps = true
  atlas.minFilter = THREE.LinearMipmapLinearFilter
  atlas.magFilter = THREE.LinearFilter
  atlas.anisotropy = 16
  atlas.needsUpdate = true

  const glyphData = new Uint8Array(COLS * ROWS * 4)
  const glyphs = new THREE.DataTexture(glyphData, COLS, ROWS, THREE.RGBAFormat, THREE.UnsignedByteType)
  glyphs.magFilter = THREE.NearestFilter
  glyphs.minFilter = THREE.NearestFilter
  glyphs.wrapS = THREE.ClampToEdgeWrapping
  glyphs.wrapT = THREE.ClampToEdgeWrapping
  glyphs.generateMipmaps = false
  glyphs.colorSpace = THREE.NoColorSpace
  glyphs.flipY = false
  glyphs.needsUpdate = true

  const columnData = new Float32Array(COLS * 4)
  const columnsTex = new THREE.DataTexture(columnData, COLS, 1, THREE.RGBAFormat, THREE.FloatType)
  columnsTex.magFilter = THREE.NearestFilter
  columnsTex.minFilter = THREE.NearestFilter
  columnsTex.wrapS = THREE.ClampToEdgeWrapping
  columnsTex.wrapT = THREE.ClampToEdgeWrapping
  columnsTex.generateMipmaps = false
  columnsTex.colorSpace = THREE.NoColorSpace
  columnsTex.flipY = false
  columnsTex.needsUpdate = true

  const tuning = { speed: 1, length: 1, goldCut: 0.42 }
  const columns = []
  for (let c = 0; c < COLS; c++) {
    columns.push(makeColumn(ROWS))
    for (let r = 0; r < ROWS; r++) glyphData[(r * COLS + c) * 4] = glyphIndex()
  }

  const uniforms = {
    uAtlas: { value: atlas },
    uGlyphs: { value: glyphs },
    uColumns: { value: columnsTex },
    uGrid: { value: new THREE.Vector2(COLS, ROWS) },
    uGlyphCount: { value: GLYPHS.length },
    uAmbient: { value: 1 },
    uInkHead: { value: ink('#fff4dc') },
    uInkGold: { value: ink('#b1843e') },
    uInkGray: { value: ink('#7e7b76') },
    uInkBg: { value: ink('#07090d') },
    uPointer: { value: new THREE.Vector2(0.5, 0.5) },
    uSwipe: { value: new THREE.Vector2() },
    uEnergy: { value: 0 },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTrail: { value: null },
    uTear: { value: 1 },
  }

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    transparent: true,
    toneMapped: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      ${RAIN_GLSL}
      ${interferenceSource}
      void main() {
        vec2 frag = gl_FragCoord.xy;
        float mask = interferenceMask(frag);
        vec3 color = sampleRain(vUv);
        if (mask > 0.01) {
          float shift = interferenceShift(frag, mask);
          color = vec3(
            sampleRain(vUv + vec2(shift, 0.0)).r,
            sampleRain(vUv + vec2(shift * 0.2, 0.0)).g,
            sampleRain(vUv - vec2(shift * 0.75, 0.0)).b
          );
          color = interferenceColor(color, frag, mask);
        }
        vec2 fromMid = abs(vUv - 0.5) * 2.0;
        float side = smoothstep(1.0, 0.46, max(fromMid.x, fromMid.y));
        float corner = smoothstep(1.25, 0.62, length(fromMid));
        float edgeFade = side * corner;
        color = mix(uInkBg, color, edgeFade);
        if (edgeFade < 0.01) discard;
        gl_FragColor = vec4(color * uAmbient, edgeFade);
      }
    `,
  })

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PLANE_SIZE.x, PLANE_SIZE.y), material)
  mesh.position.set(PLANE_X, 0, PLANE_Z_CENTER)
  mesh.rotation.y = Math.PI / 2
  mesh.userData.kind = 'wall'

  function update(dt) {
    const step = Math.min(0.05, dt)
    for (let c = 0; c < COLS; c++) {
      const column = columns[c]
      const advance = (key, lastKey) => {
        column[key] += column.speed * step * tuning.speed
        const row = Math.floor(column[key])
        if (row !== column[lastKey] && row >= 0 && row < ROWS) {
          glyphData[(row * COLS + c) * 4] = glyphIndex()
          glyphData[(row * COLS + c) * 4 + 1] = column.gold ? 255 : 0
          column[lastKey] = row
        }
        if (column[key] - column.length * tuning.length > ROWS) {
          column[key] = -Math.random() * 6
          column[lastKey] = -1
          if (key === 'head') {
            column.speed = 8 + Math.random() * 22.4
            column.length = 18 + ((Math.random() * 22) | 0)
            column.gold = Math.random() > tuning.goldCut ? 1 : 0
          }
        }
      }
      advance('head', 'lastRow')
      advance('head2', 'lastRow2')
      const o = c * 4
      columnData[o] = column.head
      columnData[o + 1] = column.length
      columnData[o + 2] = column.gold
      columnData[o + 3] = column.head2
    }
    glyphs.needsUpdate = true
    columnsTex.needsUpdate = true
  }

  for (let i = 0; i < 40; i++) update(1 / 40)

  return {
    mesh,
    texture: atlas,
    material,
    update,
    atlas,
    glyphs,
    columns: columnsTex,
    grid: uniforms.uGrid.value,
    glyphCount: GLYPHS.length,
    tuning,
    ink: {
      head: uniforms.uInkHead.value,
      gold: uniforms.uInkGold.value,
      gray: uniforms.uInkGray.value,
      bg: uniforms.uInkBg.value,
    },
  }
}

export { RAIN_GLSL }
