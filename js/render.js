'use strict';
/* WebGL: небо, рельеф и постройки кусками (чанками), подвижные коробки, частицы.
   Цвет вершины > 1.5 — «окно»: днём тёмное стекло, ночью светится.
   Цвет вершины > 3.5 — всегда яркий (монеты, кольца, огни). */
const BOX_FACES = [
  [4, 5, 7, 6, 0, 0, 1], [1, 0, 2, 3, 0, 0, -1], [2, 6, 7, 3, 0, 1, 0],
  [5, 1, 3, 7, 1, 0, 0], [0, 4, 6, 2, -1, 0, 0], [4, 0, 1, 5, 0, -1, 0],
];
const _bc = new Float32Array(24), _bn = new Float32Array(18);
function writeBox(arr, o, p, q, sc, col, nf) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const m00 = 1 - 2 * (y * y + z * z), m01 = 2 * (x * y - z * w), m02 = 2 * (x * z + y * w);
  const m10 = 2 * (x * y + z * w), m11 = 1 - 2 * (x * x + z * z), m12 = 2 * (y * z - x * w);
  const m20 = 2 * (x * z - y * w), m21 = 2 * (y * z + x * w), m22 = 1 - 2 * (x * x + y * y);
  const sx = sc[0] * 0.5, sy = sc[1] * 0.5, sz = sc[2] * 0.5;
  for (let c = 0; c < 8; c++) {
    const lx = (c & 1 ? sx : -sx), ly = (c & 2 ? sy : -sy), lz = (c & 4 ? sz : -sz);
    _bc[c * 3] = p[0] + m00 * lx + m01 * ly + m02 * lz;
    _bc[c * 3 + 1] = p[1] + m10 * lx + m11 * ly + m12 * lz;
    _bc[c * 3 + 2] = p[2] + m20 * lx + m21 * ly + m22 * lz;
  }
  const r = col[0], g = col[1], b = col[2];
  for (let f = 0; f < nf; f++) {
    const F = BOX_FACES[f];
    const nx = m00 * F[4] + m01 * F[5] + m02 * F[6], ny = m10 * F[4] + m11 * F[5] + m12 * F[6], nz = m20 * F[4] + m21 * F[5] + m22 * F[6];
    for (let t = 0; t < 6; t++) {
      const ci = F[t === 0 || t === 3 ? 0 : t === 1 ? 1 : t === 2 || t === 4 ? 2 : 3] * 3;
      arr[o++] = _bc[ci]; arr[o++] = _bc[ci + 1]; arr[o++] = _bc[ci + 2];
      arr[o++] = nx; arr[o++] = ny; arr[o++] = nz;
      arr[o++] = r; arr[o++] = g; arr[o++] = b;
    }
  }
  return o;
}

const Render = {
  gl: null, prog: null, pprog: null, sprog: null,
  buf: null, pbuf: null, sbuf: null,
  dyn: null, dynN: 0, vp: null, cam: [0, 0, 0], camF: [0, 0, -1],
  max: 160000 * 9, chunks: [], drawn: 0, fov: 1.2, aspect: 1, fogD: 600,
  init(canvas, low) {
    const gl = canvas.getContext('webgl', {
      alpha: false, antialias: !low, depth: true, stencil: false,
      powerPreference: 'high-performance', premultipliedAlpha: false,
    });
    if (!gl) throw new Error('WebGL недоступен');
    this.gl = gl;
    this.low = !!low;
    const vs = `attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;
uniform mat4 uMVP;varying vec3 vC;varying vec3 vN;varying vec3 vW;varying float vD;
void main(){gl_Position=uMVP*vec4(aP,1.0);vN=aN;vC=aC;vW=aP;vD=gl_Position.w;}`;
    const fs = `precision mediump float;varying vec3 vC;varying vec3 vN;varying vec3 vW;varying float vD;
uniform vec3 uL;uniform vec3 uFog;uniform vec3 uCam;uniform vec3 uSun;uniform vec3 uCamF;
uniform float uFogD;uniform float uAmb;uniform float uAlpha;uniform float uNight;uniform float uDay;uniform float uEmis;uniform float uLamp;uniform float uMode;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
  vec3 base=vC;float win=0.0;float hot=0.0;
  if(vC.r>3.5){base=vC-vec3(4.0);hot=1.0;}
  else if(vC.r>1.5){base=vC-vec3(2.0);win=1.0;}
  vec3 surf=win>0.5?base*0.18+vec3(0.1,0.14,0.2):base;
  vec3 n=normalize(vN);vec3 l=normalize(uL);vec3 toCam=uCam-vW;float dc=length(toCam);vec3 view=toCam/max(dc,0.001);
  float nd=dot(n,l);float wrap=clamp(nd*0.5+0.5,0.0,1.0);float diff=clamp(nd,0.0,1.0);
  float hemi=n.y*0.5+0.5;
  vec3 sky=mix(vec3(0.36,0.33,0.26),vec3(0.66,0.8,0.96),hemi);
  sky=mix(sky,mix(vec3(0.05,0.06,0.08),vec3(0.14,0.2,0.32),hemi),uNight);
  vec3 h=normalize(l+view);
  float metal=smoothstep(0.45,0.92,max(surf.r,max(surf.g,surf.b)))*(1.0-clamp(surf.g*1.15-surf.r,0.0,1.0));
  metal=max(metal,win*0.8);
  float spec=pow(clamp(dot(n,h),0.0,1.0),48.0)*metal*mix(0.45,0.1,uNight);
  float rim=pow(1.0-clamp(dot(n,view),0.0,1.0),3.0)*mix(0.1,0.03,uNight);
  float grit=(hash(floor(vW.xz*6.0))-0.5)*0.05;
  vec3 c=surf*sky*(0.46+uAmb*0.26)+surf*uSun*(wrap*0.2+diff*0.5)*uDay;
  c+=uSun*spec*uDay+vec3(0.85,0.92,1.0)*rim*uDay;
  if(uLamp>0.0){
    float cone=smoothstep(0.8,0.97,dot(-view,normalize(uCamF)));
    float att=1.0/(1.0+dc*dc*0.0022);
    c+=surf*vec3(1.0,0.93,0.78)*(clamp(dot(n,view),0.0,1.0)*0.85+0.15)*(cone*1.6+0.2)*att*uLamp;
  }
  c*=0.98+grit;
  c=c/(1.0+c*0.22)*1.12;
  float glow=win*uEmis+hot*(0.45+0.55*uEmis);
  c=mix(c,base*1.2,clamp(glow,0.0,1.0));
  float f=clamp(vD/uFogD,0.0,1.0);f=f*f*(3.0-2.0*f);
  float hf=clamp((2.0-vW.y)/40.0,0.0,1.0)*0.08;
  if(uMode>1.5){
    float lum=dot(base,vec3(0.3,0.59,0.11));
    float cold=0.07+lum*0.13+wrap*0.05+grit*0.6;
    float heat=hot*(0.55+lum*0.45);
    vec3 tc=vec3(max(cold,heat));
    gl_FragColor=vec4(mix(tc,uFog,clamp(f*(1.0-hot*0.6),0.0,1.0)),uAlpha);
    return;
  }
  vec3 oc=mix(c,uFog,clamp((f+hf)*(1.0-glow*0.45),0.0,1.0));
  if(uMode>0.5){
    float lum=dot(oc,vec3(0.3,0.59,0.11))*3.4+0.03+hot*0.4;
    lum+=(hash(floor(gl_FragCoord.xy*0.5)+floor(vec2(uLamp*97.0)))-0.5)*0.06;
    oc=vec3(0.32,1.0,0.42)*clamp(lum,0.0,1.3);
  }
  gl_FragColor=vec4(oc,uAlpha);
}`;
    this.prog = this.program(vs, fs);
    const pvs = `attribute vec3 aP;uniform mat4 uMVP;uniform float uSize;
void main(){gl_Position=uMVP*vec4(aP,1.0);gl_PointSize=uSize*(140.0/max(gl_Position.w,0.25));}`;
    const pfs = `precision mediump float;uniform vec3 uCol;uniform float uAlpha;
void main(){vec2 c=gl_PointCoord*2.0-1.0;float d=dot(c,c);if(d>1.0)discard;float a=(1.0-d);a=a*a*uAlpha;gl_FragColor=vec4(uCol*a,a);}`;
    this.pprog = this.program(pvs, pfs);
    const svs = `attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,0.999,1.0);}`;
    const sfs = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vP;uniform vec3 uZen;uniform vec3 uHor;uniform vec3 uSunD;uniform float uNight;uniform vec3 uSunC;uniform float uMode;
uniform vec3 uF;uniform vec3 uR;uniform vec3 uU;uniform vec2 uT;uniform float uTime;uniform float uLow;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);}
float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<5;i++){v+=noise(p)*a;p=p*2.03+vec2(17.1,9.2);a*=0.5;}return v;}
void main(){
  vec3 rd=normalize(uF+vP.x*uT.x*uR+vP.y*uT.y*uU);
  float y=rd.y;
  float up=clamp(y,0.0,1.0);
  vec3 col=mix(uHor,uZen,pow(up,0.5));
  col=mix(col,uHor*0.92,smoothstep(0.0,-0.25,y));
  float s=max(dot(rd,normalize(uSunD)),0.0);
  col+=uSunC*(pow(s,900.0)*mix(4.0,1.2,uNight)+pow(s,14.0)*mix(0.22,0.05,uNight)+pow(s,3.0)*0.07*(1.0-uNight))*(uMode>1.5?0.0:1.0);
  if(y>0.0){
    vec2 uv=rd.xz/(y+0.06)*0.55+vec2(uTime*0.012,uTime*0.004);
    float c=uLow>0.5?noise(uv*1.4)*0.8+noise(uv*3.1)*0.25:fbm(uv*1.1);
    c=smoothstep(0.48,0.86,c)*smoothstep(0.0,0.22,y);
    float lit=0.75+0.25*s;
    vec3 cc=mix(mix(uHor*0.95,mix(vec3(1.0,0.98,0.95),uSunC,0.25),lit),vec3(0.09,0.1,0.14),uNight);
    col=mix(col,cc,c*0.85);
    float star=step(0.9965,hash(floor(rd.xz/(y+0.3)*180.0)))*smoothstep(0.1,0.4,y)*uNight*(1.0-c);
    col+=star*vec3(0.85,0.9,1.0);
  }
  if(uMode>1.5) col=vec3(dot(col,vec3(0.3,0.59,0.11))*0.5+0.06);
  else if(uMode>0.5) col=vec3(0.32,1.0,0.42)*clamp(dot(col,vec3(0.3,0.59,0.11))*3.0+0.05,0.0,1.0);
  gl_FragColor=vec4(col,1.0);
}`;
    this.sprog = this.program(svs, sfs);
    const loc = (p, n) => gl.getUniformLocation(p, n);
    this.u = {
      mvp: loc(this.prog, 'uMVP'), l: loc(this.prog, 'uL'), fog: loc(this.prog, 'uFog'),
      cam: loc(this.prog, 'uCam'), sun: loc(this.prog, 'uSun'), fogD: loc(this.prog, 'uFogD'),
      amb: loc(this.prog, 'uAmb'), alpha: loc(this.prog, 'uAlpha'), night: loc(this.prog, 'uNight'),
      day: loc(this.prog, 'uDay'), emis: loc(this.prog, 'uEmis'), lamp: loc(this.prog, 'uLamp'),
      pmvp: loc(this.pprog, 'uMVP'), psize: loc(this.pprog, 'uSize'), pcol: loc(this.pprog, 'uCol'), palpha: loc(this.pprog, 'uAlpha'),
      szen: loc(this.sprog, 'uZen'), shor: loc(this.sprog, 'uHor'), ssun: loc(this.sprog, 'uSunD'), snight: loc(this.sprog, 'uNight'), ssunc: loc(this.sprog, 'uSunC'),
      sf: loc(this.sprog, 'uF'), sr: loc(this.sprog, 'uR'), su: loc(this.sprog, 'uU'), st: loc(this.sprog, 'uT'), stime: loc(this.sprog, 'uTime'), slow: loc(this.sprog, 'uLow'),
      camf: loc(this.prog, 'uCamF'), mode: loc(this.prog, 'uMode'), smode: loc(this.sprog, 'uMode'),
    };
    this.buf = gl.createBuffer();
    this.pbuf = gl.createBuffer();
    this.sbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sbuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.dyn = new Float32Array(this.max);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
  },
  program(vs, fs) {
    const gl = this.gl;
    const sh = (t, src) => {
      const s = gl.createShader(t);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aP'); gl.bindAttribLocation(p, 1, 'aN'); gl.bindAttribLocation(p, 2, 'aC');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  },
  clearChunks() {
    for (const c of this.chunks) this.gl.deleteBuffer(c.buf);
    this.chunks = [];
  },
  addChunk(data, cx, cz, rad) {
    const gl = this.gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.chunks.push({ buf, n: data.length / 9, cx, cz, rad });
  },
  replaceChunk(i, data) {
    const c = this.chunks[i]; if (!c) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    c.n = data.length / 9;
  },
  begin(camPos, camQ, fov, aspect, env) {
    const gl = this.gl;
    const w = gl.canvas.width, h = gl.canvas.height;
    gl.viewport(0, 0, w, h);
    gl.clearColor(env.fog[0], env.fog[1], env.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.depthMask(false);
    gl.useProgram(this.sprog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sbuf);
    gl.enableVertexAttribArray(0);
    gl.disableVertexAttribArray(1);
    gl.disableVertexAttribArray(2);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const camF = Q.rot(camQ, [0, 0, -1]);
    const ty = Math.tan(fov / 2);
    gl.uniform3fv(this.u.szen, env.zen);
    gl.uniform3fv(this.u.shor, env.hor);
    gl.uniform3fv(this.u.ssun, env.sunDir);
    gl.uniform3fv(this.u.ssunc, env.skySun);
    const nk = env.nightK != null ? env.nightK : (env.night ? 1 : 0);
    gl.uniform1f(this.u.snight, nk);
    gl.uniform1f(this.u.smode, env.mode || 0);
    gl.uniform3fv(this.u.sf, camF);
    gl.uniform3fv(this.u.sr, Q.rot(camQ, [1, 0, 0]));
    gl.uniform3fv(this.u.su, Q.rot(camQ, [0, 1, 0]));
    gl.uniform2f(this.u.st, ty * aspect, ty);
    gl.uniform1f(this.u.stime, performance.now() / 1000);
    gl.uniform1f(this.u.slow, this.low ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    const proj = M.persp(fov, aspect, 0.1, 1600);
    const view = M.view(camQ, camPos);
    this.vp = M.mul(proj, view);
    this.cam = camPos; this.camF = camF; this.fov = fov; this.aspect = aspect; this.fogD = env.fogD;
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.u.mvp, false, this.vp);
    gl.uniform3fv(this.u.l, env.sunDir);
    gl.uniform3fv(this.u.fog, env.fog);
    gl.uniform3fv(this.u.cam, camPos);
    gl.uniform3fv(this.u.camf, camF);
    gl.uniform3fv(this.u.sun, env.sunCol);
    gl.uniform1f(this.u.fogD, env.fogD);
    gl.uniform1f(this.u.amb, env.amb);
    gl.uniform1f(this.u.alpha, 1);
    gl.uniform1f(this.u.night, nk);
    gl.uniform1f(this.u.mode, env.mode || 0);
    gl.uniform1f(this.u.day, env.day);
    gl.uniform1f(this.u.emis, env.emis);
    gl.uniform1f(this.u.lamp, env.lamp || 0);
    this.dynN = 0;
  },
  drawChunks() {
    const cam = this.cam, f = this.camF;
    const fh = Math.hypot(f[0], f[2]);
    const fx = fh > 1e-3 ? f[0] / fh : 0, fz = fh > 1e-3 ? f[2] / fh : 0;
    const halfH = Math.atan(Math.tan(this.fov / 2) * this.aspect);
    const steep = Math.abs(f[1]) > 0.62;
    const far = this.fogD * 1.08;
    this.drawn = 0;
    for (const c of this.chunks) {
      const dx = c.cx - cam[0], dz = c.cz - cam[2];
      const dist = Math.hypot(dx, dz);
      if (dist - c.rad > far) continue;
      if (!steep && dist > c.rad * 1.15) {
        const cosA = (dx * fx + dz * fz) / dist;
        const ang = Math.acos(clamp(cosA, -1, 1));
        if (ang > halfH + Math.asin(Math.min(1, c.rad / dist)) + 0.12) continue;
      }
      this.drawBuf(c.buf, c.n);
      this.drawn++;
    }
  },
  drawBuf(buf, n) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
    gl.drawArrays(gl.TRIANGLES, 0, n);
  },
  hot: false,
  box(pos, q, sc, col) {
    if (this.dynN + 36 * 9 > this.max) this.flush();
    if (this.hot && col[0] < 3.5) { const L = 4.55 + (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) * 0.45; col = [L, L, L]; }
    this.dynN = writeBox(this.dyn, this.dynN, pos, q, sc, col, 6);
  },
  clearDepth() { this.flush(); this.gl.clear(this.gl.DEPTH_BUFFER_BIT); },
  flush() {
    if (!this.dynN) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.dyn.subarray(0, this.dynN), gl.DYNAMIC_DRAW);
    this.drawBuf(this.buf, this.dynN / 9);
    this.dynN = 0;
  },
  fadeBegin(alpha) {
    this.flush();
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(this.u.alpha, alpha);
  },
  fadeEnd() {
    this.flush();
    const gl = this.gl;
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniform1f(this.u.alpha, 1);
  },
  points(list, size, col, mode, alpha) {
    if (!list.length) return;
    this.flush();
    const gl = this.gl;
    const arr = new Float32Array(list.length * 3);
    for (let i = 0; i < list.length; i++) { arr[i * 3] = list[i][0]; arr[i * 3 + 1] = list[i][1]; arr[i * 3 + 2] = list[i][2]; }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, mode === 'add' ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(this.pprog);
    gl.uniformMatrix4fv(this.u.pmvp, false, this.vp);
    gl.uniform1f(this.u.psize, size);
    gl.uniform3fv(this.u.pcol, col);
    gl.uniform1f(this.u.palpha, alpha != null ? alpha : (mode === 'add' ? 0.9 : 0.55));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.disableVertexAttribArray(1);
    gl.disableVertexAttribArray(2);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.drawArrays(gl.POINTS, 0, list.length);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(this.prog);
  },
};
