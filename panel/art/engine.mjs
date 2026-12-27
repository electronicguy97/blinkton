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
export const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map((r) => r.map((v) => (v + 0.5) / 16 - 0.5));

// Maximum total lighting error (in ramp steps) allowed from all culled lights combined.
const LIGHT_ERR = 0.008;

export class Canvas {
  constructor(w, h, ambient = 0.3, clear = false, ox = 0, oy = 0) {
    Object.assign(this, { w, h, ox, oy, ambient, lights: [], litCells: 0 });
    const n = w * h;
    this.mat = new Array(n).fill(clear ? null : 'ink'); this.b = new Float32Array(n); this.e = new Float32Array(n).fill(-1);
    this.sh = new Float32Array(n).fill(1); this.z = new Float32Array(n);
    this.nx = new Float32Array(n); this.ny = new Float32Array(n); this.nz = new Float32Array(n).fill(1);
  }
  clone() {
    const c = Object.create(Canvas.prototype);
    Object.assign(c, { w: this.w, h: this.h, ox: this.ox, oy: this.oy, ambient: this.ambient, lights: this.lights.slice(), litCells: 0 });
    c.mat = this.mat.slice(); c.b = this.b.slice(); c.e = this.e.slice(); c.sh = this.sh.slice(); c.z = this.z.slice();
    c.nx = this.nx.slice(); c.ny = this.ny.slice(); c.nz = this.nz.slice();
    return c;
  }
  put(x, y, mat, b = 0, o) {
    x = Math.round(x) - this.ox; y = Math.round(y) - this.oy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    this.mat[i] = mat; this.b[i] = b; this.sh[i] = 1;
    if (o) {
      this.z[i] = o.z ?? 4; this.e[i] = o.e ?? -1;
      const n = o.n;
      if (n) { this.nx[i] = n[0]; this.ny[i] = n[1]; this.nz[i] = n[2]; } else { this.nx[i] = 0; this.ny[i] = 0; this.nz[i] = 1; }
    } else {
      this.z[i] = 4; this.e[i] = -1; this.nx[i] = 0; this.ny[i] = 0; this.nz[i] = 1;
    }
  }
  rect(x, y, w, h, mat, b = 0, { edge = 0, ...o } = {}) {
    const j0 = Math.max(0, Math.floor(this.oy - y) - 1); const j1 = Math.min(h, Math.ceil(this.oy + this.h - y) + 1);
    const i0 = Math.max(0, Math.floor(this.ox - x) - 1); const i1 = Math.min(w, Math.ceil(this.ox + this.w - x) + 1);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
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
    const y0 = Math.max(this.oy, Math.floor(cy - ry - 1)); const y1 = Math.min(this.oy + this.h - 1, Math.floor(cy + ry + 1));
    const x0 = Math.max(this.ox, Math.floor(cx - rx * 1.4 - 1)); const x1 = Math.min(this.ox + this.w - 1, Math.floor(cx + rx * 1.4 + 1));
    const n = [0, 0, 1]; const opt = { ...o, n };
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const v = (y - cy) / ry; const u = (x - cx) / (rx * (1 + taper * v));
      const r = Math.abs(u) ** p + Math.abs(v) ** p;
      if (!(r <= 1) || (clip && !clip(x, y))) continue;
      const a = Math.sign(u) * Math.abs(u) ** (p - 1); const c = Math.sign(v) * Math.abs(v) ** (p - 1); const d = Math.sqrt(1 - r) + flat;
      const l = Math.hypot(a, c, d); n[0] = a / l; n[1] = c / l; n[2] = d / l; this.put(x, y, mat, b, opt);
    }
  }
  blob(cx, cy, rx, ry, mat, b = 0, o = {}) { this.solid(cx, cy, rx, ry, mat, b, o); }
  poly(pts, mat, b = 0, o) {
    const ys = pts.map((p) => p[1]); const xs = pts.map((p) => p[0]);
    const y0 = Math.max(this.oy, Math.floor(Math.min(...ys))); const y1 = Math.min(this.oy + this.h - 1, Math.floor(Math.max(...ys)));
    const x0 = Math.max(this.ox, Math.floor(Math.min(...xs))); const x1 = Math.min(this.ox + this.w - 1, Math.floor(Math.max(...xs)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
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
  shade(test, k = 0.5) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (test(x + this.ox, y + this.oy)) this.sh[y * this.w + x] *= k; }
  light(x, y, z, r, i) { this.lights.push([x, y, z, r, i]); }
  // RGBA bytes
  // tint: multiply and add per channel, for the colour of the hour; clear cells (mat null) stay transparent.
  render(tint = [[1, 1, 1], [0, 0, 0]]) {
    const { w, h, ox, oy, mat, b, e, sh, z, nx, ny, nz, lights, ambient } = this;
    const n = w * h; const nl = lights.length;
    let lit = null; let evals = 0;
    if (nl) {
      lit = new Float32Array(n).fill(ambient);
      const active = new Uint8Array(n); const curved = []; let minZ = Infinity;
      for (let i = 0; i < n; i++) if (mat[i] !== null && e[i] < 0) {
        if (z[i] < minZ) minZ = z[i];
        if (nx[i] === 0 && ny[i] === 0 && nz[i] === 1) active[i] = 1; else { active[i] = 2; curved.push(i); }
      }
      const eps = LIGHT_ERR / (6.2 * nl);
      for (let li = 0; li < nl; li++) {
        const L = lights[li]; const lx = L[0] - ox; const ly = L[1] - oy; const lz = L[2]; const r = L[3]; const k = L[4];
        if (k <= eps) continue;
        const r2 = r * r; const kR2 = k * r2; const gen = r * Math.sqrt(k / eps - 1); const maxDz = lz - minZ;
        if (maxDz > 0) {
          const flat = Math.cbrt(kR2 * maxDz / eps); const reach = gen < flat ? gen : flat; const reach2 = reach * reach;
          const y0 = Math.max(0, Math.ceil(ly - reach)); const y1 = Math.min(h - 1, Math.floor(ly + reach));
          for (let y = y0; y <= y1; y++) {
            const dy = ly - y; const dy2 = dy * dy; const span = Math.sqrt(Math.max(0, reach2 - dy2));
            const x0 = Math.max(0, Math.ceil(lx - span)); const x1 = Math.min(w - 1, Math.floor(lx + span));
            const row = y * w;
            for (let x = x0; x <= x1; x++) {
              const i = row + x; if (active[i] !== 1) continue;
              const dz = lz - z[i]; if (dz <= 0) continue;
              evals++;
              const dx = lx - x; const q2 = dx * dx + dy2 + dz * dz;
              lit[i] += kR2 * dz / (Math.sqrt(q2) * (r2 + q2));
            }
          }
        }
        if (curved.length) {
          const gReach2 = gen * gen;
          for (let ci = 0; ci < curved.length; ci++) {
            const i = curved[ci]; const x = i % w; const y = (i - x) / w;
            const dx = lx - x; const dy = ly - y; const d2 = dx * dx + dy * dy;
            if (d2 > gReach2) continue;
            const dz = lz - z[i]; const dot = dx * nx[i] + dy * ny[i] + dz * nz[i];
            if (dot <= 0) continue;
            evals++;
            const q2 = d2 + dz * dz; const q = Math.sqrt(q2);
            lit[i] += kR2 * (dot >= q ? 1 : dot / q) / (r2 + q2);
          }
        }
      }
    }
    this.litCells = evals;
    const out = new Uint8Array(n * 4);
    const m0 = tint[0][0]; const m1 = tint[0][1]; const m2 = tint[0][2];
    const a0 = tint[1][0]; const a1 = tint[1][1]; const a2 = tint[1][2];
    for (let y = 0; y < h; y++) {
      const brow = BAYER[(y + oy) & 3]; const row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x; const m = mat[i]; if (m === null) continue;
        const glow = e[i] >= 0; const t = glow ? e[i] : (lit ? lit[i] : ambient) * sh[i] * 6.2 + b[i];
        const c = RAMP[m][Math.max(0, Math.min(6, Math.round(t + brow[(x + ox) & 3] * (glow ? 0.5 : 0.36))))];
        const o = i * 4;
        out[o] = Math.max(0, Math.min(255, c[0] * m0 + a0));
        out[o + 1] = Math.max(0, Math.min(255, c[1] * m1 + a1));
        out[o + 2] = Math.max(0, Math.min(255, c[2] * m2 + a2));
        out[o + 3] = 255;
      }
    }
    return out;
  }
}
