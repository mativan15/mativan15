// Camera looks along −X; target shares Y with the name (name sits farther on +Z).
export const HOME_POSE = {
  camera: [168.37, 12, 53.38],
  target: [-11.63, 12, 53.38],
  name: [0, 12, 94],
}

export function applyHomePose({ camera, orbit, name }, pose = HOME_POSE) {
  camera.position.fromArray(pose.camera)
  orbit.target.fromArray(pose.target)
  name.position.fromArray(pose.name)
  orbit.update()
}