import { EAR, EYE, JOINTS, LEGS } from "./rig";
import { ROWS, ROW_HEIGHT, SHEET_WIDTH } from "./hide";

const SKIN = `
layout(location = 0) in vec4 aPlace;
layout(location = 1) in vec4 aFacing;
layout(location = 2) in uvec4 aJoints;
layout(location = 3) in vec4 aShares;
uniform vec4 uSkin[${JOINTS.length * 3}];
void skin(vec3 rest, vec3 facing, out vec3 place, out vec3 normal) {
  vec4 a = vec4(0.0), b = vec4(0.0), c = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    int j = int(aJoints[i]) * 3;
    a += uSkin[j] * aShares[i];
    b += uSkin[j + 1] * aShares[i];
    c += uSkin[j + 2] * aShares[i];
  }
  vec4 p = vec4(rest, 1.0);
  place = vec3(dot(a, p), dot(b, p), dot(c, p));
  normal = normalize(vec3(dot(a.xyz, facing), dot(b.xyz, facing), dot(c.xyz, facing)));
}`;

const LIGHT = `
uniform highp sampler2DShadow uShadow;
uniform mat4 uSunView;
uniform vec3 uSun;
const vec2 RING[12] = vec2[12](
  vec2(-.326,-.406), vec2(-.840,-.074), vec2(-.696,.457), vec2(-.203,.621),
  vec2(.962,-.195), vec2(.473,-.480), vec2(.519,.767), vec2(.185,-.893),
  vec2(.507,.064), vec2(.896,.412), vec2(-.322,-.933), vec2(-.792,-.598));
float sunlit(vec3 place, float spread, float bias) {
  vec3 at = (uSunView * vec4(place, 1.0)).xyz * 0.5 + 0.5;
  if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) return 1.0;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  float lit = 0.0;
  for (int i = 0; i < 12; i++) lit += texture(uShadow, vec3(at.xy + spin * RING[i] * spread, at.z - bias));
  return lit / 12.0;
}`;

export const shadowVertex = `#version 300 es
${SKIN}
uniform mat4 uSunView;
void main() {
  vec3 place, normal;
  skin(aPlace.xyz * 4.0, aFacing.xyz, place, normal);
  gl_Position = uSunView * vec4(place, 1.0);
}`;

export const shadowFragment = `#version 300 es
precision mediump float;
void main() {}`;

export const hideVertex = `#version 300 es
${SKIN}
uniform mat4 uView;
uniform float uPuff;
out vec3 vPlace;
out vec3 vNormal;
out vec3 vRest;
out vec3 vRestNormal;
out vec2 vOpenEar;
void main() {
  vec3 rest = aPlace.xyz * 4.0;
  vec3 place;
  skin(rest + aFacing.xyz * uPuff, aFacing.xyz, place, vNormal);
  vPlace = place;
  vRest = rest;
  vRestNormal = aFacing.xyz;
  vOpenEar = vec2(aPlace.w, aFacing.w);
  gl_Position = uView * vec4(place, 1.0);
}`;

export const hideFragment = `#version 300 es
precision highp float;
precision highp usampler2D;
in vec3 vPlace;
in vec3 vNormal;
in vec3 vRest;
in vec3 vRestNormal;
in vec2 vOpenEar;
uniform vec3 uEye;
uniform vec3 uGround;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform vec3 uMark;
uniform vec3 uRibbon;
uniform float uIsRibbon;
uniform float uLid;
uniform float uHush;
uniform float uLetters;
uniform sampler2D uSheet;
uniform usampler2D uSheetNotes;
uniform sampler2D uNoteMarks;
uniform sampler2D uLabel;
uniform vec4 uLabelBox;
uniform vec3 uLabelShow;
out vec4 color;
${LIGHT}

float edge(float d) { float w = fwidth(d) * 0.75; return smoothstep(w, -w, d); }

/* Letters stay crisp up close and turn to texture far away. */
float letters(sampler2D sheet, vec2 uv, vec2 texels, vec2 dx, vec2 dy) {
  float zoom = max(length(dx * texels), length(dy * texels));
  vec2 step = 0.6 / texels;
  float soft = 0.25 * (
    textureGrad(sheet, uv + step * vec2(-1, -1), dx, dy).r + textureGrad(sheet, uv + step * vec2(1, -1), dx, dy).r +
    textureGrad(sheet, uv + step * vec2(-1, 1), dx, dy).r + textureGrad(sheet, uv + step * vec2(1, 1), dx, dy).r);
  float hard = smoothstep(0.5 - 0.42 * min(zoom, 1.0), 0.5 + 0.42 * min(zoom, 1.0), soft);
  return mix(hard, textureGrad(sheet, uv, dx, dy).r, smoothstep(0.6, 1.1, zoom));
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 r = vRest;
  vec3 rn = normalize(vRestNormal);
  vec3 eye = normalize(uEye - vPlace);
  float ear = vOpenEar.y;
  float side = r.z >= 0.0 ? 1.0 : -1.0;
  vec3 skin = uPaper;

  if (uIsRibbon > 0.5) {
    // A bookmark laid over the back, notched at both ends.
    float x = r.x + 0.56;
    float across = abs(x) - 0.23;
    float drop = 1.72 + abs(x) * -0.62 + 0.143;
    float d = max(across, drop - r.y);
    if (d > 0.0 || r.y < 1.4 || ear > 0.5) discard;
    skin = uRibbon;
  } else {
    // Rows of handwriting-sized notes run round the body like contour lines.
    float along;
    vec3 a = abs(rn);
    if (ear > 0.5) along = -side * (r.x - ${EAR.hinge[0].toFixed(3)}) * ${(-1 / Math.cos(EAR.flare)).toFixed(3)} * (rn.z * side > 0.0 ? 1.0 : -1.0) + 1.7;
    else if (a.z > a.x) along = r.x * sign(rn.z);
    else along = -r.z * sign(rn.x) + 1.3;
    vec2 uv = vec2(along / ${SHEET_WIDTH.toFixed(4)}, r.y / ${(ROWS * ROW_HEIGHT).toFixed(4)});
    vec3 px = dFdx(r), py = dFdy(r);
    vec2 dx, dy;
    if (ear > 0.5 || a.z > a.x) { dx = vec2(px.x, px.y); dy = vec2(py.x, py.y); }
    else { dx = vec2(px.z, px.y); dy = vec2(py.z, py.y); }
    vec2 scale = 1.0 / vec2(${SHEET_WIDTH.toFixed(4)}, ${(ROWS * ROW_HEIGHT).toFixed(4)});
    dx *= scale; dy *= scale;
    vec2 texels = vec2(textureSize(uSheet, 0));
    float ink = letters(uSheet, uv, texels, dx, dy);
    float upright = smoothstep(0.93, 0.72, abs(rn.y));
    float inside = ear > 0.5 && rn.x * 0.58 + rn.z * side * 0.81 < 0.0 ? 1.0 : 0.0;
    ink *= upright;

    ivec2 cells = textureSize(uSheetNotes, 0);
    uint note = texelFetch(uSheetNotes, ivec2(fract(uv) * vec2(cells)), 0).r;
    vec4 state = texelFetch(uNoteMarks, ivec2(int(note), 0), 0);
    float marked = state.r * upright * (note > 0u ? 1.0 : 0.0);

    // One patch on each flank is kept for the visitor's note.
    vec2 spot = (r.xy - uLabelBox.xy) / uLabelBox.zw;
    if (side < 0.0) spot.x = 1.0 - spot.x;
    bool onLabel = uLabelShow.x > 0.0 && rn.z * side > 0.35 && ear < 0.5 && spot.x > 0.0 && spot.x < 1.0 && spot.y > 0.0 && spot.y < 1.0;
    if (onLabel) {
      vec2 size = vec2(textureSize(uLabel, 0));
      vec2 lx = px.xy / uLabelBox.zw, ly = py.xy / uLabelBox.zw;
      vec4 page = textureGrad(uLabel, spot, lx, ly);
      float written = letters(uLabel, spot, size, lx, ly);
      float reveal = page.b;
      float shown = smoothstep(reveal, reveal + 0.02, uLabelShow.y * 1.02);
      ink = mix(ink, written * shown, uLabelShow.x * page.a);
      marked = mix(marked, page.g * uLabelShow.z * shown, uLabelShow.x * page.a);
    }

    skin = mix(skin, uMark, marked * 0.92);
    skin = mix(skin, uInk, ink * uLetters * mix(mix(0.88, 0.3, uHush), 1.0, marked));

    // Eyes.
    vec3 q = vec3(r.xy, abs(r.z)) - vec3(${EYE.at.map((v) => v.toFixed(3)).join(", ")});
    vec3 out3 = normalize(vec3(0.52, 0.12, 0.85));
    vec3 east = normalize(cross(vec3(0, 1, 0), out3));
    vec2 on = vec2(-dot(q, east), dot(q, cross(out3, east)));
    if (length(q) < 0.32 && ear < 0.5) {
      float clear = smoothstep(0.24, 0.17, length(on * vec2(1.0, 0.95)));
      skin = mix(skin, uPaper, clear);
      float ball = length(on / vec2(0.088, 0.105)) - 1.0;
      float open = mix(0.13, -0.075, uLid);
      float lidLine = on.y - open + on.x * on.x * 5.0;
      float dark = edge(ball * 0.09) * edge(lidLine);
      skin = mix(skin, uInk * 0.45, dark);
      float glint = edge(length(on - vec2(0.03, 0.038)) - 0.027) + 0.55 * edge(length(on + vec2(0.03, 0.045)) - 0.013);
      skin = mix(skin, vec3(1.0), glint * dark);
      float brow = edge(abs(length((on - vec2(0.0, -0.02)) / vec2(0.125, 0.15)) - 1.0) * 0.12 - 0.0055) * smoothstep(0.03, 0.07, on.y);
      float shut = edge(abs(lidLine) - 0.007) * edge((abs(on.x) - 0.085)) * smoothstep(0.55, 0.95, uLid);
      skin = mix(skin, uInk, max(brow * 0.8, shut));
    }

    // Toenails.
    if (r.y < 0.26) {
      vec2 best = vec2(9.0);
      ${LEGS.map((leg) => `{ vec2 c = r.xz - vec2(${leg.x.toFixed(2)}, ${leg.z.toFixed(2)}); if (dot(c, c) < dot(best, best)) best = c; }`).join("\n      ")}
      float angle = atan(best.y, best.x);
      float nail = 9.0;
      for (int i = 0; i < 4; i++) {
        float da = (angle - (float(i) - 1.5) * 0.62) * 0.4;
        nail = min(nail, length(vec2(da / 0.085, (r.y - 0.085) / 0.085)) - 1.0);
      }
      skin = mix(skin, mix(uPaper, uInk, 0.3), edge(nail * 0.085));
    }
    skin = mix(skin, mix(uPaper, uGround, 0.42), inside * 0.8);
  }

  float facing = dot(n, uSun);
  float lit = sunlit(vPlace + n * 0.03, 0.0065, 0.0012) * smoothstep(-0.05, 0.5, facing);
  float ao = mix(0.35, 1.0, vOpenEar.x) * mix(0.72, 1.0, smoothstep(0.0, 0.7, vPlace.y + n.y * 0.25));
  float up = n.y * 0.5 + 0.5;
  vec3 fill = mix(uGround * 0.92, mix(vec3(0.86), uGround, 0.2), up);
  float rim = pow(1.0 - max(dot(n, eye), 0.0), 3.0);
  vec3 light = fill * ao * 0.66 + vec3(1.0, 0.975, 0.93) * lit * 0.56 + uGround * rim * ao * 0.28;
  color = vec4(pow(min(skin * light, vec3(1.0)), vec3(1.0 / 2.2)), 1.0);
}`;

export const floorVertex = `#version 300 es
layout(location = 0) in vec2 aCorner;
uniform mat4 uView;
uniform vec3 uCentre;
out vec3 vPlace;
void main() {
  vPlace = vec3(uCentre.x + aCorner.x * 6.0, 0.0, uCentre.z + aCorner.y * 6.0);
  gl_Position = uView * vec4(vPlace, 1.0);
}`;

/** Only shadows are drawn: the ground is the page's own colour. */
export const floorFragment = `#version 300 es
precision highp float;
in vec3 vPlace;
uniform vec3 uCentre;
uniform vec4 uFeet[4];
uniform vec4 uShade;
uniform vec2 uAlong;
out vec4 color;
${LIGHT}
void main() {
  float thrown = 1.0 - sunlit(vPlace, 0.014, 0.0006);
  float pool = 0.0;
  for (int i = 0; i < 4; i++) {
    float d = length(vPlace.xz - uFeet[i].xz) / (0.42 + uFeet[i].y);
    pool = max(pool, exp(-d * d * 1.6) * (1.0 - min(uFeet[i].y * 3.0, 0.8)));
  }
  vec2 q = vPlace.xz - uCentre.xz;
  float under = exp(-dot(vec2(dot(q, uAlong), dot(q, vec2(-uAlong.y, uAlong.x))) / vec2(1.7, 1.0), vec2(dot(q, uAlong), dot(q, vec2(-uAlong.y, uAlong.x))) / vec2(1.7, 1.0)) * 1.4);
  float a = 1.0 - (1.0 - thrown * 0.62) * (1.0 - pool * 0.6) * (1.0 - under * 0.34);
  a *= uShade.a * smoothstep(6.0, 3.6, length(q));
  color = vec4(uShade.rgb * a, a);
}`;
