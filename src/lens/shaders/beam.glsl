// --- vertex ---
attribute vec3 aCenter;
attribute vec3 aDir;
attribute float aSide;
attribute float aPower;
attribute float aScale;
attribute float aTone;
attribute float aFade;

varying float vSide;
varying float vPower;
varying float vTone;
varying float vFade;
varying vec3 vWorld;

uniform float uWidth;

void main() {
  vec3 toCam = cameraPosition - aCenter;
  vec3 side = cross(aDir, toCam);
  float sideLen = length(side);
  side = sideLen < 1e-4 ? vec3(1.0, 0.0, 0.0) : side / sideLen;
  float scale = max(aScale, 0.05);
  vec3 pos = aCenter + side * aSide * uWidth * scale;
  vSide = aSide;
  vPower = aPower;
  vTone = aTone;
  vFade = aFade;
  vWorld = pos;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}

// --- fragment ---
varying float vSide;
varying float vPower;
varying float vTone;
varying float vFade;
varying vec3 vWorld;

uniform mat4 uInvModel;
uniform float uRadius;
uniform float uAperture;
uniform vec3 uFrontCenter;
uniform vec3 uBackCenter;
uniform float uSharp;
uniform float uGain;
uniform float uBeamLevel;
uniform vec3 uColor;
uniform float uWhiteMix;

void main() {
  float g = exp(-uSharp * vSide * vSide);
  float dense = g * vPower * uGain;
  float hot = dense / (dense + 0.55);
  // One color for the ray. A wide stretch of the core clips toward white.
  vec3 ink = uColor * mix(0.78, 1.0, clamp(vTone, 0.0, 1.0));
  vec3 hotColor = min(mix(ink, vec3(1.0), clamp(uWhiteMix, 0.0, 1.0)), vec3(0.98));
  float clip = smoothstep(0.28, 0.82, hot);
  vec3 color = min(mix(ink, hotColor, clip) * hot, vec3(0.98)) * uBeamLevel;

  // The ribbon stops at the glass. The fade is only long enough to hide the
  // depth cut; the lens shader draws the same line from the surface inward.
  vec3 local = (uInvModel * vec4(vWorld, 1.0)).xyz;
  float radial = length(local.xy);
  float gap = radial - uAperture;
  if (gap < 0.0) {
    float span = max(uRadius * uRadius - radial * radial, 0.0);
    float zFront = uFrontCenter.z - sqrt(span);
    float zBack = uBackCenter.z + sqrt(span);
    if (local.z < zFront) gap = zFront - local.z;
    else if (local.z > zBack) gap = local.z - zBack;
    else gap = 0.0;
  }
  color *= smoothstep(0.0, 0.8, gap);
  color *= smoothstep(0.0, 1.0, vFade);
  gl_FragColor = vec4(color, 1.0);
}
