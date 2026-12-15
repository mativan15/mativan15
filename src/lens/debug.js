// The panel only writes a value after that control is moved. Reading the
// live scene into the widgets does not push anything back.

import { isDebugMode, onDebugMode } from './debug-mode.js'

const STYLE = `
#debug-toggle {
  position: fixed;
  top: max(10px, env(safe-area-inset-top, 0px));
  right: max(12px, env(safe-area-inset-right, 0px));
  z-index: 220;
  pointer-events: auto;
  cursor: auto;
  color: #e6edf4;
  background: rgba(7, 9, 13, 0.88);
  border: 1px solid rgba(230, 237, 244, 0.28);
  border-radius: 6px;
  font: 13px/1 ui-sans-serif, system-ui, sans-serif;
  padding: 6px 10px;
}
#debug-panel {
  position: fixed;
  top: 44px;
  right: max(12px, env(safe-area-inset-right, 0px));
  z-index: 220;
  pointer-events: auto;
  cursor: auto;
  width: min(320px, calc(100vw - 24px));
  max-height: calc(100vh - 56px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: #e6edf4;
  background: rgba(7, 9, 13, 0.94);
  border: 1px solid rgba(230, 237, 244, 0.22);
  border-radius: 8px;
  padding: 0;
  font: 12px/1.35 ui-sans-serif, system-ui, sans-serif;
}
#debug-panel[hidden] { display: none; }
#debug-panel .sheet {
  overflow: auto;
  padding: 8px 12px 14px;
}
#debug-panel header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0;
  padding: 8px 12px;
  cursor: grab;
  user-select: none;
  touch-action: none;
  border-bottom: 1px solid rgba(230, 237, 244, 0.14);
}
#debug-panel.dragging header { cursor: grabbing; }
#debug-panel header span {
  color: #b7c0c9;
  font-size: 11px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
#debug-panel h2 {
  margin: 0;
  font: 600 13px/1.3 ui-sans-serif, system-ui, sans-serif;
}
#debug-panel p.note {
  margin: 0 0 8px;
  color: #b7c0c9;
}
#debug-panel details { margin: 8px 0 0; }
#debug-panel summary {
  cursor: pointer;
  font-weight: 600;
  margin-bottom: 4px;
}
#debug-panel label {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 8px;
  align-items: center;
  margin: 6px 0;
}
#debug-panel label span { grid-column: 1; }
#debug-panel label output {
  grid-column: 2;
  color: #b7c0c9;
  font-variant-numeric: tabular-nums;
}
#debug-panel input[type="range"] { grid-column: 1 / -1; width: 100%; cursor: auto; }
#debug-panel input[type="color"] {
  grid-column: 2;
  width: 36px;
  height: 20px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: auto;
}
#debug-panel button.reset,
#debug-panel button.export {
  margin-top: 10px;
  margin-right: 8px;
  cursor: auto;
  color: #e6edf4;
  background: transparent;
  border: 1px solid rgba(230, 237, 244, 0.28);
  border-radius: 6px;
  padding: 6px 8px;
}
#debug-panel textarea.export {
  display: block;
  width: 100%;
  min-height: 140px;
  margin-top: 8px;
  box-sizing: border-box;
  resize: vertical;
  color: #e6edf4;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(230, 237, 244, 0.22);
  border-radius: 6px;
  padding: 8px;
  font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
`

function hexOf(color) {
  return `#${color.getHexString()}`
}

function format(value, step) {
  if (step >= 1) return String(Math.round(value))
  const places = step < 0.01 ? 3 : 2
  return Number(value).toFixed(places)
}

function round(value, places = 3) {
  const scale = 10 ** places
  return Math.round(value * scale) / scale
}

function colorValue(color) {
  const hex = color.getHexString()
  const packed = Number.parseInt(hex, 16)
  return {
    r: (packed >> 16) & 255,
    g: (packed >> 8) & 255,
    b: packed & 255,
    hex: `#${hex}`,
  }
}

export function mountDebug(ctx) {
  const style = document.createElement('style')
  style.textContent = STYLE
  document.head.appendChild(style)

  const toggle = document.createElement('button')
  toggle.id = 'debug-toggle'
  toggle.type = 'button'
  toggle.textContent = 'Debug'
  const panel = document.createElement('aside')
  panel.id = 'debug-panel'
  panel.hidden = true
  panel.innerHTML = `
    <header>
      <h2>Scene debug</h2>
      <span>Drag</span>
    </header>
    <div class="sheet">
      <p class="note">Moving and tilting the lens, the camera, and the beam stay on the keys under the picture. Nothing here changes the picture until you move that control.</p>
    </div>
  `
  const sheet = panel.querySelector('.sheet')
  const pullers = []

  const hideCursor = (hide) => {
    if (!ctx.cursor) return
    ctx.cursor.style.opacity = hide ? '0' : '1'
  }
  for (const node of [toggle, panel]) {
    node.addEventListener('pointerenter', () => hideCursor(true))
    node.addEventListener('pointerleave', () => {
      if (!drag) hideCursor(false)
    })
  }
  panel.addEventListener('keydown', (event) => event.stopPropagation())

  function section(title, open = false) {
    const details = document.createElement('details')
    if (open) details.open = true
    const summary = document.createElement('summary')
    summary.textContent = title
    details.appendChild(summary)
    sheet.appendChild(details)
    return details
  }

  function slider(parent, label, { min, max, step, get, set }) {
    const row = document.createElement('label')
    const name = document.createElement('span')
    name.textContent = label
    const readout = document.createElement('output')
    const input = document.createElement('input')
    input.type = 'range'
    input.min = String(min)
    input.max = String(max)
    input.step = String(step)
    row.append(name, readout, input)
    parent.appendChild(row)
    const pull = () => {
      if (document.activeElement === input) return
      const value = get()
      input.value = String(value)
      readout.textContent = format(value, step)
    }
    input.addEventListener('input', () => {
      const value = Number(input.value)
      set(value)
      readout.textContent = format(value, step)
    })
    pullers.push(pull)
  }

  function color(parent, label, { get, set }) {
    const row = document.createElement('label')
    const name = document.createElement('span')
    name.textContent = label
    const input = document.createElement('input')
    input.type = 'color'
    row.append(name, input)
    parent.appendChild(row)
    const pull = () => {
      if (document.activeElement === input) return
      input.value = hexOf(get())
    }
    input.addEventListener('input', () => set(input.value))
    pullers.push(pull)
  }

  function check(parent, label, { get, set }) {
    const row = document.createElement('label')
    const name = document.createElement('span')
    name.textContent = label
    const input = document.createElement('input')
    input.type = 'checkbox'
    row.append(name, input)
    parent.appendChild(row)
    const pull = () => {
      input.checked = get()
    }
    input.addEventListener('change', () => set(input.checked))
    pullers.push(pull)
  }

  const glass = lensUniforms(ctx)
  const ribbons = {
    glow: ctx.beams.glow.material.uniforms,
    core: ctx.beams.core.material.uniforms,
    red: ctx.beams.red.material.uniforms,
    deep: ctx.beams.deep.material.uniforms,
  }
  const saved = {
    void: ctx.scene.background.clone(),
    cursor: '#c2c6cb',
    inks: {
      head: ctx.letters.ink.head.clone(),
      gold: ctx.letters.ink.gold.clone(),
      gray: ctx.letters.ink.gray.clone(),
      bg: ctx.letters.ink.bg.clone(),
    },
    beam: {
      core: ribbons.core.uColor.value.clone(),
      red: ribbons.red.uColor.value.clone(),
      deep: ribbons.deep.uColor.value.clone(),
      glow: ribbons.glow.uColor.value.clone(),
    },
    ring: ctx.ring.material.color.clone(),
    lamp: ctx.lamp.material.color.clone(),
    fill: ctx.fill.color.clone(),
    ground: ctx.fill.groundColor.clone(),
    key: ctx.keyLight.color.clone(),
    ribbon: Object.fromEntries(Object.entries(ribbons).map(([name, uniforms]) => [name, {
      width: uniforms.uWidth.value,
      sharp: uniforms.uSharp.value,
      gain: uniforms.uGain.value,
      level: uniforms.uBeamLevel.value,
    }])),
    tuning: {
      a: { ...ctx.beams.tuning.a },
      b: { ...ctx.beams.tuning.b },
      c: { ...ctx.beams.tuning.c },
      d: { ...ctx.beams.tuning.d },
    },
    focus: ctx.beams.tuning.focus,
  }

  const light = section('Illumination', true)
  slider(light, 'Room brightness', { min: 0.2, max: 2.4, step: 0.01, get: () => ctx.state.ambient, set: (v) => { ctx.state.ambient = v } })
  slider(light, 'Glass blur', { min: 0, max: 6, step: 0.01, get: () => ctx.state.blur, set: (v) => { ctx.state.blur = v } })
  slider(light, 'Glass darkening', { min: 0, max: 0.85, step: 0.01, get: () => ctx.state.darken, set: (v) => { ctx.state.darken = v } })
  slider(light, 'Beams inside the glass', { min: 0, max: 1.5, step: 0.01, get: () => glass.uInsideGain.value, set: (v) => { glass.uInsideGain.value = v } })
  slider(light, 'Glass shine', { min: 0, max: 2, step: 0.01, get: () => glass.uShine.value, set: (v) => { glass.uShine.value = v } })
  slider(light, 'Glass tint', { min: 0, max: 3, step: 0.01, get: () => glass.uAbsorb.value, set: (v) => { glass.uAbsorb.value = v } })
  slider(light, 'Focus distance', { min: 1, max: 3, step: 0.01, get: () => ctx.beams.tuning.focus, set: (v) => { ctx.beams.tuning.focus = v } })
  slider(light, 'Fill light', { min: 0, max: 2, step: 0.01, get: () => ctx.fill.intensity, set: (v) => { ctx.fill.intensity = v } })
  slider(light, 'Key light', { min: 0, max: 2, step: 0.01, get: () => ctx.keyLight.intensity, set: (v) => { ctx.keyLight.intensity = v } })
  slider(light, 'Room reflection', { min: 0, max: 2, step: 0.01, get: () => ctx.scene.environmentIntensity, set: (v) => { ctx.scene.environmentIntensity = v } })
  check(light, 'Brass ring', { get: () => ctx.state.ring, set: (v) => { ctx.state.ring = v } })

  const tuning = ctx.beams.tuning
  const together = section('Types A B C together', true)
  const togetherNote = document.createElement('p')
  togetherNote.className = 'note'
  togetherNote.textContent = 'These move the central bundle and the two extra gold strands at the same time. Type D, the glow, is left alone. Each type also has its own controls below.'
  together.appendChild(togetherNote)
  slider(together, 'Brightness', {
    min: 0, max: 2, step: 0.01,
    get: () => ribbons.core.uBeamLevel.value,
    set: (v) => {
      ribbons.core.uBeamLevel.value = v
      ribbons.red.uBeamLevel.value = v
      ribbons.deep.uBeamLevel.value = v
    },
  })
  slider(together, 'Spread', {
    min: 0.4, max: 1.8, step: 0.01,
    get: () => tuning.a.spread,
    set: (v) => {
      tuning.a.spread = v
      tuning.b.spread = v
      tuning.c.spread = v
    },
  })
  slider(together, 'B and C rays', {
    min: 0, max: 5, step: 1,
    get: () => tuning.b.count,
    set: (v) => {
      tuning.b.count = v
      tuning.c.count = v
    },
  })

  const typeControls = (title, key, name, { rays, widthMax, gainMax }) => {
    const block = section(title)
    const uniforms = ribbons[name]
    const spec = tuning[key]
    slider(block, 'Width', { min: 0.05, max: widthMax, step: 0.01, get: () => uniforms.uWidth.value, set: (v) => { uniforms.uWidth.value = v } })
    slider(block, 'Sharpness', { min: 0.2, max: 16, step: 0.01, get: () => uniforms.uSharp.value, set: (v) => { uniforms.uSharp.value = v } })
    slider(block, 'Strength', { min: 0, max: gainMax, step: 0.001, get: () => uniforms.uGain.value, set: (v) => { uniforms.uGain.value = v } })
    slider(block, 'Brightness', { min: 0, max: 2, step: 0.01, get: () => uniforms.uBeamLevel.value, set: (v) => { uniforms.uBeamLevel.value = v } })
    slider(block, 'Rays', { min: rays[0], max: rays[1], step: 1, get: () => spec.count, set: (v) => { spec.count = v } })
    slider(block, 'Spread', { min: 0.4, max: 1.8, step: 0.01, get: () => spec.spread, set: (v) => { spec.spread = v } })
    slider(block, 'Wavelength', { min: 380, max: 780, step: 0.1, get: () => spec.wavelength, set: (v) => { spec.wavelength = v } })
    check(block, 'Reflected ray', { get: () => spec.reflect, set: (v) => { spec.reflect = v } })
    color(block, 'Color', { get: () => uniforms.uColor.value, set: (hex) => uniforms.uColor.value.set(hex) })
  }
  typeControls('Type A', 'a', 'core', { rays: [1, 11], widthMax: 4, gainMax: 2.5 })
  typeControls('Type B · deep gold', 'b', 'red', { rays: [0, 5], widthMax: 4, gainMax: 2.5 })
  typeControls('Type C · pale gold', 'c', 'deep', { rays: [0, 5], widthMax: 4, gainMax: 2.5 })
  typeControls('Type D · glow', 'd', 'glow', { rays: [8, 72], widthMax: 24, gainMax: 0.2 })

  const colors = section('Colors')
  color(colors, 'Void', { get: () => ctx.scene.background, set: (hex) => { ctx.scene.background.set(hex); ctx.renderer.setClearColor(hex, 1) } })
  color(colors, 'Code background', { get: () => ctx.letters.ink.bg, set: (hex) => ctx.letters.ink.bg.set(hex) })
  color(colors, 'Code head', { get: () => ctx.letters.ink.head, set: (hex) => ctx.letters.ink.head.set(hex) })
  color(colors, 'Code gold', { get: () => ctx.letters.ink.gold, set: (hex) => ctx.letters.ink.gold.set(hex) })
  color(colors, 'Code gray', { get: () => ctx.letters.ink.gray, set: (hex) => ctx.letters.ink.gray.set(hex) })
  color(colors, 'Brass ring', { get: () => ctx.ring.material.color, set: (hex) => ctx.ring.material.color.set(hex) })
  color(colors, 'Lamp', { get: () => ctx.lamp.material.color, set: (hex) => ctx.lamp.material.color.set(hex) })
  color(colors, 'Fill sky', { get: () => ctx.fill.color, set: (hex) => ctx.fill.color.set(hex) })
  color(colors, 'Fill ground', { get: () => ctx.fill.groundColor, set: (hex) => ctx.fill.groundColor.set(hex) })
  color(colors, 'Key light', { get: () => ctx.keyLight.color, set: (hex) => ctx.keyLight.color.set(hex) })
  color(colors, 'Cursor', {
    get: () => {
      const raw = getComputedStyle(ctx.cursor).getPropertyValue('--cursor').trim()
      return { getHexString: () => raw.replace('#', '') }
    },
    set: (hex) => ctx.cursor.style.setProperty('--cursor', hex),
  })

  const rain = section('Code wall')
  slider(rain, 'Fall speed', { min: 0.1, max: 3, step: 0.01, get: () => ctx.letters.tuning.speed, set: (v) => { ctx.letters.tuning.speed = v } })
  slider(rain, 'Stream length', { min: 0.3, max: 2.5, step: 0.01, get: () => ctx.letters.tuning.length, set: (v) => { ctx.letters.tuning.length = v } })
  slider(rain, 'Gold cutoff', { min: 0, max: 1, step: 0.01, get: () => ctx.letters.tuning.goldCut, set: (v) => { ctx.letters.tuning.goldCut = v } })

  const tear = section('Pointer tear')
  slider(tear, 'Tear strength', { min: 0, max: 2, step: 0.01, get: () => glass.uTear.value, set: (v) => { glass.uTear.value = v; ctx.letters.material.uniforms.uTear.value = v } })
  slider(tear, 'Trail life (ms)', { min: 80, max: 2000, step: 1, get: () => ctx.pointerField.tuning.life, set: (v) => { ctx.pointerField.tuning.life = v } })
  slider(tear, 'Brush radius', { min: 0.04, max: 0.4, step: 0.001, get: () => ctx.pointerField.tuning.radius, set: (v) => { ctx.pointerField.tuning.radius = v } })

  const view = section('View and ring')
  slider(view, 'Field of view', { min: 20, max: 70, step: 0.1, get: () => ctx.camera.fov, set: (v) => { ctx.camera.fov = v; ctx.camera.updateProjectionMatrix() } })
  slider(view, 'Ring metal', { min: 0, max: 1, step: 0.01, get: () => ctx.ring.material.metalness, set: (v) => { ctx.ring.material.metalness = v } })
  slider(view, 'Ring roughness', { min: 0, max: 1, step: 0.01, get: () => ctx.ring.material.roughness, set: (v) => { ctx.ring.material.roughness = v } })
  slider(view, 'Ring reflection', { min: 0, max: 3, step: 0.01, get: () => ctx.ring.material.envMapIntensity, set: (v) => { ctx.ring.material.envMapIntensity = v } })
  slider(view, 'Warm reflection', { min: 0, max: 2, step: 0.01, get: () => ctx.getWarm(), set: (v) => ctx.applyWarm(v) })

  const resetButton = document.createElement('button')
  resetButton.type = 'button'
  resetButton.className = 'reset'
  resetButton.textContent = 'Reset everything'
  resetButton.addEventListener('click', () => ctx.reset())

  const exportButton = document.createElement('button')
  exportButton.type = 'button'
  exportButton.className = 'export'
  exportButton.textContent = 'Copy values'
  const exportBox = document.createElement('textarea')
  exportBox.className = 'export'
  exportBox.hidden = true
  exportBox.readOnly = true
  exportBox.spellcheck = false

  function beamType(name, key) {
    const uniforms = ribbons[name]
    const spec = tuning[key]
    return {
      width: round(uniforms.uWidth.value, 2),
      sharpness: round(uniforms.uSharp.value, 2),
      strength: round(uniforms.uGain.value, 3),
      brightness: round(uniforms.uBeamLevel.value, 2),
      rays: spec.count | 0,
      spread: round(spec.spread, 2),
      wavelength: round(spec.wavelength, 2),
      reflectedRay: spec.reflect,
      color: colorValue(uniforms.uColor.value),
    }
  }

  function snapshot() {
    return {
      illumination: {
        roomBrightness: round(ctx.state.ambient, 2),
        glassBlur: round(ctx.state.blur, 2),
        glassDarkening: round(ctx.state.darken, 2),
        beamsInsideGlass: round(glass.uInsideGain.value, 2),
        glassShine: round(glass.uShine.value, 2),
        glassTint: round(glass.uAbsorb.value, 2),
        fillLight: round(ctx.fill.intensity, 2),
        keyLight: round(ctx.keyLight.intensity, 2),
        roomReflection: round(ctx.scene.environmentIntensity, 2),
        focusDistance: round(ctx.beams.tuning.focus, 2),
        brassRing: ctx.state.ring,
      },
      beams: {
        a: beamType('core', 'a'),
        b: beamType('red', 'b'),
        c: beamType('deep', 'c'),
        d: beamType('glow', 'd'),
      },
      colors: {
        void: colorValue(ctx.scene.background),
        codeBackground: colorValue(ctx.letters.ink.bg),
        codeHead: colorValue(ctx.letters.ink.head),
        codeGold: colorValue(ctx.letters.ink.gold),
        codeGray: colorValue(ctx.letters.ink.gray),
        brassRing: colorValue(ctx.ring.material.color),
        lamp: colorValue(ctx.lamp.material.color),
        fillSky: colorValue(ctx.fill.color),
        fillGround: colorValue(ctx.fill.groundColor),
        keyLight: colorValue(ctx.keyLight.color),
        cursor: colorValue({
          getHexString: () => getComputedStyle(ctx.cursor).getPropertyValue('--cursor').trim().replace('#', ''),
        }),
      },
      codeWall: {
        fallSpeed: round(ctx.letters.tuning.speed, 2),
        streamLength: round(ctx.letters.tuning.length, 2),
        goldCutoff: round(ctx.letters.tuning.goldCut, 2),
      },
      pointerTear: {
        tearStrength: round(glass.uTear.value, 2),
        trailLifeMs: round(ctx.pointerField.tuning.life, 0),
        brushRadius: round(ctx.pointerField.tuning.radius, 3),
      },
      view: {
        fieldOfView: round(ctx.camera.fov, 1),
        ringMetal: round(ctx.ring.material.metalness, 2),
        ringRoughness: round(ctx.ring.material.roughness, 2),
        ringReflection: round(ctx.ring.material.envMapIntensity, 2),
        warmReflection: round(ctx.getWarm(), 2),
      },
      pose: {
        camera: ctx.camera.position.toArray().map((v) => round(v, 2)),
        target: ctx.orbit?.target?.toArray?.().map((v) => round(v, 2)) ?? null,
        name: ctx.name?.position?.toArray?.().map((v) => round(v, 2)) ?? null,
        lensPosition: ctx.lens.position.toArray().map((v) => round(v, 2)),
        lensQuaternion: ctx.lens.quaternion.toArray().map((v) => round(v, 4)),
        beamDir: ctx.state.beamDir.toArray().map((v) => round(v, 4)),
        beamAnchor: ctx.state.beamAnchor.toArray().map((v) => round(v, 2)),
      },
    }
  }

  exportButton.addEventListener('click', async () => {
    const text = JSON.stringify(snapshot(), null, 2)
    exportBox.hidden = false
    exportBox.value = text
    exportBox.focus()
    exportBox.select()
    try {
      await navigator.clipboard.writeText(text)
      exportButton.textContent = 'Copied'
    } catch {
      exportButton.textContent = 'Select the text below'
    }
    window.setTimeout(() => {
      exportButton.textContent = 'Copy values'
    }, 1600)
  })
  sheet.append(resetButton, exportButton, exportBox)

  const setOpen = (open) => {
    panel.hidden = !open
    toggle.textContent = open ? 'Close debug' : 'Debug'
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
  }
  toggle.addEventListener('click', () => setOpen(panel.hidden))
  window.addEventListener('keydown', (event) => {
    if (event.key !== '`' || event.shiftKey || event.repeat) return
    if (!isDebugMode()) return
    if (event.target instanceof HTMLInputElement) return
    event.preventDefault()
    setOpen(panel.hidden)
  })

  const applyMode = (on) => {
    toggle.hidden = !on
    if (!on) setOpen(false)
  }
  applyMode(isDebugMode())
  onDebugMode(applyMode)

  document.body.append(toggle, panel)

  const posKey = 'lens-debug-window'
  const header = panel.querySelector('header')
  let drag = null

  function place(left, top, remember) {
    const width = panel.offsetWidth || 320
    const maxLeft = Math.max(8, window.innerWidth - width - 8)
    left = Math.min(maxLeft, Math.max(8, left))
    top = Math.min(Math.max(8, window.innerHeight - 40), Math.max(8, top))
    panel.style.left = `${left}px`
    panel.style.top = `${top}px`
    panel.style.right = 'auto'
    panel.style.maxHeight = `${Math.max(120, window.innerHeight - top - 8)}px`
    if (!remember) return
    try {
      sessionStorage.setItem(posKey, JSON.stringify({ left, top }))
    } catch {
      // A private window can refuse storage. The window still moves.
    }
  }

  try {
    const savedPos = JSON.parse(sessionStorage.getItem(posKey) || 'null')
    if (savedPos && Number.isFinite(savedPos.left) && Number.isFinite(savedPos.top)) {
      panel.hidden = false
      place(savedPos.left, savedPos.top, false)
      panel.hidden = true
    }
  } catch {
    // Ignore a bad or blocked saved position and keep the default corner.
  }

  header.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    const rect = panel.getBoundingClientRect()
    drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top }
    panel.classList.add('dragging')
    header.setPointerCapture(event.pointerId)
    hideCursor(true)
    event.preventDefault()
  })
  header.addEventListener('pointermove', (event) => {
    if (!drag) return
    place(event.clientX - drag.dx, event.clientY - drag.dy, false)
  })
  const endDrag = (event) => {
    if (!drag) return
    drag = null
    panel.classList.remove('dragging')
    place(parseFloat(panel.style.left), parseFloat(panel.style.top), true)
    const under = document.elementFromPoint(event.clientX, event.clientY)
    hideCursor(panel.contains(under) || toggle.contains(under))
  }
  header.addEventListener('pointerup', endDrag)
  header.addEventListener('pointercancel', endDrag)
  window.addEventListener('resize', () => {
    if (!panel.style.left) return
    place(parseFloat(panel.style.left), parseFloat(panel.style.top), false)
  })

  return {
    pull() {
      for (const pull of pullers) pull()
    },
    restore() {
      ctx.state.ambient = 1
      ctx.state.blur = 0.45
      ctx.state.darken = 0.15
      ctx.state.ring = true
      ctx.scene.background.copy(saved.void)
      ctx.renderer.setClearColor(saved.void, 1)
      ctx.cursor?.style.removeProperty('--cursor')
      ctx.letters.ink.head.copy(saved.inks.head)
      ctx.letters.ink.gold.copy(saved.inks.gold)
      ctx.letters.ink.gray.copy(saved.inks.gray)
      ctx.letters.ink.bg.copy(saved.inks.bg)
      ribbons.core.uColor.value.copy(saved.beam.core)
      ribbons.red.uColor.value.copy(saved.beam.red)
      ribbons.deep.uColor.value.copy(saved.beam.deep)
      ribbons.glow.uColor.value.copy(saved.beam.glow)
      ctx.ring.material.color.copy(saved.ring)
      ctx.ring.material.metalness = 1
      ctx.ring.material.roughness = 0.22
      ctx.ring.material.envMapIntensity = 1.45
      ctx.lamp.material.color.copy(saved.lamp)
      ctx.fill.color.copy(saved.fill)
      ctx.fill.groundColor.copy(saved.ground)
      ctx.fill.intensity = 0.54
      ctx.keyLight.color.copy(saved.key)
      ctx.keyLight.intensity = 0.79
      ctx.scene.environmentIntensity = 0.72
      glass.uInsideGain.value = 0.57
      glass.uShine.value = 1
      ctx.beams.tuning.focus = saved.focus
      glass.uAbsorb.value = 0.41
      glass.uTear.value = 1
      ctx.letters.material.uniforms.uTear.value = 1
      ctx.letters.tuning.speed = 1
      ctx.letters.tuning.length = 1
      ctx.letters.tuning.goldCut = 0.42
      for (const key of ['a', 'b', 'c', 'd']) Object.assign(ctx.beams.tuning[key], saved.tuning[key])
      ctx.pointerField.tuning.life = 650
      ctx.pointerField.tuning.radius = 0.179
      for (const [name, uniforms] of Object.entries(ribbons)) {
        uniforms.uWidth.value = saved.ribbon[name].width
        uniforms.uSharp.value = saved.ribbon[name].sharp
        uniforms.uGain.value = saved.ribbon[name].gain
        uniforms.uBeamLevel.value = saved.ribbon[name].level
      }
      ctx.camera.fov = 38
      ctx.camera.updateProjectionMatrix()
      ctx.applyWarm(1)
      this.pull()
    },
  }
}

function lensUniforms(ctx) {
  return ctx.lens.material.uniforms
}
