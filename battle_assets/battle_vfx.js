/**
 * BattleVFXEngine - 2D 動漫賽璐璐風格元素戰鬥特效引擎（WebGL + Canvas 2D；月亮和花瓣的手繪圖在 vfx/）
 * (Aligned with BattleStageBG v9 z-index stack: bg 0 -> back VFX 5 -> actors 10 -> front bg particles 12 -> env 15 -> front VFX 25)
 */
(function () {
  'use strict';

  /* ==================== 1. 常數與配色 ==================== */
  const CHARGE = 0.16;
  const HIT = 0.30;
  const RELEASE = 0.76;
  const REDRAW = 0.06;
  const BASE_RADIUS = 90;

  const FIRE = ['#d9260a', '#ff6e14', '#ffd02b', '#fffbe0'];
  const EMERALD = ['#0b8c42', '#22c55e', '#7ef2a6', '#f2fff7'];
  const VIOLET = ['#5b18b8', '#9b3dff', '#d88cff', '#faf0ff'];
  const PLASMA = ['#071454', '#0b2492', '#103cc8', '#155ceb', '#1e7dff', '#309eff', '#52beff', '#7ad8ff', '#a4e8ff', '#caf4ff', '#e6fbff', '#ffffff'];
  const ELECTRIC = ['#f29e00', '#ffd92e', '#fff396', '#e8fbff', '#ffffff'];
  const AWAKEN = ['#24106e', '#4b2bc4', '#3f6bf0', '#38bdf8', '#7fdcff', '#c9f3ff', '#ffffff'];
  // 真實火焰用的溫度色：外焰暗、內焰亮、焰心接近白
  const REAL_FIRE = ['#2a0300', '#8f1400', '#dd3500', '#ff6a08', '#ffa21f', '#ffd35a', '#fff0b4', '#ffffff'];
  const REAL_BLUE = ['#020a33', '#06228c', '#0b4be0', '#1482ff', '#3fbcff', '#94e6ff', '#dcf8ff', '#ffffff'];
  const PLASMA_SLASH = ['#0b4be0', '#1e8bff', '#7ad8ff', '#f0fbff'];
  const DASH = ['#fff3a6', '#ffffff'];
  const SHADOW = ['#c98fff', '#9444f2', '#6423bd', '#3c1380', '#1f0a4a', '#0e0426'];
  const DUST = '#d6cfc2';
  const SMOKE = '#4a4240';
  const STORM = '#4a4f7a';

  const ENVIRONMENT = {
    electric_bolt: ['#fff0b8', '#4a5088'],
    electric_orb: ['#fff0b8', '#4a5088'],
    speed_dash: ['#ffffff', '#8a8698'],
    fire_torrent: ['#ffd9a8', '#6b3a3c'],
    fire_beam: ['#ffd9a8', '#6b3a3c'],
    emerald_slash: ['#d2ffe0', '#2f5a4e'],
    blue_plasma_fire: ['#b4dcff', '#232c5c'],
    azure_slash: ['#b4dcff', '#232c5c'],
    shadow_slash: ['#ecd0ff', '#2a1c4a'],
    soft_impact: ['#ffffff', '#8a7f8a'],
    heavy_hit: ['#e6c8ff', '#1c1036'],
    solar_flare: ['#ffe2b0', '#6b3a3c'],
    solar_orb: ['#ffe2b0', '#6b3a3c'],
    heat_tackle: ['#ffffff', '#8a7f7a'],
    blue_tackle: ['#b4dcff', '#2a3c6c'],
    star_pop: ['#fff0b8', '#5a5270'],
    shadow_pop: ['#dcc0ff', '#3a2c60'],
    tackle_puff: ['#ffffff', '#8a7f7a'],
    petal_pop: ['#ffdbe8', '#6a4660'],
    moon_pop: ['#ffd9ee', '#453a68'],
    ribbon_pop: ['#ffe6f0', '#7a6476'],
    blue_pop: ['#b4dcff', '#2a3c6c'],
    fairy_bloom: ['#ffd6e8', '#5e4668'],
    moon_bloom: ['#fff3c4', '#4a4a78'],
    roar_pop: ['#efe6ff', '#4a4668'],
    moon_rise: ['#fdfcff', '#39406e'],
    moon_full: ['#fdfcff', '#2c3464'],
    moon_eclipse: ['#ffe6c0', '#241a48'],
    petal_drift: ['#ffe6f0', '#a88aa0'],
    petal_storm: ['#ffdbe8', '#a07c9a'],
    petal_sea: ['#ffe6ee', '#9a80b4'],
    transform_burst: ['#b9d6ff', '#1c1a44'],
    psychic_telekinesis: ['#ecd0ff', '#3c2a66'],
    volt_rush: ['#fff0b8', '#4a5088'],
    thunder_storm: ['#fff0b8', '#343a68'],
    fire_spin: ['#ffd9a8', '#6b3a3c'],
    flame_dive: ['#ffd9a8', '#6b3a3c'],
    shadow_orb: ['#dcc0ff', '#2c2150'],
    mind_crush: ['#ecd0ff', '#3c2a66'],
  };

  // Aligned with BattleStageBG v9 z-index: bg(0) -> backVFX(5) -> actors(10) -> stageFront(12) -> env(15) -> frontVFX(25)
  const STYLE = `
.vfx-stage { isolation: isolate; }
.vfx-env-overlay, .vfx-canvas-back, .vfx-canvas-front {
  position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none;
}
.vfx-env-overlay { z-index: 15; opacity: 0; mix-blend-mode: multiply; }
.vfx-canvas-back { z-index: 5; }
.vfx-canvas-front { z-index: 25; }
:where(.vfx-actor) { position: relative; z-index: 10; }`;

  /* ==================== 2. 小工具 ==================== */
  const TAU = Math.PI * 2;
  const rand = (min, max) => min + Math.random() * (max - min);
  const spread = (range) => (Math.random() - 0.5) * range;
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const sign = () => (Math.random() > 0.5 ? 1 : -1);
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ramp = (v, a, b) => {
    const t = clamp01((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const easeOut = (t, power = 3) => 1 - (1 - clamp01(t)) ** power;
  const hexToRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  };
  const sampleColors = (colors, t) => {
    const pos = clamp01(t) * (colors.length - 1);
    const i = Math.min(colors.length - 2, Math.floor(pos));
    const a = hexToRgb(colors[i]);
    const b = hexToRgb(colors[i + 1]);
    return a.map((c, n) => Math.round(lerp(c, b[n], pos - i)));
  };
  const makeLayers = (colors, count, outer, inner) => Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return [lerp(outer, inner, t), `rgb(${sampleColors(colors, t).join(',')})`];
  });

  const BOLT_LAYERS = makeLayers(ELECTRIC, 9, 1.42, 0.2);
  const BOLT_LAYERS_THIN = makeLayers(ELECTRIC, 4, 1.5, 0.45);
  const LAYERS = {
    fire: makeLayers(FIRE, 4, 1.3, 0.35),
    emerald: makeLayers(EMERALD, 6, 1.25, 0.26),
    violet: makeLayers(VIOLET, 6, 1.3, 0.25),
    dash: makeLayers(DASH, 3, 1.25, 0.5),
    azure: makeLayers(['#1458b8', '#38bdf8', '#a8e6ff', '#ffffff'], 6, 1.35, 0.22),
    shadow: makeLayers(['#d9b0ff', '#9444f2', '#4d1a9e', '#1f0a4a'], 5, 1.35, 0.3),
    lilac: makeLayers(['#6b22c9', '#c084fc', '#ead4ff', '#ffffff'], 6, 1.35, 0.22),
  };

  const wobble = (x, seed) => {
    const hash = (n) => {
      const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const i = Math.floor(x);
    const f = x - i;
    return lerp(hash(i), hash(i + 1), f * f * (3 - 2 * f)) - 0.5;
  };

  /* ==================== 3. WebGL 火焰與氣場 ==================== */
  const VERTEX_SHADER = `
attribute vec2 aPos;
uniform vec4 uBox;
varying vec2 vPoint;
void main() {
  vPoint = uBox.xy + vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5) * uBox.zw;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  const FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uNoise;
uniform sampler2D uRamp;
uniform vec2 uFrom, uTo;
uniform float uUnit;
uniform float uAge, uSeed;
uniform float uMode;
uniform float uHead, uTail;
uniform float uImpact;
uniform float uPower;
uniform float uAlpha;
uniform float uSide;
uniform float uDetail;
uniform vec3 uC0, uC1, uC2, uC3;
varying vec2 vPoint;

float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 uv = i.xy + vec2(37.0, 239.0) * i.z + f.xy;
  vec2 rg = texture2D(uNoise, (uv + 0.5) / 256.0).rg;
  return mix(rg.x, rg.y, f.z);
}
float turbulence(vec2 p, float t) {
  float a = noise(vec3(p, t + uSeed));
  float b = noise(vec3(p * 2.1 + a * 1.1, t * 1.6 + uSeed));
  return a * 0.66 + b * 0.34 - 0.5;
}
float strands(vec2 p, float t) {
  float bend = noise(vec3(p * vec2(0.9, 1.2), t + uSeed)) * 1.7;
  float a = 1.0 - abs(2.0 * noise(vec3(p.x * 0.9, p.y * 5.2 + bend * 1.8, t * 1.4 + uSeed)) - 1.0);
  float b = 1.0 - abs(2.0 * noise(vec3(p.x * 2.1, p.y * 11.0 + bend * 3.4, t * 2.2 + uSeed)) - 1.0);
  return a * a * 0.62 + b * b * 0.38 - 0.42;
}
float stream(vec2 p) {
  if (uHead <= 0.0) return -2.0;
  vec2 axis = (uTo - uFrom) / uUnit;
  float len = max(length(axis), 0.01);
  vec2 dir = axis / len;
  vec2 q = p - uFrom / uUnit;
  float s = dot(q, dir);
  float v = dot(q, vec2(-dir.y, dir.x));
  if (abs(v) > 2.1 || s < -0.6 || s > uHead * len + 1.0) return -2.0;
  float along = clamp(s / len, 0.0, 1.0);
  v += sin(s * 2.6 - uAge * 13.0) * 0.1 * along;
  float width = mix(0.17, 0.84, pow(along, 0.72));
  float n = turbulence(vec2(s * 1.35 - uAge * 8.5, v * 1.9), uAge * 1.3);
  float f = 1.0 - abs(v) / width + n * mix(0.7, 2.1, along);
  if (uDetail > 0.5) {
    f += strands(vec2(s * 1.1 - uAge * 9.5, v + n * 0.35), uAge) * mix(0.35, 0.8, along);
    f += turbulence(vec2(s * 5.0 - uAge * 15.0, v * 6.5), uAge * 2.0) * 0.42 * along;
  }
  f -= max(0.0, s - uHead * len + 0.35) * 2.6;
  f -= max(0.0, uTail * len - s + 0.1) * 2.2;
  f -= max(0.0, -s) * 9.0;
  return f;
}
float burst(vec2 p) {
  if (uImpact <= 0.0) return -2.0;
  vec2 q = p - uTo / uUnit;
  float up = max(0.0, -q.y);
  if (abs(q.x) > 2.6 * uImpact + 0.4) return -2.0;
  q.y = q.y < 0.0 ? q.y * 0.62 : q.y * 1.15;
  float r = length(q);
  vec2 d = q / max(r, 0.4);
  float n = turbulence(d * 1.7 + vec2(0.0, uAge * 1.5) - d * uAge * 2.6, r * 1.1 - uAge * 3.0);
  float lick = turbulence(vec2(p.x * 2.6, p.y * 1.3 + uAge * 6.5), uAge);
  float f = 1.12 * uImpact - r + n + lick * (0.5 + up * 0.9) - (1.0 - min(uImpact, 1.0)) * 0.5;
  if (uDetail > 0.5) {
    f += strands(vec2(p.y + uAge * 6.8, p.x + lick * 0.6), uAge) * 0.62;
    f += turbulence(vec2(p.x * 6.0, p.y * 3.6 + uAge * 10.0), uAge * 1.8) * 0.45;
  }
  return f - max(0.0, up - 2.3 * max(uImpact, 1.0)) * 1.6;
}
float pillar(vec2 p) {
  vec2 q = p - uFrom / uUnit;
  float h = -q.y;
  float n = turbulence(vec2(q.x * 2.1, q.y * 1.15 + uAge * 5.6), uAge * 0.9);
  float width = max(0.35, 1.34 - 0.17 * h);
  float f = 1.15 - abs(q.x + sin(h * 2.4 - uAge * 8.0) * 0.1 * h) / width - max(h, 0.0) / 2.7 + n * (0.9 + h * 0.75);
  if (uDetail > 0.5) {
    f += strands(vec2(q.y + uAge * 6.2, q.x + n * 0.5), uAge) * 0.62;
    f += turbulence(vec2(q.x * 5.6, q.y * 3.4 + uAge * 9.0), uAge * 1.8) * 0.4;
  }
  f -= max(0.0, -h) * 4.0 + max(0.0, h - 2.9) * 1.4;
  return f - (1.0 - uPower) * 2.6;
}
float ball(vec2 p) {
  vec2 q = p - uFrom / uUnit;
  float r = length(q) / max(uPower, 0.01);
  if (r > 1.9) return -2.0;
  float a = uAge * 7.0 + (1.0 - r) * 2.4;
  vec2 w = mat2(cos(a), -sin(a), sin(a), cos(a)) * q / max(uPower, 0.01);
  float n = turbulence(w * 1.7, uAge * 2.2);
  float f = 1.2 - r * 1.25 + n * 0.75;
  if (uDetail > 0.5) f += strands(w * 0.8, uAge * 1.5) * 0.55;
  return f;
}
float tornado(vec2 p) {
  vec2 q = p - uFrom / uUnit;
  float h = -q.y;
  if (h < -0.4 || h > 3.6) return -2.0;
  float sway = sin(h * 1.9 - uAge * 7.0) * 0.13 * h;
  float width = (0.78 + 0.27 * h) * (0.55 + 0.45 * uPower);
  float x = (q.x + sway) / width;
  float around = asin(clamp(x, -1.0, 1.0)) * uSide;
  float spin = around * 1.5 + uAge * 11.0;
  float tilt = h + x * 0.16 * uSide;
  float n = turbulence(vec2(spin * 1.1, tilt * 2.4 - uAge * 2.0), uAge * 0.8);
  float band = sin(tilt * 5.4 - spin * 2.0);
  float f = 0.62 + n * 1.9 + band * 0.42 - max(0.0, abs(x) - 0.82) * 4.5;
  f -= (uSide > 0.0 ? 0.36 : 0.0) + max(0.0, h - 2.5) * 1.5 + max(0.0, 0.05 - h) * 5.0;
  return f - (1.0 - uPower) * 2.4;
}
void main() {
  vec2 p = vPoint / uUnit;
  float f = uMode < 0.5 ? max(stream(p), burst(p)) : uMode < 1.5 ? pillar(p) : uMode < 2.5 ? ball(p) : tornado(p);
  if (f < -0.75) { gl_FragColor = vec4(0.0); return; }

  if (uDetail > 1.5) {
    // 真實火焰：火舌順著氣流拉長、內部有明暗流動、外圍半透明並發光
    vec2 dir = uMode < 0.5 && uHead > 0.0 && length(uTo - uFrom) > 1.0 ? normalize(uTo - uFrom) : vec2(0.0, -1.0);
    if (uMode < 0.5 && burst(p) > stream(p)) dir = vec2(0.0, -1.0);
    vec2 g = vec2(dot(p, dir), dot(p, vec2(-dir.y, dir.x)));
    float t = uAge;
    vec2 warp = vec2(noise(vec3(g.x * 1.6 - t * 5.0, g.y * 2.6, t * 1.2 + uSeed)), noise(vec3(g.x * 1.6 - t * 5.0 + 19.0, g.y * 2.6 + 7.0, t * 1.2 + uSeed))) - 0.5;
    vec2 h = g + warp * 0.55;
    float lick = noise(vec3(h.x * 2.4 - t * 9.0, h.y * 6.5, t * 2.0 + uSeed)) * 0.5
      + noise(vec3(h.x * 5.0 - t * 15.0, h.y * 13.0, t * 3.1 + uSeed)) * 0.3
      + noise(vec3(h.x * 10.0 - t * 24.0, h.y * 24.0, t * 4.3 + uSeed)) * 0.2;
    float core = 0.0;
    if (uMode < 0.5 && uHead > 0.0 && uTail < 0.6) {
      vec2 q = p - uFrom / uUnit; float len = max(length(uTo - uFrom) / uUnit, 0.01), s = dot(q, dir), v = dot(q, vec2(-dir.y, dir.x)) + warp.x * 0.16 * clamp(s, 0.0, 1.0);
      if (dir.x != 0.0) core = exp(-v * v / (0.012 + 0.05 * clamp(s / len, 0.0, 1.0))) * smoothstep(-0.05, 0.12, s) * smoothstep(uHead * len, uHead * len - 0.6, s) * 0.62;
    }
    float d = f + (lick - 0.5) * 1.15 + core;
    float vein = 1.0 - abs(2.0 * noise(vec3(h.x * 1.9 - t * 11.0, h.y * 8.5 + warp.x * 2.0, t * 1.7 + uSeed + 5.0)) - 1.0);
    float body = smoothstep(-0.12, 0.62, d);
    float heat = clamp(d * 0.44 + 0.14 + (vein - 0.45) * 0.34 * body + (lick - 0.5) * 0.3, 0.0, 1.0);
    vec3 c = texture2D(uRamp, vec2(heat * 0.98 + 0.01, 0.5)).rgb;
    float glow = pow(smoothstep(-0.75, 0.35, f), 2.2) * 0.3;
    vec3 gc = texture2D(uRamp, vec2(0.36, 0.5)).rgb;
    float o = body * (0.55 + 0.45 * smoothstep(0.12, 0.5, heat));
    // 蓋在角色前面的火要透：中間看得到角色，火舌和邊緣比較實
    float over = uSide > 0.0 ? 1.0 : 0.0, wrap = uMode < 0.5 ? smoothstep(0.0, 0.5, burst(p) + 0.1) : uMode < 1.5 ? 0.7 : uMode < 2.5 ? 0.35 : 0.8;
    float hole = over * wrap * smoothstep(1.35, 0.25, length((p - (uMode < 0.5 ? uTo : uFrom) / uUnit) * vec2(1.0, 0.8) + (uMode < 0.5 ? vec2(0.0) : vec2(0.0, 0.9))));
    c = mix(c, texture2D(uRamp, vec2(min(heat, 0.52) * 0.86, 0.5)).rgb, hole); // 角色身上的火用外焰的深色，不泛白
    glow *= 1.0 - hole * 0.85;
    o *= 1.0 - hole * (0.86 - 0.34 * smoothstep(0.62, 0.95, vein));
    vec3 light = c * o * 1.12 + gc * glow * (1.0 - o);
    gl_FragColor = vec4(min(light, vec3(1.0)) * uAlpha, clamp(max(o * mix(0.86, 0.42, over * wrap), glow * 0.4), 0.0, 1.0) * uAlpha);
    return;
  }

  float halo = pow(smoothstep(-0.75, 0.05, f), 2.0) * 0.34;
  vec3 col, outer;
  float solid, a;
  if (uDetail > 0.5) {
    float depth = clamp(f / 1.18, 0.0, 1.0);
    col = texture2D(uRamp, vec2(pow(depth, 0.86) * 0.98 + 0.01, 0.5)).rgb;
    outer = mix(uC1, texture2D(uRamp, vec2(0.16, 0.5)).rgb, smoothstep(-0.5, -0.1, f));
    solid = smoothstep(-0.02, 0.06, f);
    a = max(max(solid, smoothstep(-0.42, 0.0, f) * 0.5), halo);
  } else {
    const float E = 0.018;
    col = uC0;
    col = mix(col, uC1, smoothstep(0.22 - E, 0.22 + E, f));
    col = mix(col, uC2, smoothstep(0.54 - E, 0.54 + E, f));
    col = mix(col, uC3, smoothstep(0.92 - E, 0.92 + E, f));
    outer = uC1;
    solid = smoothstep(-E, E, f);
    a = max(solid, halo);
  }
  a *= uAlpha;
  gl_FragColor = vec4(mix(outer, col, solid) * a, a);
}`;

  class FlameRenderer {
    static create() {
      try { return new FlameRenderer(); }
      catch (err) { console.warn('[BattleVFXEngine] 無法使用 WebGL，改用 Canvas 2D 火焰', err); return null; }
    }
    constructor() {
      this.canvas = document.createElement('canvas');
      const gl = this.canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
      if (!gl) throw new Error('沒有 WebGL');
      this.gl = gl;
      this.lost = false;
      this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; });
      const program = gl.createProgram();
      [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]].forEach(([kind, source]) => {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      });
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const pos = gl.getAttribLocation(program, 'aPos');
      gl.enableVertexAttribArray(pos);
      gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
      gl.enable(gl.SCISSOR_TEST);
      this.loc = {};
      ['uBox', 'uNoise', 'uRamp', 'uFrom', 'uTo', 'uUnit', 'uAge', 'uSeed', 'uMode', 'uHead', 'uTail', 'uImpact',
        'uPower', 'uAlpha', 'uDetail', 'uSide', 'uC0', 'uC1', 'uC2', 'uC3']
        .forEach((name) => { this.loc[name] = gl.getUniformLocation(program, name); });
      gl.uniform1i(this.loc.uNoise, 0);
      gl.uniform1i(this.loc.uRamp, 1);
      this.ramps = new Map();
      this._uploadNoise();
    }
    _texture(unit, width, height, data) {
      const { gl } = this;
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return texture;
    }
    _uploadNoise() {
      const size = 256;
      const base = new Uint8Array(size * size).map(() => Math.random() * 256);
      const data = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = y * size + x;
          data[i * 4] = base[i];
          data[i * 4 + 1] = base[((y + 239) % size) * size + ((x + 37) % size)];
          data[i * 4 + 3] = 255;
        }
      }
      this._texture(0, size, size, data);
    }
    _useRamp(colors) {
      const { gl } = this;
      const cached = this.ramps.get(colors);
      if (cached) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, cached); return; }
      const data = new Uint8Array(256 * 4);
      for (let i = 0; i < 256; i++) data.set([...sampleColors(colors, i / 255), 255], i * 4);
      const texture = this._texture(1, 256, 1, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      this.ramps.set(colors, texture);
    }
    _bounds(f, width, height) {
      const u = f.radius;
      let x0, x1, y0, y1;
      if (f.mode === 0) {
        const reach = 2.2 * u * Math.max(1, f.impact);
        x0 = Math.min(f.from.x - u, f.to.x - reach);
        x1 = Math.max(f.from.x + u, f.to.x + reach);
        y0 = Math.min(f.from.y - 1.8 * u, f.to.y - 3.3 * u * Math.max(1, f.impact));
        y1 = Math.max(f.from.y, f.to.y) + 2 * u;
      } else if (f.mode === 1 || f.mode === 3) {
        [x0, x1, y0, y1] = [f.from.x - 2.4 * u, f.from.x + 2.4 * u, f.from.y - 4.2 * u, f.from.y + 0.5 * u];
      } else {
        const r = 2 * u * f.power;
        [x0, x1, y0, y1] = [f.from.x - r, f.from.x + r, f.from.y - r, f.from.y + r];
      }
      x0 = Math.max(0, Math.floor(x0));
      y0 = Math.max(0, Math.floor(y0));
      return { x: x0, y: y0, w: Math.min(width, Math.ceil(x1)) - x0, h: Math.min(height, Math.ceil(y1)) - y0 };
    }
    draw(f, width, height, quality, ctx) {
      const box = this._bounds(f, width, height);
      if (box.w < 2 || box.h < 2) return;
      const { gl, canvas, loc } = this;
      const cw = Math.ceil(width * quality);
      const ch = Math.ceil(height * quality);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      const pw = Math.min(cw, Math.max(1, Math.round(box.w * quality)));
      const ph = Math.min(ch, Math.max(1, Math.round(box.h * quality)));
      gl.viewport(0, 0, pw, ph);
      gl.scissor(0, 0, pw, ph);
      gl.uniform4f(loc.uBox, box.x, box.y, box.w, box.h);
      gl.uniform2f(loc.uFrom, f.from.x, f.from.y);
      gl.uniform2f(loc.uTo, f.to.x, f.to.y);
      const values = {
        uUnit: f.radius, uAge: f.age, uSeed: f.seed, uMode: f.mode, uHead: f.head, uTail: f.tail,
        uImpact: f.impact, uPower: f.power, uAlpha: f.alpha, uDetail: f.real ? 2 : f.detail ? 1 : 0, uSide: f.front ? 1 : -1,
      };
      Object.keys(values).forEach((name) => gl.uniform1f(loc[name], values[name]));
      this._useRamp(f.real || f.colors);
      [0, 0.36, 0.68, 1].forEach((t, i) => {
        gl.uniform3fv(loc[`uC${i}`], sampleColors(f.colors, f.colors.length === 4 ? i / 3 : t).map((c) => c / 255));
      });
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ctx.drawImage(canvas, 0, ch - ph, pw, ph, box.x, box.y, box.w, box.h);
    }
    destroy() {
      const ext = this.gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    }
  }

  /* ==================== 4. 正二十面體（碎石用） ==================== */
  const GOLDEN = (1 + Math.sqrt(5)) / 2;
  const ICO_VERTICES = [
    [-1, GOLDEN, 0], [1, GOLDEN, 0], [-1, -GOLDEN, 0], [1, -GOLDEN, 0],
    [0, -1, GOLDEN], [0, 1, GOLDEN], [0, -1, -GOLDEN], [0, 1, -GOLDEN],
    [GOLDEN, 0, -1], [GOLDEN, 0, 1], [-GOLDEN, 0, -1], [-GOLDEN, 0, 1],
  ].map((v) => v.map((n) => n / Math.hypot(1, GOLDEN)));
  const ICO_FACES = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  /* ==================== 5. 引擎 ==================== */
  /* 手繪素材（月亮、花瓣、花海…）：放在 battle_assets/vfx/。還沒載好時改用程式畫的簡單版，不會空白 */
  const ART_BASE = (typeof document !== 'undefined' && document.currentScript?.src || 'battle_assets/').replace(/[^/]*$/, '') + 'vfx/', ARTS = new Map();
  const MOON_ART = ['moon', 'moon_glow', 'moon_clouds', 'moon_light'], PETAL_ART = ['petals', 'flowers', 'petal_branch'];
  const SKILL_ART = { moon_rise: MOON_ART, moon_full: [...MOON_ART, 'moon_meadow'], moon_eclipse: [...MOON_ART, 'moon_meadow', 'moon_eclipse'], petal_drift: PETAL_ART, petal_storm: [...PETAL_ART, 'petal_field', 'petal_wind'], petal_sea: [...PETAL_ART, 'petal_field', 'petal_wind'] };
  class BattleVFXEngine {
    constructor(stageElement, options = {}) {
      this.stage = stageElement;
      this.options = { shake: true, hitFlash: true, moveTarget: true, ...options };
      if (!document.getElementById('battle-vfx-style')) {
        const style = document.createElement('style');
        style.id = 'battle-vfx-style';
        style.textContent = STYLE;
        document.head.appendChild(style);
      }
      this.stage.classList.add('vfx-stage');
      if (getComputedStyle(this.stage).position === 'static') this.stage.style.position = 'relative';
      this.envOverlay = this._createLayer('div', 'vfx-env-overlay');
      this.backCanvas = this._createLayer('canvas', 'vfx-canvas-back');
      this.frontCanvas = this._createLayer('canvas', 'vfx-canvas-front');
      this.backCtx = this.backCanvas.getContext('2d');
      this.frontCtx = this.frontCanvas.getContext('2d');
      this.flameRenderer = FlameRenderer.create();
      this.sprites = new Map();
      this.quality = Math.min(window.devicePixelRatio || 1, 2);
      this.density = 1;
      this._slowFrames = 0;
      this._frame = 0;
      this._loop = this._loop.bind(this);
      this._reset();
      this.resize();
      this._observer = new ResizeObserver(() => this.resize());
      this._observer.observe(this.stage);
      [DUST, SMOKE, STORM].forEach((tint, i) => setTimeout(() => this._puffSprites(tint), 60 * (i + 1)));
    }
    static preload(skillId) { (SKILL_ART[skillId] || []).forEach((n) => BattleVFXEngine.prototype._art(n)); }
    _art(name) {
      let a = ARTS.get(name);
      if (!a) {
        ARTS.set(name, a = { img: new Image(), ok: false });
        a.img.onload = () => { (a.img.decode ? a.img.decode() : Promise.resolve()).catch(() => {}).then(() => { a.ok = true; }); };
        a.img.onerror = () => ARTS.delete(name);
        a.img.src = ART_BASE + name + '.webp';
      }
      return a.ok ? a.img : null;
    }
    triggerSkill(skillId, casterEl, targetEl = null, durationMs = 1500) {
      const cast = SKILLS[skillId];
      if (!cast || !casterEl) { console.warn(`[BattleVFXEngine] 找不到技能或施法者：${skillId}`); return; }
      this.resize();
      if (!this.width || !this.height) return;
      casterEl.classList.add('vfx-actor');
      if (targetEl) targetEl.classList.add('vfx-actor');
      const caster = this._measure(casterEl);
      const target = targetEl ? this._measure(targetEl) : null;
      const S = durationMs / 1000;
      this._startEnvironment(skillId, caster, target, S);
      cast.call(this, { caster, target, aim: target || this._virtualTarget(caster), targetEl, casterEl, S });
      if (!this.active) {
        this.active = true;
        this.lastTime = performance.now();
        this._frame = requestAnimationFrame(this._loop);
      }
    }
    clearAll() {
      cancelAnimationFrame(this._frame);
      (this.animations || []).forEach((a) => a.cancel());
      this._reset();
      this.envOverlay.style.opacity = '0';
      [this.backCtx, this.frontCtx].forEach((ctx) => ctx.clearRect(0, 0, this.width, this.height));
    }
    destroy() {
      this.clearAll();
      this._observer.disconnect();
      if (this.flameRenderer) this.flameRenderer.destroy();
      [this.envOverlay, this.backCanvas, this.frontCanvas].forEach((el) => el.remove());
      this.stage.classList.remove('vfx-stage');
    }
    resize() {
      const w = this.stage.clientWidth, h = this.stage.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w === this.width && h === this.height && dpr === this.dpr && [this.backCtx, this.frontCtx].every((c) => c.getTransform().a === dpr)) return; // 手機從背景回來時畫布可能被清空重置，比例要重設
      this.width = w; this.height = h; this.dpr = dpr;
      [this.backCanvas, this.frontCanvas].forEach((c) => {
        c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
        c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      });
    }
    _reset() {
      this.flames = []; this.bolts = []; this.ribbons = []; this.rings = [];
      this.stars = []; this.bits = []; this.puffs = []; this.rocks = [];
      this.flares = []; this.scenery = []; this.emitters = []; this.tasks = []; this.animations = [];
      this.whiteout = 0; this.env = null; this.clock = 0; this.lastTime = 0; this.active = false;
    }
    _createLayer(tag, className) {
      const el = document.createElement(tag);
      el.className = className;
      el.setAttribute('aria-hidden', 'true');
      this.stage.appendChild(el);
      return el;
    }
    _measure(el) {
      const stage = this.stage.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      const scale = stage.width / this.stage.offsetWidth || 1;
      const height = rect.height / scale;
      const radius = (Math.max(rect.width, rect.height) / scale) * 0.45;
      const cy = (rect.top - stage.top) / scale + height / 2 - this.stage.clientTop;
      return {
        cx: (rect.left - stage.left + rect.width / 2) / scale - this.stage.clientLeft,
        cy, radius, k: Math.max(radius / BASE_RADIUS, 0.35), floor: cy + height * 0.46,
      };
    }
    _virtualTarget(caster) {
      const dir = caster.cx < this.width / 2 ? 1 : -1;
      const cx = dir > 0 ? Math.min(this.width - caster.radius, caster.cx + caster.radius * 4.5)
        : Math.max(caster.radius, caster.cx - caster.radius * 4.5);
      return { ...caster, cx };
    }
    _startEnvironment(skillId, caster, target, S) {
      if (this.env?.hold > this.clock) return; // 月光、落花的景還在，打中的小特效不要把光線蓋掉
      const [light, dark] = ENVIRONMENT[skillId], aura = /^(moon_(rise|full|eclipse)|petal_(drift|storm|sea))$/.test(skillId);
      const spot = (at) => aura && at === caster ? `radial-gradient(circle ${Math.round(at.radius * 4.2)}px at ${at.cx}px ${at.cy - at.radius * 0.6}px, ${light} 45%, transparent)` : `radial-gradient(circle ${Math.round(at.radius * 3.6)}px at ${at.cx}px ${at.cy}px, ${light}, transparent)`;
      const layers = target ? [spot(caster), spot(target)] : [spot(caster)];
      this.envOverlay.style.background = `${layers.join(', ')}, ${dark}`;
      const awaken = skillId === 'transform_burst';
      this.env = {
        start: this.clock, S, level: this.env ? this.env.level : 0, hold: aura ? this.clock + S * 0.8 : 0,
        curve: (p) => (aura ? 0.9 * ramp(p, 0, 0.14) * (1 - ramp(p, 0.78, 1)) : awaken
          ? (p < 0.45 ? ramp(p, 0, 0.14) : 0.6 * (1 - ramp(p, 0.72, 1)))
          : (0.6 * ramp(p, 0, CHARGE) + 0.4 * ramp(p, HIT - 0.04, HIT + 0.03)) * (1 - ramp(p, RELEASE, 1))),
      };
    }
    _updateEnvironment(dt) {
      if (!this.env) return;
      const p = (this.clock - this.env.start) / this.env.S;
      this.env.level = lerp(this.env.level, this.env.curve(p), Math.min(1, dt * 20));
      this.envOverlay.style.opacity = this.env.level.toFixed(3);
      if (p > 1 && this.env.level < 0.01) { this.envOverlay.style.opacity = '0'; this.env = null; }
    }
    _after(delay, run) { this.tasks.push({ at: this.clock + delay, run }); }
    _emit(from, to, interval, run) {
      const start = this.clock + from;
      this.emitters.push({ next: start, start, end: this.clock + to, interval, run });
    }
    _animate(el, keyframes, duration, easing = 'ease-out') {
      if (!el.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const animation = el.animate(keyframes, { duration, easing, composite: 'add' });
      this.animations.push(animation);
      animation.onfinish = () => { this.animations = this.animations.filter((a) => a !== animation); };
    }
    _shake(power, k) {
      if (!this.options.shake) return;
      const d = power * 0.6 * Math.max(k, 0.5);
      const moves = [[0, 0], [-1, 0.6], [0.9, -0.7], [-0.7, -0.5], [0.6, 0.4], [-0.3, 0.2], [0, 0]];
      this._animate(this.stage, moves.map(([x, y]) => ({ transform: `translate(${x * d}px, ${y * d}px)` })), 380);
    }
    _hit(el) {
      if (!el || !this.options.hitFlash) return;
      this._animate(el, [
        { filter: 'brightness(1)' }, { filter: 'brightness(2.6)', offset: 0.2 },
        { filter: 'brightness(0.75)', offset: 0.55 }, { filter: 'brightness(1)' },
      ], 300);
    }
    _addFlame(options) {
      const flame = { mode: 1, front: false, detail: false, alpha: 1, head: 0, tail: 0, impact: 0, power: 0, age: 0, seed: rand(0, 40), to: { x: 0, y: 0 }, update: null, ...options };
      if (flame.colors === FIRE) flame.real = REAL_FIRE;
      if (flame.colors === PLASMA) flame.real = REAL_BLUE;
      this.flames.push(flame);
      return flame;
    }
    _addPillar(at, S, colors, { up = [0.02, CHARGE], down = [RELEASE, 0.98], size = 1, ...rest } = {}) {
      return this._addFlame({
        from: { x: at.cx, y: at.floor + at.radius * 0.06 }, radius: at.radius * size, colors, life: S,
        update: (f, p) => { f.power = ramp(p, up[0], up[1]) * (1 - ramp(p, down[0], down[1])); }, ...rest,
      });
    }
    _flare(x, y, w, h, color, power, from, to, front = false, shrink = 0) {
      this.flares.push({ x, y, w, h, color, power, delay: from, age: 0, life: to - from, front, shrink });
    }
    _gather(x, y, radius, k, S, colors, end = CHARGE) {
      this._emit(0, S * end * 0.82, 0.02, () => {
        const a = Math.random() * TAU, d = radius * rand(0.9, 1.9), life = S * end * rand(0.35, 0.6);
        this._bit({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: (-Math.cos(a) * d) / life, vy: (-Math.sin(a) * d) / life, size: rand(3, 7) * k, color: pick(colors), life, stretch: 1.6 });
      });
    }
    _bit(options) { this.bits.push({ vx: 0, vy: 0, gravity: 0, drag: 0, size: 4, color: '#ffffff', shine: null, stretch: 1, front: true, spin: 0, ...options, maxLife: options.life }); }
    _burstBits(x, y, count, k, colors, options = {}) {
      const { speed = [140, 460], angle = [0, TAU], life = [0.25, 0.6], size = [3, 8], gravity = 0, ...rest } = options;
      for (let i = 0; i < Math.max(1, Math.round(count * this.density)); i++) {
        const a = rand(angle[0], angle[1]), v = rand(speed[0], speed[1]) * k;
        this._bit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity: gravity * k, drag: 2.4, size: rand(size[0], size[1]) * k, color: pick(colors), life: rand(life[0], life[1]), ...rest });
      }
    }
    /* 月亮、落花這些「整場的景」：每個項目自己畫自己，t 是 0～1 的進度 */
    _scene(life, draw, delay = 0) { this.scenery.push({ age: 0, delay, life, draw }); }
    _drawScenery(dt) {
      this.scenery = this._advance(this.scenery, dt);
      for (const s of this.scenery) if (!(s.delay > 0)) s.draw(s.age / s.life, dt);
      this.frontCtx.globalAlpha = 1; this.backCtx.globalAlpha = 1;
    }
    _once(key, size, paint) {
      let c = this.sprites.get(key); if (c) return c;
      c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size); this.sprites.set(key, c); return c;
    }
    // 月亮：球面打光＋月海＋隕石坑，只算一次
    _moonSprite() {
      return this._once('moon', 192, (ctx, N) => {
        const img = ctx.createImageData(N, N), h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
        const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); };
        const fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 9, y * 9) * 0.08;
        const pits = Array.from({ length: 26 }, (_, i) => { const a = h(i, 3) * TAU, d = Math.sqrt(h(i, 7)) * 0.86; return [Math.cos(a) * d, Math.sin(a) * d, 0.035 + h(i, 11) ** 3 * 0.13]; });
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const u = (x + 0.5) / N * 2.04 - 1.02, v = (y + 0.5) / N * 2.04 - 1.02, d = Math.hypot(u, v), edge = clamp01((1 - d) * N * 0.5); if (!edge) continue;
          const z = Math.sqrt(Math.max(0, 1 - d * d)), sea = ramp(fbm(u * 1.7 + 5.2, v * 1.7 + 1.3), 0.44, 0.62);
          let lit = 0.9 + 0.16 * z - 0.1 * (u * 0.7 + v * 0.7) - sea * 0.17 + (fbm(u * 6 + 9, v * 6) - 0.5) * 0.14;
          for (const [px, py, pr] of pits) { const q = Math.hypot(u - px, v - py) / pr; if (q < 1.25) lit += (q < 0.85 ? -0.07 : 0.06 * (1 - Math.abs(q - 1) / 0.25)) + (q < 1 ? ((u - px) + (v - py)) / pr * 0.05 : 0); }
          const c = clamp01(lit); img.data.set([Math.min(255, 268 * c), Math.min(255, 250 * c), 26 + 176 * c, edge * 255], (y * N + x) * 4);
        }
        ctx.putImageData(img, 0, 0);
      });
    }
    _beamSprite() { // 梯形光束：左右和上下都慢慢淡出，沒有直邊
      return this._once('beam', 128, (ctx, N) => {
        const img = ctx.createImageData(N, N);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = (y + 0.5) / N, u = Math.abs((x + 0.5) / N * 2 - 1) / lerp(0.3, 1, v), k = Math.max(0, 1 - u * u); img.data.set([255, lerp(246, 226, v), lerp(204, 214, v), 255 * k * k * lerp(0.95, 0.5, v) * (1 - ramp(v, 0.72, 1))], (y * N + x) * 4); }
        ctx.putImageData(img, 0, 0);
      });
    }
    // 月亮升到本體背後的天上：月暈、雲、灑下來的月光都是手繪圖。eclipse＝第幾秒全蝕（終結技）
    _moon({ casterEl, caster, S }, { size = 0.5, eclipse = 0, motes = 20, light = 1 } = {}) {
      const r = caster.radius, R = r * size, y0 = Math.max(this.height * 0.1 + R, caster.cy - r * 0.92), home = caster.cx + r * 0.2, m = { x: home };
      const dots = Array.from({ length: Math.round(motes * this.density) }, () => ({ at: rand(0.02, 0.62), a: rand(-1.25, 1.25), s: rand(0.022, 0.05), v: rand(0.34, 0.5), w: rand(0, TAU), front: Math.random() > 0.55 }));
      this._scene(S, (t, dt) => {
        const time = t * S, show = ramp(time, 0, 0.15) * (1 - ramp(t, 0.8, 1)), B = this.backCtx, F = this.frontCtx;
        const stage = this.stage.getBoundingClientRect(), box = casterEl.getBoundingClientRect(), z = stage.width / this.stage.offsetWidth || 1, body = (box.left - stage.left + box.width / 2) / z;
        m.x = lerp(m.x, home + (body - caster.cx) * 0.22, Math.min(1, dt * 6)); // 月亮很遠，本體衝出去時只跟著移動一點點
        const x = m.x, y = y0 + R * 0.9 * (1 - easeOut(t / 0.2)), gone = eclipse ? ramp(time, eclipse * 0.3, eclipse) * (1 - ramp(time, eclipse + 0.6, eclipse + 1.05)) : 0, full = eclipse ? ramp(time, eclipse * 0.7, eclipse) * (1 - ramp(time, eclipse + 0.6, eclipse + 0.8)) : 0; // full＝月亮幾乎被遮住，日冕才看得到
        const glow = (ctx, gx, gy, w, h, color, a) => { ctx.globalAlpha = clamp01(a * show); ctx.drawImage(this._glowSprite(color), gx - w / 2, gy - h / 2, w, h); };
        const put = (ctx, name, cx, cy, w, a, turn = 0, flip = 1, ax = 0.5, ay = 0.5) => { // 以 (ax, ay) 為軸心畫一張手繪圖
          const img = this._art(name); if (!img || a * show < 0.004) return; const h = w * img.height / img.width;
          ctx.save(); ctx.globalAlpha = clamp01(a * show); ctx.translate(cx, cy); if (turn) ctx.rotate(turn); if (flip < 0) ctx.scale(-1, 1); ctx.drawImage(img, -w * ax, -h * ay, w, h); ctx.restore();
        };
        const breath = 1 + 0.018 * Math.sin(time * 2.4), cw = Math.max(R * 9.5, this.width * 0.72);
        put(B, 'moon_clouds', x - R * 0.5 + time * R * 0.16, y, cw, 0.8 * (1 - gone * 0.45), 0, 1, 0.55, 0.3);
        if (!this._art('moon_glow')) { glow(B, x, y, R * 7, R * 7, '#ffe9b0', 0.5 * (1 - gone)); }
        put(B, 'moon_glow', x, y, R / 0.2297 * 0.965 * breath, 1 - gone, time * 0.05); glow(B, x, y, R * 5.4, R * 5.4, '#dfe8ff', 0.42 * (1 - gone));
        if (full) {
          glow(B, x, y, R * 7, R * 7, '#4a1430', 0.4 * full); const flare = 1 + 0.05 * Math.sin(time * 5);
          put(B, 'moon_eclipse', x, y, R / 0.2242 * 1.3 * flare, 0.32 * full, -time * 0.12, -1); put(B, 'moon_eclipse', x, y, R / 0.2242, full, time * 0.08); B.globalCompositeOperation = 'lighter'; put(B, 'moon_eclipse', x, y, R / 0.2242, 0.55 * full, time * 0.08); B.globalCompositeOperation = 'source-over';
        }
        B.globalAlpha = show; B.drawImage(this._art('moon') || this._moonSprite(), x - R, y - R, R * 2, R * 2);
        if (this._art('moon') && gone < 1) { B.globalCompositeOperation = 'lighter'; B.globalAlpha = 0.08 * show * (1 - gone); B.drawImage(this._art('moon'), x - R, y - R, R * 2, R * 2); B.globalCompositeOperation = 'source-over'; } // 再疊亮一次，月亮才像會發光
        if (eclipse) { // 地球的影子滑過去；全蝕時月亮變成暗紅色，邊緣留一圈光
          const slide = lerp(2.1, 0, ramp(time, eclipse * 0.24, eclipse * 0.98)) - 2.3 * ramp(time, eclipse + 0.6, eclipse + 1.05), sx = x + slide * R;
          B.save(); B.beginPath(); B.arc(x, y, R * 1.004, 0, TAU); B.clip();
          const g = B.createRadialGradient(sx - R * 0.2, y - R * 0.2, R * 0.1, sx, y, R * 1.1); g.addColorStop(0, 'rgba(30,6,16,.95)'); g.addColorStop(0.7, 'rgba(18,4,14,.95)'); g.addColorStop(0.9, 'rgba(26,6,16,.9)'); g.addColorStop(1, 'rgba(120,30,30,0)');
          B.globalAlpha = show; B.fillStyle = g; B.fillRect(x - R, y - R, R * 2, R * 2); B.restore();
          for (const [w, color, k] of [[0.12, '#ff6a5a', 0.3], [0.03, '#fff4ea', 0.95]]) { B.globalAlpha = full * show * k; B.strokeStyle = color; B.lineWidth = R * w; B.beginPath(); B.arc(x, y, R, 0, TAU); B.stroke(); }
          const flash = ramp(time, eclipse - 0.08, eclipse + 0.02) * (1 - ramp(time, eclipse + 0.1, eclipse + 0.55)); if (flash) glow(B, x + R * 0.71, y - R * 0.71, R * 2.4, R * 2.4, '#ffffff', flash); // 鑽石環
        }
        put(B, 'moon_clouds', x + R * 1.4 - time * R * 0.3, y + R * 1.05, cw * 0.8, 0.62 * (1 - gone * 0.5), 0, -1, 0.5, 0.42); // 前面的薄雲，慢慢飄過月亮下緣
        const lh = caster.floor + r * 0.25 - y, lw = lh * 0.95, ray = light * (1 - gone * 0.55);
        put(B, 'moon_light', x - r * 0.1, y + R * 0.25, lw * 1.25, ray * (0.62 + 0.14 * Math.sin(time * 1.7)), 0.025 * Math.sin(time * 0.9), 1, 0.52, 0.02);
        put(B, 'moon_light', x - r * 0.1, y + R * 0.25, lw, ray * (0.4 + 0.16 * Math.sin(time * 2.1 + 2)), -0.03 * Math.sin(time * 0.8 + 1), -1, 0.48, 0.02);
        put(F, 'moon_light', x - r * 0.1, y + R * 0.25, lw * 1.1, ray * 0.2, 0.02 * Math.sin(time), 1, 0.52, 0.02); // 月光也照在本體身上
        glow(B, body, caster.floor, r * 3.2, r * 0.75, '#dfe6ff', 0.5 * light);
        for (const d of dots) { // 飄在月光裡的小光點
          const p = (time - d.at * S) / (S * d.v); if (p <= 0 || p >= 1) continue;
          const px = x + d.a * lerp(R * 0.9, r * 1.1, p) + Math.sin(time * 2.2 + d.w) * r * 0.07, py = lerp(y + R * 0.7, caster.floor, p), a = Math.sin(Math.PI * p) * (0.6 + 0.4 * Math.sin(time * 6 + d.w)), q = r * d.s, c = d.front ? F : B;
          glow(c, px, py, q * 6, q * 6, '#ffe9a8', a * 0.7); glow(c, px, py, q * 2, q * 2, '#ffffff', a);
        }
      });
    }
    // 腳邊長出一片草地或花海：從本體往外長開，邊緣柔柔淡掉
    _field({ caster, aim, S }, { art, at = 0.05, reach = 0.5, mid = 0.1, rise = 0.6, wide = 1.15, grow = 0.7 }) {
      const { cx, radius: r, floor } = caster, y0 = floor - r * rise, buf = document.createElement('canvas');
      this._scene(S, (t) => {
        const img = this._art(art), time = t * S - at; if (!img || time <= 0) return;
        const q = Math.min(this.dpr, 2), bw = Math.ceil(this.width * q), bh = Math.ceil((this.height - y0) * q); if (bw < 2 || bh < 2) return; if (buf.width !== bw || buf.height !== bh) { buf.width = bw; buf.height = bh; }
        const p = easeOut(clamp01(time / grow), 2), fade = 1 - ramp(t, 0.78, 1), w = this.width * wide, h = w * img.height / img.width, x0 = lerp(cx, aim.cx, mid) - w / 2, b = buf.getContext('2d');
        b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, bw, bh);
        const s = q * lerp(0.6, 1, p), lean = 0.018 * Math.sin(time * 2.6), foot = (this.height - y0) * q; // 根部固定，上面隨風微微傾斜
        b.setTransform(q, 0, -lean * s, s, lean * s * h, foot - (this.height - y0) * s); b.drawImage(img, x0, 0, w, h);
        b.setTransform(q, 0, 0, q, 0, 0); b.globalCompositeOperation = 'destination-in'; const far = Math.max(1, this.width * reach * lerp(0.15, 1, p)), g = b.createRadialGradient(cx, floor - y0, 0, cx, floor - y0, far);
        g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,.96)'); g.addColorStop(0.8, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); b.fillStyle = g; b.fillRect(0, 0, this.width, this.height);
        this.backCtx.globalAlpha = fade * Math.min(1, time * 6); this.backCtx.drawImage(buf, 0, y0, bw / q, bh / q);
      });
    }
    // 緞帶一樣的風：從本體吹向對手，頭先到、尾巴再收
    _breeze({ caster, aim, S }, at) {
      const { cx, cy, radius: r } = caster, dir = Math.sign(aim.cx - cx) || 1, w = Math.abs(aim.cx - cx) + r * 1.6, buf = document.createElement('canvas');
      this._scene(S, (t) => {
        const img = this._art('petal_wind'), time = t * S, head = ramp(time, at - 0.16, at + 0.34), tail = ramp(time, at + 0.3, at + 0.95); if (!img || head <= 0 || tail >= 1) return;
        const N = Math.min(img.width, Math.ceil(w * this.dpr)), M = Math.round(N * img.height / img.width), h = w * img.height / img.width, b = buf.getContext('2d'); if (buf.width !== N) { buf.width = N; buf.height = M; }
        b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, N, M); b.drawImage(img, 0, 0, N, M); b.globalCompositeOperation = 'destination-in';
        const g = b.createLinearGradient(0, 0, N, 0), a = tail * 1.3 - 0.3, z = head * 1.3; for (let i = 0; i <= 12; i++) { const u = i / 12; g.addColorStop(u, `rgba(0,0,0,${(ramp(u, a, a + 0.3) * (1 - ramp(u, z - 0.3, z))).toFixed(3)})`); } b.fillStyle = g; b.fillRect(0, 0, N, M);
        for (const [ctx, k] of [[this.backCtx, 1], [this.frontCtx, 0.22]]) { ctx.save(); ctx.globalAlpha = k; ctx.globalCompositeOperation = 'lighter'; ctx.translate(cx - dir * r * 0.5 + dir * r * 0.25 * time, cy + r * 0.25 + Math.sin(time * 3) * r * 0.05); ctx.scale(dir, 1); ctx.drawImage(buf, 0, -h * 0.76, w, h); ctx.restore(); }
      });
    }
    // 櫻花枝從左上角伸進來，隨風輕輕搖
    _branch({ S }, size) {
      this._scene(S, (t) => {
        const img = this._art('petal_branch'); if (!img) return; const p = easeOut(clamp01(t / 0.2), 2), w = this.width * size, B = this.backCtx;
        B.save(); B.globalAlpha = p * (1 - ramp(t, 0.78, 1)); B.translate(-w * 0.03 - w * 0.22 * (1 - p), -w * 0.03 - w * 0.16 * (1 - p)); B.rotate(0.014 * Math.sin(t * S * 2.1) - 0.05 * (1 - p)); B.drawImage(img, 0, 0, w, w * img.height / img.width); B.restore();
      });
    }
    _petalSprite(i) { // 0～2 花瓣，3 整朵花
      return this._once('petal' + i, 64, (ctx) => {
        const petal = (a, b, c) => { const g = ctx.createLinearGradient(0, 28, 0, -28); g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, c); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 28); ctx.bezierCurveTo(-24, 12, -21, -20, -6, -27); ctx.quadraticCurveTo(-2, -24, 0, -18); ctx.quadraticCurveTo(2, -24, 6, -27); ctx.bezierCurveTo(21, -20, 24, 12, 0, 28); ctx.fill(); ctx.strokeStyle = 'rgba(214,72,130,.32)'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-1, 20); ctx.quadraticCurveTo(-8, 0, -6, -16); ctx.stroke(); };
        ctx.translate(32, 32);
        if (i < 3) petal(...[['#f0629c', '#ff9cc4', '#ffd9e8'], ['#ff86b4', '#ffc0d9', '#fff2f7'], ['#e2558f', '#ff86b6', '#ffc4dc']][i]);
        else { for (let n = 0; n < 5; n++) { ctx.save(); ctx.rotate(n * TAU / 5); ctx.translate(0, -15); ctx.scale(0.56, 0.56); petal('#f0629c', '#ffb0d0', '#fff0f6'); ctx.restore(); } ctx.fillStyle = '#ffe27a'; for (let n = 0; n < 7; n++) { const a = n * TAU / 7, d = n ? 4.5 : 0; ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 2, 0, TAU); ctx.fill(); } }
      });
    }
    _drawPetal(ctx, p) {
      const flower = p.kind < 0, img = this._art(flower ? 'flowers' : 'petals');
      if (!img) { const c = this._petalSprite(flower ? 3 : p.kind % 3); ctx.drawImage(c, -p.size, -p.size, p.size * 2, p.size * 2); return; }
      const cols = flower ? 3 : 4, c = img.width / cols, i = flower ? -p.kind - 1 : p.kind; ctx.drawImage(img, i % cols * c, Math.floor(i / cols) * c, c, c, -p.size, -p.size, p.size * 2, p.size * 2);
    }
    // 落花：花瓣像真的一樣左右飄、翻面，落地後停一下再淡掉。gust＝第幾秒起風往對手吹，orbit＝先繞著本體轉的片數
    _petalFall({ caster, aim, S }, { count, gust = 0, orbit = 0, flowers = 0, wide = 1 }) {
      const { cx, cy, radius: r, floor } = caster, dir = Math.sign(aim.cx - cx) || 1, n = Math.round(count * this.density), H = this.height, span = lerp(r * 2.4, this.width * 0.95, wide), left = wide >= 1 ? this.width * 0.01 : cx - r * 1.1;
      const list = Array.from({ length: n }, (_, i) => {
        const near = i >= flowers && i % 30 === 11, z = near ? 1 : Math.random(); // near＝離鏡頭很近的大花瓣
        return { z, ring: i < orbit * this.density, kind: i < flowers ? -1 - [0, 1, 7, 2, 5, 3, 0, 8, 6][i % 9] : near ? 16 + i % 4 : (i * 7) % 16, size: r * lerp(0.07, 0.165, z) * (i < flowers ? 1.45 : near ? 1.3 : 1), x: left + (i * 0.618 % 1) * span, y: rand(-0.55, 0.45) * H, wait: rand(0, 0.12) * S, ph: rand(0, TAU), fq: rand(2.6, 4.4), rot: rand(0, TAU), vr: rand(-2, 2), flip: rand(0, TAU), vf: rand(3, 6.5) * sign(), vx: 0, vy: 0, ground: floor + lerp(-0.12, 0.22, z) * r, down: 0, seen: 0, f: 0, lag: rand(0, 0.14), a0: i / Math.max(1, orbit) * TAU, spin: rand(0.85, 1.15), front: false };
      });
      this._scene(S, (t, dt) => {
        const time = t * S, wind = gust ? ramp(time, gust - 0.1, gust + 0.05) * (1 - ramp(time, gust + 0.35, gust + 0.8)) : 0, fade = 1 - ramp(t, 0.82, 1);
        for (const p of list) {
          if (time < p.wait) continue;
          if (p.ring && time < gust + p.lag) { // 繞著本體往上捲
            const q = clamp01((time - p.wait) / (gust + p.lag - p.wait)), a = p.a0 + easeOut(q, 1.4) * 5.6 * p.spin, w = r * lerp(1.15, 0.8, q), nx = cx + Math.cos(a) * w, ny = floor - r * lerp(0.1, 1.5, q * (0.4 + p.z * 0.6)) + Math.sin(a) * w * 0.28;
            if (p.seen && dt > 0) { p.vx = (nx - p.x) / dt * 0.3; p.vy = (ny - p.y) / dt * 0.3; } p.x = nx; p.y = ny; p.front = Math.sin(a) > 0; p.seen = Math.min(1, p.seen + dt * 7);
          } else if (!p.down) {
            p.ph += p.fq * dt; const fall = r * lerp(0.85, 1.4, p.z), gx = wind * r * lerp(4.4, 7.6, p.z) * dir, k = Math.min(1, dt * (wind > 0.1 ? 7 : 4));
            p.vx += (gx + Math.cos(p.ph) * r * 0.62 + dir * r * (0.14 + (dir > 0 && p.x > this.width * 0.84 ? 2.4 : 0)) - p.vx) * k; /* 靠近畫面邊就直接飛出去，不擠成一堆 */ p.vy += (fall * (1 + 0.55 * Math.sin(p.ph * 2)) * (1 - wind * 0.75) - p.vy) * k; p.x += p.vx * dt; p.y += p.vy * dt; p.seen = Math.min(1, p.seen + dt * 5);
            if (!p.ring) p.front = p.z > 0.62; if (p.y >= p.ground) { p.y = p.ground; p.down = 0.001; }
          } else { p.down += dt; p.vx *= 1 - Math.min(1, 5 * dt); p.x += (p.vx + wind * r * 1.4 * dir) * dt; }
          const still = p.down ? 0 : 1; p.flip += p.vf * (1 + wind * 1.6) * dt * still; p.rot += (p.vr + p.vx / r * 0.7) * dt * still;
          const near = (Math.abs(p.x - aim.cx) < aim.radius * 0.8 && Math.abs(p.y - aim.cy) < aim.radius) || (Math.abs(p.x - cx) < r * 0.75 && p.y < cy + r * 0.45 && p.y > cy - r * 1.1), /* 不蓋住兩邊的臉和身體 */ face = p.down ? 0.34 : lerp(0.38, 1, Math.abs(Math.cos(p.flip))), alpha = p.seen * fade * (p.down ? 1 - ramp(p.down, 0.5, 1.1) : 1) * lerp(0.72, 1, p.z);
          p.f += Math.max(-dt * 8, Math.min(dt * 8, (p.front && !near ? 1 : 0) - p.f)); // 前後層用淡入淡出交換，不會一格就跳過去
          for (const [ctx, k] of [[this.backCtx, 1 - p.f], [this.frontCtx, p.f]]) { if (alpha * k <= 0.01) continue;
          ctx.save(); ctx.globalAlpha = alpha * k; ctx.translate(p.x, p.y); if (p.down) ctx.scale(1, face); ctx.rotate(p.rot); if (!p.down) ctx.scale(1, face); this._drawPetal(ctx, p); ctx.restore(); }
        }
      });
    }
    // 極光花海：上面三層極光（地上的花海是 _field）
    _aurora(S) {
      const w = this.width, h = this.height, C = [['255,140,196', 0.05], ['150,205,255', 1.7], ['200,150,255', 3.1]];
      const N = 64, M = 48, small = this._once('aurora', N, () => {}); // 先畫成小圖再放大：柔順沒有條紋，也省電
      this._scene(S, (t) => {
        const show = ramp(t, 0, 0.2) * (1 - ramp(t, 0.7, 1)), s = small.getContext('2d'); s.clearRect(0, 0, N, N);
        C.forEach(([rgb, ph], i) => { for (let n = 0; n < N; n++) {
          const u = n / N, top = M * (0.06 + i * 0.07 + Math.sin(u * 5 + ph + t * 3) * 0.08), len = M * (0.55 + 0.18 * Math.sin(u * 9 + ph * 2 + t * 4)), a = 0.42 * show * (0.55 + 0.45 * Math.sin(u * 14 + ph * 3 - t * 5));
          const g = s.createLinearGradient(0, top, 0, top + len); g.addColorStop(0, 'rgba(' + rgb + ',0)'); g.addColorStop(0.35, 'rgba(' + rgb + ',' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); s.fillStyle = g; s.fillRect(n, top, 1, len);
        } });
        this.backCtx.globalAlpha = 1; this.backCtx.drawImage(small, 0, 0, N, M, 0, 0, w, h * 0.68);
      });
    }
    _tackle({ caster, aim, targetEl, S }, C, spark = C[1]) {
      const { cx: tx, cy: ty, radius: tr, k: tk } = aim, x = tx - Math.sign(tx - caster.cx || 1) * tr * 0.35, y = ty + tr * 0.2;
      this._shake(6, caster.k); this._hit(targetEl);
      this._flare(caster.cx, caster.cy, caster.radius * 3, caster.radius * 3, C[0], 0.55, 0, S * 0.4);
      this._star(x, y, tr * 0.6, S * 0.2, { alpha: 0.85, colors: [...C, '#ffffff'], points: 12, front: true });
      this._burstBits(x, y, 12, tk, [C[0], spark, C[2]], { speed: [140, 460], life: [0.25, 0.55] });
      for (let i = 0; i < 5; i++) this._puff(tx + spread(tr * 1.6), aim.floor, tk, '#e2d6c6', { vx: sign() * rand(60, 220) * tk, vy: rand(-50, -12) * tk, size: rand(12, 22) * tk, grow: rand(18, 36) * tk, alpha: 0.6, life: S * rand(0.35, 0.55), front: i === 0 });
    }
    _softPop({ aim, targetEl, S }, colors, glow, count, shake, petals = 0) {
      const { cx, cy, radius: r, k, floor } = aim;
      this._shake(shake, k); this._hit(targetEl);
      this._flare(cx, cy, r * 3.6, r * 3.6, glow, 0.45, 0, S * 0.4);
      this._ring({ x: cx, y: floor, from: r * 0.4, to: r * 1.9, life: S * 0.36, k, width: 6, layers: makeLayers(colors, 4, 1.3, 0.3) });
      this._burstBits(cx, cy, count, k, colors, { speed: [160, 480], life: [0.25, 0.55], size: [2, 6] });
      if (petals) this._emit(S * 0.05, S * petals, 0.06, () => this._bit({ x: cx + spread(r * 2.6), y: cy - r * rand(0.2, 1.1), vx: spread(60) * k, vy: rand(30, 90) * k, size: rand(3, 6) * k, color: pick(colors), life: rand(0.4, 0.7), spin: sign() * rand(2, 5) }));
    }
    _puff(x, y, k, tint, options = {}) {
      this.puffs.push({ x, y, vx: 0, vy: -20 * k, size: 34 * k, grow: 40 * k, alpha: 0.8, life: 0.7, front: true, variant: Math.floor(rand(0, 3)), flip: sign(), tint, age: 0, ...options });
    }
    _needle(x1, y1, x2, y2, width, layers, life, options = {}) {
      const spine = [0, 0.12, 0.45, 0.8, 1].map((t, i) => ({ x: lerp(x1, x2, t), y: lerp(y1, y2, t), w: width * [0, 0.45, 1, 0.55, 0][i] }));
      this.ribbons.push({ age: 0, life, layers, front: true, ...options, build: (t) => { const thin = 1 - ramp(t, 0.35, 1); return [spine.map((p) => ({ ...p, w: p.w * thin }))]; } });
    }
    _zigzag(x1, y1, x2, y2, width, swing, segments, branch = 0) {
      const length = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / length, ny = (x2 - x1) / length;
      const amp = Math.min(length * swing, width * 6);
      let side = sign();
      const turns = [{ x: x1, y: y1, w: width * 0.5 }];
      for (let i = 1; i < segments; i++) {
        const t = (i + spread(0.5)) / segments, push = side * amp * rand(0.45, 1); side = -side;
        turns.push({ x: lerp(x1, x2, t) + nx * push, y: lerp(y1, y2, t) + ny * push, w: width * rand(0.75, 1.3) * (1 - t * 0.45) });
      }
      turns.push({ x: x2, y: y2, w: 0 });
      const spine = this._kink(turns, width), parts = [spine], heading = Math.atan2(y2 - y1, x2 - x1);
      for (let i = 0; i < branch * 3; i++) {
        const from = spine[1 + Math.floor(Math.random() * (spine.length - 3))];
        const a = heading + sign() * rand(0.45, 1.05), reach = Math.min(length * rand(0.14, 0.32), width * 9);
        parts.push(...this._zigzag(from.x, from.y, from.x + Math.cos(a) * reach, from.y + Math.sin(a) * reach, width * rand(0.28, 0.5), 0.2, 3, branch - 1));
      }
      if (branch > 1) {
        for (let n = 0; n < 2; n++) parts.push(spine.map((p, i) => ({ x: p.x + (i ? spread(width * 3.2) : 0), y: p.y + (i ? spread(width * 3.2) : 0), w: i === spine.length - 1 ? 0 : width * rand(0.08, 0.17) })));
      }
      return parts;
    }
    _kink(points, width) {
      const spine = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const kink = Math.min(len * 0.1, width * 0.7) * sign();
        [[rand(0.28, 0.42), 1], [rand(0.56, 0.7), -0.8]].forEach(([t, dir]) => {
          spine.push({ x: lerp(a.x, b.x, t) - ((b.y - a.y) / len) * kink * dir, y: lerp(a.y, b.y, t) + ((b.x - a.x) / len) * kink * dir, w: lerp(a.w, b.w, t) * rand(0.6, 0.95) });
        });
        spine.push(b);
      }
      return spine;
    }
    _bolt(options) { this.bolts.push({ age: 0, delay: 0, grow: 0, front: true, at: null, parts: null, redrawAt: 0, ...options }); }
    _crackle({ cx, cy, radius, k }, count, reach = 1) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * TAU, b = a + sign() * rand(0.5, 1.1);
        const r0 = radius * rand(0.75, 1.1) * reach, r1 = radius * rand(0.95, 1.45) * reach;
        this._bolt({ make: () => this._zigzag(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(b) * r1, cy + Math.sin(b) * r1, rand(4.5, 8) * k, 0.24, 4), life: rand(0.08, 0.16), front: Math.random() > 0.35 });
      }
    }
    _skyStrike(at, S, width = 17) {
      this._bolt({ make: () => this._zigzag(at.cx + at.radius * 0.6, -20, at.cx + at.radius * 0.35, at.floor, width * at.k, 0.15, 6, 2), grow: 0.06, life: S * 0.26, front: false });
      this._impact(at.cx, at.cy, at.radius * 1.9, S, ELECTRIC, 34);
      this._flare(at.cx, at.floor, at.radius * 5.4, at.radius * 1.5, '#ffd92e', 1, 0, S * 0.42);
      this._burstBits(at.cx, at.cy, 16, at.k, ELECTRIC);
    }
    _star(x, y, r, life, options = {}) { this.stars.push({ x, y, r, life, age: 0, seed: rand(0, TAU), points: 44, colors: ELECTRIC, front: true, ...options }); }
    // 飛行球的光尾：沿路留下一顆顆會縮小、變淡的柔光，連起來就是由粗到細的尾巴
    _tail(orb, r, from, to, outer, inner, move) {
      this._emit(from, to, 0.01, () => { if (move) move(); [[2.5, outer, 0.4], [1.3, inner, 0.55]].forEach(([size, color, power]) => this._flare(orb.x, orb.y, r * size, r * size, color, power, 0, 0.24, true, 0.9)); });
    }
    // 命中：大光芒放在角色後面，前面只閃一下小小的十字光，不蓋住被打的角色
    _impact(x, y, r, S, colors, points = 26) {
      this._star(x, y, r, S * 0.24, { colors, points, front: false, alpha: 0.8 });
      this._star(x, y, r * 0.38, 0.09, { colors, points: 8, cross: true, seed: 0, alpha: 0.85 });
    }
    // 爪痕：三道細長、外緣半透明的弧線。reveal＝劃出來的時間，之後從尾端慢慢收掉
    _claw({ cx, cy, radius: r }, angle, bow, { delay = 0, life, layers, size = 1, width = 0.17, reveal = 0.16 }) {
      const [ax, ay] = [Math.cos(angle), Math.sin(angle)];
      [-1, 0, 1].forEach((lane) => this.ribbons.push({ delay: delay + (lane + 1) * 0.014, age: 0, life, layers, edge: bow, sheer: true, front: true, build: (q) => {
        const head = easeOut(q / reveal, 2), tail = ramp(q, 0.2, 0.9) ** 1.4 * 0.97; if (head - tail < 0.02) return [];
        const length = r * (3 - Math.abs(lane) * 0.7) * size, w = r * width * (lane ? 0.7 : 1) * (1 - ramp(q, 0.2, 0.9) * 0.75);
        return [Array.from({ length: 40 }, (_, n) => { const s = n / 39, t = lerp(tail, head, s) * 2 - 1, along = (t * length) / 2, across = lane * r * 0.58 + bow * (1 - t * t) * length * 0.13; return { x: cx + ax * along - ay * across, y: cy + ay * along + ax * across, w: w * Math.sin(Math.PI * s ** 0.85) ** 1.25 }; })];
      } }));
    }
    _ring(options) { this.rings.push({ ratio: 0.27, rot: 0, width: 11, layers: LAYERS.violet, split: true, delay: 0, age: 0, k: 1, ...options }); }
    _loop(now) {
      const elapsed = Math.max(now - this.lastTime, 0) / 1000, dt = Math.min(elapsed, 0.05);
      this.lastTime = now; this.clock += dt;
      this._tuneQuality(elapsed); this._runTasks(); this._runEmitters();
      [this.backCtx, this.frontCtx].forEach((ctx) => { ctx.globalAlpha = 1; ctx.clearRect(0, 0, this.width, this.height); ctx.lineJoin = 'round'; ctx.lineCap = 'butt'; });
      this._drawScenery(dt); this._drawFlares(dt); this._drawStars(dt, false); this._drawBits(dt); this._drawFlames(dt);
      this._drawRings(dt); this._drawRocks(dt); this._drawRibbons(dt); this._drawStars(dt, true);
      this._drawBolts(dt); this._drawPuffs(dt); this._drawWhiteout(dt); this._updateEnvironment(dt);
      const lists = [this.tasks, this.emitters, this.flames, this.bolts, this.ribbons, this.rings, this.stars, this.bits, this.puffs, this.rocks, this.flares, this.scenery];
      if (this.env || this.whiteout > 0 || lists.some((list) => list.length)) this._frame = requestAnimationFrame(this._loop);
      else this.active = false;
    }
    _tuneQuality(elapsed) {
      if (elapsed > 0.5) return;
      this._slowFrames = elapsed > 0.024 ? this._slowFrames + 1 : Math.max(0, this._slowFrames - 1);
      if (this._slowFrames > 8) { this._slowFrames = 0; this.quality = Math.max(0.5, this.quality * 0.75); this.density = Math.max(0.4, this.density * 0.8); }
    }
    _runTasks() {
      const due = this.tasks.filter((t) => t.at <= this.clock);
      if (!due.length) return;
      this.tasks = this.tasks.filter((t) => t.at > this.clock);
      due.forEach((t) => t.run());
    }
    _runEmitters() {
      const current = this.emitters; this.emitters = [];
      const remaining = current.filter((e) => {
        while (e.next <= this.clock && e.next <= e.end) { e.run((e.next - e.start) / (e.end - e.start || 1)); e.next += e.interval / this.density; }
        return e.next <= e.end;
      });
      this.emitters = remaining.concat(this.emitters);
    }
    _layer(item) { return item.front ? this.frontCtx : this.backCtx; }
    _advance(list, dt) { return list.filter((item) => { if (item.delay > 0) { item.delay -= dt; return true; } item.age += dt; return item.age < item.life; }); }
    _drawFlames(dt) {
      this.flames = this._advance(this.flames, dt);
      const gpu = this.flameRenderer && !this.flameRenderer.lost;
      for (const f of this.flames) {
        if (f.update) f.update(f, f.age / f.life);
        if (f.mode === 0 ? f.head <= 0 && f.impact <= 0 : f.power <= 0.01) continue;
        const ctx = this._layer(f); ctx.globalAlpha = 1;
        if (gpu) this.flameRenderer.draw(f, this.width, this.height, this.quality * (f.detail ? 0.75 : 1), ctx);
        else this._drawFlame2D(ctx, f);
      }
      this.frontCtx.globalAlpha = 1; this.backCtx.globalAlpha = 1;
    }
    _drawFlame2D(ctx, f) {
      const u = f.radius; ctx.globalAlpha = f.alpha;
      if (f.mode === 0) {
        const heading = Math.atan2(f.to.y - f.from.y, f.to.x - f.from.x), length = Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y), start = Math.min(1, f.tail);
        if (f.head > start) this._tongues(ctx, f, [{ x: lerp(f.from.x, f.to.x, start), y: lerp(f.from.y, f.to.y, start), angle: heading, length: length * (Math.min(1, f.head) - start) * 1.08, width: u * 0.62, jet: true, seed: f.seed }]);
        if (f.impact > 0) this._tongues(ctx, f, [-1.15, -0.62, -0.2, 0.2, 0.62, 1.15].map((a, i) => ({ x: f.to.x + a * u * 0.35, y: f.to.y + u * 0.75, angle: -Math.PI / 2 + a * 0.55, length: u * f.impact * (2.5 - Math.abs(a) * 0.8), width: u * 0.55 * f.impact, seed: f.seed + i * 3.1 })));
      } else if (f.mode === 1 || f.mode === 3) {
        this._tongues(ctx, f, [-0.75, -0.38, 0, 0.38, 0.75].map((a, i) => ({ x: f.from.x + a * u, y: f.from.y, angle: -Math.PI / 2 + a * 0.12, length: u * f.power * (2.6 - Math.abs(a) * 1.3), width: u * 0.46 * f.power, seed: f.seed + i * 3.1 })));
      } else {
        const r = u * f.power, g = ctx.createRadialGradient(f.from.x, f.from.y, 0, f.from.x, f.from.y, r);
        f.colors.forEach((color, i) => g.addColorStop(1 - i / (f.colors.length - 1), color));
        ctx.fillStyle = g; ctx.beginPath();
        for (let i = 0; i <= 36; i++) { const a = (i / 36) * TAU, edge = r * (1 + wobble((i % 36) * 0.5 + f.age * 9, f.seed) * 0.22); ctx.lineTo(f.from.x + Math.cos(a) * edge, f.from.y + Math.sin(a) * edge); }
        ctx.fill();
      }
    }
    _tongues(ctx, f, tongues) {
      const steps = 16;
      f.colors.forEach((color, layer) => {
        const inner = layer / f.colors.length; ctx.fillStyle = color;
        for (const t of tongues) {
          const ux = Math.cos(t.angle), uy = Math.sin(t.angle), length = t.length * (1 - inner * (t.jet ? 0.12 : 0.45));
          const edges = [1, -1].map((side) => Array.from({ length: steps + 1 }, (_, i) => {
            const s = i / steps;
            const profile = t.jet ? (0.2 + 0.8 * s ** 0.75) * Math.sqrt(Math.max(0, 1 - Math.max(0, (s - 0.82) / 0.18) ** 2)) : Math.sin(Math.PI * Math.min(1, s * 0.75 + 0.25)) * (1 - s) ** 0.35;
            const flow = wobble(s * 6 - f.age * 9, t.seed + side * 7) * (0.35 + s * 0.9), sway = wobble(s * 2.2 - f.age * 4, t.seed) * t.width * s * 1.1;
            const w = t.width * Math.max(0, profile * (1 + flow) - inner * 0.85 * Math.min(1, profile * 1.4)) * side + sway;
            return [t.x + ux * length * s - uy * w, t.y + uy * length * s + ux * w];
          }));
          const outline = [...edges[0], ...edges[1].reverse()];
          ctx.beginPath();
          outline.forEach(([x, y], i) => { const [nx, ny] = outline[(i + 1) % outline.length]; ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2); });
          ctx.fill();
        }
      });
    }
    _traceSpine(path, spine, scale, shift = 0) {
      if (spine.length < 2) return;
      const left = [], right = [];
      spine.forEach((p, i) => {
        const a = spine[Math.max(0, i - 1)], b = spine[Math.min(spine.length - 1, i + 1)], len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len, half = p.w * scale * 0.5, move = p.w * shift;
        left.push([p.x + nx * (move + half), p.y + ny * (move + half)]);
        right.unshift([p.x + nx * (move - half), p.y + ny * (move - half)]);
      });
      [...left, ...right].forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
      path.closePath();
    }
    _buildPaths(parts, layers, thin) {
      return layers.map(([scale, color]) => { const path = new Path2D(); parts.forEach((spine) => this._traceSpine(path, spine, scale * thin)); return [path, color]; });
    }
    _drawBolts(dt) {
      this.bolts = this._advance(this.bolts, dt);
      for (const b of this.bolts) {
        if (b.delay > 0) continue;
        if (!b.parts || this.clock >= b.redrawAt) { b.parts = b.make(b.age / b.life); b.redrawAt = this.clock + REDRAW; b.paths = null; b.widest = Math.max(...b.parts[0].map((p) => p.w)); }
        const reach = b.grow ? clamp01(b.age / b.grow) : 1, thin = Math.min(1, (b.life - b.age) / 0.1);
        const layers = b.widest > 5 ? BOLT_LAYERS : BOLT_LAYERS_THIN, parts = reach < 1 ? [this._cut(b.parts[0], reach)] : b.parts;
        if (!b.paths || reach < 1 || thin < 1) b.paths = this._buildPaths(parts, layers, thin);
        const ctx = this._layer(b); ctx.save(); if (b.at) ctx.translate(b.at.x, b.at.y);
        this._boltGlow(ctx, parts, thin, b.front);
        // 外層半透明、只有中心電芯是實的，看得到後面的角色
        b.paths.forEach(([path, color], i) => { const q = i / Math.max(1, b.paths.length - 1); ctx.globalAlpha = b.front ? 0.2 + 0.72 * q * q : 1; ctx.fillStyle = color; ctx.fill(path); });
        ctx.globalAlpha = 1;
        ctx.restore();
      }
    }
    _boltGlow(ctx, parts, thin, front) {
      const glow = this._glowSprite('#ffe45c'); ctx.globalAlpha = front ? 0.17 : 0.32;
      for (const spine of parts) {
        const size = Math.max(...spine.map((p) => p.w)) * 6 * thin; if (size < 8) continue;
        for (let i = 1; i < spine.length; i++) {
          const a = spine[i - 1], b = spine[i], count = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (size * 0.34 + 1)));
          for (let n = 0; n < count; n++) ctx.drawImage(glow, lerp(a.x, b.x, n / count) - size / 2, lerp(a.y, b.y, n / count) - size / 2, size, size);
        }
      }
    }
    _cut(spine, reach) {
      const n = (spine.length - 1) * reach, i = Math.floor(n), a = spine[i], b = spine[Math.min(i + 1, spine.length - 1)];
      return [...spine.slice(0, i + 1), { x: lerp(a.x, b.x, n - i), y: lerp(a.y, b.y, n - i), w: 0 }];
    }
    _drawRibbons(dt) {
      this.ribbons = this._advance(this.ribbons, dt);
      for (const r of this.ribbons) {
        if (r.delay > 0) continue;
        for (const spine of r.build(r.age / r.life, r)) {
          for (const run of this._splitByDepth(spine)) {
            const ctx = run.back || !r.front ? this.backCtx : this.frontCtx;
            ctx.globalAlpha = r.alpha === undefined ? 1 : r.alpha;
            const base = ctx.globalAlpha;
            r.layers.forEach(([scale, color], i) => {
              if (r.sheer) ctx.globalAlpha = base * (0.16 + 0.7 * (i / (r.layers.length - 1)) ** 2);
              ctx.fillStyle = color; ctx.beginPath();
              const shift = r.edge ? (r.layers[0][0] - scale) * 0.42 * r.edge : 0;
              this._traceSpine(ctx, run.points, scale, shift); ctx.fill();
            });
          }
        }
      }
    }
    _splitByDepth(spine) {
      const runs = [];
      spine.forEach((p, i) => { const last = runs[runs.length - 1]; if (!last || last.back !== !!p.back) runs.push({ back: !!p.back, from: i, to: i }); else last.to = i; });
      return runs.map(({ back, from, to }) => ({ back, points: spine.slice(Math.max(0, from - 2), to + 3) }));
    }
    _drawRings(dt) {
      this.rings = this._advance(this.rings, dt);
      for (const r of this.rings) {
        if (r.delay > 0) continue;
        const t = r.age / r.life, radius = lerp(r.from, r.to, easeOut(t, 2.6)), thin = (1 - t) ** 0.8;
        const halves = r.split ? [[this.backCtx, Math.PI, TAU], [this.frontCtx, 0, Math.PI]] : [[this.frontCtx, 0, TAU]];
        for (const [ctx, a0, a1] of halves) {
          ctx.globalAlpha = Math.min(1, (1 - t) * 3);
          for (const [scale, color] of r.layers) { ctx.strokeStyle = color; ctx.lineWidth = Math.max(0.4, r.width * r.k * scale * thin); ctx.beginPath(); ctx.ellipse(r.x, r.y, radius, radius * r.ratio, r.rot, a0, a1); ctx.stroke(); }
        }
      }
    }
    _drawStars(dt, front) {
      if (front) this.stars = this._advance(this.stars, dt);
      for (const s of this.stars) {
        if (s.front !== front || s.delay > 0) continue;
        const t = s.age / s.life, size = s.r * easeOut(t * 3) * (1 - ramp(t, 0.35, 1)); if (size < 1) continue;
        const ctx = this._layer(s), g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, size);
        s.colors.forEach((color, i) => g.addColorStop(1 - i / (s.colors.length - 1) * 0.82, color));
        const middle = s.colors[Math.floor(s.colors.length / 2)];
        for (const [scale, fill, alpha, turn] of [[1.1, middle, 0.5, 0], [1, g, 0.92, 0], [0.6, middle, 0.6, 0.11]]) {
          ctx.globalAlpha = alpha * (s.alpha || 1); ctx.fillStyle = fill; ctx.beginPath();
          for (let i = 0; i < s.points * 2; i++) {
            const a = s.seed + turn + (i / (s.points * 2)) * TAU;
            const long = s.cross ? (i % 4 === 0 ? 1 : 0.32) : 0.6 + 0.4 * Math.abs(Math.sin(i * 5.7 + s.seed * 5));
            const r = size * scale * (i % 2 ? (s.cross ? 0.09 : 0.36) : long);
            ctx.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r);
          }
          ctx.fill();
        }
      }
    }
    _drawBits(dt) {
      this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
      for (const b of this.bits) {
        b.vy += b.gravity * dt; b.vx *= 1 - Math.min(1, b.drag * dt); b.vy *= 1 - Math.min(1, b.drag * dt); b.x += b.vx * dt; b.y += b.vy * dt;
        const speed = Math.hypot(b.vx, b.vy) || 1, angle = b.spin ? b.spin * b.life : Math.atan2(b.vy, b.vx);
        const ux = Math.cos(angle), uy = Math.sin(angle), w = b.size * (b.life / b.maxLife) ** 0.6 * 0.5, l = w * (b.spin ? 2 : 1.6 + (speed / 160) * b.stretch);
        const nose = [b.x + ux * l, b.y + uy * l], tail = [b.x - ux * l * (b.spin ? 1 : 1.5), b.y - uy * l * (b.spin ? 1 : 1.5)];
        const ctx = this._layer(b); ctx.globalAlpha = 1;
        [[b.color, w], [b.shine, -w]].forEach(([color, side], i) => {
          ctx.fillStyle = color || b.color; ctx.beginPath(); ctx.moveTo(nose[0], nose[1]); ctx.lineTo(b.x - uy * side, b.y + ux * side); ctx.lineTo(tail[0], tail[1]);
          if (!b.shine && i === 0) ctx.lineTo(b.x + uy * w, b.y - ux * w); ctx.fill();
        });
      }
    }
    _smokeSprite(color) { // 柔邊煙霧，跟雷雲的分格圖分開存
      this._smoke = this._smoke || new Map();
      if (!this._smoke.has(color)) {
        const rgb = hexToRgb(color).join(','), c = document.createElement('canvas'); c.width = c.height = 128;
        const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
        for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, `rgba(${rgb},${((1 - i / 10) ** 1.8 * 0.7).toFixed(3)})`);
        x.fillStyle = g; x.fillRect(0, 0, 128, 128); this._smoke.set(color, c);
      }
      return this._smoke.get(color);
    }
    _glowSprite(color) {
      let sprite = this.sprites.get(color); if (sprite) return sprite;
      const rgb = hexToRgb(color).join(','); sprite = document.createElement('canvas'); sprite.width = sprite.height = 128;
      const ctx = sprite.getContext('2d'), g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, `rgba(${rgb},${((1 - i / 10) ** 2 * 0.8).toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128); this.sprites.set(color, sprite); return sprite;
    }
    _drawFlares(dt) {
      this.flares = this._advance(this.flares, dt);
      for (const f of this.flares) { if (f.delay > 0) continue; const t = f.age / f.life, ctx = this._layer(f); ctx.globalAlpha = clamp01(f.power * Math.min(1, t * 8, (1 - t) * 3)); const z = 1 - (f.shrink || 0) * t; ctx.drawImage(this._glowSprite(f.color), f.x - f.w * z / 2, f.y - f.h * z / 2, f.w * z, f.h * z); }
    }
    _puffSprites(tint) {
      let sheet = this.sprites.get(tint); if (sheet) return sheet;
      const size = 112, rgb = hexToRgb(tint);
      sheet = [0, 1, 2].map(() => {
        const lobes = Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * TAU + spread(0.4), d = i === 6 ? 0 : rand(0.36, 0.46); return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.85, r: i === 6 ? 0.56 : rand(0.3, 0.44), fade: rand(0.55, 1.15) }; });
        return Array.from({ length: 8 }, (_, frame) => {
          const t = frame / 7, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
          const ctx = canvas.getContext('2d'), image = ctx.createImageData(size, size);
          const now = lobes.map((l) => ({ x: l.x * (1 + t * 0.3), y: l.y * (1 + t * 0.3), r: l.r * Math.max(0, 1 - (t * l.fade) ** 1.6) }));
          for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const u = (x / size - 0.5) * 2, v = (y / size - 0.5) * 2; let best = -1, light = 0;
            for (const l of now) { if (l.r < 0.03) continue; const dx = (u - l.x) / l.r, dy = (v - l.y) / l.r, inside = 1 - Math.hypot(dx, dy); if (inside * l.r > best) { best = inside * l.r; light = (-dx * 0.5 - dy * 0.85) * 0.45 - u * 0.4 - v * 0.8; } }
            const alpha = clamp01(best / 0.025 + 0.5); if (alpha <= 0 || best < -0.02) continue;
            const tone = 0.8 + 0.18 * clamp01((light + 0.34) / 0.07) + 0.18 * clamp01((light - 0.12) / 0.07);
            image.data.set([...rgb.map((c) => Math.min(255, c * tone)), alpha * 255], (y * size + x) * 4);
          }
          ctx.putImageData(image, 0, 0); return canvas;
        });
      });
      this.sprites.set(tint, sheet); return sheet;
    }
    _drawPuffs(dt) {
      this.puffs = this._advance(this.puffs, dt);
      for (const s of this.puffs) {
        if (s.delay > 0) continue; const t = s.age / s.life; s.vx *= 1 - Math.min(1, 2.2 * dt); s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.tint !== STORM) {
          const p = clamp01(t);
          const c = this._layer(s), r = s.size + s.grow * p, img = this._smokeSprite(s.tint), fade = s.alpha * ramp(p, 0, 0.12) * (1 - ramp(p, 0.35, 1));
          for (let n = 0; n < 4; n++) {
            const a = s.variant * 2.1 + n * 1.7 + p * s.flip, d = r * (n ? 0.5 : 0), z = r * (n ? 1.5 : 2.1);
            c.globalAlpha = clamp01(fade * (n ? 0.45 : 0.6)); c.drawImage(img, s.x + Math.cos(a) * d - z, s.y + Math.sin(a) * d * 0.6 - z * 0.8, z * 2, z * 1.6);
          }
          c.globalAlpha = 1; continue;
        }
        const size = (s.size + s.grow * easeOut(t, 2)) * Math.min(1, 0.4 + t * 5), frame = Math.min(7, Math.floor(t * 8)), ctx = this._layer(s);
        ctx.save(); ctx.globalAlpha = s.alpha; ctx.translate(s.x, s.y); ctx.scale(s.flip, 1);
        ctx.drawImage(this._puffSprites(s.tint)[s.variant][frame], -size, -size, size * 2, size * 2); ctx.restore();
      }
    }
    _drawWhiteout(dt) {
      if (this.whiteout <= 0) return;
      this.frontCtx.globalAlpha = clamp01(this.whiteout); this.frontCtx.fillStyle = '#ffffff'; this.frontCtx.fillRect(0, 0, this.width, this.height);
      this.whiteout = Math.max(0, this.whiteout - dt * 3.4);
    }
    _spawnRocks(at, S, count) {
      const { cx, cy, radius, k, floor } = at;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * TAU + spread(0.3), reach = radius * rand(1.05, 1.95), depth = Math.sin(angle);
        const bumps = ICO_VERTICES.map(() => rand(0.66, 1.12)), squash = [rand(0.75, 1.2), rand(0.6, 0.95), rand(0.75, 1.2)];
        this.rocks.push({
          x: cx + Math.cos(angle) * reach, ground: floor + depth * reach * 0.2, lift: radius * rand(0.45, 1.7), rise: rand(0.06, 0.2),
          size: (Math.random() ** 1.6 * 10 + 6) * k * (1 + depth * 0.2), verts: ICO_VERTICES.map((v, n) => v.map((c, axis) => c * bumps[n] * squash[axis])),
          spin: [sign() * rand(0.6, 2), sign() * rand(0.6, 2)], angle: [rand(0, TAU), rand(0, TAU)],
          lightX: cx, lightY: cy, radius, phase: rand(0, TAU), height: 0, fall: 0, age: 0, life: S * 1.08, S, front: depth >= 0,
        });
      }
    }
    _drawRocks(dt) {
      this.rocks = this._advance(this.rocks, dt); this.rocks.sort((a, b) => a.ground - b.ground);
      for (const r of this.rocks) {
        const p = r.age / r.S;
        if (p < RELEASE) { const shiver = Math.sin(this.clock * 38 + r.phase) * r.radius * 0.008, drift = Math.sin(this.clock * 4 + r.phase) * r.radius * 0.04; r.height = r.lift * easeOut((p - r.rise) / (RELEASE - r.rise), 2.4) + (p > r.rise ? shiver + drift * ramp(p, 0.3, 0.5) : 0); }
        else { r.fall += 1700 * (r.radius / BASE_RADIUS) * dt; r.height -= r.fall * dt; if (r.height < 0) { r.height = 0; r.fall *= -0.28; } }
        if (r.height > 1) { r.angle[0] += r.spin[0] * dt; r.angle[1] += r.spin[1] * dt; }
        const y = r.ground - Math.max(0, r.height) - r.size * 0.45, alpha = Math.min(1, r.age * 9, (r.life - r.age) * 7), ctx = this._layer(r);
        ctx.globalAlpha = alpha * 0.45 * (1 - clamp01(r.height / (r.radius * 2.4))); ctx.fillStyle = '#0a0418'; ctx.beginPath(); ctx.ellipse(r.x, r.ground, r.size * 1.05, r.size * 0.32, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = alpha; this._drawRock(ctx, r, y);
      }
    }
    _drawRock(ctx, r, y) {
      const [sx, cx] = [Math.sin(r.angle[0]), Math.cos(r.angle[0])], [sy, cy] = [Math.sin(r.angle[1]), Math.cos(r.angle[1])];
      const v = r.verts.map(([a, b, c]) => { const x = a * cy + c * sy, z = c * cy - a * sy; return [x, b * cx - z * sx, b * sx + z * cx]; });
      const lx = r.lightX - r.x, ly = r.lightY - y, distance = Math.hypot(lx, ly) || 1, near = clamp01(1.5 - distance / (r.radius * 2.6));
      for (const [i, j, k] of ICO_FACES) {
        const [a, b, c] = [v[i], v[j], v[k]], [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], [wx, wy, wz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const nl = Math.hypot(nx, ny, nz) || 1;
        const outward = nx * (a[0] + b[0] + c[0]) + ny * (a[1] + b[1] + c[1]) + nz * (a[2] + b[2] + c[2]) < 0 ? -1 : 1;
        nx *= outward / nl; ny *= outward / nl; nz *= outward / nl; if (nz <= 0) continue;
        const sky = 0.26 + 0.5 * Math.max(0, -ny * 0.8 + nz * 0.35), violet = Math.max(0, ((nx * lx + ny * ly) / distance) * 0.85 + nz * 0.2) * near;
        const color = [118 * sky + 190 * violet, 106 * sky + 92 * violet, 128 * sky + 255 * violet].map((n) => Math.min(255, n) | 0);
        ctx.fillStyle = ctx.strokeStyle = `rgb(${color.join(',')})`; ctx.lineWidth = 0.6; ctx.beginPath();
        [a, b, c].forEach((q, n) => (n ? ctx.lineTo(r.x + q[0] * r.size, y + q[1] * r.size) : ctx.moveTo(r.x + q[0] * r.size, y + q[1] * r.size)));
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    _castTorrent({ caster, aim, targetEl, S }, colors, { detail, blast, embers, drop = 0 }) {
      const { cx, cy, radius, k } = caster, heading = Math.atan2(aim.cy - cy, aim.cx - cx);
      const mouth = { x: cx + Math.cos(heading) * radius * 0.66, y: cy + Math.sin(heading) * radius * 0.66 + radius * (drop - 0.12) };
      const main = sampleColors(colors, 0.38), glow = `#${main.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
      this._gather(mouth.x, mouth.y, radius, k, S, embers);
      this._flare(cx, caster.floor, radius * 4, radius * 1.1, glow, 0.8, 0, S * 0.95);
      this._addFlame({ mode: 2, front: true, detail, colors, from: mouth, radius, life: S * 0.24, update: (f, p) => { f.power = 0.42 * ramp(p, 0.1, 0.66) * (1 - ramp(p, 0.72, 1)); } });
      this._addFlame({ mode: 0, front: true, detail, colors, from: mouth, to: { x: aim.cx - Math.cos(heading) * aim.radius * 0.6, y: aim.cy }, radius: radius * 0.72, life: S, update: (f, p) => { f.head = clamp01((p - CHARGE) / (HIT - CHARGE)) * 1.02; f.tail = clamp01((p - 0.58) / 0.14) * 1.15; } });
      // 打中後的大火燒在角色後面，角色的輪廓才看得清楚
      this._addFlame({ mode: 0, detail, colors, from: { x: aim.cx, y: aim.cy }, to: { x: aim.cx, y: aim.cy + aim.radius * 0.3 }, radius: aim.radius * 0.86, life: S, update: (f, p) => { f.impact = blast * ramp(p, HIT - 0.02, HIT + 0.07) * (1 - ramp(p, 0.6, 0.92)); } });
      this._emit(S * CHARGE, S * 0.6, 0.03, () => { const t = Math.random(); this._burstBits(lerp(mouth.x, aim.cx, t), lerp(mouth.y, aim.cy, t) + spread(radius * 0.7 * t), 1, k, embers, { angle: [heading - 0.7, heading + 0.7], gravity: -300, size: [2, 8] }); });
      this._after(S * HIT, () => {
        this._shake(detail ? 11 : 8, k); this._hit(targetEl); this._impact(aim.cx, aim.cy, aim.radius * 1.5, S, colors === FIRE ? FIRE : PLASMA_SLASH, 22);
        this._burstBits(aim.cx, aim.cy, detail ? 26 : 20, aim.k, embers, { speed: [220, 720], life: [0.3, 0.7] });
        this._ring({ x: aim.cx, y: aim.floor, from: aim.radius * 0.4, to: aim.radius * 2.4, life: S * 0.28, k: aim.k, width: 9, layers: makeLayers(colors, 4, 1.3, 0.3) });
        this._flare(aim.cx, aim.floor, aim.radius * 5.4, aim.radius * 1.5, glow, 1, 0, S * 0.6);
      });
      this._emit(S * HIT, S * 0.78, 0.028, () => this._burstBits(aim.cx + spread(aim.radius * 2.2), aim.floor - Math.random() * aim.radius, 1, aim.k, embers, { angle: [-Math.PI * 0.72, -Math.PI * 0.28], speed: [120, 420], gravity: -160, life: [0.35, 0.8], size: [2, 7] }));
    }
  }

  /* ==================== 6. 十四種技能 ==================== */
  const SKILLS = {
    electric_bolt({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k } = caster, heading = Math.atan2(aim.cy - cy, aim.cx - cx);
      this._gather(cx, cy, radius, k, S, ELECTRIC);
      this._emit(0, S * 0.7, 0.06, () => this._crackle(caster, 1));
      this._flare(cx, cy, radius * 5, radius * 5, '#ffd92e', 0.6, 0, S * 0.85);
      this._after(S * CHARGE, () => {
        const release = S * (RELEASE - CHARGE);
        this._star(cx, cy, radius * 1.7, S * 0.2, { front: false, alpha: 0.8 });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + spread(0.4);
          this._bolt({ make: () => { const angle = a + spread(0.35), reach = radius * rand(1.2, 1.7); return this._zigzag(cx + Math.cos(angle) * radius * 0.6, cy + Math.sin(angle) * radius * 0.6, cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach, 6.5 * k, 0.22, 4, 1); }, delay: rand(0, 0.06), life: release * rand(0.75, 1), front: Math.sin(a) > -0.2 });
        }
        [0, -1, 1].forEach((lane) => this._bolt({ make: () => this._zigzag(cx + Math.cos(heading) * radius * 0.55, cy + Math.sin(heading) * radius * 0.55 + lane * radius * 0.3, aim.cx - Math.cos(heading) * aim.radius * 0.5 + spread(aim.radius * 0.3), aim.cy + lane * aim.radius * 0.3 + spread(aim.radius * 0.4), (lane ? 7 : 14) * k, lane ? 0.17 : 0.12, lane ? 7 : 6, lane ? 1 : 2), grow: S * (HIT - CHARGE) - (lane ? 0.02 : 0), delay: lane ? 0.02 : 0, life: release * 0.8 }));
      });
      this._after(S * HIT, () => { this._shake(11, k); this._hit(targetEl); this._skyStrike(aim, S); });
      this._emit(S * HIT, S * 0.8, 0.06, () => { this._crackle(aim, 1, 1.12); this._burstBits(aim.cx, aim.cy, 2, aim.k, ELECTRIC, { life: [0.18, 0.4], size: [2, 6] }); });
    },
    electric_orb({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k } = caster, dir = aim.cx >= cx ? 1 : -1;
      const start = { x: cx - dir * radius * 0.95, y: cy - radius * 0.75 }, peak = Math.min(radius * 1.1, start.y * 0.7);
      const path = (t) => ({ x: lerp(start.x, aim.cx, t), y: lerp(start.y, aim.cy, t) - Math.sin(Math.PI * t) * peak });
      const orb = { ...start }, travel = (p) => ramp(p, CHARGE, HIT) * 0.35 + clamp01((p - CHARGE) / (HIT - CHARGE)) * 0.65;
      this._gather(start.x, start.y, radius, k, S, ELECTRIC);
      this._flare(start.x, start.y, radius * 4, radius * 4, '#ffd92e', 0.75, 0, S * 0.22);
      this._addFlame({ mode: 2, detail: true, colors: ELECTRIC, from: orb, radius, life: S * (HIT + 0.02), update: (f, q) => { const p = q * (HIT + 0.02); Object.assign(orb, path(travel(p))); f.front = p > CHARGE; f.power = 0.46 * ramp(p, 0.01, CHARGE) * (1 + Math.sin(f.age * 40) * 0.04); } });
      for (let i = 0; i < 3; i++) {
        const tilt = (i / 3) * Math.PI;
        this._bolt({ at: orb, life: S * HIT, front: i !== 1, make: (q) => { const grow = ramp(q * HIT, 0.01, CHARGE), spin = this.clock * 11 + i * 2.1; return [this._kink(Array.from({ length: 7 }, (_, n) => { const a = spin + n * 0.42, [ex, ey] = [Math.cos(a) * radius * 0.72 * grow, Math.sin(a) * radius * 0.26 * grow]; return { x: ex * Math.cos(tilt) - ey * Math.sin(tilt), y: ex * Math.sin(tilt) + ey * Math.cos(tilt), w: 4.5 * k * Math.sin((Math.PI * (n + 0.4)) / 7) }; }), 7 * k)]; } });
      }
      this._tail(orb, radius * 0.72, S * CHARGE, S * HIT, '#ffc21f', '#fff3a6');
      this._emit(S * CHARGE, S * HIT, 0.02, () => { this._burstBits(orb.x, orb.y, 1, k, ['#ffd92e', '#fff396', '#e8fbff', '#9fe8ff'], { speed: [40, 240], life: [0.2, 0.45], size: [2, 7] }); if (Math.random() < 0.4) this._crackle({ cx: orb.x, cy: orb.y, radius: radius * 0.6, k }, 1); });
      this._after(S * HIT, () => {
        const { cx: tx, cy: ty, radius: tr, k: tk } = aim;
        this._shake(9, k); this._hit(targetEl); this._impact(tx, ty, tr * 1.7, S, ELECTRIC, 30);
        this._ring({ x: tx, y: aim.floor, from: tr * 0.4, to: tr * 2.3, life: S * 0.3, k: tk, layers: makeLayers(ELECTRIC, 5, 1.3, 0.3) });
        this._flare(tx, aim.floor, tr * 5.4, tr * 1.5, '#ffd92e', 1, 0, S * 0.5); this._flare(tx, ty, tr * 5, tr * 5, '#ffd92e', 0.7, 0, S * 0.5);
        this._burstBits(tx, ty, 20, tk, ELECTRIC, { speed: [200, 640] });
        for (let i = 0; i < 5; i++) {
          const meridian = i < 3, base = (i / 3) * Math.PI, latitude = (i - 3.5) * 0.7;
          [false, true].forEach((back) => this._bolt({ life: S * rand(0.26, 0.34), front: !back, make: (q) => { const r = tr * lerp(0.7, 1.35, easeOut(q * 2.4)), turn = base + this.clock * 2.2; return [this._kink(Array.from({ length: 8 }, (_, n) => { const s = n / 7, jitter = 1 + spread(0.1), w = 4.2 * tk * (0.35 + Math.sin(Math.PI * s)); if (meridian) { const side = Math.cos(turn) * (back ? -1 : 1); return { x: tx + Math.sin(Math.PI * s) * side * r * jitter, y: ty - Math.cos(Math.PI * s) * r * jitter, w }; } const ring = Math.cos(latitude) * r * jitter; return { x: tx - Math.cos(Math.PI * s) * ring, y: ty + Math.sin(latitude) * r + Math.sin(Math.PI * s) * ring * (back ? -0.22 : 0.22), w }; }), 5 * tk)]; } }));
        }
      });
      this._emit(S * HIT, S * 0.76, 0.07, () => { this._crackle(aim, 1, 1.15); this._burstBits(aim.cx, aim.cy, 2, aim.k, ELECTRIC, { life: [0.18, 0.4], size: [2, 6] }); });
    },
    speed_dash({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k, floor } = caster, heading = Math.atan2(aim.cy - cy, aim.cx - cx), [ux, uy] = [Math.cos(heading), Math.sin(heading)];
      const gap = Math.max(radius, Math.hypot(aim.cx - cx, aim.cy - cy) - aim.radius * 0.7), point = (along, across) => [cx + ux * along - uy * across, cy + uy * along + ux * across], front = (p) => gap * ramp(p, CHARGE - 0.01, HIT);
      this._gather(cx, cy, radius, k, S, ['#ffffff', '#fff3a6', '#ffe27a']);
      this._flare(cx, cy, radius * 3.6, radius * 3.6, '#fff3a6', 0.7, 0, S * 0.26);
      this._emit(S * 0.05, S * 0.24, 0.03, () => this._puff(cx - ux * radius * 0.4 + spread(radius), floor, k, DUST, { vx: -ux * rand(90, 260) * k, vy: rand(-40, -10) * k, size: rand(14, 26) * k, grow: rand(20, 40) * k, life: rand(0.35, 0.6), front: Math.random() > 0.4 }));
      this._emit(S * CHARGE, S * 0.42, 0.022, (q) => { const p = lerp(CHARGE, 0.42, q), across = spread(radius * 2), center = 1 - Math.abs(across) / radius, head = front(p) * rand(0.75, 1) + radius * 0.3, length = radius * rand(1.2, 2.6) * (0.6 + center), [x1, y1] = point(Math.max(-radius * 0.6, head - length), across), [x2, y2] = point(head, across * 0.86); this._needle(x1, y1, x2, y2, rand(3, 9) * k * (0.5 + center), LAYERS.dash, S * rand(0.1, 0.2), { front: Math.random() > 0.35 }); });
      [-0.55, 0.02, 0.6].forEach((lane, i) => this.ribbons.push({ delay: S * CHARGE, age: 0, life: S * 0.42, layers: i === 1 ? LAYERS.dash : [[1.2, '#fff3a6'], [0.6, '#ffffff']], alpha: 0.72, front: i !== 0, build: (q) => { const p = CHARGE + q * 0.42, head = front(p), tail = gap * ramp(p, HIT - 0.02, 0.56) - radius * 0.4 * (1 - q); if (head - tail < 4) return []; return [Array.from({ length: 30 }, (_, n) => { const s = n / 29, along = lerp(tail, head, s), wave = Math.sin(along / radius * 1.7 - p * 40 + i) * radius * 0.08, [x, y] = point(along, lane * radius * (1 - s * 0.3) + wave); return { x, y, w: (i === 1 ? 15 : 8) * k * Math.sin(Math.PI * s ** 1.6) * (1 - ramp(q, 0.55, 1)) }; })]; } }));
      [1, 0.62].forEach((scale, i) => this.ribbons.push({ delay: S * CHARGE, age: 0, life: S * (HIT - CHARGE), layers: LAYERS.dash, front: true, build: (q) => { const head = front(CHARGE + q * (HIT - CHARGE)) + radius * (0.55 - i * 0.3); return [Array.from({ length: 31 }, (_, n) => { const s = (n / 30) * 2 - 1, [x, y] = point(head - s * s * radius * 1.15 * scale, s * radius * 0.95 * scale); return { x, y, w: 10 * k * (1 - s * s) ** 0.8 * scale }; })]; } }));
      this._after(S * HIT, () => {
        const [hx, hy] = point(gap, 0); this._shake(7, k); this._hit(targetEl);
        [[1.25, 0, 7], [0.85, 0.05, 5]].forEach(([size, delay, width]) => this._ring({ x: hx, y: hy, from: radius * 0.25, to: radius * size, ratio: 0.42, rot: heading + Math.PI / 2, split: false, delay: S * delay, life: S * 0.3, k, width, layers: LAYERS.dash }));
        this._star(hx, hy, radius * 1.15, S * 0.2, { cross: true, points: 8, seed: 0, alpha: 0.85, colors: ['#ffe27a', '#fff3a6', '#ffffff', '#ffffff'] });
        this._flare(hx, hy, radius * 3, radius * 3, '#fff3a6', 0.7, 0, S * 0.3);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + spread(0.25), r = radius * rand(0.8, 1.3); this._needle(hx + Math.cos(a) * radius * 0.4, hy + Math.sin(a) * radius * 0.4, hx + Math.cos(a) * r, hy + Math.sin(a) * r, rand(3, 6) * k, LAYERS.dash, S * rand(0.14, 0.26)); }
        this._burstBits(hx, hy, 14, k, ['#ffffff', '#fff3a6', '#ffe27a'], { speed: [220, 640], size: [3, 8] });
        for (let i = 0; i < 7; i++) this._puff(aim.cx + spread(aim.radius * 1.4), aim.floor, aim.k, DUST, { vx: sign() * rand(60, 330) * k, vy: rand(-70, -12) * k, size: rand(18, 34) * k, grow: rand(28, 58) * k, alpha: 0.55, life: S * rand(0.28, 0.5), front: Math.random() > 0.7 });
      });
      this._emit(S * HIT, S * 0.6, 0.09, () => this._puff(aim.cx + spread(aim.radius * 2.6), aim.floor, k, DUST, { alpha: 0.55, vx: spread(150) * k, vy: rand(-46, -12) * k, size: rand(12, 24) * k, grow: rand(20, 42) * k, life: S * rand(0.16, 0.24), front: Math.random() > 0.5 }));
    },
    fire_beam(ctx) { this._castTorrent(ctx, FIRE, { detail: false, blast: 1, drop: 0.5, embers: ['#ff6e14', '#ffd02b', '#ffe98a', '#fffbe0'] }); }, // 從手的高度噴出
    fire_torrent(ctx) {
      const { caster, aim, S } = ctx;
      this._castTorrent(ctx, FIRE, { detail: false, blast: 1, embers: ['#ff6e14', '#ffd02b', '#ffe98a', '#fffbe0'] });
      this._emit(S * 0.72, S * 0.86, S * 0.04, () => this._puff(aim.cx + spread(aim.radius * 1.5), aim.cy - rand(0, 1) * aim.radius, aim.k, SMOKE, { vx: spread(60) * aim.k, vy: rand(-120, -60) * aim.k, size: rand(16, 30) * aim.k, grow: rand(24, 44) * aim.k, alpha: 0.4, front: false, life: S * rand(0.16, 0.24) }));
      this._after(S * 0.8, () => this._puff(caster.cx, caster.cy - caster.radius * 0.9, caster.k, SMOKE, { vy: -60 * caster.k, size: 22 * caster.k, alpha: 0.4, life: S * 0.24, front: false }));
    },
    emerald_slash({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k } = caster, heading = Math.atan2(aim.cy - cy, aim.cx - cx);
      this._gather(cx, cy, radius, k, S, EMERALD.slice(1));
      this._addPillar(caster, S, EMERALD, { up: [0, 0.12], down: [0.2, 0.42], size: 0.62, alpha: 0.7 });
      this._flare(cx, caster.floor, radius * 4.2, radius * 1.1, '#22c55e', 0.9, 0, S * 0.5);
      this._emit(S * CHARGE, S * 0.28, 0.022, (q) => { const across = spread(radius * 1.1), x = lerp(cx, aim.cx, q), y = lerp(cy, aim.cy, q) + across, length = radius * rand(1, 2); this._needle(x - Math.cos(heading) * length, y - Math.sin(heading) * length, x, y - across * 0.15, rand(4, 10) * k, LAYERS.emerald, S * rand(0.09, 0.16)); });
      const { cx: tx, cy: ty, radius: tr, k: tk } = aim, facing = Math.cos(heading) >= 0 ? 1 : -1;
      [[0.28, 0.82 * facing, 1], [0.37, Math.PI - 0.82 * facing, 1.08]].forEach(([when, angle, size], stroke) => {
        this._claw(aim, angle, stroke ? -1 : 1, { delay: S * when, life: S * (0.8 - when), layers: [...LAYERS.emerald, [0.12, '#fff8dc']], size, reveal: 0.2 });
        this._after(S * (when + 0.025), () => {
          this._shake(stroke ? 8 : 5, k); this._hit(targetEl);
          this._star(tx, ty, tr * (1.1 + stroke * 0.3), S * 0.2, { colors: EMERALD, points: 18, front: false, alpha: 0.65 });
          this._ring({ x: tx, y: aim.floor, from: tr * 0.3, to: tr * (1.7 + stroke * 0.5), life: S * 0.3, k: tk, width: 8, layers: LAYERS.emerald });
          for (let i = 0; i < Math.round(13 * this.density); i++) { const a = angle + (Math.random() > 0.5 ? Math.PI : 0) + spread(1.9), v = rand(160, 620) * tk; this._bit({ x: tx + spread(tr), y: ty + spread(tr), vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.6, gravity: 260 * tk, size: rand(4, 9) * tk, color: pick(['#0b8c42', '#22c55e', '#22c55e']), shine: pick(['#7ef2a6', '#f2fff7']), life: rand(0.35, 0.8), spin: sign() * rand(4, 12) }); }
        });
      });
      this._flare(tx, ty, tr * 5, tr * 5, '#22c55e', 0.75, S * 0.28, S * 0.8);
      this._emit(S * 0.4, S * 0.75, 0.05, () => this._bit({ x: tx + spread(tr * 2.4), y: ty + spread(tr * 1.8), vx: spread(80) * tk, vy: rand(-110, -20) * tk, size: rand(4, 9) * tk, color: '#22c55e', shine: '#f2fff7', life: rand(0.3, 0.6), spin: sign() * rand(3, 8) }));
    },
    shadow_slash({ caster, aim, targetEl, S }) { // 最終 BOSS 的爪擊：三道暗紫爪痕加碎片
      const { cx, cy, radius, k } = caster, { cx: tx, cy: ty, radius: tr, k: tk } = aim, angle = -0.95;
      this._shake(10, k); this._hit(targetEl);
      this._star(tx, ty, tr * 1.5, S * 0.22, { colors: VIOLET, points: 20, front: false, alpha: 0.7 });
      this._ring({ x: tx, y: aim.floor, from: tr * 0.3, to: tr * 2.5, life: S * 0.36, k: tk, width: 9, layers: LAYERS.violet });
      this._flare(tx, ty, tr * 5, tr * 5, '#7a22d8', 0.8, 0, S * 0.6);
      this._claw(aim, angle, 1, { life: S * 0.6, layers: [...LAYERS.lilac, [0.12, '#ffffff']], reveal: 0.2 });
      this._flare(cx, cy, radius * 3.4, radius * 3.4, '#7a22d8', 0.6, 0, S * 0.4);
      this._burstBits(tx, ty, 20, tk, ['#2a0f52', '#6b22c9', '#c084fc', '#f3e4ff'], { speed: [180, 640], life: [0.3, 0.7] });
      this._emit(0, S * 0.4, 0.06, () => this._puff(tx + spread(tr * 1.6), aim.floor - rand(0, 0.8) * tr, tk, '#3a1a5e', { vx: spread(80) * tk, vy: rand(-110, -40) * tk, size: rand(14, 26) * tk, grow: rand(20, 40) * tk, alpha: 0.5, front: false, life: S * rand(0.3, 0.5) }));
    },
    heavy_hit({ caster, aim, targetEl, S }) { // 斬殺技命中：裂痕已經畫在圖裡，這裡只加震動、衝擊環和碎片
      const { cx: tx, cy: ty, radius: tr, k: tk } = aim;
      this._shake(14, caster.k); this._hit(targetEl);
      this._star(tx, ty, tr * 1.9, S * 0.2, { colors: VIOLET, points: 26, front: false, alpha: 0.8 });
      [[3, 0, 11], [2, 0.05, 7]].forEach(([size, delay, width]) => this._ring({ x: tx, y: aim.floor, from: tr * 0.3, to: tr * size, delay, life: S * 0.4, k: tk, width, layers: LAYERS.violet }));
      this._flare(caster.cx, caster.cy, caster.radius * 3.6, caster.radius * 3.6, '#5b18b8', 0.7, 0, S * 0.5);
      this._flare(tx, ty, tr * 6, tr * 6, '#8a2be2', 0.9, 0, S * 0.7);
      this._burstBits(tx, ty, 30, tk, ['#2a0f52', '#6b22c9', '#e07bff', '#ffffff'], { speed: [240, 820], life: [0.35, 0.8] });
    },
    soft_impact({ caster, aim, targetEl, S }) { // 亂打：小衝擊和煙塵
      const { cx: tx, cy: ty, radius: tr, k: tk } = aim, x = tx + spread(tr), y = ty + spread(tr * 0.8);
      this._shake(6, caster.k); this._hit(targetEl);
      this._flare(caster.cx, caster.cy, caster.radius * 3, caster.radius * 3, '#8a4ae0', 0.5, 0, S * 0.4);
      this._star(x, y, tr * 0.62, S * 0.16, { alpha: 0.85, colors: ['#ff8fb8', '#ffd1e2', '#ffffff', '#ffffff'], points: 12, front: true });
      this._burstBits(x, y, 12, tk, ['#ff8fb8', '#ffd84d', '#ffffff'], { speed: [140, 460], life: [0.25, 0.55] });
      for (let i = 0; i < 4; i++) this._puff(tx + spread(tr * 1.8), aim.floor, tk, '#e9d7dc', { vx: sign() * rand(60, 220) * tk, vy: rand(-50, -12) * tk, size: rand(14, 24) * tk, grow: rand(20, 40) * tk, alpha: 0.6, life: S * rand(0.35, 0.55), front: false });
    },
    // 噴火龍 Y：進化光芒爆開。圖裡已經有光球和火焰，這裡只加光環和火花，不蓋住角色
    solar_flare({ caster, S }) {
      const { cx, cy, radius, k, floor } = caster;
      this.whiteout = 0.2; this._shake(11, k);
      this._flare(cx, cy, radius * 6, radius * 6, '#ff9a1f', 0.9, 0, S * 0.7);
      this._flare(cx, floor, radius * 6, radius * 1.6, '#ff7a14', 1, 0, S * 0.7);
      [[4.4, 0, 13], [3, 0.08, 9]].forEach(([size, delay, width]) => this._ring({ x: cx, y: floor - radius * 0.12, from: radius * 0.4, to: radius * size, delay: S * delay, life: S * 0.5, k, width, ratio: 0.3, layers: makeLayers(FIRE, 5, 1.3, 0.3) }));
      this._burstBits(cx, cy, 32, k, FIRE, { speed: [260, 860], life: [0.35, 0.85], size: [3, 9] });
    },
    // 日輪電球：圓圓的火球帶兩圈電環，後面拖一條慢慢變細、變淡的光尾，打到才爆開
    solar_orb({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k } = caster, dir = aim.cx >= cx ? 1 : -1, r = radius * 0.62;
      const start = { x: cx + dir * radius * 0.92, y: cy + radius * 0.16 }, orb = { ...start }, end = { x: aim.cx - dir * aim.radius * 0.35, y: aim.cy };
      const move = () => { const t = clamp01((this.clock - born) / (S * HIT)) ** 1.25; orb.x = lerp(start.x, end.x, t); orb.y = lerp(start.y, end.y, t); }, born = this.clock;
      this._flare(start.x, start.y, radius * 2.6, radius * 2.6, '#ffb02e', 0.8, 0, S * 0.28);
      this._addFlame({ mode: 2, front: true, detail: true, colors: FIRE, from: orb, radius: r, life: S * HIT, update: (f, q) => { move(); f.power = 0.72 * ramp(q, 0, 0.12); } });
      this._tail(orb, r, 0, S * HIT, '#ff7a14', '#ffd76a', move);
      [0.5, -0.7].forEach((tilt, i) => this.ribbons.push({ age: 0, life: S * HIT, layers: makeLayers(['#ff9a1f', '#ffd76a', '#fff6cf'], 4, 1.4, 0.4), sheer: true, front: true, build: (q) => { const size = r * 0.98 * ramp(q, 0, 0.15), turn = q * S * HIT * 20 * (i ? -1 : 1); return [Array.from({ length: 34 }, (_, n) => { const a = turn + (n / 33) * 5, [x, y] = [Math.cos(a) * size, Math.sin(a) * size * 0.32]; return { x: orb.x + x * Math.cos(tilt) - y * Math.sin(tilt), y: orb.y + x * Math.sin(tilt) + y * Math.cos(tilt), w: 5.5 * k * Math.sin((Math.PI * n) / 33) }; })]; } }));
      this._emit(0, S * HIT, 0.05, () => this._crackle({ cx: orb.x, cy: orb.y, radius: r * 0.8, k: k * 0.7 }, 1));
      this._emit(0, S * HIT, 0.03, () => this._burstBits(orb.x, orb.y, 1, k, ['#ffd02b', '#ff8a14', '#fffbe0'], { speed: [40, 200], life: [0.2, 0.4], size: [2, 5] }));
      this._after(S * HIT, () => {
        const { cx: tx, cy: ty, radius: tr, k: tk } = aim;
        this._shake(9, k); this._hit(targetEl); this._impact(tx, ty, tr * 1.4, S, FIRE, 22);
        this._ring({ x: tx, y: aim.floor, from: tr * 0.4, to: tr * 2.3, life: S * 0.34, k: tk, width: 9, layers: makeLayers(FIRE, 5, 1.3, 0.3) });
        this._flare(tx, ty, tr * 4.4, tr * 4.4, '#ffa63a', 0.95, 0, S * 0.66);
        this._burstBits(tx, ty, 22, tk, FIRE, { speed: [200, 620] });
        for (let i = 0; i < 4; i++) this._puff(tx + spread(tr * 1.8), ty - rand(0, 0.8) * tr, tk, '#6b5148', { vx: spread(160) * tk, vy: rand(-120, -40) * tk, size: rand(14, 22) * tk, grow: rand(20, 36) * tk, alpha: 0.5, life: S * rand(0.3, 0.5), front: false });
      });
      this._emit(S * HIT, S * 0.74, 0.06, () => this._crackle(aim, 1, 0.92));
    },
    heat_tackle(ctx) { this._tackle(ctx, ['#ff8a1f', '#ffd76a', '#ffffff'], '#ffd84d'); }, // 強化衝撞：只有撞擊的火花和煙塵
    blue_tackle(ctx) { this._tackle(ctx, ['#1e8bff', '#7ad8ff', '#ffffff']); }, // 蒼藍閃焰衝鋒：撞到才爆藍色火花，不蓋住本體
    // 伊布、仙子伊布：圖裡已經有爆炸，這裡只加震動、小火花和地上的光環，不蓋住敵人
    star_pop(ctx) { this._softPop(ctx, ['#ffd02b', '#fff3a6', '#ffffff'], '#ffd92e', 12, 7); },
    shadow_pop(ctx) { this._softPop(ctx, ['#6423bd', '#9b3dff', '#e0b8ff'], '#8a3df0', 12, 7); },
    petal_pop(ctx) { this._softPop(ctx, ['#ff8fb8', '#ffc4da', '#ffffff'], '#ff8fc0', 16, 7, 0.75); },
    moon_pop(ctx) { this._softPop(ctx, ['#ff9ed0', '#ffe0f0', '#ffffff'], '#ff9ed8', 12, 7, 0.4); },
    ribbon_pop(ctx) { this._softPop(ctx, ['#ff9ec2', '#ffe0ec', '#ffffff'], '#ffa8cc', 8, 3); },
    blue_pop(ctx) { this._softPop(ctx, ['#1e8bff', '#7ad8ff', '#f0fbff'], '#38bdf8', 14, 7); }, // 水和波導：打到時的藍色水花
    roar_pop(ctx) { const { aim } = ctx; this._softPop({ ...ctx, aim: { ...aim, cx: aim.cx - aim.radius * 0.3 } }, ['#7b55c8', '#c9b4ff', '#ffffff'], '#a88cf0', 10, 5); }, // 大聲咆哮：音波打在靠近嘴巴的那一側
    // 月亮伊布的景：月亮升到頭頂、月光灑下。招式的 aura 會在出招一開始放
    moon_rise(ctx) { this._moon(ctx, { size: 0.5, motes: 16, light: 0.85 }); },
    moon_full(ctx) {
      const { caster: c, S } = ctx; this._field(ctx, { art: 'moon_meadow', reach: 0.6, mid: 0.12, rise: 0.75 }); this._moon(ctx, { size: 0.62, motes: 26 });
      this._emit(S * 0.05, S * 0.6, 0.05, () => this._bit({ x: c.cx + spread(c.radius * 1.8), y: c.floor, vy: rand(-90, -30) * c.k, size: rand(2, 5) * c.k, color: pick(['#ffe27a', '#aab4ff', '#ffffff']), life: rand(0.4, 0.8), front: false }));
    },
    moon_eclipse(ctx) { // 終結技：打中那一刻剛好全蝕，月光同時照在對手身上
      const { aim, S } = ctx, at = 0.46; this._field(ctx, { art: 'moon_meadow', reach: 1.05, mid: 0.15, rise: 0.75, wide: 1.3, grow: 0.5 }); this._moon(ctx, { size: 0.7, eclipse: at, motes: 30 });
      this._after(at, () => { this.whiteout = 0.14; this._flare(aim.cx, aim.cy, aim.radius * 5, aim.radius * 5, '#a87aff', 0.6, 0, 0.8); this._star(aim.cx, aim.cy, aim.radius * 1.9, 0.5, { colors: ['#6b3ad0', '#c9a8ff', '#ffe9b0', '#ffffff'], points: 20, front: false, alpha: 0.75 }); });
      [[3.2, 0, 9], [2.2, 0.09, 6]].forEach(([size, d, width]) => this._ring({ x: aim.cx, y: aim.floor, from: aim.radius * 0.4, to: aim.radius * size, delay: at + d, life: S * 0.32, k: aim.k, width, layers: makeLayers(['#6b3ad0', '#c9a8ff', '#ffe9b0', '#ffffff'], 5, 1.3, 0.3) }));
    },
    // 仙子伊布的景：落花
    petal_drift(ctx) { this._branch(ctx, 0.46); this._petalFall(ctx, { count: 46, wide: 0.6, flowers: 3 }); this._flare(ctx.caster.cx, ctx.caster.floor, ctx.caster.radius * 3.4, ctx.caster.radius * 0.9, '#ff9ecb', 0.5, 0, ctx.S * 0.8); },
    petal_storm(ctx) { this._branch(ctx, 0.52); this._field(ctx, { art: 'petal_field', reach: 0.5, mid: 0.12 }); this._breeze(ctx, 0.46); this._petalFall(ctx, { count: 90, gust: 0.46, orbit: 18, flowers: 7 }); this._flare(ctx.caster.cx, ctx.caster.cy, ctx.caster.radius * 4, ctx.caster.radius * 4, '#ff9ecb', 0.4, 0, 0.8); },
    petal_sea(ctx) { this._aurora(ctx.S); this._branch(ctx, 0.58); this._field(ctx, { art: 'petal_field', reach: 1.1, mid: 0.4, wide: 1.3, grow: 0.62 }); this._breeze(ctx, 0.46); this._petalFall(ctx, { count: 120, gust: 0.46, orbit: 24, flowers: 12 }); this._flare(ctx.caster.cx, ctx.caster.cy, ctx.caster.radius * 4.6, ctx.caster.radius * 4.6, '#ff9ecb', 0.5, 0, 0.9); },
    tackle_puff(ctx) {
      const { aim, S } = ctx, tk = aim.k; this._softPop(ctx, ['#ffe27a', '#ffffff'], '#fff0b0', 7, 3);
      for (let i = 0; i < 3; i++) this._puff(aim.cx + spread(aim.radius * 1.4), aim.floor, tk, '#e2d6c6', { vx: sign() * rand(50, 160) * tk, vy: rand(-40, -10) * tk, size: rand(10, 18) * tk, grow: rand(14, 28) * tk, alpha: 0.5, life: S * rand(0.35, 0.55), front: false });
    },
    fairy_bloom({ caster, S }) { // 進化光芒爆開：粉色光環和花瓣往外飄
      const { cx, cy, radius, k, floor } = caster, colors = ['#ff9ec2', '#ffd1e2', '#a8dcff', '#ffffff'];
      this.whiteout = 0.16; this._shake(7, k);
      this._flare(cx, cy, radius * 5, radius * 5, '#ff9ecb', 0.7, 0, S * 0.7);
      [[3.8, 0, 10], [2.6, 0.08, 7]].forEach(([size, delay, width]) => this._ring({ x: cx, y: floor - radius * 0.12, from: radius * 0.4, to: radius * size, delay: S * delay, life: S * 0.5, k, width, ratio: 0.3, layers: makeLayers(['#ff7fb0', '#ffb8d6', '#ffffff'], 4, 1.3, 0.3) }));
      this._burstBits(cx, cy, 24, k, colors, { speed: [200, 620], life: [0.4, 0.95], size: [3, 8], spin: 6 });
    },
    moon_bloom({ caster, S }) { // 月亮伊布進化：金色月光的光環和光點往外散
      const { cx, cy, radius, k, floor } = caster;
      this.whiteout = 0.12; this._shake(6, k);
      this._flare(cx, cy, radius * 4.6, radius * 4.6, '#ffe27a', 0.55, 0, S * 0.7);
      [[3.6, 0, 9, ['#e8b93a', '#ffe88a', '#ffffff']], [2.5, 0.08, 6, ['#5a62d8', '#aab4ff', '#ffffff']]].forEach(([size, delay, width, colors]) => this._ring({ x: cx, y: floor - radius * 0.12, from: radius * 0.4, to: radius * size, delay: S * delay, life: S * 0.5, k, width, ratio: 0.3, layers: makeLayers(colors, 4, 1.3, 0.3) }));
      this._burstBits(cx, cy, 20, k, ['#ffe27a', '#fff6cf', '#aab4ff', '#ffffff'], { speed: [160, 540], life: [0.4, 0.95], size: [2, 6] });
    },
    azure_slash({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k } = caster, heading = Math.atan2(aim.cy - cy, aim.cx - cx);
      this._gather(cx, cy, radius, k, S, PLASMA_SLASH.slice(1));
      this._addPillar(caster, S, PLASMA, { up: [0, 0.12], down: [0.2, 0.42], size: 0.62, alpha: 0.7 });
      this._flare(cx, caster.floor, radius * 4.2, radius * 1.1, '#1e8bff', 0.9, 0, S * 0.5);
      this._emit(S * CHARGE, S * 0.28, 0.022, (q) => { const across = spread(radius * 1.1), x = lerp(cx, aim.cx, q), y = lerp(cy, aim.cy, q) + across, length = radius * rand(1, 2); this._needle(x - Math.cos(heading) * length, y - Math.sin(heading) * length, x, y - across * 0.15, rand(4, 10) * k, LAYERS.azure, S * rand(0.09, 0.16)); });
      const { cx: tx, cy: ty, radius: tr, k: tk } = aim, facing = Math.cos(heading) >= 0 ? 1 : -1;
      [[0.28, 0.82 * facing, 1], [0.37, Math.PI - 0.82 * facing, 1.08]].forEach(([when, angle, size], stroke) => {
        this._claw(aim, angle, stroke ? -1 : 1, { delay: S * when, life: S * (0.8 - when), layers: [...LAYERS.azure, [0.12, '#ffffff']], size, reveal: 0.2 });
        this._after(S * (when + 0.025), () => {
          this._shake(stroke ? 8 : 5, k); this._hit(targetEl);
          this._star(tx, ty, tr * (1.1 + stroke * 0.3), S * 0.2, { colors: PLASMA_SLASH, points: 18, front: false, alpha: 0.65 });
          this._ring({ x: tx, y: aim.floor, from: tr * 0.3, to: tr * (1.7 + stroke * 0.5), life: S * 0.3, k: tk, width: 8, layers: LAYERS.azure });
          for (let i = 0; i < Math.round(13 * this.density); i++) { const a = angle + (Math.random() > 0.5 ? Math.PI : 0) + spread(1.9), v = rand(160, 620) * tk; this._bit({ x: tx + spread(tr), y: ty + spread(tr), vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.6, gravity: 260 * tk, size: rand(4, 9) * tk, color: pick(['#0b4be0', '#1e8bff', '#1e8bff']), shine: pick(['#7ad8ff', '#f0fbff']), life: rand(0.35, 0.8), spin: sign() * rand(4, 12) }); }
        });
      });
      this._addFlame({ mode: 0, colors: PLASMA, detail: true, to: { x: tx, y: ty }, from: { x: tx, y: ty }, radius: tr * 0.9, life: S, update: (f, p) => { f.impact = 0.72 * ramp(p, 0.36, 0.44) * (1 - ramp(p, 0.62, 0.92)); } });
      this._flare(tx, ty, tr * 5, tr * 5, '#1e8bff', 0.75, S * 0.28, S * 0.8);
      this._emit(S * 0.4, S * 0.75, 0.05, () => this._bit({ x: tx + spread(tr * 2.4), y: ty + spread(tr * 1.8), vx: spread(80) * tk, vy: rand(-110, -20) * tk, size: rand(4, 9) * tk, color: '#1e8bff', shine: '#f0fbff', life: rand(0.3, 0.6), spin: sign() * rand(3, 8) }));
    },
    blue_plasma_fire(ctx) {
      this._castTorrent(ctx, PLASMA, { detail: true, blast: ctx.S > 1.6 ? 1.25 : 1.05, embers: ['#52beff', '#7ad8ff', '#a4e8ff', '#caf4ff', '#e6fbff', '#ffffff'] });
    },
    transform_burst({ caster, S }) {
      const { cx, cy, radius, k, floor } = caster, BURST = 0.45, COLORS = ['#38bdf8', '#c084fc', '#a8e6ff', '#ffffff'];
      this._gather(cx, cy, radius * 1.4, k, S, COLORS, BURST);
      this._flare(cx, floor, radius * 4.4, radius * 1.2, '#38bdf8', 0.8, 0, S * BURST);
      this._flare(cx, cy, radius * 4.6, radius * 4.6, '#7a5cff', 0.6, 0, S * BURST);
      for (let i = 0; i < 3; i++) this._ring({ x: cx, y: floor, from: radius * 1.9, to: radius * 0.5, delay: S * (0.04 + i * 0.12), life: S * 0.16, k, width: 7, layers: i % 2 ? LAYERS.lilac : LAYERS.azure });
      [[0, LAYERS.azure, 1], [Math.PI, LAYERS.lilac, 1], [0.5, LAYERS.azure, 0.42], [Math.PI + 0.5, LAYERS.lilac, 0.42]].forEach(([phase, layers, size]) => {
        this.ribbons.push({ age: 0, life: S * BURST, layers, front: true, build: (q) => { const head = easeOut(q / 0.7, 1.6), tail = ramp(q, 0.55, 1.05) * 0.85, squeeze = 1 - ramp(q, 0.72, 1) * 0.55; return [Array.from({ length: 96 }, (_, n) => { const s = n / 95, h = lerp(tail, head, s), a = phase + h * TAU * 1.55 + q * S * BURST * 9, reach = radius * (1.42 - h * 0.35) * squeeze, depth = Math.sin(a); return { x: cx + Math.cos(a) * reach, y: floor + depth * reach * 0.24 - h * radius * 2.55, w: 27 * k * size * Math.sin(Math.PI * clamp01(s * 0.98 + 0.01)) ** 0.7 * (1 + depth * 0.25) * (0.42 + 0.58 * Math.abs(depth)), back: depth < 0 }; })]; } });
      });
      this._emit(S * 0.05, S * BURST, 0.02, () => this._bit({ x: cx + spread(radius * 2.6), y: floor + spread(radius * 0.3), vy: rand(-420, -160) * k, size: rand(3, 7) * k, color: pick(COLORS), life: rand(0.25, 0.5), front: Math.random() > 0.4, stretch: 1.5 }));
      this._after(S * BURST, () => {
        this.whiteout = 0.35; this._shake(13, k);
        this._impact(cx, cy, radius * 2.4, S, ['#38bdf8', '#a8e6ff', '#ffffff', '#ffffff'], 26);
        for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + spread(0.16), r = radius * rand(2.2, 3.8); this._needle(cx + Math.cos(a) * radius * 0.35, cy + Math.sin(a) * radius * 0.35, cx + Math.cos(a) * r, cy + Math.sin(a) * r, rand(7, 15) * k, i % 2 ? LAYERS.lilac : LAYERS.azure, S * rand(0.18, 0.32), { front: false }); }
        [[4.4, 0, 14], [3.4, 0.05, 11], [2.4, 0.1, 8]].forEach(([size, delay, width], i) => this._ring({ x: cx, y: floor - radius * 0.15, from: radius * 0.4, to: radius * size, delay: S * delay, life: S * 0.38, k, width, ratio: 0.3, layers: i === 1 ? LAYERS.lilac : LAYERS.azure }));
        this._burstBits(cx, cy, 36, k, COLORS, { speed: [260, 900], life: [0.35, 0.85], size: [3, 10] });
        this._flare(cx, floor, radius * 6, radius * 1.7, '#38bdf8', 1, 0, S * 0.5);
      });
      this._addPillar(caster, S, AWAKEN, { detail: true, size: 1.08, up: [BURST, BURST + 0.05], down: [0.78, 1.04] });
      this._addPillar(caster, S, AWAKEN, { detail: true, size: 0.72, front: true, alpha: 0.5, up: [BURST, BURST + 0.05], down: [0.68, 1] });
      this._emit(S * 0.5, S * 0.88, 0.028, () => this._bit({ x: cx + spread(radius * 2.4), y: floor - Math.random() * radius, vy: rand(-330, -120) * k, vx: spread(60) * k, size: rand(3, 8) * k, color: pick(COLORS), life: rand(0.3, 0.6), front: Math.random() > 0.4 }));
    },
    psychic_telekinesis({ caster, target, targetEl, S }) {
      const { cx, cy, radius, k, floor } = caster;
      this._gather(cx, cy, radius, k, S, VIOLET.slice(1));
      this._addPillar(caster, S, VIOLET, { size: 0.85, alpha: 0.5 });
      this._flare(cx, floor, radius * 4.6, radius * 1.3, '#9b3dff', 0.85, 0, S * 0.95);
      [0.06, 0.28, 0.5].forEach((when) => this._ring({ x: cx, y: floor, from: radius * 0.4, to: radius * 2.4, delay: S * when, life: S * 0.42, k, width: 8 }));
      this._spawnRocks(caster, S, 9);
      this._emit(S * 0.05, S * RELEASE, 0.06, () => this._bit({ x: cx + spread(radius * 3), y: floor + spread(radius * 0.4), vy: rand(-170, -60) * k, size: rand(3, 7) * k, color: pick(['#9b3dff', '#d88cff']), shine: '#faf0ff', life: rand(0.4, 0.8), front: Math.random() > 0.4, spin: sign() * rand(2, 6) }));
      if (!target) return;
      const heading = Math.atan2(target.cy - cy, target.cx - cx), [ux, uy] = [Math.cos(heading), Math.sin(heading)], begin = radius * 0.6, length = Math.hypot(target.cx - cx, target.cy - cy) - target.radius * 0.55 - begin, life = S * (0.86 - CHARGE);
      const headAt = (q) => easeOut((q * (0.86 - CHARGE)) / (HIT - CHARGE), 1.4), tailAt = (q) => ramp(q, 0.78, 1);
      const beam = (q, reach, phase, width, core) => Array.from({ length: 80 }, (_, n) => { const s = n / 79, along = lerp(tailAt(q), headAt(q), s), a = phase + along * length / radius * 2.7 - q * life * 17, across = core ? 0 : Math.cos(a) * radius * reach * (0.35 + 0.65 * along), ends = Math.min(1, s * 7, (1 - s) * 7); return { x: cx + ux * (begin + along * length) - uy * across, y: cy + uy * (begin + along * length) + ux * across, w: width * k * ends * (core ? 1 + Math.sin(a * 2) * 0.12 : (1 + Math.sin(a) * 0.3) * (0.45 + 0.55 * Math.abs(Math.sin(a)))), back: !core && Math.sin(a) < 0 }; });
      const strand = (reach, phase, width, core = false) => this.ribbons.push({ delay: S * CHARGE, age: 0, life, layers: LAYERS.violet, sheer: true, front: true, build: (q) => (headAt(q) - tailAt(q) < 0.02 ? [] : [beam(q, reach, phase, width, core)]) });
      strand(0, 0, 12, true); strand(0.36, 0, 10); strand(0.36, Math.PI, 10);
      this._after(S * HIT, () => {
        const { cx: tx, cy: ty, radius: tr, k: tk } = target;
        this._shake(8, k); this._hit(targetEl); this._impact(tx, ty, tr * 1.7, S, VIOLET, 22);
        [0, 0.1].forEach((delay) => this._ring({ x: tx, y: ty, from: tr * 0.3, to: tr * 1.6, ratio: 0.45, rot: heading + Math.PI / 2, split: false, delay: S * delay, life: S * 0.28, k: tk, width: 6 }));
        this._flare(tx, ty, tr * 5, tr * 5, '#9b3dff', 0.8, 0, S * 0.5); this._burstBits(tx, ty, 18, tk, VIOLET.slice(1), { speed: [180, 560] });
      });
    },
    volt_rush({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k, floor } = caster, { cx: tx, cy: ty, radius: tr, k: tk } = aim, dir = tx >= cx ? 1 : -1;
      this._gather(cx, cy, radius, k, S, ELECTRIC); this._emit(0, S * 0.3, 0.03, () => this._crackle(caster, 2));
      this._flare(cx, cy, radius * 4.6, radius * 4.6, '#ffd92e', 0.75, 0, S * 0.32);
      this._emit(S * 0.08, S * 0.22, 0.03, () => this._puff(cx - dir * radius * 0.4 + spread(radius), floor, k, DUST, { vx: -dir * rand(90, 240) * k, size: rand(14, 24) * k, grow: rand(20, 36) * k, life: rand(0.3, 0.5), front: Math.random() > 0.5 }));
      const dash = (points, when, travel, width) => {
        this._bolt({ delay: S * when, grow: S * travel, life: S * (travel + 0.13), make: () => { const main = this._kink(points.map(([x, y], i) => ({ x: x + spread(width * 0.5), y: y + spread(width * 0.5), w: width * (0.55 + 0.45 * Math.sin((Math.PI * (i + 0.6)) / points.length)) })), width), [a, b] = [points[0], points[points.length - 1]]; return [main, ...this._zigzag(a[0], a[1], b[0], b[1], width * 0.4, 0.2, 7, 1)]; } });
        const position = (q) => { const n = clamp01(q) * (points.length - 1), i = Math.min(points.length - 2, Math.floor(n)); return [lerp(points[i][0], points[i + 1][0], n - i), lerp(points[i][1], points[i + 1][1], n - i)]; };
        this._emit(S * when, S * (when + travel), 0.01, (q) => { const [x, y] = position(q), [px, py] = position(q - 0.3), off = spread(radius * 0.9); this._needle(px, py + off, x, y + off * 0.7, rand(4, 9) * k, LAYERS.dash, S * rand(0.08, 0.14)); this._burstBits(x, y, 2, k, ELECTRIC, { speed: [80, 320], life: [0.18, 0.4] }); });
        this._after(S * (when + travel * 0.5), () => this._star(...position(0.5), radius * 0.9, S * 0.1, { points: 16 }));
      };
      const mid = (t, lift) => [lerp(cx, tx, t), lerp(cy, ty, t) + lift * radius];
      dash([[cx, cy], mid(0.3, -0.85), mid(0.62, 0.6), [tx, ty]], CHARGE, HIT - CHARGE, 26 * k);
      [[0.4, -0.75, -1.5], [0.52, 0.15, 1.6], [0.64, 1.35, -1.6]].forEach(([when, angle, reach], i) => { const [x, y] = [Math.cos(angle) * tr * reach * dir, Math.sin(angle) * tr * reach]; dash([[tx - x, ty - y], [tx - x * 0.2, ty + y * 0.25], [tx + x, ty + y]], when - 0.05, 0.05, (20 + i * 5) * tk); });
      [HIT, 0.4, 0.52, 0.64].forEach((when, i, all) => this._after(S * when, () => {
        const last = i === all.length - 1; this._shake(last ? 14 : 7, k); if (i === 0 || last) this._hit(targetEl);
        this._star(tx, ty, tr * (last ? 2.5 : 1.5), S * (last ? 0.22 : 0.1), { points: last ? 44 : 26 });
        this._burstBits(tx, ty, last ? 40 : 14, tk, ELECTRIC, { speed: [200, last ? 720 : 480] });
        if (last) {
          this._ring({ x: tx, y: aim.floor, from: tr * 0.4, to: tr * 3, life: S * 0.28, k: tk, layers: makeLayers(ELECTRIC, 5, 1.3, 0.3) });
          for (let n = 0; n < 9; n++) { const a = (n / 9) * TAU + spread(0.3); this._bolt({ life: S * 0.18, make: () => this._zigzag(tx, ty, tx + Math.cos(a) * tr * rand(1.6, 2.4), ty + Math.sin(a) * tr * rand(1.4, 2.1), 11 * tk, 0.2, 4, 1) }); }
        }
      }));
      this._flare(tx, aim.floor, tr * 5, tr * 1.4, '#ffd92e', 1, S * HIT, S * 0.86);
      this._emit(S * HIT, S * 0.9, 0.045, () => this._crackle(aim, 2));
    },
    thunder_storm({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k } = caster, { cx: tx, radius: tr, k: tk, floor } = aim;
      this._gather(cx, cy, radius, k, S, ELECTRIC); this._emit(0, S * 0.65, 0.07, () => this._crackle(caster, 1));
      this._flare(cx, cy, radius * 4.4, radius * 4.4, '#ffd92e', 0.55, 0, S * 0.75);
      this._bolt({ delay: S * 0.08, grow: S * 0.07, life: S * 0.2, make: () => this._zigzag(cx, cy - radius * 0.5, lerp(cx, tx, 0.3), -20, 18 * k, 0.14, 6, 1) });
      const skyline = Math.max(tr * 0.1, 6), clouds = Math.round(16 * Math.max(0.6, this.density));
      for (let i = 0; i < clouds; i++) { const side = (i / (clouds - 1)) * 2 - 1; this._puff(tx + side * tr * 2.3 + spread(tr * 0.3), skyline + spread(tr * 0.3) - Math.abs(side) * tr * 0.2, tk, STORM, { delay: S * rand(0.05, 0.17), vx: -side * 14 * tk, vy: 0, size: tr * rand(0.36, 0.52), grow: tr * 0.2, alpha: 0.9, life: S * rand(0.78, 0.86), front: i % 3 !== 0 }); }
      this._emit(S * 0.16, S * 0.78, 0.05, () => { const x = tx + spread(tr * 3.4); this._bolt({ life: 0.1, make: () => this._zigzag(x, skyline, x + spread(tr * 1.6), skyline + rand(0, 0.4) * tr, 6 * tk, 0.25, 4) }); });
      [[HIT, -0.95, 12], [0.42, 1, 13], [0.53, -0.8, 14], [0.65, 0.3, 24]].forEach(([when, offset, width], i, all) => this._after(S * when, () => {
        const last = i === all.length - 1, x = tx + offset * tr;
        this._bolt({ grow: 0.05, life: S * (last ? 0.22 : 0.13), make: () => this._zigzag(x + tr * 0.25 * (i % 2 ? 1 : -1), skyline, x, floor, width * tk, 0.13, 6, last ? 2 : 1), front: !last });
        if (last) [-1.1, 1.15].forEach((side) => this._bolt({ delay: 0.03, grow: 0.05, life: S * 0.16, make: () => this._zigzag(tx + side * tr * 0.7, skyline, tx + side * tr, floor, 9 * tk, 0.13, 6, 1) }));
        if (last) this._impact(tx, aim.cy, tr * 2.2, S, ELECTRIC, 40); else this._star(x, floor, tr * 0.7, S * 0.1, { points: 18, alpha: 0.8 });
        this._flare(x, floor, tr * (last ? 6 : 3.4), tr * (last ? 1.7 : 1), '#ffd92e', 1, 0, S * (last ? 0.34 : 0.16));
        this._burstBits(x, floor, last ? 28 : 10, tk, ELECTRIC, { angle: [-Math.PI, 0], gravity: 900, speed: [180, 560], life: [0.3, 0.65] });
        this._shake(last ? 14 : 6, k); if (i === 0 || last) this._hit(targetEl);
        if (last) this._ring({ x: tx, y: floor, from: tr * 0.4, to: tr * 3.2, life: S * 0.3, k: tk, width: 13, layers: makeLayers(ELECTRIC, 5, 1.3, 0.3) });
      }));
      this._emit(S * HIT, S * 0.88, 0.07, () => this._crackle(aim, 1, 1.12));
    },
    fire_spin({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k, floor } = caster, { cx: tx, cy: ty, radius: tr, k: tk } = aim, embers = ['#ff6e14', '#ffd02b', '#ffe98a', '#fffbe0'];
      this._gather(cx, cy, radius, k, S, embers); this._addPillar(caster, S, FIRE, { size: 0.6, down: [0.26, 0.45] });
      this._flare(cx, floor, radius * 4.2, radius * 1.1, '#ff6e14', 0.8, 0, S * 0.5);
      const steps = 4;
      for (let i = 0; i < steps; i++) { const t = (i + 0.7) / (steps + 0.4), at = { cx: lerp(cx, tx, t), floor: lerp(floor, aim.floor, t), radius: radius * 0.4 }, when = lerp(CHARGE, HIT, t); this._after(S * when, () => { this._addPillar(at, S * 0.3, FIRE, { up: [0, 0.18], down: [0.3, 1], front: i % 2 === 0 }); this._burstBits(at.cx, at.floor, 4, k, embers, { angle: [-Math.PI * 0.8, -Math.PI * 0.2], gravity: -120, speed: [120, 380] }); }); }
      const spiral = { up: [HIT - 0.02, HIT + 0.12], down: [RELEASE, 0.99] };
      [false, true].forEach((front) => this._addFlame({ mode: 3, front, colors: FIRE, from: { x: tx, y: aim.floor + tr * 0.12 }, radius: tr * 0.94, life: S, seed: 7, alpha: front ? 0.62 : 1, update: (f, p) => { f.power = ramp(p, ...spiral.up) * (1 - ramp(p, ...spiral.down)); } }));
      [0, 2.1, 4.2].forEach((phase, i) => this.ribbons.push({ delay: S * HIT, age: 0, life: S * 0.5, layers: LAYERS.fire, front: true, build: (q) => { const grow = ramp(q, 0, 0.2) * (1 - ramp(q, 0.82, 1)), rise = (q * 1.6 + i * 0.34) % 1; return [Array.from({ length: 40 }, (_, n) => { const s = n / 39, h = rise * 2.3 + s * 0.45, a = phase + s * 3.6 + q * S * 9, reach = tr * (0.86 + h * 0.3), depth = Math.sin(a), edge = Math.min(1, rise * 6, (1 - rise) * 4); return { x: tx + Math.cos(a) * reach, y: aim.floor - h * tr + depth * reach * 0.2, w: 9 * tk * grow * edge * Math.sin(Math.PI * s) * (0.5 + 0.5 * Math.abs(depth)), back: depth < 0 }; })]; } }));
      this._after(S * HIT, () => { this._shake(9, k); this._hit(targetEl); this._ring({ x: tx, y: aim.floor, from: tr * 0.4, to: tr * 2.5, life: S * 0.3, k: tk, layers: LAYERS.fire }); this._flare(tx, aim.floor, tr * 5.6, tr * 1.6, '#ff6e14', 1, 0, S * 0.62); this._flare(tx, ty, tr * 5, tr * 5, '#ff6e14', 0.55, 0, S * 0.62); });
      this._emit(S * HIT, S * 0.8, 0.034, () => { const a = Math.random() * TAU; this._bit({ x: tx + Math.cos(a) * tr * rand(1, 1.8), y: aim.floor - Math.random() * tr * 1.4, vx: -Math.sin(a) * 340 * tk, vy: rand(-420, -140) * tk, drag: 1.2, size: rand(2, 8) * tk, color: pick(embers), life: rand(0.3, 0.65), front: Math.sin(a) > 0 }); });
      this._after(S * 0.6, () => { this._shake(7, k); this._hit(targetEl); });
      this._emit(S * 0.76, S * 0.88, S * 0.04, () => this._puff(tx + spread(tr * 1.4), ty - rand(0, 1.2) * tr, tk, SMOKE, { vx: spread(60) * tk, vy: rand(-120, -60) * tk, size: rand(16, 28) * tk, grow: rand(24, 40) * tk, alpha: 0.4, front: false, life: S * rand(0.14, 0.2) }));
    },
    flame_dive({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k } = caster, { cx: tx, cy: ty, radius: tr, k: tk, floor } = aim, embers = ['#ff6e14', '#ffd02b', '#ffe98a', '#fffbe0'], LAND = 0.38;
      const apex = { x: lerp(cx, tx, 0.42), y: Math.min(cy, ty) - radius * 3.1 };
      const path = (t) => ({ x: (1 - t) ** 2 * cx + 2 * t * (1 - t) * apex.x + t * t * tx, y: (1 - t) ** 2 * cy + 2 * t * (1 - t) * apex.y + t * t * ty });
      const travel = (p) => clamp01((p - CHARGE) / (LAND - CHARGE)) ** 1.25, head = { x: cx, y: cy }, tail = { x: cx, y: cy };
      this._gather(cx, cy, radius, k, S, embers); this._addPillar(caster, S, FIRE, { size: 0.7, down: [0.18, 0.36] });
      this._flare(cx, caster.floor, radius * 4.4, radius * 1.2, '#ff6e14', 0.85, 0, S * 0.36);
      this._addFlame({ mode: 0, front: true, colors: FIRE, from: tail, to: head, radius: radius * 0.72, life: S * (LAND + 0.03), update: (f, q) => { const p = q * (LAND + 0.03); Object.assign(head, path(travel(p))); Object.assign(tail, path(Math.max(0, travel(p) - 0.36))); f.head = p > CHARGE ? 1.12 : 0; f.tail = -0.2; } });
      this._addFlame({ mode: 2, colors: FIRE, from: head, radius, life: S * (LAND + 0.01), update: (f, q) => { f.front = q * (LAND + 0.01) > CHARGE + 0.03; f.power = 0.5 * ramp(q, 0.12, 0.42); } });
      this._emit(S * CHARGE, S * LAND, 0.01, () => this._burstBits(head.x, head.y, 2, k, embers, { speed: [60, 300], life: [0.25, 0.55] }));
      this._emit(S * 0.28, S * LAND, 0.012, (q) => { const off = spread(tr * 1.6), from = path(0.55 + q * 0.2), to = path(0.75 + q * 0.25); this._needle(from.x + off, from.y, to.x + off, to.y, rand(4, 9) * k, LAYERS.fire, S * 0.1); });
      this._after(S * LAND, () => {
        this._shake(14, k); this._hit(targetEl); this._impact(tx, ty, tr * 2, S, FIRE, 24);
        this._burstBits(tx, ty, 34, tk, embers, { speed: [260, 860], life: [0.3, 0.8], angle: [-Math.PI * 1.08, Math.PI * 0.08] });
        [[3, 0, 11], [2, 0.05, 8]].forEach(([size, delay, width]) => this._ring({ x: tx, y: floor, from: tr * 0.4, to: tr * size, delay: S * delay, life: S * 0.32, k: tk, width, layers: LAYERS.fire }));
        this._flare(tx, floor, tr * 6.4, tr * 1.8, '#ff6e14', 1, 0, S * 0.5);
        [-1, 1].forEach((side) => [1.25].forEach((away, i) => this._after(S * 0.035 * i, () => this._addPillar({ cx: tx + side * tr * away, floor, radius: tr * 0.45 }, S * 0.36, FIRE, { up: [0, 0.14], down: [0.25, 1] }))));
        for (let i = 0; i < 7; i++) this._puff(tx + spread(tr * 1.4), floor, tk, DUST, { vx: sign() * rand(90, 340) * tk, vy: rand(-60, -12) * tk, size: rand(16, 30) * tk, grow: rand(26, 50) * tk, alpha: 0.5, life: S * rand(0.26, 0.42), front: Math.random() > 0.75 });
      });
      this._addFlame({ mode: 0, colors: FIRE, to: { x: tx, y: ty + tr * 0.3 }, from: { x: tx, y: ty }, radius: tr * 0.9, life: S, update: (f, p) => { f.impact = 1.2 * ramp(p, LAND - 0.01, LAND + 0.05) * (1 - ramp(p, 0.62, 0.92)); } });
      this._emit(S * 0.74, S * 0.86, S * 0.04, () => this._puff(tx + spread(tr * 1.8), ty - rand(0, 1) * tr, tk, SMOKE, { vx: spread(60) * tk, vy: rand(-120, -60) * tk, size: rand(16, 30) * tk, grow: rand(24, 44) * tk, alpha: 0.4, front: false, life: S * rand(0.14, 0.22) }));
    },
    shadow_orb({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k, floor } = caster, { cx: tx, cy: ty, radius: tr, k: tk } = aim, heading = Math.atan2(ty - cy, tx - cx), [ux, uy] = [Math.cos(heading), Math.sin(heading)];
      const start = { x: cx + ux * radius * 1.05, y: cy + uy * radius * 1.05 }, orb = { ...start }, LAUNCH = 0.2, travel = (p) => clamp01((p - LAUNCH) / (HIT - LAUNCH)) ** 1.3, at = (t) => ({ x: lerp(start.x, tx, t), y: lerp(start.y, ty, t) }), shards = ['#9444f2', '#c98fff', '#3c1380'];
      this._gather(start.x, start.y, radius * 1.15, k, S, ['#c98fff', '#9444f2', '#f0dcff'], LAUNCH);
      this._addPillar(caster, S, VIOLET, { size: 0.7, alpha: 0.5, down: [0.3, 0.55] });
      this._flare(start.x, start.y, radius * 4, radius * 4, '#9444f2', 0.8, 0, S * 0.28); this._flare(cx, floor, radius * 4, radius * 1.1, '#9444f2', 0.7, 0, S * 0.5);
      this._addFlame({ mode: 2, detail: true, front: true, colors: SHADOW, from: orb, radius, life: S * (HIT + 0.01), update: (f, q) => { const p = q * (HIT + 0.01); Object.assign(orb, at(travel(p))); f.power = 0.5 * ramp(p, 0.02, LAUNCH) * (1 + Math.sin(f.age * 34) * 0.05); } });
      [0.5, -0.6].forEach((tilt, i) => this.ribbons.push({ age: 0, life: S * HIT, layers: LAYERS.shadow, front: true, build: (q) => { const r = radius * 0.74 * ramp(q * HIT, 0.03, LAUNCH); return [Array.from({ length: 34 }, (_, n) => { const s = n / 33, a = s * 4.6 + q * S * HIT * 22 * (i ? -1 : 1), [ex, ey] = [Math.cos(a) * r, Math.sin(a) * r * 0.32]; return { x: orb.x + ex * Math.cos(tilt) - ey * Math.sin(tilt), y: orb.y + ex * Math.sin(tilt) + ey * Math.cos(tilt), w: 6 * k * Math.sin(Math.PI * s) }; })]; } }));
      [-1, 0, 1].forEach((lane) => this.ribbons.push({ delay: S * LAUNCH, age: 0, life: S * (HIT - LAUNCH + 0.08), layers: LAYERS.shadow, front: true, build: (q) => { const p = LAUNCH + q * (HIT - LAUNCH + 0.08), [a, b] = [travel(p - 0.075), travel(p)]; if (b - a < 0.01) return []; return [Array.from({ length: 20 }, (_, n) => { const s = n / 19, c = at(lerp(a, b, s)), across = lane * radius * 0.28 * s + Math.sin(s * 7 - q * 20 + lane * 2) * radius * 0.1; return { x: c.x - uy * across, y: c.y + ux * across, w: radius * (lane ? 0.12 : 0.26) * s ** 1.2 }; })]; } }));
      this._after(S * LAUNCH, () => this._ring({ x: start.x, y: start.y, from: radius * 0.3, to: radius * 1.5, ratio: 0.4, rot: heading + Math.PI / 2, split: false, life: S * 0.16, k, width: 9 }));
      this._emit(S * LAUNCH, S * HIT, 0.012, () => this._burstBits(orb.x, orb.y, 2, k, shards, { speed: [40, 220] }));
      this._after(S * HIT, () => {
        this._shake(10, k); this._hit(targetEl); this._impact(tx, ty, tr * 1.8, S, VIOLET, 24);
        this._flare(tx, ty, tr * 5.4, tr * 5.4, '#9444f2', 0.9, 0, S * 0.5); this._ring({ x: tx, y: aim.floor, from: tr * 0.4, to: tr * 2.5, life: S * 0.32, k: tk });
        [1.55].forEach((size, i) => this._ring({ x: tx, y: ty, from: tr * 0.3, to: tr * size, ratio: 0.42, rot: heading + Math.PI / 2, split: false, delay: S * 0.05 * i, life: S * 0.28, k: tk, width: 7 }));
        for (let i = 0; i < Math.round(16 * this.density); i++) { const a = Math.random() * TAU, v = rand(180, 640) * tk; this._bit({ x: tx, y: ty, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.6, size: rand(4, 9) * tk, color: pick(['#3c1380', '#6423bd']), shine: pick(['#9444f2', '#c98fff']), life: rand(0.35, 0.8), spin: sign() * rand(4, 12) }); }
      });
      const core = { x: tx, y: ty };
      this._addFlame({ mode: 2, detail: true, colors: SHADOW, from: core, radius: tr, life: S, alpha: 0.9, update: (f, p) => { f.power = p < HIT ? 0 : 0.95 * ramp(p, HIT, HIT + 0.07) * (1 - ramp(p, 0.5, 0.86)); } });
      this._emit(S * 0.4, S * 0.7, 0.045, () => { const a = Math.random() * TAU, d = tr * rand(1.4, 2.4); this._bit({ x: tx + Math.cos(a) * d, y: ty + Math.sin(a) * d, vx: -Math.cos(a) * d * 3, vy: -Math.sin(a) * d * 3, size: rand(3, 8) * tk, color: pick(shards), life: 0.3 }); });
    },
    mind_crush({ caster, aim, targetEl, S }) {
      const { cx, cy, radius, k, floor } = caster, { cx: tx, cy: ty, radius: tr, k: tk } = aim, SLAM = 0.7, height = Math.max(tr * 0.35, Math.min(tr * 1.15, ty - tr * 1.05));
      const moves = targetEl && this.options.moveTarget;
      const lift = (p) => { if (!moves) return 0; if (p < SLAM - 0.06) return height * ramp(p, 0.26, 0.46) + Math.sin(p * 60) * tr * 0.025 * ramp(p, 0.4, 0.5); return height * (1 - clamp01((p - SLAM + 0.06) / 0.06) ** 2.2); };
      const turn = (p) => (p < SLAM - 0.06 ? Math.sin(p * 21) * 7 * ramp(p, 0.28, 0.46) : 0);
      if (moves) { const frames = Array.from({ length: 61 }, (_, i) => ({ transform: `translateY(${-lift(i / 60).toFixed(2)}px) rotate(${turn(i / 60).toFixed(2)}deg)` })); this._animate(targetEl, frames, S * 1000, 'linear'); }
      this._gather(cx, cy, radius, k, S, VIOLET.slice(1)); this._addPillar(caster, S, VIOLET, { size: 0.8, alpha: 0.5, down: [0.72, 0.95] });
      this._flare(cx, floor, radius * 4.4, radius * 1.2, '#9b3dff', 0.8, 0, S * 0.85);
      const heading = Math.atan2(ty - cy, tx - cx);
      for (let i = 0; i < 5; i++) { const t = (i + 1) / 5.4; this._ring({ x: lerp(cx, tx, t), y: lerp(cy, ty, t), from: radius * 0.2, to: radius * 0.95, ratio: 0.42, rot: heading + Math.PI / 2, split: false, delay: S * lerp(CHARGE, 0.27, t), life: S * 0.14, k, width: 7 }); }
      [-0.62, 0, 0.62].forEach((level, i) => this.ribbons.push({ delay: S * 0.25, age: 0, life: S * (SLAM - 0.25), layers: LAYERS.violet, front: true, build: (q) => { const p = 0.25 + q * (SLAM - 0.25), grab = 2.1 - 1.12 * ramp(p, 0.25, 0.36), reach = tr * grab * (i === 1 ? 1.08 : 0.9), spin = p * S * 9 * (i === 1 ? -1 : 1), y = ty - lift(p) + level * tr; return [0, Math.PI].map((phase) => Array.from({ length: 36 }, (_, n) => { const s = n / 35, a = phase + spin + s * 2.75, depth = Math.sin(a); return { x: tx + Math.cos(a) * reach, y: y + depth * reach * 0.24, w: 9 * tk * ramp(q, 0, 0.1) * Math.sin(Math.PI * s) ** 0.6 * (0.6 + 0.4 * Math.abs(depth)), back: depth < 0 }; })); } }));
      const veil = { x: tx, y: aim.floor };
      this._addFlame({ mode: 1, colors: VIOLET, from: veil, radius: tr * 0.95, life: S, alpha: 0.7, update: (f, p) => { veil.y = aim.floor - lift(p) * 0.85; f.power = ramp(p, 0.25, 0.38) * (1 - ramp(p, SLAM - 0.04, SLAM + 0.02)); } });
      this._spawnRocks(aim, S * (SLAM / RELEASE), 9);
      this._emit(S * 0.28, S * (SLAM - 0.06), 0.025, () => this._bit({ x: tx + spread(tr * 2.6), y: aim.floor + spread(tr * 0.3), vy: rand(-320, -120) * tk, size: rand(3, 8) * tk, color: pick(['#9b3dff', '#d88cff']), shine: '#faf0ff', life: rand(0.3, 0.6), front: Math.random() > 0.4, spin: sign() * rand(2, 6) }));
      this._emit(S * (SLAM - 0.06), S * SLAM, 0.014, () => { const x = tx + spread(tr * 1.8); this._needle(x, ty - height - tr * rand(0.6, 1.4), x, ty + tr * rand(0, 0.6), rand(4, 9) * tk, LAYERS.violet, S * 0.09); });
      this._after(S * HIT, () => this._shake(5, k));
      this._after(S * SLAM, () => {
        this._shake(15, k); this._hit(targetEl); this._star(tx, aim.floor - tr * 0.3, tr * 2.1, S * 0.18, { colors: VIOLET, points: 24, front: false, alpha: 0.8 });
        [[3, 0, 12], [2, 0.05, 8]].forEach(([size, delay, width]) => this._ring({ x: tx, y: aim.floor, from: tr * 0.4, to: tr * size, delay: S * delay, life: S * 0.24, k: tk, width }));
        this._flare(tx, aim.floor, tr * 6.4, tr * 1.8, '#9b3dff', 1, 0, S * 0.28);
        this._burstBits(tx, aim.floor, 28, tk, VIOLET.slice(1), { angle: [-Math.PI, 0], speed: [240, 760], gravity: 700, life: [0.3, 0.7] });
        for (let i = 0; i < 7; i++) this._puff(tx + spread(tr * 1.4), aim.floor, tk, DUST, { vx: sign() * rand(90, 380) * tk, vy: rand(-70, -12) * tk, size: rand(16, 30) * tk, grow: rand(26, 50) * tk, alpha: 0.55, life: S * rand(0.18, 0.3), front: Math.random() > 0.75 });
      });
    },
  };

  window.BattleVFXEngine = BattleVFXEngine;
})();
