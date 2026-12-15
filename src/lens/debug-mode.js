const KEY = 'mativan15-debug-mode'
const DEV = import.meta.env.DEV

function fromUrl() {
  const params = new URLSearchParams(window.location.search)
  return params.get('debug') === '1' || params.get('debug') === 'visual' || window.location.hash === '#debug'
}

function fromSession() {
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

let enabled = DEV && (fromUrl() || fromSession())
const listeners = new Set()

export function isDebugMode() {
  return DEV && enabled
}

export function setDebugMode(next) {
  if (!DEV) return
  enabled = Boolean(next)
  try {
    if (enabled) sessionStorage.setItem(KEY, '1')
    else sessionStorage.removeItem(KEY)
  } catch {
    // A private window can refuse storage. This visit still switches.
  }
  for (const listener of listeners) listener(enabled)
}

export function onDebugMode(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

if (DEV) {
  window.addEventListener('keydown', (event) => {
    if (event.key !== '`' || !event.shiftKey || event.repeat) return
    const target = event.target
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
    event.preventDefault()
    setDebugMode(!enabled)
  })
}