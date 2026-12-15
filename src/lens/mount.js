import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createLetterPlane, PLANE_X } from './letters.js'
import { createLens } from './lens.js'
import { createBeams } from './beams.js'
import { createStudio } from './studio.js'
import { bindControls } from './controls.js'
import { bindPointerField } from './interference.js'
import { createName } from './name.js'
import { updateNameLight } from './name-light.js'
import { HOME_POSE, applyHomePose } from './home-pose.js'
import { bindHeroScrollDrive } from './scroll-drive.js'
import { applyScrollCameraZoom, applyScrollStory, captureApexBaseline } from './scroll-story.js'
import { isDebugMode, onDebugMode } from './debug-mode.js'

/**
 * @param {{
 *   app: HTMLElement;
 *   cursor?: HTMLElement | null;
 *   glass?: HTMLElement | null;
 *   host: HTMLElement;
 *   reducedMotion?: boolean;
 *   onScrollTrackResize?: () => void;
 * }} roots
 */
const noopDebugPanel = {
  pull() {},
  restore() {},
}

export async function mountLensScene(roots) {
  const { app, cursor, glass, host, reducedMotion = false, onScrollTrackResize } = roots
  const width = () => Math.max(1, host.clientWidth)
  const height = () => Math.max(1, host.clientHeight)

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(width(), height())
  renderer.setClearColor(0x07090d, 1)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  app.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x07090d)

  const camera = new THREE.PerspectiveCamera(38, width() / height(), 0.5, 8000)
  camera.position.fromArray(HOME_POSE.camera)

  const orbit = new OrbitControls(camera, renderer.domElement)
  orbit.target.fromArray(HOME_POSE.target)
  orbit.enableDamping = true
  orbit.dampingFactor = 0.08
  orbit.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.PAN,
  }
  orbit.enableZoom = false
  orbit.enablePan = isDebugMode()
  onDebugMode((on) => {
    orbit.enablePan = on
  })
  orbit.update()

  const studio = createStudio()
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromEquirectangular(studio).texture
  scene.environmentIntensity = 0.72
  pmrem.dispose()

  const fill = new THREE.HemisphereLight(0xb7c6d6, 0x1a1612, 0.54)
  const key = new THREE.DirectionalLight(0xfff1dc, 0.79)
  key.position.set(50, 110, -40)
  scene.add(fill, key)

  const letters = createLetterPlane()
  letters.atlas.anisotropy = renderer.capabilities.getMaxAnisotropy()
  const lens = createLens(letters.texture, studio)
  const lensUniforms = lens.material.uniforms
  lensUniforms.uAtlas.value = letters.atlas
  lensUniforms.uGlyphs.value = letters.glyphs
  lensUniforms.uColumns.value = letters.columns
  lensUniforms.uGrid.value = letters.grid
  lensUniforms.uGlyphCount.value = letters.glyphCount
  lensUniforms.uInkHead.value = letters.ink.head
  lensUniforms.uInkGold.value = letters.ink.gold
  lensUniforms.uInkGray.value = letters.ink.gray
  lensUniforms.uInkBg.value = letters.ink.bg
  const beams = createBeams()
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(20.95, 0.9, 18, 96),
    new THREE.MeshStandardMaterial({
      color: 0xb8893d,
      metalness: 1,
      roughness: 0.22,
      envMapIntensity: 1.45,
    }),
  )
  ring.userData.kind = 'lens'
  lens.frustumCulled = false
  ring.frustumCulled = false
  lens.add(ring)
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xb9dcff }),
  )
  lamp.userData.kind = 'lamp'
  lamp.visible = false
  lamp.raycast = () => {}

  const name = createName(camera, renderer.domElement)
  name.frustumCulled = false
  name.traverse((node) => {
    node.frustumCulled = false
  })
  scene.add(letters.mesh, lens, lamp, name, beams.glow, beams.core, beams.red, beams.deep)
  lens.material.uniforms.uBeamField.value = beams.field.texture

  const state = {
    beamDir: new THREE.Vector3(0, 0, 1),
    beamAnchor: new THREE.Vector3(0, 0, 0),
    ambient: 1,
    blur: 0.45,
    darken: 0.15,
    ring: true,
  }

  applyHomePose({ camera, orbit, name, viewportHeight: height() })
  orbit.saveState()

  const scrollStoryBaseline = captureApexBaseline({ camera, orbit, lens, name, beams })

  const initial = {
    lensPosition: lens.position.clone(),
    lensQuaternion: lens.quaternion.clone(),
    namePosition: name.position.clone(),
    beamDir: state.beamDir.clone(),
    beamAnchor: state.beamAnchor.clone(),
    cameraPosition: camera.position.clone(),
    target: orbit.target.clone(),
  }

  const look = { warm: 1 }
  let customEnvironment = null
  const originalEnvironment = scene.environment
  function applyWarm(value) {
    if (value === look.warm) return
    look.warm = value
    studio.userData.repaint(value)
    if (value === 1) {
      if (customEnvironment) {
        scene.environment = originalEnvironment
        customEnvironment.dispose()
        customEnvironment = null
      }
      return
    }
    const generator = new THREE.PMREMGenerator(renderer)
    const next = generator.fromEquirectangular(studio).texture
    generator.dispose()
    if (customEnvironment) customEnvironment.dispose()
    customEnvironment = next
    scene.environment = next
  }

  let panel = noopDebugPanel
  function reset() {
    lens.position.copy(initial.lensPosition)
    lens.quaternion.copy(initial.lensQuaternion)
    name.position.copy(initial.namePosition)
    state.beamDir.copy(initial.beamDir)
    state.beamAnchor.copy(initial.beamAnchor)
    state.ambient = 1
    state.blur = 0.45
    state.darken = 0.15
    state.ring = true
    camera.position.copy(initial.cameraPosition)
    orbit.target.copy(initial.target)
    orbit._sphericalDelta.set(0, 0, 0)
    orbit._panOffset.set(0, 0, 0)
    orbit._scale = 1
    orbit.update()
    panel?.restore()
  }

  const pointerField = bindPointerField(renderer.domElement)
  if (import.meta.env.DEV) {
    const { mountDebug } = await import('./debug.js')
    panel = mountDebug({
      state,
      letters,
      beams,
      lens,
      name,
      orbit,
      ring,
      lamp,
      fill,
      keyLight: key,
      camera,
      scene,
      renderer,
      cursor: cursor ?? null,
      pointerField,
      getWarm: () => look.warm,
      applyWarm,
      reset,
    })
  }
  const resolution = new THREE.Vector2()
  const viewProjection = new THREE.Matrix4()

  const controls = bindControls({
    canvas: renderer.domElement,
    camera,
    orbit,
    lens,
    lamp,
    name,
    state,
    allowCameraTranslate: isDebugMode,
  })

  const clock = new THREE.Clock()
  const inverse = new THREE.Matrix4()
  let running = true
  let frameId = 0

  const scrollSection = host.closest('.lens-hero-scroll') ?? host
  const scrollDrive = bindHeroScrollDrive(scrollSection)

  function resize() {
    const w = width()
    const h = height()
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
    onScrollTrackResize?.()
    scrollDrive.refresh()
  }

  const resizeObserver = new ResizeObserver(() => resize())
  resizeObserver.observe(host)
  const scrollStoryScene = {
    camera,
    orbit,
    lens,
    name,
    beams,
  }
  const scrollStoryOpts = { baseline: scrollStoryBaseline, reducedMotion }

  function frame() {
    if (!running) return
    const dt = Math.min(0.05, clock.getDelta())
    controls.update(dt)
    scrollDrive.refresh()
    applyScrollStory(scrollDrive, scrollStoryScene, scrollStoryOpts)
    orbit.update()
    applyScrollCameraZoom(scrollDrive, scrollStoryScene, scrollStoryOpts)
    const wallLimit = PLANE_X + 8
    if (camera.position.x < wallLimit) {
      camera.position.x = wallLimit
      camera.lookAt(orbit.target)
    }

    lamp.position.copy(state.beamAnchor).addScaledVector(state.beamDir, -95)
    beams.update(lens, state.beamDir, state.beamAnchor)
    updateNameLight(name, beams.lightSamples, beams.levelScale ?? 1)

    lens.updateMatrixWorld()
    inverse.copy(lens.matrixWorld).invert()
    const uniforms = lens.material.uniforms
    uniforms.uInvModel.value.copy(inverse)
    for (const mesh of [beams.glow, beams.core, beams.red, beams.deep]) {
      mesh.material.uniforms.uInvModel.value.copy(inverse)
    }
    uniforms.uAmbient.value = state.ambient
    uniforms.uBeamDir.value.copy(state.beamDir)
    uniforms.uBeamAnchor.value.copy(state.beamAnchor)
    uniforms.uBlur.value = state.blur
    uniforms.uDarken.value = state.darken
    uniforms.uFocus.value = beams.tuning.focus
    const glowLook = beams.glow.material.uniforms
    uniforms.uBeamLevel.value = glowLook.uBeamLevel.value
    uniforms.uHazeColor.value.copy(glowLook.uColor.value)
    uniforms.uBeamCount.value = beams.field.count
    letters.update(dt)
    letters.material.uniforms.uAmbient.value = state.ambient
    const field = pointerField.update(dt)
    renderer.getDrawingBufferSize(resolution)
    const elapsed = clock.elapsedTime
    const wall = letters.material.uniforms
    const glassUniforms = lens.material.uniforms
    for (const slot of [wall, glassUniforms]) {
      slot.uTrail.value = pointerField.texture
      slot.uPointer.value.set(field.x, field.y)
      slot.uSwipe.value.set(field.swipeX, field.swipeY)
      slot.uEnergy.value = field.energy
      slot.uTime.value = elapsed
      slot.uResolution.value.copy(resolution)
    }
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    glassUniforms.uViewProjection.value.copy(viewProjection)
    ring.visible = state.ring
    panel.pull()
    if (glass) {
      glass.textContent = `Through the glass: blur ${state.blur.toFixed(2)} · darkening ${Math.round(state.darken * 100)}% · ring ${state.ring ? 'on' : 'off'}`
    }

    renderer.render(scene, camera)
    frameId = requestAnimationFrame(frame)
  }

  frameId = requestAnimationFrame(frame)

  const visibilityObserver = new IntersectionObserver(
    (entries) => {
      if (host.clientHeight < 8) return
      const entry = entries[0]
      if (!entry) return
      const visible = entry.isIntersecting && entry.intersectionRatio > 0.01
      if (visible && !running) {
        running = true
        clock.getDelta()
        frameId = requestAnimationFrame(frame)
        return
      }
      if (!visible && running) {
        const rect = host.getBoundingClientRect()
        const offscreen = rect.bottom <= 0 || rect.top >= window.innerHeight
        if (!offscreen) return
        running = false
        cancelAnimationFrame(frameId)
      }
    },
    { threshold: [0, 0.05, 0.1] },
  )
  visibilityObserver.observe(host)

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      running = false
      cancelAnimationFrame(frameId)
    } else if (host.getBoundingClientRect().bottom > 0 && host.getBoundingClientRect().top < window.innerHeight) {
      running = true
      clock.getDelta()
      frameId = requestAnimationFrame(frame)
    }
  })

  return {
    scrollDrive,
    destroy() {
      running = false
      cancelAnimationFrame(frameId)
      resizeObserver.disconnect()
      visibilityObserver.disconnect()
      scrollDrive.dispose()
      orbit.dispose()
      renderer.dispose()
      app.removeChild(renderer.domElement)
    },
  }
}