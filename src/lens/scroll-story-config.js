/**
 * Start / end poses for the hero scroll story. Apex always comes from the
 * live scene baseline at mount (HOME_POSE + tuned defaults).
 */
export const SCROLL_STORY_KEYFRAMES = {
  lens: {
    position: {
      /** X is ignored: the lens stays on the apex X. */
      start: [0, -108, -72],
      end: [0, 108, -72],
    },
    /** Euler offsets removed. Scroll yaw is ±90° around Y in scroll-story.js. */
    rotation: null,
  },
  name: {
    position: {
      /** X is ignored: the name stays on the apex X. Y/Z move upper-left to lower-left. */
      start: [0, 118, 148],
      end: [0, -94, 148],
    },
  },
  /** 1 = the saved home distance. Lower is closer. */
  cameraZoom: {
    start: 1.24,
    apex: 0.89,
    end: 1.24,
  },
  /** Uniform multiplier on all beam ribbon uBeamLevel values. */
  beamBrightness: {
    start: 0.32,
    end: 0.32,
  },
  /** Multiplier on apex beam spread. Apex stays 1; ends are much wider. */
  beamSpread: {
    start: 3.2,
    end: 3.2,
  },
  /**
   * How much each ray is pulled toward white (shader). 0.88 is the tuned apex.
   * Lower at the ends so the start/finish tints read on every ribbon.
   */
  beamWhiteMix: {
    start: 0.22,
    end: 0.22,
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
      glow: '#6eb6ff',
      core: '#ff7ad9',
      red: '#7dffc3',
      deep: '#c9a6ff',
    },
  },
}