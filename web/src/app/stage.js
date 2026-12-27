// Pictures and words that stand beside a face: cards, hearts, notes (scenes.js says which, and where they are just now). Each is a small plate that is put somewhere, turned, made larger and let fade.
// Words have to be read in the mirror as well: then the whole picture is turned round first, and shown as it is.
const T = 16 / 9, V = '#version 300 es\nprecision highp float;\n';
const TURN_V = V + 'in vec2 a; out vec2 o; void main() { o = vec2(1. - a.x, a.y); gl_Position = vec4(a * 2. - 1., 0., 1.); }', TURN_F = V + 'uniform sampler2D tex; in vec2 o; out vec4 c; void main() { c = vec4(texture(tex, o).rgb, 1.); }';
const PUT_V = V + `in vec2 a; uniform vec4 box; uniform vec4 cut; uniform vec2 rot; out vec2 o; void main() { vec2 q = (a - .5) * 2. * box.zw, p = box.xy + vec2(q.x * rot.x - q.y * rot.y, q.x * rot.y + q.y * rot.x); o = cut.xy + a * cut.zw; gl_Position = vec4(p.x * 2. - 1., 1. - p.y * ${(2 / T).toFixed(6)}, 0., 1.); }`, PUT_F = V + 'uniform sampler2D tex; uniform float much, glow; in vec2 o; out vec4 c; void main() { vec4 t = texture(tex, o); c = vec4(t.rgb * (1. + glow), t.a) * much; }';

export function stager(gl, { program, shape, buf }) {
  const turn = program(TURN_V, TURN_F), put = program(PUT_V, PUT_F), whole = shape(turn, [['a', buf(new Float32Array([0, 0, 2, 0, 0, 2])), 2]]), quad = shape(put, [['a', buf(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])), 2]]), plates = new Map(); let seen = null, sw = 0, sh = 0, round = 0;
  const set = (mip) => { for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  // pic: a canvas or a picture; it is read again when its number (pic.turn) has changed
  const plate = (pic) => { let p = plates.get(pic); if (!p) plates.set(pic, (p = { t: gl.createTexture(), v: -1 })); p.last = round; gl.bindTexture(gl.TEXTURE_2D, p.t); if (p.v !== (pic.turn || 0)) { p.v = pic.turn || 0; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); set(true); } return p.t; };
  return {
    turn(W, H) { gl.activeTexture(gl.TEXTURE0); seen ||= gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, seen); if (sw !== W || sh !== H) { gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, W, H, 0); set(false); sw = W; sh = H; } else gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H); gl.disable(gl.BLEND); gl.useProgram(turn.p); gl.uniform1i(turn.u.tex, 0); gl.bindVertexArray(whole); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); },
    /** list: { pic, x, y, w, h: middle and size in widths of the picture; r: turned by; a: how much of it is seen; glow; cut: which part of the plate } */
    put(list, W, H) { round++; gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(put.p); gl.uniform1i(put.u.tex, 0); gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(quad);
      for (const s of list) { if (!s.pic || !(s.a ?? 1)) continue; plate(s.pic); gl.uniform4f(put.u.box, s.x, s.y, s.w / 2, (s.h ?? (s.w * s.pic.height) / s.pic.width) / 2); gl.uniform4fv(put.u.cut, s.cut || [0, 0, 1, 1]); gl.uniform2f(put.u.rot, Math.cos(s.r || 0), Math.sin(s.r || 0)); gl.uniform1f(put.u.much, s.a ?? 1); gl.uniform1f(put.u.glow, s.glow || 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.bindVertexArray(null); gl.disable(gl.BLEND); if (round % 120 === 0) for (const [k, p] of plates) if (round - p.last > 240) { gl.deleteTexture(p.t); plates.delete(k); } },
  };
}
