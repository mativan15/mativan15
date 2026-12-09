/**
 * Start / end poses for the hero scroll story. Apex always comes from the
 * live scene baseline at mount (HOME_POSE + tuned defaults).
 */
export const SCROLL_STORY_KEYFRAMES = {
  lens: {
    position: {
      start: [118, -108, -72],
      end: [118, 108, -72],
    },
    /** Euler XYZ radians added on top of apex orientation at start/end. */
    rotation: {
      start: [0.42, -0.62, 0.15],
      end: [-0.42, -0.62, -0.15],
    },
  },
  name: {
    position: {
      /** View-left (+Z), upper / lower (±Y); camera looks −X. */
      start: [-42, 118, 148],
      end: [-42, -94, 148],
    },
  },
  /** 1 = apex camera distance; larger = zoomed out. */
  cameraZoom: {
    start: 1.24,
    end: 1.24,
  },
  /** Uniform multiplier on all beam ribbon uBeamLevel values. */
  beamBrightness: {
    start: 0.32,
    end: 0.32,
  },
  /** Multiplier on apex beam spread (debug slider max ~1.8). */
  beamSpread: {
    start: 1.85,
    end: 1.85,
  },
  /** Ribbon tints at start/end; apex uses captured scene colors. */
  beamColor: {
    start: {
      glow: '#8ec5ff',
      core: '#ff8a9e',
      red: '#b8ffd9',
      deep: '#f0b0ff',
    },
    end: {
      glow: '#ffd78a',
      core: '#7ec8ff',
      red: '#ffcda8',
      deep: '#a8ffe8',
    },
  },
}