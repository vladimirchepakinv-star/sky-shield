'use strict';
// ================= Math =================
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  madd: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

const Q = {
  id: () => [0, 0, 0, 1],
  axis: (ax, an) => { const s = Math.sin(an / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(an / 2)]; },
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  conj: q => [-q[0], -q[1], -q[2], q[3]],
  norm: q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  rot: (q, v) => {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
  },
  slerp: (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = [-b[0], -b[1], -b[2], -b[3]]; d = -d; }
    if (d > 0.9995) return Q.norm([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]);
    const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
    return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb, a[3] * wa + b[3] * wb];
  },
  fromBasis: (x, y, z) => {
    const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2];
    const tr = m00 + m11 + m22; let qx, qy, qz, qw;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; qw = 0.25 * s; qx = (m21 - m12) / s; qy = (m02 - m20) / s; qz = (m10 - m01) / s; }
    else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; qw = (m21 - m12) / s; qx = 0.25 * s; qy = (m01 + m10) / s; qz = (m02 + m20) / s; }
    else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; qw = (m02 - m20) / s; qx = (m01 + m10) / s; qy = 0.25 * s; qz = (m12 + m21) / s; }
    else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; qw = (m10 - m01) / s; qx = (m02 + m20) / s; qy = (m12 + m21) / s; qz = 0.25 * s; }
    return Q.norm([qx, qy, qz, qw]);
  },
  look: (fwd, upHint) => {
    const z = V.norm(V.mul(fwd, -1));
    let x = V.cross(upHint, z); if (V.len(x) < 1e-4) x = V.cross([0, 0, 1], z);
    x = V.norm(x); const y = V.cross(z, x);
    return Q.fromBasis(x, y, z);
  },
};

const M = {
  persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), nf = 1 / (n - f); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]); },
  model(q, p, s = 1) {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    return new Float32Array([
      (1 - 2 * (y * y + z * z)) * s, 2 * (x * y + z * w) * s, 2 * (x * z - y * w) * s, 0,
      2 * (x * y - z * w) * s, (1 - 2 * (x * x + z * z)) * s, 2 * (y * z + x * w) * s, 0,
      2 * (x * z + y * w) * s, 2 * (y * z - x * w) * s, (1 - 2 * (x * x + y * y)) * s, 0,
      p[0], p[1], p[2], 1]);
  },
  view(q, p) {
    const m = M.model(q, [0, 0, 0]), r = new Float32Array(16);
    r[0] = m[0]; r[1] = m[4]; r[2] = m[8]; r[4] = m[1]; r[5] = m[5]; r[6] = m[9]; r[8] = m[2]; r[9] = m[6]; r[10] = m[10];
    r[12] = -(r[0] * p[0] + r[4] * p[1] + r[8] * p[2]); r[13] = -(r[1] * p[0] + r[5] * p[1] + r[9] * p[2]); r[14] = -(r[2] * p[0] + r[6] * p[1] + r[10] * p[2]); r[15] = 1;
    return r;
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
};

// ================= Noise =================
const Noise = {
  hash(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; h = h ^ (h >>> 16); return (h >>> 0) / 4294967296; },
  v(x, z) {
    const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
    const u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz);
    const a = this.hash(i, j), b = this.hash(i + 1, j), c = this.hash(i, j + 1), d = this.hash(i + 1, j + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), w);
  },
  fbm(x, z, o = 5) { let s = 0, a = 0.5, f = 1, t = 0; for (let k = 0; k < o; k++) { s += this.v(x * f, z * f) * a; t += a; a *= 0.5; f *= 2.03; } return s / t; },
  ridge(x, z, o = 4) { let s = 0, a = 0.5, f = 1, t = 0; for (let k = 0; k < o; k++) { const n = 1 - Math.abs(this.v(x * f + 17, z * f - 9) * 2 - 1); s += n * n * a; t += a; a *= 0.5; f *= 2.1; } return s / t; },
};

// ================= Mesh builder =================
// vertex: pos3, normal3, color4 (rgb + emissive)
class MB {
  constructor() { this.v = []; }
  tri(a, b, c, col) {
    const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
    let cc = col;
    if (typeof col === 'function') cc = col([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], n);
    const e = cc.length > 3 ? cc[3] : 0;
    const v = this.v;
    v.push(a[0], a[1], a[2], n[0], n[1], n[2], cc[0], cc[1], cc[2], e,
      b[0], b[1], b[2], n[0], n[1], n[2], cc[0], cc[1], cc[2], e,
      c[0], c[1], c[2], n[0], n[1], n[2], cc[0], cc[1], cc[2], e);
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  poly(p, col) { for (let i = 1; i < p.length - 1; i++) this.tri(p[0], p[i], p[i + 1], col); }
  plate(pts, n, t, col) {
    const h = t / 2, top = pts.map(p => V.madd(p, n, h)), bot = pts.map(p => V.madd(p, n, -h));
    this.poly(top, col); this.poly(bot.slice().reverse(), col);
    for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; this.quad(top[i], top[j], bot[j], bot[i], col); }
  }
  loft(secs, sides, col, opt = {}) {
    const e = opt.e || 1;
    const rings = secs.map(s => {
      const r = [];
      for (let i = 0; i < sides; i++) {
        const a = (i + 0.5) / sides * Math.PI * 2 + (opt.rot || 0), ca = Math.cos(a), sa = Math.sin(a);
        const cx = Math.sign(ca) * Math.pow(Math.abs(ca), e), sy = Math.sign(sa) * Math.pow(Math.abs(sa), e);
        r.push([(s.x || 0) + cx * s.w / 2, (s.y || 0) + sy * s.h / 2, s.z]);
      }
      return r;
    });
    for (let k = 0; k < secs.length - 1; k++) {
      const c = secs[k].c || col, cut = opt.cut;
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides, q = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]];
        if (cut && q.every(p => p[2] >= cut.z0 && p[2] <= cut.z1 && p[1] > cut.y)) continue;
        this.quad(q[0], q[1], q[2], q[3], c);
      }
    }
    if (opt.cap0) this.poly(rings[0].slice().reverse(), opt.cap0);
    if (opt.cap1) this.poly(rings[rings.length - 1], opt.cap1);
  }
  disc(c, r, n, u, v, col, seg = 10) {
    const p = []; for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; p.push(V.add(c, V.add(V.mul(u, Math.cos(a) * r), V.mul(v, Math.sin(a) * r)))); }
    this.poly(p, col);
  }
  star(c, u, v, r, col) {
    const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i / 10 * Math.PI * 2, rr = i % 2 ? r * 0.4 : r; p.push(V.add(c, V.add(V.mul(u, Math.cos(a) * rr), V.mul(v, Math.sin(a) * rr)))); }
    for (let i = 0; i < 10; i++) this.tri(c, p[i], p[(i + 1) % 10], col);
  }
  box(c, s, col) {
    const [x, y, z] = c, [a, b, d] = [s[0] / 2, s[1] / 2, s[2] / 2];
    const P = [[x - a, y - b, z - d], [x + a, y - b, z - d], [x + a, y + b, z - d], [x - a, y + b, z - d], [x - a, y - b, z + d], [x + a, y - b, z + d], [x + a, y + b, z + d], [x - a, y + b, z + d]];
    const F = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
    for (const f of F) this.quad(P[f[0]], P[f[1]], P[f[2]], P[f[3]], col);
  }
  // add another MB transformed
  addT(src, fn) {
    const a = src.v;
    for (let i = 0; i < a.length; i += 30) {
      const p = [], cols = a.slice(i + 6, i + 10);
      for (let k = 0; k < 3; k++) p.push(fn([a[i + k * 10], a[i + k * 10 + 1], a[i + k * 10 + 2]]));
      this.tri(p[0], p[1], p[2], cols);
    }
  }
  build() { return new Float32Array(this.v); }
}
const rotZ = (p, piv, ang) => { const c = Math.cos(ang), s = Math.sin(ang), x = p[0] - piv[0], y = p[1] - piv[1]; return [piv[0] + x * c - y * s, piv[1] + x * s + y * c, p[2]]; };

// ================= Renderer =================
const VS_MESH = `attribute vec3 aP;attribute vec3 aN;attribute vec4 aC;uniform mat4 uVP;uniform mat4 uM;varying vec3 vW;varying vec3 vN;varying vec4 vC;
void main(){vec4 w=uM*vec4(aP,1.0);vW=w.xyz;vN=(uM*vec4(aN,0.0)).xyz;vC=aC;gl_Position=uVP*w;}`;
const FS_MESH = `precision highp float;varying vec3 vW;varying vec3 vN;varying vec4 vC;
uniform vec3 uSun;uniform vec3 uCam;uniform vec3 uFog;uniform float uFogD;uniform float uSpec;uniform vec3 uTint;uniform float uFlash;
void main(){vec3 n=normalize(vN);vec3 vd=uCam-vW;float dist=length(vd);vd/=dist;
if(uSpec>0.0){n=normalize(n+vec3(sin(vW.x*0.011+vW.z*0.004)*0.04,0.0,cos(vW.z*0.013-vW.x*0.003)*0.04));}
if(dot(n,vd)<0.0)n=-n;
float d=max(dot(n,uSun),0.0);float hemi=0.5+0.5*n.y;vec3 base=vC.rgb*uTint;
vec3 col=base*(0.30+0.22*hemi+0.80*d);
if(uSpec>0.0){vec3 h=normalize(uSun+vd);col+=vec3(1.0,0.93,0.8)*pow(max(dot(n,h),0.0),90.0)*uSpec;col=mix(col,uFog*0.9,0.25*(1.0-abs(vd.y)));}
col=mix(col,base*1.15,vC.a);col+=vec3(uFlash);
float f=1.0-exp(-dist*dist*uFogD*uFogD);
gl_FragColor=vec4(mix(col,uFog,clamp(f,0.0,1.0)*(1.0-vC.a*0.6)),1.0);}`;
const VS_SKY = `attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,0.9999,1.0);}`;
const FS_SKY = `precision highp float;varying vec2 vP;uniform vec3 uR;uniform vec3 uU;uniform vec3 uF;uniform vec2 uT;uniform vec3 uSun;uniform vec3 uFog;uniform vec3 uZen;
void main(){vec3 d=normalize(uF+vP.x*uT.x*uR+vP.y*uT.y*uU);float h=d.y;
vec3 c=h>0.0?mix(uFog,uZen,pow(clamp(h,0.0,1.0),0.5)):mix(uFog,uFog*vec3(0.8,0.85,0.9),clamp(-h*3.0,0.0,1.0));
float s=max(dot(d,uSun),0.0);c+=vec3(1.0,0.9,0.7)*(pow(s,5000.0)*3.0+pow(s,300.0)*0.35+pow(s,12.0)*0.2);gl_FragColor=vec4(c,1.0);}`;
const VS_PART = `attribute vec3 aC;attribute vec2 aK;attribute float aS;attribute vec4 aCol;uniform mat4 uVP;uniform vec3 uR;uniform vec3 uU;uniform vec3 uCam;uniform float uFogD;
varying vec2 vK;varying vec4 vCol;void main(){vec3 p=aC+(uR*aK.x+uU*aK.y)*aS;vK=aK;float dist=length(aC-uCam);float f=exp(-dist*dist*uFogD*uFogD);vCol=vec4(aCol.rgb,aCol.a*f);gl_Position=uVP*vec4(p,1.0);}`;
const FS_PART = `precision mediump float;varying vec2 vK;varying vec4 vCol;void main(){float r=length(vK);float a=1.0-smoothstep(0.35,1.0,r);gl_FragColor=vec4(vCol.rgb,vCol.a*a);}`;
const VS_LINE = `attribute vec3 aP;attribute vec4 aCol;uniform mat4 uVP;uniform vec3 uCam;uniform float uFogD;varying vec4 vCol;void main(){float dist=length(aP-uCam);vCol=vec4(aCol.rgb,aCol.a*exp(-dist*dist*uFogD*uFogD));gl_Position=uVP*vec4(aP,1.0);}`;
const FS_LINE = `precision mediump float;varying vec4 vCol;void main(){gl_FragColor=vCol;}`;

const GL = {
  MAXP: 3500,
  init(cv) {
    const gl = cv.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' }) || cv.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL not supported');
    this.gl = gl; this.cv = cv;
    const mk = (vs, fs, attrs, unis) => {
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const o = { p, a: {}, u: {} }; attrs.forEach(a => o.a[a] = gl.getAttribLocation(p, a)); unis.forEach(u => o.u[u] = gl.getUniformLocation(p, u)); return o;
    };
    this.pm = mk(VS_MESH, FS_MESH, ['aP', 'aN', 'aC'], ['uVP', 'uM', 'uSun', 'uCam', 'uFog', 'uFogD', 'uSpec', 'uTint', 'uFlash']);
    this.ps = mk(VS_SKY, FS_SKY, ['aP'], ['uR', 'uU', 'uF', 'uT', 'uSun', 'uFog', 'uZen']);
    this.pp = mk(VS_PART, FS_PART, ['aC', 'aK', 'aS', 'aCol'], ['uVP', 'uR', 'uU', 'uCam', 'uFogD']);
    this.pl = mk(VS_LINE, FS_LINE, ['aP', 'aCol'], ['uVP', 'uCam', 'uFogD']);
    this.skyBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.partBuf = gl.createBuffer(); this.partData = new Float32Array(this.MAXP * 4 * 10);
    const idx = new Uint16Array(this.MAXP * 6);
    for (let i = 0; i < this.MAXP; i++) { const b = i * 4; idx.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6); }
    this.partIdx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.partIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    this.lineBuf = gl.createBuffer();
    this.sun = V.norm([0.45, 0.62, -0.35]);
    this.fog = rgb('#b9d3e6'); this.zen = rgb('#3d7fc4'); this.fogD = 1 / 7500;
  },
  upload(arr) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return { b, n: arr.length / 10 }; },
  resize(scale) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * scale, cv = this.cv;
    const w = Math.max(1, Math.floor(cv.clientWidth * dpr)), h = Math.max(1, Math.floor(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  },
  begin(cam) {
    const gl = this.gl, cv = this.cv;
    gl.viewport(0, 0, cv.width, cv.height);
    const asp = cv.width / cv.height;
    this.cam = cam; this.asp = asp;
    this.proj = M.persp(cam.fov, asp, 2, 32000);
    this.viewM = M.view(cam.q, cam.pos);
    this.vp = M.mul(this.proj, this.viewM);
    this.camR = Q.rot(cam.q, [1, 0, 0]); this.camU = Q.rot(cam.q, [0, 1, 0]); this.camF = Q.rot(cam.q, [0, 0, -1]);
    gl.clearColor(this.fog[0], this.fog[1], this.fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    const s = this.ps; gl.useProgram(s.p);
    const ty = Math.tan(cam.fov / 2);
    gl.uniform3fv(s.u.uR, this.camR); gl.uniform3fv(s.u.uU, this.camU); gl.uniform3fv(s.u.uF, this.camF); gl.uniform2f(s.u.uT, ty * asp, ty);
    gl.uniform3fv(s.u.uSun, this.sun); gl.uniform3fv(s.u.uFog, this.fog); gl.uniform3fv(s.u.uZen, this.zen);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf); gl.enableVertexAttribArray(s.a.aP); gl.vertexAttribPointer(s.a.aP, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(s.a.aP);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    // mesh program setup
    const m = this.pm; gl.useProgram(m.p);
    gl.uniformMatrix4fv(m.u.uVP, false, this.vp); gl.uniform3fv(m.u.uSun, this.sun); gl.uniform3fv(m.u.uCam, cam.pos);
    gl.uniform3fv(m.u.uFog, this.fog); gl.uniform1f(m.u.uFogD, this.fogD);
    gl.enableVertexAttribArray(m.a.aP); gl.enableVertexAttribArray(m.a.aN); gl.enableVertexAttribArray(m.a.aC);
  },
  draw(mesh, model, tint, spec = 0, flash = 0) {
    const gl = this.gl, m = this.pm;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.b);
    gl.vertexAttribPointer(m.a.aP, 3, gl.FLOAT, false, 40, 0);
    gl.vertexAttribPointer(m.a.aN, 3, gl.FLOAT, false, 40, 12);
    gl.vertexAttribPointer(m.a.aC, 4, gl.FLOAT, false, 40, 24);
    gl.uniformMatrix4fv(m.u.uM, false, model);
    gl.uniform3fv(m.u.uTint, tint || [1, 1, 1]); gl.uniform1f(m.u.uSpec, spec); gl.uniform1f(m.u.uFlash, flash);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
  },
  endMeshes() { const gl = this.gl, m = this.pm; gl.disableVertexAttribArray(m.a.aP); gl.disableVertexAttribArray(m.a.aN); gl.disableVertexAttribArray(m.a.aC); },
  lines(data, count) {
    if (!count) return;
    const gl = this.gl, l = this.pl; gl.useProgram(l.p);
    gl.uniformMatrix4fv(l.u.uVP, false, this.vp); gl.uniform3fv(l.u.uCam, this.cam.pos); gl.uniform1f(l.u.uFogD, this.fogD * 0.8);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 7), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(l.a.aP); gl.enableVertexAttribArray(l.a.aCol);
    gl.vertexAttribPointer(l.a.aP, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(l.a.aCol, 4, gl.FLOAT, false, 28, 12);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
    gl.drawArrays(gl.LINES, 0, count);
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(l.a.aP); gl.disableVertexAttribArray(l.a.aCol);
  },
  // parts: array of {p, s, c:[r,g,b,a]}
  particles(list, additive) {
    const n = Math.min(list.length, this.MAXP); if (!n) return;
    const gl = this.gl, P = this.pp, d = this.partData;
    const K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    let o = 0;
    for (let i = 0; i < n; i++) {
      const q = list[i];
      for (let k = 0; k < 4; k++) { d[o++] = q.x; d[o++] = q.y; d[o++] = q.z; d[o++] = K[k][0]; d[o++] = K[k][1]; d[o++] = q.s; d[o++] = q.r; d[o++] = q.g; d[o++] = q.b; d[o++] = q.a; }
    }
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, this.vp); gl.uniform3fv(P.u.uR, this.camR); gl.uniform3fv(P.u.uU, this.camU); gl.uniform3fv(P.u.uCam, this.cam.pos); gl.uniform1f(P.u.uFogD, this.fogD * 0.9);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf); gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, n * 40), gl.DYNAMIC_DRAW);
    const st = 40; ['aC', 'aK', 'aS', 'aCol'].forEach(a => gl.enableVertexAttribArray(P.a[a]));
    gl.vertexAttribPointer(P.a.aC, 3, gl.FLOAT, false, st, 0); gl.vertexAttribPointer(P.a.aK, 2, gl.FLOAT, false, st, 12);
    gl.vertexAttribPointer(P.a.aS, 1, gl.FLOAT, false, st, 20); gl.vertexAttribPointer(P.a.aCol, 4, gl.FLOAT, false, st, 24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.partIdx);
    gl.enable(gl.BLEND); if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(true); gl.disable(gl.BLEND);
    ['aC', 'aK', 'aS', 'aCol'].forEach(a => gl.disableVertexAttribArray(P.a[a]));
  },
  nearPass(fn) {
    const gl = this.gl, m = this.pm, cam = this.cam;
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const vp = M.mul(M.persp(cam.fov, this.asp, 0.05, 90), this.viewM);
    gl.useProgram(m.p);
    gl.uniformMatrix4fv(m.u.uVP, false, vp); gl.uniform3fv(m.u.uSun, this.sun); gl.uniform3fv(m.u.uCam, cam.pos);
    gl.uniform3fv(m.u.uFog, this.fog); gl.uniform1f(m.u.uFogD, 0);
    gl.enableVertexAttribArray(m.a.aP); gl.enableVertexAttribArray(m.a.aN); gl.enableVertexAttribArray(m.a.aC);
    fn();
    this.endMeshes();
  },
  beginView(r, cam, bg) {
    const gl = this.gl, cv = this.cv, d = cv.width / Math.max(1, cv.clientWidth);
    const x = Math.round(r.x * d), y = Math.round((cv.clientHeight - r.y - r.h) * d), w = Math.max(1, Math.round(r.w * d)), h = Math.max(1, Math.round(r.h * d));
    this.saved = { vp: this.vp, cam: this.cam, fogD: this.fogD, camR: this.camR, camU: this.camU, camF: this.camF };
    gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); gl.viewport(x, y, w, h);
    gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.fogD = 0; this.cam = cam;
    this.vp = M.mul(M.persp(cam.fov, w / h, 1, 6000), M.view(cam.q, cam.pos));
    this.camR = Q.rot(cam.q, [1, 0, 0]); this.camU = Q.rot(cam.q, [0, 1, 0]); this.camF = Q.rot(cam.q, [0, 0, -1]);
    const m = this.pm; gl.useProgram(m.p);
    gl.uniformMatrix4fv(m.u.uVP, false, this.vp); gl.uniform3fv(m.u.uSun, V.norm([0.3, 0.9, 0.3])); gl.uniform3fv(m.u.uCam, cam.pos);
    gl.uniform3fv(m.u.uFog, bg); gl.uniform1f(m.u.uFogD, 0);
    gl.enableVertexAttribArray(m.a.aP); gl.enableVertexAttribArray(m.a.aN); gl.enableVertexAttribArray(m.a.aC);
    return this.vp;
  },
  endView() {
    const gl = this.gl; gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, this.cv.width, this.cv.height);
    Object.assign(this, this.saved);
  },
  project(p) {
    const m = this.vp, x = p[0], y = p[1], z = p[2];
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.1) return null;
    return [cx / cw, cy / cw, cw];
  },
};
