// doll.c: a standing body out of round shapes, seen from the front. doll W H SS sex > raw rgba
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static inline V v(float x, float y, float z) { V r = {x, y, z}; return r; }
static inline V sub(V a, V b) { return v(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float st(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float smin(float a, float b, float k) { float h = cl(.5f + .5f * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); }
// a round cone between two points, flattened in depth by fz
static inline float cone(V p, V a, V b, float r1, float r2, float fz) { p.z = (p.z - a.z) / fz + a.z; V pa = sub(p, a), ba = sub(b, a); float h = cl(dot(pa, ba) / dot(ba, ba), 0, 1); V q = v(pa.x - ba.x * h, pa.y - ba.y * h, pa.z - ba.z * h); return (len(q) - (r1 + (r2 - r1) * h)) * (fz < 1 ? fz : 1); }
static inline float egg(V p, V c, V r) { V q = v((p.x - c.x) / r.x, (p.y - c.y) / r.y, (p.z - c.z) / r.z); float k0 = len(q), k1 = len(v(q.x / r.x, q.y / r.y, q.z / r.z)); return k0 * (k0 - 1) / (k1 + 1e-6f); }
static int F; // her
static float body(V p, int *id) {
  float s = p.x < 0 ? -1 : 1; V q = p; q.x = fabsf(p.x); // both sides alike
  float t, d, best = 1e9; int k = 0;
  // trunk
  if (!F) { t = egg(q, v(0, 345, 2), v(86, 84, 50)); t = smin(t, cone(q, v(30, 300, 4), v(84, 306, 6), 32, 27, .9f), 26); t = smin(t, cone(q, v(0, 380, 0), v(0, 500, 0), 68, 62, .7f), 30); }
  else { t = egg(q, v(0, 345, 0), v(66, 76, 42)); t = smin(t, cone(q, v(22, 300, 3), v(66, 305, 4), 25, 21, .9f), 24); t = smin(t, egg(q, v(14, 360, -20), v(46, 30, 27)), 22); t = smin(t, cone(q, v(0, 400, 0), v(0, 470, 0), 50, 56, .72f), 30); }
  float n = cone(q, v(0, F ? 238 : 215, 10), v(0, 300, 10), F ? 27 : 38, F ? 29 : 41, 1); t = smin(t, n, F ? 16 : 14);
  // arms
  float a = F ? cone(q, v(72, 308, 4), v(104, 425, 6), 19, 16, 1) : cone(q, v(92, 310, 6), v(128, 432, 8), 26, 22, 1);
  float b = F ? cone(q, v(104, 425, 6), v(126, 532, -4), 16, 11, 1) : cone(q, v(128, 432, 8), v(150, 543, -4), 21, 15, 1);
  a = smin(a, b, 1.5f); t = smin(t, a, 12); if (t < best) { best = t; k = 1; }
  // hands
  float hs = F ? .82f : 1; V h = F ? v(128, 540, -5) : v(152, 552, -5);
  d = egg(q, v(h.x + 1, h.y + 20 * hs, h.z), v(13 * hs, 21 * hs, 9 * hs)); d = smin(d, cone(q, h, v(h.x, h.y + 10, h.z), F ? 10 : 13, 12 * hs, .8f), 6);
  for (int i = 0; i < 4; i++) { float fx = h.x - 9 * hs + i * 6.6f * hs; d = smin(d, cone(q, v(fx, h.y + 34 * hs, h.z - 1), v(fx - 1 + (i - 1.5f) * .4f, h.y + (56 - fabsf(i - 1.4f) * 3) * hs, h.z - 4), 4.3f * hs, 3.4f * hs, 1), 2.2f); }
  d = smin(d, cone(q, v(h.x - 9 * hs, h.y + 10 * hs, h.z - 5), v(h.x - 17 * hs, h.y + 33 * hs, h.z - 9), 5.4f * hs, 4 * hs, 1), 4); if (d < best) { best = d; k = 2; }
  // hips and legs
  float l = F ? egg(q, v(0, 508, 2), v(74, 50, 48)) : egg(q, v(0, 512, 2), v(70, 46, 47));
  l = smin(l, F ? cone(q, v(37, 530, 2), v(44, 745, 0), 40, 26, 1) : cone(q, v(37, 535, 2), v(48, 750, 0), 41, 30, 1), 14);
  l = smin(l, F ? cone(q, v(44, 745, 0), v(48, 935, 6), 26, 18, 1) : cone(q, v(48, 750, 0), v(54, 935, 6), 30, 23, 1), 1.5f); if (l < best) { best = l; k = 3; }
  // shoes
  float g = F ? 50 : 57, w = F ? 21 : 26; d = egg(q, v(g + 2, 958, -14), v(w, 23, 50)); d = smin(d, egg(q, v(g + 5, 963, -42), v(w + 1, 19, 28)), 10); d = fmaxf(d, p.y - 982); if (d < best) { best = d; k = 4; }
  *id = k; (void)s; return best;
}
static V nor(V p) { int i; float e = .35f; V n = v(body(v(p.x + e, p.y, p.z), &i) - body(v(p.x - e, p.y, p.z), &i), body(v(p.x, p.y + e, p.z), &i) - body(v(p.x, p.y - e, p.z), &i), body(v(p.x, p.y, p.z + e), &i) - body(v(p.x, p.y, p.z - e), &i)); float l = len(n) + 1e-9f; return v(n.x / l, n.y / l, n.z / l); }
int main(int c, char **a) {
  int W = atoi(a[1]), H = atoi(a[2]), S = atoi(a[3]); F = a[4][0] == 'f'; unsigned char *o = calloc(W * H, 4); V L = v(-.42f, -.62f, -.66f); float ll = len(L); L = v(L.x / ll, L.y / ll, L.z / ll);
  #pragma omp parallel for schedule(dynamic, 8)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float R = 0, G = 0, B = 0, A = 0;
    for (int j = 0; j < S; j++) for (int i = 0; i < S; i++) { V p = v(x + (i + .5f) / S - W * .5f, y + (j + .5f) / S, -130); int id = 0, hit = 0; for (int n = 0; n < 90; n++) { float d = body(p, &id); if (d < .06f) { hit = 1; break; } p.z += d * .85f; if (p.z > 130) break; } if (!hit) continue;
      V n = nor(p); float ao = 0, w = 1; int z; for (int m = 1; m < 6; m++) { float h = m * 7.f; ao += w * (h - body(v(p.x + n.x * h, p.y + n.y * h, p.z + n.z * h), &z)); w *= .62f; } ao = cl(1 - ao * .021f, .35f, 1);
      float k = cl(dot(n, L), 0, 1), up = .5f - .5f * n.y, f = powf(1 - cl(-n.z, 0, 1), 3), e = .56f + .2f * up + .32f * k; e *= ao; e -= .16f * f;
      float r, g, b; if (id == 2 || (id == 1 && p.y < 292 + 14 * cosf(p.x * .045f) && fabsf(p.x) < (F ? 44 : 50))) { r = 250; g = 190; b = 163; } else if (id == 1 && p.y < 528) { r = 245; g = 245; b = 247; } else if (id == 4) { r = 240; g = 240; b = 242; } else { r = 172; g = 176; b = 184; }
      if (id == 1 && p.y > 505) { r = 236; g = 236; b = 239; } R += r * e; G += g * e; B += b * e; A += 1; }
    unsigned char *q = o + (y * W + x) * 4; if (A > 0) { q[0] = cl(R / A, 0, 255); q[1] = cl(G / A, 0, 255); q[2] = cl(B / A, 0, 255); q[3] = 255 * A / (S * S); } }
  fwrite(o, 4, W * H, stdout); return 0; }
