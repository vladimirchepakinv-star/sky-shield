'use strict';
// ================= World: terrain, water, trees, clouds, airbase =================
const World = {
  N: 160, CELL: 150, HALF: 12000, AB: [0, 7600], ABH: 60,
  rawH(x, z) {
    const n = Noise.fbm(x / 7000 + 3.1, z / 7000 - 1.7, 5);
    let h = (n - 0.40) * 1500;
    const mount = smooth(0.42, 0.72, Noise.fbm(x / 9000 + 9.3, z / 9000 + 4.1, 2));
    const r = Noise.ridge(x / 3200, z / 3200, 4);
    h += r * r * 2100 * mount;
    const ed = Math.max(Math.abs(x), Math.abs(z)) / this.HALF;
    h -= smooth(0.72, 1.0, ed) * 1100;
    const db = Math.hypot(x - this.AB[0], (z - this.AB[1]) * 0.55);
    const t = smooth(800, 2200, db);
    return lerp(this.ABH, Math.max(h, t < 1 ? 20 : h), t);
  },
  gen(quality) {
    const N = this.N, C = this.CELL, H = this.HALF;
    const hs = this.h = new Float32Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) hs[j * (N + 1) + i] = this.rawH(-H + i * C, -H + j * C);
    const hAt = (i, j) => hs[j * (N + 1) + i];
    const P = (i, j) => [-H + i * C, hAt(i, j), -H + j * C];
    const tcol = (m, n) => {
      const h = m[1], slope = 1 - n[1], j = (Noise.hash(Math.floor(m[0]), Math.floor(m[2])) - 0.5) * 0.07;
      let c;
      if (h < 3) c = [0.80, 0.74, 0.54];
      else if (h < 300) c = [0.35 + j, 0.53 + j, 0.23];
      else if (h < 750) c = [0.27 + j, 0.44 + j, 0.20];
      else if (h < 1250) c = [0.47 + j, 0.44 + j, 0.39 + j];
      else c = [0.92, 0.94, 0.97];
      if (slope > 0.32 && h >= 3 && h < 1300) c = [0.44 + j, 0.41 + j, 0.36 + j];
      if (h > 1150 && slope < 0.25) c = [0.92, 0.94, 0.97];
      return c;
    };
    const mb = new MB();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      if (a[1] < -60 && b[1] < -60 && c[1] < -60 && d[1] < -60) continue;
      if ((i + j) & 1) { mb.tri(a, d, b, tcol); mb.tri(b, d, c, tcol); } else { mb.tri(a, d, c, tcol); mb.tri(a, c, b, tcol); }
    }
    // airbase
    const ab = this.AB, y = this.ABH + 0.4;
    mb.plate([[ab[0] - 30, y, ab[1] - 1300], [ab[0] + 30, y, ab[1] - 1300], [ab[0] + 30, y, ab[1] + 1300], [ab[0] - 30, y, ab[1] + 1300]], [0, 1, 0], 0.4, [0.26, 0.27, 0.29]);
    for (let z = -1200; z < 1200; z += 80) mb.plate([[ab[0] - 1, y + 0.25, ab[1] + z], [ab[0] + 1, y + 0.25, ab[1] + z], [ab[0] + 1, y + 0.25, ab[1] + z + 40], [ab[0] - 1, y + 0.25, ab[1] + z + 40]], [0, 1, 0], 0.1, [0.95, 0.95, 0.95]);
    mb.plate([[ab[0] + 60, y, ab[1] - 900], [ab[0] + 80, y, ab[1] - 900], [ab[0] + 80, y, ab[1] + 900], [ab[0] + 60, y, ab[1] + 900]], [0, 1, 0], 0.4, [0.3, 0.31, 0.33]);
    for (let k = 0; k < 7; k++) {
      const z = ab[1] - 600 + k * 170;
      mb.loft([{ x: ab[0] + 150, y: this.ABH, z: z - 25, w: 46, h: 30 }, { x: ab[0] + 150, y: this.ABH, z: z + 25, w: 46, h: 30 }], 10, [0.47, 0.52, 0.45], { e: 1, cap0: [0.2, 0.22, 0.2], cap1: [0.42, 0.47, 0.4] });
    }
    mb.box([ab[0] + 120, this.ABH + 18, ab[1] + 700], [10, 36, 10], [0.8, 0.8, 0.78]);
    mb.box([ab[0] + 120, this.ABH + 39, ab[1] + 700], [16, 6, 16], [0.35, 0.55, 0.65, 0.2]);
    this.terrain = GL.upload(mb.build());

    // trees
    const tb = new MB(), nT = quality > 0.8 ? 3200 : 1200;
    let placed = 0, tries = 0;
    while (placed < nT && tries < nT * 12) {
      tries++;
      const x = rnd(-H + 300, H - 300), z = rnd(-H + 300, H - 300);
      if (Noise.fbm(x / 2500 + 40, z / 2500 + 40, 3) < 0.5) continue;
      const h = this.heightAt(x, z); if (h < 10 || h > 900) continue;
      if (Math.abs(this.heightAt(x + 40, z) - h) > 22 || Math.abs(this.heightAt(x, z + 40) - h) > 22) continue;
      if (Math.hypot(x - ab[0], z - ab[1]) < 1500) continue;
      const th = rnd(14, 24), r = th * rnd(0.26, 0.34), g = rnd(-0.04, 0.04), col = [0.14 + g, 0.30 + g, 0.13];
      const top = [x, h + th, z], ring = [];
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; ring.push([x + Math.cos(a) * r, h + th * 0.15, z + Math.sin(a) * r]); }
      for (let k = 0; k < 5; k++) tb.tri(ring[k], ring[(k + 1) % 5], top, col);
      placed++;
    }
    this.trees = GL.upload(tb.build());

    // water
    const wb = new MB(), W = 60000;
    wb.quad([-W, 0, -W], [W, 0, -W], [W, 0, W], [-W, 0, W], [0.13, 0.33, 0.48]);
    this.water = GL.upload(wb.build());

    // clouds
    const ico = this.icosphere();
    const cb = new MB(), nC = quality > 0.8 ? 70 : 38;
    this.cloudList = [];
    for (let k = 0; k < nC; k++) {
      const cx = rnd(-H * 1.3, H * 1.3), cz = rnd(-H * 1.3, H * 1.3), cy = rnd(1700, 2900), parts = 4 + (Math.random() * 5 | 0);
      this.cloudList.push([cx, cy, cz]);
      for (let p = 0; p < parts; p++) {
        const r = rnd(70, 210), ox = rnd(-260, 260), oz = rnd(-200, 200), oy = rnd(-20, 70);
        const shade = rnd(0.93, 1.0), col = [shade, shade, shade + 0.02, 0.45];
        cb.addT({ v: ico.map(v => v) }, p0 => [cx + ox + p0[0] * r * 1.25, cy + oy + Math.max(p0[1], -0.35) * r * 0.62, cz + oz + p0[2] * r]);
        // recolor last added: (addT copies color from src) -> src ico colored white already
        void col;
      }
    }
    this.clouds = GL.upload(cb.build());
  },
  icosphere() {
    const t = (1 + Math.sqrt(5)) / 2;
    let vs = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(V.norm);
    let fs = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const nf = [];
    for (const f of fs) {
      const a = vs[f[0]], b = vs[f[1]], c = vs[f[2]];
      const ab = V.norm(V.lerp(a, b, 0.5)), bc = V.norm(V.lerp(b, c, 0.5)), ca = V.norm(V.lerp(c, a, 0.5));
      nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    const out = [];
    for (const f of nf) for (const p of f) out.push(p[0], p[1], p[2], 0, 0, 0, 0.98, 0.99, 1.0, 0.7);
    return out;
  },
  heightAt(x, z) {
    const N = this.N, C = this.CELL, H = this.HALF;
    const fx = (x + H) / C, fz = (z + H) / C;
    if (fx < 0 || fz < 0 || fx >= N || fz >= N) return -200;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, hs = this.h, R = N + 1;
    const a = hs[j * R + i], b = hs[j * R + i + 1], c = hs[(j + 1) * R + i + 1], d = hs[(j + 1) * R + i];
    // match triangulation
    if ((i + j) & 1) { // tris (a,d,b) and (b,d,c): split along b-d (u+v=1)
      if (u + v < 1) return a + (b - a) * u + (d - a) * v;
      return c + (d - c) * (1 - u) + (b - c) * (1 - v);
    } else { // (a,d,c),(a,c,b): split along a-c (u=v)
      if (u > v) return a + (b - a) * u + (c - b) * v;
      return a + (d - a) * v + (c - d) * u;
    }
  },
  ground(x, z) { return Math.max(0, this.heightAt(x, z)); },
  draw() {
    GL.draw(this.water, M.model(Q.id(), [0, 0, 0]), null, 1.0);
    const I = M.model(Q.id(), [0, 0, 0]);
    GL.draw(this.terrain, I);
    GL.draw(this.trees, I);
  },
  drawClouds() { GL.draw(this.clouds, M.model(Q.id(), [0, 0, 0])); },
};
