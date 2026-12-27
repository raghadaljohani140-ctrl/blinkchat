// Draws the camera's picture, cut to 9:16, with a look on the faces in it (beauty.js). Everything is measured in widths of the picture: x goes from 0 to 1, y from 0 (top) to 16/9.
import { beauty } from './beauty.js';
import { wearer } from './mask.js';
import { stager } from './stage.js';

const T = 16 / 9, V = '#version 300 es\nprecision highp float;\n';
const BASE_V = V + 'in vec2 a; out vec2 o; void main() { o = a; gl_Position = vec4(a.x * 2. - 1., 1. - a.y * 2., 0., 1.); }', BASE_F = V + 'uniform sampler2D cam; uniform vec4 crop; in vec2 o; out vec4 c; void main() { c = vec4(texture(cam, crop.xy + o * crop.zw).rgb, 1.); }';

export function painter(cv) {
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const made = (kind, src) => { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const program = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, made(gl.VERTEX_SHADER, v)); gl.attachShader(p, made(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); const u = {}, a = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const x = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[x] = gl.getUniformLocation(p, x); } for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) || 0; i < n; i++) { const x = gl.getActiveAttrib(p, i).name; a[x] = gl.getAttribLocation(p, x); } return { p, u, a }; };
  const buf = (data, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); return b; };
  const shape = (prog, parts) => { const o = gl.createVertexArray(); gl.bindVertexArray(o); for (const [k, b, n] of parts) { const loc = prog.a[k]; if (loc === undefined) continue; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); } gl.bindVertexArray(null); return o; };
  const base = program(BASE_V, BASE_F), full = shape(base, [['a', buf(new Float32Array([0, 0, 2, 0, 0, 2])), 2]]), cam = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, cam); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  let better = null, put = null, stage = null, vw = 0, vh = 0, crop = [0, 0, 1, 1];
  return {
    lost: () => gl.isContextLost(), crop: () => crop,
    size(w, h) { if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } },
    take(v, w, h, deep) { // the camera's picture, cut to 9:16 in its middle; deep: with smaller copies of itself
      if (w !== vw || h !== vh) { vw = w; vh = h; const cw = Math.min(w, h / T), ch = cw * T; crop = [(w - cw) / 2 / w, (h - ch) / 2 / h, cw / w, ch / h]; }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cam); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); if (deep) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, deep ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    },
    draw(faces, f, worn) { // faces: see face.js; worn: what lies on them, once it is here (mask.js)
      gl.viewport(0, 0, cv.width, cv.height); if (f?.look && faces.length) { better ||= beauty(gl, { program, shape, buf }); better(cam, crop, cv.width, cv.height, vw, faces, f.look); }
      else { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cam); gl.useProgram(base.p); gl.uniform1i(base.u.cam, 0); gl.uniform4fv(base.u.crop, crop); gl.bindVertexArray(full); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); }
      if (worn && faces.length) { put ||= wearer(gl, { program, shape, buf }); put(worn, cam, crop, cv.width, cv.height, vw, faces, performance.now() / 1000); }
    },
    scene(list, turned, grey) { stage ||= stager(gl, { program, shape, buf }); if (turned || grey) stage.turn(cv.width, cv.height, turned, grey); stage.put(list, cv.width, cv.height); }, // what stands beside the faces (stage.js); turned: the picture as in a mirror, with words that can be read
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
