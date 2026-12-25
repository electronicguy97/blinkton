// The pixel engine of Blinkton in plain JavaScript: seven-step colour ramps, lights, dither. No libraries.
const HEX = {
  wall: '0f1226 1b1f3b 2a3352 3d4d63 5c6f6f 8a9478 bdb886', wall2: '0f1226 1a1c38 25304a 31465a 456360 65826a 97a57a',
  wood: '0f1226 261a33 45263a 6b3a3a 94553f c07f4d e6b169', dkwood: '0f1226 1c152b 331d33 4f2a35 6e3d38 935a42 bd8550',
  paper: '1b1f3b 3a3f5e 666a80 9a9690 cbbf9f ece0b8 fff6d8', metal: '0f1226 1b2140 303d5a 4c607a 748b9a a6b8b4 e0e6cc',
  red: '0f1226 2f1533 5e1b38 942a37 cb4036 ee6f42 ffb163', green: '0f1226 14233a 1c3d43 2b5e48 4b8446 85aa4b c8cf6c',
  blue: '0f1226 17204a 213a72 2f5f9a 4a92b8 86c5cb d2efdc', orange: '1b1f3b 4a2238 80363a b85a35 e3863b f7b255 ffdf8e',
  white: '2a3352 4a5273 757c96 a5a7ae d3cfbf f1e9cf fffbe8', brick: '0f1226 21182f 3b2136 5a2d38 7c403c 9f5b45 c98456',
  teal: '0f1226 13263f 18424f 21645f 3a8a73 70b487 bfdc9e', purple: '0f1226 211a42 3b2860 5c3c7c 855a94 b585a4 e6bdb6',
  yellow: '2f1533 5e3a35 94603a c98f3e f0c04c ffe07a fff5bd', pink: '1b1f3b 45244f 7c3560 b8506f df7d83 f4ac9c ffdcc0',
  ink: '0a0c1a 12142a 1f2340 30365a 474f74 6b7691 a3abb5', sky: '17204a 254478 3a6ea5 5b9dc6 8cc7da bfe5e4 effbee',
};
export const RAMP = Object.fromEntries(Object.entries(HEX).map(([k, v]) => [k, v.split(' ').map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)))]));
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map((r) => r.map((v) => (v + 0.5) / 16 - 0.5));

export class Canvas {
  constructor(w, h, ambient = 0.3, clear = false) {
    Object.assign(this, { w, h, ambient, lights: [] });
    const n = w * h;
    this.mat = new Array(n).fill(clear ? null : 'ink'); this.b = new Float32Array(n); this.e = new Float32Array(n).fill(-1);
    this.sh = new Float32Array(n).fill(1); this.z = new Float32Array(n);
    this.nx = new Float32Array(n); this.ny = new Float32Array(n); this.nz = new Float32Array(n).fill(1);
  }
  put(x, y, mat, b = 0, { z = 4, e = -1, n } = {}) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    this.mat[i] = mat; this.b[i] = b; this.e[i] = e; this.z[i] = z; this.sh[i] = 1;
    [this.nx[i], this.ny[i], this.nz[i]] = n ?? [0, 0, 1];
  }
  rect(x, y, w, h, mat, b = 0, { edge = 0, ...o } = {}) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let q = b;
      if (edge && w > 1 && h > 1) q += (j === 0 ? edge : 0) + (i === 0 ? edge * 0.5 : 0) - (j === h - 1 ? edge : 0) - (i === w - 1 ? edge * 0.7 : 0);
      this.put(x + i, y + j, mat, q, o);
    }
  }
  dots(points, mat, b = 0, o) { for (const [x, y] of points) this.put(x, y, mat, b, o); }
  line(x0, y0, x1, y1, mat, b = 0, t = 1, o = {}) {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)) * 2;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n; const y = y0 + (y1 - y0) * i / n;
      if (t > 1) this.blob(x, y, t / 2, t / 2, mat, b, o); else this.put(x, y, mat, b, o);
    }
  }
  // A rounded solid: p 2 is an oval, 6 nearly a box. taper widens it downwards. The normal gives it volume.
  solid(cx, cy, rx, ry, mat, b = 0, { p = 2, taper = 0, clip, flat = 0.35, ...o } = {}) {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx * 1.4 - 1); x <= cx + rx * 1.4 + 1; x++) {
      const v = (y - cy) / ry; const u = (x - cx) / (rx * (1 + taper * v));
      const r = Math.abs(u) ** p + Math.abs(v) ** p;
      if (!(r <= 1) || (clip && !clip(x, y))) continue;
      const a = Math.sign(u) * Math.abs(u) ** (p - 1); const c = Math.sign(v) * Math.abs(v) ** (p - 1); const d = Math.sqrt(1 - r) + flat;
      const l = Math.hypot(a, c, d); this.put(x, y, mat, b, { ...o, n: [a / l, c / l, d / l] });
    }
  }
  blob(cx, cy, rx, ry, mat, b = 0, o = {}) { this.solid(cx, cy, rx, ry, mat, b, o); }
  poly(pts, mat, b = 0, o) {
    const ys = pts.map((p) => p[1]); const xs = pts.map((p) => p[0]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      let inside = false; let near = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, ay] = pts[i]; const [bx, by] = pts[j];
        if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
        if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < 0.5) near = true;
      }
      if (inside || near) this.put(x, y, mat, b, o);
    }
  }
  shade(test, k = 0.5) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (test(x, y)) this.sh[y * this.w + x] *= k; }
  light(x, y, z, r, i) { this.lights.push([x, y, z, r, i]); }
  // RGBA bytes
  // tint: multiply and add per channel, for the colour of the hour; clear cells (mat null) stay transparent.
  render(tint = [[1, 1, 1], [0, 0, 0]]) {
    const out = new Uint8Array(this.w * this.h * 4);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x; if (this.mat[i] === null) continue; let l = this.ambient;
      for (const [lx, ly, lz, r, k] of this.lights) {
        const dx = lx - x; const dy = ly - y; const dz = lz - this.z[i]; const q = Math.hypot(dx, dy, dz);
        l += k * Math.max(0, Math.min(1, (dx * this.nx[i] + dy * this.ny[i] + dz * this.nz[i]) / q)) / (1 + (q / r) ** 2);
      }
      const glow = this.e[i] >= 0; const t = glow ? this.e[i] : l * this.sh[i] * 6.2 + this.b[i];
      const c = RAMP[this.mat[i]][Math.max(0, Math.min(6, Math.round(t + BAYER[y % 4][x % 4] * (glow ? 0.5 : 0.36))))];
      for (let q = 0; q < 3; q++) out[i * 4 + q] = Math.max(0, Math.min(255, c[q] * tint[0][q] + tint[1][q])); out[i * 4 + 3] = 255;
    }
    return out;
  }
}
