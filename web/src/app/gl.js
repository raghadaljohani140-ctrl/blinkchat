// The drawing board of the film of a gathering (cinema.js): flat pictures that are moved about in space, drawn by the graphics chip, and over all of them what a film has: light, colour,
// grain, and the lids of an eye. Everything is measured in the picture itself, from 0,0 at its top left to W,H; how many points it really has is another matter (size).
const QV = `#version 300 es
in vec2 p; uniform vec2 R; uniform vec4 B; uniform vec4 T; uniform vec3 V; out vec2 u; out vec2 q;
void main() { q = p; u = p; vec2 h = (p - .5) * B.zw; float c = cos(T.x), s = sin(T.x); vec3 a = vec3(h.x * c - h.y * s, h.x * s + h.y * c, 0.);
  a = vec3(a.x * cos(T.y), a.y, -a.x * sin(T.y)); a = vec3(a.x, a.y * cos(T.z) - a.z * sin(T.z), a.y * sin(T.z) + a.z * cos(T.z)); vec3 w = vec3(B.xy, T.w) + a; vec2 o = w.xy - V.xy; float k = V.z / max(40., V.z + w.z);
  vec2 n = (V.xy + o * k) / R * 2. - 1.; float d = 1. / k; gl_Position = vec4(n.x * d, -n.y * d, 0., d); }`;
const QF = `#version 300 es
precision highp float; in vec2 u; in vec2 q; uniform sampler2D S; uniform vec4 C; uniform vec4 F; uniform vec4 G; uniform vec2 Z; uniform vec4 K; uniform vec4 Y; out vec4 o;
vec3 tex(vec2 t, float l) { if (l < .4) return textureLod(S, t, l).rgb; vec2 e = exp2(l) / vec2(textureSize(S, 0)) * .75; float m = max(0., l - 1.); return (textureLod(S, t, m).rgb * 2. + textureLod(S, t + e * vec2(1, .4), m).rgb + textureLod(S, t + e * vec2(-1, -.4), m).rgb + textureLod(S, t + e * vec2(.4, -1), m).rgb + textureLod(S, t + e * vec2(-.4, 1), m).rgb) / 6.; }
void main() { vec2 e = u; if (Y.x != 0.) { vec2 d = e - vec2(.5, .44); e -= d * Y.x * max(0., 1. - dot(d, d) * 3.); } vec2 t = mix(C.xy, C.zw, e); vec3 c; float a = F.x; if (G.w > .5) { vec4 x = texture(S, t); c = K.a > .5 ? K.rgb : x.rgb / max(x.a, .001); a *= x.a; } else c = tex(t, F.z) * F.y; c = mix(c, K.rgb, K.a > .5 || G.w > .5 ? 0. : K.a * 2.);
  if (G.x > 0.) { vec2 d = abs(q - .5) * Z - Z * .5 + G.x; float r = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - G.x; a *= 1. - smoothstep(-1.2, .6, r); if (G.y > 0.) c = mix(c, vec3(1.), smoothstep(-G.y - 1., -G.y + .5, r)); }
  if (Y.y > 0.) { float r = 1. - q.x, g = (Y.y * 1.3 - .15 - r) / .12; a *= smoothstep(-.5, .5, g); c += vec3(1., .5, .15) * exp(-g * g * 1.4) * 1.6; }
  o = vec4(c * a, a) * 1.; o.a *= 1. - F.w; }`;
// F: opacity, brightness, softness (how blurred), how much it only adds light; G: round corners, a white edge, -, a drawing with holes in it; K: a colour over it (a up to .5) or instead of it (1); Y: how far its middle comes forward, how far a light has written it, from the right
const WV = `#version 300 es
in vec2 p; in vec4 a; in vec4 b; uniform vec2 R; uniform vec2 I; uniform vec4 M; out vec2 u; out vec2 f; out float k; uniform float X;
void main() { vec2 g = a.xy + (p - .5) * I * .975, w = M.xy + (g - M.zw) * X, n = w / R * 2. - 1.; gl_Position = vec4(n.x, -n.y, 0., 1.); u = a.zw + p * b.xy; f = g / R; k = b.z; }`;
const WF = `#version 300 es
precision highp float; in vec2 u; in vec2 f; in float k; uniform sampler2D S; uniform sampler2D N; uniform sampler2D N2; uniform float A; uniform float Y; uniform float D; out vec4 o;
void main() { vec3 t = texture(S, u).rgb, c = mix(texture(N, f).rgb, texture(N2, f).rgb, Y); float l = dot(t, vec3(.3, .59, .11)); vec3 m = c * (.5 + .85 * l) + (t - l) * .2; vec3 x = mix(t, m, A * (.84 + .16 * k)); o = vec4(x * D, D); }`;
const PV = `#version 300 es
in vec2 p; out vec2 u; void main() { u = p; gl_Position = vec4(p.x * 2. - 1., p.y * 2. - 1., 0., 1.); }`;
const PF = `#version 300 es
precision highp float; in vec2 u; uniform sampler2D S; uniform vec2 R; uniform float T; uniform vec4 A; uniform vec4 B; uniform vec4 C; uniform vec4 D; uniform vec4 E; uniform vec4 L; uniform vec3 H; uniform float X; out vec4 o;
float h(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
vec3 at(vec2 t) { return vec3(texture(S, t + A.w * (t - .5) * vec2(1., .6)).r, texture(S, t).g, texture(S, t - A.w * (t - .5) * vec2(1., .6)).b); }
void main() { vec2 t = u; vec3 c = vec3(0.); float m = abs(A.x) + abs(A.y) + abs(A.z);
  if (m > .0005) { float j = h(gl_FragCoord.xy + T); for (int i = 0; i < 14; i++) { float k = (float(i) + j) / 14. - .5; vec2 q = (t - .5) * (1. + A.z * k) + .5 + A.xy * k; c += at(clamp(q, .001, .999)); } c /= 14.; } else c = at(t);
  vec3 g = textureLod(S, t, X).rgb * .55 + textureLod(S, t, X + 1.5).rgb * .45; float day = dot(textureLod(S, vec2(.5), 11.).rgb, vec3(.299, .587, .114)); c += max(vec3(0.), g - max(.44, day + .2)) * B.x * (1.15 - day); /* at night the lights glow; by day, and around white clothes, hardly anything does */ c = min(c, .84) + .16 * (1. - exp(-max(c - .84, 0.) / .16)); /* the light parts give way as on film, instead of breaking off */
  float l = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l), c, B.y); c = mix(c, c * c * (3. - 2. * c), B.z * (1. - .75 * smoothstep(.35, .75, day))); c += (1. - l) * (1. - l) * E.x * vec3(-.01, .012, .05) + l * l * E.x * vec3(.03, .008, -.026) + E.y * vec3(.06, .02, -.05);
  if (C.x > 0.) { vec2 z = (u - vec2(C.y, C.z)) * vec2(1., 1.5); float a = exp(-dot(z, z) * 3.2), b = exp(-dot(z - vec2(.35, .2), z - vec2(.35, .2)) * 7.); vec3 k = (C.w > 0. ? vec3(.66, .73, .86) * exp(-dot(z, z) * .8) * .92 : vec3(1., .36, .08) * a + vec3(.95, .12, .38) * b * .7) * C.x; c = 1. - (1. - c) * (1. - clamp(k, 0., 1.)); }
  if (D.w > 0.) for (int i = 0; i < 3; i++) { float z = 1. + float(i) * .8, l = float(i); vec2 q = vec2(u.x, u.y * R.y / R.x) * 4.6 * z; q.y -= T * (.5 + .22 * l); q.x += sin(T * .8 + q.y * 1.1 + l * 2.) * .2; vec2 b = floor(q), f = fract(q) - .5; float a = h(b + l * 17.3); f -= (vec2(h(b + 3.1), h(b + 7.7)) - .5) * .7; float k = length(f); c += step(.6, a) * (smoothstep(.034, .006, k) + smoothstep(.17, .0, k) * .2) * (.6 + .4 * sin(T * 7. * a + a * 50.)) * vec3(1., .5, .16) * D.w / z; }
  vec2 v = (u - .5) * vec2(.86, 1.); c *= 1. - B.w * smoothstep(.28, .95, length(v) * 1.35); float n = h(floor(u * R * .75) * .73 + fract(T * 7.13) * 91.) - .5; c += n * E.z * (1.15 - l);
  if (E.w > 0.) { float x = h(vec2(floor(u.x * 190.), floor(T * 9.))); c += step(.9965, x) * .16 * E.w; vec2 q = floor(u * vec2(46., 82.)); float y = h(q + floor(T * 11.)); vec2 r = fract(u * vec2(46., 82.)) - .5; c -= step(.9988, y) * smoothstep(.34, .1, length(r)) * .5 * E.w; }
  c = mix(c * (1. + D.x * 1.6), vec3(1.), D.x * D.x); c = mix(c, H, D.y); if (D.z > 0.) c *= smoothstep(D.z - .0008, D.z + .0008, min(u.y, 1. - u.y));
  if (L.x < 1.) { float y = (u.y - .5) * R.y / R.x, w = .5 + L.x * .9, x = (u.x - .5) / w, e = L.x * (.62 + L.x * .7) * max(0., 1. - x * x); float d = abs(y + L.z) - e; c *= 1. - smoothstep(-L.y, L.y * .25, d); }
  o = vec4(c, 1.); }`;
// A: blur along x, along y, out of the middle, colours that come apart; B: glow, colour, contrast, dark corners; C: light that falls in, where from, or a cool haze; D: white, a colour H, bars above and below, sparks that rise;
// E: cinema colours, warmth, grain, old film; L: how far the eye is open, how soft its lids are, how high it looks
export function board(cv, W, H) {
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }); if (!gl) return null; let PW = W, PH = H;
  const make = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.bindAttribLocation(p, 0, 'p'); gl.bindAttribLocation(p, 1, 'a'); gl.bindAttribLocation(p, 2, 'b'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } return { p, u }; };
  const Q = make(QV, QF), O = make(PV, PF), X = make(WV, WF), quad = gl.createBuffer(), va = gl.createVertexArray(), wa = gl.createVertexArray(), inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  for (const a of [va, wa]) { gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); } gl.bindBuffer(gl.ARRAY_BUFFER, inst); for (const [i, o] of [[1, 0], [2, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
  let paint = null; const fb = gl.createFramebuffer(), smooth = (mip) => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  const size = (k) => { PW = Math.round((W * k) / 2) * 2; PH = Math.round((H * k) / 2) * 2; cv.width = PW; cv.height = PH; if (paint) gl.deleteTexture(paint); paint = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, paint); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(PW, PH))) + 1, gl.RGBA8, PW, PH); smooth(true); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, paint, 0); }; size(1);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); let cam = [W / 2, H / 2, H * 1.15];
  return {
    gl, W, H, size, get wide() { return PW; }, get tall() { return PH; }, get lost() { return gl.isContextLost(); },
    /** A picture for the chip. holes: a drawing with see-through parts (words, our face). */
    tex(src, { holes, old, mip = true } = {}) { const t = old?.t || gl.createTexture(), w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!holes); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (mip) gl.generateMipmap(gl.TEXTURE_2D); if (!old) smooth(mip); return { t, w, h, holes: !!holes }; },
    free(x) { if (x?.t) gl.deleteTexture(x.t); },
    begin([r, g, b] = [0.055, 0.016, 0.078], view) { cam = view || [W / 2, H / 2, H * 1.15]; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, PW, PH); gl.clearColor(r, g, b, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(Q.p); gl.bindVertexArray(va); gl.uniform2f(Q.u.R, W, H); gl.uniform3f(Q.u.V, ...cam); gl.uniform1i(Q.u.S, 0); gl.activeTexture(gl.TEXTURE0); },
    /** x, y: its middle; crop: [left, top, right, bottom] of the picture, 0…1 */
    quad(tx, { x = W / 2, y = H / 2, w = W, h = H, z = 0, turn = 0, yaw = 0, pitch = 0, crop = [0, 0, 1, 1], a = 1, light = 1, blur = 0, add = 0, round = 0, edge = 0, tint, solid, deep = 0, wipe = 0 } = {}) {
      if (!tx?.t || a <= 0.002) return; gl.bindTexture(gl.TEXTURE_2D, tx.t); const u = Q.u; gl.uniform4f(u.B, x, y, w, h); gl.uniform4f(u.T, turn, yaw, pitch, z); gl.uniform4f(u.C, ...crop); gl.uniform4f(u.F, a, light, blur, add); gl.uniform4f(u.G, round, edge, 0, tx.holes ? 1 : 0); gl.uniform2f(u.Z, w, h); gl.uniform4f(u.Y, deep, wipe, 0, 0); const k = solid || tint; gl.uniform4f(u.K, k ? k[0] : 0, k ? k[1] : 0, k ? k[2] : 0, solid ? 1 : tint ? Math.min(0.49, tint[3] / 2) : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    /** The wall of pictures: d has eight numbers for each: where it hangs (x, y), where it is in the sheet (u, v), how big it is there (2), its own shade, its size on the wall. */
    wall(d, n, size) { this.cell = size; gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); this.many = n; },
    hang(sheet, face, face2, { x, y, zoom, form, wink = 0, light = 1 }) { gl.useProgram(X.p); gl.bindVertexArray(wa); const u = X.u; gl.uniform2f(u.R, W, H); gl.uniform2f(u.I, ...this.cell); gl.uniform4f(u.M, W / 2, H / 2, x, y); gl.uniform1f(u.X, zoom); gl.uniform1f(u.Y, wink); gl.uniform1f(u.A, form); gl.uniform1f(u.D, light); for (const [i, t, k] of [[1, face, 'N'], [2, face2, 'N2'], [0, sheet, 'S']]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.uniform1i(u[k], i); } gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.many || 0); gl.useProgram(Q.p); gl.bindVertexArray(va); },
    /** And over all of it what makes it a film. */
    end(e = {}) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, PW, PH); gl.bindTexture(gl.TEXTURE_2D, paint); gl.generateMipmap(gl.TEXTURE_2D); gl.useProgram(O.p); gl.bindVertexArray(va); gl.disable(gl.BLEND); const u = O.u, z = (k, a, b, c, d) => gl.uniform4f(u[k], a, b, c, d); gl.uniform1i(u.S, 0); gl.uniform2f(u.R, W, H); gl.uniform1f(u.T, e.t || 0); gl.uniform1f(u.X, 4.5 + Math.log2(PW / 1080)); const [bx = 0, by = 0] = e.pan || [];
      z('A', bx, by, e.rush || 0, e.split || 0); z('B', e.glow ?? 0.5, e.sat ?? 1.06, e.contrast ?? 0.35, e.dark ?? 0.4); z('C', e.haze || e.leak || 0, ...(e.from || [0.9, 0.2]), e.haze ? 1 : 0); z('D', e.white || 0, e.cover || 0, e.bars || 0, e.sparks || 0); z('E', e.cinema ?? 1, e.warm || 0, e.grain ?? 0.06, e.old || 0); z('L', e.eye ?? 1, e.soft ?? 0.05, e.look || 0, 0); gl.uniform3f(u.H, ...(e.colour || [0, 0, 0])); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.BLEND);
    },
    /** What is written over the finished picture, as sharp as it is. */
    top() { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, PW, PH); gl.useProgram(Q.p); gl.bindVertexArray(va); gl.activeTexture(gl.TEXTURE0); gl.uniform2f(Q.u.R, W, H); gl.uniform3f(Q.u.V, W / 2, H / 2, H * 1.15); },
    done() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
