// Draws the face filters over the camera's picture. Everything is measured in widths of the picture: x goes from 0 to 1, y from 0 (top) to 16/9.
import { frame, lens } from './specs.js';
import { beauty } from './beauty.js';

const T = 16 / 9, MOST = 24, V = '#version 300 es\nprecision highp float;\n';
const BASE_V = V + 'in vec2 a; out vec2 o; void main() { o = a; gl_Position = vec4(a.x * 2. - 1., 1. - a.y * 2., 0., 1.); }';
// each bend moves (D.xy) or swells (D.zw: across, down) the oval P around a point; R is the way the face is turned
const BASE_F = V + `uniform sampler2D cam; uniform vec4 crop; uniform int n; uniform vec4 P[${MOST}]; uniform vec4 D[${MOST}]; uniform vec2 R[${MOST}]; in vec2 o; out vec4 c;
void main() { vec2 p = vec2(o.x, o.y * ${T.toFixed(6)});
  for (int i = 0; i < n; i++) { vec2 d = p - P[i].xy, e = vec2(dot(d, R[i]), dot(d, vec2(-R[i].y, R[i].x))) / P[i].zw; float q = dot(e, e); if (q < 1.) { float w = (1. - q) * (1. - q); e *= P[i].zw * D[i].zw * w * (1. + 2. * q); p -= D[i].xy * w + R[i] * e.x + vec2(-R[i].y, R[i].x) * e.y; } }
  c = vec4(texture(cam, crop.xy + vec2(p.x, p.y / ${T.toFixed(6)}) * crop.zw).rgb, 1.); }`;
// hair and freckles lie on the skin like a second one: as bright or as dark as the light makes the skin under them
const SKIN_V = V + `in vec3 a; in vec2 uv; in vec2 at; uniform sampler2D cam; uniform vec4 crop; uniform vec4 look[2]; out vec2 u; out vec2 w; flat out vec3 mid;
vec3 see(vec2 p) { return textureLod(cam, crop.xy + vec2(p.x, p.y / ${T.toFixed(6)}) * crop.zw, 5.).rgb; }
void main() { u = uv; w = crop.xy + vec2(at.x, at.y / ${T.toFixed(6)}) * crop.zw; mid = (see(look[0].xy) + see(look[0].zw) + see(look[1].xy) + see(look[1].zw)) / 4.; gl_Position = vec4(a.x * 2. - 1., 1. - a.y * ${(2 / T).toFixed(6)}, a.z, 1.); }`;
const SKIN_F = V + `uniform sampler2D cam, tex; uniform vec4 tint; uniform float lit; in vec2 u; in vec2 w; flat in vec3 mid; out vec4 c; const vec3 L = vec3(.299, .587, .114);
void main() { vec4 t = texture(tex, u); if (t.a < .004) discard; vec3 wide = textureLod(cam, w, 4.6).rgb, near = textureLod(cam, w, 1.2).rgb; float m = max(dot(mid, L), .06), g = clamp(dot(wide, L) / m, .42, 1.6) * mix(1., clamp(dot(near, L) / max(dot(wide, L), .04), .6, 1.5), .35) * clamp(m / .52, .5, 1.25);
  vec3 h = t.rgb / max(t.a, .004); h = mix(h, tint.rgb * (.5 + 4. * dot(h, L)), tint.a) * mix(1., g, lit) * mix(vec3(1.), mid / m, .3); c = vec4(h * t.a, t.a); }`;
// the coloured part of the eye, with its rays, its dark rim and the light that was in it
const EYE_V = V + `in vec2 a; out vec2 p; void main() { p = a; gl_Position = vec4(a.x * 2. - 1., 1. - a.y * ${(2 / T).toFixed(6)}, 0., 1.); }`;
const EYE_F = V + `uniform sampler2D cam; uniform vec4 crop; uniform vec4 iris; uniform vec4 lid; uniform vec3 hue, hue2; in vec2 p; out vec4 c;
void main() { vec2 d = (p - iris.xy) / iris.z; float r = length(d), a = atan(d.y, d.x); if (r > 1.12) discard; vec3 s = texture(cam, crop.xy + vec2(p.x, p.y / ${T.toFixed(6)}) * crop.zw).rgb; float l = dot(s, vec3(.299, .587, .114));
  float ray = .5 + .5 * sin(a * 23. + 3. * sin(a * 7.)) * sin(a * 41. + 1.7), up = smoothstep(-1.1, .4, d.y); vec3 k = mix(hue2, hue, smoothstep(.34, .72, r + .08 * ray)) * (.8 + .2 * ray) * (.4 + .6 * up); k *= 1. - .8 * smoothstep(.72, 1.02, r); k *= .06 + .94 * smoothstep(.26, .46, r);
  k = k * clamp(.42 + 1.1 * iris.w, .5, 1.05) + max(vec3(0.), s - vec3(.62)) * 1.5; float m = (1. - smoothstep(.86, 1.1, r)) * smoothstep(-.1, .2, (p.y - (lid.x + lid.y * (p.x - iris.x))) / iris.z) * smoothstep(-.1, .12, ((lid.z + lid.w * (p.x - iris.x)) - p.y) / iris.z) * .88; c = vec4(k * m, m); }`;
// glasses are solid: they turn with the head, the face hides their far side, and the room shines in them
const HARD_V = V + `in vec3 a; in vec3 b; in vec2 k; uniform sampler2D cam; uniform vec4 crop; uniform vec4 look[2]; uniform mat4 M; uniform mat3 N; uniform mat4 S; out vec3 nn; out vec2 kk; out vec3 at; flat out float amb;
float see(vec2 p) { return dot(textureLod(cam, crop.xy + vec2(p.x, p.y / ${T.toFixed(6)}) * crop.zw, 5.).rgb, vec3(.299, .587, .114)); }
void main() { vec4 q = M * vec4(a, 1.); at = q.xyz; nn = N * b; kk = k; amb = clamp((see(look[0].xy) + see(look[0].zw) + see(look[1].xy) + see(look[1].zw)) / 4. / .55, .3, 1.25); gl_Position = S * q; }`;
const HARD_F = V + `uniform sampler2D cam; uniform vec4 crop; uniform vec4 tint; uniform int glass; in vec3 nn; in vec2 kk; in vec3 at; flat in float amb; out vec4 c;
void main() { vec3 n = normalize(nn), e = normalize(-at); if (dot(n, e) < 0.) n = -n; vec3 h = normalize(normalize(vec3(-.35, .85, .75)) + e), r = reflect(-e, n); float f = pow(1. - max(dot(n, e), 0.), 4.), sp = pow(max(dot(n, h), 0.), glass == 1 ? 90. : 38.);
  vec3 room = textureLod(cam, clamp(vec2(.5) + vec2(-r.x, r.y) * vec2(.9, -.6), 0., 1.), 5.5).rgb; float sky = smoothstep(.05, .75, r.y);
  if (glass == 1) { float g = mix(tint.a, tint.a * .8, smoothstep(.1, 1., kk.y)); vec3 col = tint.rgb * amb + room * (.10 + .55 * f) + vec3(.55, .62, .7) * sky * .10 * amb + sp * .35; float band = smoothstep(.02, .0, abs(fract(kk.x * .5 + kk.y * .42 + .12) - .5) - .055) * .055; col += band; float a = clamp(g + f * .5 + sp * .3, 0., 1.); c = vec4(col * a, a); return; }
  float d = .36 + .64 * max(dot(n, normalize(vec3(-.2, .8, .6))), 0.); vec3 col = tint.rgb * d * amb * 1.25 + room * (.05 + tint.a * .5 + .4 * f) + sp * (.22 + tint.a * .7) * amb; float a = 1. - smoothstep(.72, 1., kk.y); c = vec4(col * a, a); }`;
const HIDE_V = V + 'in vec3 a; uniform mat4 M; uniform mat4 S; void main() { gl_Position = S * M * vec4(a, 1.); }', HIDE_F = V + 'out vec4 c; void main() { c = vec4(0.); }';

const at3 = (p, i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), half = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const EYES = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]];

export function painter(cv, mesh) {
  const gl = cv.getContext('webgl2', { alpha: false, antialias: true, depth: true, powerPreference: 'high-performance' }); if (!gl) return null;
  const made = (kind, src) => { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const program = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, made(gl.VERTEX_SHADER, v)); gl.attachShader(p, made(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); const u = {}, a = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const x = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[x] = gl.getUniformLocation(p, x); } for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) || 0; i < n; i++) { const x = gl.getActiveAttrib(p, i).name; a[x] = gl.getAttribLocation(p, x); } return { p, u, a }; };
  const base = program(BASE_V, BASE_F), skin = program(SKIN_V, SKIN_F), eye = program(EYE_V, EYE_F), hard = program(HARD_V, HARD_F), hide = program(HIDE_V, HIDE_F);
  const buf = (data, use = gl.STATIC_DRAW, to = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(to, b); gl.bufferData(to, data, use); return b; };
  const link = (loc, b, n) => { if (loc === undefined) return; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); };
  const shape = (prog, parts, index) => { const o = gl.createVertexArray(); gl.bindVertexArray(o); for (const [k, b, n] of parts) link(prog.a[k], b, n); if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bindVertexArray(null); return o; };
  const texture = (smooth) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t; };
  const full = shape(base, [['a', buf(new Float32Array([0, 0, 2, 0, 0, 2])), 2]]), cam = texture(true);
  // the skin: the 468 points of the face, and a rim of hair that hangs over the jaw
  const J = mesh.jaw, GROW = J.map((_, i) => { const t = Math.min(1, (1 - Math.abs(i / (J.length - 1) - 0.5) * 2) * 1.5); return 0.2 + 0.8 * t * t * (3 - 2 * t); }) /* little beside the ears, all of it at the chin */, NV = 468 + J.length * 2, pos = new Float32Array(NV * 3), under = new Float32Array(NV * 2), uv = new Float32Array(NV * 2), tri = [...mesh.tri]; uv.set(mesh.uv);
  J.forEach((j, i) => { const u = mesh.uv[j * 2], v = mesh.uv[j * 2 + 1], a = 468 + i, b = a + J.length; uv.set([u, v], a * 2); uv.set([0.5 + (u - 0.5) * mesh.rim, 0.5 + (v - 0.5) * mesh.rim], b * 2); if (i) tri.push(a - 1, b - 1, a, a, b - 1, b); });
  const posB = buf(pos, gl.DYNAMIC_DRAW), underB = buf(under, gl.DYNAMIC_DRAW), triB = buf(new Uint16Array(tri), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER), body = shape(skin, [['a', posB, 3], ['uv', buf(uv), 2], ['at', underB, 2]], triB);
  const mask = shape(hide, [['a', buf(new Float32Array(mesh.pos)), 3]], buf(new Uint16Array(mesh.tri), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER)), eyeB = buf(new Float32Array(64), gl.DYNAMIC_DRAW), fan = shape(eye, [['a', eyeB, 2]]);
  const hairs = new Map(), solids = new Map(); // what was fetched or built stays
  const hair = (src) => { let h = hairs.get(src); if (h) return h; h = { t: texture(true), ok: false }; hairs.set(src, h); const i = new Image(); i.onload = () => { gl.bindTexture(gl.TEXTURE_2D, h.t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); h.ok = true; }; i.onerror = () => hairs.delete(src); i.src = src; return h; };
  const solid = (g) => { const k = JSON.stringify(g); let s = solids.get(k); if (!s) { const put = (m) => ({ o: shape(hard, [['a', buf(m.pos), 3], ['b', buf(m.nor), 3], ['k', buf(m.uv), 2]], buf(m.tri, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER)), n: m.tri.length }); s = { frame: put(frame(g)), glass: put(lens(g)) }; solids.set(k, s); } return s; };
  let better = null; const P = new Float32Array(MOST * 4), D = new Float32Array(MOST * 4), R = new Float32Array(MOST * 2); let vw = 0, vh = 0, crop = [0, 0, 1, 1];

  return {
    gl, hair, lost: () => gl.isContextLost(),
    size(w, h) { if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } },
    crop: () => crop,
    take(v, w, h, deep) { // the camera's picture, cut to 9:16 in its middle
      if (w !== vw || h !== vh) { vw = w; vh = h; const cw = Math.min(w, h / T), ch = cw * T; crop = [(w - cw) / 2 / w, (h - ch) / 2 / h, cw / w, ch / h]; }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cam); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); if (deep) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, deep ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    },
    draw(faces, f, now) { // faces: see face.js
      gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cam); if (f?.look && faces.length) { better ||= beauty(gl, { program, shape, buf }); better(cam, crop, cv.width, cv.height, vw, faces, f.look); return; }
      let n = 0; if (f?.bend) for (const x of faces) for (const [c, rx, ry, dx = 0, dy = 0, sx = 0, sy = sx] of f.bend(x, now)) { if (n >= MOST) break; const [a, b] = x.ax; P.set([c[0], c[1], rx, ry], n * 4); D.set([dx * a - dy * b, dx * b + dy * a, sx, sy], n * 4); R.set([a, b], n * 2); n++; }
      gl.useProgram(base.p); gl.uniform4fv(base.u.crop, crop); gl.uniform1i(base.u.n, n); gl.uniform4fv(base.u.P, P); gl.uniform4fv(base.u.D, D); gl.uniform2fv(base.u.R, R); gl.bindVertexArray(full); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!f || !faces.length) { gl.bindVertexArray(null); return; } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (const x of faces) { if (f.eyes) this.eyes(x, f.eyes); for (const h of f.skin || []) this.skin(x, h); if (f.wear) this.wear(x, f.wear); } gl.bindVertexArray(null);
    },
    eyes(x, [hue, hue2]) {
      gl.useProgram(eye.p); gl.uniform4fv(eye.u.crop, crop); gl.uniform3fv(eye.u.hue, hue); gl.uniform3fv(eye.u.hue2, hue2); gl.bindVertexArray(fan);
      EYES.forEach((ring, k) => { const c = at3(x.p, k ? 473 : 468), r = (far(at3(x.p, k ? 474 : 469), at3(x.p, k ? 476 : 471)) + far(at3(x.p, k ? 475 : 470), at3(x.p, k ? 477 : 472))) / 4, pts = ring.map((i) => at3(x.p, i)), up = pts.slice(9, 16), lo = pts.slice(1, 8), wide = far(pts[0], pts[8]), open = far(half(up[3], up[3]), half(lo[3], lo[3])); if (open < wide * 0.13) return; // shut
        const near = (row) => row.map((q) => [Math.abs(q[0] - c[0]), q]).sort((a, b) => a[0] - b[0]).slice(0, 3).map((q) => q[1]), fit = (row) => { const q = near(row), mx = (q[0][0] + q[1][0] + q[2][0]) / 3, my = (q[0][1] + q[1][1] + q[2][1]) / 3; let a = 0, b = 1e-9; for (const z of q) { a += (z[0] - mx) * (z[1] - my); b += (z[0] - mx) ** 2; } const m = a / b; return [my + m * (c[0] - mx), m]; };
        gl.uniform4f(eye.u.iris, c[0], c[1], r, 0.32); gl.uniform4f(eye.u.lid, ...fit(up), ...fit(lo)); const d = new Float32Array(36); d.set([c[0], c[1]], 0); for (let i = 0; i <= 16; i++) d.set(pts[i % 16].slice(0, 2), 2 + i * 2); gl.bindBuffer(gl.ARRAY_BUFFER, eyeB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); gl.drawArrays(gl.TRIANGLE_FAN, 0, 18); });
    },
    skin(x, { src, tint = [0, 0, 0, 0], lit = 1, hang = 0 }) {
      const h = hair(src); if (!h.ok) return; const { p } = x; for (let i = 0; i < 468; i++) { pos[i * 3] = p[i * 3]; pos[i * 3 + 1] = p[i * 3 + 1]; pos[i * 3 + 2] = Math.max(-0.99, Math.min(0.99, p[i * 3 + 2])); under[i * 2] = p[i * 3]; under[i * 2 + 1] = p[i * 3 + 1]; }
      J.forEach((j, i) => { const a = 468 + i, b = a + J.length, q = at3(p, j), o = mesh.out, w = x.turn([o[i * 3], o[i * 3 + 1], o[i * 3 + 2]]), s = x.cm * hang * GROW[i], inn = [q[0] + (x.mid[0] - q[0]) * 0.07, q[1] + (x.mid[1] - q[1]) * 0.07]; pos.set([q[0], q[1], Math.min(0.99, q[2])], a * 3); pos.set([q[0] + w[0] * s, q[1] - w[1] * s, Math.min(0.99, q[2] - w[2] * s + 0.01)], b * 3); under.set(inn, a * 2); under.set(inn, b * 2); });
      gl.bindBuffer(gl.ARRAY_BUFFER, posB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos); gl.bindBuffer(gl.ARRAY_BUFFER, underB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, under); gl.useProgram(skin.p); gl.uniform1i(skin.u.cam, 0); gl.uniform1i(skin.u.tex, 1); gl.uniform4fv(skin.u.crop, crop); gl.uniform4fv(skin.u.tint, tint); gl.uniform1f(skin.u.lit, lit); gl.uniform4fv(skin.u.look, x.look);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, h.t); gl.activeTexture(gl.TEXTURE0); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW); gl.bindVertexArray(body); gl.drawElements(gl.TRIANGLES, hang ? tri.length : mesh.tri.length, gl.UNSIGNED_SHORT, 0); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    },
    wear(x, g) {
      const s = solid(g), set = (q) => { gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.M, false, x.M); if (q.u.N) gl.uniformMatrix3fv(q.u.N, false, x.N); gl.uniformMatrix4fv(q.u.S, false, x.S); }; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clear(gl.DEPTH_BUFFER_BIT);
      set(hide); gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 8); gl.bindVertexArray(mask); gl.drawElements(gl.TRIANGLES, mesh.tri.length, gl.UNSIGNED_SHORT, 0); gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true);
      set(hard); gl.uniform4fv(hard.u.crop, crop); gl.uniform4fv(hard.u.look, x.look); gl.uniform1i(hard.u.glass, 1); gl.uniform4fv(hard.u.tint, g.tint); gl.depthMask(false); gl.bindVertexArray(s.glass.o); gl.drawElements(gl.TRIANGLES, s.glass.n, gl.UNSIGNED_SHORT, 0); gl.depthMask(true); gl.uniform1i(hard.u.glass, 0); gl.uniform4fv(hard.u.tint, g.rim); gl.bindVertexArray(s.frame.o); gl.drawElements(gl.TRIANGLES, s.frame.n, gl.UNSIGNED_SHORT, 0); gl.disable(gl.DEPTH_TEST);
    },
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
