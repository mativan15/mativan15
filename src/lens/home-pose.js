// Camera looks along −X. Gaze stays level: camera and target share Y and Z.
// The name sits on its own Y. `CAMERA_DOWN_PX` drops that gaze on screen.
export const CAMERA_DOWN_PX = 50

export const HOME_POSE = {
  camera: [168.37, 12, 53.38],
  target: [-11.63, 12, 53.38],
  name: [0, 0, 94],
}

/** World-unit drop that reads as `pixels` at `distance` from the target. */
export function worldUnitsForPixels(pixels, distance, fovDeg, viewportHeight) {
  const span = 2 * distance * Math.tan((fovDeg * Math.PI) / 360)
  return (pixels / Math.max(1, viewportHeight)) * span
}

export function applyHomePose({ camera, orbit, name, viewportHeight }, pose = HOME_POSE) {
  camera.position.fromArray(pose.camera)
  orbit.target.fromArray(pose.target)
  const distance = camera.position.distanceTo(orbit.target)
  const down = worldUnitsForPixels(
    CAMERA_DOWN_PX,
    distance,
    camera.fov,
    viewportHeight || (typeof window !== 'undefined' ? window.innerHeight : 900),
  )
  camera.position.y -= down
  orbit.target.y -= down
  name.position.fromArray(pose.name)
  orbit.update()
}