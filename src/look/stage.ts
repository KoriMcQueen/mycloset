import { SPACE, type Piece } from './dress';

const VERTEX = `#version 300 es
in vec3 position; in vec3 normal; in vec2 uv;
uniform vec2 turn; uniform vec2 view; uniform float lift;
out vec2 vUv; out vec3 vNormal;
void main() {
  vec3 p = position + vec3(0., 0., lift);
  float cy = cos(turn.x), sy = sin(turn.x), cx = cos(turn.y), sx = sin(turn.y);
  mat3 spin = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy);
  mat3 tilt = mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx);
  p = tilt * spin * p;
  vNormal = tilt * spin * normal;
  vUv = uv;
  float depth = 1500.;
  gl_Position = vec4(p.xy * view, 0., 1. - p.z / depth);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
in vec2 vUv; in vec3 vNormal;
uniform sampler2D photo;
out vec4 color;
void main() {
  vec4 c = texture(photo, vUv);
  vec3 n = normalize(vNormal);
  vec3 sun = normalize(vec3(-.45, .5, .85));
  float light = .72 + .36 * max(dot(n, sun), 0.);
  float edge = pow(1. - max(n.z, 0.), 2.) * .1;
  color = vec4(min(c.rgb * light + c.a * edge, vec3(c.a)), c.a);
}`;

const CELL = 7;

/** Height of each point, from how far it is inside the outline: middles stand out, edges fall away. */
function relief(piece: Piece) {
  const { canvas, scale, puff } = piece;
  const [w, h] = [Math.max(2, Math.ceil(canvas.width / scale / CELL)), Math.max(2, Math.ceil(canvas.height / scale / CELL))];
  const small = document.createElement('canvas');
  small.width = w + 1;
  small.height = h + 1;
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(piece.shape ?? canvas, 0, 0, w + 1, h + 1);
  const { data } = ctx.getImageData(0, 0, w + 1, h + 1);
  const row = w + 1;
  const d = new Float32Array(row * (h + 1));
  for (let i = 0; i < d.length; i++) d[i] = data[i * 4 + 3] > 90 ? 1e3 : 0;
  const near = (i: number, x: number, y: number, dx: number, dy: number, cost: number) => {
    const [X, Y] = [x + dx, y + dy];
    d[i] = Math.min(d[i], (X < 0 || Y < 0 || X > w || Y > h ? 0 : d[Y * row + X]) + cost);
  };
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) { const i = y * row + x; near(i, x, y, -1, 0, 1); near(i, x, y, 0, -1, 1); near(i, x, y, -1, -1, 1.41); near(i, x, y, 1, -1, 1.41); }
  for (let y = h; y >= 0; y--) for (let x = w; x >= 0; x--) { const i = y * row + x; near(i, x, y, 1, 0, 1); near(i, x, y, 0, 1, 1); near(i, x, y, 1, 1, 1.41); near(i, x, y, -1, 1, 1.41); }
  let z = d.map((v) => { const t = Math.max(0, 1 - (v * CELL) / (puff * 1.7)); return puff * Math.sqrt(1 - t * t); });
  for (let pass = 0; pass < 2; pass++) {
    const from = z;
    z = from.map((v, i) => {
      const [x, y] = [i % row, Math.floor(i / row)];
      let [sum, n] = [v * 2, 2];
      if (x) { sum += from[i - 1]; n++; }
      if (x < w) { sum += from[i + 1]; n++; }
      if (y) { sum += from[i - row]; n++; }
      if (y < h) { sum += from[i + row]; n++; }
      return sum / n;
    });
  }
  return { z, w, h, row };
}

interface Mesh { texture: WebGLTexture; vao: WebGLVertexArrayObject; buffers: WebGLBuffer[]; count: number }

export class Stage {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private meshes: Mesh[] = [];

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('no-webgl');
    this.gl = gl;
    const program = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('shader-link');
    this.program = program;
  }

  /** Replaces what the figure wears. Pieces come back to front. */
  wear(pieces: Piece[]) {
    this.clear();
    const { gl } = this;
    for (const piece of pieces) {
      const { z, w, h, row } = relief(piece);
      const [width, height] = [piece.canvas.width / piece.scale, piece.canvas.height / piece.scale];
      const data = new Float32Array(row * (h + 1) * 8);
      const at = (x: number, y: number) => z[Math.min(h, Math.max(0, y)) * row + Math.min(w, Math.max(0, x))];
      for (let y = 0, o = 0; y <= h; y++) {
        for (let x = 0; x <= w; x++) {
          const [u, v] = [x / w, y / h];
          const nx = (at(x - 1, y) - at(x + 1, y)) / (2 * CELL);
          const ny = (at(x, y + 1) - at(x, y - 1)) / (2 * CELL);
          const len = Math.hypot(nx, ny, 1);
          data.set([piece.x + u * width - SPACE.w / 2, SPACE.h / 2 - piece.y - v * height, at(x, y), nx / len, ny / len, 1 / len, u, v], o);
          o += 8;
        }
      }
      const index = new Uint32Array(w * h * 6);
      for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 6) { const i = y * row + x; index.set([i, i + row, i + 1, i + 1, i + row, i + row + 1], o); }

      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      const points = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, points);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const order = gl.createBuffer()!;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      for (const [name, size, offset] of [['position', 3, 0], ['normal', 3, 12], ['uv', 2, 24]] as const) {
        const spot = gl.getAttribLocation(this.program, name);
        gl.enableVertexAttribArray(spot);
        gl.vertexAttribPointer(spot, size, gl.FLOAT, false, 32, offset);
      }
      const texture = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, piece.canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.meshes.push({ texture, vao, buffers: [points, order], count: index.length });
    }
    gl.bindVertexArray(null);
  }

  draw(turn: number, tilt = 0) {
    const { gl, canvas } = this;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);
    // Pieces are painted in wearing order, so a sleeve never cuts through the jacket over it.
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const fit = Math.min(canvas.width / SPACE.w, canvas.height / SPACE.h) * 0.965;
    gl.uniform2f(gl.getUniformLocation(this.program, 'view'), (2 * fit) / canvas.width, (2 * fit) / canvas.height);
    gl.uniform2f(gl.getUniformLocation(this.program, 'turn'), turn, tilt);
    this.meshes.forEach((m, n) => {
      gl.uniform1f(gl.getUniformLocation(this.program, 'lift'), n * 1.2 - 20);
      gl.bindTexture(gl.TEXTURE_2D, m.texture);
      gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    });
    gl.bindVertexArray(null);
  }

  clear() {
    for (const m of this.meshes) {
      this.gl.deleteTexture(m.texture);
      this.gl.deleteVertexArray(m.vao);
      m.buffers.forEach((b) => this.gl.deleteBuffer(b));
    }
    this.meshes = [];
  }

  /** Phones allow only a few live 3D canvases, so give this one back. */
  dispose() {
    this.clear();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
