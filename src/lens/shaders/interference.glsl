uniform sampler2D uTrail;
uniform vec2 uPointer;
uniform vec2 uSwipe;
uniform float uEnergy;
uniform float uTime;
uniform vec2 uResolution;
uniform float uTear;

float interferenceHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// The trail texture is the shape: bright at the pointer, fading along where it was.
// Hold still and the old path expires, so this returns a circle again.
float interferenceMask(vec2 frag) {
  vec2 uv = frag / max(uResolution, vec2(1.0));
  return texture2D(uTrail, uv).r * uEnergy * uTear;
}

float interferenceShift(vec2 frag, float mask) {
  float band = floor(frag.y / 2.0);
  float tick = floor(uTime * 10.0);
  float roll = interferenceHash(vec2(band, tick));
  float gate = smoothstep(0.45, 0.9, roll);
  float signedRoll = interferenceHash(vec2(band, tick + 17.0)) - 0.5;
  float wave = sin(frag.y * 0.35 + uTime * 4.0);
  return (signedRoll * gate * 0.056 + wave * 0.008 + uSwipe.x * 0.008) * mask;
}

vec3 interferenceColor(vec3 color, vec2 frag, float mask) {
  float scan = 0.84 + 0.16 * abs(sin(frag.y * 1.5707963));
  color *= mix(1.0, scan, clamp(mask, 0.0, 1.0));

  float row = floor(frag.y);
  float tick = floor(uTime * 9.0);
  float linePick = interferenceHash(vec2(row, tick));
  float dash = interferenceHash(vec2(floor(frag.x / 3.0), row + tick * 3.0));
  float stripMask = clamp(mask, 0.0, 1.0);
  float stripGrad = pow(smoothstep(0.16, 1.0, stripMask), 2.4);
  float bar = step(0.78, linePick) * step(0.55, dash) * stripGrad;
  float hue = interferenceHash(vec2(row, tick + 5.0));
  vec3 pixel = hue < 0.333
    ? vec3(1.0, 0.0, 0.0)
    : hue < 0.666
      ? vec3(0.0, 1.0, 0.0)
      : vec3(0.0, 0.0, 1.0);
  color = mix(color, pixel, bar * 0.36);

  vec2 size = max(uResolution, vec2(1.0));
  vec2 d = frag / size - uPointer;
  d.x *= size.x / size.y;
  float dist = length(d);
  float core = pow(smoothstep(0.0196, 0.0, dist), 1.3) * uEnergy;
  vec3 hot = mix(vec3(1.0, 0.45, 0.12), vec3(0.55, 0.88, 1.0), smoothstep(0.0168, 0.0, dist));
  color += hot * core * 0.22;

  float fringe = sin(frag.y * 0.9 + uTime * 6.0);
  color.r += max(fringe, 0.0) * mask * 0.12;
  color.b += max(-fringe, 0.0) * mask * 0.16;
  return color;
}
