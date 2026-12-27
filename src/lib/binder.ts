import { CAMERA, pageWidth, reach, TILT, turned } from './bend';
import { HOLES, OUT, OVER } from './leafart';
import type { Bind } from './skins';

/** Draws the ring binder with WebGL: paper that bends as it turns, rings, covers and shadows. One unit is the width of a page. */

const SHEET = `#version 300 es
precision highp float;
in vec2 a;
uniform float uH, uTurn, uCurl, uLift, uStiff;
uniform vec4 uCam; // scale x, scale y, distance, shift x
uniform vec2 uTilt;
out vec2 vAt; out vec3 vPos; out vec3 vNormal;
const float PI = 3.14159265;
float bend(float s, float v) {
  float air = sin(PI * uTurn);
  float x = clamp(uTurn + (uCurl * (s - 0.5) + uCurl * 0.16 * (v - 0.5)) * air, 0.0, 1.0);
  return PI * (0.5 * x + 0.5 * x * x * (3.0 - 2.0 * x));
}
vec4 look(vec3 p) {
  p.x += uCam.w;
  vec3 q = vec3(p.x, p.y * uTilt.x + p.z * uTilt.y, p.z * uTilt.x - p.y * uTilt.y);
  float w = uCam.z - q.z;
  return vec4(q.xy * uCam.xy * uCam.z, (1.04 * w - 1.02), w);
}
void main() {
  float s = mix(0.016, ${(1 + OUT / 1000).toFixed(3)}, a.x), v = a.y;
  float y = mix(-${(OVER / 1000).toFixed(3)}, uH + ${(OVER / 1000).toFixed(3)}, v);
  vec2 p = vec2(0.0);
  float ang = uTurn * PI;
  if (uStiff > 0.5) p = vec2(cos(ang), sin(ang)) * s;
  else {
    const int N = 24;
    for (int i = 0; i < N; i++) { ang = bend((float(i) + 0.5) / float(N) * s, v); p += vec2(cos(ang), sin(ang)) * s / float(N); }
    ang = bend(s, v);
  }
  vAt = vec2(s, y);
  vPos = vec3(p.x, uH * 0.5 - y, p.y + uLift);
  vNormal = vec3(-sin(ang), 0.0, cos(ang));
  gl_Position = look(vPos);
}`;
const INK = `#version 300 es
precision highp float;
in vec2 vAt; in vec3 vPos; in vec3 vNormal;
uniform float uH;
uniform sampler2D uFront, uBack;
uniform vec4 uFly[6];
uniform float uBoard;
uniform vec3 uColor;
out vec4 o;
void main() {
  vec2 uv = vec2(vAt.x / ${(1 + OUT / 1000).toFixed(3)}, (vAt.y + ${(OVER / 1000).toFixed(3)}) / (uH + ${((OVER * 2) / 1000).toFixed(3)}));
  vec4 c;
  if (gl_FrontFacing) c = texture(uFront, uv);
  else if (uBoard > 0.5) c = vec4(uColor * 0.62, texture(uFront, uv).a);
  else c = texture(uBack, vec2(1.0 - uv.x, uv.y));
  if (c.a < 0.04) discard;
  c.rgb /= c.a;
  vec3 n = gl_FrontFacing ? vNormal : -vNormal;
  float light = 0.62 + 0.42 * max(0.0, dot(n, normalize(vec3(-0.28, 0.3, 0.92))));
  light *= 1.0 - 0.42 * exp(-vAt.x * 16.0) * (1.0 - uBoard);
  // Leaves in the air darken what lies under them.
  float low = 1.0 - smoothstep(0.02, 0.4, vPos.z);
  for (int i = 0; i < 6; i++) {
    vec4 f = uFly[i];
    float e = 0.03 + f.z * 0.3;
    float d = smoothstep(f.x - e, f.x + e * 0.4, vPos.x) * (1.0 - smoothstep(f.y - e * 0.2, f.y + e * 1.5, vPos.x));
    light *= 1.0 - f.w * d * low;
  }
  float sheen = pow(max(0.0, dot(n, normalize(vec3(-0.5, 0.25, 0.8)))), 24.0) * 0.07;
  o = vec4(c.rgb * light + sheen, c.a);
}`;
const METAL = `#version 300 es
precision highp float;
in vec2 a;
uniform vec4 uCam; uniform vec2 uTilt; uniform float uY; uniform vec3 uRing;
out vec3 vN;
void main() {
  float t = a.x * 3.14159265, g = a.y * 6.2831853;
  vec3 d = vec3(-cos(t), 0.0, sin(t));
  vN = d * cos(g) + vec3(0.0, sin(g), 0.0);
  vec3 p = d * uRing.x + vN * uRing.y + vec3(uCam.w, uY, uRing.z);
  vec3 q = vec3(p.x, p.y * uTilt.x + p.z * uTilt.y, p.z * uTilt.x - p.y * uTilt.y);
  float w = uCam.z - q.z;
  gl_Position = vec4(q.xy * uCam.xy * uCam.z, 1.04 * w - 1.02, w);
}`;
const SHINE = `#version 300 es
precision highp float;
in vec3 vN; out vec4 o;
uniform vec3 uTone;
void main() {
  vec3 n = normalize(vN);
  float l = 0.34 + 0.5 * max(0.0, dot(n, normalize(vec3(-0.3, 0.6, 0.8)))) + 0.9 * pow(max(0.0, dot(n, normalize(vec3(-0.1, 0.45, 0.9)))), 14.0);
  o = vec4(uTone * l, 1.0);
}`;
const FLAT = `#version 300 es
precision highp float;
in vec2 a;
uniform vec4 uCam; uniform vec2 uTilt; uniform vec4 uBox; uniform float uZ;
out vec2 vP;
void main() {
  vP = mix(uBox.xy, uBox.zw, a);
  vec3 p = vec3(vP.x + uCam.w, vP.y, uZ);
  vec3 q = vec3(p.x, p.y * uTilt.x + p.z * uTilt.y, p.z * uTilt.x - p.y * uTilt.y);
  float w = uCam.z - q.z;
  gl_Position = vec4(q.xy * uCam.xy * uCam.z, 1.04 * w - 1.02, w);
}`;
const FILL = `#version 300 es
precision highp float;
in vec2 vP;
uniform vec4 uBox; uniform vec4 uTone; uniform float uSoft;
out vec4 o;
void main() {
  if (uSoft > 0.0) {
    vec2 e = smoothstep(uBox.xy, uBox.xy + uSoft, vP) * (1.0 - smoothstep(uBox.zw - uSoft, uBox.zw, vP));
    o = vec4(uTone.rgb, 1.0) * uTone.a * e.x * e.y;
  } else {
    float x = (vP.x - uBox.x) / (uBox.z - uBox.x);
    o = vec4(uTone.rgb * (0.7 + 0.6 * sin(x * 3.14159)), 1.0);
  }
}`;

export interface Pose { now: number; fan: number; curl: number }
type Tex = WebGLTexture;
/** How far apart leaves lie in the pile. */
const GAP = 0.007, DEEP = 6;
/** Clean sheets after the last entry, so a new book is not empty. */
export const SPARE = 3;

export class Binder {
  private gl: WebGL2RenderingContext;
  private sheet: Shader;
  private metal: Shader;
  private flat: Shader;
  private meshes: { sheet: Mesh; ring: Mesh; quad: Mesh };
  private pages = new Map<string, Tex>();
  private aniso?: EXT_texture_filter_anisotropic | null;
  private color: [number, number, number];

  constructor(private canvas: HTMLCanvasElement, private h: number, color: string, private bind?: Bind) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error('No WebGL');
    this.gl = gl;
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.color = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255) as [number, number, number];
    this.sheet = new Shader(gl, SHEET, INK);
    this.metal = new Shader(gl, METAL, SHINE);
    this.flat = new Shader(gl, FLAT, FILL);
    this.meshes = { sheet: new Mesh(gl, 36, 8), ring: new Mesh(gl, 18, 8), quad: new Mesh(gl, 1, 1) };
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
  }

  has(key: string) { return this.pages.has(key); }
  /** Keeps a drawn page on the graphics chip. */
  keep(key: string, from: HTMLCanvasElement) {
    const gl = this.gl, t = gl.createTexture()!;
    this.drop(key);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    this.pages.set(key, t);
  }
  drop(key: string) {
    const t = this.pages.get(key);
    if (t) this.gl.deleteTexture(t);
    this.pages.delete(key);
  }
  /** Pages of another height have to be drawn again. */
  shape(h: number) {
    this.h = h;
    for (const k of this.keys()) this.drop(k);
  }
  keys() { return [...this.pages.keys()]; }

  /** `last` is the last entry. `front` and `back` name the pictures of a leaf. */
  draw({ now, fan, curl }: Pose, last: number, front: (j: number) => string, back: (j: number) => string) {
    const gl = this.gl, { width, height } = this.canvas, h = this.h;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const lift = Math.min(1, Math.max(0, (fan - 1) / 2.4)), open = turned(0, now);
    const ease = open * open * (3 - 2 * open);
    const size = pageWidth(width, height, h);
    const px = (size.closed + (size.open - size.closed) * ease) * (1 - 0.13 * lift);
    const tilt = TILT + 0.36 * lift;
    const cam = [(px * 2) / width, (px * 2) / height, CAMERA, -0.5 * (1 - ease)];
    const lean = [Math.cos(tilt), Math.sin(tilt)];

    this.flat.use();
    this.flat.set('uCam', ...cam);
    this.flat.set('uTilt', ...lean);
    const box = (x0: number, y0: number, x1: number, y1: number, z: number, tone: number[], soft: number) => {
      this.flat.set('uBox', x0, y0, x1, y1);
      this.flat.set('uZ', z);
      this.flat.set('uTone', ...tone);
      this.flat.set('uSoft', soft);
      this.meshes.quad.draw();
    };
    const floor = -(DEEP + 3) * GAP;
    const edge = Math.min(0, Math.cos(Math.PI * open)) * 1.05;
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    box(edge - 0.16, -h / 2 - 0.22, 1.24, h / 2 + 0.1, floor, [0, 0, 0, 0.5], 0.24);
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    // From here on, soft edges come from the samples of each pixel.
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    const s = this.sheet;
    s.use();
    s.set('uCam', ...cam);
    s.set('uTilt', ...lean);
    s.set('uH', h);
    s.set('uColor', ...this.color);
    s.tex('uFront', 0);
    s.tex('uBack', 1);
    const bent = curl / Math.max(1, fan * 0.8);
    const first = Math.max(0, Math.floor(now - DEEP - fan / 2)), end = Math.min(last + 1 + SPARE, Math.ceil(now + DEEP + fan / 2));
    const fly: number[] = [];
    for (let j = first; j <= Math.min(end, last + 1) && fly.length < 24; j++) {
      const t = turned(j, now, fan);
      if (t <= 0 || t >= 1) continue;
      const r = j ? reach(t, bent) : { lo: Math.min(0, Math.cos(Math.PI * t)), hi: Math.max(0, Math.cos(Math.PI * t)), top: Math.sin(Math.PI * t) };
      fly.push(r.lo, r.hi, r.top, 0.34 * Math.sin(Math.PI * t) / Math.sqrt(Math.max(1, fan)));
    }
    while (fly.length < 24) fly.push(9, 9, 0, 0);
    s.list('uFly', fly);

    const leaf = (turn: number, z: number, bendy: number, a: string, b: string, board: boolean, stiff = board) => {
      const f = this.pages.get(a) ?? this.pages.get('blank:front');
      const g = this.pages.get(b) ?? this.pages.get('blank:back');
      if (!f) return;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, g ?? f);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, f);
      s.set('uTurn', turn);
      s.set('uLift', z);
      s.set('uCurl', bendy);
      s.set('uStiff', stiff ? 1 : 0);
      s.set('uBoard', board ? 1 : 0);
      this.meshes.sheet.draw();
    };
    // The covers: one stays under the right pages, the other turns with the first leaf.
    leaf(0, floor + GAP, 0, 'board', 'board', true);
    leaf(open, open < 1 ? floor + GAP + (3 - floor / GAP) * GAP * (1 - open) : floor + GAP, 0, 'cover', 'cover', true);
    for (let j = first; j <= end; j++) {
      const t = j > last + 1 ? 0 : turned(j, now, fan);
      leaf(t, -Math.min(Math.abs(j - now), DEEP) * GAP, j ? bent : 0, front(j), back(j), false, !j);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);

    this.flat.use();
    const dark = this.color.map((v) => v * 0.6);
    // The back of a bound book hides what holds the pages until it opens.
    const b = this.bind, grown = b && !b.out ? ease : 1;
    // Wire that is seen from outside has no back around it.
    if (!b?.out) {
      box(-0.06, -h / 2 - 0.036, 0.06, h / 2 + 0.036, floor + GAP * 1.4, [...dark, 1], 0);
      if (grown > 0.02) box(-0.02 * grown, -h / 2 + 0.03, 0.02 * grown, h / 2 - 0.03, floor + GAP * 2.4, [0.55, 0.53, 0.5, 1], 0);
    }
    if (grown < 0.02) return;
    const m = this.metal;
    m.use();
    m.set('uCam', ...cam);
    m.set('uTilt', ...lean);
    m.set('uRing', 0.05 * grown, (b?.thick ?? 0.0085) * grown, -0.004);
    m.set('uTone', ...(b?.tone ?? [0.86, 0.83, 0.78]));
    for (const v of b?.holes ?? HOLES) {
      m.set('uY', h / 2 - v * h);
      this.meshes.ring.draw();
    }
  }

  free() {
    for (const k of this.keys()) this.drop(k);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

class Shader {
  readonly program: WebGLProgram;
  private spots = new Map<string, WebGLUniformLocation | null>();
  constructor(private gl: WebGL2RenderingContext, vertex: string, pixel: string) {
    this.program = gl.createProgram()!;
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, pixel]] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'Shader');
      gl.attachShader(this.program, s);
    }
    gl.bindAttribLocation(this.program, 0, 'a');
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.program) ?? 'Program');
  }
  private spot(name: string) {
    if (!this.spots.has(name)) this.spots.set(name, this.gl.getUniformLocation(this.program, name));
    return this.spots.get(name)!;
  }
  use() { this.gl.useProgram(this.program); }
  set(name: string, ...v: number[]) {
    const p = this.spot(name), gl = this.gl;
    if (v.length === 1) gl.uniform1f(p, v[0]);
    else if (v.length === 2) gl.uniform2f(p, v[0], v[1]);
    else if (v.length === 3) gl.uniform3f(p, v[0], v[1], v[2]);
    else gl.uniform4f(p, v[0], v[1], v[2], v[3]);
  }
  tex(name: string, n: number) { this.gl.uniform1i(this.spot(name), n); }
  list(name: string, v: number[]) { this.gl.uniform4fv(this.spot(name), v); }
}

/** A grid of points from 0 to 1. */
class Mesh {
  private vao: WebGLVertexArrayObject;
  private count: number;
  constructor(private gl: WebGL2RenderingContext, nx: number, ny: number) {
    const at: number[] = [], ix: number[] = [];
    for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) at.push(x / nx, y / ny);
    // Counter-clockwise as seen from above, with y going down the page.
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * (nx + 1) + x, d = i + nx + 1; ix.push(i, d, i + 1, i + 1, d, d + 1); }
    this.count = ix.length;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(at), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }
  draw() {
    this.gl.bindVertexArray(this.vao);
    this.gl.drawElements(this.gl.TRIANGLES, this.count, this.gl.UNSIGNED_SHORT, 0);
  }
}
