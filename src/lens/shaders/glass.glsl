// --- vertex ---
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vRadius;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vRadius = length(position.xy);
  gl_Position = projectionMatrix * viewMatrix * world;
}

// --- fragment ---
uniform mat4 uInvModel;
uniform sampler2D uLetters;
uniform sampler2D uAtlas;
uniform sampler2D uGlyphs;
uniform sampler2D uColumns;
uniform vec2 uGrid;
uniform float uGlyphCount;
uniform vec3 uInkHead;
uniform vec3 uInkGold;
uniform vec3 uInkGray;
uniform vec3 uInkBg;
uniform float uPlaneX;
uniform float uPlaneZCenter;
uniform vec2 uPlaneSize;
uniform vec2 uRepeat;
uniform vec3 uIor;
uniform float uFocus;
uniform float uRadius;
uniform float uAperture;
uniform vec3 uFrontCenter;
uniform vec3 uBackCenter;
uniform float uAmbient;
uniform vec3 uBeamDir;
uniform float uBlur;
uniform float uDarken;
uniform float uBeamLevel;
uniform float uInsideGain;
uniform float uShine;
uniform float uAbsorb;
uniform vec3 uHazeColor;
uniform vec3 uBeamAnchor;
uniform sampler2D uStudio;
uniform sampler2D uBeamField;
uniform int uBeamCount;
uniform mat4 modelMatrix;
uniform mat4 uViewProjection;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vRadius;

// INTERFERENCE

float fresnelDielectric(float cosi, float n1, float n2) {
  float c = clamp(cosi, 0.0, 1.0);
  float ratio = n1 / n2;
  float sin2t = ratio * ratio * (1.0 - c * c);
  if (sin2t >= 1.0) return 1.0;
  float cost = sqrt(1.0 - sin2t);
  float rs = (n1 * c - n2 * cost) / (n1 * c + n2 * cost);
  float rp = (n1 * cost - n2 * c) / (n1 * cost + n2 * c);
  return 0.5 * (rs * rs + rp * rp);
}

vec2 sphereTs(vec3 ro, vec3 rd, vec3 center) {
  vec3 oc = ro - center;
  float halfB = dot(oc, rd);
  float cc = dot(oc, oc) - uRadius * uRadius;
  float disc = halfB * halfB - cc;
  if (disc < 0.0) return vec2(1e9, 1e9);
  float s = sqrt(disc);
  return vec2(-halfB - s, -halfB + s);
}

bool onCap(vec3 p, vec3 center, float faceSign) {
  vec3 rel = p - center;
  // A fraction of a millimetre of slack keeps oblique view rays from popping off the rim.
  if (length(rel.xy) > uAperture + 0.75) return false;
  return faceSign < 0.0 ? rel.z < 0.0 : rel.z > 0.0;
}

bool nearestCap(vec3 ro, vec3 rd, float tmin, out float bestT, out vec3 bestP, out vec3 bestOut) {
  bestT = 1e8;
  bestP = vec3(0.0);
  bestOut = vec3(0.0, 0.0, 1.0);
  bool found = false;
  for (int face = 0; face < 2; face++) {
    vec3 center = face == 0 ? uFrontCenter : uBackCenter;
    float faceSign = face == 0 ? -1.0 : 1.0;
    vec2 ts = sphereTs(ro, rd, center);
    for (int k = 0; k < 2; k++) {
      float t = k == 0 ? ts.x : ts.y;
      if (t <= tmin || t >= bestT) continue;
      vec3 p = ro + rd * t;
      if (!onCap(p, center, faceSign)) continue;
      bestT = t;
      bestP = p;
      bestOut = normalize(p - center);
      found = true;
    }
  }
  return found;
}

bool traceLens(
  vec3 ro,
  vec3 rd,
  float n,
  out vec3 entryPos,
  out vec3 exitPos,
  out vec3 transmit,
  out vec3 bounce,
  out float path,
  out float power,
  out float reflectAmount,
  out float fresnelExit,
  out vec3 innerReflect
) {
  float t;
  vec3 p;
  vec3 outward;
  entryPos = ro;
  exitPos = ro;
  transmit = vec3(0.0);
  bounce = rd;
  path = 0.0;
  power = 0.0;
  reflectAmount = 0.0;
  fresnelExit = 0.0;
  innerReflect = rd;
  if (!nearestCap(ro, rd, 1e-4, t, p, outward)) return false;
  entryPos = p;

  bool fromOutside = dot(rd, outward) < 0.0;
  vec3 nEntry = fromOutside ? outward : -outward;
  float nInc = fromOutside ? 1.0 : n;
  float nTra = fromOutside ? n : 1.0;
  float cosi = clamp(-dot(rd, nEntry), 0.0, 1.0);
  reflectAmount = fresnelDielectric(cosi, nInc, nTra);
  bounce = reflect(rd, nEntry);

  float nBend = 1.0 + (n - 1.0) / max(uFocus, 0.2);
  vec3 inside = refract(rd, nEntry, fromOutside ? 1.0 / nBend : nBend);
  if (dot(inside, inside) < 1e-8) return true;

  float t2;
  vec3 p2;
  vec3 outward2;
  if (!nearestCap(p, inside, 1e-3, t2, p2, outward2)) return true;

  // The ray did cross the glass, even when it reflects at the far face.
  // Keep that far point so the beams along the crossing can still be seen.
  exitPos = p2;
  path = length(p2 - p);

  vec3 nExit = -outward2;
  float cosi2 = clamp(-dot(inside, nExit), 0.0, 1.0);
  float reflectExit = fresnelDielectric(cosi2, n, 1.0);
  fresnelExit = reflectExit;
  innerReflect = reflect(inside, nExit);
  vec3 leaving = refract(inside, nExit, nBend);
  if (dot(leaving, leaving) < 1e-8) {
    fresnelExit = 1.0;
    return true;
  }

  transmit = leaving;
  power = (1.0 - reflectAmount) * (1.0 - reflectExit);
  return true;
}

vec3 sampleStudio(vec3 dir) {
  vec3 d = normalize(dir);
  float u = atan(d.z, d.x) * 0.15915494 + 0.5;
  float v = asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5;
  return texture2D(uStudio, vec2(u, v)).rgb;
}

vec3 sampleStudioSoft(vec3 dir) {
  vec3 d = normalize(dir);
  vec3 side = cross(d, vec3(0.0, 1.0, 0.0));
  if (dot(side, side) < 1e-6) side = vec3(1.0, 0.0, 0.0);
  side = normalize(side);
  vec3 up = normalize(cross(side, d));
  float spread = 0.04;
  vec3 sum = sampleStudio(d);
  sum += sampleStudio(normalize(d + side * spread));
  sum += sampleStudio(normalize(d - side * spread));
  sum += sampleStudio(normalize(d + up * spread));
  sum += sampleStudio(normalize(d - up * spread));
  return sum * 0.2;
}

vec3 roomAlong(vec3 dir) {
  vec3 d = normalize(dir);
  vec3 room = sampleStudioSoft(d);
  // A broad, dim warm ceiling. Grazing glass picks it up; face-on glass barely does.
  room += vec3(0.06, 0.03, 0.008) * smoothstep(-0.15, 0.8, d.y);
  float lamp = pow(clamp(dot(d, normalize(-uBeamDir)), 0.0, 1.0), 36.0);
  return room + vec3(1.0, 0.74, 0.32) * lamp * 0.55;
}

vec3 sampleRain(vec2 uv) {
  vec2 cell = fract(vec2(uv.x * uGrid.x, (1.0 - uv.y) * uGrid.y));
  float col = floor(uv.x * uGrid.x);
  float row = floor((1.0 - uv.y) * uGrid.y);
  vec2 lookup = vec2((col + 0.5) / uGrid.x, (row + 0.5) / uGrid.y);
  float index = floor(texture2D(uGlyphs, lookup).r * 255.0 + 0.5);
  vec4 column = texture2D(uColumns, vec2(lookup.x, 0.5));
  float d1 = column.r - row;
  float d2 = column.a - row;
  float fade = 0.0;
  if (d1 >= 0.0 && d1 <= column.g) fade = max(fade, pow(clamp(1.0 - d1 / column.g, 0.0, 1.0), 1.15));
  if (d2 >= 0.0 && d2 <= column.g) fade = max(fade, pow(clamp(1.0 - d2 / column.g, 0.0, 1.0), 1.15));
  if (fade <= 0.0) return uInkBg;
  float inset = 10.0 / 128.0;
  vec2 inner = mix(vec2(inset), vec2(1.0 - inset), cell);
  vec2 atlasUv = vec2((index + inner.x) / uGlyphCount, inner.y);
  vec2 gridUv = vec2(uv.x * uGrid.x, (1.0 - uv.y) * uGrid.y);
  float lod = 0.5 * log2(max(dot(dFdx(gridUv), dFdx(gridUv)), dot(dFdy(gridUv), dFdy(gridUv))));
  float mask = textureLod(uAtlas, atlasUv, clamp(lod, 0.0, 5.0)).r;
  float gutter = smoothstep(0.0, 0.06, min(min(cell.x, 1.0 - cell.x), min(cell.y, 1.0 - cell.y)));
  mask *= gutter;
  bool lead = (d1 >= 0.0 && d1 < 1.0) || (d2 >= 0.0 && d2 < 1.0);
  vec3 ink = lead ? uInkHead : (column.b > 0.5 ? uInkGold : uInkGray);
  return mix(uInkBg, ink, mask * fade);
}

vec3 affectedBackground(vec2 uv, vec3 hit) {
  vec4 clip = uViewProjection * vec4(hit, 1.0);
  vec2 frag = (clip.xy / max(clip.w, 1e-4) * 0.5 + 0.5) * uResolution;
  float trailMask = interferenceMask(frag);
  vec3 color = sampleRain(uv);
  if (trailMask > 0.01) {
    float shift = interferenceShift(frag, trailMask);
    color = vec3(
      sampleRain(uv + vec2(shift, 0.0)).r,
      sampleRain(uv + vec2(shift * 0.2, 0.0)).g,
      sampleRain(uv - vec2(shift * 0.75, 0.0)).b
    );
    color = interferenceColor(color, frag, trailMask);
  }
  return color * uAmbient;
}

vec3 sampleWall(vec3 worldRo, vec3 worldRd) {
  vec3 dark = vec3(0.012, 0.015, 0.02);
  if (abs(worldRd.x) < 1e-4) return dark;
  float t = (uPlaneX - worldRo.x) / worldRd.x;
  if (t <= 0.0) return dark;
  vec3 hit = worldRo + worldRd * t;
  // The wall is rotated 90° about Y, so its width runs along Z and its height along Y.
  float localX = uPlaneZCenter - hit.z;
  vec2 uv = vec2(localX / uPlaneSize.x + 0.5, hit.y / uPlaneSize.y + 0.5);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return dark;
  vec2 fromMid = abs(uv - 0.5) * 2.0;
  float side = smoothstep(1.0, 0.46, max(fromMid.x, fromMid.y));
  float corner = smoothstep(1.25, 0.62, length(fromMid));
  return mix(dark, affectedBackground(uv, hit), side * corner);
}

vec3 worldPoint(vec3 localPoint) {
  return (modelMatrix * vec4(localPoint, 1.0)).xyz;
}

vec3 worldDirection(vec3 localPoint, vec3 localDir) {
  if (dot(localDir, localDir) < 1e-8) return vec3(0.0, 0.0, 1.0);
  return normalize(worldPoint(localPoint + localDir) - worldPoint(localPoint));
}

// Closest distance between two finite segments. The sightline is one segment,
// a drawn beam is the other, so a ray inside or beyond the glass is found
// exactly where the two lines pass, not by stepping along the ray.
float segmentDistance(vec3 p0, vec3 p1, vec3 q0, vec3 q1, out float along) {
  vec3 u = p1 - p0;
  vec3 v = q1 - q0;
  vec3 w = p0 - q0;
  float a = dot(u, u);
  float b = dot(u, v);
  float c = dot(v, v);
  float d = dot(u, w);
  float e = dot(v, w);
  float D = a * c - b * b;
  float sN;
  float sD = D;
  float tN;
  float tD = D;
  if (D < 1e-4) {
    sN = 0.0;
    sD = 1.0;
    tN = e;
    tD = c;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sN < 0.0) {
      sN = 0.0;
      tN = e;
      tD = c;
    } else if (sN > sD) {
      sN = sD;
      tN = e + b;
      tD = c;
    }
  }
  if (tN < 0.0) {
    tN = 0.0;
    if (-d < 0.0) sN = 0.0;
    else if (-d > a) sN = sD;
    else {
      sN = -d;
      sD = a;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-d + b < 0.0) sN = 0.0;
    else if (-d + b > a) sN = sD;
    else {
      sN = -d + b;
      sD = a;
    }
  }
  float sc = abs(sD) < 1e-6 ? 0.0 : sN / sD;
  float tc = abs(tD) < 1e-6 ? 0.0 : tN / tD;
  along = clamp(sc, 0.0, 1.0);
  return length(w + u * sc - v * tc);
}

vec4 beamTexel(int segment, int column) {
  return texture2D(uBeamField, vec2((float(column) + 0.5) / 8.0, (float(segment) + 0.5) / 320.0));
}

vec3 beamShade(float dist, float power, float width, float sharp, float gain, vec3 color, float level) {
  float span = max(width, 0.05) * (1.0 + uBlur * 0.25);
  float side = dist / span;
  float dense = exp(-sharp * side * side) * power * gain;
  float hot = clamp(dense / (dense + 0.55), 0.0, 1.0);
  // The bright core is the same hue, clipped toward white across more of the line.
  vec3 hotColor = min(mix(color, vec3(1.0), 0.88), vec3(0.98));
  float clip = smoothstep(0.28, 0.82, hot);
  return min(mix(color, hotColor, clip) * hot, vec3(0.98)) * level;
}

float sightReach(vec3 ro, vec3 rd) {
  if (abs(rd.x) < 1e-4) return 240.0;
  float t = (uPlaneX - ro.x) / rd.x;
  if (t < 1.0) return 240.0;
  return min(t, 240.0);
}

// `enter`/`leave` is the bent path through the glass, `beyond` continues after
// it. `straight0`/`straight1` is the same view ray clipped to the two faces,
// so a line meets the beam in the air instead of stopping short of the surface.
vec3 beamsAlong(vec3 enter, vec3 leave, vec3 beyond, vec3 straight0, vec3 straight1) {
  vec3 sharp = vec3(0.0);
  vec3 soft = vec3(0.0);
  int current = -1;
  float best = 1e9;
  float bestInGlass = 0.0;
  float bestPower = 0.0;
  float bestWidth = 1.0;
  float bestSharp = 1.0;
  float bestGain = 0.0;
  float bestLevel = 1.0;
  vec3 bestColor = vec3(0.0);

  for (int i = 0; i < 321; i++) {
    bool live = i < uBeamCount && i < 320;
    int id = -1;
    float dist = 1e9;
    float inGlass = 0.0;
    float power = 0.0;
    float width = 1.0;
    float sharpK = 1.0;
    float gain = 0.0;
    float level = 1.0;
    vec3 color = vec3(0.0);
    if (live) {
      vec4 a = beamTexel(i, 0);
      vec4 b = beamTexel(i, 1);
      vec4 c = beamTexel(i, 2);
      vec4 wh = beamTexel(i, 3);
      vec4 extra = beamTexel(i, 4);
      id = int(extra.r + 0.5);
      level = extra.g;
      gain = wh.w;
      // Gain below 0.2 is the fill fan. Those rays become one halo below.
      if (gain >= 0.2) {
        float alongIn;
        float alongOut;
        float alongStraight;
        float dIn = segmentDistance(enter, leave, a.xyz, b.xyz, alongIn);
        float dStraight = segmentDistance(straight0, straight1, a.xyz, b.xyz, alongStraight);
        float dGlass = min(dIn, dStraight);
        // A zero-length tail means the ray never left the glass, so there is no air piece.
        float dAir = 1e9;
        if (distance(leave, beyond) > 1e-3) dAir = segmentDistance(leave, beyond, a.xyz, b.xyz, alongOut);
        dist = min(dGlass, dAir);
        inGlass = dGlass <= dAir ? 1.0 : 0.0;
        power = a.w;
        width = b.w;
        sharpK = c.w;
        color = c.rgb;
      }
    }
    if (current >= 0 && (!live || id != current)) {
      if (best < 1e8 && bestGain >= 0.2) {
        vec3 core = beamShade(best, bestPower, bestWidth, bestSharp, bestGain, bestColor, bestLevel);
        float wide = max(bestWidth * 4.0, 9.0);
        vec3 halo = beamShade(best, bestPower, wide, 0.9, bestGain * 0.35, bestColor, bestLevel);
        // The piece travelling through the glass is a little quieter than the same ray in the air.
        float travel = bestInGlass > 0.5 ? uInsideGain : 1.0;
        sharp += core * travel;
        soft += halo * 0.62 * travel;
      }
      best = 1e9;
      bestInGlass = 0.0;
      bestLevel = 1.0;
    }
    if (!live) break;
    current = id;
    if (dist < best) {
      best = dist;
      bestInGlass = inGlass;
      bestPower = power;
      bestWidth = width;
      bestSharp = sharpK;
      bestGain = gain;
      bestLevel = level;
      bestColor = color;
    }
  }

  // One soft body for the whole fan, matching the wide ribbons in the air.
  float alongAxis;
  float alongAxisOut;
  float alongAxisStraight;
  vec3 axisA = uBeamAnchor - uBeamDir * 260.0;
  vec3 axisB = uBeamAnchor + uBeamDir * 460.0;
  float dAxisGlass = min(
    segmentDistance(enter, leave, axisA, axisB, alongAxis),
    segmentDistance(straight0, straight1, axisA, axisB, alongAxisStraight)
  );
  float dAxisAir = 1e9;
  if (distance(leave, beyond) > 1e-3) dAxisAir = segmentDistance(leave, beyond, axisA, axisB, alongAxisOut);
  vec3 haze = beamShade(min(dAxisGlass, dAxisAir), 1.0, uAperture * 0.85, 1.15, 0.16, uHazeColor, uBeamLevel);
  if (dAxisGlass <= dAxisAir) haze *= uInsideGain;
  soft += haze;

  soft = soft / (vec3(1.0) + soft / 0.55);
  vec3 excess = max(sharp - vec3(0.62), vec3(0.0));
  sharp = sharp - excess + excess / (vec3(1.0) + excess / 0.85);
  return sharp + soft;
}

void main() {
  vec3 rdWorld = normalize(vWorldPos - cameraPosition);
  vec3 roLocal = (uInvModel * vec4(cameraPosition, 1.0)).xyz;
  vec3 rdLocal = normalize((uInvModel * vec4(cameraPosition + rdWorld, 1.0)).xyz - roLocal);

  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  if (dot(N, V) < 0.0) N = -N;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float facing = 1.0 - ndv;

  vec3 entryR;
  vec3 exitR;
  vec3 dirR;
  vec3 bounce;
  float path;
  float power;
  float reflectAmount;
  float fresnelExitR;
  vec3 innerR;
  bool hit = traceLens(roLocal, rdLocal, uIor.r, entryR, exitR, dirR, bounce, path, power, reflectAmount, fresnelExitR, innerR);

  vec3 color = vec3(0.012, 0.014, 0.018);
  vec3 seen = vec3(0.0);
  float alpha = mix(0.08, 0.72, clamp(pow(facing, 2.4), 0.0, 1.0));
  if (hit) {
    vec3 entryG;
    vec3 exitG;
    vec3 dirG;
    vec3 entryB;
    vec3 exitB;
    vec3 dirB;
    vec3 bounceG;
    float pathG;
    float powerG;
    float reflectG;
    float fresnelExitG;
    vec3 innerG;
    bool greenHit = traceLens(roLocal, rdLocal, uIor.g, entryG, exitG, dirG, bounceG, pathG, powerG, reflectG, fresnelExitG, innerG);
    float pathB;
    float powerB;
    float reflectB;
    float fresnelExitB;
    vec3 innerB;
    traceLens(roLocal, rdLocal, uIor.b, entryB, exitB, dirB, bounce, pathB, powerB, reflectB, fresnelExitB, innerB);

    if (power > 0.0) {
      vec3 wallR = sampleWall(worldPoint(exitR), worldDirection(exitR, dirR));
      vec3 wallG = powerG > 0.0 ? sampleWall(worldPoint(exitG), worldDirection(exitG, dirG)) : wallR;
      vec3 wallB = powerB > 0.0 ? sampleWall(worldPoint(exitB), worldDirection(exitB, dirB)) : wallR;
      vec3 transmitted = vec3(wallR.r, wallG.g, wallB.b);
      transmitted *= powerG * (1.0 - uDarken);
      // A little more blue is absorbed, so a longer path through the glass goes slightly warm.
      transmitted *= exp(-pathG * vec3(0.005, 0.006, 0.010) * uAbsorb);

      vec3 worldBounce = worldDirection(exitG, bounceG);
      vec3 reflected = roomAlong(worldBounce) * reflectG;
      // One bounce off the far face, then back out. Fresnel at both faces keeps it faint.
      float ghostWeight = (1.0 - reflectG) * fresnelExitG * (1.0 - reflectG);
      vec3 ghost = roomAlong(worldDirection(exitG, innerG)) * ghostWeight * exp(-pathG * 0.02 * uAbsorb);
      color = transmitted + (reflected + ghost) * uShine;
      alpha = 1.0;
    } else {
      vec3 worldBounce = worldDirection(exitR, bounce);
      color = roomAlong(worldBounce) * reflectAmount * uShine;
      alpha = 1.0;
    }

    // The crossing through the glass is real even when the far face reflects.
    if (greenHit && length(exitG - entryG) > 1e-3) {
      vec3 enterW = worldPoint(entryG);
      vec3 exitW = worldPoint(exitG);
      vec3 beyondW = exitW;
      if (powerG > 0.0) {
        vec3 dirW = worldDirection(exitG, dirG);
        beyondW = exitW + dirW * sightReach(exitW, dirW);
      }
      float tNear;
      vec3 pNear;
      vec3 nNear;
      float tFar;
      vec3 pFar;
      vec3 nFar;
      vec3 straight0 = enterW;
      vec3 straight1 = exitW;
      if (nearestCap(roLocal, rdLocal, 1e-4, tNear, pNear, nNear)) {
        straight0 = worldPoint(pNear);
        if (nearestCap(pNear, rdLocal, 1e-3, tFar, pFar, nFar)) straight1 = worldPoint(pFar);
      }
      seen = beamsAlong(enterW, exitW, beyondW, straight0, straight1);
      // Grazing glass transmits less, so the lines dim toward the rim. They stay
      // visible: a bright beam still shows through a small window.
      float window = mix(0.62, 1.0, smoothstep(0.0, 0.72, ndv));
      seen *= window * (1.0 - uDarken);
    }
  }

  // The wall is encoded for the framebuffer. Beam light is added after that,
  // in the same linear values the air quads use, so a line through the glass
  // matches the line in the air.
  vec3 encoded = linearToOutputTexel(vec4(min(color, vec3(0.97)), alpha)).rgb;
  gl_FragColor = vec4(min(encoded + seen * 0.5, vec3(1.0)), alpha);
}
