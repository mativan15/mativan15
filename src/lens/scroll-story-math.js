export const APEX_T = 0.5

export function smoothstep(t) {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/** Fast at start of enter, slow as values settle at apex. */
export function easeEnter(t) {
  const x = Math.min(1, Math.max(0, t))
  return 1 - (1 - x) ** 3
}

/** Slow leaving apex, faster toward the finish pose. */
export function easeExit(t) {
  const x = Math.min(1, Math.max(0, t))
  return x ** 3
}

/**
 * @param {number} t 0..1 within enter or exit segment
 * @param {'enter' | 'exit'} segment
 */
export function storyEase(t, segment) {
  return segment === 'enter' ? easeEnter(t) : easeExit(t)
}

/**
 * @param {number} progress 0..1 along hero scroll track
 * @param {number} [apexT]
 * @returns {{ segment: 'enter' | 'exit', t: number }}
 */
export function storyPhase(progress, apexT = APEX_T) {
  const p = Math.min(1, Math.max(0, progress))
  if (p <= apexT) {
    return { segment: 'enter', t: p / apexT }
  }
  return { segment: 'exit', t: (p - apexT) / (1 - apexT) }
}

/**
 * @param {number} start
 * @param {number} apex
 * @param {number} end
 * @param {number} progress
 * @param {(t: number) => number} [ease]
 */
export function lerpScalar(start, apex, end, progress, ease) {
  const { segment, t } = storyPhase(progress)
  const e = ease ? ease(t, segment) : storyEase(t, segment)
  if (segment === 'enter') return start + (apex - start) * e
  return apex + (end - apex) * e
}

/**
 * @param {number[]} start
 * @param {number[]} apex
 * @param {number[]} end
 * @param {number} progress
 * @param {number[]} out length 3
 * @param {(t: number) => number} [ease]
 */
export function lerpVec3(start, apex, end, progress, out, ease) {
  out[0] = lerpScalar(start[0], apex[0], end[0], progress, ease)
  out[1] = lerpScalar(start[1], apex[1], end[1], progress, ease)
  out[2] = lerpScalar(start[2], apex[2], end[2], progress, ease)
  return out
}