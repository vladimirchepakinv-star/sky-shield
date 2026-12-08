'use strict';
// ================= Procedural aircraft models (nose = -Z, up = +Y, right = +X) =================
const Models = {};
(function () {
  const RED = rgb('#d4231f'), DARK = rgb('#33373d'), NOZ = rgb('#5b5753'), GLOW = [1.0, 0.55, 0.22, 1], WHITE = rgb('#eceff1');
  const camo = (C, sc, seed) => (m, n) => {
    if (n[1] < -0.6) return C.belly;
    const v = Noise.v(m[0] * sc + seed, m[2] * sc - seed * 0.7 + m[1] * 0.4);
    return v < 0.36 ? C.c2 : v > 0.66 ? C.c3 : C.c1;
  };
  const splinter = (C) => (m, n) => {
    if (n[1] < -0.6) return C.belly;
    const h = Noise.hash(Math.floor((m[0] * 0.8 + m[2] * 0.5) / 1.6), Math.floor((m[2] * 0.9 - m[0] * 0.45) / 1.25));
    return h < 0.3 ? C.c2 : h < 0.55 ? C.c1 : h < 0.8 ? C.c3 : C.c4;
  };
  const both = f => { f(1); f(-1); };
  const nozzle = (mb, x, y, z, r) => { mb.disc([x, y, z], r * 0.8, null, [1, 0, 0], [0, 1, 0], GLOW, 10); };
  const tailStar = (mb, x, s, y, z, r, nrm) => {
    mb.star([x + nrm[0] * 0.09, y + nrm[1] * 0.09, z], [0, 0, 1], [nrm[1] * -1 * 0 + 0, 1, 0].map((v, i) => i === 0 ? -nrm[1] : i === 1 ? nrm[0] : 0), r, RED);
    mb.star([x - nrm[0] * 0.09, y - nrm[1] * 0.09, z], [0, 0, 1], [-nrm[1], nrm[0], 0], r, RED);
  };
  const missile = (mb, x, y, z, col) => {
    mb.loft([{ x, y, z: z - 1.5, w: 0.03, h: 0.03 }, { x, y, z: z - 1.2, w: 0.17, h: 0.17 }, { x, y, z: z + 1.4, w: 0.17, h: 0.17 }], 6, col || WHITE);
    mb.plate([[x - 0.35, y, z + 1.0], [x + 0.35, y, z + 1.0], [x + 0.35, y, z + 1.4], [x - 0.35, y, z + 1.4]], [0, 1, 0], 0.03, col || WHITE);
  };

  const MET2 = rgb('#b8bec4');
  const extras = (mb, W, o) => {
    mb.loft([{ z: o.nose - 1.3, w: 0.035, h: 0.035, y: o.ny }, { z: o.nose - 0.5, w: 0.05, h: 0.05, y: o.ny }, { z: o.nose + 0.2, w: 0.07, h: 0.07, y: o.ny }], 6, MET2);
    if (o.irst && !Models.NOCAN) mb.loft([{ x: o.irst[0], z: o.irst[2] - 0.22, w: 0.05, h: 0.05, y: o.irst[1] }, { x: o.irst[0], z: o.irst[2] - 0.12, w: 0.27, h: 0.27, y: o.irst[1] }, { x: o.irst[0], z: o.irst[2] + 0.06, w: 0.3, h: 0.3, y: o.irst[1] }, { x: o.irst[0], z: o.irst[2] + 0.25, w: 0.18, h: 0.14, y: o.irst[1] - 0.05 }], 10, [0.42, 0.36, 0.16, 0.35]);
    if (!Models.NOCAN) for (const z of o.frames) mb.box([0, o.fy, z], [0.62, 0.05, 0.06], DARK);
    both(s => W(s).box([s * o.tip[0], o.tip[1], o.tip[2]], [0.1, 0.08, 0.22], s < 0 ? [1, 0.15, 0.1, 1] : [0.15, 1, 0.25, 1]));
    mb.box([0, o.ant[0], o.ant[1]], [0.03, 0.32, 0.26], DARK);
    mb.box([0, -o.ant[0] + 0.1, o.ant[1] + 1.5], [0.03, 0.22, 0.2], DARK);
  };
  // ---------- Su-27 ----------
  function su27(o = {}) {
    const PT = { b: new MB(), l: new MB(), r: new MB() }, mb = PT.b, W = s => s > 0 ? PT.r : PT.l;
    const C = o.C || { c1: rgb('#a5b8c9'), c2: rgb('#7c99b4'), c3: rgb('#c6d2dc'), belly: rgb('#cfd8df') };
    const body = o.split ? splinter(C) : camo(C, 0.22, 1.3), rad = o.rad || rgb('#dfe3e6'), glass = [0.10, 0.16, 0.24, 0.12];
    if (o.canard) both(s => mb.plate([[s * 0.95, 0.32, -6.9], [s * 2.75, 0.32, -5.5], [s * 2.75, 0.32, -4.95], [s * 0.95, 0.32, -4.7]], [0, 1, 0], 0.08, body));
    if (o.twoSeat && !Models.NOCAN) mb.loft([{ z: -5.2, w: 0.7, h: 0.6, y: 0.78, c: glass }, { z: -4.0, w: 0.8, h: 0.85, y: 0.82, c: glass }, { z: -2.9, w: 0.7, h: 0.65, y: 0.76, c: glass }, { z: -1.6, w: 0.25, h: 0.12, y: 0.6 }], 8, body);
    if (o.ifr) mb.loft([{ x: -0.55, z: -9.6, w: 0.04, h: 0.04, y: 0.62 }, { x: -0.55, z: -9.3, w: 0.08, h: 0.08, y: 0.62 }, { x: -0.5, z: -8.2, w: 0.1, h: 0.1, y: 0.55 }], 6, MET2);
    mb.loft([{ z: -11.2, w: 0.06, h: 0.06, y: 0, c: rad }, { z: -10.3, w: 0.5, h: 0.48, y: 0, c: rad }, { z: -9.0, w: 0.9, h: 0.86, y: 0.02 }, { z: -7.0, w: 1.15, h: 1.2, y: 0.08 }, { z: -4.6, w: 1.4, h: 1.25, y: 0.1 }, { z: -2.0, w: 1.9, h: 1.0, y: 0.05 }, { z: 3.5, w: 1.5, h: 0.85, y: 0.1 }, { z: 8.2, w: 0.8, h: 0.55, y: 0.25 }, { z: 11.0, w: 0.25, h: 0.25, y: 0.3 }], 16, body, { e: 0.85, cut: Models.NOCAN ? { z0: -7.1, z1: -4.5, y: 0.3 } : null });
    if (!Models.NOCAN) mb.loft([{ z: -8.4, w: 0.15, h: 0.1, y: 0.55, c: glass }, { z: -7.6, w: 0.75, h: 0.75, y: 0.72, c: glass }, { z: -6.0, w: 0.85, h: 0.9, y: 0.8, c: glass }, { z: -4.6, w: 0.7, h: 0.6, y: 0.75 }, { z: -2.6, w: 0.2, h: 0.1, y: 0.6 }], 8, body);
    both(s => {
      mb.loft([{ x: s * 1.2, z: -3.6, w: 1.1, h: 0.95, y: -0.62 }, { x: s * 1.25, z: -1.0, w: 1.2, h: 1.0, y: -0.58 }, { x: s * 1.25, z: 5.5, w: 1.15, h: 1.0, y: -0.4 }, { x: s * 1.25, z: 9.6, w: 1.0, h: 0.95, y: -0.3, c: NOZ }, { x: s * 1.25, z: 10.4, w: 0.95, h: 0.92, y: -0.28, c: NOZ }, { x: s * 1.25, z: 11.5, w: 0.85, h: 0.85, y: -0.28 }], 8, body, { e: 0.75, cap0: DARK });
      nozzle(mb, s * 1.25, -0.28, 11.45, 0.42); mb.disc([s * 1.25, -0.28, 11.2], 0.3, null, [1, 0, 0], [0, 1, 0], [0.12, 0.1, 0.1], 10);
      W(s).plate([[s * 1.7, -0.05, -1.6], [s * 7.5, -0.05, 3.5], [s * 7.5, -0.05, 5.3], [s * 1.7, -0.05, 5.6]], [0, 1, 0], 0.18, body);
      W(s).plate([[s * 1.75, 0.08, 4.6], [s * 7.45, 0.08, 4.5], [s * 7.45, 0.08, 4.56], [s * 1.75, 0.08, 4.66]], [0, 1, 0], 0.02, DARK);
      W(s).plate([[s * 4.6, 0.09, 4.55], [s * 4.6, 0.09, 5.4], [s * 4.66, 0.09, 5.4], [s * 4.66, 0.09, 4.55]], [0, 1, 0], 0.02, DARK);
      mb.loft([{ x: s * 2.9, y: -0.75, z: -0.5, w: 0.04, h: 0.04, c: rgb('#8a8f94') }, { x: s * 2.9, y: -0.75, z: -0.1, w: 0.24, h: 0.24 }, { x: s * 2.9, y: -0.75, z: 3.2, w: 0.24, h: 0.24 }, { x: s * 2.9, y: -0.75, z: 3.3, w: 0.18, h: 0.18, c: DARK }], 8, WHITE);
      mb.plate([[s * 2.6, -0.75, 2.6], [s * 3.2, -0.75, 2.6], [s * 3.2, -0.75, 3.3], [s * 2.6, -0.75, 3.3]], [0, 1, 0], 0.03, WHITE);
      mb.box([s * 2.9, -0.45, 1.3], [0.08, 0.35, 2.0], rgb('#7d8f9f'));
      mb.plate([[s * 0.55, 0.02, -7.0], [s * 1.75, 0, -1.6], [s * 1.75, 0, 1.2], [s * 0.7, 0.02, 1.2]], [0, 1, 0], 0.12, body);
      mb.plate([[s * 1.95, -0.25, 6.6], [s * 5.2, -0.25, 9.6], [s * 5.2, -0.25, 10.6], [s * 1.95, -0.25, 10.8]], [0, 1, 0], 0.12, body);
      mb.plate([[s * 1.5, 0.2, 5.0], [s * 1.5, 4.0, 8.7], [s * 1.5, 4.0, 9.9], [s * 1.5, 0.2, 9.9]], [1, 0, 0], 0.14, body);
      mb.plate([[s * 1.5, 3.75, 8.45], [s * 1.5, 4.05, 8.75], [s * 1.5, 4.05, 9.95], [s * 1.5, 3.75, 9.95]], [1, 0, 0], 0.18, DARK);
      tailStar(mb, s * 1.5, s, 2.3, 8.3, 0.62, [1, 0, 0]);
      mb.plate([[s * 1.25, -1.0, 5.5], [s * 1.35, -1.9, 7.2], [s * 1.35, -1.9, 8.0], [s * 1.25, -1.0, 8.0]], [1, 0, 0], 0.08, body);
      W(s).star([s * 5.8, 0.06, 4.3], [1, 0, 0], [0, 0, 1], 0.55, RED);
      missile(W(s), s * 7.65, -0.05, 3.6);
      missile(W(s), s * 4.9, -0.45, 2.6);
    });
    mb.plate([[-0.45, 0.56, -3.6], [0.45, 0.56, -3.6], [0.45, 0.55, -1.8], [-0.45, 0.55, -1.8]], [0, 1, 0], 0.02, DARK);
    extras(mb, W, { nose: -11.2, ny: 0, irst: [0.2, 0.5, -8.7], frames: [-7.55, -5.95], fy: 0.98, tip: [7.55, -0.02, 5.25], ant: [0.75, -2.0] });
    return PT;
  }

  // ---------- MiG-29 ----------
  function mig29() {
    const PT = { b: new MB(), l: new MB(), r: new MB() }, mb = PT.b, W = s => s > 0 ? PT.r : PT.l;
    const C = { c1: rgb('#9aa5ae'), c2: rgb('#6f7c88'), c3: rgb('#b6c0c7'), belly: rgb('#c4cdd3') };
    const body = camo(C, 0.26, 4.1), rad = rgb('#d0d6da'), glass = [0.10, 0.16, 0.24, 0.12];
    mb.loft([{ z: -9.4, w: 0.06, h: 0.06, y: 0.15, c: rad }, { z: -8.6, w: 0.45, h: 0.45, y: 0.12, c: rad }, { z: -7.2, w: 0.8, h: 0.8, y: 0.15 }, { z: -5.4, w: 1.0, h: 1.05, y: 0.25 }, { z: -3.5, w: 1.2, h: 1.0, y: 0.25 }, { z: 0, w: 1.7, h: 0.8, y: 0.15 }, { z: 4, w: 1.4, h: 0.6, y: 0.15 }, { z: 7.8, w: 0.45, h: 0.3, y: 0.2 }], 16, body, { e: 0.85, cut: Models.NOCAN ? { z0: -7.3, z1: -4.4, y: 0.35 } : null });
    if (!Models.NOCAN) mb.loft([{ z: -6.6, w: 0.1, h: 0.1, y: 0.65, c: glass }, { z: -5.9, w: 0.7, h: 0.7, y: 0.82, c: glass }, { z: -4.6, w: 0.78, h: 0.82, y: 0.88 }, { z: -3.6, w: 0.6, h: 0.5, y: 0.8 }, { z: -1.0, w: 0.2, h: 0.1, y: 0.55 }], 8, body);
    both(s => {
      mb.loft([{ x: s * 1.45, z: -2.8, w: 1.05, h: 1.0, y: -0.6 }, { x: s * 1.5, z: 0, w: 1.15, h: 1.0, y: -0.55 }, { x: s * 1.5, z: 5, w: 1.1, h: 0.95, y: -0.4 }, { x: s * 1.5, z: 7.6, w: 0.95, h: 0.9, y: -0.32, c: NOZ }, { x: s * 1.5, z: 8.5, w: 0.85, h: 0.85, y: -0.32 }], 8, body, { e: 0.7, cap0: DARK });
      nozzle(mb, s * 1.5, -0.32, 8.45, 0.4);
      mb.plate([[s * 0.5, 0.1, -5.6], [s * 1.9, 0, -0.6], [s * 1.9, 0, 1.5], [s * 0.8, 0.1, 1.5]], [0, 1, 0], 0.12, body);
      W(s).plate([[s * 1.9, -0.05, -0.6], [s * 5.9, -0.05, 3.0], [s * 5.9, -0.05, 4.3], [s * 1.9, -0.05, 4.6]], [0, 1, 0], 0.16, body);
      W(s).plate([[s * 1.95, 0.05, 3.75], [s * 5.85, 0.05, 3.55], [s * 5.85, 0.05, 3.61], [s * 1.95, 0.05, 3.81]], [0, 1, 0], 0.02, DARK);
      W(s).plate([[s * 3.9, 0.06, 3.65], [s * 3.9, 0.06, 4.45], [s * 3.96, 0.06, 4.45], [s * 3.96, 0.06, 3.65]], [0, 1, 0], 0.02, DARK);
      mb.plate([[s * 2.0, -0.3, 5.2], [s * 4.0, -0.3, 7.6], [s * 4.0, -0.3, 8.3], [s * 2.0, -0.3, 8.4]], [0, 1, 0], 0.1, body);
      const th = -s * 8 * Math.PI / 180, piv = [s * 1.6, 0.15];
      const tp = [[s * 1.6, 0.15, 3.6], [s * 1.6, 3.4, 6.8], [s * 1.6, 3.4, 7.6], [s * 1.6, 0.15, 7.7]].map(p => rotZ(p, piv, th));
      const nrm = [Math.cos(th), Math.sin(th), 0];
      mb.plate(tp, nrm, 0.12, body);
      const sc = rotZ([s * 1.6, 2.0, 6.3], piv, th);
      mb.star(V.madd(sc, nrm, 0.08), [0, 0, 1], [-nrm[1], nrm[0], 0], 0.5, RED);
      mb.star(V.madd(sc, nrm, -0.08), [0, 0, 1], [-nrm[1], nrm[0], 0], 0.5, RED);
      W(s).star([s * 4.6, 0.05, 3.0], [1, 0, 0], [0, 0, 1], 0.5, RED);
      missile(W(s), s * 5.95, -0.05, 2.2);
      missile(W(s), s * 4.0, -0.45, 1.6);
    });
    extras(mb, W, { nose: -9.4, ny: 0.15, irst: [0.15, 0.56, -6.95], frames: [-5.85, -4.55], fy: 1.08, tip: [5.95, -0.02, 4.25], ant: [0.8, 0.0] });
    return PT;
  }

  // ---------- Su-57 ----------
  // ---------- MiG-31 interceptor ----------
  function mig31() {
    const PT = { b: new MB(), l: new MB(), r: new MB() }, mb = PT.b, W = s => s > 0 ? PT.r : PT.l;
    const C = { c1: rgb('#9ea4aa'), c2: rgb('#8a9097'), c3: rgb('#b2b8bd'), belly: rgb('#c3c8cc') };
    const body = camo(C, 0.15, 3.1), rad = rgb('#d9dcdf'), glass = [0.10, 0.16, 0.24, 0.12];
    mb.loft([{ z: -13.0, w: 0.06, h: 0.06, y: 0, c: rad }, { z: -12.0, w: 0.55, h: 0.55, y: 0, c: rad }, { z: -10.6, w: 0.95, h: 0.95, y: 0.02 }, { z: -8.4, w: 1.15, h: 1.15, y: 0.1 }, { z: -5.5, w: 1.25, h: 1.2, y: 0.12 }, { z: -2.5, w: 2.2, h: 1.1, y: 0.1 }, { z: 6.0, w: 2.3, h: 1.05, y: 0.1 }, { z: 10.5, w: 2.1, h: 0.95, y: 0.05 }, { z: 11.4, w: 2.0, h: 0.9, y: 0.05 }], 12, body, { e: 0.9, cut: Models.NOCAN ? { z0: -7.2, z1: -4.5, y: 0.35 } : null });
    if (!Models.NOCAN) mb.loft([{ z: -8.4, w: 0.15, h: 0.1, y: 0.6, c: glass }, { z: -7.6, w: 0.75, h: 0.72, y: 0.78, c: glass }, { z: -6.2, w: 0.8, h: 0.8, y: 0.85, c: glass }, { z: -5.2, w: 0.75, h: 0.7, y: 0.82 }, { z: -4.0, w: 0.75, h: 0.75, y: 0.84, c: glass }, { z: -2.8, w: 0.7, h: 0.6, y: 0.8 }, { z: -0.3, w: 0.25, h: 0.12, y: 0.62 }], 8, body);
    both(s => {
      // big rectangular intakes
      mb.loft([{ x: s * 1.55, z: -6.2, w: 0.9, h: 1.45, y: -0.05, c: DARK }, { x: s * 1.6, z: -5.6, w: 0.95, h: 1.5, y: -0.05 }, { x: s * 1.6, z: 2.0, w: 0.95, h: 1.4, y: -0.05 }, { x: s * 1.3, z: 6.0, w: 0.9, h: 1.2, y: -0.05 }], 4, body, { rot: Math.PI / 4, cap0: DARK });
      mb.loft([{ x: s * 0.85, z: 10.4, w: 0.95, h: 0.95, y: -0.05, c: NOZ }, { x: s * 0.85, z: 12.6, w: 0.92, h: 0.92, y: -0.05, c: NOZ }], 10, NOZ, { cap0: DARK });
      nozzle(mb, s * 0.85, -0.05, 12.55, 0.46);
      W(s).plate([[s * 2.0, 0.15, 0.2], [s * 7.0, 0.05, 4.4], [s * 7.0, 0.05, 6.2], [s * 2.0, 0.15, 7.0]], [0, 1, 0], 0.16, body);
      W(s).box([s * 7.05, 0.05, 5.3], [0.12, 0.1, 0.28], s < 0 ? [1, 0.15, 0.1, 1] : [0.15, 1, 0.25, 1]);
      mb.plate([[s * 2.2, 0.0, 8.0], [s * 5.4, 0.0, 10.8], [s * 5.4, 0.0, 11.9], [s * 2.2, 0.0, 12.0]], [0, 1, 0], 0.12, body);
      mb.plate([[s * 1.75, 0.6, 6.4], [s * 2.05, 4.1, 9.8], [s * 2.05, 4.1, 11.1], [s * 1.75, 0.6, 11.2]], [1, 0, 0], 0.14, body);
      tailStar(mb, s * 1.9, s, 2.4, 9.6, 0.6, [1, 0, 0]);
      mb.plate([[s * 1.4, -0.6, 7.5], [s * 1.6, -1.6, 9.4], [s * 1.6, -1.6, 10.2], [s * 1.4, -0.6, 10.2]], [1, 0, 0], 0.08, body);
      W(s).star([s * 5.3, 0.13, 3.8], [1, 0, 0], [0, 0, 1], 0.55, RED);
      // R-33 under the belly (semi-recessed)
      missile(mb, s * 0.75, -0.7, 1.0, rgb('#e8e8e8')); missile(mb, s * 0.75, -0.7, 6.0, rgb('#e8e8e8'));
      missile(W(s), s * 4.6, -0.25, 3.6);
    });
    extras(mb, W, { nose: -13.0, ny: 0, irst: null, frames: [-7.6, -5.2, -2.9], fy: 1.05, tip: [7.05, 0.05, 5.3], ant: [0.9, -3.0] });
    return PT;
  }

  function su57() {
    const PT = { b: new MB(), l: new MB(), r: new MB() }, mb = PT.b, W = s => s > 0 ? PT.r : PT.l;
    const C = { c1: rgb('#8f99a4'), c2: rgb('#6a7581'), c3: rgb('#b4bdc6'), c4: rgb('#535c67'), belly: rgb('#a9b2ba') };
    const body = splinter(C), glass = [0.55, 0.45, 0.18, 0.25];
    mb.loft([{ z: -10, w: 0.08, h: 0.06, y: 0.1 }, { z: -9, w: 0.7, h: 0.45, y: 0.1 }, { z: -7, w: 1.3, h: 0.8, y: 0.15 }, { z: -4.5, w: 2.2, h: 0.9, y: 0.12 }, { z: -1, w: 3.0, h: 0.75, y: 0.05 }, { z: 5, w: 2.6, h: 0.6, y: 0.05 }, { z: 8.5, w: 1.2, h: 0.4, y: 0.1 }], 6, body, { rot: -Math.PI / 6, cut: Models.NOCAN ? { z0: -7.1, z1: -4.4, y: 0.25 } : null });
    if (!Models.NOCAN) mb.loft([{ z: -8, w: 0.1, h: 0.1, y: 0.45, c: glass }, { z: -7.0, w: 0.7, h: 0.6, y: 0.62, c: glass }, { z: -5.3, w: 0.8, h: 0.7, y: 0.66 }, { z: -3.6, w: 0.6, h: 0.4, y: 0.55 }, { z: -1.5, w: 0.2, h: 0.1, y: 0.45 }], 8, body);
    both(s => {
      mb.loft([{ x: s * 1.4, z: -3.5, w: 1.3, h: 0.9, y: -0.45 }, { x: s * 1.5, z: 0, w: 1.3, h: 0.9, y: -0.42 }, { x: s * 1.55, z: 7, w: 1.1, h: 0.85, y: -0.3 }, { x: s * 1.6, z: 9.4, w: 0.95, h: 0.85, y: -0.28, c: NOZ }, { x: s * 1.6, z: 10.2, w: 0.85, h: 0.8, y: -0.28 }], 8, body, { e: 0.6, cap0: DARK });
      nozzle(mb, s * 1.6, -0.28, 10.15, 0.4);
      W(s).plate([[s * 1.8, 0, -2.6], [s * 7.2, 0, 3.6], [s * 7.2, 0, 4.6], [s * 5.5, 0, 5.6], [s * 1.8, 0, 6.0]], [0, 1, 0], 0.16, body);
      W(s).plate([[s * 1.85, 0.09, 5.2], [s * 5.4, 0.09, 4.95], [s * 5.4, 0.09, 5.01], [s * 1.85, 0.09, 5.26]], [0, 1, 0], 0.02, DARK);
      W(s).plate([[s * 2.0, 0.09, -1.9], [s * 6.9, 0.09, 3.35], [s * 6.85, 0.09, 3.4], [s * 1.95, 0.09, -1.85]], [0, 1, 0], 0.02, DARK);
      mb.plate([[s * 0.9, 0.05, -6.5], [s * 1.9, 0, -3.2], [s * 1.8, 0, -2.0], [s * 0.9, 0.05, -2.0]], [0, 1, 0], 0.1, body);
      mb.plate([[s * 2.2, -0.1, 6.2], [s * 5.0, -0.1, 9.0], [s * 5.0, -0.1, 10.0], [s * 2.2, -0.1, 10.2]], [0, 1, 0], 0.1, body);
      const th = -s * 26 * Math.PI / 180, piv = [s * 1.7, 0.2];
      const tp = [[s * 1.7, 0.2, 5.6], [s * 1.7, 2.8, 8.2], [s * 1.7, 2.8, 9.4], [s * 1.7, 0.2, 9.6]].map(p => rotZ(p, piv, th));
      const nrm = [Math.cos(th), Math.sin(th), 0];
      mb.plate(tp, nrm, 0.1, body);
      const sc = rotZ([s * 1.7, 1.5, 7.9], piv, th);
      mb.star(V.madd(sc, nrm, 0.07), [0, 0, 1], [-nrm[1], nrm[0], 0], 0.45, RED);
      mb.star(V.madd(sc, nrm, -0.07), [0, 0, 1], [-nrm[1], nrm[0], 0], 0.45, RED);
      W(s).star([s * 5.2, 0.1, 3.6], [1, 0, 0], [0, 0, 1], 0.5, RED);
    });
    extras(mb, W, { nose: -10, ny: 0.1, irst: [0, 0.45, -8.35], frames: [-6.95, -5.3], fy: 0.82, tip: [7.25, 0, 4.55], ant: [0.62, -1.5] });
    return PT;
  }

  // ---------- Enemy fighter (generic, single tail) ----------
  function enemyFighter() {
    const PT = { b: new MB(), l: new MB(), r: new MB() }, mb = PT.b, W = s => s > 0 ? PT.r : PT.l;
    const C = { c1: rgb('#5b636d'), c2: rgb('#454c55'), c3: rgb('#6b737c'), belly: rgb('#727a83') };
    const body = camo(C, 0.3, 7.7), glass = [0.35, 0.3, 0.12, 0.3], ORANGE = rgb('#e8771e');
    mb.loft([{ z: -8.5, w: 0.06, h: 0.06, y: 0, c: DARK }, { z: -7.5, w: 0.5, h: 0.5, y: 0, c: DARK }, { z: -5.5, w: 0.9, h: 0.95, y: 0.05 }, { z: -3, w: 1.1, h: 1.1, y: 0.1 }, { z: 1, w: 1.3, h: 1.0, y: 0 }, { z: 6, w: 1.0, h: 0.9, y: 0 }, { z: 8, w: 0.85, h: 0.8, y: 0, c: NOZ }, { z: 8.7, w: 0.8, h: 0.75 }], 10, body, { e: 0.9 });
    nozzle(mb, 0, 0, 8.65, 0.4);
    mb.loft([{ z: -6.0, w: 0.1, h: 0.1, y: 0.5, c: glass }, { z: -5.2, w: 0.65, h: 0.7, y: 0.7, c: glass }, { z: -3.8, w: 0.7, h: 0.75, y: 0.75, c: glass }, { z: -2.5, w: 0.5, h: 0.4, y: 0.6 }, { z: 0, w: 0.2, h: 0.1, y: 0.5 }], 8, body);
    both(s => {
      mb.loft([{ x: s * 0.85, z: -3.2, w: 0.5, h: 0.8, y: -0.1 }, { x: s * 0.8, z: 1.2, w: 0.5, h: 0.8, y: -0.1 }, { x: s * 0.5, z: 3, w: 0.2, h: 0.5, y: -0.1 }], 6, body, { cap0: DARK });
      W(s).plate([[s * 0.9, -0.1, -1.2], [s * 4.8, -0.1, 2.4], [s * 4.8, -0.1, 3.3], [s * 0.9, -0.1, 3.8]], [0, 1, 0], 0.14, body);
      mb.plate([[s * 0.7, -0.1, 5.0], [s * 2.8, -0.1, 7.0], [s * 2.8, -0.1, 7.7], [s * 0.7, -0.1, 7.8]], [0, 1, 0], 0.1, body);
    });
    mb.plate([[0, 0.5, 3.6], [0, 3.4, 6.6], [0, 3.4, 7.6], [0, 0.5, 7.8]], [1, 0, 0], 0.12, body);
    mb.plate([[0, 3.0, 6.25], [0, 3.42, 6.62], [0, 3.42, 7.62], [0, 3.0, 7.65]], [1, 0, 0], 0.16, ORANGE);
    return PT;
  }

  function drone() {
    const PT = { b: new MB(), l: new MB(), r: new MB() }, mb = PT.b, W = s => s > 0 ? PT.r : PT.l, c = rgb('#40464d'), c2 = rgb('#555c64');
    mb.loft([{ z: -3.5, w: 0.05, h: 0.05, c: c2 }, { z: -2.6, w: 0.6, h: 0.5, c: c2 }, { z: 1.5, w: 0.8, h: 0.55 }, { z: 2.6, w: 0.5, h: 0.4, c: NOZ }, { z: 2.9, w: 0.45, h: 0.35 }], 8, c);
    nozzle(mb, 0, 0, 2.85, 0.22);
    both(s => {
      W(s).plate([[0, 0, -2.0], [s * 4.6, 0, 2.2], [s * 4.3, 0, 2.8], [0, 0, 2.3]], [0, 1, 0], 0.1, c);
      mb.plate([[s * 0.4, 0.2, 1.0], [s * 1.2, 1.2, 2.4], [s * 1.2, 1.2, 2.9], [s * 0.4, 0.2, 2.8]], [1, -0.6, 0], 0.06, c2);
    });
    return PT;
  }

  function bomber() {
    const PT = { b: new MB(), l: new MB(), r: new MB() }, mb = PT.b, W = s => s > 0 ? PT.r : PT.l, C = { c1: rgb('#9ea5ad'), c2: rgb('#8b939c'), c3: rgb('#b0b6bd'), belly: rgb('#b8bec4') };
    const body = camo(C, 0.06, 2.2), glass = [0.1, 0.15, 0.22, 0.2];
    mb.loft([{ z: -24, w: 0.2, h: 0.2, y: 0, c: DARK }, { z: -22, w: 2.0, h: 2.0, y: 0 }, { z: -18, w: 3.4, h: 3.6, y: 0.2 }, { z: 10, w: 3.4, h: 3.4, y: 0.2 }, { z: 20, w: 1.8, h: 2.2, y: 0.8 }, { z: 24, w: 0.6, h: 0.8, y: 1.2 }], 12, body);
    mb.loft([{ z: -20.5, w: 0.2, h: 0.2, y: 1.2, c: glass }, { z: -19, w: 1.8, h: 1.0, y: 1.6, c: glass }, { z: -17, w: 1.9, h: 1.0, y: 1.7 }, { z: -14, w: 0.3, h: 0.2, y: 1.5 }], 8, body);
    both(s => {
      W(s).plate([[s * 1.6, 0, -6], [s * 24, -1.2, 9], [s * 24, -1.2, 12.5], [s * 1.6, 0, 7]], [0, 1, 0], 0.5, body);
      for (const ex of [7, 13]) {
        const ez = -4 + ex * 0.62;
        W(s).loft([{ x: s * ex, y: -1.6, z: ez - 3, w: 1.6, h: 1.6 }, { x: s * ex, y: -1.6, z: ez + 3, w: 1.4, h: 1.4, c: NOZ }, { x: s * ex, y: -1.6, z: ez + 3.6, w: 1.2, h: 1.2 }], 8, body, { cap0: DARK });
        nozzle(W(s), s * ex, -1.6, ez + 3.55, 0.6);
      }
      mb.plate([[0.1 * s, 8.6, 18.5], [s * 7.5, 8.6, 21.5], [s * 7.5, 8.6, 23.5], [0.1 * s, 8.6, 23.8]], [0, 1, 0], 0.3, body);
    });
    mb.plate([[0, 1.5, 12], [0, 8.8, 19], [0, 8.8, 23.8], [0, 1.5, 24]], [1, 0, 0], 0.4, body);
    return PT;
  }

  function rocket(col) {
    const mb = new MB();
    mb.loft([{ z: -1.5, w: 0.03, h: 0.03, c: rgb('#8a8f94') }, { z: -1.2, w: 0.2, h: 0.2 }, { z: 1.4, w: 0.2, h: 0.2, c: DARK }, { z: 1.5, w: 0.16, h: 0.16 }], 6, col);
    for (const r of [0, Math.PI / 2]) {
      const u = [Math.cos(r), Math.sin(r), 0];
      mb.plate([V.madd([0, 0, 1.0], u, -0.4), V.madd([0, 0, 1.0], u, 0.4), V.madd([0, 0, 1.45], u, 0.4), V.madd([0, 0, 1.45], u, -0.4)], [-u[1], u[0], 0], 0.03, col);
      mb.plate([V.madd([0, 0, -0.9], u, -0.28), V.madd([0, 0, -0.9], u, 0.28), V.madd([0, 0, -0.7], u, 0.28), V.madd([0, 0, -0.7], u, -0.28)], [-u[1], u[0], 0], 0.03, col);
    }
    return mb.build();
  }

  function chute() {
    const can = new MB(), pil = new MB(), O = rgb('#ff6a1a'), Wt = rgb('#f2f2ee'), N = 14, K = 5;
    const pt = (k, i) => { const ph = k / K * 1.15, a = i / N * Math.PI * 2; return [Math.cos(a) * 4.6 * Math.sin(ph), 7.2 + 2.8 * Math.cos(ph), Math.sin(a) * 4.6 * Math.sin(ph)]; };
    for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) {
      const c = i % 2 ? O : Wt, j = (i + 1) % N;
      if (k === 0) can.tri(pt(0, 0), pt(1, i), pt(1, j), c); else can.quad(pt(k, i), pt(k, j), pt(k + 1, j), pt(k + 1, i), c);
    }
    pil.box([0, 0.75, 0], [0.55, 1.2, 0.35], rgb('#3f4d34'));
    pil.box([0, 1.5, 0], [0.3, 0.3, 0.3], rgb('#d9d9d9'));
    return { can: can.build(), pil: pil.build() };
  }
  function cockpit() {
    const mb = new MB(), F = rgb('#262a2e'), D = rgb('#1a1d20'), G2 = rgb('#3a4046'), OL = rgb('#3d4433'), Y = rgb('#e0b020');
    const arch = (z, w, h, y0, t) => { const n = 7; let prev = null; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, p = [Math.cos(a) * w, y0 + Math.sin(a) * h, z]; if (prev) mb.loft([{ x: (prev[0] + p[0]) / 2, y: (prev[1] + p[1]) / 2, z: z - t / 2, w: Math.abs(p[0] - prev[0]) + t, h: Math.abs(p[1] - prev[1]) + t }, { x: (prev[0] + p[0]) / 2, y: (prev[1] + p[1]) / 2, z: z + t / 2, w: Math.abs(p[0] - prev[0]) + t, h: Math.abs(p[1] - prev[1]) + t }], 4, F, { rot: Math.PI / 4, cap0: F, cap1: F }); prev = p; } };
    arch(-7.55, 0.46, 0.62, 0.7, 0.06);
    arch(-4.75, 0.5, 0.72, 0.7, 0.07);
    for (const sx of [-1, 1]) {
      mb.box([sx * 0.47, 0.69, -6.15], [0.06, 0.06, 2.9], F);
      mb.box([sx * 0.36, 0.6, -6.3], [0.2, 0.12, 1.5], G2);
      for (let k = 0; k < 9; k++) for (let j = 0; j < 2; j++) mb.box([sx * (0.31 + j * 0.09), 0.665, -6.95 + k * 0.15], [0.03, 0.015, 0.04], (k + j) % 4 === 0 ? [0.75, 0.25, 0.15, 0.6] : (k + j) % 3 === 0 ? [0.3, 0.7, 0.35, 0.6] : [0.55, 0.57, 0.6]);
    }
    mb.box([0, 0.73, -7.28], [0.82, 0.3, 0.22], D);
    mb.box([0, 0.9, -7.2], [0.8, 0.05, 0.36], F);
    mb.box([0, 0.75, -7.16], [0.26, 0.17, 0.02], [0.04, 0.22, 0.1, 1]);
    for (const sx of [-1, 1]) { mb.box([sx * 0.25, 0.76, -7.16], [0.13, 0.13, 0.02], [0.08, 0.1, 0.12, 1]); mb.box([sx * 0.25, 0.76, -7.155], [0.02, 0.05, 0.01], [0.95, 0.95, 0.95, 1]); }
    mb.box([0, 0.98, -7.24], [0.22, 0.015, 0.015], F); mb.box([-0.11, 0.95, -7.24], [0.015, 0.08, 0.015], F); mb.box([0.11, 0.95, -7.24], [0.015, 0.08, 0.015], F);
    mb.plate([[-0.1, 0.92, -7.24], [0.1, 0.92, -7.24], [0.1, 1.06, -7.26], [-0.1, 1.06, -7.26]], [0, 0, 1], 0.005, [0.3, 0.6, 0.45, 0.3]);
    mb.box([0, 1.2, -5.72], [0.44, 0.6, 0.16], OL); mb.box([0, 1.52, -5.74], [0.3, 0.08, 0.12], D);
    mb.box([-0.12, 1.58, -5.7], [0.04, 0.12, 0.04], Y); mb.box([0.12, 1.58, -5.7], [0.04, 0.12, 0.04], Y);
    mb.box([0, 0.62, -6.75], [0.035, 0.3, 0.035], D); mb.box([0, 0.78, -6.75], [0.06, 0.07, 0.05], rgb('#111'));
    mb.box([-0.34, 0.72, -6.4], [0.05, 0.12, 0.05], D);
    return mb.build();
  }
  // ---------- detailed 3D cockpit (plane-local coords, eye ~[0,1.12,-6.4]) ----------
  const CK_T = V.norm([0, 0.30, -0.13]), CK_N = V.cross([1, 0, 0], CK_T);
  const ckP0 = (u, v, o = 0) => V.add([u * 0.44, 0.50 + 0.30 * v, -7.05 - 0.13 * v], V.mul(CK_N, o));
  const onPanel = (u, v, o, lx, ly) => V.add(ckP0(u, v, o), V.add([lx, 0, 0], V.mul(CK_T, ly)));
  function cockpitHD() {
    const mb = new MB();
    const TQ = rgb('#3f8784'), TQd = rgb('#2c605e'), BLK = rgb('#0c0e10'), FR = rgb('#25292d'), MET = rgb('#8c939b'), WALL = rgb('#33383d'), SEAT = rgb('#3b4233'), Y = rgb('#d8b020');
    const beam = (a, b, t, col) => {
      const d = V.norm(V.sub(b, a)); let p1 = V.cross(d, [0, 1, 0]); if (V.len(p1) < 0.1) p1 = V.cross(d, [1, 0, 0]); p1 = V.mul(V.norm(p1), t / 2); const p2 = V.mul(V.norm(V.cross(d, p1)), t / 2);
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(k => V.add(V.mul(p1, k[0]), V.mul(p2, k[1])));
      const A = c.map(o => V.add(a, o)), B = c.map(o => V.add(b, o));
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; mb.quad(A[i], A[j], B[j], B[i], col); }
      mb.poly(A, col); mb.poly(B.slice().reverse(), col);
    };
    // instrument panel + lower panel + glare shield
    mb.plate([ckP0(-1, 0, -0.016), ckP0(1, 0, -0.016), ckP0(1, 1, -0.016), ckP0(-1, 1, -0.016)], CK_N, 0.03, TQ);
    mb.plate([[-0.44, 0.5, -7.05], [0.44, 0.5, -7.05], [0.26, 0.28, -6.92], [-0.26, 0.28, -6.92]], [0, 0.5, 1], 0.03, TQd);
    mb.loft([{ z: -7.34, w: 0.96, h: 0.05, y: 0.83 }, { z: -7.15, w: 0.96, h: 0.05, y: 0.83 }], 8, FR, { e: 0.6, cap0: FR, cap1: FR });
    mb.plate([[-0.48, 0.28, -6.92], [0.48, 0.28, -6.92], [0.48, 0.28, -5.5], [-0.48, 0.28, -5.5]], [0, 1, 0], 0.02, rgb('#1e2226'));
    mb.plate([[-0.48, 0.0, -7.0], [0.48, 0.0, -7.0], [0.48, 0.5, -7.06], [-0.48, 0.5, -7.06]], [0, 0, 1], 0.02, rgb('#1e2226'));
    for (const sx of [-1, 1]) mb.plate([[sx * 0.44, 0.5, -7.06], [sx * 0.49, 0.5, -7.06], [sx * 0.49, 0.83, -7.2], [sx * 0.44, 0.8, -7.18]], [0, 0.4, 0.9], 0.02, FR);
    // HUD projector + combiner glass
    mb.box([0, 0.87, -7.27], [0.2, 0.06, 0.14], BLK);
    beam([-0.105, 0.9, -7.22], [-0.105, 1.07, -7.25], 0.012, BLK); beam([0.105, 0.9, -7.22], [0.105, 1.07, -7.25], 0.012, BLK); beam([-0.105, 1.07, -7.25], [0.105, 1.07, -7.25], 0.012, BLK);
    // instruments
    const dial = (u, v, r) => {
      const N = 20, face = [], ring = [], ring2 = [];
      for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; face.push(onPanel(u, v, 0.004, Math.cos(a) * r, Math.sin(a) * r)); ring.push(onPanel(u, v, 0.012, Math.cos(a) * r * 1.18, Math.sin(a) * r * 1.18)); ring2.push(onPanel(u, v, 0.012, Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02)); }
      mb.poly(face, BLK);
      for (let i = 0; i < N; i++) { const j = (i + 1) % N; mb.quad(ring[i], ring[j], ring2[j], ring2[i], MET); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), w = 0.004;
        mb.quad(onPanel(u, v, 0.006, c * r * 0.78 - s * w, s * r * 0.78 + c * w), onPanel(u, v, 0.006, c * r * 0.95 - s * w, s * r * 0.95 + c * w), onPanel(u, v, 0.006, c * r * 0.95 + s * w, s * r * 0.95 - c * w), onPanel(u, v, 0.006, c * r * 0.78 + s * w, s * r * 0.78 - c * w), [0.95, 0.95, 0.92, 0.6]); }
    };
    for (const d of Models.ck.dials) dial(d.u, d.v, d.r);
    // MFD bezel + screen
    const m = Models.ck.mfd;
    mb.plate([onPanel(0, (m[1] + m[3]) / 2, 0.006, -0.145, -0.125), onPanel(0, (m[1] + m[3]) / 2, 0.006, 0.145, -0.125), onPanel(0, (m[1] + m[3]) / 2, 0.006, 0.145, 0.125), onPanel(0, (m[1] + m[3]) / 2, 0.006, -0.145, 0.125)], CK_N, 0.012, BLK);
    mb.plate([ckP0(m[0], m[1], 0.014), ckP0(m[2], m[1], 0.014), ckP0(m[2], m[3], 0.014), ckP0(m[0], m[3], 0.014)], CK_N, 0.002, [0.02, 0.1, 0.06, 1]);
    for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) mb.box(onPanel(sx * 0.335, 0.22 + i * 0.15, 0.012, 0, 0), [0.016, 0.016, 0.01], MET);
    // light housings
    for (const L of Models.ck.lights) mb.plate([onPanel(L.u, L.v, 0.006, -0.02, -0.012), onPanel(L.u, L.v, 0.006, 0.02, -0.012), onPanel(L.u, L.v, 0.006, 0.02, 0.012), onPanel(L.u, L.v, 0.006, -0.02, 0.012)], CK_N, 0.008, BLK);
    // canopy frame: windshield posts, front arch, rear bow, rails, mirror
    const arch = (z, w, h, y0, t) => { const n = 9; let prev = null; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, p = [Math.cos(a) * w, y0 + Math.sin(a) * h, z]; if (prev) beam(prev, p, t, FR); prev = p; } };
    beam([-0.46, 0.84, -7.22], [-0.33, 1.38, -7.58], 0.045, FR); beam([0.46, 0.84, -7.22], [0.33, 1.38, -7.58], 0.045, FR);
    arch(-7.6, 0.36, 0.2, 1.22, 0.05);
    arch(-5.05, 0.52, 0.68, 0.82, 0.07);
    for (const sx of [-1, 1]) { beam([sx * 0.48, 0.83, -7.25], [sx * 0.5, 0.83, -4.9], 0.06, FR); }
    mb.box([0, 1.39, -7.55], [0.3, 0.06, 0.03], MET); mb.box([0, 1.39, -7.535], [0.27, 0.045, 0.005], [0.55, 0.62, 0.7, 0.4]);
    for (const sx of [-1, 1]) { mb.box([sx * 0.25, 1.33, -7.58], [0.1, 0.05, 0.02], MET); }
    // side walls and consoles
    for (const sx of [-1, 1]) {
      mb.plate([[sx * 0.49, 0.32, -7.15], [sx * 0.49, 0.83, -7.15], [sx * 0.5, 0.83, -4.95], [sx * 0.5, 0.32, -4.95]], [1, 0, 0], 0.02, WALL);
      mb.plate([[sx * 0.48, 0.6, -7.0], [sx * 0.28, 0.56, -7.0], [sx * 0.28, 0.56, -5.6], [sx * 0.48, 0.6, -5.6]], [0, 1, 0], 0.04, TQ);
      mb.box([sx * 0.38, 0.48, -6.3], [0.2, 0.14, 1.4], TQd);
      for (let k = 0; k < 9; k++) for (let j = 0; j < 2; j++) mb.box([sx * (0.32 + j * 0.09), 0.6 + (sx * (0.32 + j * 0.09) * -sx) * 0 + 0.012, -6.9 + k * 0.14], [0.026, 0.02, 0.032], (k + j) % 4 === 0 ? [0.8, 0.25, 0.15, 0.6] : (k + j) % 3 === 0 ? [0.3, 0.75, 0.4, 0.6] : MET);
    }
    mb.box([0.38, 0.625, -6.1], [0.14, 0.01, 0.12], [0.05, 0.15, 0.1, 1]);
    // throttle quadrant
    mb.box([-0.36, 0.63, -6.6], [0.08, 0.05, 0.36], BLK);
    // seat
    mb.box([0, 1.22, -5.7], [0.46, 0.66, 0.16], SEAT); mb.box([0, 1.56, -5.73], [0.34, 0.1, 0.13], FR);
    mb.box([0, 1.35, -5.6], [0.3, 0.22, 0.05], rgb('#2c3127'));
    for (const sx of [-1, 1]) { mb.box([sx * 0.25, 1.0, -5.75], [0.05, 0.9, 0.2], FR); mb.box([sx * 0.12, 1.63, -5.7], [0.035, 0.12, 0.035], Y); }
    for (const sx of [-1, 1]) { mb.box([sx * 0.15, 0.35, -6.95], [0.09, 0.16, 0.03], rgb('#1a1c1f')); mb.box([sx * 0.15, 0.3, -6.85], [0.03, 0.03, 0.2], MET); }
    mb.box([0.38, 0.63, -5.85], [0.16, 0.02, 0.18], rgb('#10161a'));
    for (let i = 0; i < 8; i++) mb.box([0.33 + (i % 4) * 0.033, 0.642, -5.9 + (i >> 2) * 0.05], [0.026, 0.006, 0.034], rgb('#1b1f22'));
    for (const z of [-6.55, -6.35]) { mb.loft([{ x: 0.43, y: 0.66, z: z - 0.002, w: 0.07, h: 0.07 }, { x: 0.43, y: 0.66, z: z + 0.002, w: 0.07, h: 0.07 }], 12, MET, { cap0: BLK, cap1: BLK }); }
    mb.loft([{ x: -0.43, y: 0.55, z: -6.0, w: 0.05, h: 0.05 }, { x: -0.43, y: 0.4, z: -5.6, w: 0.05, h: 0.05 }, { x: -0.3, y: 0.35, z: -5.4, w: 0.05, h: 0.05 }], 8, rgb('#4a5544'));
    mb.box([0, 0.36, -6.62], [0.3, 0.06, 0.05], Y); mb.box([0, 0.36, -6.62], [0.06, 0.065, 0.055], BLK);
    // stick base boot
    mb.loft([{ z: -6.78, w: 0.16, h: 0.08, y: 0.33 }, { z: -6.66, w: 0.16, h: 0.08, y: 0.33 }], 8, BLK, { cap0: BLK, cap1: BLK });
    return mb.build();
  }
  function needleMesh() { const mb = new MB(); mb.poly([[-0.06, -0.15, 0], [0.06, -0.15, 0], [0.025, 0.85, 0], [-0.025, 0.85, 0]], [0.97, 0.97, 0.95, 0.9]); return mb.build(); }
  function adiMesh() {
    const mb = new MB(), N = 20, up = [], dn = [];
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI; up.push([Math.cos(a), Math.sin(a), 0]); dn.push([Math.cos(a + Math.PI), Math.sin(a + Math.PI), 0]); }
    mb.poly(up, [0.25, 0.55, 0.85, 0.35]); mb.poly(dn, [0.45, 0.28, 0.14, 0.35]);
    return mb.build();
  }
  function barMesh() { const mb = new MB(); mb.poly([[-0.8, -0.03, 0], [0.8, -0.03, 0], [0.8, 0.03, 0], [-0.8, 0.03, 0]], [1, 1, 1, 0.9]); mb.poly([[-0.5, -0.02, 0.002], [-0.15, -0.02, 0.002], [-0.15, 0.02, 0.002], [-0.5, 0.02, 0.002]], [1, 0.8, 0.1, 1]); mb.poly([[0.15, -0.02, 0.002], [0.5, -0.02, 0.002], [0.5, 0.02, 0.002], [0.15, 0.02, 0.002]], [1, 0.8, 0.1, 1]); return mb.build(); }
  function lightMesh() { const mb = new MB(); mb.poly([[-0.017, -0.01, 0], [0.017, -0.01, 0], [0.017, 0.01, 0], [-0.017, 0.01, 0]], [1, 1, 1, 1]); return mb.build(); }
  function stickMesh() {
    const mb = new MB(), BLK = rgb('#111316');
    mb.box([0, 0.14, 0], [0.025, 0.28, 0.025], BLK);
    mb.box([0, 0.31, 0.01], [0.05, 0.1, 0.06], rgb('#1d2024')); mb.box([0, 0.36, -0.015], [0.015, 0.02, 0.015], [0.8, 0.15, 0.1, 0.5]);
    mb.box([0.02, 0.33, -0.03], [0.012, 0.03, 0.015], [0.9, 0.9, 0.9, 0.3]);
    return mb.build();
  }
  function throttleMesh() { const mb = new MB(); mb.box([0, 0.05, 0], [0.025, 0.1, 0.025], rgb('#16181b')); mb.box([0, 0.11, 0], [0.06, 0.05, 0.07], rgb('#262a2f')); mb.box([0.02, 0.135, -0.02], [0.012, 0.012, 0.02], [0.9, 0.2, 0.1, 0.4]); return mb.build(); }
  function gear() {
    const mb = new MB(), St = rgb('#b9c0c6'), Wh = rgb('#1c1e20');
    const leg = (x, z, h) => { mb.box([x, -0.5 - h / 2, z], [0.12, h, 0.12], St); mb.box([x, -0.5 - h, z], [0.28, 0.66, 0.66], Wh); mb.box([x, -0.5 - h, z], [0.3, 0.3, 0.3], St); };
    leg(0, -6.2, 1.3);
    leg(-1.6, 1.0, 1.4); leg(1.6, 1.0, 1.4);
    return mb.build();
  }
  Models.init = function () {
    Models.ck = {
      q: Q.fromBasis([1, 0, 0], CK_T, CK_N), P0: ckP0, onPanel,
      dials: [{ u: -0.8, v: 0.66, r: 0.052, t: 'asi' }, { u: -0.5, v: 0.66, r: 0.06, t: 'adi' }, { u: 0.5, v: 0.66, r: 0.052, t: 'alt' }, { u: 0.8, v: 0.66, r: 0.045, t: 'vsi' },
        { u: -0.8, v: 0.27, r: 0.04, t: 'g' }, { u: -0.53, v: 0.27, r: 0.04, t: 'clock' }, { u: 0.53, v: 0.27, r: 0.04, t: 'rpm1' }, { u: 0.8, v: 0.27, r: 0.04, t: 'rpm2' }],
      lights: [{ u: -0.85, v: 0.06, t: 'fire' }, { u: -0.72, v: 0.06, t: 'msl' }, { u: -0.59, v: 0.06, t: 'alt' }, { u: -0.46, v: 0.06, t: 'lock' }, { u: 0.5, v: 0.06, t: 'gear' }, { u: 0.63, v: 0.06, t: 'gear' }, { u: 0.76, v: 0.06, t: 'gear' }, { u: 0.89, v: 0.06, t: 'brake' }],
      mfd: [-0.29, 0.14, 0.29, 0.9],
    };
    Models.cockpit = GL.upload(cockpitHD()); Models.gear = GL.upload(gear());
    { const fm = new MB(), N = 10;
      for (let i = 0; i < N; i++) { const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2, r = 0.42;
        fm.tri([Math.cos(a0) * r, Math.sin(a0) * r, 0], [Math.cos(a1) * r, Math.sin(a1) * r, 0], [0, 0, 3.2], [1, 0.55, 0.2, 1]);
        fm.tri([Math.cos(a0) * r * 0.6, Math.sin(a0) * r * 0.6, 0.02], [Math.cos(a1) * r * 0.6, Math.sin(a1) * r * 0.6, 0.02], [0, 0, 1.6], [1, 0.95, 0.75, 1]); }
      Models.flame = GL.upload(fm.build()); }
    { const ic = World.icosphere(), sm = new MB(); for (let i = 0; i < ic.length; i += 30) sm.tri([ic[i], ic[i + 1], ic[i + 2]], [ic[i + 10], ic[i + 11], ic[i + 12]], [ic[i + 20], ic[i + 21], ic[i + 22]], [1, 1, 1, 0.75]); Models.usphere = GL.upload(sm.build()); }
    Models.needle = GL.upload(needleMesh()); Models.adi = GL.upload(adiMesh()); Models.bar = GL.upload(barMesh()); Models.light = GL.upload(lightMesh()); Models.stick = GL.upload(stickMesh()); Models.throttle = GL.upload(throttleMesh());
    const ch = chute(); Models.chuteCanopy = GL.upload(ch.can); Models.chutePilot = GL.upload(ch.pil);
    const up = (P) => {
      const o = { b: GL.upload(P.b.build()), l: GL.upload(P.l.build()), r: GL.upload(P.r.build()) };
      const cen = mb => { let x = 0, y = 0, z = 0, n = 0; const v = mb.v; for (let i = 0; i < v.length; i += 10) { x += v[i]; y += v[i + 1]; z += v[i + 2]; n++; } return n ? [x / n, y / n, z / n] : [0, 0, 0]; };
      o.lc = cen(P.l); o.rc = cen(P.r); return o;
    };
    const SU30 = { canard: true, twoSeat: true, ifr: true, split: true, C: { c1: rgb('#7f9cb8'), c2: rgb('#5d7c9b'), c3: rgb('#a9bfd2'), c4: rgb('#4a6683'), belly: rgb('#c7d3de') } };
    const SU35 = { ifr: true, rad: rgb('#5a6068'), C: { c1: rgb('#8d9aa8'), c2: rgb('#6b7a8a'), c3: rgb('#a7b2bd'), belly: rgb('#b9c3cc') } };
    Models.su27 = up(su27()); Models.mig29 = up(mig29()); Models.su57 = up(su57());
    Models.su30 = up(su27(SU30)); Models.su35 = up(su27(SU35)); Models.mig31 = up(mig31());
    Models.NOCAN = true;
    Models.su27.fp = GL.upload(su27().b.build()); Models.mig29.fp = GL.upload(mig29().b.build()); Models.su57.fp = GL.upload(su57().b.build());
    Models.su30.fp = GL.upload(su27(SU30).b.build()); Models.su35.fp = GL.upload(su27(SU35).b.build()); Models.mig31.fp = GL.upload(mig31().b.build());
    Models.NOCAN = false;
Models.fighter = up(enemyFighter()); Models.drone = up(drone()); Models.bomber = up(bomber());
    Models.su27.noz = [[1.25, -0.28, 11.5, 1], [-1.25, -0.28, 11.5, 1]]; Models.mig29.noz = [[1.5, -0.32, 8.5, 1], [-1.5, -0.32, 8.5, 1]];
    Models.su57.noz = [[1.6, -0.28, 10.2, 1], [-1.6, -0.28, 10.2, 1]];
    Models.su30.noz = Models.su35.noz = Models.su27.noz; Models.mig31.noz = [[0.85, -0.05, 12.6, 1.15], [-0.85, -0.05, 12.6, 1.15]]; Models.fighter.noz = [[0, 0, 8.7, 1]]; Models.drone.noz = [[0, 0, 2.9, 0.5]];

    Models.missileP = GL.upload(rocket(WHITE));
    Models.missileE = GL.upload(rocket(rgb('#9aa0a6')));
  };
})();
