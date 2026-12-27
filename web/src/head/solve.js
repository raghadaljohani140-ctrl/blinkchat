// From what the camera saw of a face at several angles to one set of measurements. The points of the tracker are flat; that a nose stands out shows only when the head turns. So all views are
// solved together: a place and a direction of the head for each of them, a little expression, one focal length, and one face (the numbers of an open face model) that has to fit them all.
// What is measured are points in pictures. Depth is worked out from them and from what faces are like in general; it is an estimate, never a measured distance.

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const turn = (w) => { const t = Math.hypot(w[0], w[1], w[2]); if (t < 1e-9) return [1, -w[2], w[1], w[2], 1, -w[0], -w[1], w[0], 1]; const [x, y, z] = w.map((v) => v / t), c = Math.cos(t), s = Math.sin(t), k = 1 - c; return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k]; };
const mul = (A, B) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return o; };
export const angles = (R) => ({ yaw: Math.atan2(R[2], R[8]), pitch: Math.asin(Math.max(-1, Math.min(1, -R[5]))), roll: Math.atan2(R[3], R[4]) }); // R: turned about y, then x, then z
/** A x = b for a symmetric matrix with the lower half filled in; n: how many. In place */
export function chol(A, b, n) {
  for (let j = 0; j < n; j++) { let d = A[j * n + j]; for (let k = 0; k < j; k++) d -= A[j * n + k] ** 2; if (d <= 1e-14) d = 1e-14; const r = Math.sqrt(d); A[j * n + j] = r; for (let i = j + 1; i < n; i++) { let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k]; A[i * n + j] = s / r; } }
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * n + k] * b[k]; b[i] = s / A[i * n + i]; } for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[k * n + i] * b[k]; b[i] = s / A[i * n + i]; } return b;
}
/** where a head stands, from its points alone (first guess): X: n×3 points of the head, P: n×2 in the picture (right, up; in heights of it), f: focal length */
export function stand(X, P, W, f) { // as if it were far away; good enough to begin with
  let sw = 0; const mx = [0, 0, 0], mp = [0, 0], n = W.length; for (let i = 0; i < n; i++) { sw += W[i]; for (let k = 0; k < 3; k++) mx[k] += W[i] * X[i * 3 + k]; mp[0] += W[i] * P[i * 2]; mp[1] += W[i] * P[i * 2 + 1]; } for (let k = 0; k < 3; k++) mx[k] /= sw; mp[0] /= sw; mp[1] /= sw;
  const A = new Array(9).fill(0), bx = [0, 0, 0], by = [0, 0, 0]; for (let i = 0; i < n; i++) { const d = [0, 1, 2].map((k) => X[i * 3 + k] - mx[k]); for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a * 3 + b] += W[i] * d[a] * d[b]; bx[a] += W[i] * d[a] * (P[i * 2] - mp[0]); by[a] += W[i] * d[a] * (P[i * 2 + 1] - mp[1]); } }
  const r1 = chol(A.slice(), bx, 3), r2 = chol(A.slice(), by, 3), s = (Math.hypot(...r1) + Math.hypot(...r2)) / 2; let a = unit(r1), b = unit(r2); const m = unit([a[0] + b[0], a[1] + b[1], a[2] + b[2]]), q = unit([a[0] - b[0], a[1] - b[1], a[2] - b[2]]); a = unit([m[0] + q[0], m[1] + q[1], m[2] + q[2]]); b = unit([m[0] - q[0], m[1] - q[1], m[2] - q[2]]); const c = cross(a, b), R = [...a, ...b, ...c], z = f / s, o = [0, 1, 2].map((k) => R[k * 3] * mx[0] + R[k * 3 + 1] * mx[1] + R[k * 3 + 2] * mx[2]);
  return { R, t: [(mp[0] * z) - o[0], (mp[1] * z) - o[1], -z - o[2]] };
}
/**
 * base: { n, X: n×3 the mean face at the tracker's points, B: k × n×3 how it can differ, k, E: e × n×3 expressions, e, tri: triangles of the tracker's points, sure: n, how reliable each point is }
 * views: [{ P: n×2, w: how good the view is }]. Gives { a: the numbers of the face, f, views: [{R, t, e, rms}], X, sure } in the units of the model (cm)
 */
export function solve(base, views, { k = base.k, loops = 14, f = 0.86, prior = 1, free = true, noise = 0.0042 } = {}) {
  const { n, e } = base, V = views.length, N = k + 1 + V * (6 + e), a = new Float64Array(k), X = Float64Array.from(base.X), S = new Float64Array(n * 3), st = []; let lf = Math.log(f); const lf0 = lf;
  for (const v of views) { const w = new Float64Array(n).fill(1); st.push({ ...stand(X, v.P, w, f), e: new Float64Array(e) }); }
  const nor = new Float64Array(n * 3), A = new Float64Array(N * N), b = new Float64Array(N), J = new Float64Array((k + 7 + e) * 2);
  for (let it = 0; it < loops; it++) {
    A.fill(0); b.fill(0); const F = Math.exp(lf); let used = 0;
    for (let v = 0; v < V; v++) {
      const q = st[v], P = views[v].P, R = q.R, big = views[v].size ||= (() => { let lo = [9, 9], hi = [-9, -9]; for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) { lo[c] = Math.min(lo[c], P[i * 2 + c]); hi[c] = Math.max(hi[c], P[i * 2 + c]); } return Math.max(hi[0] - lo[0], hi[1] - lo[1]); })(), sd = noise * big / 0.24 * 0.24; S.set(X); for (let j = 0; j < e; j++) if (q.e[j]) for (let i = 0, o = j * n * 3; i < n * 3; i++) S[i] += q.e[j] * base.E[o + i];
      nor.fill(0); for (let t = 0; t < base.tri.length; t += 3) { const i = base.tri[t] * 3, j = base.tri[t + 1] * 3, l = base.tri[t + 2] * 3, u = [S[j] - S[i], S[j + 1] - S[i + 1], S[j + 2] - S[i + 2]], w = [S[l] - S[i], S[l + 1] - S[i + 1], S[l + 2] - S[i + 2]], c = cross(u, w); for (const m of [i, j, l]) { nor[m] += c[0]; nor[m + 1] += c[1]; nor[m + 2] += c[2]; } }
      const at = k + 1 + v * (6 + e); let err = 0, sum = 0;
      for (let i = 0; i < n; i++) {
        const s0 = S[i * 3], s1 = S[i * 3 + 1], s2 = S[i * 3 + 2], rx = R[0] * s0 + R[1] * s1 + R[2] * s2, ry = R[3] * s0 + R[4] * s1 + R[5] * s2, rz = R[6] * s0 + R[7] * s1 + R[8] * s2, x = rx + q.t[0], y = ry + q.t[1], z = -(rz + q.t[2]); if (z < 5) continue; const u = (F * x) / z, w = (F * y) / z, du = P[i * 2] - u, dv = P[i * 2 + 1] - w;
        const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1, m0 = nor[i * 3] / l, m1 = nor[i * 3 + 1] / l, m2 = nor[i * 3 + 2] / l, d = Math.hypot(x, y, z), see = (-(R[0] * m0 + R[1] * m1 + R[2] * m2) * x - (R[3] * m0 + R[4] * m1 + R[5] * m2) * y + (R[6] * m0 + R[7] * m1 + R[8] * m2) * z) / d; const vis = Math.max(0.02, Math.min(1, (see - 0.05) / 0.4)) ** 2, r = Math.hypot(du, dv) / sd, rob = 1 / (1 + (r / 4) ** 2), W = (vis * rob * base.sure[i] * (views[v].w ?? 1)) / (sd * sd);
        err += vis * (du * du + dv * dv); sum += vis; used++;
        // how the point in the picture moves with each number: the face, the focal length, the head (turning, moving), the expression
        const fz = F / z, ux = fz, uz = u / z, vz = w / z; let c = 0; const put = (dx, dy, dz) => { J[c * 2] = ux * dx + uz * dz; J[c * 2 + 1] = ux * dy + vz * dz; c++; }; // z here grows away from the camera: -dz
        for (let j = 0; j < k; j++) { const o = (j * n + i) * 3, p0 = base.B[o], p1 = base.B[o + 1], p2 = base.B[o + 2]; put(R[0] * p0 + R[1] * p1 + R[2] * p2, R[3] * p0 + R[4] * p1 + R[5] * p2, R[6] * p0 + R[7] * p1 + R[8] * p2); }
        J[c * 2] = u; J[c * 2 + 1] = w; c++; put(0, -rz, ry); put(rz, 0, -rx); put(-ry, rx, 0); put(1, 0, 0); put(0, 1, 0); put(0, 0, 1); for (let j = 0; j < e; j++) { const o = (j * n + i) * 3, p0 = base.E[o], p1 = base.E[o + 1], p2 = base.E[o + 2]; put(R[0] * p0 + R[1] * p1 + R[2] * p2, R[3] * p0 + R[4] * p1 + R[5] * p2, R[6] * p0 + R[7] * p1 + R[8] * p2); }
        for (let p = 0; p < c; p++) { const ju = J[p * 2] * W, jv = J[p * 2 + 1] * W, row = p <= k ? p : at + p - k - 1; b[row] += ju * du + jv * dv; for (let g = 0; g <= p; g++) A[row * N + (g <= k ? g : at + g - k - 1)] += ju * J[g * 2] + jv * J[g * 2 + 1]; }
      } q.rms = Math.sqrt(err / Math.max(1e-9, sum)) / big;
    }
    // what faces are like in general keeps the rest in place. The points of one face are not independent of each other: they weigh less than their number
    const few = 0.05; for (let i = 0; i < N * N; i++) A[i] *= few; for (let i = 0; i < N; i++) b[i] *= few; for (let j = 0; j < k; j++) { A[j * N + j] += prior; b[j] -= prior * a[j]; } const pf = free ? 1 / 0.12 ** 2 : 1e9; A[k * N + k] += pf; b[k] -= pf * (lf - lf0); for (let v = 0; v < V; v++) for (let j = 0; j < e; j++) { const o = k + 1 + v * (6 + e) + 6 + j; A[o * N + o] += 1 / 0.12 ** 2; b[o] -= st[v].e[j] / 0.12 ** 2; } for (let i = 0; i < N; i++) A[i * N + i] += 1e-6 * A[i * N + i] + 1e-9;
    const x = chol(A, b, N); for (let j = 0; j < k; j++) { const d = Math.max(-1, Math.min(1, x[j])); a[j] += d; for (let i = 0, o = j * n * 3; i < n * 3; i++) X[i] += d * base.B[o + i]; } lf += Math.max(-0.2, Math.min(0.2, x[k])); for (let v = 0; v < V; v++) { const o = k + 1 + v * (6 + e), q = st[v]; q.R = mul(turn([x[o], x[o + 1], x[o + 2]]), q.R); for (let c = 0; c < 3; c++) q.t[c] += x[o + 3 + c]; for (let j = 0; j < e; j++) q.e[j] += Math.max(-0.3, Math.min(0.3, x[o + 6 + j])); }
  }
  return { a, f: Math.exp(lf), X, views: st.map((q) => ({ R: q.R, t: q.t, e: q.e, rms: q.rms, ...angles(q.R) })) };
}
